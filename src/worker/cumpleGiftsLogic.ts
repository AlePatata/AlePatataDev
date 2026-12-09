// Validación de la lista de regalos de /cum (plan/22-regalos.md): pura, sin D1.

import { GIFTS as L, type GiftInput, type PublicGift } from '../shared/cumpleGifts';
import { cleanWord } from './cumpleLogic';
import { isSafePublicUrl } from './wishlistLogic';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isEmpty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());

/** Texto de una línea limpio (sin caracteres de control); vacío → `null`. */
const cleanLine = (v: unknown) => (typeof v === 'string' && cleanWord(v) ? cleanWord(v) : null);
/** La nota puede tener saltos de línea, pero no otros caracteres de control. */
const cleanNote = (v: unknown) => {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const text = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, ' ');
  return text.replace(/\n{3,}/g, '\n\n').trim() || null;
};

/** Lo que se guarda: textos limpios y vacíos como `null`. Solo trae las claves que venían. */
export type CleanGift = { name?: string; note?: string | null; url?: string | null; imageUrl?: string | null; price?: number | null };

/**
 * Valida una sugerencia de un invitado (`mode = 'suggestion'`, sin imagen ni precio), un regalo mío nuevo
 * (`'create'`) o lo que se le cambia (`'update'`). Devuelve los campos limpios o el error.
 */
export function validateGift(body: unknown, mode: 'suggestion' | 'create' | 'update'): CleanGift | { error: string } {
  if (!isObject(body)) return { error: 'Cuerpo inválido' };
  const b = body as Partial<Record<keyof GiftInput, unknown>>;
  const allowed: (keyof GiftInput)[] = mode === 'suggestion' ? ['name', 'note', 'url'] : ['name', 'note', 'url', 'imageUrl', 'price'];
  if (mode === 'update' && allowed.every((k) => b[k] === undefined)) return { error: 'No hay nada que cambiar' };

  const out: CleanGift = {};
  if (mode !== 'update' || b.name !== undefined) {
    const name = cleanLine(b.name);
    if (!name) return { error: 'Escribe qué regalo es' };
    if ([...name].length > L.maxName) return { error: `Máximo ${L.maxName} letras en el nombre` };
    out.name = name;
  }
  if (b.note !== undefined) {
    if (!isEmpty(b.note) && typeof b.note !== 'string') return { error: 'Nota inválida' };
    const note = cleanNote(b.note);
    if (note && [...note].length > L.maxNote) return { error: `Máximo ${L.maxNote} letras en la nota` };
    out.note = note;
  }
  for (const key of ['url', 'imageUrl'] as const) {
    if (b[key] === undefined || !allowed.includes(key)) continue;
    if (isEmpty(b[key])) {
      out[key] = null;
      continue;
    }
    const url = typeof b[key] === 'string' ? (b[key] as string).trim() : '';
    if (url.length > L.maxUrl || !isSafePublicUrl(url)) {
      return { error: key === 'url' ? 'El link de la tienda no es válido' : 'El link de la imagen no es válido' };
    }
    out[key] = url;
  }
  if (b.price !== undefined && allowed.includes('price')) {
    if (b.price !== null && (!Number.isSafeInteger(b.price) || (b.price as number) < 0)) {
      return { error: 'El precio debe ser un número entero en pesos' };
    }
    out.price = b.price as number | null;
  }
  return out;
}

/** Una fila de `cumple_gifts` como la lee el Worker. */
export interface GiftRow {
  id: number;
  name: string;
  note: string | null;
  url: string | null;
  image_url: string | null;
  price: number | null;
  suggested_by: string | null;
  claimed_by: string | null;
}

/** La lista para todos: primero los míos, después las sugerencias, cada grupo en el orden en que llegó. */
export function publicGifts(rows: GiftRow[]): PublicGift[] {
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      note: r.note,
      url: r.url,
      imageUrl: r.image_url,
      price: r.price,
      suggested: r.suggested_by !== null,
      claimed: r.claimed_by !== null,
    }))
    .sort((a, b) => Number(a.suggested) - Number(b.suggested) || a.id - b.id);
}

/** Lo de este navegador: qué reservó y qué sugirió. */
export function ownGifts(rows: GiftRow[], voter: string | null): { claimed: number[]; suggested: number[] } {
  if (!voter) return { claimed: [], suggested: [] };
  return {
    claimed: rows.filter((r) => r.claimed_by === voter).map((r) => r.id),
    suggested: rows.filter((r) => r.suggested_by === voter).map((r) => r.id),
  };
}
