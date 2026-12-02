import { Hono } from 'hono';
import { CUMPLE_LIMITS, type CloudWord, type CumpleQuestion, type CumpleQuestionInput, type CumpleState } from '../shared/cumple';
import type { LiveCloud } from '../shared/cumpleLive';
import type { AppEnv } from './auth';
import { notifyLive } from './live';
import { validateQuestion, validateWord, voterId } from './cumpleLogic';
import { BOARD, type BoardState, type PixelInput } from '../shared/pizarra';
import { cellPatch, encodeBoard, validatePixel, waitFor } from './pizarraLogic';

/** Nube de palabras del cumple (plan/17-cumple.md): pública para los invitados, la manejo desde Ajustes. */

/** Las palabras de una pregunta, de la más repetida a la menos. */
async function cloud(db: D1Database, questionId: number): Promise<CloudWord[]> {
  const { results } = await db
    .prepare(
      `SELECT MIN(word) AS word, word_key AS key, COUNT(*) AS count FROM cumple_answers
       WHERE question_id = ? GROUP BY word_key ORDER BY count DESC, key LIMIT 150`,
    )
    .bind(questionId)
    .all<CloudWord>();
  return results;
}

const activeQuestion = (db: D1Database) =>
  db
    .prepare('SELECT id, prompt, open FROM cumple_questions WHERE active = 1 ORDER BY id DESC LIMIT 1')
    .first<{ id: number; prompt: string; open: number }>();

/** La pregunta en pantalla y su nube: lo que /cum en vivo reparte a todos. */
export async function loadCloud(db: D1Database): Promise<LiveCloud> {
  const row = await activeQuestion(db);
  if (!row) return { question: null, words: [] };
  return { question: { id: row.id, prompt: row.prompt, open: row.open === 1 }, words: await cloud(db, row.id) };
}

async function publicState(db: D1Database, voter: string | null): Promise<CumpleState> {
  const row = await activeQuestion(db);
  if (!row) return { question: null, words: [], mine: 0 };
  const [words, mine] = await Promise.all([
    cloud(db, row.id),
    voter
      ? db
          .prepare('SELECT COUNT(*) AS n FROM cumple_answers WHERE question_id = ? AND voter = ?')
          .bind(row.id, voter)
          .first<{ n: number }>()
      : null,
  ]);
  return { question: { id: row.id, prompt: row.prompt, open: row.open === 1 }, words, mine: mine?.n ?? 0 };
}

export const publicCumple = new Hono<AppEnv>();

publicCumple.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex');
});

publicCumple.get('/', async (c) => c.json<CumpleState>(await publicState(c.env.DB, voterId(c.req.header('X-Cumple-Voter')))));

publicCumple.post('/answers', async (c) => {
  const voter = voterId(c.req.header('X-Cumple-Voter'));
  if (!voter) return c.json({ error: 'Recarga la página e intenta de nuevo' }, 400);
  const { success } = await c.env.CUMPLE_ANSWER_LIMIT.limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' });
  if (!success) return c.json({ error: 'Muchas palabras seguidas, espera un minuto' }, 429);

  const parsed = validateWord(await c.req.json().catch(() => null));
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);

  const db = c.env.DB;
  const counts = await db
    .prepare(
      `SELECT open,
         (SELECT COUNT(*) FROM cumple_answers WHERE question_id = ?1 AND voter = ?2) AS mine,
         (SELECT COUNT(*) FROM cumple_answers WHERE question_id = ?1 AND voter = ?2 AND word_key = ?3) AS repeated,
         (SELECT COUNT(*) FROM cumple_answers WHERE question_id = ?1) AS total
       FROM cumple_questions WHERE id = ?1 AND active = 1`,
    )
    .bind(parsed.questionId, voter, parsed.key)
    .first<{ open: number; mine: number; repeated: number; total: number }>();
  if (!counts) return c.json({ error: 'Esa pregunta ya no está en pantalla' }, 404);
  if (!counts.open) return c.json({ error: 'Las respuestas ya se cerraron' }, 403);
  if (counts.repeated) return c.json({ error: 'Esa palabra ya la mandaste' }, 400);
  if (counts.mine >= CUMPLE_LIMITS.maxWordsPerVoter) {
    return c.json({ error: `Ya mandaste tus ${CUMPLE_LIMITS.maxWordsPerVoter} palabras` }, 403);
  }
  if (counts.total >= CUMPLE_LIMITS.maxAnswersPerQuestion) return c.json({ error: 'La nube ya está llena' }, 403);

  await db
    .prepare('INSERT INTO cumple_answers (question_id, voter, word, word_key) VALUES (?, ?, ?, ?)')
    .bind(parsed.questionId, voter, parsed.word, parsed.key)
    .run();
  const state = await publicState(db, voter);
  notifyLive(c, { cloud: { question: state.question, words: state.words } });
  return c.json<CumpleState>(state, 201);
});

/** La pizarra de pixeles (plan/18-pizarra.md) y cuánto le falta a este navegador para pintar. */
async function boardState(db: D1Database, voter: string | null, now: number): Promise<BoardState> {
  const [cells, painter] = await Promise.all([
    boardCells(db),
    voter ? db.prepare('SELECT last_at FROM cumple_painters WHERE voter = ?').bind(voter).first<{ last_at: number }>() : null,
  ]);
  return { cells, waitMs: waitFor(painter?.last_at, now) };
}

/**
 * La pizarra codificada, de su única fila en `cumple_board` (el polling lee 1 fila, no todas las
 * casillas). Si no existe (recién migrada o borrada), se arma desde `cumple_pixels` y se guarda.
 */
export async function boardCells(db: D1Database): Promise<string> {
  const row = await db.prepare('SELECT cells FROM cumple_board WHERE id = 1').first<{ cells: string }>();
  if (row) return row.cells;
  const { results } = await db.prepare('SELECT x, y, color FROM cumple_pixels').all<PixelInput>();
  const cells = encodeBoard(results);
  await db.prepare('INSERT OR IGNORE INTO cumple_board (id, cells) VALUES (1, ?)').bind(cells).run();
  return cells;
}

publicCumple.get('/board', async (c) =>
  c.json<BoardState>(await boardState(c.env.DB, voterId(c.req.header('X-Cumple-Voter')), Date.now())),
);

publicCumple.post('/pixels', async (c) => {
  const voter = voterId(c.req.header('X-Cumple-Voter'));
  if (!voter) return c.json({ error: 'Recarga la página e intenta de nuevo' }, 400);
  const { success } = await c.env.CUMPLE_PIXEL_LIMIT.limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' });
  if (!success) return c.json({ error: 'Muchos cuadritos desde esta red, espera un minuto' }, 429);

  const parsed = validatePixel(await c.req.json().catch(() => null));
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);

  const db = c.env.DB;
  const now = Date.now();
  // Solo se actualiza si ya pasó la espera: dos clics a la vez no pintan dos veces
  const claimed = await db
    .prepare(
      `INSERT INTO cumple_painters (voter, last_at) VALUES (?1, ?2)
       ON CONFLICT (voter) DO UPDATE SET last_at = excluded.last_at WHERE cumple_painters.last_at <= ?3
       RETURNING last_at`,
    )
    .bind(voter, now, now - BOARD.cooldownMs)
    .first();
  if (!claimed) {
    const state = await boardState(db, voter, now);
    return c.json({ error: 'Todavía no puedes pintar otro cuadrito', ...state }, 429);
  }

  const { index, char } = cellPatch(parsed);
  // Si aún no existe la fila de la pizarra, el UPDATE no hace nada y se arma después desde cumple_pixels
  await db.batch([
    db
      .prepare(
        `INSERT INTO cumple_pixels (x, y, color, voter) VALUES (?, ?, ?, ?)
         ON CONFLICT (x, y) DO UPDATE SET color = excluded.color, voter = excluded.voter, updated_at = datetime('now')`,
      )
      .bind(parsed.x, parsed.y, parsed.color, voter),
    db
      .prepare('UPDATE cumple_board SET cells = substr(cells, 1, ?1) || ?2 || substr(cells, ?1 + 2) WHERE id = 1')
      .bind(index, char),
  ]);
  const state = await boardState(db, voter, now);
  notifyLive(c, { board: { cells: state.cells } });
  return c.json<BoardState>(state, 201);
});

/** Lo de la dueña, detrás de Access. */
export const cumpleAdmin = new Hono<AppEnv>();

const idParam = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);

cumpleAdmin.get('/questions', async (c) => {
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT q.id, q.prompt, q.active, q.open, (SELECT COUNT(*) FROM cumple_answers a WHERE a.question_id = q.id) AS answers
       FROM cumple_questions q ORDER BY q.id DESC`,
    )
    .all<{ id: number; prompt: string; active: number; open: number; answers: number }>();
  const questions = await Promise.all(
    results.map(
      async (q): Promise<CumpleQuestion> => ({
        ...q,
        active: q.active === 1,
        open: q.open === 1,
        words: await cloud(db, q.id),
      }),
    ),
  );
  return c.json(questions);
});

cumpleAdmin.post('/questions', async (c) => {
  const body = await c.req.json().catch(() => null);
  const error = validateQuestion(body, false);
  if (error) return c.json({ error }, 400);
  const { count } = (await c.env.DB.prepare('SELECT COUNT(*) AS count FROM cumple_questions').first<{ count: number }>())!;
  if (count >= CUMPLE_LIMITS.maxQuestions) return c.json({ error: 'Ya hay demasiadas preguntas' }, 400);
  const row = await c.env.DB.prepare('INSERT INTO cumple_questions (prompt) VALUES (?) RETURNING id')
    .bind((body as CumpleQuestionInput).prompt!.trim())
    .first<{ id: number }>();
  return c.json(row, 201);
});

cumpleAdmin.patch('/questions/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await c.req.json().catch(() => null);
  const error = id === null ? 'Pregunta inválida' : validateQuestion(body, true);
  if (error) return c.json({ error }, 400);
  const b = body as CumpleQuestionInput;
  const db = c.env.DB;
  const update = db
    .prepare(
      `UPDATE cumple_questions SET prompt = COALESCE(?, prompt), open = COALESCE(?, open), active = COALESCE(?, active) WHERE id = ?`,
    )
    .bind(b.prompt?.trim() ?? null, b.open === undefined ? null : Number(b.open), b.active === undefined ? null : Number(b.active), id);
  // Solo una pregunta en pantalla a la vez
  const results = await db.batch(
    b.active ? [db.prepare('UPDATE cumple_questions SET active = 0 WHERE id != ?').bind(id), update] : [update],
  );
  if (!results.at(-1)!.meta.changes) return c.json({ error: 'not_found' }, 404);
  notifyLive(c, ['cloud']);
  return c.json({ ok: true });
});

cumpleAdmin.delete('/questions/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Pregunta inválida' }, 400);
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM cumple_answers WHERE question_id = ?').bind(id),
    db.prepare('DELETE FROM cumple_questions WHERE id = ?').bind(id),
  ]);
  notifyLive(c, ['cloud']);
  return c.json({ ok: true });
});

/** Reinicia la nube de una pregunta. */
cumpleAdmin.delete('/questions/:id/answers', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Pregunta inválida' }, 400);
  await c.env.DB.prepare('DELETE FROM cumple_answers WHERE question_id = ?').bind(id).run();
  notifyLive(c, ['cloud']);
  return c.json({ ok: true });
});

/** Borra una palabra (todas sus repeticiones): cualquiera puede escribir en la nube. */
cumpleAdmin.delete('/questions/:id/words/:key', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Pregunta inválida' }, 400);
  await c.env.DB.prepare('DELETE FROM cumple_answers WHERE question_id = ? AND word_key = ?').bind(id, c.req.param('key')).run();
  notifyLive(c, ['cloud']);
  return c.json({ ok: true });
});

/** Borra toda la pizarra (los tiempos de espera siguen corriendo). */
cumpleAdmin.delete('/pixels', async (c) => {
  const db = c.env.DB;
  await db.batch([db.prepare('DELETE FROM cumple_pixels'), db.prepare('DELETE FROM cumple_board')]);
  notifyLive(c, ['board']);
  return c.json({ ok: true });
});
