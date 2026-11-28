import { describe, expect, it } from 'vitest';
import { bearerToken, christmasToken, passwordMatches, safeEqual, validateChristmasItem, validateList } from './navidadLogic';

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

describe('validateList', () => {
  it('acepta una persona con o sin emoji, y cambios parciales', () => {
    expect(validateList({ name: 'Tía', emoji: '⛄' }, false)).toBeNull();
    expect(validateList({ name: 'Tía' }, false)).toBeNull();
    expect(validateList({ emoji: null }, true)).toBeNull();
  });

  it('rechaza nombres vacíos o largos y cuerpos raros', () => {
    expect(validateList({ name: '  ' }, false)).not.toBeNull();
    expect(validateList({ name: 'x'.repeat(41) }, false)).not.toBeNull();
    expect(validateList({ emoji: 'x'.repeat(17) }, true)).not.toBeNull();
    expect(validateList({}, true)).not.toBeNull();
    expect(validateList(null, false)).not.toBeNull();
    expect(validateList([], false)).not.toBeNull();
  });
});

describe('validateChristmasItem', () => {
  it('acepta un regalo solo con nombre, uno completo y cambios parciales', () => {
    expect(validateChristmasItem({ name: 'Cualquier cosa de cocina' }, false)).toBeNull();
    expect(
      validateChristmasItem(
        { name: 'Audífonos', note: 'Inalámbricos', url: 'https://tienda.cl/a', imageUrl: 'https://cdn.tienda.cl/a.jpg', price: 34990 },
        false,
      ),
    ).toBeNull();
    expect(validateChristmasItem({ price: null, url: '' }, true)).toBeNull();
  });

  it('rechaza links peligrosos, precios raros y nombres vacíos', () => {
    expect(validateChristmasItem({ name: 'x', url: 'javascript:alert(1)' }, false)).not.toBeNull();
    expect(validateChristmasItem({ name: 'x', imageUrl: 'http://127.0.0.1/a.png' }, false)).not.toBeNull();
    expect(validateChristmasItem({ name: 'x', price: -1 }, false)).not.toBeNull();
    expect(validateChristmasItem({ name: 'x', price: 1.5 }, false)).not.toBeNull();
    expect(validateChristmasItem({ name: 'x', price: '1000' }, false)).not.toBeNull();
    expect(validateChristmasItem({ name: '' }, false)).not.toBeNull();
    expect(validateChristmasItem({ note: 'x'.repeat(501) }, true)).not.toBeNull();
    expect(validateChristmasItem({}, true)).not.toBeNull();
  });
});
