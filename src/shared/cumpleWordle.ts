// Wordle diario del cumple (plan/19-wordle.md), compartido por la página, Ajustes y el Worker.

export const WORDLE = {
  /** Como el original: siempre 5 letras. */
  length: 5,
  maxTries: 6,
  maxName: 20,
  /** Cuántos se muestran en el ranking público. */
  leaderboard: 10,
} as const;

/** Verde (letra en su lugar), amarilla (está en otro lugar) o gris (no está, o ya se contaron todas). */
export type Mark = 'hit' | 'near' | 'miss';

export interface WordleGuess {
  guess: string;
  marks: Mark[];
}

export interface WordleRank {
  name: string | null;
  tries: number;
  /** Cuándo lo resolvió, en ms. */
  solvedAt: number;
  /** Es este navegador. */
  mine: boolean;
}

export interface WordleState {
  date: string;
  /** 0 = hoy no hay palabra. */
  length: number;
  maxTries: number;
  guesses: WordleGuess[];
  solved: boolean;
  /** Ya puso su nombre en el ranking. */
  named: boolean;
  /** La palabra, solo si se acabaron los intentos sin resolverla. */
  answer: string | null;
  leaderboard: WordleRank[];
  /** Cuántos lo resolvieron hoy en total. */
  solvers: number;
  /** En qué puesto lo resolvió este navegador. */
  myRank: number | null;
}

/** Para Ajustes → Cum. */
export interface CumpleWordle {
  date: string;
  word: string;
  /** Está en el diccionario. Ajustes ya no deja guardar una que no esté, pero una antigua podría no estarlo. */
  inDictionary: boolean;
  solvers: { id: number; name: string | null; tries: number; solvedAt: number }[];
}

/** Mayúsculas y sin tildes, pero la Ñ se queda ("Cañón" → "CAÑON"). */
export function normalizeWordle(text: string): string {
  return [...text.trim().normalize('NFC').toUpperCase()]
    .map((ch) => (ch === 'Ñ' ? ch : ch.normalize('NFD').replace(/\p{M}/gu, '')))
    .join('');
}

export const isWordleWord = (word: string) => /^[A-ZÑ]+$/.test(word);
