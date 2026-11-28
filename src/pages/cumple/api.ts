// Llamadas a /api/public/cumple desde /cum (plan/17-cumple.md, plan/18-pizarra.md)

/** Id al azar de este navegador: limita las palabras de la nube y los cuadritos de la pizarra. */
const voter = (() => {
  const KEY = 'cumple-voter';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    // Sin localStorage dura lo que dure la pestaña
    return crypto.randomUUID();
  }
})();

/** Error de la API con lo que respondió (p. ej. `waitMs` de la pizarra). */
export class CumpleError extends Error {
  readonly data: Record<string, unknown> | null;
  constructor(message: string, data: Record<string, unknown> | null) {
    super(message);
    this.data = data;
  }
}

export async function cumpleApi<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/public/cumple${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Cumple-Voter': voter, ...(body !== undefined && { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error('No hay conexión. Intenta de nuevo.');
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new CumpleError(data?.error ?? `Error ${res.status}`, data);
  return data as T;
}

/** Llama a `load` ahora, cada `ms` y al volver a la pestaña, solo mientras se ve. */
export function startPolling(load: () => void, ms: number): () => void {
  const tick = () => document.visibilityState === 'visible' && load();
  tick();
  const timer = setInterval(tick, ms);
  document.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}
