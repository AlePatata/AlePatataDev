// Validación de la nube de palabras del cumple (plan/17-cumple.md): pura, sin D1.

import { CUMPLE_LIMITS as L, type CumpleQuestionInput } from '../shared/cumple';

/** El id que cada navegador genera con `crypto.randomUUID()`, o `null`. */
export function voterId(header: string | undefined): string | null {
  const v = header?.trim().toLowerCase() ?? '';
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) ? v : null;
}

/** La palabra como se muestra: espacios colapsados y sin caracteres de control. */
export const cleanWord = (word: string) =>
  word
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Clave con que se agrupan: minúsculas, sin tildes ni signos a los lados ("¡Café!" = "cafe"). */
export const wordKey = (word: string) =>
  cleanWord(word)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '')
    .normalize('NFC');

/** Valida una palabra de un invitado. Devuelve `{ word, key }` o el error. */
export function validateWord(body: unknown): { questionId: number; word: string; key: string } | { error: string } {
  if (typeof body !== 'object' || body === null) return { error: 'Cuerpo inválido' };
  const { questionId, word } = body as { questionId?: unknown; word?: unknown };
  if (!Number.isInteger(questionId) || (questionId as number) < 1) return { error: 'Pregunta inválida' };
  if (typeof word !== 'string') return { error: 'Escribe una palabra' };
  const clean = cleanWord(word);
  const key = wordKey(clean);
  if (!key) return { error: 'Escribe una palabra' };
  if ([...clean].length > L.maxWord) return { error: `Máximo ${L.maxWord} letras` };
  return { questionId: questionId as number, word: clean, key };
}

/** Valida una pregunta nueva (`partial = false`) o lo que se le cambia. Devuelve el error o `null`. */
export function validateQuestion(body: unknown, partial: boolean): string | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return 'Cuerpo inválido';
  const b = body as CumpleQuestionInput;
  if (partial && b.prompt === undefined && b.open === undefined && b.active === undefined) return 'No hay nada que cambiar';
  if (!partial || b.prompt !== undefined) {
    if (typeof b.prompt !== 'string' || !b.prompt.trim() || b.prompt.length > L.maxPrompt) {
      return `Escribe la pregunta (máximo ${L.maxPrompt} letras)`;
    }
  }
  if (b.open !== undefined && typeof b.open !== 'boolean') return 'Valor inválido';
  if (b.active !== undefined && typeof b.active !== 'boolean') return 'Valor inválido';
  return null;
}
