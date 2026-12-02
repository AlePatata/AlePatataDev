import { Hono } from 'hono';
import { KARAOKE, KARAOKE_PLAYLIST_ID, type KaraokeSong, type KaraokeState } from '../shared/karaoke';
import type { AppEnv } from './auth';
import { isPlaylistId, latestSongs, parsePlaylistPage } from './karaokeLogic';
import { liveStub } from './live';

/**
 * Karaoke de /cum (plan/21-karaoke.md). YouTube se lee solo cuando sincronizo desde Ajustes; el resultado
 * lo guarda el objeto en vivo y llega a los invitados por el WebSocket. No toca D1.
 */

async function loadPlaylist(playlistId: string, key: string): Promise<KaraokeState> {
  const songs: KaraokeSong[] = [];
  let pageToken: string | null = null;
  for (let page = 0; page < KARAOKE.maxPages; page++) {
    const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    url.search = new URLSearchParams({
      part: 'snippet',
      maxResults: '50',
      playlistId,
      key,
      ...(pageToken && { pageToken }),
    }).toString();
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`YouTube respondió ${res.status}`);
    const parsed = parsePlaylistPage(await res.json());
    songs.push(...parsed.songs);
    pageToken = parsed.next;
    if (!pageToken) break;
  }
  return { ...latestSongs(songs), syncedAt: new Date().toISOString() };
}

/** De la dueña (detrás de Access): `POST /sync` lee la playlist y la reparte. */
export const karaokeAdmin = new Hono<AppEnv>();

karaokeAdmin.post('/sync', async (c) => {
  const key = c.env.YOUTUBE_API_KEY;
  if (!key) return c.json({ error: 'Falta el secreto YOUTUBE_API_KEY' }, 503);
  if (!isPlaylistId(KARAOKE_PLAYLIST_ID)) return c.json({ error: 'Falta KARAOKE_PLAYLIST_ID en src/shared/karaoke.ts' }, 503);
  let state: KaraokeState;
  try {
    state = await loadPlaylist(KARAOKE_PLAYLIST_ID, key);
  } catch (e) {
    console.error('karaoke', e);
    return c.json({ error: 'No se pudo leer la playlist de YouTube' }, 502);
  }
  await liveStub(c.env).publish({ karaoke: state });
  return c.json(state);
});

/** Pública, solo para el plan B de /cum (sin WebSocket): lo último que sincronicé. */
export const publicKaraoke = new Hono<AppEnv>();

publicKaraoke.get('/', async (c) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex');
  return c.json<KaraokeState>(await liveStub(c.env).karaoke());
});
