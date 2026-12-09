import { Hono } from 'hono';
import { requireAuth, type AppEnv, type Secrets } from './auth';
import { cats, publicCats } from './cats';
import { cumpleAdmin, publicCumple } from './cumple';
import { giftsAdmin, publicGiftsRoutes } from './cumpleGifts';
import { cumpleWordleAdmin, publicCumpleWordle } from './cumpleWordle';
import { categories, rules } from './categories';
import { settings, summary, trends } from './dashboard';
import { hobbiesAdmin, publicHobbies } from './hobbies';
import { karaokeAdmin } from './karaoke';
import { liveStub } from './live';
import { publicNavidad } from './navidad';
import { statements } from './statements';
import { runSync } from './sync';
import { transactions } from './transactions';
import { wishlist } from './wishlist';

export { CumpleLive } from './cumpleLive';

const app = new Hono<AppEnv>().basePath('/api');

// Pública: se registra antes del middleware de autenticación
app.get('/health', async (c) => {
  // Confirma que el binding de D1 responde
  await c.env.DB.prepare('SELECT 1').first();
  return c.json({ ok: true });
});

// Lo de /hobbies, también público (Access tiene un Bypass solo para /api/public/*)
app.route('/public/hobbies', publicHobbies);
// Cómo se ve cada gatito, también público: salen en el portafolio (Access tiene un Bypass para /api/public/*)
app.route('/public/cats', publicCats);
// Wishlists navideñas: públicas para Access, pero con la contraseña de la familia (plan/16-navidad.md)
app.route('/public/navidad', publicNavidad);
// Cuenta regresiva del cumple: la nube de palabras es abierta para los invitados (plan/17-cumple.md)
// El Wordle diario del cumple, igual de abierto (plan/19-wordle.md)
// /cum en vivo: el WebSocket va directo al Durable Object (plan/20-cumple-en-vivo.md). Va antes de
// publicCumple para que su middleware no toque los headers de la respuesta 101.
app.get('/public/cumple/live', async (c) => {
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ error: 'Se necesita WebSocket' }, 426);
  const { success } = await c.env.CUMPLE_LIVE_LIMIT.limit({ key: c.req.header('CF-Connecting-IP') ?? 'local' });
  if (!success) return c.json({ error: 'Muchas conexiones desde esta red, espera un minuto' }, 429);
  return liveStub(c.env).fetch(c.req.raw);
});
app.route('/public/cumple/wordle', publicCumpleWordle);
// La lista de regalos: reservar y sugerir, sin cuenta (plan/22-regalos.md)
app.route('/public/cumple/gifts', publicGiftsRoutes);
app.route('/public/cumple', publicCumple);

app.use('*', requireAuth);

app.get('/me', (c) => c.json({ email: c.get('email'), role: c.get('role') }));
app.route('/statements', statements);
app.route('/transactions', transactions);
app.route('/categories', categories);
app.route('/rules', rules);
app.route('/settings', settings);
app.route('/summary', summary);
app.route('/trends', trends);
app.route('/wishlist', wishlist);
app.route('/hobbies', hobbiesAdmin);
app.route('/cats', cats);
app.route('/cumple/wordles', cumpleWordleAdmin);
app.route('/cumple/karaoke', karaokeAdmin);
app.route('/cumple/gifts', giftsAdmin);
app.route('/cumple', cumpleAdmin);

app.notFound((c) => c.json({ error: 'not_found' }, 404));

export default {
  fetch: app.fetch,
  // Cron de wrangler.jsonc: trae los datos de los hobbies (ver plan/13-hobbies.md)
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(runSync(env));
  },
} satisfies ExportedHandler<Env & Secrets>;
