import { describe, expect, it } from 'vitest';
import { parseSlots, parseWinner, validateActivity, validateBracketPatch, validateScores, validateTeam } from './torneoLogic';

describe('validateTeam', () => {
  it('pide nombre al crear y acepta emoji e integrantes opcionales', () => {
    expect(validateTeam({ name: 'Los Renos', emoji: '🦌', members: 'Ana y Pedro' }, false)).toBeNull();
    expect(validateTeam({ name: '  ' }, false)).toMatch(/nombre/);
    expect(validateTeam({ name: 'x'.repeat(41) }, false)).toMatch(/nombre/);
    expect(validateTeam({ name: 'A', members: 'x'.repeat(201) }, false)).toMatch(/integrantes/);
    expect(validateTeam([], false)).toBe('Cuerpo inválido');
  });

  it('al editar, cambia solo lo que viene', () => {
    expect(validateTeam({ members: null }, true)).toBeNull();
    expect(validateTeam({}, true)).toBe('No hay nada que cambiar');
    expect(validateTeam({ name: '' }, true)).toMatch(/nombre/);
  });
});

describe('validateActivity', () => {
  it('pide nombre y limita los textos', () => {
    expect(validateActivity({ name: 'Bingo', when: '24 dic · 19:00', prize: 'Pan de pascua', rules: 'Gana el primero' }, false)).toBeNull();
    expect(validateActivity({ when: '19:00' }, false)).toMatch(/nombre/);
    expect(validateActivity({ name: 'Bingo', prize: 'x'.repeat(121) }, false)).toMatch(/premio/);
    expect(validateActivity({ name: 'Bingo', rules: 'x'.repeat(601) }, false)).toMatch(/reglas/);
    expect(validateActivity({ rules: null }, true)).toBeNull();
    expect(validateActivity({ videoUrl: 'https://www.tiktok.com/@a/video/7312345678901234567' }, true)).toBeNull();
    expect(validateActivity({ videoUrl: '' }, true)).toBeNull();
    expect(validateActivity({ name: 'Bingo', videoUrl: 'javascript:alert(1)' }, false)).toMatch(/video/);
    expect(validateActivity({ name: 'Bingo', videoUrl: 'http://localhost/x' }, false)).toMatch(/video/);
    expect(validateActivity({}, true)).toBe('No hay nada que cambiar');
  });
});

describe('validateScores', () => {
  it('acepta puntos enteros (también negativos) o null por equipo', () => {
    expect(validateScores({ scores: { 1: 10, 2: -3, 3: null } })).toBeNull();
    expect(validateScores({ scores: {} })).toBeNull();
  });

  it('rechaza puntos con decimales, enormes o equipos raros', () => {
    expect(validateScores({ scores: { 1: 1.5 } })).toMatch(/enteros/);
    expect(validateScores({ scores: { 1: 10_001 } })).toMatch(/enteros/);
    expect(validateScores({ scores: { 1: '3' } })).toMatch(/enteros/);
    expect(validateScores({ scores: { abc: 1 } })).toBe('Equipo inválido');
    expect(validateScores({ scores: [1] })).toBe('Cuerpo inválido');
    expect(validateScores({})).toBe('Cuerpo inválido');
  });
});

describe('validateBracketPatch', () => {
  it('acepta título, premio y 8 semillas sin repetir', () => {
    expect(validateBracketPatch({ title: 'Ping-pong', prize: 'Una copa' })).toBeNull();
    expect(validateBracketPatch({ seeds: [1, 2, 3, null, null, null, null, 8] })).toBeNull();
  });

  it('rechaza semillas repetidas, de otro largo o que no son ids', () => {
    expect(validateBracketPatch({ seeds: [1, 1, null, null, null, null, null, null] })).toMatch(/dos llaves/);
    expect(validateBracketPatch({ seeds: [1, 2] })).toBe('Llaves inválidas');
    expect(validateBracketPatch({ seeds: [0, null, null, null, null, null, null, null] })).toBe('Llaves inválidas');
    expect(validateBracketPatch({ seeds: ['1', null, null, null, null, null, null, null] })).toBe('Llaves inválidas');
    expect(validateBracketPatch({})).toBe('No hay nada que cambiar');
  });
});

describe('parseWinner', () => {
  it('devuelve el id, null para quitarlo o undefined si no sirve', () => {
    expect(parseWinner({ winner: 3 })).toBe(3);
    expect(parseWinner({ winner: null })).toBeNull();
    expect(parseWinner({ winner: '3' })).toBeUndefined();
    expect(parseWinner({})).toBeUndefined();
    expect(parseWinner(null)).toBeUndefined();
  });
});

describe('parseSlots', () => {
  it('lee el JSON y completa el largo; si está roto, vacío', () => {
    expect(parseSlots('[1,null,"x",4]', 5)).toEqual([1, null, null, 4, null]);
    expect(parseSlots('roto', 2)).toEqual([null, null]);
    expect(parseSlots(null, 1)).toEqual([null]);
  });
});
