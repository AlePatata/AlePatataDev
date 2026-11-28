import { Eye, EyeOff, Lock, LockOpen, Pencil, Plus, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CUMPLE_LIMITS, type CumpleQuestion, type CumpleQuestionInput } from '../../../shared/cumple';
import { BOARD } from '../../../shared/pizarra';
import { api } from '../../api';
import { card, errorText, input, primary } from './ui';

const small =
  'min-h-10 px-3 flex items-center gap-1.5 rounded-full border border-line text-sm text-ink-soft hover:text-accent hover:border-accent';

/** Ajustes → Cum: la nube de palabras y la pizarra. */
export function CumpleSettings() {
  return (
    <div className="space-y-4">
      <WordCloudSettings />
      <PizarraSettings />
    </div>
  );
}

/** Las preguntas de la nube de palabras de /cum (plan/17-cumple.md). */
function WordCloudSettings() {
  const [questions, setQuestions] = useState<CumpleQuestion[]>();
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<string>();

  const reload = useCallback(() => {
    api<CumpleQuestion[]>('/api/cumple/questions').then(setQuestions, (e) => setError(errorText(e)));
  }, []);

  useEffect(reload, [reload]);

  // Durante la fiesta las palabras llegan solas: se recarga mientras hay una pregunta en pantalla
  const live = questions?.some((q) => q.active && q.open);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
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
