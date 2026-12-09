import { Eye, EyeOff, Lock, LockOpen, Pencil, Plus, RefreshCw, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CUMPLE_LIMITS, type CumpleQuestion, type CumpleQuestionInput } from '../../../shared/cumple';
import { WORDLE, type CumpleWordle } from '../../../shared/cumpleWordle';
import { KARAOKE_PLAYLIST_ID, playlistUrl, type KaraokeState } from '../../../shared/karaoke';
import { BOARD } from '../../../shared/pizarra';
import { useCumpleLive, type LiveSlices } from '../../../pages/cumple/useCumpleLive';
import { api } from '../../api';
import { GiftsSettings } from './GiftsSettings';
import { card, errorText, input, primary } from './ui';

const small =
  'min-h-10 px-3 flex items-center gap-1.5 rounded-full border border-line text-sm text-ink-soft hover:text-accent hover:border-accent';

/** Ajustes → Cum: la nube de palabras, la pizarra, el Wordle, el karaoke y los regalos. */
export function CumpleSettings() {
  // Lo que mandan los invitados llega solo, por el mismo WebSocket que /cum (plan/20-cumple-en-vivo.md)
  const { live } = useCumpleLive();
  return (
    <div className="space-y-4">
      <WordCloudSettings live={live.cloud} />
      <PizarraSettings />
      <WordleSettings live={live.wordle} />
      <KaraokeSettings live={live.karaoke} />
      <GiftsSettings live={live.gifts} />
    </div>
  );
}

/** Las preguntas de la nube de palabras de /cum (plan/17-cumple.md). */
function WordCloudSettings({ live }: { live: LiveSlices['cloud'] }) {
  const [questions, setQuestions] = useState<CumpleQuestion[]>();
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<string>();

  const reload = useCallback(() => {
    api<CumpleQuestion[]>('/api/cumple/questions').then(setQuestions, (e) => setError(errorText(e)));
  }, []);

  useEffect(reload, [reload]);

  // Durante la fiesta las palabras llegan solas: se recarga cuando cambia la nube en pantalla
  useEffect(() => {
    if (live) reload();
  }, [live, reload]);

  async function run(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  }

  const patch = (id: number, body: CumpleQuestionInput) => run(() => api(`/api/cumple/questions/${id}`, { method: 'PATCH', body }));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    await run(() => api('/api/cumple/questions', { method: 'POST', body: { prompt } }));
    setPrompt('');
  }

  return (
    <div className={card}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Nube de palabras</h2>
          <p className="text-sm text-ink-muted">
            La pregunta en pantalla se ve en{' '}
            <a href="/cum" className="underline decoration-mark hover:text-accent">
              /cum
            </a>
            . Cada invitado puede mandar hasta {CUMPLE_LIMITS.maxWordsPerVoter} palabras.
          </p>
        </div>
        <button type="button" onClick={reload} aria-label="Actualizar" title="Actualizar" className="size-10 shrink-0 flex items-center justify-center rounded-full text-ink-faint hover:text-accent hover:bg-soft">
          <RefreshCw size={18} />
        </button>
      </div>

      <form onSubmit={create} className="flex gap-2">
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={CUMPLE_LIMITS.maxPrompt}
          placeholder="¿Qué palabra me describe?"
          aria-label="Pregunta nueva"
          className={`${input} flex-1 min-w-0 h-10 text-base`}
        />
        <button type="submit" disabled={!prompt.trim()} className={primary}>
          <Plus size={16} /> Agregar
        </button>
      </form>

      {error && <p className="text-sm text-danger">{error}</p>}
      {questions?.length === 0 && <p className="text-sm text-ink-muted">Todavía no hay preguntas.</p>}

      <ul className="space-y-3">
        {questions?.map((q) => (
          <li key={q.id} className={`rounded-xl border p-3 space-y-3 ${q.active ? 'border-accent' : 'border-line-soft'}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium text-ink">{q.prompt}</p>
              <p className="text-xs text-ink-muted">
                {q.active ? 'En pantalla' : 'Oculta'} · {q.open ? 'abierta' : 'cerrada'} · {q.answers}{' '}
                {q.answers === 1 ? 'respuesta' : 'respuestas'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} onClick={() => patch(q.id, { active: !q.active })}>
                {q.active ? <EyeOff size={16} /> : <Eye size={16} />} {q.active ? 'Ocultar' : 'Mostrar'}
              </button>
              <button type="button" className={small} onClick={() => patch(q.id, { open: !q.open })}>
                {q.open ? <Lock size={16} /> : <LockOpen size={16} />} {q.open ? 'Cerrar' : 'Abrir'}
              </button>
              <button
                type="button"
                className={small}
                onClick={() => {
                  const next = window.prompt('Pregunta', q.prompt);
                  if (next?.trim() && next !== q.prompt) patch(q.id, { prompt: next });
                }}
              >
                <Pencil size={16} /> Editar
              </button>
              <button
                type="button"
                className={small}
                disabled={!q.answers}
                onClick={() =>
                  confirm('¿Borrar todas las respuestas de esta pregunta?') &&
                  run(() => api(`/api/cumple/questions/${q.id}/answers`, { method: 'DELETE' }))
                }
              >
                <RotateCcw size={16} /> Reiniciar
              </button>
              <button
                type="button"
                className={`${small} hover:text-danger hover:border-danger`}
                onClick={() =>
                  confirm('¿Borrar la pregunta y sus respuestas?') && run(() => api(`/api/cumple/questions/${q.id}`, { method: 'DELETE' }))
                }
              >
                <Trash2 size={16} /> Borrar
              </button>
            </div>
            {q.words.length > 0 && (
              <ul aria-label="Palabras" className="flex flex-wrap gap-1.5">
                {q.words.map((w) => (
                  <li key={w.key} className="flex items-center gap-1 pl-3 rounded-full bg-soft text-sm text-ink">
                    {w.word} <span className="text-ink-muted">{w.count}</span>
                    <button
                      type="button"
                      aria-label={`Borrar "${w.word}"`}
                      title="Borrar esta palabra"
                      onClick={() =>
                        run(() => api(`/api/cumple/questions/${q.id}/words/${encodeURIComponent(w.key)}`, { method: 'DELETE' }))
                      }
                      className="size-8 flex items-center justify-center rounded-full text-ink-faint hover:text-danger"
                    >
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** La pizarra de pixeles (plan/18-pizarra.md): por ahora solo se puede borrar entera. */
function PizarraSettings() {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string>();

  async function clear() {
    if (!confirm('¿Borrar todos los cuadritos de la pizarra?')) return;
    setState('busy');
    setError(undefined);
    try {
      await api('/api/cumple/pixels', { method: 'DELETE' });
      setState('done');
    } catch (e) {
      setError(errorText(e));
      setState('idle');
    }
  }

  return (
    <div className={card}>
      <h2 className="text-lg font-semibold text-ink">Pizarra</h2>
      <p className="text-sm text-ink-muted">
        Cada invitado pinta un cuadrito cada {BOARD.cooldownMs / 1000} segundos en{' '}
        <a href="/cum" className="underline decoration-mark hover:text-accent">
          /cum
        </a>
        . Si alguien dibuja algo feo, se puede tapar pintando encima o borrar todo.
      </p>
      <div className="flex items-center gap-3">
        <button type="button" disabled={state === 'busy'} onClick={clear} className={`${small} hover:text-danger hover:border-danger`}>
          <Trash2 size={16} /> Borrar pizarra
        </button>
        {state === 'done' && <span className="text-sm text-positive">Listo, quedó en blanco.</span>}
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

const chileToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });

/** Un día después de `date` ('YYYY-MM-DD'). */
const nextDay = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

const longDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

const hour = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit' });

/** Las palabras del Wordle de cada día y quiénes lo resolvieron (plan/19-wordle.md). */
function WordleSettings({ live }: { live: LiveSlices['wordle'] }) {
  const [words, setWords] = useState<CumpleWordle[]>();
  const [date, setDate] = useState('');
  const [word, setWord] = useState('');
  const [error, setError] = useState<string>();

  const reload = useCallback(() => {
    api<CumpleWordle[]>('/api/cumple/wordles').then(setWords, (e) => setError(errorText(e)));
  }, []);
  useEffect(reload, [reload]);
  // Alguien entró al ranking de hoy
  useEffect(() => {
    if (live) reload();
  }, [live, reload]);

  // Propone el primer día desde hoy que no tiene palabra
  const taken = new Set(words?.map((w) => w.date));
  let suggested = chileToday();
  while (taken.has(suggested)) suggested = nextDay(suggested);
  const day = date || suggested;

  async function run(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      reload();
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!word.trim()) return;
    if (await run(() => api('/api/cumple/wordles', { method: 'POST', body: { date: day, word } }))) {
      setWord('');
      setDate('');
    }
  }

  const today = chileToday();

  return (
    <div className={card}>
      <div>
        <h2 className="text-lg font-semibold text-ink">Wordle del día</h2>
        <p className="text-sm text-ink-muted">
          Una palabra por día ({WORDLE.length} letras, se guarda sin tildes). Cambia a medianoche,
          hora de Chile. Los invitados no la pueden ver hasta que pierden. Tiene que estar en el diccionario,
          igual que sus intentos; los chilenismos que falten se agregan en chilenismos.txt.
        </p>
      </div>

      <form onSubmit={create} className="flex flex-wrap gap-2">
        <input
          type="date"
          value={day}
          min={today}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Día"
          className={`${input} h-10 text-base`}
        />
        <input
          value={word}
          onChange={(e) => setWord(e.target.value)}
          maxLength={WORDLE.length}
          placeholder="TORTA"
          aria-label="Palabra"
          autoCapitalize="characters"
          className={`${input} flex-1 min-w-32 h-10 text-base uppercase tracking-wider`}
        />
        <button type="submit" disabled={!word.trim()} className={primary}>
          <Plus size={16} /> Agregar
        </button>
      </form>

      {error && <p className="text-sm text-danger">{error}</p>}

      {!words ? (
        <p className="text-sm text-ink-muted">Cargando…</p>
      ) : !words.length ? (
        <p className="text-sm text-ink-muted">Todavía no hay palabras.</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {words.map((w) => (
            <li key={w.date} className={`py-3 space-y-2 ${w.date < today ? 'opacity-70' : ''}`}>
              <div className="flex items-center gap-3">
                <span className="w-28 text-sm text-ink-soft first-letter:uppercase">
                  {longDate(w.date)}
                  {w.date === today && <span className="ml-1.5 rounded-full bg-accent px-1.5 text-xs text-on-accent">hoy</span>}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="font-mono font-bold tracking-widest text-ink">{w.word}</span>
                  {!w.inDictionary && (
                    <span
                      className="block text-xs text-warn"
                      title="Nadie puede escribirla como intento"
                    >
                      No está en el diccionario
                    </span>
                  )}
                </span>
                <span
                  className="flex items-center gap-1 text-sm text-ink-muted tabular-nums"
                  title={`${w.solvers.length} ${w.solvers.length === 1 ? 'lo resolvió' : 'lo resolvieron'}`}
                >
                  <Trophy size={14} aria-hidden="true" />
                  {w.solvers.length}
                  <span className="sr-only">{w.solvers.length === 1 ? ' lo resolvió' : ' lo resolvieron'}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Borrar la palabra del ${longDate(w.date)}`}
                  title="Borrar"
                  onClick={() =>
                    confirm(`¿Borrar ${w.word}? También se borran los intentos y el ranking de ese día.`) &&
                    run(() => api(`/api/cumple/wordles/${w.date}`, { method: 'DELETE' }))
                  }
                  className="size-10 shrink-0 flex items-center justify-center rounded-full text-ink-faint hover:text-danger hover:bg-soft"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {w.solvers.length > 0 && (
                <ol className="flex flex-wrap gap-1.5 pl-1">
                  {w.solvers.map((s, i) => (
                    <li key={s.id} className="flex items-center gap-1 rounded-full bg-soft pl-3 pr-1 text-sm text-ink-soft">
                      {i + 1}. {s.name ?? <span className="italic text-ink-faint">Anónimo</span>}
                      <span className="text-ink-muted">
                        · {s.tries}/{WORDLE.maxTries} · {hour(s.solvedAt)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Sacar del ranking a ${s.name ?? 'Anónimo'}`}
                        onClick={() =>
                          confirm('¿Sacar a esta persona del ranking? No podrá volver a jugar ese día.') &&
                          run(() => api(`/api/cumple/wordles/${w.date}/solvers/${s.id}`, { method: 'DELETE' }))
                        }
                        className="size-8 flex items-center justify-center rounded-full text-ink-faint hover:text-danger"
                      >
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Sincronizar la playlist del karaoke (plan/21-karaoke.md): YouTube se lee solo al apretar el botón. */
function KaraokeSettings({ live }: { live: LiveSlices['karaoke'] }) {
  const [synced, setSynced] = useState<KaraokeState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const state = synced ?? live?.value;

  async function sync() {
    setBusy(true);
    setError(undefined);
    try {
      setSynced(await api<KaraokeState>('/api/cumple/karaoke/sync', { method: 'POST' }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={card}>
      <h2 className="text-lg font-semibold text-ink">Karaoke</h2>
      <p className="text-sm text-ink-muted">
        {KARAOKE_PLAYLIST_ID ? (
          <a href={playlistUrl(KARAOKE_PLAYLIST_ID)} target="_blank" rel="noopener noreferrer" className="underline decoration-mark hover:text-accent">
            La playlist
          </a>
        ) : (
          'La playlist (falta KARAOKE_PLAYLIST_ID)'
        )}{' '}
        se lee de YouTube solo al sincronizar, y las últimas canciones les llegan al tiro a todos en /cum.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={sync} className={small}>
          <RefreshCw size={16} className={busy ? 'motion-safe:animate-spin' : ''} /> Sincronizar
        </button>
        <span className="text-sm text-ink-muted">
          {state?.syncedAt
            ? `${state.total} ${state.total === 1 ? 'canción' : 'canciones'} · última vez el ${new Date(state.syncedAt).toLocaleString('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
            : 'Nunca sincronizada'}
        </span>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
