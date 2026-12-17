// Lo que comparten las wishlists y el torneo de /navidad: la API con el token de la familia y los estilos.

export const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';
export const input =
  'w-full h-11 bg-card rounded-lg border border-line px-3 text-base text-ink placeholder:text-ink-faint focus:border-mark focus:outline-none';
/** Un campo angosto al lado de otro (emoji, puntos): sin `w-full`, que le ganaría a `w-16`. */
export const narrowInput = input.replace('w-full', 'w-16 shrink-0');
export const iconButton = 'size-10 flex items-center justify-center rounded-full text-ink-faint hover:text-ink-muted hover:bg-card-hover';
export const primary = 'h-10 px-4 bg-accent text-on-accent rounded-full text-sm font-medium hover:bg-accent-hover disabled:opacity-50';
export const secondary = 'h-10 px-4 bg-card text-ink border border-line rounded-full text-sm hover:bg-card-hover disabled:opacity-50';
export const errorBox = 'text-sm text-danger bg-danger-soft rounded-lg px-3 py-2';

/** Error con el código HTTP, para saber cuándo volver a pedir la contraseña. */
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;

export function makeApi(token: string): Api {
  return async (path, init) => {
    const res = await fetch(`/api/public/navidad${path}`, {
      method: init?.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init?.body !== undefined && { 'content-type': 'application/json' }) },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    }).catch(() => {
      throw new ApiError('No hay conexión. Intenta de nuevo.', 0);
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(data?.error ?? `Error ${res.status}`, res.status);
    return data;
  };
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** localStorage puede fallar (modo privado, datos bloqueados): sin él se usa el valor por defecto. */
export const saved = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string | null) => {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      /* nada */
    }
  },
};
