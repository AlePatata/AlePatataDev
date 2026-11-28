// Pizarra de pixeles del cumple (plan/18-pizarra.md), compartida por la página y el Worker.

export const BOARD = {
  width: 32,
  height: 32,
  /** Cada navegador puede pintar un cuadrito cada este tiempo. */
  cooldownMs: 20_000,
} as const;

/** Casilla sin pintar en `BoardState.cells`. */
export const EMPTY_CELL = '.';

/**
 * Colores fijos (no del tema: se ven igual en claro y oscuro). En D1 se guarda el índice, así que
 * solo se agregan al final; nunca se reordenan ni se borran.
 */
export const PALETTE: readonly { hex: string; name: string }[] = [
  // Gato arcoíris
  { hex: '#ff0000', name: 'Rojo' },
  { hex: '#ff9900', name: 'Naranjo' },
  { hex: '#ffff00', name: 'Amarillo' },
  { hex: '#33ff00', name: 'Verde' },
  { hex: '#0099ff', name: 'Azul' },
  { hex: '#6633ff', name: 'Morado' },
  { hex: '#ff99ff', name: 'Rosado' },
  { hex: '#ffcc99', name: 'Masa' },
  { hex: '#999999', name: 'Gris' },
  { hex: '#000000', name: 'Negro' },
  { hex: '#ffffff', name: 'Blanco' },
  { hex: '#0a3568', name: 'Cielo' },
  // Catppuccin Mocha
  { hex: '#f5e0dc', name: 'Rosewater' },
  { hex: '#f2cdcd', name: 'Flamingo' },
  { hex: '#f5c2e7', name: 'Pink' },
  { hex: '#cba6f7', name: 'Mauve' },
  { hex: '#f38ba8', name: 'Red' },
  { hex: '#eba0ac', name: 'Maroon' },
  { hex: '#fab387', name: 'Peach' },
  { hex: '#f9e2af', name: 'Yellow' },
  { hex: '#a6e3a1', name: 'Green' },
  { hex: '#94e2d5', name: 'Teal' },
  { hex: '#89dceb', name: 'Sky' },
  { hex: '#74c7ec', name: 'Sapphire' },
  { hex: '#89b4fa', name: 'Blue' },
  { hex: '#b4befe', name: 'Lavender' },
];

export interface BoardState {
  /** Una letra por casilla, fila por fila: `EMPTY_CELL` o el índice del color en base 36. */
  cells: string;
  /** Cuánto le falta a este navegador para poder pintar de nuevo (0 = ya puede). */
  waitMs: number;
}

export interface PixelInput {
  x: number;
  y: number;
  color: number;
}

/** El color de una casilla, o `null` si está vacía. */
export function cellColor(cells: string, x: number, y: number): number | null {
  const ch = cells[y * BOARD.width + x];
  return ch === undefined || ch === EMPTY_CELL ? null : parseInt(ch, 36);
}
