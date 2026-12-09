import { Hono, type Context } from 'hono';
import { GIFTS, type GiftsState, type LiveGifts } from '../shared/cumpleGifts';
import type { AppEnv } from './auth';
import { voterId } from './cumpleLogic';
import { ownGifts, publicGifts, validateGift, type CleanGift, type GiftRow } from './cumpleGiftsLogic';
import { notifyLive } from './live';

/**
 * Lista de regalos de /cum (plan/22-regalos.md): los invitados reservan el que van a regalar y sugieren
 * ideas anónimas; yo manejo la lista desde Ajustes. Quién sugirió o reservó (un id al azar del navegador)
 * nunca sale del Worker.
 */

const rows = async (db: D1Database) =>
  (
    await db
      .prepare('SELECT id, name, note, url, image_url, price, suggested_by, claimed_by FROM cumple_gifts ORDER BY id')
      .all<GiftRow>()
  ).results;

/** La lista que /cum en vivo reparte a todos. */
export async function loadGifts(db: D1Database): Promise<LiveGifts> {
  return { gifts: publicGifts(await rows(db)) };
}

/** Relee la lista, la reparte por el WebSocket y devuelve lo que ve este navegador. */
async function afterChange(c: Context<AppEnv>, voter: string | null): Promise<GiftsState> {
  const all = await rows(c.env.DB);
  const gifts = publicGifts(all);
  notifyLive(c, { gifts: { gifts } });
  return { gifts, ...ownGifts(all, voter) };
}

/** Ya revisado por el middleware de las acciones de los invitados. */
const voterOf = (c: Context<AppEnv>) => voterId(c.req.header('X-Cumple-Voter'))!;

const idParam = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);

const total = async (db: D1Database) =>
  (await db.prepare('SELECT COUNT(*) AS n FROM cumple_gifts').first<{ n: number }>())!.n;

export const publicGiftsRoutes = new Hono<AppEnv>();

publicGiftsRoutes.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex');
});

publicGiftsRoutes.get('/', async (c) => {
  const all = await rows(c.env.DB);
  return c.json<GiftsState>({ gifts: publicGifts(all), ...ownGifts(all, voterId(c.req.header('X-Cumple-Voter'))) });
});

/** Las acciones de los invitados: necesitan el id del navegador y pasan por el límite por IP. */
publicGiftsRoutes.use('/*', async (c, next) => {
  if (c.req.method === 'GET') return next();
  const voter = voterId(c.req.header('X-Cumple-Voter'));
  if (!voter) return c.json({ error: 'Recarga la página e intenta de nuevo' }, 400);
  const { success } = await c.env.CUMPLE_GIFT_LIMIT.limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' });
  if (!success) return c.json({ error: 'Muchos cambios seguidos, espera un minuto' }, 429);
  return next();
});

publicGiftsRoutes.post('/suggestions', async (c) => {
  const voter = voterOf(c);
  const parsed = validateGift(await c.req.json().catch(() => null), 'suggestion');
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);
  const db = c.env.DB;
  const counts = await db
    .prepare('SELECT COUNT(*) AS total, COUNT(CASE WHEN suggested_by = ? THEN 1 END) AS mine FROM cumple_gifts')
    .bind(voter)
    .first<{ total: number; mine: number }>();
  if (counts!.mine >= GIFTS.maxSuggestionsPerVoter) {
    return c.json({ error: `Ya mandaste tus ${GIFTS.maxSuggestionsPerVoter} sugerencias` }, 403);
  }
  if (counts!.total >= GIFTS.maxGifts) return c.json({ error: 'La lista ya está llena' }, 403);
  await db
    .prepare('INSERT INTO cumple_gifts (name, note, url, suggested_by) VALUES (?, ?, ?, ?)')
    .bind(parsed.name!, parsed.note ?? null, parsed.url ?? null, voter)
    .run();
  return c.json<GiftsState>(await afterChange(c, voter), 201);
});

/** Solo la propia, y solo si nadie la reservó todavía (si no, alguien se quedaría sin su regalo). */
publicGiftsRoutes.delete('/suggestions/:id', async (c) => {
  const voter = voterOf(c);
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  const row = await c.env.DB.prepare('SELECT suggested_by, claimed_by FROM cumple_gifts WHERE id = ?')
    .bind(id)
    .first<{ suggested_by: string | null; claimed_by: string | null }>();
  if (!row || row.suggested_by !== voter) return c.json({ error: 'Esa sugerencia no es tuya' }, 404);
  if (row.claimed_by && row.claimed_by !== voter) return c.json({ error: 'Alguien ya la va a regalar' }, 409);
  await c.env.DB.prepare('DELETE FROM cumple_gifts WHERE id = ? AND suggested_by = ?').bind(id, voter).run();
  return c.json<GiftsState>(await afterChange(c, voter));
});

publicGiftsRoutes.post('/:id/claim', async (c) => {
  const voter = voterOf(c);
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  const db = c.env.DB;
  // Solo si está libre y este navegador no pasó su máximo: dos personas a la vez no se quedan con el mismo
  const claimed = await db
    .prepare(
      `UPDATE cumple_gifts SET claimed_by = ?1, claimed_at = datetime('now')
       WHERE id = ?2 AND claimed_by IS NULL
         AND (SELECT COUNT(*) FROM cumple_gifts WHERE claimed_by = ?1) < ?3`,
    )
    .bind(voter, id, GIFTS.maxClaimsPerVoter)
    .run();
  if (!claimed.meta.changes) {
    const row = await db
      .prepare(
        'SELECT claimed_by, (SELECT COUNT(*) FROM cumple_gifts WHERE claimed_by = ?1) AS mine FROM cumple_gifts WHERE id = ?2',
      )
      .bind(voter, id)
      .first<{ claimed_by: string | null; mine: number }>();
    if (!row) return c.json({ error: 'Ese regalo ya no está en la lista' }, 404);
    if (row.claimed_by !== voter) {
      const error = row.claimed_by ? '¡Alguien se te adelantó! Ya lo van a regalar' : `Ya marcaste ${GIFTS.maxClaimsPerVoter} regalos`;
      return c.json({ error, ...(await afterChange(c, voter)) }, 409);
    }
  }
  return c.json<GiftsState>(await afterChange(c, voter));
});

publicGiftsRoutes.delete('/:id/claim', async (c) => {
  const voter = voterOf(c);
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  await c.env.DB.prepare('UPDATE cumple_gifts SET claimed_by = NULL, claimed_at = NULL WHERE id = ? AND claimed_by = ?')
    .bind(id, voter)
    .run();
  return c.json<GiftsState>(await afterChange(c, voter));
});

/** Lo de la dueña, detrás de Access. Ve lo mismo que los invitados: quién reservó sigue siendo sorpresa. */
export const giftsAdmin = new Hono<AppEnv>();

giftsAdmin.get('/', async (c) => c.json<LiveGifts>(await loadGifts(c.env.DB)));

giftsAdmin.post('/', async (c) => {
  const parsed = validateGift(await c.req.json().catch(() => null), 'create');
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);
  if ((await total(c.env.DB)) >= GIFTS.maxGifts) return c.json({ error: 'La lista ya está llena' }, 400);
  await c.env.DB.prepare('INSERT INTO cumple_gifts (name, note, url, image_url, price) VALUES (?, ?, ?, ?, ?)')
    .bind(parsed.name!, parsed.note ?? null, parsed.url ?? null, parsed.imageUrl ?? null, parsed.price ?? null)
    .run();
  return c.json<LiveGifts>({ gifts: (await afterChange(c, null)).gifts }, 201);
});

const COLUMNS: Record<keyof CleanGift, string> = { name: 'name', note: 'note', url: 'url', imageUrl: 'image_url', price: 'price' };

giftsAdmin.patch('/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  const parsed = validateGift(await c.req.json().catch(() => null), 'update');
  if ('error' in parsed) return c.json({ error: parsed.error }, 400);
  const keys = Object.keys(parsed) as (keyof CleanGift)[];
  const result = await c.env.DB.prepare(`UPDATE cumple_gifts SET ${keys.map((k) => `${COLUMNS[k]} = ?`).join(', ')} WHERE id = ?`)
    .bind(...keys.map((k) => parsed[k] ?? null), id)
    .run();
  if (!result.meta.changes) return c.json({ error: 'not_found' }, 404);
  return c.json<LiveGifts>({ gifts: (await afterChange(c, null)).gifts });
});

/** Borra un regalo mío o una sugerencia (moderación). */
giftsAdmin.delete('/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  await c.env.DB.prepare('DELETE FROM cumple_gifts WHERE id = ?').bind(id).run();
  return c.json<LiveGifts>({ gifts: (await afterChange(c, null)).gifts });
});

/** Libera una reserva (p. ej. si quien la hizo borró su navegador). */
giftsAdmin.delete('/:id/claim', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  await c.env.DB.prepare('UPDATE cumple_gifts SET claimed_by = NULL, claimed_at = NULL WHERE id = ?').bind(id).run();
  return c.json<LiveGifts>({ gifts: (await afterChange(c, null)).gifts });
});
