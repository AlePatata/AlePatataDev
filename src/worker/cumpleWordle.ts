import { Hono } from 'hono';
import { WORDLE, type CumpleWordle, type WordleState } from '../shared/cumpleWordle';
import type { LiveWordle } from '../shared/cumpleLive';
import type { AppEnv } from './auth';
import { notifyLive } from './live';
import { voterId } from './cumpleLogic';
import { todayInChile } from './db';
import { inDictionary } from './palabras';
import { score, solved, validateGuess, validateName, validateWordle } from './cumpleWordleLogic';

/** Wordle diario del cumple (plan/19-wordle.md): público para los invitados, las palabras las pongo yo. */

const emptyState = (date: string): WordleState => ({
  date,
  length: 0,
  maxTries: WORDLE.maxTries,
  guesses: [],
  solved: false,
  named: false,
  answer: null,
  leaderboard: [],
  solvers: 0,
  myRank: null,
});

async function wordleState(db: D1Database, voter: string | null, date: string): Promise<WordleState> {
  const row = await db.prepare('SELECT word FROM cumple_wordles WHERE date = ?').bind(date).first<{ word: string }>();
  if (!row) return emptyState(date);
  const v = voter ?? '';
  const [guesses, mine, top, total] = await Promise.all([
    db
      .prepare('SELECT guess FROM cumple_wordle_guesses WHERE date = ? AND voter = ? ORDER BY n')
      .bind(date, v)
      .all<{ guess: string }>(),
    db
      .prepare(
        `SELECT name, (SELECT COUNT(*) FROM cumple_wordle_solvers o WHERE o.date = s.date AND o.solved_at <= s.solved_at) AS rank
         FROM cumple_wordle_solvers s WHERE date = ? AND voter = ?`,
      )
      .bind(date, v)
      .first<{ name: string | null; rank: number }>(),
    db
      .prepare(
        `SELECT name, tries, solved_at AS solvedAt, voter = ? AS mine FROM cumple_wordle_solvers
         WHERE date = ? ORDER BY solved_at, id LIMIT ?`,
      )
      .bind(v, date, WORDLE.leaderboard)
      .all<{ name: string | null; tries: number; solvedAt: number; mine: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM cumple_wordle_solvers WHERE date = ?').bind(date).first<{ n: number }>(),
  ]);
  const tries = guesses.results.map(({ guess }) => ({ guess, marks: score(row.word, guess) }));
  const isSolved = !!mine;
  return {
    date,
    length: [...row.word].length,
    maxTries: WORDLE.maxTries,
    guesses: tries,
    solved: isSolved,
    named: !!mine?.name,
    // Solo se revela si ya no le quedan intentos
    answer: !isSolved && tries.length >= WORDLE.maxTries ? row.word : null,
    leaderboard: top.results.map((r) => ({ ...r, mine: r.mine === 1 })),
    solvers: total?.n ?? 0,
    myRank: mine?.rank ?? null,
  };
}

/** Lo del Wordle del día que es igual para todos: lo que /cum en vivo reparte. */
export async function loadLiveWordle(db: D1Database, date: string): Promise<LiveWordle> {
  const row = await db.prepare('SELECT word FROM cumple_wordles WHERE date = ?').bind(date).first<{ word: string }>();
  if (!row) return { date, length: 0, leaderboard: [], solvers: 0 };
  const [top, total] = await Promise.all([
    db
      .prepare('SELECT name, tries, solved_at AS solvedAt FROM cumple_wordle_solvers WHERE date = ? ORDER BY solved_at, id LIMIT ?')
      .bind(date, WORDLE.leaderboard)
      .all<{ name: string | null; tries: number; solvedAt: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM cumple_wordle_solvers WHERE date = ?').bind(date).first<{ n: number }>(),
  ]);
  return { date, length: [...row.word].length, leaderboard: top.results, solvers: total?.n ?? 0 };
}

/** El pedazo compartido sacado de un estado ya calculado (sin volver a leer D1). */
const liveWordle = (s: WordleState): LiveWordle => ({
  date: s.date,
  length: s.length,
  leaderboard: s.leaderboard.map(({ name, tries, solvedAt }) => ({ name, tries, solvedAt })),
  solvers: s.solvers,
});

export const publicCumpleWordle = new Hono<AppEnv>();

publicCumpleWordle.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex');
});

publicCumpleWordle.get('/', async (c) =>
  c.json<WordleState>(await wordleState(c.env.DB, voterId(c.req.header('X-Cumple-Voter')), todayInChile())),
);

publicCumpleWordle.post('/guesses', async (c) => {
  const voter = voterId(c.req.header('X-Cumple-Voter'));
  if (!voter) return c.json({ error: 'Recarga la página e intenta de nuevo' }, 400);
  const { success } = await c.env.CUMPLE_WORDLE_LIMIT.limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' });
  if (!success) return c.json({ error: 'Muchos intentos desde esta red, espera un minuto' }, 429);

  const db = c.env.DB;
  const date = todayInChile();
  const row = await db.prepare('SELECT word FROM cumple_wordles WHERE date = ?').bind(date).first<{ word: string }>();
  if (!row) return c.json({ error: 'Hoy no hay Wordle' }, 404);
  const parsed = validateGuess(await c.req.json().catch(() => null), row.word, inDictionary);
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);

  // Solo entra si le quedan intentos y no lo ha resuelto: no se puede adivinar a la fuerza
  const inserted = await db
    .prepare(
      `INSERT INTO cumple_wordle_guesses (date, voter, n, guess)
       SELECT ?1, ?2, COUNT(*) + 1, ?3 FROM cumple_wordle_guesses WHERE date = ?1 AND voter = ?2
       HAVING COUNT(*) < ?4 AND NOT EXISTS (SELECT 1 FROM cumple_wordle_solvers WHERE date = ?1 AND voter = ?2)`,
    )
    .bind(date, voter, parsed.guess, WORDLE.maxTries)
    .run();
  if (!inserted.meta.changes) {
    const state = await wordleState(db, voter, date);
    const error = state.solved ? '¡Ya lo resolviste! Vuelve mañana' : 'Ya no te quedan intentos hoy';
    return c.json({ error, ...state }, 403);
  }

  const won = solved(score(row.word, parsed.guess));
  if (won) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO cumple_wordle_solvers (date, voter, tries, solved_at)
         SELECT ?1, ?2, COUNT(*), ?3 FROM cumple_wordle_guesses WHERE date = ?1 AND voter = ?2`,
      )
      .bind(date, voter, Date.now())
      .run();
  }
  const state = await wordleState(db, voter, date);
  // Solo cambia lo de todos cuando alguien entra al ranking
  if (won) notifyLive(c, { wordle: liveWordle(state) });
  return c.json<WordleState>(state, 201);
});

publicCumpleWordle.post('/name', async (c) => {
  const voter = voterId(c.req.header('X-Cumple-Voter'));
  if (!voter) return c.json({ error: 'Recarga la página e intenta de nuevo' }, 400);
  const parsed = validateName(await c.req.json().catch(() => null));
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);
  const db = c.env.DB;
  const date = todayInChile();
  const { meta } = await db
    .prepare('UPDATE cumple_wordle_solvers SET name = ? WHERE date = ? AND voter = ? AND name IS NULL')
    .bind(parsed.name, date, voter)
    .run();
  if (!meta.changes) return c.json({ error: 'Primero resuelve el Wordle (y el nombre se pone una sola vez)' }, 400);
  const state = await wordleState(db, voter, date);
  notifyLive(c, { wordle: liveWordle(state) });
  return c.json<WordleState>(state);
});

/** Lo de la dueña, detrás de Access: las palabras de cada día y el ranking. */
export const cumpleWordleAdmin = new Hono<AppEnv>();

cumpleWordleAdmin.get('/', async (c) => {
  const db = c.env.DB;
  const [words, solvers] = await Promise.all([
    db.prepare('SELECT date, word FROM cumple_wordles ORDER BY date DESC').all<{ date: string; word: string }>(),
    db
      .prepare('SELECT id, date, name, tries, solved_at AS solvedAt FROM cumple_wordle_solvers ORDER BY solved_at, id')
      .all<{ id: number; date: string; name: string | null; tries: number; solvedAt: number }>(),
  ]);
  return c.json<CumpleWordle[]>(
    words.results.map((w) => ({
      ...w,
      inDictionary: inDictionary(w.word),
      solvers: solvers.results.filter((s) => s.date === w.date).map(({ id, name, tries, solvedAt }) => ({ id, name, tries, solvedAt })),
    })),
  );
});

cumpleWordleAdmin.post('/', async (c) => {
  const parsed = validateWordle(await c.req.json().catch(() => null), inDictionary);
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);
  const { meta } = await c.env.DB.prepare('INSERT OR IGNORE INTO cumple_wordles (date, word) VALUES (?, ?)')
    .bind(parsed.date, parsed.word)
    .run();
  if (!meta.changes) return c.json({ error: 'Ese día ya tiene palabra' }, 409);
  notifyLive(c, ['wordle']);
  return c.json({ ok: true }, 201);
});

/** Borra la palabra de un día con sus intentos y su ranking. */
cumpleWordleAdmin.delete('/:date', async (c) => {
  const date = c.req.param('date');
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM cumple_wordle_guesses WHERE date = ?').bind(date),
    db.prepare('DELETE FROM cumple_wordle_solvers WHERE date = ?').bind(date),
    db.prepare('DELETE FROM cumple_wordles WHERE date = ?').bind(date),
  ]);
  notifyLive(c, ['wordle']);
  return c.json({ ok: true });
});

/** Saca a alguien del ranking (por un nombre feo). Sus intentos quedan, así que no puede volver a jugar ese día. */
cumpleWordleAdmin.delete('/:date/solvers/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) return c.json({ error: 'Fila inválida' }, 400);
  await c.env.DB.prepare('DELETE FROM cumple_wordle_solvers WHERE id = ? AND date = ?').bind(id, c.req.param('date')).run();
  notifyLive(c, ['wordle']);
  return c.json({ ok: true });
});
