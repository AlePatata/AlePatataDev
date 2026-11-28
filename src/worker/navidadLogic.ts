// Contraseña de /navidad (plan/16-navidad.md): pura, sin D1.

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
