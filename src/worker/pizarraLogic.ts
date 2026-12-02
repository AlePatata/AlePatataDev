import { BOARD, EMPTY_CELL, PALETTE, type PixelInput } from '../shared/pizarra';

// Lógica pura de la pizarra del cumple (plan/18-pizarra.md)

const isInt = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < max;

export function validatePixel(body: unknown): PixelInput | { error: string } {
  if (!body || typeof body !== 'object') return { error: 'Datos inválidos' };
  const { x, y, color } = body as Record<string, unknown>;
  if (!isInt(x, BOARD.width) || !isInt(y, BOARD.height)) return { error: 'Esa casilla no está en la pizarra' };
  if (!isInt(color, PALETTE.length)) return { error: 'Ese color no está en la paleta' };
  return { x, y, color };
}

/** Arma el texto de la pizarra (ver `BoardState.cells`); ignora filas fuera de la grilla o de la paleta. */
export function encodeBoard(pixels: PixelInput[]): string {
  const cells: string[] = Array(BOARD.width * BOARD.height).fill(EMPTY_CELL);
  for (const p of pixels) {
    if (isInt(p.x, BOARD.width) && isInt(p.y, BOARD.height) && isInt(p.color, PALETTE.length)) {
      cells[p.y * BOARD.width + p.x] = p.color.toString(36);
    }
  }
  return cells.join('');
}

/** Dónde va la casilla en `cells` (desde 0) y qué carácter la representa. */
export function cellPatch({ x, y, color }: PixelInput): { index: number; char: string } {
  return { index: y * BOARD.width + x, char: color.toString(36) };
}

/** Cuánto falta para volver a pintar, si pintó por última vez en `lastAt` (ms). */
export function waitFor(lastAt: number | null | undefined, now: number): number {
  if (lastAt == null) return 0;
  return Math.max(0, Math.min(BOARD.cooldownMs, lastAt + BOARD.cooldownMs - now));
}
