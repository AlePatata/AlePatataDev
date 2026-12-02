import { describe, expect, it } from 'vitest';
import { addedAgo } from '../shared/karaoke';
import { isPlaylistId, latestSongs, parsePlaylistPage } from './karaokeLogic';

const item = (videoId: string, title: string, publishedAt: string, channel: string | undefined = 'Canal') => ({
  snippet: { title, publishedAt, videoOwnerChannelTitle: channel, resourceId: { kind: 'youtube#video', videoId } },
});

describe('parsePlaylistPage', () => {
  it('lee título, canal, fecha y la página siguiente', () => {
    const page = parsePlaylistPage({
      nextPageToken: 'EAAa',
      items: [item('abc123DEF45', 'Canción (Karaoke)', '2026-12-01T20:00:00Z', 'Artista - Topic')],
    });
    expect(page).toEqual({
      songs: [{ videoId: 'abc123DEF45', title: 'Canción (Karaoke)', channel: 'Artista', addedAt: '2026-12-01T20:00:00Z' }],
      next: 'EAAa',
    });
  });

  it('salta videos privados, borrados y lo que no tiene forma de video', () => {
    const page = parsePlaylistPage({
      items: [
        item('priv1234567', 'Private video', '2026-12-01T20:00:00Z', undefined),
        item('dele1234567', 'Deleted video', '2026-12-01T20:00:00Z', undefined),
        item('bad id!', 'Raro', '2026-12-01T20:00:00Z'),
        item('nodate12345', 'Sin fecha', 'ayer'),
        null,
        { snippet: 'x' },
      ],
    });
    expect(page).toEqual({ songs: [], next: null });
  });

  it('aguanta respuestas que no son lo esperado', () => {
    expect(parsePlaylistPage(null)).toEqual({ songs: [], next: null });
    expect(parsePlaylistPage({ items: 'x' })).toEqual({ songs: [], next: null });
  });
});

describe('latestSongs', () => {
  const song = (videoId: string, addedAt: string) => ({ videoId, title: videoId, channel: 'C', addedAt });

  it('ordena de la más nueva a la más antigua y corta', () => {
    const state = latestSongs(
      [song('a', '2026-12-01T10:00:00Z'), song('b', '2026-12-01T12:00:00Z'), song('c', '2026-12-01T11:00:00Z')],
      2,
    );
    expect(state.songs.map((s) => s.videoId)).toEqual(['b', 'c']);
    expect(state.total).toBe(3);
  });

  it('cuenta una vez las repetidas, con su fecha más nueva', () => {
    const state = latestSongs([song('a', '2026-12-01T10:00:00Z'), song('b', '2026-12-01T11:00:00Z'), song('a', '2026-12-01T12:00:00Z')]);
    expect(state.songs.map((s) => [s.videoId, s.addedAt])).toEqual([
      ['a', '2026-12-01T12:00:00Z'],
      ['b', '2026-12-01T11:00:00Z'],
    ]);
    expect(state.total).toBe(2);
  });
});

describe('isPlaylistId', () => {
  it('acepta ids de YouTube y rechaza lo demás', () => {
    expect(isPlaylistId('PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')).toBe(true);
    expect(isPlaylistId('')).toBe(false);
    expect(isPlaylistId('PL123&key=x')).toBe(false);
  });
});

describe('addedAgo', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  it('dice hace cuánto, en palabras cortas', () => {
    expect(addedAgo(now, '2026-12-02T11:59:30Z')).toBe('recién');
    expect(addedAgo(now, '2026-12-02T11:55:00Z')).toBe('hace 5 min');
    expect(addedAgo(now, '2026-12-02T09:30:00Z')).toBe('hace 2 h');
    expect(addedAgo(now, '2026-12-01T11:00:00Z')).toBe('hace 1 día');
    expect(addedAgo(now, '2026-11-28T12:00:00Z')).toBe('hace 4 días');
    expect(addedAgo(now, 'x')).toBe('');
  });
});
