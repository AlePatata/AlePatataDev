// Contraseña y validación de /navidad (plan/16-navidad.md): pura, sin D1.

import { CHRISTMAS_LIMITS as L, type ChristmasItemInput, type ChristmasListInput } from '../shared/navidad';
import { isSafePublicUrl } from './wishlistLogic';

const encoder = new TextEncoder();

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Token que se entrega al acertar la contraseña: `HMAC-SHA256(password, "navidad")`. No se guarda en
 * ningún lado y cambia si cambia la contraseña, así que los tokens viejos dejan de servir.
 */
export async function christmasToken(password: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode('navidad')));
}

/** Compara sin cortar en la primera diferencia, para no filtrar cuánto se acertó. */
export function safeEqual(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** La contraseña escrita, comparada con la configurada (se ignoran espacios a los lados, por el celular). */
export const passwordMatches = (typed: unknown, configured: string) =>
  typeof typed === 'string' && configured !== '' && safeEqual(typed.trim(), configured);

/** El token de `Authorization: Bearer …`, o `null`. */
export function bearerToken(header: string | undefined): string | null {
  const match = /^Bearer\s+([0-9a-f]{64})$/i.exec(header?.trim() ?? '');
  return match ? match[1].toLowerCase() : null;
}

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isOptionalText = (v: unknown, max: number) => v === undefined || v === null || (typeof v === 'string' && v.length <= max);
export const isRequiredText = (v: unknown, max: number) => typeof v === 'string' && v.trim() !== '' && v.length <= max;
// Solo links http(s) públicos: un `javascript:` en un href sería un XSS
export const isOptionalUrl = (v: unknown) => v === undefined || v === null || v === '' || (typeof v === 'string' && v.length <= L.maxUrl && isSafePublicUrl(v.trim()));

/** Valida una persona nueva (`partial = false`) o lo que se le cambia. Devuelve el error o `null`. */
export function validateList(body: unknown, partial: boolean): string | null {
  if (!isObject(body)) return 'Cuerpo inválido';
  const b = body as Partial<ChristmasListInput>;
  if (partial && b.name === undefined && b.emoji === undefined) return 'No hay nada que cambiar';
  if ((!partial || b.name !== undefined) && !isRequiredText(b.name, L.maxPersonName)) return 'Escribe un nombre (máximo 40 letras)';
  if (!isOptionalText(b.emoji, L.maxEmoji)) return 'Emoji inválido';
  return null;
}

/** Valida un regalo nuevo (`partial = false`) o lo que se le cambia. Devuelve el error o `null`. */
export function validateChristmasItem(body: unknown, partial: boolean): string | null {
  if (!isObject(body)) return 'Cuerpo inválido';
  const b = body as Partial<ChristmasItemInput>;
  const fields = ['name', 'note', 'url', 'imageUrl', 'price'] as const;
  if (partial && fields.every((k) => b[k] === undefined)) return 'No hay nada que cambiar';
  if ((!partial || b.name !== undefined) && !isRequiredText(b.name, L.maxItemName)) return 'Escribe qué regalo es';
  if (!isOptionalText(b.note, L.maxNote)) return 'Nota demasiado larga';
  if (!isOptionalUrl(b.url)) return 'El link de la tienda no es válido';
  if (!isOptionalUrl(b.imageUrl)) return 'El link de la imagen no es válido';
  if (b.price !== undefined && b.price !== null && (!Number.isSafeInteger(b.price) || b.price < 0)) {
    return 'El precio debe ser un número entero en pesos';
  }
  return null;
}

/** Texto opcional limpio: vacío → `null`. */
export const cleanText = (v: string | null | undefined) => (v == null || !v.trim() ? null : v.trim());
