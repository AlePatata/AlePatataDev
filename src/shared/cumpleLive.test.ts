import { describe, expect, it } from 'vitest';
import { LIVE, parseLiveMessage, reconnectDelay, withMine, type LiveShared } from './cumpleLive';

const shared: LiveShared = {
  cloud: { question: { id: 1, prompt: '¿Qué me regalo?', open: true }, words: [{ word: 'Gato', key: 'gato', count: 2 }] },
  board: { cells: '..3.' },
  wordle: { date: '2026-12-20', length: 5, leaderboard: [{ name: null, tries: 3, solvedAt: 1 }], solvers: 1 },
  karaoke: {
    songs: [{ videoId: 'abc123DEF45', title: 'Canción', channel: 'Artista', addedAt: '2026-12-01T20:00:00Z' }],
    total: 1,
    syncedAt: '2026-12-02T20:00:00Z',
  },
  gifts: {
    gifts: [{ id: 1, name: 'Un libro', note: null, url: null, imageUrl: null, price: 15000, suggested: false, claimed: true }],
  },
};

describe('parseLiveMessage', () => {
  it('lee una foto completa', () => {
    expect(parseLiveMessage(JSON.stringify({ type: 'snapshot', ...shared }))).toEqual(shared);
  });

  it('lee la versión desplegada solo de la foto completa', () => {
    expect(parseLiveMessage(JSON.stringify({ type: 'snapshot', build: 'abc123', ...shared }))).toEqual({ ...shared, build: 'abc123' });
    expect(parseLiveMessage(JSON.stringify({ type: 'snapshot', build: 3, ...shared }))).toEqual(shared);
    expect(parseLiveMessage(JSON.stringify({ type: 'update', build: 'abc123', board: { cells: 'a' } }))).toEqual({ board: { cells: 'a' } });
  });

  it('lee una actualización con solo un pedazo', () => {
    expect(parseLiveMessage(JSON.stringify({ type: 'update', board: { cells: 'a' } }))).toEqual({ board: { cells: 'a' } });
  });

  it('acepta una nube sin pregunta', () => {
    expect(parseLiveMessage(JSON.stringify({ type: 'update', cloud: { question: null, words: [] } }))).toEqual({
      cloud: { question: null, words: [] },
    });
  });

  it('ignora pedazos mal formados', () => {
    expect(parseLiveMessage(JSON.stringify({ type: 'update', board: { cells: 3 }, wordle: { date: 'x' } }))).toBeNull();
    expect(parseLiveMessage(JSON.stringify({ type: 'update', board: { cells: 'a' }, cloud: { words: 'x' } }))).toEqual({
      board: { cells: 'a' },
    });
  });

  it('lee el karaoke sin sincronizar y descarta uno mal formado', () => {
    const empty = { songs: [], total: 0, syncedAt: null };
    expect(parseLiveMessage(JSON.stringify({ type: 'update', karaoke: empty }))).toEqual({ karaoke: empty });
    expect(parseLiveMessage(JSON.stringify({ type: 'update', karaoke: { songs: 'x', total: 0, syncedAt: null } }))).toBeNull();
  });

  it('rechaza una foto incompleta', () => {
    expect(parseLiveMessage(JSON.stringify({ type: 'snapshot', board: shared.board }))).toBeNull();
  });

  it('ignora lo que no es un mensaje (pong, JSON roto, otros tipos)', () => {
    for (const text of ['pong', '{', 'null', '[]', JSON.stringify({ type: 'otro', ...shared }), 42]) {
      expect(parseLiveMessage(text)).toBeNull();
    }
  });
});

describe('reconnectDelay', () => {
  it('duplica la espera en cada intento', () => {
    expect(reconnectDelay(0, 1)).toBe(1000);
    expect(reconnectDelay(1, 1)).toBe(2000);
    expect(reconnectDelay(3, 1)).toBe(8000);
  });

  it('nunca pasa del máximo', () => {
    expect(reconnectDelay(20, 1)).toBe(LIVE.maxDelayMs);
    expect(reconnectDelay(1000, 1)).toBe(LIVE.maxDelayMs);
  });

  it('con azar queda entre la mitad y el total', () => {
    expect(reconnectDelay(2, 0)).toBe(2000);
    expect(reconnectDelay(2, 0.5)).toBe(3000);
    expect(reconnectDelay(2, 7)).toBe(4000);
    expect(reconnectDelay(-1, 0)).toBe(500);
  });
});

describe('withMine', () => {
  it('marca solo la fila del puesto propio', () => {
    const lb = [
      { name: 'A', tries: 2, solvedAt: 1 },
      { name: null, tries: 4, solvedAt: 2 },
    ];
    expect(withMine(lb, 2).map((r) => r.mine)).toEqual([false, true]);
    expect(withMine(lb, null).map((r) => r.mine)).toEqual([false, false]);
    expect(withMine(lb, 11).map((r) => r.mine)).toEqual([false, false]);
  });
});
