import { useEffect, useState } from 'react';

// Relojito de la pizarra del cumple (plan/18-pizarra.md): el círculo se llena y la manecilla da la vuelta
// mientras pasa la espera. Con "reducir movimiento" no se ve la manecilla, solo el círculo y los segundos.

/** Avanza en cada cuadro mientras falte algo para `readyAt`. */
function useNow(readyAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t < readyAt) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [readyAt]);
  return now;
}

export function CooldownClock({ readyAt, totalMs }: { readyAt: number; totalMs: number }) {
  const now = useNow(readyAt);
  const left = Math.max(0, readyAt - now);
  const done = 1 - Math.min(1, left / totalMs);
  const ready = left === 0;
  const seconds = Math.ceil(left / 1000);

  return (
    <div className="flex items-center gap-2">
      <svg viewBox="-24 -24 48 48" className="size-12 shrink-0" aria-hidden="true">
        <circle r="20" className="fill-soft stroke-line" strokeWidth="2" />
        {/* Marcas de los 5 segundos */}
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} y1="-20" y2="-17" className="stroke-ink-faint" strokeWidth="1.5" transform={`rotate(${i * 30})`} />
        ))}
        {ready ? (
          <path d="M-8 0 L-2 6 L9 -6" fill="none" className="stroke-accent" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <>
            <circle
              r="20"
              fill="none"
              className="stroke-accent"
              strokeWidth="3"
              pathLength={1}
              strokeDasharray={`${done} 1`}
              transform="rotate(-90)"
            />
            <line
              y2="-14"
              className="stroke-ink motion-reduce:hidden"
              strokeWidth="2.5"
              strokeLinecap="round"
              transform={`rotate(${done * 360})`}
            />
            <circle r="2.5" className="fill-ink motion-reduce:hidden" />
          </>
        )}
      </svg>
      <p className="text-sm leading-tight" aria-live="polite">
        {ready ? (
          <span className="font-semibold text-accent">¡Puedes pintar!</span>
        ) : (
          <>
            <span className="font-semibold text-ink tabular-nums">{seconds} s</span>
            <span className="block text-ink-muted">para el próximo</span>
          </>
        )}
      </p>
    </div>
  );
}
