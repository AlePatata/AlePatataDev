import { Cake, Send } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { feel } from '../cats/catBus';
import { Layout } from '../components/Layout';
import { WordCloud } from '../components/WordCloud';
import { cumpleApi } from './cumple/api';
import { stamp, useActivityLoad, useCumpleLive, useOnScreen, type LiveStatus, type Stamped } from './cumple/useCumpleLive';
import { KaraokeActivity } from './cumple/KaraokeActivity';
import { PizarraActivity } from './cumple/PizarraActivity';
import { WordleActivity } from './cumple/WordleActivity';
import { BIRTHDAY, CUMPLE_LIMITS, countdown, type CumpleState } from '../shared/cumple';
import type { LiveCloud } from '../shared/cumpleLive';

// Cuenta regresiva del cum y actividades para los invitados (plan/17-cumple.md)

const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';
const target = new Date(BIRTHDAY).getTime();

/** Título y `noindex` mientras la página está abierta. */
function usePageMeta() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const title = document.title;
    document.title = 'Mi cum 🎂';
    return () => {
      meta.remove();
      document.title = title;
    };
  }, []);
}

export default function Cumple() {
  usePageMeta();
  // Una sola conexión para las tres actividades (plan/20-cumple-en-vivo.md)
  const { live, status } = useCumpleLive();
  const fallback = status === 'fallback';
  return (
    <Layout>
      <div className="w-full max-w-3xl mx-auto px-4 py-8 space-y-8">
        <Countdown />
        <section aria-labelledby="actividades" className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="actividades" className="text-xl font-bold text-ink">
              Actividades
            </h2>
            <LiveBadge status={status} />
          </div>
          <Slot>{(onScreen) => <WordleActivity live={live.wordle} poll={fallback && onScreen} />}</Slot>
          <Slot>{(onScreen) => <WordCloudActivity live={live.cloud} poll={fallback && onScreen} />}</Slot>
          <Slot>{(onScreen) => <PizarraActivity live={live.board} poll={fallback && onScreen} />}</Slot>
          <Slot>{(onScreen) => <KaraokeActivity live={live.karaoke} poll={fallback && onScreen} />}</Slot>
        </section>
      </div>
    </Layout>
  );
}

/** Envuelve una actividad para saber si está en pantalla (el plan B solo pregunta por esas). */
function Slot({ children }: { children: (onScreen: boolean) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(ref);
  return <div ref={ref}>{children(onScreen)}</div>;
}

function LiveBadge({ status }: { status: LiveStatus }) {
  if (status === 'connecting') return null;
  if (status === 'live') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-ink-muted">
        <span className="size-2 rounded-full bg-accent motion-safe:animate-pulse" aria-hidden="true" />
        En vivo
      </span>
    );
  }
  return (
    <span className="text-xs text-ink-faint" role="status">
      Reconectando…
    </span>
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
    if (left.done) feel('orgulloso', { message: '¡Hoy es mi cumple! 🎉', cooldownMs: 0 });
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
            <h1 className="text-2xl font-bold text-ink">Quedan solo...</h1>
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

function WordCloudActivity({ live, poll }: { live: Stamped<LiveCloud> | undefined; poll: boolean }) {
  const [own, setOwn] = useState<Stamped<CumpleState>>();
  const [loadError, setLoadError] = useState<string>();
  const [word, setWord] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  // Lo propio (cuántas palabras mandé) por HTTP; la nube llega en vivo
  const reload = useActivityLoad(
    () =>
      cumpleApi<CumpleState>('').then(
        (s) => {
          setOwn(stamp(s));
          setLoadError(undefined);
        },
        (e) => setLoadError(e.message),
      ),
    poll,
  );
  const loaded = !!own;
  const questionId = own?.value.question?.id;
  const liveQuestionId = live?.value.question?.id;
  // Otra pregunta en pantalla: hay que volver a pedir cuántas palabras me quedan en esa
  useEffect(() => {
    if (loaded && live && liveQuestionId !== questionId) reload();
  }, [live, loaded, liveQuestionId, questionId, reload]);

  // La nube, de lo más nuevo: lo que llegó en vivo o la respuesta a mi propia palabra
  const state =
    own &&
    (live && live.at > own.at && liveQuestionId === questionId
      ? { ...own.value, question: live.value.question, words: live.value.words }
      : own.value);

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
      setOwn(stamp(await cumpleApi<CumpleState>('/answers', { questionId: question.id, word })));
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
