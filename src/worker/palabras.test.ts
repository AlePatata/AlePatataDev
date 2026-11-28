import { describe, expect, it } from 'vitest';
import { WORDLE, isWordleWord, normalizeWordle } from '../shared/cumpleWordle';
import list from './data/palabras.txt?raw';
import { inDictionary } from './palabras';

describe('diccionario del Wordle', () => {
  const words = list.split('\n').filter(Boolean);

  it('tiene palabras comunes, plurales y conjugaciones', () => {
    for (const w of ['TORTA', 'GATOS', 'COMEN', 'CANTABA', 'ARBOL', 'NIÑO', 'PALTA', 'POLOLO', 'FIESTA']) {
      expect(inDictionary(w), w).toBe(true);
    }
  });

  it('no tiene letras al azar', () => {
    for (const w of ['TORXA', 'QWERT', 'AAAAA']) expect(inDictionary(w), w).toBe(false);
  });

  it('cada línea ya está normalizada, ordenada y sin repetir', () => {
    expect(words.length).toBeGreaterThan(50_000);
    const bad = words.filter((w) => {
      const n = [...w].length;
      return normalizeWordle(w) !== w || !isWordleWord(w) || n < WORDLE.minLength || n > WORDLE.maxLength;
    });
    expect(bad).toEqual([]);
    expect(new Set(words).size).toBe(words.length);
    expect([...words].sort()).toEqual(words);
  });
});
