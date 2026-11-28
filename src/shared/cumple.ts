// Cuenta regresiva del cumple y nube de palabras (plan/17-cumple.md), compartido entre la página y el Worker.

/**
 * Cuándo llega a cero la cuenta regresiva, en hora de Chile (el offset va explícito).
 * PLACEHOLDER: cambiar por la fecha real antes de compartir el link.
 */
export const BIRTHDAY = '2027-03-15T00:00:00-03:00';

export const CUMPLE_LIMITS = {
  maxPrompt: 120,
  maxWord: 25,
  maxWordsPerVoter: 3,
  maxAnswersPerQuestion: 2000,
  maxQuestions: 50,
} as const;

export interface CloudWord {
  word: string;
  /** Clave normalizada con que se agrupan las palabras (para borrarlas desde Ajustes). */
  key: string;
  count: number;
}

export interface PublicQuestion {
  id: number;
  prompt: string;
  open: boolean;
}

/** Lo que ve un invitado: la pregunta en pantalla y su nube. */
export interface CumpleState {
  question: PublicQuestion | null;
  words: CloudWord[];
  /** Cuántas palabras ya mandó este navegador a la pregunta en pantalla. */
  mine: number;
}

export interface CumpleQuestion extends PublicQuestion {
  active: boolean;
  words: CloudWord[];
  answers: number;
}

export interface CumpleQuestionInput {
  prompt?: string;
  open?: boolean;
  active?: boolean;
}

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Ya llegó la fecha. */
  done: boolean;
}

/** Cuánto falta de `now` a `target` (ambos en ms); en cero cuando ya pasó. */
export function countdown(now: number, target: number): Countdown {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    done: total === 0,
  };
}
