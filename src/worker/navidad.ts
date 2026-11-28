import { Hono } from 'hono';
import type { ChristmasItem, ChristmasList, ChristmasLogin, ChristmasResponse } from '../shared/navidad';
import type { AppEnv } from './auth';
import { bearerToken, christmasToken, passwordMatches, safeEqual } from './navidadLogic';

/**
 * Wishlists navideñas de la familia (plan/16-navidad.md). Pública para Access (Bypass en
 * `/api/public/*`), pero protegida con `FAMILY_PASSWORD`. Solo lectura.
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

publicNavidad.get('/', async (c) => {
  const token = bearerToken(c.req.header('Authorization'));
  if (!token || !safeEqual(token, await christmasToken(c.env.FAMILY_PASSWORD!))) return c.json({ error: 'unauthorized' }, 401);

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
