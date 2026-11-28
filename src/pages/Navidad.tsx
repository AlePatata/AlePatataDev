import { ExternalLink, Gift, Link2, LogOut, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { feel } from '../cats/catBus';
import { CatAmountControl } from '../cats/CatAmountControl';
import { formatCLP } from '../app/format';
import { ThemeToggle } from '../components/ThemeToggle';
import type { ChristmasItem, ChristmasItemInput, ChristmasList, ChristmasListInput, ChristmasLogin, ChristmasResponse } from '../shared/navidad';
import type { ProductMeta } from '../shared/wishlist';

// Wishlists navideñas de la familia: quien sabe la contraseña ve y edita todo (plan/16-navidad.md)

const TOKEN_KEY = 'navidad-token';
const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';
const input =
  'w-full h-11 bg-card rounded-lg border border-line px-3 text-base text-ink placeholder:text-ink-faint focus:border-mark focus:outline-none';
const iconButton = 'size-10 flex items-center justify-center rounded-full text-ink-faint hover:text-ink-muted hover:bg-card-hover';
const primary = 'h-10 px-4 bg-accent text-on-accent rounded-full text-sm font-medium hover:bg-accent-hover disabled:opacity-50';
const secondary = 'h-10 px-4 bg-card text-ink border border-line rounded-full text-sm hover:bg-card-hover';

// localStorage puede fallar (modo privado, datos bloqueados): sin él solo se pide la contraseña cada vez
const storage = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string | null) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* nada */
    }
  },
};

/** Error con el código HTTP, para saber cuándo volver a pedir la contraseña. */
class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;

function makeApi(token: string): Api {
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

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Pide que la página no aparezca en buscadores mientras está abierta. */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const title = document.title;
    document.title = 'Navidad en familia';
    return () => {
      meta.remove();
      document.title = title;
    };
  }, []);
}

export default function Navidad() {
  useNoIndex();
  const [token, setToken] = useState(storage.get);
  const [loginError, setLoginError] = useState<string>();
  const api = useMemo(() => (token ? makeApi(token) : null), [token]);

  const logout = useCallback(() => {
    storage.set(null);
    setToken(null);
  }, []);

  async function login(password: string) {
    const res = await fetch('/api/public/navidad/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) {
      if (res?.status === 401) feel('triste', { message: 'Esa no es… prueba otra vez', cooldownMs: 0 });
      return setLoginError(data?.error ?? 'No hay conexión. Intenta de nuevo.');
    }
    const { token } = data as ChristmasLogin;
    storage.set(token);
    setLoginError(undefined);
    setToken(token);
    feel('enamorado', { message: '¡Feliz Navidad! 🎄', cooldownMs: 0 });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-bar/80 backdrop-blur-md border-b border-line">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <span className="text-lg font-bold text-accent truncate">🎄 Navidad en familia</span>
          <div className="flex items-center gap-1 shrink-0">
            <CatAmountControl />
            <ThemeToggle />
            {token && (
              <button
                type="button"
                onClick={logout}
                aria-label="Salir"
                title="Salir"
                className="p-2 rounded-full text-ink hover:text-accent hover:bg-soft transition-colors"
              >
                <LogOut size={20} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6">
        {api ? <Board api={api} onUnauthorized={logout} /> : <LoginForm error={loginError} onSubmit={login} />}
      </main>
    </div>
  );
}

function LoginForm({ error, onSubmit }: { error?: string; onSubmit: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [sending, setSending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) return;
    setSending(true);
    await onSubmit(password);
    setSending(false);
  }

  return (
    <form onSubmit={submit} className={`${card} max-w-sm mx-auto mt-8 p-6 space-y-4 text-center`}>
      <Gift className="mx-auto text-accent" size={40} />
      <div>
        <h1 className="text-2xl font-bold text-ink">Las wishlists de Navidad</h1>
        <p className="text-ink-soft mt-1">Escribe la contraseña de la familia para verlas.</p>
      </div>
      <input
        type="password"
        autoComplete="current-password"
        autoFocus
        aria-label="Contraseña"
        placeholder="Contraseña"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={`${input} h-12 rounded-xl px-4`}
      />
      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2">{error}</p>}
      <button type="submit" disabled={sending || !password.trim()} className={`${primary} w-full h-12 text-base`}>
        {sending ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}

/** Qué formulario está abierto: solo uno a la vez. */
type Editing = { kind: 'newList' } | { kind: 'list'; id: number } | { kind: 'newItem' } | { kind: 'item'; id: number } | null;

function Board({ api, onUnauthorized }: { api: Api; onUnauthorized: () => void }) {
  const [lists, setLists] = useState<ChristmasList[]>();
  const [loadError, setLoadError] = useState<string>();
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<number>();
  const [editing, setEditing] = useState<Editing>(null);
  const [version, setVersion] = useState(0);

  const fail = useCallback(
    (e: unknown) => {
      // Cambió la contraseña: se vuelve a pedir
      if (e instanceof ApiError && e.status === 401) return onUnauthorized();
      return errorText(e);
    },
    [onUnauthorized],
  );

  useEffect(() => {
    api<ChristmasResponse>('')
      .then(({ lists }) => setLists(lists))
      .catch((e) => setLoadError(fail(e) ?? undefined));
  }, [api, version, fail]);

  const reload = () => setVersion((v) => v + 1);

  /** Guarda, cierra el formulario y recarga. Devuelve el error para mostrarlo en el formulario. */
  async function save<T>(action: () => Promise<T>): Promise<string | undefined> {
    setError(undefined);
    try {
      await action();
      setEditing(null);
      reload();
    } catch (e) {
      return fail(e) ?? undefined;
    }
  }

  async function remove(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError(fail(e) ?? undefined);
    }
    reload();
  }

  if (loadError) return <p className={`${card} p-6 text-center text-ink-muted`}>{loadError}</p>;
  if (!lists) return <p className="text-ink-muted text-center py-16">Abriendo los regalos…</p>;

  const list = lists.find((l) => l.id === selected) ?? lists[0];

  return (
    <>
      {/* Una persona a la vez; los chips se desplazan de lado si no caben */}
      <div role="tablist" aria-label="Personas" className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-2 mb-4 [scrollbar-width:none]">
        {lists.map((l) => {
          const active = l.id === list?.id;
          return (
            <button
              key={l.id}
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelected(l.id);
                setEditing(null);
              }}
              className={`shrink-0 h-10 px-4 rounded-full border text-sm font-medium whitespace-nowrap transition-colors ${
                active ? 'bg-accent text-on-accent border-accent' : 'bg-card text-ink-soft border-line hover:bg-card-hover'
              }`}
            >
              {l.emoji && <span className="mr-1.5">{l.emoji}</span>}
              {l.name}
            </button>
          );
        })}
        <button
          onClick={() => setEditing({ kind: 'newList' })}
          className="shrink-0 h-10 px-4 rounded-full border border-dashed border-line text-sm text-ink-muted whitespace-nowrap hover:text-accent hover:bg-card-hover flex items-center gap-1.5"
        >
          <UserPlus size={16} /> Agregar persona
        </button>
      </div>

      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-4 py-3 mb-4">{error}</p>}

      {editing?.kind === 'newList' && (
        <ListForm
          onCancel={() => setEditing(null)}
          onSave={(body) =>
            save(async () => {
              const { id } = await api<{ id: number }>('/lists', { method: 'POST', body });
              setSelected(id);
            })
          }
        />
      )}

      {!list && editing?.kind !== 'newList' && (
        <div className={`${card} p-8 text-center text-ink-muted`}>
          <Gift className="mx-auto mb-2 text-accent" size={32} />
          Todavía no hay listas. Agrega a la primera persona.
        </div>
      )}

      {list && editing?.kind !== 'newList' && (
        <>
          {editing?.kind === 'list' && editing.id === list.id ? (
            <ListForm
              list={list}
              onCancel={() => setEditing(null)}
              onSave={(body) => save(() => api(`/lists/${list.id}`, { method: 'PATCH', body }))}
            />
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-ink break-words">
                  {list.emoji && <span className="mr-2">{list.emoji}</span>}
                  {list.name}
                </h1>
                <p className="text-ink-muted">
                  {list.items.length === 0 ? 'Todavía no pide nada.' : list.items.length === 1 ? '1 regalo' : `${list.items.length} regalos`}
                </p>
              </div>
              <div className="flex shrink-0 -mr-2">
                <button aria-label={`Editar a ${list.name}`} onClick={() => setEditing({ kind: 'list', id: list.id })} className={iconButton}>
                  <Pencil size={18} />
                </button>
                <button
                  aria-label={`Borrar a ${list.name}`}
                  onClick={() =>
                    confirm(`¿Borrar a ${list.name} y todos sus regalos?`) &&
                    remove(async () => {
                      await api(`/lists/${list.id}`, { method: 'DELETE' });
                      setSelected(undefined);
                    })
                  }
                  className={iconButton}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          )}

          <ul role="tabpanel" className="space-y-3 mt-4">
            {list.items.map((item) =>
              editing?.kind === 'item' && editing.id === item.id ? (
                <li key={item.id} className={`${card} p-4`}>
                  <ItemForm
                    api={api}
                    item={item}
                    onCancel={() => setEditing(null)}
                    onSave={(body) => save(() => api(`/items/${item.id}`, { method: 'PATCH', body }))}
                  />
                </li>
              ) : (
                <ItemCard
                  key={item.id}
                  item={item}
                  onEdit={() => setEditing({ kind: 'item', id: item.id })}
                  onDelete={() => confirm(`¿Borrar "${item.name}"?`) && remove(() => api(`/items/${item.id}`, { method: 'DELETE' }))}
                />
              ),
            )}
          </ul>

          {editing?.kind === 'newItem' ? (
            <div className={`${card} p-4 mt-3`}>
              <ItemForm
                api={api}
                onCancel={() => setEditing(null)}
                onSave={(body) =>
                  save(async () => {
                    await api(`/lists/${list.id}/items`, { method: 'POST', body });
                    feel('enamorado', { cooldownMs: 0 });
                  })
                }
              />
            </div>
          ) : (
            <button onClick={() => setEditing({ kind: 'newItem' })} className={`${primary} mt-4 w-full h-12 flex items-center justify-center gap-2`}>
              <Plus size={18} /> Agregar regalo para {list.name}
            </button>
          )}
        </>
      )}
    </>
  );
}

function ItemCard({ item, onEdit, onDelete }: { item: ChristmasItem; onEdit: () => void; onDelete: () => void }) {
  return (
    <li className={`${card} p-3 flex gap-3`}>
      <Thumb src={item.imageUrl} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-medium text-ink break-words">
            {item.url ? (
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:text-accent">
                {item.name} <ExternalLink size={14} className="inline -mt-0.5 text-accent" />
              </a>
            ) : (
              item.name
            )}
          </h2>
          {item.price != null && <span className="font-semibold text-ink whitespace-nowrap">{formatCLP(item.price)}</span>}
        </div>
        {item.note && <p className="text-sm text-ink-muted mt-0.5 break-words">{item.note}</p>}
        <div className="flex justify-end -mr-2 -mb-1">
          <button aria-label={`Editar "${item.name}"`} onClick={onEdit} className={iconButton}>
            <Pencil size={16} />
          </button>
          <button aria-label={`Borrar "${item.name}"`} onClick={onDelete} className={iconButton}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </li>
  );
}

function ListForm({
  list,
  onSave,
  onCancel,
}: {
  list?: ChristmasList;
  onSave: (body: ChristmasListInput) => Promise<string | undefined>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(list?.name ?? '');
  const [emoji, setEmoji] = useState(list?.emoji ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const err = await onSave({ name, emoji: emoji.trim() || null });
    setError(err);
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className={`${card} p-4 mb-4 space-y-3`}>
      <div className="flex gap-2">
        <input
          aria-label="Emoji"
          placeholder="🎁"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          maxLength={16}
          className={`${input} w-16 shrink-0 text-center`}
        />
        <input required autoFocus aria-label="Nombre" placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={input} />
      </div>
      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={secondary}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={primary}>
          {saving ? 'Guardando…' : list ? 'Guardar' : 'Agregar'}
        </button>
      </div>
    </form>
  );
}

/** "49.990" → 49990; vacío → null */
const parseCLP = (s: string) => (s.trim() ? Number(s.replace(/\D/g, '') || NaN) : null);

function ItemForm({
  api,
  item,
  onSave,
  onCancel,
}: {
  api: Api;
  item?: ChristmasItem;
  onSave: (body: ChristmasItemInput) => Promise<string | undefined>;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(item?.url ?? '');
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item?.price != null ? item.price.toLocaleString('es-CL') : '');
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? '');
  const [note, setNote] = useState(item?.note ?? '');
  const [reading, setReading] = useState<'idle' | 'reading' | 'done' | 'empty'>('idle');
  const [lastRead, setLastRead] = useState(item?.url ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  /** Completa lo que esté vacío con lo que se pueda leer de la página de la tienda. */
  async function readLink(value = url) {
    const link = value.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(link) || link === lastRead) return;
    setLastRead(link);
    setReading('reading');
    try {
      const meta = await api<ProductMeta>('/preview', { method: 'POST', body: { url: link } });
      if (meta.title) setName((n) => n || meta.title!);
      if (meta.price != null) setPrice((p) => p || meta.price!.toLocaleString('es-CL'));
      if (meta.imageUrl) setImageUrl((i) => i || meta.imageUrl!);
      setReading(meta.title || meta.imageUrl || meta.price != null ? 'done' : 'empty');
    } catch {
      setReading('empty');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = parseCLP(price);
    if (value !== null && !Number.isSafeInteger(value)) return setError('Escribe el precio en pesos');
    setSaving(true);
    setError(undefined);
    const err = await onSave({ name, price: value, url: url.trim() || null, imageUrl: imageUrl.trim() || null, note: note.trim() || null });
    setError(err);
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1">
        <span className="text-sm text-ink-soft">Link de la tienda (opcional)</span>
        <div className="flex gap-2">
          <input
            type="url"
            inputMode="url"
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onPaste={(e) => readLink(e.clipboardData.getData('text'))}
            onBlur={() => readLink()}
            className={input}
          />
          <button type="button" onClick={() => readLink()} aria-label="Leer link" className="w-11 shrink-0 flex items-center justify-center rounded-lg border border-line text-accent hover:bg-card-hover">
            <Link2 size={18} />
          </button>
        </div>
        <span className="block text-xs text-ink-muted">
          {reading === 'reading' && 'Leyendo la página…'}
          {reading === 'done' && 'Listo: revisa lo que se completó.'}
          {reading === 'empty' && 'Esta tienda no entregó datos; complétalos a mano.'}
          {reading === 'idle' && 'Al pegarlo se completan el nombre, la imagen y el precio, si la tienda los publica.'}
        </span>
      </label>

      <div className="flex gap-3">
        <Thumb src={imageUrl.trim() || null} />
        <div className="flex-1 min-w-0 space-y-3">
          <input required placeholder="Qué regalo es" aria-label="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} className={input} />
          <input inputMode="numeric" placeholder="Precio (opcional)" aria-label="Precio en pesos" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
        </div>
      </div>

      <input placeholder="Link de la imagen (opcional)" aria-label="Link de la imagen" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className={input} />
      <textarea
        placeholder="Nota (opcional): talla, color, dónde se encuentra…"
        aria-label="Nota"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={2}
        className={`${input} h-auto py-2`}
      />

      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={secondary}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={primary}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

/** Imagen de la tienda; si no carga (o no hay), un ícono. */
function Thumb({ src }: { src: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = src && failed !== src;
  return (
    <div className="size-20 shrink-0 rounded-xl bg-soft overflow-hidden flex items-center justify-center">
      {show ? (
        <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setFailed(src)} className="size-full object-cover" />
      ) : (
        <Gift className="text-ink-faint" size={28} />
      )}
    </div>
  );
}
