import type { Context } from 'hono';
import type { LiveShared } from '../shared/cumpleLive';
import type { AppEnv } from './auth';

// Avisos al Durable Object de /cum en vivo (plan/20-cumple-en-vivo.md)

export type LiveKind = keyof LiveShared;

/** La única instancia del objeto. */
export const liveStub = (env: AppEnv['Bindings']) => env.CUMPLE_LIVE.get(env.CUMPLE_LIVE.idFromName('cumple'));

/**
 * Después de un cambio: manda al objeto el pedazo nuevo (si ya se calculó) o le pide que lo lea de D1.
 * Va en segundo plano: si falla, la acción igual quedó guardada.
 */
export function notifyLive(c: Context<AppEnv>, change: Partial<LiveShared> | LiveKind[]) {
  const stub = liveStub(c.env);
  const done = Array.isArray(change) ? stub.refresh(change) : stub.publish(change);
  c.executionCtx.waitUntil(Promise.resolve(done).catch((e: unknown) => console.error('cumple en vivo:', e)));
}
