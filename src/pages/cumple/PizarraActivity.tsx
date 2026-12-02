import { Paintbrush } from 'lucide-react';
import { useEffect, useState } from 'react';
import { feel } from '../../cats/catBus';
import { CooldownClock } from '../../components/CooldownClock';
import { PixelBoard, type Cell } from '../../components/PixelBoard';
import { BOARD, PALETTE, type BoardState } from '../../shared/pizarra';
import type { LiveBoard } from '../../shared/cumpleLive';
import { CumpleError, cumpleApi } from './api';
import { newest, stamp, useActivityLoad, type Stamped } from './useCumpleLive';

// Pizarra de pixeles del cumple: un cuadrito cada 20 segundos (plan/18-pizarra.md)

const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';

export function PizarraActivity({ live, poll }: { live: Stamped<LiveBoard> | undefined; poll: boolean }) {
  const [own, setOwn] = useState<Stamped<LiveBoard>>();
  const [readyAt, setReadyAt] = useState(0);
  const [loadError, setLoadError] = useState<string>();
  const [selected, setSelected] = useState<Cell | null>(null);
  const [color, setColor] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  function apply(state: Pick<BoardState, 'waitMs'> & Partial<BoardState>) {
    if (state.cells) setOwn(stamp({ cells: state.cells }));
    const next = Date.now() + state.waitMs;
    // Sin saltitos del reloj por el viaje de cada respuesta
    setReadyAt((prev) => (Math.abs(prev - next) > 1500 ? next : prev));
  }

  // Lo propio (cuánto me falta para pintar) por HTTP; las casillas llegan en vivo
  useActivityLoad(
    () =>
      cumpleApi<BoardState>('/board').then(
        (s) => {
          apply(s);
          setLoadError(undefined);
        },
        (e) => setLoadError(e.message),
      ),
    poll,
  );
  // Las casillas, de lo más nuevo: lo que llegó en vivo o la respuesta a mi propio cuadrito
  const cells = newest(live, own)?.cells;

  const [now, setNow] = useState(() => Date.now());
  // Para habilitar el botón justo cuando termina la espera
  useEffect(() => {
    const t = setTimeout(
      () => {
        setNow(Date.now());
        setError(undefined);
      },
      Math.max(0, readyAt - Date.now()) + 50,
    );
    return () => clearTimeout(t);
  }, [readyAt]);
  const ready = now >= readyAt;

  async function paint() {
    if (!selected || sending) return;
    if (!ready) {
      setError('Todavía no puedes pintar otro cuadrito');
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      apply(await cumpleApi<BoardState>('/pixels', { ...selected, color }));
      setNow(Date.now());
      feel('orgulloso', { message: '¡Cuadrito pintado!' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      const data = e instanceof CumpleError ? e.data : null;
      if (typeof data?.waitMs === 'number') apply(data as unknown as BoardState);
    } finally {
      setSending(false);
    }
  }

  if (!cells) {
    return <p className={`${card} p-6 text-center text-ink-muted`}>{loadError ?? 'Cargando la pizarra…'}</p>;
  }

  return (
    <div className={`${card} p-4 sm:p-6 space-y-4`}>
      <div className="text-center">
        <h3 className="text-lg font-semibold text-ink">Pizarra</h3>
        <p className="text-[11px] leading-snug text-ink-faint">
          Entre todos, un cuadrito por persona cada {BOARD.cooldownMs / 1000} segundos: elige un color, toca una casilla y dale a Pintar.
        </p>
      </div>

      <PixelBoard cells={cells} selected={selected} color={color} onSelect={setSelected} onPaint={paint} />

      <div className="flex items-center justify-between gap-3 max-w-[32rem] mx-auto">
        <CooldownClock readyAt={readyAt} totalMs={BOARD.cooldownMs} />
        <button
          type="button"
          onClick={paint}
          disabled={!selected || !ready || sending}
          className="h-12 px-4 flex items-center gap-2 bg-accent text-on-accent rounded-xl font-medium hover:bg-accent-hover disabled:opacity-50"
        >
          <span className="size-5 rounded border border-on-accent/60" style={{ background: PALETTE[color].hex }} aria-hidden="true" />
          <Paintbrush size={18} aria-hidden="true" />
          Pintar
        </button>
      </div>

      {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2 max-w-[32rem] mx-auto">{error}</p>}

      <fieldset className="max-w-[32rem] mx-auto">
        <legend className="sr-only">Color</legend>
        <div className="grid grid-cols-7 sm:grid-cols-13 gap-1.5">
          {PALETTE.map((c, i) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(i)}
              aria-label={c.name}
              aria-pressed={color === i}
              title={c.name}
              className={`h-10 sm:h-9 rounded-lg border border-line motion-safe:transition-transform ${
                color === i ? 'ring-2 ring-ink ring-offset-2 ring-offset-card scale-110' : 'hover:scale-105'
              }`}
              style={{ background: c.hex }}
            />
          ))}
        </div>
      </fieldset>
    </div>
  );
}
