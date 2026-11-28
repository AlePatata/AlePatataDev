import { describe, expect, it } from 'vitest';
import { countdown } from '../shared/cumple';
import { cleanWord, validateQuestion, validateWord, voterId, wordKey } from './cumpleLogic';

describe('countdown', () => {
  const target = Date.UTC(2027, 2, 15, 3);

  it('separa días, horas, minutos y segundos', () => {
    const now = target - ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000;
    expect(countdown(now, target)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5, done: false });
  });

  it('ignora los milisegundos que sobran', () => {
    expect(countdown(target - 1500, target)).toMatchObject({ seconds: 1, done: false });
  });

  it('queda en cero cuando llega o ya pasó', () => {
    expect(countdown(target, target)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, done: true });
    expect(countdown(target + 99_000, target).done).toBe(true);
  });
});

describe('voterId', () => {
  it('acepta un UUID y lo deja en minúsculas', () => {
    expect(voterId(' 3F2504E0-4F89-11D3-9A0C-0305E82C3301 ')).toBe('3f2504e0-4f89-11d3-9a0c-0305e82c3301');
  });

  it('rechaza lo demás', () => {
    expect(voterId(undefined)).toBeNull();
    expect(voterId('')).toBeNull();
    expect(voterId('hola')).toBeNull();
    expect(voterId("3f2504e0-4f89-11d3-9a0c-0305e82c3301' OR 1=1")).toBeNull();
  });
});

describe('cleanWord y wordKey', () => {
  it('colapsa espacios y quita caracteres de control', () => {
    expect(cleanWord('  torta \n de\t\u200bpiña ')).toBe('torta de piña');
  });

  it('agrupa mayúsculas, tildes y signos a los lados', () => {
    expect(wordKey('¡Café!')).toBe('cafe');
    expect(wordKey('cafe')).toBe('cafe');
    expect(wordKey('  PIÑA ')).toBe('pina');
    expect(wordKey('rock & roll')).toBe('rock & roll');
  });

  it('deja vacío lo que solo son signos', () => {
    expect(wordKey('?!...')).toBe('');
  });
});

describe('validateWord', () => {
  it('limpia la palabra y calcula su clave', () => {
    expect(validateWord({ questionId: 3, word: '  Bailar  ' })).toEqual({ questionId: 3, word: 'Bailar', key: 'bailar' });
  });

  it('acepta emojis contándolos como una letra', () => {
    expect(validateWord({ questionId: 1, word: '🎂'.repeat(25) })).toMatchObject({ word: '🎂'.repeat(25) });
  });

  it('rechaza palabras vacías, largas o mal formadas', () => {
    expect(validateWord(null)).toHaveProperty('error');
    expect(validateWord({ questionId: 1, word: '   ' })).toHaveProperty('error');
    expect(validateWord({ questionId: 1, word: '!!' })).toHaveProperty('error');
    expect(validateWord({ questionId: 1, word: 'a'.repeat(26) })).toHaveProperty('error');
    expect(validateWord({ questionId: 1, word: 5 })).toHaveProperty('error');
    expect(validateWord({ questionId: 0, word: 'hola' })).toHaveProperty('error');
    expect(validateWord({ questionId: '1', word: 'hola' })).toHaveProperty('error');
  });
});

describe('validateQuestion', () => {
  it('pide la pregunta al crear', () => {
    expect(validateQuestion({ prompt: '¿Qué traes a la fiesta?' }, false)).toBeNull();
    expect(validateQuestion({}, false)).not.toBeNull();
    expect(validateQuestion({ prompt: '  ' }, false)).not.toBeNull();
    expect(validateQuestion({ prompt: 'a'.repeat(121) }, false)).not.toBeNull();
  });

  it('acepta cambios sueltos con el tipo correcto', () => {
    expect(validateQuestion({ open: false }, true)).toBeNull();
    expect(validateQuestion({ active: true }, true)).toBeNull();
    expect(validateQuestion({}, true)).not.toBeNull();
    expect(validateQuestion({ open: 'no' }, true)).not.toBeNull();
    expect(validateQuestion([], true)).not.toBeNull();
  });
});
