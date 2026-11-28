import { ExternalLink, Gift, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { feel } from '../cats/catBus';
import { CatAmountControl } from '../cats/CatAmountControl';
import { formatCLP } from '../app/format';
import { ThemeToggle } from '../components/ThemeToggle';
import type { ChristmasList, ChristmasLogin, ChristmasResponse } from '../shared/navidad';

// Wishlists navideñas de la familia, solo lectura y con contraseña (plan/16-navidad.md)

const TOKEN_KEY = 'navidad-token';
const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';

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

type State =
  | { step: 'loading' }
  | { step: 'login'; error?: string }
  | { step: 'ready'; lists: ChristmasList[] }
  | { step: 'unavailable'; error: string };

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
  const [state, setState] = useState<State>(token ? { step: 'loading' } : { step: 'login' });

  useEffect(() => {
    if (!token) return;
    let stale = false;
    fetch('/api/public/navidad', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (stale) return;
        if (res.status === 401) {
          // Cambió la contraseña: se vuelve a pedir
          storage.set(null);
          setToken(null);
          return setState({ step: 'login' });
        }
        const data = await res.json().catch(() => null);
        if (!res.ok) return setState({ step: 'unavailable', error: data?.error ?? `Error ${res.status}` });
        setState({ step: 'ready', lists: (data as ChristmasResponse).lists });
      })
      .catch(() => !stale && setState({ step: 'unavailable', error: 'No hay conexión. Intenta de nuevo en un rato.' }));
    return () => {
      stale = true;
    };
  }, [token]);

  async function login(password: string) {
    const res = await fetch('/api/public/navidad/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (!res?.ok) {
      if (res?.status === 401) feel('triste', { message: 'Esa no es… prueba otra vez', cooldownMs: 0 });
      return setState({ step: 'login', error: data?.error ?? 'No hay conexión. Intenta de nuevo.' });
    }
    const { token } = data as ChristmasLogin;
    storage.set(token);
    setState({ step: 'loading' });
    setToken(token);
    feel('enamorado', { message: '¡Feliz Navidad! 🎄', cooldownMs: 0 });
  }

  function logout() {
    storage.set(null);
    setToken(null);
    setState({ step: 'login' });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-bar/80 backdrop-blur-md border-b border-line">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <span className="text-lg font-bold text-accent truncate">🎄 Navidad en familia</span>
          <div className="flex items-center gap-1 shrink-0">
            <CatAmountControl />
            <ThemeToggle />
            {state.step === 'ready' && (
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
        {state.step === 'loading' && <p className="text-ink-muted text-center py-16">Abriendo los regalos…</p>}
        {state.step === 'login' && <LoginForm error={state.error} onSubmit={login} />}
        {state.step === 'unavailable' && <p className={`${card} p-6 text-center text-ink-muted`}>{state.error}</p>}
        {state.step === 'ready' && <Lists lists={state.lists} />}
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
        className="w-full h-12 bg-card rounded-xl border border-line px-4 text-base text-ink placeholder:text-ink-faint focus:border-mark focus:outline-none"
      />
      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2">{error}</p>}
      <button
        type="submit"
        disabled={sending || !password.trim()}
        className="w-full h-12 bg-accent text-on-accent rounded-full font-medium hover:bg-accent-hover disabled:opacity-50"
      >
        {sending ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}

function Lists({ lists }: { lists: ChristmasList[] }) {
  const [selected, setSelected] = useState(lists[0]?.id);
  const list = lists.find((l) => l.id === selected) ?? lists[0];

  if (!list) {
    return (
      <div className={`${card} p-8 text-center text-ink-muted`}>
        <Gift className="mx-auto mb-2 text-accent" size={32} />
        Todavía no hay listas. ¡Pronto!
      </div>
    );
  }

  return (
    <>
      {/* Una persona a la vez; los chips se desplazan de lado si no caben */}
      <div role="tablist" aria-label="Personas" className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-2 mb-4 [scrollbar-width:none]">
        {lists.map((l) => {
          const active = l.id === list.id;
          return (
            <button
              key={l.id}
              role="tab"
              aria-selected={active}
              onClick={() => setSelected(l.id)}
              className={`shrink-0 h-10 px-4 rounded-full border text-sm font-medium whitespace-nowrap transition-colors ${
                active ? 'bg-accent text-on-accent border-accent' : 'bg-card text-ink-soft border-line hover:bg-card-hover'
              }`}
            >
              {l.emoji && <span className="mr-1.5">{l.emoji}</span>}
              {l.name}
            </button>
          );
        })}
      </div>

      <h1 className="text-2xl font-bold text-ink">
        {list.emoji && <span className="mr-2">{list.emoji}</span>}
        {list.name}
      </h1>
      <p className="text-ink-muted mb-4">
        {list.items.length === 0 ? 'Todavía no pide nada.' : list.items.length === 1 ? '1 regalo' : `${list.items.length} regalos`}
      </p>

      <ul role="tabpanel" className="space-y-3">
        {list.items.map((item) => (
          <li key={item.id} className={`${card} p-3 flex gap-3`}>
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
            </div>
          </li>
        ))}
      </ul>
    </>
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
