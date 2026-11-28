import { BOARD, PALETTE, cellColor } from '../shared/pizarra';

// La grilla de la pizarra del cumple (plan/18-pizarra.md): un SVG con un rect por casilla pintada y un solo
// manejador de clics. Tocar una casilla solo la elige; se pinta con el botón (o Enter con el teclado).

export type Cell = { x: number; y: number };

const { width: W, height: H } = BOARD;

interface Props {
  cells: string;
  selected: Cell | null;
  /** Color con que se muestra la casilla elegida (vista previa). */
  color: number;
  onSelect: (cell: Cell) => void;
  onPaint: () => void;
}

export function PixelBoard({ cells, selected, color, onSelect, onPaint }: Props) {
  function pick(e: React.MouseEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * W);
    const y = Math.floor(((e.clientY - box.top) / box.height) * H);
    if (x >= 0 && x < W && y >= 0 && y < H) onSelect({ x, y });
  }

  function key(e: React.KeyboardEvent) {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (e.key in moves) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      const from = selected ?? { x: Math.floor(W / 2) - dx, y: Math.floor(H / 2) - dy };
      onSelect({ x: Math.min(W - 1, Math.max(0, from.x + dx)), y: Math.min(H - 1, Math.max(0, from.y + dy)) });
    } else if ((e.key === 'Enter' || e.key === ' ') && selected) {
      e.preventDefault();
      onPaint();
    }
  }

  const painted: React.ReactNode[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = cellColor(cells, x, y);
      if (c !== null) painted.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={PALETTE[c]?.hex} />);
    }
  }

  const current = selected && cellColor(cells, selected.x, selected.y);
  const label = selected
    ? `Casilla ${selected.x + 1}, ${selected.y + 1}: ${current === null ? 'vacía' : PALETTE[current!]?.name}`
    : 'Usa las flechas para elegir una casilla';

  return (
    <div className="w-full max-w-[32rem] mx-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="application"
        aria-label="Pizarra. Flechas para moverte, Enter para pintar"
        aria-describedby="pizarra-casilla"
        tabIndex={0}
        onClick={pick}
        onKeyDown={key}
        shapeRendering="crispEdges"
        className="block w-full aspect-square rounded-lg border border-line bg-card cursor-crosshair touch-manipulation focus:outline-2 focus:outline-offset-2 focus:outline-mark"
      >
        {painted}
        {/* Cuadrícula: líneas de 1 px sin importar el tamaño */}
        <g className="stroke-line" strokeWidth="1" vectorEffect="non-scaling-stroke">
          {Array.from({ length: W - 1 }, (_, i) => (
            <line key={`v${i}`} x1={i + 1} x2={i + 1} y1="0" y2={H} vectorEffect="non-scaling-stroke" />
          ))}
          {Array.from({ length: H - 1 }, (_, i) => (
            <line key={`h${i}`} y1={i + 1} y2={i + 1} x1="0" x2={W} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        {selected && (
          <rect
            x={selected.x}
            y={selected.y}
            width="1"
            height="1"
            fill={PALETTE[color].hex}
            className="stroke-ink motion-safe:animate-pulse"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <p id="pizarra-casilla" className="sr-only" aria-live="polite">
        {label}
      </p>
    </div>
  );
}
