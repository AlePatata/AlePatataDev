import list from './data/palabras.txt?raw';

// Diccionario del Wordle del cumple (plan/19-wordle.md): ~88 mil palabras de 4 a 7 letras, ya normalizadas.
// Se arma una sola vez por instancia del Worker, la primera vez que se usa.

let words: Set<string> | null = null;

/** La palabra (ya normalizada) existe en el diccionario. */
export function inDictionary(word: string): boolean {
  words ??= new Set(list.split('\n').filter(Boolean));
  return words.has(word);
}
