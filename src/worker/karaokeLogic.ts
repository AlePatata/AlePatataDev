import { KARAOKE, type KaraokeSong, type KaraokeState } from '../shared/karaoke';

// Lectura pura de la YouTube Data API para el karaoke de /cum (plan/21-karaoke.md).

/** Ids de playlist de YouTube: letras, números, `-` y `_`. */
export function isPlaylistId(id: string): boolean {
  return /^[A-Za-z0-9_-]{10,64}$/.test(id);
}

const isVideoId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(id);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Videos privados o borrados: siguen en la playlist pero sin título ni canal. */
const HIDDEN_TITLES = new Set(['Private video', 'Deleted video']);

/** Una página de `playlistItems.list?part=snippet`, sin confiar en su forma. */
export function parsePlaylistPage(json: unknown): { songs: KaraokeSong[]; next: string | null } {
  const page = (json && typeof json === 'object' ? json : {}) as { items?: unknown; nextPageToken?: unknown };
  const songs: KaraokeSong[] = [];
  for (const item of Array.isArray(page.items) ? page.items : []) {
    const s = (item as { snippet?: Record<string, unknown> } | null)?.snippet;
    if (!s || typeof s !== 'object') continue;
    const videoId = (s.resourceId as { videoId?: unknown } | undefined)?.videoId;
    const title = text(s.title);
    const addedAt = text(s.publishedAt);
    const channel = text(s.videoOwnerChannelTitle);
    // Los privados y borrados no traen el canal del dueño
    if (!isVideoId(videoId) || !title || HIDDEN_TITLES.has(title) || !channel) continue;
    if (!addedAt || !Number.isFinite(Date.parse(addedAt))) continue;
    songs.push({ videoId, title, channel: channel.replace(/ - Topic$/, ''), addedAt });
  }
  return { songs, next: text(page.nextPageToken) };
}

/** Las últimas agregadas primero, sin repetidos (queda la vez más reciente). */
export function latestSongs(songs: KaraokeSong[], shown: number = KARAOKE.shown): Omit<KaraokeState, 'syncedAt'> {
  const newest = new Map<string, KaraokeSong>();
  for (const song of songs) {
    const seen = newest.get(song.videoId);
    if (!seen || Date.parse(song.addedAt) > Date.parse(seen.addedAt)) newest.set(song.videoId, song);
  }
  const sorted = [...newest.values()].sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
  return { songs: sorted.slice(0, shown), total: sorted.length };
}
