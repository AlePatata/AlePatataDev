// Validación del torneo de /navidad (plan/23-torneo.md): pura, sin D1.

import {
  BRACKET_SIZE,
  TOURNAMENT_LIMITS as L,
  type BracketPatch,
  type TournamentActivityInput,
  type TournamentScoresInput,
  type TournamentTeamInput,
} from '../shared/torneo';
import { isObject, isOptionalText, isOptionalUrl, isRequiredText } from './navidadLogic';

/** Valida un equipo nuevo (`partial = false`) o lo que se le cambia. Devuelve el error o `null`. */
export function validateTeam(body: unknown, partial: boolean): string | null {
  if (!isObject(body)) return 'Cuerpo inválido';
  const b = body as Partial<TournamentTeamInput>;
  if (partial && b.name === undefined && b.emoji === undefined && b.members === undefined) return 'No hay nada que cambiar';
  if ((!partial || b.name !== undefined) && !isRequiredText(b.name, L.maxName)) return 'Escribe el nombre del equipo (máximo 40 letras)';
  if (!isOptionalText(b.emoji, L.maxEmoji)) return 'Emoji inválido';
  if (!isOptionalText(b.members, L.maxMembers)) return 'Demasiados integrantes (máximo 200 letras)';
  return null;
}

/** Valida una actividad nueva (`partial = false`) o lo que se le cambia. Devuelve el error o `null`. */
export function validateActivity(body: unknown, partial: boolean): string | null {
  if (!isObject(body)) return 'Cuerpo inválido';
  const b = body as Partial<TournamentActivityInput>;
  if (partial && (['name', 'when', 'prize', 'rules', 'videoUrl'] as const).every((k) => b[k] === undefined)) return 'No hay nada que cambiar';
  if ((!partial || b.name !== undefined) && !isRequiredText(b.name, L.maxName)) return 'Escribe el nombre de la actividad (máximo 40 letras)';
  if (!isOptionalText(b.when, L.maxWhen)) return 'El "cuándo" es demasiado largo';
  if (!isOptionalText(b.prize, L.maxPrize)) return 'El premio es demasiado largo';
  if (!isOptionalText(b.rules, L.maxRules)) return 'Las reglas son demasiado largas';
  if (!isOptionalUrl(b.videoUrl)) return 'El link del video no es válido';
  return null;
}

const isPoints = (v: unknown): v is number => Number.isSafeInteger(v) && Math.abs(v as number) <= L.maxPoints;
const isId = (v: string) => /^\d{1,9}$/.test(v);

/** `{ scores: { [teamId]: puntos | null } }`. Devuelve el error o `null`. */
export function validateScores(body: unknown): string | null {
  if (!isObject(body) || !isObject(body.scores)) return 'Cuerpo inválido';
  const entries = Object.entries((body as unknown as TournamentScoresInput).scores);
  if (entries.length > L.maxTeams) return 'Demasiados equipos';
  for (const [team, points] of entries) {
    if (!isId(team)) return 'Equipo inválido';
    if (points !== null && !isPoints(points)) return `Los puntos deben ser enteros entre −${L.maxPoints} y ${L.maxPoints}`;
  }
  return null;
}

/** `{ title?, prize?, seeds? }` de las llaves. Devuelve el error o `null`. */
export function validateBracketPatch(body: unknown): string | null {
  if (!isObject(body)) return 'Cuerpo inválido';
  const b = body as BracketPatch;
  if (b.title === undefined && b.prize === undefined && b.seeds === undefined) return 'No hay nada que cambiar';
  if (!isOptionalText(b.title, L.maxTitle)) return 'El título es demasiado largo';
  if (!isOptionalText(b.prize, L.maxPrize)) return 'El premio es demasiado largo';
  if (b.seeds !== undefined) {
    if (!Array.isArray(b.seeds) || b.seeds.length !== BRACKET_SIZE) return 'Llaves inválidas';
    if (!b.seeds.every((s) => s === null || (Number.isSafeInteger(s) && s > 0))) return 'Llaves inválidas';
    const ids = b.seeds.filter((s) => s !== null);
    if (new Set(ids).size !== ids.length) return 'Un equipo no puede estar en dos llaves';
  }
  return null;
}

/** `{ winner: teamId | null }`. Devuelve el ganador, o `undefined` si no es válido. */
export function parseWinner(body: unknown): number | null | undefined {
  if (!isObject(body)) return undefined;
  const w = body.winner;
  return w === null || (Number.isSafeInteger(w) && (w as number) > 0) ? (w as number | null) : undefined;
}

/** Lee las columnas JSON de `tournament_bracket`; si algo está roto, vacío. */
export function parseSlots(json: string | null | undefined, length: number): (number | null)[] {
  try {
    const value = JSON.parse(json ?? '');
    if (Array.isArray(value)) return Array.from({ length }, (_, i) => (Number.isSafeInteger(value[i]) ? value[i] : null));
  } catch {
    /* vacío */
  }
  return Array(length).fill(null);
}
