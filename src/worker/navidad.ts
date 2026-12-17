import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import {
  CHRISTMAS_LIMITS,
  type ChristmasItem,
  type ChristmasItemInput,
  type ChristmasList,
  type ChristmasListInput,
  type ChristmasLogin,
  type ChristmasResponse,
} from '../shared/navidad';
import type { ProductMeta } from '../shared/wishlist';
import type { AppEnv } from './auth';
import { bearerToken, christmasToken, cleanText, passwordMatches, safeEqual, validateChristmasItem, validateList } from './navidadLogic';
import { torneo } from './torneo';
import { readProductMeta } from './wishlist';
import { isSafePublicUrl } from './wishlistLogic';

/**
 * Wishlists navideñas de la familia (plan/16-navidad.md). Pública para Access (Bypass en
 * `/api/public/*`), pero protegida con `FAMILY_PASSWORD`: quien la sabe ve y edita todas las listas.
 */
export const publicNavidad = new Hono<AppEnv>();

publicNavidad.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex');
  if (!c.env.FAMILY_PASSWORD) return c.json({ error: 'Todavía no está lista' }, 503);
  await next();
});

publicNavidad.post('/login', async (c) => {
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  const { success } = await c.env.NAVIDAD_LOGIN_LIMIT.limit({ key: ip });
  if (!success) return c.json({ error: 'Demasiados intentos, espera un minuto' }, 429);

  const body = await c.req.json<{ password?: unknown }>().catch(() => ({}) as { password?: unknown });
  if (!passwordMatches(body.password, c.env.FAMILY_PASSWORD!)) return c.json({ error: 'Contraseña incorrecta' }, 401);
  return c.json<ChristmasLogin>({ token: await christmasToken(c.env.FAMILY_PASSWORD!) });
});

/** Todo lo demás pide el token que entrega el login. */
const requireFamily = createMiddleware<AppEnv>(async (c, next) => {
  const token = bearerToken(c.req.header('Authorization'));
  if (!token || !safeEqual(token, await christmasToken(c.env.FAMILY_PASSWORD!))) return c.json({ error: 'unauthorized' }, 401);
  await next();
});
// Va después de /login, así que solo se aplica a las rutas de abajo (igual que /health en index.ts)
publicNavidad.use('*', requireFamily);

publicNavidad.get('/', async (c) => {
  const db = c.env.DB;
  const [lists, items] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT id, name, emoji FROM christmas_lists ORDER BY position, id'),
    db.prepare(
      'SELECT id, list_id AS listId, name, note, url, image_url AS imageUrl, price FROM christmas_items ORDER BY position, id',
    ),
  ]);
  const byId = new Map<number, ChristmasList>();
  for (const row of lists.results as unknown as Omit<ChristmasList, 'items'>[]) byId.set(row.id, { ...row, items: [] });
  for (const { listId, ...item } of items.results as unknown as (ChristmasItem & { listId: number })[]) {
    byId.get(listId)?.items.push(item);
  }
  return c.json<ChristmasResponse>({ lists: [...byId.values()] });
});

const idParam = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);
const json = (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);

/** Una persona nueva queda al final. */
publicNavidad.post('/lists', async (c) => {
  const body = await json(c);
  const error = validateList(body, false);
  if (error) return c.json({ error }, 400);
  const { count } = (await c.env.DB.prepare('SELECT COUNT(*) AS count FROM christmas_lists').first<{ count: number }>())!;
  if (count >= CHRISTMAS_LIMITS.maxLists) return c.json({ error: 'Ya hay demasiadas personas' }, 400);
  const b = body as ChristmasListInput;
  const row = await c.env.DB.prepare(
    `INSERT INTO christmas_lists (name, emoji, position)
     VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM christmas_lists)) RETURNING id`,
  )
    .bind(b.name.trim(), cleanText(b.emoji))
    .first<{ id: number }>();
  return c.json(row, 201);
});

publicNavidad.patch('/lists/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await json(c);
  const error = id === null ? 'Persona inválida' : validateList(body, true);
  if (error) return c.json({ error }, 400);
  const b = body as Partial<ChristmasListInput>;
  const res = await c.env.DB.prepare(
    `UPDATE christmas_lists SET name = COALESCE(?, name), emoji = CASE WHEN ? THEN ? ELSE emoji END WHERE id = ?`,
  )
    .bind(b.name?.trim() ?? null, b.emoji !== undefined ? 1 : 0, cleanText(b.emoji), id)
    .run();
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

/** Borra a la persona y todos sus regalos. */
publicNavidad.delete('/lists/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Persona inválida' }, 400);
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM christmas_items WHERE list_id = ?').bind(id),
    db.prepare('DELETE FROM christmas_lists WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

/** Un regalo nuevo queda al final de la lista de esa persona. */
publicNavidad.post('/lists/:id/items', async (c) => {
  const listId = idParam(c.req.param('id'));
  const body = await json(c);
  const error = listId === null ? 'Persona inválida' : validateChristmasItem(body, false);
  if (error) return c.json({ error }, 400);
  const counts = await c.env.DB.prepare(
    'SELECT (SELECT COUNT(*) FROM christmas_lists WHERE id = ?1) AS list, (SELECT COUNT(*) FROM christmas_items WHERE list_id = ?1) AS items',
  )
    .bind(listId)
    .first<{ list: number; items: number }>();
  if (!counts?.list) return c.json({ error: 'not_found' }, 404);
  if (counts.items >= CHRISTMAS_LIMITS.maxItemsPerList) return c.json({ error: 'Esta lista ya tiene demasiados regalos' }, 400);
  const b = body as ChristmasItemInput;
  const row = await c.env.DB.prepare(
    `INSERT INTO christmas_items (list_id, name, note, url, image_url, price, position)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COALESCE(MAX(position), -1) + 1 FROM christmas_items WHERE list_id = ?1)) RETURNING id`,
  )
    .bind(listId, b.name.trim(), cleanText(b.note), cleanText(b.url), cleanText(b.imageUrl), b.price ?? null)
    .first<{ id: number }>();
  return c.json(row, 201);
});

publicNavidad.patch('/items/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await json(c);
  const error = id === null ? 'Regalo inválido' : validateChristmasItem(body, true);
  if (error) return c.json({ error }, 400);
  const b = body as Partial<ChristmasItemInput>;
  // Solo cambian los campos que vienen; null o '' los borra
  const sets: string[] = [];
  const values: unknown[] = [];
  const set = (column: string, value: unknown) => {
    sets.push(`${column} = ?`);
    values.push(value);
  };
  if (b.name !== undefined) set('name', b.name.trim());
  if (b.note !== undefined) set('note', cleanText(b.note));
  if (b.url !== undefined) set('url', cleanText(b.url));
  if (b.imageUrl !== undefined) set('image_url', cleanText(b.imageUrl));
  if (b.price !== undefined) set('price', b.price);
  const res = await c.env.DB.prepare(`UPDATE christmas_items SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...values, id)
    .run();
  if (!res.meta.changes) return c.json({ error: 'not_found' }, 404);
  return c.json({ ok: true });
});

publicNavidad.delete('/items/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === null) return c.json({ error: 'Regalo inválido' }, 400);
  await c.env.DB.prepare('DELETE FROM christmas_items WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

/** Nombre, imagen y precio desde el link de una tienda, como en la wishlist. */
publicNavidad.post('/preview', async (c) => {
  const body = (await json(c)) as { url?: unknown } | null;
  const url = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!isSafePublicUrl(url)) return c.json({ error: 'El link no es válido' }, 400);
  return c.json<ProductMeta>(await readProductMeta(url));
});

/** El torneo familiar (plan/23-torneo.md), detrás de la misma contraseña. */
publicNavidad.route('/torneo', torneo);
