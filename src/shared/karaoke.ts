// Lista del karaoke de /cum, leída de una playlist de YouTube (plan/21-karaoke.md).

/**
 * Id de la playlist (lo que va después de `list=` en su link).
 * PLACEHOLDER: poner el de la playlist real antes de la fiesta.
 */
export const KARAOKE_PLAYLIST_ID = '';

export const KARAOKE = {
  /** Cuántas canciones se muestran, de la más nueva a la más antigua. */
  shown: 15,
  /** Páginas de 50 que se leen de YouTube como máximo (500 canciones). */
  maxPages: 10,
} as const;

export const playlistUrl = (id: string) => `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`;
export const songUrl = (videoId: string, playlistId: string) =>
  `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&list=${encodeURIComponent(playlistId)}`;
export const songThumbnail = (videoId: string) => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;

export interface KaraokeSong {
  videoId: string;
  title: string;
  /** Canal que subió el video (YouTube no dice quién lo agregó a la playlist). */
  channel: string | null;
  /** Cuándo se agregó a la playlist (ISO). */
  addedAt: string;
}

export interface KaraokeState {
  /** Las últimas agregadas, de la más nueva a la más antigua. */
  songs: KaraokeSong[];
  /** Cuántas canciones visibles tiene la playlist. */
  total: number;
  /** Cuándo la sincronicé desde Ajustes (ISO); `null` = nunca. */
  syncedAt: string | null;
}

export const EMPTY_KARAOKE: KaraokeState = { songs: [], total: 0, syncedAt: null };

/** "recién", "hace 5 min", "hace 2 h", "hace 3 días" desde `addedAt` hasta `now` (ms). */
export function addedAgo(now: number, addedAt: string): string {
  const ms = now - Date.parse(addedAt);
  if (!Number.isFinite(ms)) return '';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'recién';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'hace 1 día' : `hace ${days} días`;
}
