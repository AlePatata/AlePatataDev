import { Hono } from 'hono';
import {
  BRACKET_SIZE,
  TOURNAMENT_LIMITS,
  normalizeBracket,
  setWinner,
  type Bracket,
  type BracketPatch,
  type BracketSlots,
  type TournamentActivity,
  type TournamentActivityInput,
  type TournamentResponse,
  type TournamentScoresInput,
  type TournamentTeam,
  type TournamentTeamInput,
} from '../shared/torneo';
import type { AppEnv } from './auth';
import { cleanText } from './navidadLogic';
import { parseSlots, parseWinner, validateActivity, validateBracketPatch, validateScores, validateTeam } from './torneoLogic';

/**
 * Torneo familiar navideño (plan/23-torneo.md). Se monta en `/api/public/navidad/torneo`, después del
 * `requireFamily` de navidad.ts: quien sabe la contraseña de la familia ve y edita todo.
 */
export const torneo = new Hono<AppEnv>();

type Db = D1Database;

const idParam = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);
const json = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);

async function loadBracket(db: Db): Promise<Bracket> {
  const row = await db
    .prepare('SELECT title, prize, seeds, winners FROM tournament_bracket WHERE id = 1')
    .first<{ title: string | null; prize: string | null; seeds: string; winners: string }>();
  return {
    title: row?.title ?? null,
    prize: row?.prize ?? null,
    seeds: parseSlots(row?.seeds, BRACKET_SIZE),
    winners: parseSlots(row?.winners, BRACKET_SIZE - 1),
  };
}

const teamIds = async (db: Db) =>
  new Set((await db.prepare('SELECT id FROM tournament_teams').all<{ id: number }>()).results.map((r) => r.id));

const saveSlots = (db: Db, { seeds, winners }: BracketSlots) =>
  db.prepare('UPDATE tournament_bracket SET seeds = ?, winners = ? WHERE id = 1').bind(JSON.stringify(seeds), JSON.stringify(winners));

torneo.get('/', async (c) => {
  const db = c.env.DB;
  const [teams, activities, scores] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT id, name, emoji, members FROM tournament_teams ORDER BY position, id'),
    db.prepare('SELECT id, name, when_text AS "when", prize, rules, video_url AS videoUrl FROM tournament_activities ORDER BY position, id'),
    db.prepare('SELECT activity_id AS activityId, team_id AS teamId, points FROM tournament_scores'),
  ]);
  const byId = new Map<number, TournamentActivity>();
  for (const row of activities.results as unknown as Omit<TournamentActivity, 'scores'>[]) byId.set(row.id, { ...row, scores: {} });
  for (const { activityId, teamId, points } of scores.results as unknown as { activityId: number; teamId: number; points: number }[]) {
    const activity = byId.get(activityId);
    if (activity) activity.scores[teamId] = points;
  }
  const teamList = teams.results as unknown as TournamentTeam[];
  const bracket = await loadBracket(db);
  return c.json<TournamentResponse>({
    teams: teamList,
    activities: [...byId.values()],
    bracket: { ...bracket, ...normalizeBracket(bracket, new Set(teamList.map((t) => t.id))) },
  });
});

/* ---------- Equipos ---------- */

torneo.post('/teams', async (c) => {
  const body = await json(c);
  const error = validateTeam(body, false);
  if (error) return c.json({ error }, 400);
  const { count } = (await c.env.DB.prepare('SELECT COUNT(*) AS count FROM tournament_teams').first<{ count: number }>())!;
  if (count >= TOURNAMENT_LIMITS.maxTeams) return c.json({ error: 'Ya hay demasiados equipos' }, 400);
  const b = body as TournamentTeamInput;
  const row = await c.env.DB.prepare(
    `INSERT INTO tournament_teams (name, emoji, members, position)
     VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM tournament_teams)) RETURNING id`,
  )
    .bind(b.name.trim(), cleanText(b.emoji), cleanText(b.members))
    .first<{ id: number }>();
  return c.json(row, 201);
});

torneo.patch('/teams/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await json(c);
  const error = id === null ? 'Equipo inválido' : validateTeam(body, true);
  if (error) return c.json({ error }, 400);
  const b = body as Partial<TournamentTeamInput>;
  const res = await c.env.DB.prepare(
    `UPDATE tournament_teams SET name = COALESCE(?, name),
       emoji = CASE WHEN ? THEN ? ELSE emoji END,
       members = CASE WHEN ? THEN ? ELSE members END
     WHERE id = ?`,
  )
    .bind(b.name?.trim() ?? null, b.emoji !== undefined ? 1 : 0, cleanText(b.emoji), b.members !== undefined ? 1 : 0, cleanText(b.members), id)
    .run();
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

/** Borra el equipo, sus puntos y su lugar en las llaves (un equipo nuevo podría reusar el id). */
torneo.delete('/teams/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Equipo inválido' }, 400);
  const db = c.env.DB;
  const ids = await teamIds(db);
  ids.delete(id);
  const bracket = normalizeBracket(await loadBracket(db), ids);
  await db.batch([
    db.prepare('DELETE FROM tournament_scores WHERE team_id = ?').bind(id),
    db.prepare('DELETE FROM tournament_teams WHERE id = ?').bind(id),
    saveSlots(db, bracket),
  ]);
  return c.json({ ok: true });
});

/* ---------- Actividades ---------- */

torneo.post('/activities', async (c) => {
  const body = await json(c);
  const error = validateActivity(body, false);
  if (error) return c.json({ error }, 400);
  const { count } = (await c.env.DB.prepare('SELECT COUNT(*) AS count FROM tournament_activities').first<{ count: number }>())!;
  if (count >= TOURNAMENT_LIMITS.maxActivities) return c.json({ error: 'Ya hay demasiadas actividades' }, 400);
  const b = body as TournamentActivityInput;
  const row = await c.env.DB.prepare(
    `INSERT INTO tournament_activities (name, when_text, prize, rules, video_url, position)
     VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM tournament_activities)) RETURNING id`,
  )
    .bind(b.name.trim(), cleanText(b.when), cleanText(b.prize), cleanText(b.rules), cleanText(b.videoUrl))
    .first<{ id: number }>();
  return c.json(row, 201);
});

torneo.patch('/activities/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await json(c);
  const error = id === null ? 'Actividad inválida' : validateActivity(body, true);
  if (error) return c.json({ error }, 400);
  const b = body as Partial<TournamentActivityInput>;
  // Solo cambian los campos que vienen; null o '' los borra
  const sets: string[] = [];
  const values: unknown[] = [];
  const set = (column: string, value: unknown) => {
    sets.push(`${column} = ?`);
    values.push(value);
  };
  if (b.name !== undefined) set('name', b.name.trim());
  if (b.when !== undefined) set('when_text', cleanText(b.when));
  if (b.prize !== undefined) set('prize', cleanText(b.prize));
  if (b.rules !== undefined) set('rules', cleanText(b.rules));
  if (b.videoUrl !== undefined) set('video_url', cleanText(b.videoUrl));
  const res = await c.env.DB.prepare(`UPDATE tournament_activities SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...values, id)
    .run();
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

torneo.delete('/activities/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Actividad inválida' }, 400);
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM tournament_scores WHERE activity_id = ?').bind(id),
    db.prepare('DELETE FROM tournament_activities WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

/** Reemplaza todos los puntos de la actividad; solo se guardan los de equipos que existen. */
torneo.put('/activities/:id/scores', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await json(c);
  const error = id === null ? 'Actividad inválida' : validateScores(body);
  if (error) return c.json({ error }, 400);
  const db = c.env.DB;
  const exists = await db.prepare('SELECT 1 FROM tournament_activities WHERE id = ?').bind(id).first();
  if (!exists) return c.json({ error: 'not_found' }, 404);
  const entries = Object.entries((body as TournamentScoresInput).scores).filter(([, points]) => points !== null);
  await db.batch([
    db.prepare('DELETE FROM tournament_scores WHERE activity_id = ?').bind(id),
    ...entries.map(([team, points]) =>
      db
        .prepare('INSERT INTO tournament_scores (activity_id, team_id, points) SELECT ?, id, ? FROM tournament_teams WHERE id = ?')
        .bind(id, points, Number(team)),
    ),
  ]);
  return c.json({ ok: true });
});

/* ---------- Llaves ---------- */

/** Título, premio y semillas. Al cambiar las semillas, los ganadores que ya no juegan se descartan. */
torneo.patch('/bracket', async (c) => {
  const body = await json(c);
  const error = validateBracketPatch(body);
  if (error) return c.json({ error }, 400);
  const b = body as BracketPatch;
  const db = c.env.DB;
  const current = await loadBracket(db);
  const ids = await teamIds(db);
  if (b.seeds?.some((s) => s !== null && !ids.has(s))) return c.json({ error: 'Ese equipo ya no existe; actualiza la página' }, 400);
  const slots = normalizeBracket({ seeds: b.seeds ?? current.seeds, winners: current.winners }, ids);
  await db
    .prepare(
      `UPDATE tournament_bracket SET
         title = CASE WHEN ? THEN ? ELSE title END,
         prize = CASE WHEN ? THEN ? ELSE prize END,
         seeds = ?, winners = ?
       WHERE id = 1`,
    )
    .bind(
      b.title !== undefined ? 1 : 0,
      cleanText(b.title),
      b.prize !== undefined ? 1 : 0,
      cleanText(b.prize),
      JSON.stringify(slots.seeds),
      JSON.stringify(slots.winners),
    )
    .run();
  return c.json({ ok: true });
});

/** Da un equipo como ganador de un partido (o lo quita con `null`). */
torneo.put('/bracket/matches/:index', async (c) => {
  const index = idParam(c.req.param('index'));
  const winner = parseWinner(await json(c));
  if (index === null || index >= BRACKET_SIZE - 1 || winner === undefined) return c.json({ error: 'Partido inválido' }, 400);
  const db = c.env.DB;
  const current = normalizeBracket(await loadBracket(db), await teamIds(db));
  const next = setWinner(current, index, winner);
  if (!next) return c.json({ error: 'Ese equipo no juega ese partido; actualiza la página' }, 409);
  await saveSlots(db, next).run();
  return c.json({ ok: true });
});
