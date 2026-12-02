import chilenismos from './data/chilenismos.txt?raw';
import list from './data/palabras.txt?raw';

// Diccionario del Wordle del cumple (plan/19-wordle.md): ~4.900 palabras de 5 letras ya normalizadas, más
// chilenismos que la lista general no trae (a mano, en data/chilenismos.txt).
// Se arma una sola vez por instancia del Worker, la primera vez que se usa.

let words: Set<string> | null = null;

/** La palabra (ya normalizada) existe en el diccionario. */
export function inDictionary(word: string): boolean {
  words ??= new Set(`${list}\n${chilenismos}`.split('\n').filter(Boolean));
  return words.has(word);
}
