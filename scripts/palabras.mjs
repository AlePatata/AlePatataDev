// Genera src/worker/data/palabras.txt, las palabras válidas del Wordle del cumple (plan/19-wordle.md).
//
//   npm pack an-array-of-spanish-words@2 && tar xzf an-array-of-spanish-words-2.0.0.tgz
//   curl -LO https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_full.txt
//   npx jiti scripts/palabras.mjs package/index.json es_full.txt > src/worker/data/palabras.txt
//
// Normaliza igual que el juego (mayúsculas, sin tildes, con Ñ), deja solo las de 5 letras y, de esas, las
// que aparecen al menos MIN_USES veces en los subtítulos: el diccionario solo trae muchas palabras que
// nadie usa ("GIBAO", "MEAJA").

import { readFileSync } from 'node:fs';
import { WORDLE, isWordleWord, normalizeWordle } from '../src/shared/cumpleWordle.ts';

const MIN_USES = 20;

const [dictFile, freqFile] = process.argv.slice(2);
if (!dictFile || !freqFile) {
  console.error('Uso: npx jiti scripts/palabras.mjs ruta/a/index.json ruta/a/es_full.txt');
  process.exit(1);
}

const uses = new Map();
for (const line of readFileSync(freqFile, 'utf8').split('\n')) {
  const [raw, count] = line.trim().split(' ');
  if (!raw || !count) continue;
  const word = normalizeWordle(raw);
  uses.set(word, (uses.get(word) ?? 0) + Number(count));
}

const words = new Set();
for (const raw of JSON.parse(readFileSync(dictFile, 'utf8'))) {
  const word = normalizeWordle(raw);
  if (isWordleWord(word) && [...word].length === WORDLE.length && (uses.get(word) ?? 0) >= MIN_USES) {
    words.add(word);
  }
}
process.stdout.write([...words].sort().join('\n') + '\n');
