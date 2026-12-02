import { describe, expect, it } from 'vitest';
import { BOARD, PALETTE, cellColor } from '../shared/pizarra';
import { cellPatch, encodeBoard, validatePixel, waitFor } from './pizarraLogic';

describe('validatePixel', () => {
  it('acepta una casilla y un color válidos', () => {
    expect(validatePixel({ x: 0, y: 31, color: 3 })).toEqual({ x: 0, y: 31, color: 3 });
  });

  it('rechaza casillas fuera de la grilla', () => {
    for (const p of [{ x: -1, y: 0 }, { x: BOARD.width, y: 0 }, { x: 0, y: BOARD.height }, { x: 1.5, y: 0 }, { x: '1', y: 0 }]) {
      expect(validatePixel({ ...p, color: 0 })).toHaveProperty('error');
    }
  });

  it('rechaza colores fuera de la paleta', () => {
    expect(validatePixel({ x: 0, y: 0, color: PALETTE.length })).toHaveProperty('error');
    expect(validatePixel({ x: 0, y: 0, color: -1 })).toHaveProperty('error');
    expect(validatePixel({ x: 0, y: 0 })).toHaveProperty('error');
  });

  it('rechaza cuerpos que no son objetos', () => {
    expect(validatePixel(null)).toHaveProperty('error');
    expect(validatePixel('hola')).toHaveProperty('error');
  });
});

describe('encodeBoard', () => {
  it('pone cada color en su casilla y deja el resto vacío', () => {
    const cells = encodeBoard([
      { x: 0, y: 0, color: 0 },
      { x: 31, y: 31, color: PALETTE.length - 1 },
      { x: 5, y: 2, color: 12 },
    ]);
    expect(cells).toHaveLength(BOARD.width * BOARD.height);
    expect(cellColor(cells, 0, 0)).toBe(0);
    expect(cellColor(cells, 31, 31)).toBe(PALETTE.length - 1);
    expect(cellColor(cells, 5, 2)).toBe(12);
    expect(cellColor(cells, 1, 0)).toBeNull();
  });

  it('ignora filas inválidas', () => {
    expect(encodeBoard([{ x: 99, y: 0, color: 1 }, { x: 0, y: 0, color: 99 }])).toBe(encodeBoard([]));
  });

  it('el índice cabe en un carácter (paleta de a lo más 36 colores)', () => {
    expect(PALETTE.length).toBeLessThanOrEqual(36);
  });
});

describe('waitFor', () => {
  it('no espera si nunca pintó', () => {
    expect(waitFor(null, 1000)).toBe(0);
  });

  it('cuenta lo que falta de la espera', () => {
    expect(waitFor(1000, 1000)).toBe(BOARD.cooldownMs);
    expect(waitFor(1000, 6000)).toBe(BOARD.cooldownMs - 5000);
    expect(waitFor(1000, 1000 + BOARD.cooldownMs + 5)).toBe(0);
  });

  it('no espera más que la espera completa aunque la hora guardada esté en el futuro', () => {
    expect(waitFor(10_000_000, 0)).toBe(BOARD.cooldownMs);
  });
});

describe('cellPatch', () => {
  it('cambia en el texto la misma casilla que encodeBoard', () => {
    const before = encodeBoard([{ x: 3, y: 2, color: 1 }]);
    const pixel = { x: 31, y: 5, color: PALETTE.length - 1 };
    const { index, char } = cellPatch(pixel);
    // Lo mismo que hace el UPDATE con substr (que cuenta desde 1)
    const patched = before.slice(0, index) + char + before.slice(index + 1);
    expect(patched).toBe(encodeBoard([{ x: 3, y: 2, color: 1 }, pixel]));
    expect(cellColor(patched, 31, 5)).toBe(PALETTE.length - 1);
  });

  it('funciona en la primera y la última casilla', () => {
    expect(cellPatch({ x: 0, y: 0, color: 0 }).index).toBe(0);
    expect(cellPatch({ x: BOARD.width - 1, y: BOARD.height - 1, color: 0 }).index).toBe(BOARD.width * BOARD.height - 1);
  });
});
