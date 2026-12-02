import { Hono } from 'hono';
import { KARAOKE, KARAOKE_PLAYLIST_ID, type KaraokeSong, type KaraokeState } from '../shared/karaoke';
import type { AppEnv } from './auth';
import { isPlaylistId, latestSongs, parsePlaylistPage } from './karaokeLogic';

/** Karaoke de /cum (plan/21-karaoke.md): lee la playlist de YouTube, sin tocar D1. */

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
  return latestSongs(songs);
}

export const publicKaraoke = new Hono<AppEnv>();

publicKaraoke.get('/', async (c) => {
  const key = c.env.YOUTUBE_API_KEY;
  if (!key || !isPlaylistId(KARAOKE_PLAYLIST_ID)) return c.json({ error: 'El karaoke todavía no está listo' }, 503);

  // Una copia por minuto en la caché del borde: los invitados no gastan la cuota de YouTube
  const cache = caches.default;
  const cacheKey = new Request(new URL(`/api/public/cumple/karaoke/cache/${KARAOKE_PLAYLIST_ID}`, c.req.url));
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let state: KaraokeState;
  try {
    state = await loadPlaylist(KARAOKE_PLAYLIST_ID, key);
  } catch (e) {
    console.error('karaoke', e);
    return c.json({ error: 'No se pudo leer la playlist, intenta en un rato' }, 502);
  }
  const res = Response.json(state, {
    headers: { 'Cache-Control': `public, max-age=${KARAOKE.cacheSeconds}`, 'X-Robots-Tag': 'noindex' },
  });
  c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
});
