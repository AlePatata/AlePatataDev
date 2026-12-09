import { useCallback, useEffect, useRef, useState } from 'react';
import { LIVE, parseLiveMessage, reconnectDelay, type LiveShared } from '../../shared/cumpleLive';

// /cum en vivo (plan/20-cumple-en-vivo.md): un WebSocket por página que recibe lo que cambia para todos.
// No hay polling: si no hay conexión, la página no pregunta nada hasta que vuelve a conectarse.

/** `offline` = varios intentos fallidos; se sigue intentando, más lento y solo con la pestaña a la vista. */
export type LiveStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

/**
 * Si el servidor ya tiene otra versión, esta pestaña quedó con código viejo (una SPA abierta por días no se
 * recarga sola): se recarga una vez. Si después de recargar sigue distinta, no insiste.
 */
function reloadIfStale(build: string | undefined) {
  if (!build || build === __BUILD_ID__) return;
  const key = `cumple-reloaded-for-${build}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    return; // Sin sessionStorage no hay cómo evitar un loop
  }
  location.reload();
}

/** Un dato con cuándo llegó (ms), para mostrar el más nuevo entre lo que llegó en vivo y por HTTP. */
export interface Stamped<T> {
  value: T;
  at: number;
}
export const stamp = <T,>(value: T): Stamped<T> => ({ value, at: Date.now() });

/** El más nuevo de los dos; con empate gana `a`. */
export function newest<T>(a: Stamped<T> | undefined, b: Stamped<T> | undefined): T | undefined {
  if (!a || !b) return (a ?? b)?.value;
  return a.at >= b.at ? a.value : b.value;
}

export type LiveSlices = { [K in keyof LiveShared]?: Stamped<LiveShared[K]> };

export function useCumpleLive(): { live: LiveSlices; status: LiveStatus; retry: () => void } {
  const [live, setLive] = useState<LiveSlices>({});
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const retryRef = useRef<() => void>(() => {});

  useEffect(() => {
    let ws: WebSocket | null = null;
    let attempt = 0;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pong: ReturnType<typeof setTimeout> | undefined;
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/public/cumple/live`;
    const visible = () => document.visibilityState === 'visible';

    function scheduleRetry() {
      if (stopped) return;
      setStatus(attempt + 1 >= LIVE.offlineAfter ? 'offline' : 'reconnecting');
      clearTimeout(retry);
      // Con la pestaña escondida no se reintenta: se vuelve a conectar al mirarla (`onVisible`)
      if (visible()) retry = setTimeout(connect, reconnectDelay(attempt++, Math.random()));
    }

    function connect() {
      clearTimeout(retry);
      if (stopped || ws) return;
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch {
        return scheduleRetry();
      }
      ws = socket;
      socket.onopen = () => {
        attempt = 0;
        setStatus('live');
      };
      socket.onmessage = (e) => {
        if (e.data === 'pong') return clearTimeout(pong);
        const m = parseLiveMessage(e.data);
        if (!m) return;
        reloadIfStale(m.build);
        const at = Date.now();
        setLive((prev) => ({
          ...prev,
          ...(m.cloud && { cloud: { value: m.cloud, at } }),
          ...(m.board && { board: { value: m.board, at } }),
          ...(m.wordle && { wordle: { value: m.wordle, at } }),
          ...(m.karaoke && { karaoke: { value: m.karaoke, at } }),
          ...(m.gifts && { gifts: { value: m.gifts, at } }),
        }));
      };
      socket.onclose = () => {
        if (ws !== socket) return;
        ws = null;
        clearTimeout(pong);
        scheduleRetry();
      };
    }

    /** Si no llega `pong` a tiempo, la conexión estaba muerta (pasa con el celular bloqueado). */
    function ping() {
      if (ws?.readyState !== WebSocket.OPEN) return;
      ws.send('ping');
      clearTimeout(pong);
      const socket = ws;
      pong = setTimeout(() => socket.close(), LIVE.pongTimeoutMs);
    }

    function onVisible() {
      if (!visible()) return;
      if (ws) ping();
      else connect();
    }

    retryRef.current = () => {
      attempt = 0;
      setStatus('reconnecting');
      connect();
    };
    connect();
    const pinger = setInterval(ping, LIVE.pingMs);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearTimeout(pong);
      clearInterval(pinger);
      document.removeEventListener('visibilitychange', onVisible);
      const socket = ws;
      ws = null;
      socket?.close();
    };
  }, []);

  const retry = useCallback(() => retryRef.current(), []);
  return { live, status, retry };
}

/**
 * Lo propio de cada actividad por HTTP: se carga una vez al abrir (después cambia solo con lo que hace este
 * navegador). Devuelve una función para recargar (p. ej. si cambió la pregunta o el día).
 */
export function useActivityLoad(load: () => Promise<void>): () => void {
  const ref = useRef(load);
  useEffect(() => {
    ref.current = load;
  });
  useEffect(() => {
    void ref.current();
  }, []);
  return useCallback(() => void ref.current(), []);
}
