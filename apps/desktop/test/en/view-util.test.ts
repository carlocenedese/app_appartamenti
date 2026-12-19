import { describe, expect, it } from 'vitest';
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { TEXT } from '../../src/view-util.text';
import { DATE_LOCALE, day, list, monthName, monthOnly } from '../../src/view-util';

describe('formats in English (plan 106, answer 1)', () => {
  it('months are named in English', () => {
    expect(monthOnly('2026-01')).toBe('January');
    expect(monthName('2026-11')).toBe('November 2026');
    expect(monthOnly('2026-12')).toBe('December');
    expect(TEXT.months).toHaveLength(12);
    expect(monthOnly('2026-13')).toBe('2026-13');
  });

  it('a list is joined with «and», one word alone stays alone', () => {
    expect(list([])).toBe('');
    expect(list(['A'])).toBe('A');
    expect(list(['A', 'B'])).toBe('A and B');
    expect(list(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('days are named in English, by the locale for names', () => {
    const text = new Intl.DateTimeFormat(DATE_LOCALE, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date('2026-11-24T00:00:00Z'));
    expect(text.replace(',', '')).toBe('Tuesday 24 November 2026');
  });

  it('dates and amounts stay as in Italian', () => {
    expect(day('2026-11-12')).toBe('12/11/2026');
    expect(formatEuro(123456 as Cents)).toBe('€ 1.234,56');
    expect(formatEuro(-6300 as Cents)).toBe('- € 63,00');
  });
});
