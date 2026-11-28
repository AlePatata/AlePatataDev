import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

const body = (csv: string) => csv.slice(1); // sin el BOM

describe('toCsv', () => {
  it('empieza con el BOM y usa ; y CRLF', () => {
    const csv = toCsv(['Fecha', 'Monto'], [['2026-10-01', -12500]]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(body(csv)).toBe('Fecha;Monto\r\n2026-10-01;-12500\r\n');
  });

  it('deja vacías las celdas null o undefined', () => {
    expect(body(toCsv(['a', 'b', 'c'], [[null, undefined, 0]]))).toBe('a;b;c\r\n;;0\r\n');
  });

  it('pone entre comillas los textos con ;, comillas o saltos de línea', () => {
    expect(body(toCsv(['x'], [['Pago; café'], ['dice "hola"'], ['dos\nlíneas']]))).toBe(
      'x\r\n"Pago; café"\r\n"dice ""hola"""\r\n"dos\nlíneas"\r\n',
    );
  });

  it('no deja que un texto se ejecute como fórmula', () => {
    expect(body(toCsv(['x'], [['=HYPERLINK("http://x")'], ['+56 9'], ['-algo'], ['@SUM(A1)']]))).toBe(
      `x\r\n"'=HYPERLINK(""http://x"")"\r\n'+56 9\r\n'-algo\r\n'@SUM(A1)\r\n`,
    );
  });

  it('no toca los números negativos', () => {
    expect(body(toCsv(['Monto'], [[-500]]))).toBe('Monto\r\n-500\r\n');
  });

  it('mantiene tildes y eñes', () => {
    expect(body(toCsv(['Descripción'], [['Compra en Ñuñoa']]))).toBe('Descripción\r\nCompra en Ñuñoa\r\n');
  });
});
