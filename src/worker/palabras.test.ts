import { describe, expect, it } from 'vitest';
import { WORDLE, isWordleWord, normalizeWordle } from '../shared/cumpleWordle';
import chilenismos from './data/chilenismos.txt?raw';
import list from './data/palabras.txt?raw';
import { inDictionary } from './palabras';

describe('diccionario del Wordle', () => {
  const words = list.split('\n').filter(Boolean);

  it('tiene palabras comunes, plurales, conjugaciones y algunas chilenas', () => {
    for (const w of ['TORTA', 'GATOS', 'COMEN', 'ARBOL', 'NIÑOS', 'PALTA', 'PISCO', 'CHELA']) {
      expect(inDictionary(w), w).toBe(true);
    }
  });

  it('suma los chilenismos que la lista general no trae', () => {
    for (const w of ['CUICO', 'CUECA', 'GUATA', 'ÑATAS', 'LUKAS']) expect(inDictionary(w), w).toBe(true);
  });

  it('los chilenismos también están normalizados, ordenados y sin repetir con la lista general', () => {
    const extra = chilenismos.split('\n').filter(Boolean);
    expect(extra.filter((w) => normalizeWordle(w) !== w || !isWordleWord(w) || [...w].length !== WORDLE.length)).toEqual([]);
    expect([...extra].sort()).toEqual(extra);
    expect(extra.filter((w) => words.includes(w))).toEqual([]);
  });

  it('no tiene letras al azar ni palabras que nadie usa', () => {
    for (const w of ['TORXA', 'QWERT', 'AAAAA', 'GIBAO', 'MEAJA', 'GUAPE']) expect(inDictionary(w), w).toBe(false);
  });

  it('cada línea ya está normalizada, ordenada y sin repetir', () => {
    expect(words.length).toBeGreaterThan(3_000);
    const bad = words.filter((w) => normalizeWordle(w) !== w || !isWordleWord(w) || [...w].length !== WORDLE.length);
    expect(bad).toEqual([]);
    expect(new Set(words).size).toBe(words.length);
    expect([...words].sort()).toEqual(words);
  });
});
