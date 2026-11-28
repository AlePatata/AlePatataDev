// Genera src/worker/data/palabras.txt, el diccionario del Wordle del cumple (plan/19-wordle.md).
//
//   npm pack an-array-of-spanish-words@2 && tar xzf an-array-of-spanish-words-2.0.0.tgz
//   npx jiti scripts/palabras.mjs package/index.json > src/worker/data/palabras.txt
//
// Normaliza igual que el juego (mayúsculas, sin tildes, con Ñ) y deja solo las de 4 a 7 letras.

import { readFileSync } from 'node:fs';
import { WORDLE, isWordleWord, normalizeWordle } from '../src/shared/cumpleWordle.ts';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Uso: npx jiti scripts/palabras.mjs ruta/a/index.json');
  process.exit(1);
}

const words = new Set();
for (const raw of JSON.parse(readFileSync(file, 'utf8'))) {
  const word = normalizeWordle(raw);
  const n = [...word].length;
  if (isWordleWord(word) && n >= WORDLE.minLength && n <= WORDLE.maxLength) words.add(word);
}
process.stdout.write([...words].sort().join('\n') + '\n');
