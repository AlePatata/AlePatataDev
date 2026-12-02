import { describe, expect, it } from 'vitest';
import { nextChileMidnight } from './cumpleLiveLogic';

const chileDate = (ms: number) => new Date(ms).toLocaleString('sv-SE', { timeZone: 'America/Santiago' });

describe('nextChileMidnight', () => {
  it('en verano (UTC-3) cae a las 00:00 de Chile del día siguiente', () => {
    const now = Date.parse('2026-12-20T15:30:12.345-03:00');
    expect(nextChileMidnight(now)).toBe(Date.parse('2026-12-21T00:00:00-03:00'));
  });

  it('en invierno (UTC-4) también', () => {
    const now = Date.parse('2026-07-10T23:59:59.999-04:00');
    expect(chileDate(nextChileMidnight(now))).toBe('2026-07-11 00:00:00');
  });

  it('justo a medianoche apunta a la siguiente', () => {
    const now = Date.parse('2026-12-20T00:00:00-03:00');
    expect(nextChileMidnight(now)).toBe(Date.parse('2026-12-21T00:00:00-03:00'));
  });

  it('siempre es después de ahora', () => {
    for (const iso of ['2026-04-04T23:30:00-03:00', '2026-09-05T23:30:00-04:00', '2026-01-01T00:00:01-03:00']) {
      const now = Date.parse(iso);
      expect(nextChileMidnight(now)).toBeGreaterThan(now);
    }
  });
});
