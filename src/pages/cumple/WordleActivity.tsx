import { Delete, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { feel } from '../../cats/catBus';
import { WORDLE, normalizeWordle, type Mark, type WordleState } from '../../shared/cumpleWordle';
import { withMine, type LiveWordle } from '../../shared/cumpleLive';
import { CumpleError, cumpleApi } from './api';
import { stamp, useActivityLoad, type Stamped } from './useCumpleLive';

// Wordle diario del cumple: la palabra la elijo yo en Ajustes y se revisa en el servidor (plan/19-wordle.md)

const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';

// Clases completas para que Tailwind las genere
const TILE: Record<Mark, string> = {
  hit: 'bg-cum-hit border-cum-hit text-cum-ink',
  near: 'bg-cum-near border-cum-near text-cum-ink',
  miss: 'bg-cum-miss border-cum-miss text-cum-ink',
};
const MARK_NAME: Record<Mark, string> = { hit: 'en su lugar', near: 'en otro lugar', miss: 'no está' };
const RANK: Record<Mark, number> = { miss: 1, near: 2, hit: 3 };
const FACE =
  'absolute inset-0 grid place-items-center rounded-lg border-2 text-xl sm:text-2xl font-extrabold [backface-visibility:hidden]';

// Al enviar, las casillas se dan vuelta una tras otra (como en el original) y, si acertó, la fila salta
const FLIP_MS = 500;
const FLIP_STAGGER_MS = 250;
const HOP_MS = 400;
const HOP_STAGGER_MS = 100;
const lastDelay = (stagger: number, n: number) => stagger * (n - 1);
type Reveal = { row: number; hop: boolean };

const KEYS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];

const time = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit' });

export function WordleActivity({ live, poll }: { live: Stamped<LiveWordle> | undefined; poll: boolean }) {
  const [own, setOwn] = useState<Stamped<WordleState>>();
  const [loadError, setLoadError] = useState<string>();
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [shake, setShake] = useState(false);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const date = useRef<string>(undefined);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));

  function apply(s: WordleState) {
    // Si cambió el día, se empieza de cero
    if (date.current && date.current !== s.date) setTyped('');
    date.current = s.date;
    setOwn(stamp(s));
  }

  // Lo propio (mis intentos, mi puesto) por HTTP; el ranking llega en vivo
  const reload = useActivityLoad(
    () =>
      cumpleApi<WordleState>('/wordle').then(
        (s) => {
          apply(s);
          setLoadError(undefined);
        },
        (e) => setLoadError(e.message),
      ),
    poll,
  );
  const loadedDate = own?.value.date;
  const loadedLength = own?.value.length;
  const sameDay = !!live && live.value.date === loadedDate && live.value.length === loadedLength;
  // Día nuevo o cambió la palabra de hoy: se vuelve a pedir el tablero propio
  useEffect(() => {
    if (live && loadedDate !== undefined && !sameDay) reload();
  }, [live, loadedDate, sameDay, reload]);

  // El ranking, de lo más nuevo: lo que llegó en vivo o la respuesta a mi propio intento
  const state =
    own &&
    (live && sameDay && live.at > own.at
      ? { ...own.value, leaderboard: withMine(live.value.leaderboard, own.value.myRank), solvers: live.value.solvers }
      : own.value);

  const playing = !!state && state.length > 0 && !state.solved && state.guesses.length < state.maxTries;

  function fail(message: string) {
    setError(message);
    setShake(true);
    setTimeout(() => setShake(false), 400);
  }

  async function submit() {
    if (!state || !playing || sending) return;
    if ([...typed].length !== state.length) return fail(`La palabra tiene ${state.length} letras`);
    setSending(true);
    setError(undefined);
    try {
      const next = await cumpleApi<WordleState>('/wordle/guesses', { guess: typed });
      apply(next);
      setTyped('');
      const done = () => {
        setReveal(null);
        if (next.solved) feel('orgulloso', { message: '¡Lo adivinaste!', cooldownMs: 0 });
        else if (next.answer) feel('triste', { message: `Era ${next.answer}…`, cooldownMs: 0 });
      };
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
      const row = next.guesses.length - 1;
      const flipMs = lastDelay(FLIP_STAGGER_MS, next.length) + FLIP_MS;
      setReveal({ row, hop: false });
      if (!next.solved) return later(flipMs, done);
      later(flipMs, () => setReveal({ row, hop: true }));
      later(flipMs + lastDelay(HOP_STAGGER_MS, next.length) + HOP_MS, done);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      if (e instanceof CumpleError && e.data && 'guesses' in e.data) apply(e.data as unknown as WordleState);
    } finally {
      setSending(false);
    }
  }

  function press(key: string) {
    if (!state || !playing || reveal) return;
    setError(undefined);
    if (key === 'ENTER') submit();
    else if (key === 'BACK') setTyped((t) => [...t].slice(0, -1).join(''));
    else if ([...typed].length < state.length) setTyped((t) => t + key);
  }

  // Teclado físico, salvo cuando se escribe en otro campo (la nube de palabras está en la misma página)
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = document.activeElement;
      if (e.ctrlKey || e.metaKey || e.altKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      // Con el foco en un botón, Enter y espacio lo aprietan (navegación con Tab)
      if (el?.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
      if (e.key === 'Enter') pressRef.current('ENTER');
      else if (e.key === 'Backspace') pressRef.current('BACK');
      else {
        const k = normalizeWordle(e.key);
        if (/^[A-ZÑ]$/.test(k)) pressRef.current(k);
        else return;
      }
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!state) {
    return <p className={`${card} p-6 text-center text-ink-muted`}>{loadError ?? 'Cargando el Wordle…'}</p>;
  }
  if (!state.length) {
    return (
      <div className={`${card} p-6 text-center`}>
        <h3 className="text-lg font-semibold text-ink">Wordle del día</h3>
        <p className="text-ink-muted mt-1">Hoy no hay palabra. ¡Vuelve mañana! 🔤</p>
      </div>
    );
  }

  // El mejor color que ya tuvo cada letra, para el teclado
  const keyMarks = new Map<string, Mark>();
  state.guesses.forEach((g, row) => {
    // La fila que se está dando vuelta todavía no pinta el teclado
    if (reveal && !reveal.hop && row === reveal.row) return;
    [...g.guess].forEach((ch, i) => {
      const prev = keyMarks.get(ch);
      if (!prev || RANK[g.marks[i]] > RANK[prev]) keyMarks.set(ch, g.marks[i]);
    });
  });

  const rows = Array.from({ length: state.maxTries }, (_, i) => {
    const g = state.guesses[i];
    if (g) return { letters: [...g.guess], marks: g.marks, current: false };
    const current = playing && i === state.guesses.length;
    return { letters: current ? [...typed] : [], marks: null, current };
  });

  return (
    <div className={`${card} p-4 sm:p-6 space-y-4`}>
      <div className="text-center">
        <h3 className="text-lg font-semibold text-ink">Wordle del día</h3>
        <p className="text-[11px] leading-snug text-ink-faint">
          Adivina la palabra de {state.length} letras en {state.maxTries} intentos. Verde: está en su lugar; amarilla: está en
          otro lugar. Los primeros en resolverlo salen en el ranking.
        </p>
      </div>

      <div className="flex flex-col items-center gap-1.5" aria-label="Tablero">
        {rows.map((row, i) => (
          <div
            key={i}
            className={`flex gap-1.5 ${row.current && shake ? 'motion-safe:animate-cat-shake' : ''}`}
            role="group"
            aria-label={
              row.marks
                ? `Intento ${i + 1}: ${row.letters.map((ch, j) => `${ch} ${MARK_NAME[row.marks![j]]}`).join(', ')}`
                : row.current
                  ? `Escribiendo: ${row.letters.join('') || 'nada aún'}`
                  : `Intento ${i + 1}: vacío`
            }
          >
            {Array.from({ length: state.length }, (_, j) => {
              const mark = row.marks?.[j];
              const ch = row.letters[j];
              const flipping = mark && reveal?.row === i && !reveal.hop;
              const hopping = reveal?.row === i && reveal.hop;
              return (
                <span
                  key={j}
                  aria-hidden="true"
                  className={`relative size-11 sm:size-12 [perspective:600px] ${hopping ? 'motion-safe:animate-tile-hop' : ''}`}
                  style={hopping ? { animationDelay: `${j * HOP_STAGGER_MS}ms` } : undefined}
                >
                  {flipping ? (
                    <span
                      className="absolute inset-0 [transform-style:preserve-3d] animate-tile-flip"
                      style={{ animationDelay: `${j * FLIP_STAGGER_MS}ms` }}
                    >
                      <span className={`${FACE} border-ink-faint text-ink`}>{ch}</span>
                      <span className={`${FACE} ${TILE[mark]} [transform:rotateX(180deg)]`}>
                        {ch}
                      </span>
                    </span>
                  ) : (
                    <span className={`${FACE} ${mark ? TILE[mark] : ch ? 'border-ink-faint text-ink' : 'border-line-soft'}`}>
                      {ch}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2 text-center max-w-sm mx-auto">{error}</p>}

      {playing || reveal ? (
        // Las teclas no se quedan con el foco al tocarlas, así el Enter del teclado físico sigue enviando
        <div className="space-y-1.5 max-w-lg mx-auto select-none" aria-label="Teclado" onMouseDown={(e) => e.preventDefault()}>
          {KEYS.map((row, r) => (
            <div key={row} className="flex justify-center gap-1">
              {r === 2 && (
                <button type="button" onClick={() => press('ENTER')} disabled={sending} className="h-12 px-2 sm:px-3 rounded-lg bg-accent text-on-accent text-xs font-bold disabled:opacity-50">
                  ENVIAR
                </button>
              )}
              {[...row].map((k) => {
                const mark = keyMarks.get(k);
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    aria-label={mark ? `${k}, ${MARK_NAME[mark]}` : k}
                    className={`h-12 flex-1 max-w-10 rounded-lg font-bold ${mark ? TILE[mark] : 'bg-soft text-ink hover:bg-card-hover'}`}
                  >
                    {k}
                  </button>
                );
              })}
              {r === 2 && (
                <button type="button" onClick={() => press('BACK')} aria-label="Borrar" className="h-12 px-2 sm:px-3 rounded-lg bg-soft text-ink hover:bg-card-hover">
                  <Delete size={20} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : state.solved ? (
        <Solved state={state} onState={apply} />
      ) : (
        <p className="text-center text-ink">
          Se acabaron los intentos. La palabra era <strong className="text-accent tracking-wider">{state.answer}</strong>.
          ¡Mañana hay otra!
        </p>
      )}

      <Leaderboard state={state} />
    </div>
  );
}

/** Mensaje de felicitación y el nombre para el ranking (una sola vez). */
function Solved({ state, onState }: { state: WordleState; onState: (s: WordleState) => void }) {
  const [name, setName] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const tries = state.guesses.length;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSending(true);
    setError(undefined);
    try {
      onState(await cumpleApi<WordleState>('/wordle/name', { name }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="text-center space-y-3">
      <p className="text-ink">
        🎉 Wena te salió en {tries} {tries === 4 ? 'safdasljkdfh' : 'c:'}!
        {state.myRank && (
          <>
            {' '}
            Fuiste la persona <strong className="text-accent">#{state.myRank}</strong> de hoy.
          </>
        )}
      </p>
      {!state.named && (
        <form onSubmit={save} className="flex gap-2 max-w-sm mx-auto">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={WORDLE.maxName}
            aria-label="Tu nombre para el ranking"
            placeholder="Tu nombre para el ranking"
            className="flex-1 min-w-0 h-11 bg-card rounded-xl border border-line px-3 text-base text-ink placeholder:text-ink-faint focus:border-mark focus:outline-none"
          />
          <button type="submit" disabled={sending || !name.trim()} className="h-11 px-4 bg-accent text-on-accent rounded-xl font-medium hover:bg-accent-hover disabled:opacity-50">
            Guardar
          </button>
        </form>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

function Leaderboard({ state }: { state: WordleState }) {
  if (!state.solvers) {
    return <p className="text-center text-sm text-ink-muted">Nadie lo ha resuelto todavía. ¡Sé la primera persona! 🏆</p>;
  }
  return (
    <section aria-labelledby="wordle-ranking" className="max-w-sm mx-auto">
      <h4 id="wordle-ranking" className="flex items-center justify-center gap-1.5 text-sm font-semibold text-ink-soft mb-2">
        <Trophy size={16} aria-hidden="true" /> Los primeros de hoy
        <span className="font-normal text-ink-muted">({state.solvers} en total)</span>
      </h4>
      <ol className="space-y-1">
        {state.leaderboard.map((r, i) => (
          <li
            key={i}
            className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm ${r.mine ? 'bg-soft font-semibold' : ''}`}
          >
            <span className="w-6 text-right tabular-nums text-ink-muted">{i < 3 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}.`}</span>
            <span className={`flex-1 truncate ${r.name ? 'text-ink' : 'text-ink-faint italic'}`}>
              {r.name ?? 'Anónimo'}
              {r.mine && <span className="sr-only"> (tú)</span>}
            </span>
            <span className="tabular-nums text-ink-muted">
              {r.tries}/{state.maxTries}
            </span>
            <span className="tabular-nums text-ink-muted">{time(r.solvedAt)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
