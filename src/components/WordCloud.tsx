import type { CloudWord } from '../shared/cumple';

// Nube de palabras hecha a mano (plan/17-cumple.md): tamaño según la raíz de la cantidad, las grandes al medio

const COLORS = ['text-accent', 'text-chart-strong', 'text-ink-soft'];

/** Ordena de la más repetida a la menos y las reparte a los dos lados, para que las grandes queden al centro. */
function centerOut(words: CloudWord[]): CloudWord[] {
  const out: CloudWord[] = [];
  [...words]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .forEach((w, i) => (i % 2 ? out.unshift(w) : out.push(w)));
  return out;
}

export function WordCloud({ words, empty }: { words: CloudWord[]; empty: string }) {
  if (!words.length) return <p className="py-10 text-center text-ink-muted">{empty}</p>;
  const max = Math.max(...words.map((w) => w.count));
  return (
    <ul aria-label="Nube de palabras" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-4">
      {centerOut(words).map((w) => {
        const t = Math.sqrt(w.count / max);
        return (
          <li
            key={w.key}
            title={`${w.count} ${w.count === 1 ? 'vez' : 'veces'}`}
            className={`font-bold leading-tight break-all motion-safe:transition-[font-size] motion-safe:duration-500 ${COLORS[w.key.length % COLORS.length]}`}
            // Entre 1 rem y 3 rem; en pantallas chicas lo limita el clamp
            style={{ fontSize: `clamp(1rem, ${1 + 2 * t}rem, ${1 + 1.4 * t}rem + 2vw)`, opacity: 0.6 + 0.4 * t }}
          >
            {w.word}
            <span className="sr-only">: {w.count}</span>
          </li>
        );
      })}
    </ul>
  );
}
