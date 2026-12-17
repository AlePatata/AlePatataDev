import type { ReactNode } from 'react';

/** Pestañas en forma de píldora: Wishlists / Torneo, y Puntajes / Actividades / Llaves. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={`flex bg-soft rounded-full p-1 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex-1 h-10 px-3 rounded-full text-sm font-medium whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors ${
              active ? 'bg-card text-ink shadow-sm' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
