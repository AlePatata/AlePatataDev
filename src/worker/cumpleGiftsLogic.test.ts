import { describe, expect, it } from 'vitest';
import { GIFTS } from '../shared/cumpleGifts';
import { ownGifts, publicGifts, validateGift, type GiftRow } from './cumpleGiftsLogic';

describe('validateGift', () => {
  it('limpia una sugerencia y deja vacíos como null', () => {
    expect(validateGift({ name: '  Un   libro\u200b ', note: '  ', url: '' }, 'suggestion')).toEqual({ name: 'Un libro', note: null, url: null });
  });

  it('pide el nombre al crear, pero no al editar', () => {
    expect(validateGift({ name: '   ' }, 'suggestion')).toEqual({ error: 'Escribe qué regalo es' });
    expect(validateGift({ note: 'hola' }, 'create')).toEqual({ error: 'Escribe qué regalo es' });
    expect(validateGift({ price: 5000 }, 'update')).toEqual({ price: 5000 });
    expect(validateGift({}, 'update')).toEqual({ error: 'No hay nada que cambiar' });
  });

  it('rechaza cuerpos raros', () => {
    expect(validateGift(null, 'create')).toEqual({ error: 'Cuerpo inválido' });
    expect(validateGift(['x'], 'create')).toEqual({ error: 'Cuerpo inválido' });
    expect(validateGift({ name: 3 }, 'create')).toEqual({ error: 'Escribe qué regalo es' });
    expect(validateGift({ name: 'x', note: 3 }, 'create')).toEqual({ error: 'Nota inválida' });
  });

  it('respeta los largos máximos', () => {
    expect(validateGift({ name: 'a'.repeat(GIFTS.maxName + 1) }, 'create')).toHaveProperty('error');
    expect(validateGift({ name: 'a'.repeat(GIFTS.maxName) }, 'create')).toEqual({ name: 'a'.repeat(GIFTS.maxName) });
    expect(validateGift({ name: 'x', note: 'n'.repeat(GIFTS.maxNote + 1) }, 'create')).toHaveProperty('error');
  });

  it('mantiene los saltos de línea de la nota, pero no más de uno en blanco', () => {
    expect(validateGift({ name: 'x', note: 'talla M\r\n\n\n\ncolor azul' }, 'create')).toEqual({ name: 'x', note: 'talla M\n\ncolor azul' });
  });

  it('solo acepta links http(s) públicos', () => {
    expect(validateGift({ name: 'x', url: 'javascript:alert(1)' }, 'suggestion')).toEqual({ error: 'El link de la tienda no es válido' });
    expect(validateGift({ name: 'x', url: 'http://127.0.0.1/' }, 'suggestion')).toHaveProperty('error');
    expect(validateGift({ name: 'x', imageUrl: 'data:image/png;base64,AA' }, 'create')).toEqual({ error: 'El link de la imagen no es válido' });
    expect(validateGift({ name: 'x', url: ' https://tienda.cl/a ' }, 'create')).toEqual({ name: 'x', url: 'https://tienda.cl/a' });
  });

  it('una sugerencia no puede traer imagen ni precio', () => {
    expect(validateGift({ name: 'x', imageUrl: 'https://a.cl/i.png', price: 10 }, 'suggestion')).toEqual({ name: 'x' });
  });

  it('el precio es un entero en pesos, o null', () => {
    expect(validateGift({ name: 'x', price: 9990 }, 'create')).toEqual({ name: 'x', price: 9990 });
    expect(validateGift({ name: 'x', price: null }, 'create')).toEqual({ name: 'x', price: null });
    expect(validateGift({ name: 'x', price: 9.5 }, 'create')).toHaveProperty('error');
    expect(validateGift({ name: 'x', price: -1 }, 'create')).toHaveProperty('error');
    expect(validateGift({ name: 'x', price: '1000' }, 'create')).toHaveProperty('error');
  });
});

const row = (id: number, extra: Partial<GiftRow> = {}): GiftRow => ({
  id,
  name: `Regalo ${id}`,
  note: null,
  url: null,
  image_url: null,
  price: null,
  suggested_by: null,
  claimed_by: null,
  ...extra,
});

describe('publicGifts', () => {
  it('pone primero los míos y no deja salir quién sugirió o reservó', () => {
    const gifts = publicGifts([row(3, { suggested_by: 'v1' }), row(2, { claimed_by: 'v2', image_url: 'https://a.cl/i.png' }), row(1)]);
    expect(gifts.map((g) => g.id)).toEqual([1, 2, 3]);
    expect(gifts[1]).toEqual({
      id: 2,
      name: 'Regalo 2',
      note: null,
      url: null,
      imageUrl: 'https://a.cl/i.png',
      price: null,
      suggested: false,
      claimed: true,
    });
    expect(gifts[2]).toMatchObject({ suggested: true, claimed: false });
    expect(JSON.stringify(gifts)).not.toMatch(/v1|v2/);
  });
});

describe('ownGifts', () => {
  const rows = [row(1, { claimed_by: 'a' }), row(2, { suggested_by: 'a', claimed_by: 'b' }), row(3, { suggested_by: 'b' })];

  it('dice qué reservó y qué sugirió este navegador', () => {
    expect(ownGifts(rows, 'a')).toEqual({ claimed: [1], suggested: [2] });
    expect(ownGifts(rows, 'b')).toEqual({ claimed: [2], suggested: [3] });
  });

  it('sin id de navegador, nada', () => {
    expect(ownGifts(rows, null)).toEqual({ claimed: [], suggested: [] });
  });
});
