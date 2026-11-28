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
  'text-rainbow-7',
];

/** El gato con su arcoíris (fondo transparente, recortado) que cruza el cielo. */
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
    <div className="relative overflow-hidden rounded-xl bg-space">
      <Stars />
      <div className="relative">
        <RainbowFlyer />
        {words.length ? <Cloud words={words} /> : <p className="py-10 px-4 text-center text-star/80">{empty}</p>}
      </div>
    </div>
  );
}

function Cloud({ words }: { words: CloudWord[] }) {
  const max = Math.max(...words.map((w) => w.count));
  return (
    <ul aria-label="Nube de palabras" className="flex flex-wrap items-center justify-center px-2 pb-6 pt-1">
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
              // Entre 1.2 rem y 3.4 rem (desde ~19 px en negrita cuenta como texto grande para el contraste); en pantallas chicas lo limita el clamp
              fontSize: `clamp(1.2rem, ${1.2 + 2.2 * t}rem, ${1.2 + 1.5 * t}rem + 2vw)`,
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

/** El gato cruzando el cielo de lado a lado (quieto si se pidió reducir movimiento). */
function RainbowFlyer() {
  const [missing, setMissing] = useState(false);
  if (missing) return null;
  return (
    <div aria-hidden="true" className="relative h-14 overflow-hidden">
      <img
        src={FLYER_SRC}
        alt=""
        onError={() => setMissing(true)}
        // Pixel art: se agranda sin suavizar
        className="absolute top-1 left-2 h-11 w-auto max-w-none [image-rendering:pixelated] motion-safe:animate-rainbow-fly"
      />
    </div>
  );
}

/** Estrellitas de pixel art como las del fondo del gato: [x %, y %, forma, tamaño del pixel]. */
const STARS: [number, number, 'plus' | 'dots' | 'ring', number][] = [
  [4, 8, 'plus', 3],
  [18, 30, 'dots', 2],
  [31, 6, 'ring', 2],
  [46, 22, 'plus', 2],
  [62, 9, 'dots', 3],
  [78, 26, 'plus', 3],
  [92, 6, 'ring', 2],
  [9, 52, 'ring', 2],
  [27, 70, 'plus', 2],
  [52, 58, 'dots', 2],
  [70, 74, 'plus', 2],
  [88, 50, 'dots', 3],
  [6, 88, 'plus', 3],
  [40, 92, 'ring', 2],
  [60, 86, 'plus', 3],
  [83, 90, 'ring', 2],
  [96, 72, 'plus', 2],
];

/** Cuadritos de cada forma, en una grilla de 7×7 con el centro en (3, 3). */
const SHAPES: Record<'plus' | 'dots' | 'ring', [number, number][]> = {
  // Cruz: brazos de 2, un hueco y el punto del centro
  plus: [[3, 0], [3, 1], [3, 5], [3, 6], [0, 3], [1, 3], [5, 3], [6, 3], [3, 3]],
  // Solo las puntas
  dots: [[3, 1], [3, 5], [1, 3], [5, 3]],
  // Circulito de puntos
  ring: [[2, 0], [4, 0], [0, 2], [6, 2], [0, 4], [6, 4], [2, 6], [4, 6]],
};

function Stars() {
  return (
    <div aria-hidden="true" className="absolute inset-0">
      {STARS.map(([x, y, shape, px], i) => (
        <svg
          key={i}
          viewBox="0 0 7 7"
          width={7 * px}
          height={7 * px}
          shapeRendering="crispEdges"
          className="absolute -translate-x-1/2 -translate-y-1/2 fill-star motion-safe:animate-twinkle"
          style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${-(i * 0.37) % 2.6}s` }}
        >
          {SHAPES[shape].map(([cx, cy]) => (
            <rect key={`${cx}-${cy}`} x={cx} y={cy} width="1" height="1" />
          ))}
        </svg>
      ))}
    </div>
  );
}
