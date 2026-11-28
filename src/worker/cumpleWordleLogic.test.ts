import { describe, expect, it } from 'vitest';
import { normalizeWordle } from '../shared/cumpleWordle';
import { isDate, score, solved, validateGuess, validateName, validateWordle } from './cumpleWordleLogic';

describe('score', () => {
  it('marca verdes, amarillas y grises', () => {
    expect(score('GATOS', 'GOTAS')).toEqual(['hit', 'near', 'hit', 'near', 'hit']);
    expect(score('GATOS', 'PERRO')).toEqual(['miss', 'miss', 'miss', 'miss', 'near']);
  });

  it('no cuenta dos veces una letra repetida', () => {
    // Una sola A en la respuesta: la primera A del intento es amarilla, la segunda gris
    expect(score('PERLA', 'AAXXX')).toEqual(['near', 'miss', 'miss', 'miss', 'miss']);
    // La verde gana sobre la amarilla
    expect(score('PERLA', 'AXXXA')).toEqual(['miss', 'miss', 'miss', 'miss', 'hit']);
  });

  it('respeta letras repetidas en la respuesta', () => {
    expect(score('ARRAS', 'RARAS')).toEqual(['near', 'near', 'hit', 'hit', 'hit']);
  });

  it('trata la Ñ como su propia letra', () => {
    expect(score('CAÑON', 'CANON')).toEqual(['hit', 'hit', 'miss', 'hit', 'hit']);
  });

  it('reconoce cuándo está resuelto', () => {
    expect(solved(score('TORTA', 'TORTA'))).toBe(true);
    expect(solved(score('TORTA', 'TORTO'))).toBe(false);
    expect(solved([])).toBe(false);
  });
});

describe('normalizeWordle', () => {
  it('pasa a mayúsculas y quita tildes, pero deja la Ñ', () => {
    expect(normalizeWordle(' Cañón ')).toBe('CAÑON');
    expect(normalizeWordle('pingüino')).toBe('PINGUINO');
    // Ñ escrita como N + tilde combinada
    expect(normalizeWordle('ño')).toBe('ÑO');
  });
});

describe('validateGuess', () => {
  it('acepta una palabra del largo correcto', () => {
    expect(validateGuess({ guess: 'gatós' }, 5)).toEqual({ guess: 'GATOS' });
  });

  it('rechaza largos distintos, espacios y símbolos', () => {
    expect(validateGuess({ guess: 'gato' }, 5)).toHaveProperty('error');
    expect(validateGuess({ guess: 'ga to' }, 5)).toHaveProperty('error');
    expect(validateGuess({ guess: 'gat0s' }, 5)).toHaveProperty('error');
    expect(validateGuess({}, 5)).toHaveProperty('error');
    expect(validateGuess(null, 5)).toHaveProperty('error');
  });
});

describe('validateWordle', () => {
  it('normaliza la palabra', () => {
    expect(validateWordle({ date: '2026-12-20', word: 'Pastel' })).toEqual({ date: '2026-12-20', word: 'PASTEL' });
  });

  it('rechaza largos fuera de 4 a 7', () => {
    expect(validateWordle({ date: '2026-12-20', word: 'sol' })).toHaveProperty('error');
    expect(validateWordle({ date: '2026-12-20', word: 'cumpleaños' })).toHaveProperty('error');
  });

  it('rechaza fechas inválidas', () => {
    expect(validateWordle({ date: '2026-02-30', word: 'torta' })).toHaveProperty('error');
    expect(validateWordle({ date: '20-12-2026', word: 'torta' })).toHaveProperty('error');
  });
});

describe('isDate', () => {
  it('acepta solo días que existen', () => {
    expect(isDate('2028-02-29')).toBe(true);
    expect(isDate('2027-02-29')).toBe(false);
    expect(isDate('2026-13-01')).toBe(false);
  });
});

describe('validateName', () => {
  it('limpia espacios y limita el largo', () => {
    expect(validateName({ name: '  Patata   feliz ' })).toEqual({ name: 'Patata feliz' });
    expect(validateName({ name: 'x'.repeat(21) })).toHaveProperty('error');
    expect(validateName({ name: '   ' })).toHaveProperty('error');
  });
});
