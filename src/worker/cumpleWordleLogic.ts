import { WORDLE, isWordleWord, normalizeWordle, type Mark } from '../shared/cumpleWordle';
import { cleanWord } from './cumpleLogic';

// Lógica pura del Wordle del cumple (plan/19-wordle.md)

/** Los colores de un intento, contando bien las letras repetidas. */
export function score(answer: string, guess: string): Mark[] {
  const a = [...answer];
  const g = [...guess];
  const marks: Mark[] = g.map(() => 'miss');
  const left = new Map<string, number>();
  // Primero las verdes; las letras que sobran de la respuesta quedan para las amarillas
  g.forEach((ch, i) => {
    if (a[i] === ch) marks[i] = 'hit';
    else left.set(a[i], (left.get(a[i]) ?? 0) + 1);
  });
  g.forEach((ch, i) => {
    if (marks[i] === 'hit') return;
    const n = left.get(ch) ?? 0;
    if (n > 0) {
      marks[i] = 'near';
      left.set(ch, n - 1);
    }
  });
  return marks;
}

export const solved = (marks: Mark[]) => marks.length > 0 && marks.every((m) => m === 'hit');

/**
 * Valida un intento contra la palabra del día. Como en Wordle, tiene que ser una palabra que existe
 * (`isWord`, el diccionario).
 */
export function validateGuess(
  body: unknown,
  answer: string,
  isWord: (word: string) => boolean,
): { guess: string } | { error: string } {
  const raw = (body as { guess?: unknown } | null)?.guess;
  if (typeof raw !== 'string') return { error: 'Escribe una palabra' };
  const guess = normalizeWordle(raw);
  if (!isWordleWord(guess)) return { error: 'Solo letras, sin espacios' };
  const length = [...answer].length;
  if ([...guess].length !== length) return { error: `La palabra tiene ${length} letras` };
  if (!isWord(guess)) return { error: `${guess} no está en el diccionario` };
  return { guess };
}

/** Valida una palabra nueva de Ajustes. */
export function validateWordle(
  body: unknown,
  isWord: (word: string) => boolean,
): { date: string; word: string } | { error: string } {
  const { date, word } = (body ?? {}) as { date?: unknown; word?: unknown };
  if (typeof date !== 'string' || !isDate(date)) return { error: 'Fecha inválida' };
  if (typeof word !== 'string') return { error: 'Falta la palabra' };
  const w = normalizeWordle(word);
  if (!isWordleWord(w)) return { error: 'Solo letras (A–Z y Ñ), sin espacios' };
  if ([...w].length !== WORDLE.length) return { error: `Tiene que tener ${WORDLE.length} letras` };
  // Si no, nadie podría escribirla como intento
  if (!isWord(w)) return { error: `${w} no está en el diccionario (si es chilena, agrégala a chilenismos.txt)` };
  return { date, word: w };
}

/** 'YYYY-MM-DD' de un día que existe. */
export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

/** El nombre para el ranking, o el error. */
export function validateName(body: unknown): { name: string } | { error: string } {
  const raw = (body as { name?: unknown } | null)?.name;
  if (typeof raw !== 'string') return { error: 'Escribe un nombre' };
  const name = cleanWord(raw);
  if (!name) return { error: 'Escribe un nombre' };
  if ([...name].length > WORDLE.maxName) return { error: `Máximo ${WORDLE.maxName} caracteres` };
  return { name };
}
