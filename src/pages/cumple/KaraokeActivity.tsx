import { ExternalLink, MicVocal, Music } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  KARAOKE,
  KARAOKE_PLAYLIST_ID,
  addedAgo,
  playlistUrl,
  songThumbnail,
  songUrl,
  type KaraokeSong,
  type KaraokeState,
} from '../../shared/karaoke';
import { cumpleApi, startPolling } from './api';

// Lista del karaoke, leída de una playlist de YouTube (plan/21-karaoke.md)

const card = 'bg-card rounded-2xl border border-line-soft shadow-sm';

/** Se pide al abrir y cada 2 minutos mientras esté en pantalla: no pasa por el WebSocket. */
export function KaraokeActivity({ onScreen }: { onScreen: boolean }) {
  const [state, setState] = useState<KaraokeState>();
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!onScreen || !KARAOKE_PLAYLIST_ID) return;
    return startPolling(() => {
      setNow(Date.now());
      cumpleApi<KaraokeState>('/karaoke').then(
        (s) => {
          setState(s);
          setError(undefined);
        },
        (e) => setError(e.message),
      );
    }, KARAOKE.refreshMs);
  }, [onScreen]);

  return (
    <div className={`${card} p-4 sm:p-6 space-y-4`}>
      <div className="text-center">
        <h3 className="text-lg font-semibold text-ink flex items-center justify-center gap-2">
          <MicVocal size={20} className="text-accent" aria-hidden="true" />
          Karaoke
        </h3>
        <p className="text-[11px] leading-snug text-ink-faint">Las últimas canciones agregadas a la playlist.</p>
      </div>

      {!KARAOKE_PLAYLIST_ID ? (
        <p className="text-sm text-ink-muted text-center">La playlist todavía no está lista. ¡Vuelve más cerca del día! 🎤</p>
      ) : (
        <>
          {state ? (
            state.songs.length ? (
              <ol className="space-y-2">
                {state.songs.map((song) => (
                  <Song key={song.videoId} song={song} now={now} />
                ))}
              </ol>
            ) : (
              <p className="text-sm text-ink-muted text-center">Todavía no hay canciones. ¡Agrega la primera! 🎶</p>
            )
          ) : (
            !error && <p className="text-sm text-ink-muted text-center">Cargando…</p>
          )}
          {error && <p className="text-sm text-danger bg-danger-soft rounded-lg px-3 py-2">{error}</p>}
          <a
            href={playlistUrl(KARAOKE_PLAYLIST_ID)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 w-full sm:w-auto sm:mx-auto px-4 flex items-center justify-center gap-2 bg-accent text-on-accent rounded-xl font-medium hover:bg-accent-hover"
          >
            <ExternalLink size={18} />
            Abrir la playlist{state && state.total > state.songs.length ? ` (${state.total} canciones)` : ''}
          </a>
        </>
      )}
    </div>
  );
}

function Song({ song, now }: { song: KaraokeSong; now: number }) {
  const [thumb, setThumb] = useState(true);
  return (
    <li>
      <a
        href={songUrl(song.videoId, KARAOKE_PLAYLIST_ID)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-3 rounded-xl p-1.5 -mx-1.5 hover:bg-soft"
      >
        {thumb ? (
          <img
            src={songThumbnail(song.videoId)}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setThumb(false)}
            className="w-20 aspect-video shrink-0 rounded-lg object-cover bg-soft"
          />
        ) : (
          <span className="w-20 aspect-video shrink-0 rounded-lg bg-soft flex items-center justify-center text-ink-faint">
            <Music size={20} aria-hidden="true" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink line-clamp-2">{song.title}</span>
          <span className="block text-xs text-ink-muted truncate">
            {[song.channel, addedAgo(now, song.addedAt)].filter(Boolean).join(' · ')}
          </span>
        </span>
      </a>
    </li>
  );
}
