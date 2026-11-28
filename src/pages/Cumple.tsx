import { Cake, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { feel } from '../cats/catBus';
import { CatAmountControl } from '../cats/CatAmountControl';
import { ThemeToggle } from '../components/ThemeToggle';
import { WordCloud } from '../components/WordCloud';
import { BIRTHDAY, CUMPLE_LIMITS, countdown, type CumpleState } from '../shared/cumple';

// Cuenta regresiva del cumple y actividades para los invitados (plan/17-cumple.md)

const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';
const POLL_MS = 4000;
const target = new Date(BIRTHDAY).getTime();

/** Id al azar de este navegador, para no aceptar más de 3 palabras por persona. */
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

async function cumpleApi(path: string, body?: unknown): Promise<CumpleState> {
  const res = await fetch(`/api/public/cumple${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'X-Cumple-Voter': voter, ...(body !== undefined && { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error('No hay conexión. Intenta de nuevo.');
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Error ${res.status}`);
  return data;
}

/** Título y `noindex` mientras la página está abierta. */
function usePageMeta() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const title = document.title;
    document.title = 'Mi cumple 🎂';
    return () => {
      meta.remove();
      document.title = title;
    };
  }, []);
}

export default function Cumple() {
  usePageMeta();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-bar/80 backdrop-blur-md border-b border-line">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <a href="/" className="text-lg font-bold text-accent truncate">
            🎂 Mi cumple
          </a>
          <div className="flex items-center gap-1 shrink-0">
            <CatAmountControl />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 space-y-8">
        <Countdown />
        <section aria-labelledby="actividades" className="space-y-4">
          <h2 id="actividades" className="text-xl font-bold text-ink">
            Actividades
          </h2>
          <WordCloudActivity />
        </section>
      </main>
    </div>
  );
}

const UNITS = [
  ['days', 'días'],
  ['hours', 'horas'],
  ['minutes', 'min'],
  ['seconds', 'seg'],
] as const;

function Countdown() {
  const [now, setNow] = useState(Date.now);
  const left = countdown(now, target);

  useEffect(() => {
    if (left.done) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [left.done]);

  useEffect(() => {
    if (left.done) feel('enamorado', { message: '¡Hoy es mi cumple! 🎉', cooldownMs: 0 });
  }, [left.done]);

  const date = new Date(target).toLocaleDateString('es-CL', {
    timeZone: 'America/Santiago',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <section className={`${card} p-6 text-center space-y-5`} aria-label="Cuenta regresiva">
      <Cake className="mx-auto text-accent" size={40} />
      {left.done ? (
        <div>
          <h1 className="text-3xl font-bold text-ink">¡Hoy es mi cumple! 🎉</h1>
          <p className="text-ink-soft mt-1">Gracias por venir 💖</p>
        </div>
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-bold text-ink">Falta para mi cumple</h1>
            <p className="text-ink-soft mt-1 first-letter:uppercase">{date}</p>
          </div>
          {/* El lector de pantalla no anuncia cada segundo: lee el texto completo solo al enfocarlo */}
          <div className="grid grid-cols-4 gap-2 sm:gap-4" role="timer" aria-live="off">
            {UNITS.map(([unit, label]) => (
              <div key={unit} className="rounded-xl bg-soft py-3">
                <div className="text-3xl sm:text-5xl font-bold tabular-nums text-accent">
                  {String(left[unit]).padStart(unit === 'days' ? 1 : 2, '0')}
                </div>
                <div className="text-xs sm:text-sm text-ink-muted">{label}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function WordCloudActivity() {
  const [state, setState] = useState<CumpleState>();
  const [loadError, setLoadError] = useState<string>();
  const [word, setWord] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  // Se actualiza sola mientras la pestaña está a la vista
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      cumpleApi('').then(
        (s) => {
          if (cancelled) return;
          setState(s);
          setLoadError(undefined);
        },
        (e) => !cancelled && setLoadError(e.message),
      );
    };
    load();
    const timer = setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);

  if (!state) {
    return <p className={`${card} p-6 text-center text-ink-muted`}>{loadError ?? 'Cargando…'}</p>;
  }
  const { question, words, mine } = state;
  if (!question) {
    return <p className={`${card} p-6 text-center text-ink-muted`}>Todavía no hay actividades. ¡Vuelve más cerca del día! 🎈</p>;
  }

  const left = CUMPLE_LIMITS.maxWordsPerVoter - mine;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!word.trim() || !question) return;
    setSending(true);
    setError(undefined);
    try {
      setState(await cumpleApi('/answers', { questionId: question.id, word }));
      setWord('');
      if (left === 1) feel('orgulloso', { message: '¡Gracias por tus palabras!', cooldownMs: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={`${card} p-4 sm:p-6 space-y-4`}>
      <h3 className="text-lg font-semibold text-ink text-center">{question.prompt}</h3>
      {question.open && left > 0 ? (
        <form onSubmit={submit} className="space-y-2">
          <div className="flex gap-2">
            <input
              value={word}
              onChange={(e) => setWord(e.target.value)}
              maxLength={CUMPLE_LIMITS.maxWord}
              aria-label="Tu palabra"
              placeholder="Escribe una palabra"
              enterKeyHint="send"
              className="flex-1 min-w-0 h-12 bg-card rounded-xl border border-line px-4 text-base text-ink placeholder:text-ink-faint focus:border-mark focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !word.trim()}
              aria-label="Enviar"
              className="h-12 px-4 flex items-center gap-1.5 bg-accent text-on-accent rounded-xl font-medium hover:bg-accent-hover disabled:opacity-50"
            >
              <Send size={18} />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </div>
          <p className="text-sm text-ink-muted">
            Te {left === 1 ? 'queda 1 palabra' : `quedan ${left} palabras`}.
          </p>
        </form>
      ) : (
        <p className="text-sm text-ink-muted text-center">
          {question.open ? '¡Ya mandaste tus palabras, gracias! 💖' : 'Las respuestas están cerradas.'}
        </p>
      )}
      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2">{error}</p>}
      <WordCloud words={words} empty="Sé la primera persona en escribir algo ✨" />
    </div>
  );
}
