import { describe, expect, it } from 'vitest';
import { bearerToken, christmasToken, passwordMatches, safeEqual } from './navidadLogic';

describe('christmasToken', () => {
  it('es estable para la misma contraseña y cambia con otra', async () => {
    const a = await christmasToken('pan de pascua');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await christmasToken('pan de pascua')).toBe(a);
    expect(await christmasToken('cola de mono')).not.toBe(a);
  });
});

describe('safeEqual', () => {
  it('compara strings completos', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual('', '')).toBe(true);
  });
});

describe('passwordMatches', () => {
  it('acepta la contraseña aunque traiga espacios del teclado del celular', () => {
    expect(passwordMatches('pan de pascua', 'pan de pascua')).toBe(true);
    expect(passwordMatches(' pan de pascua ', 'pan de pascua')).toBe(true);
  });

  it('rechaza otra contraseña, otros tipos y una contraseña sin configurar', () => {
    expect(passwordMatches('Pan de pascua', 'pan de pascua')).toBe(false);
    expect(passwordMatches(undefined, 'pan de pascua')).toBe(false);
    expect(passwordMatches(123, 'pan de pascua')).toBe(false);
    expect(passwordMatches('', '')).toBe(false);
  });
});

describe('bearerToken', () => {
  const token = 'a'.repeat(64);

  it('lee el token del header', () => {
    expect(bearerToken(`Bearer ${token}`)).toBe(token);
    expect(bearerToken(`bearer ${token.toUpperCase()}`)).toBe(token);
  });

  it('rechaza headers vacíos o con otra forma', () => {
    for (const header of [undefined, '', token, `Bearer ${token}x`, `Basic ${token}`, 'Bearer abc']) {
      expect(bearerToken(header), String(header)).toBeNull();
    }
  });
});
