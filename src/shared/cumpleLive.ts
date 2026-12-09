import type { CloudWord, PublicQuestion } from './cumple';
import type { LiveGifts } from './cumpleGifts';
import type { WordleRank } from './cumpleWordle';
import type { KaraokeState } from './karaoke';

// /cum en vivo (plan/20-cumple-en-vivo.md): lo que el Durable Object manda por WebSocket a todos los
// conectados. Solo va lo que es igual para todos; lo propio de cada navegador sigue por HTTP.

export interface LiveCloud {
  question: PublicQuestion | null;
  words: CloudWord[];
}

export interface LiveBoard {
  /** Ver `BoardState.cells`. */
  cells: string;
}

export interface LiveWordle {
  date: string;
  /** 0 = hoy no hay palabra. */
  length: number;
  /** Sin `mine`: cada navegador marca su fila con su `myRank`. */
  leaderboard: Omit<WordleRank, 'mine'>[];
  solvers: number;
}

export interface LiveShared {
  cloud: LiveCloud;
  board: LiveBoard;
  wordle: LiveWordle;
  /** No sale de D1: lo guarda el objeto cuando sincronizo la playlist (plan/21-karaoke.md). */
  karaoke: KaraokeState;
  /** La lista de regalos (plan/22-regalos.md). */
  gifts: LiveGifts;
}

/**
 * `snapshot` trae todos los pedazos (al conectarse) y la versión desplegada (`build`, para que una pestaña
 * con código viejo se recargue); `update`, solo los pedazos que cambiaron.
 */
export type LiveMessage = ({ type: 'snapshot'; build: string } & LiveShared) | ({ type: 'update' } & Partial<LiveShared>);

/** Lo que se pudo leer de un mensaje. */
export type LiveUpdate = Partial<LiveShared> & { build?: string };

export const LIVE = {
  /** Cada cuánto el navegador manda `ping` para darse cuenta si la conexión murió. */
  pingMs: 30_000,
  /** Sin `pong` en este tiempo, se da por muerta. */
  pongTimeoutMs: 10_000,
  /** Intentos fallidos seguidos antes de mostrar "Sin conexión" (se sigue intentando, sin polling). */
  offlineAfter: 4,
  /** Espera máxima entre reintentos. */
  maxDelayMs: 60_000,
} as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const isCloud = (v: unknown): v is LiveCloud =>
  isObject(v) && Array.isArray(v.words) && (v.question === null || isObject(v.question));
const isBoard = (v: unknown): v is LiveBoard => isObject(v) && typeof v.cells === 'string';
const isWordle = (v: unknown): v is LiveWordle =>
  isObject(v) &&
  typeof v.date === 'string' &&
  typeof v.length === 'number' &&
  Array.isArray(v.leaderboard) &&
  typeof v.solvers === 'number';
const isGifts = (v: unknown): v is LiveGifts => isObject(v) && Array.isArray(v.gifts);
const isKaraoke = (v: unknown): v is KaraokeState =>
  isObject(v) &&
  Array.isArray(v.songs) &&
  typeof v.total === 'number' &&
  (v.syncedAt === null || typeof v.syncedAt === 'string');

/** Lee un mensaje del WebSocket; `null` si no es uno que se entienda (incluye el `pong`). */
export function parseLiveMessage(text: unknown): LiveUpdate | null {
  if (typeof text !== 'string') return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || (data.type !== 'snapshot' && data.type !== 'update')) return null;
  const out: LiveUpdate = {};
  if (isCloud(data.cloud)) out.cloud = data.cloud;
  if (isBoard(data.board)) out.board = data.board;
  if (isWordle(data.wordle)) out.wordle = data.wordle;
  if (isKaraoke(data.karaoke)) out.karaoke = data.karaoke;
  if (isGifts(data.gifts)) out.gifts = data.gifts;
  if (data.type === 'snapshot' && !(out.cloud && out.board && out.wordle && out.karaoke && out.gifts)) return null;
  if (data.type === 'snapshot' && typeof data.build === 'string' && data.build) out.build = data.build;
  return Object.keys(out).length ? out : null;
}

/**
 * Cuánto esperar antes del intento de reconexión número `attempt` (desde 0): 1 s, 2 s, 4 s… hasta
 * `LIVE.maxDelayMs`, entre la mitad y el total al azar para que no reconecten todos a la vez.
 */
export function reconnectDelay(attempt: number, random: number): number {
  const max = Math.min(LIVE.maxDelayMs, 1000 * 2 ** Math.max(0, attempt));
  return Math.round(max / 2 + (max / 2) * Math.min(1, Math.max(0, random)));
}

/** El ranking compartido con la fila propia marcada (`myRank` es el puesto, desde 1). */
export function withMine(leaderboard: LiveWordle['leaderboard'], myRank: number | null): WordleRank[] {
  return leaderboard.map((r, i) => ({ ...r, mine: myRank === i + 1 }));
}
