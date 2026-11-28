import { useState } from 'react';
import type { CloudWord } from '../shared/cumple';

// Nube de palabras hecha a mano (plan/17-cumple.md): tamaño según la raíz de la cantidad, las grandes al
// medio, colores de arcoíris y un desorden (giro, salto, espacio) que sale del texto de cada palabra, así
// no cambia de lugar cada vez que la página se actualiza.

const COLORS = [
  'text-rainbow-1',
  'text-rainbow-2',
  'text-rainbow-3',
  'text-rainbow-4',
  'text-rainbow-5',
  'text-rainbow-6',
];

/** Las franjas de la estela, en el mismo orden (escritas enteras para que Tailwind las encuentre). */
const STRIPES = ['bg-rainbow-1', 'bg-rainbow-2', 'bg-rainbow-3', 'bg-rainbow-4', 'bg-rainbow-5', 'bg-rainbow-6'];

/** Imagen del gato arcoíris que cruza la nube; si no existe, no se muestra nada. */
const FLYER_SRC = '/cumple/nyan.png';

/** Hash FNV-1a: el mismo texto siempre da el mismo número. */
function hash(text: string, seed = 0): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Número entre -1 y 1, fijo para cada palabra y semilla. */
function jitter(key: string, seed: number): number {
  return (hash(key, seed) % 2001) / 1000 - 1;
}

/** Las más repetidas al centro y el resto mezclado a los lados (orden fijo por palabra). */
function centerOut(words: CloudWord[]): CloudWord[] {
  const out: CloudWord[] = [];
  [...words]
    .sort((a, b) => b.count - a.count || hash(a.key) - hash(b.key))
    .forEach((w, i) => (hash(w.key, i) % 2 ? out.unshift(w) : out.push(w)));
  return out;
}

export function WordCloud({ words, empty }: { words: CloudWord[]; empty: string }) {
  return (
    <div>
      <RainbowFlyer />
      {words.length ? <Cloud words={words} /> : <p className="py-10 text-center text-ink-muted">{empty}</p>}
    </div>
  );
}

function Cloud({ words }: { words: CloudWord[] }) {
  const max = Math.max(...words.map((w) => w.count));
  return (
    <ul aria-label="Nube de palabras" className="flex flex-wrap items-center justify-center px-1 py-4">
      {centerOut(words).map((w) => {
        const t = Math.sqrt(w.count / max);
        // Las chicas giran más que las grandes, para que las importantes se lean fácil
        const turn = jitter(w.key, 1) * (14 - 8 * t);
        const color = COLORS[hash(w.key, 2) % COLORS.length];
        return (
          <li
            key={w.key}
            title={`${w.count} ${w.count === 1 ? 'vez' : 'veces'}`}
            className={`font-extrabold leading-none break-all motion-safe:animate-word-bob motion-safe:transition-[font-size] motion-safe:duration-500 ${color}`}
            style={{
              // Entre 1.15 rem y 3.4 rem; en pantallas chicas lo limita el clamp
              fontSize: `clamp(1.15rem, ${1.15 + 2.25 * t}rem, ${1.15 + 1.5 * t}rem + 2vw)`,
              rotate: `${turn.toFixed(1)}deg`,
              margin: `${(0.25 + 0.3 * Math.abs(jitter(w.key, 3))).toFixed(2)}em ${(0.3 + 0.35 * Math.abs(jitter(w.key, 4))).toFixed(2)}em`,
              transform: `translateY(${(jitter(w.key, 5) * 0.35).toFixed(2)}em)`,
              animationDelay: `${(-3.2 * Math.abs(jitter(w.key, 6))).toFixed(2)}s`,
            }}
          >
            {w.word}
            <span className="sr-only">: {w.count}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** El gato con su estela de arcoíris cruzando de lado a lado (quieto si se pidió reducir movimiento). */
function RainbowFlyer() {
  const [missing, setMissing] = useState(false);
  if (missing) return null;
  return (
    <div aria-hidden="true" className="relative h-12 overflow-hidden">
      <div className="absolute top-0 left-0 h-12 flex items-center motion-safe:animate-rainbow-fly">
        <div className="w-32 sm:w-48 h-7 flex flex-col">
          {STRIPES.map((c) => (
            <span key={c} className={`flex-1 ${c}`} />
          ))}
        </div>
        <img
          src={FLYER_SRC}
          alt=""
          onError={() => setMissing(true)}
          className="h-12 w-auto -ml-2 motion-safe:animate-cat-float"
        />
      </div>
    </div>
  );
}
