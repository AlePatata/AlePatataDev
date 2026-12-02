import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { LIVE, parseLiveMessage, reconnectDelay, type LiveShared } from '../../shared/cumpleLive';
import { startPolling } from './api';

// /cum en vivo (plan/20-cumple-en-vivo.md): un WebSocket por página que recibe lo que cambia para todos.

/** `fallback` = no logra conectarse y las actividades vuelven a preguntar por HTTP, lento. */
export type LiveStatus = 'connecting' | 'live' | 'reconnecting' | 'fallback';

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

export function useCumpleLive(): { live: LiveSlices; status: LiveStatus } {
  const [live, setLive] = useState<LiveSlices>({});
  const [status, setStatus] = useState<LiveStatus>('connecting');

  useEffect(() => {
    let ws: WebSocket | null = null;
    let attempt = 0;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let pong: ReturnType<typeof setTimeout> | undefined;
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/public/cumple/live`;

    function scheduleRetry() {
      if (stopped) return;
      setStatus(attempt + 1 >= LIVE.fallbackAfter ? 'fallback' : 'reconnecting');
      clearTimeout(retry);
      retry = setTimeout(connect, reconnectDelay(attempt++, Math.random()));
    }

    function connect() {
      clearTimeout(retry);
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
        const at = Date.now();
        setLive((prev) => ({
          ...prev,
          ...(m.cloud && { cloud: { value: m.cloud, at } }),
          ...(m.board && { board: { value: m.board, at } }),
          ...(m.wordle && { wordle: { value: m.wordle, at } }),
          ...(m.karaoke && { karaoke: { value: m.karaoke, at } }),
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
      if (document.visibilityState !== 'visible') return;
      if (ws) ping();
      else connect();
    }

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

  return { live, status };
}

/**
 * Lo propio de cada actividad por HTTP: se carga al abrir y, en el plan B, cada `LIVE.fallbackPollMs`
 * mientras se vea. Devuelve una función para recargar (p. ej. si cambió la pregunta o el día).
 */
export function useActivityLoad(load: () => Promise<void>, poll: boolean): () => void {
  const ref = useRef(load);
  useEffect(() => {
    ref.current = load;
  });
  useEffect(() => {
    void ref.current();
  }, []);
  useEffect(() => (poll ? startPolling(() => void ref.current(), LIVE.fallbackPollMs) : undefined), [poll]);
  return useCallback(() => void ref.current(), []);
}

/** Si el elemento está (cerca de estar) en pantalla. */
export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { rootMargin: '200px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return onScreen;
}
