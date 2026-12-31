import { describe, expect, it } from 'vitest';
import { ClosedPeriodError, ClosingUndoError, OlderFormatError, formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { TEXT } from '../../src/view-util.text';
import {
  DATE_LOCALE,
  closedPeriodText,
  day,
  list,
  monthName,
  monthOnly,
  saveErrorMessage,
} from '../../src/view-util';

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

describe('a failed save and a closed period in English (R594)', () => {
  it('names one closed period, several, and the apartment', () => {
    expect(
      saveErrorMessage(new ClosedPeriodError('_app/dati/supply/s.json', 'apt-x', '2025-26')),
    ).toBe(
      'The 2025-26 settlement is closed: to make this change, reopen it with «Reopen the settlement» in the Settlement tab.',
    );
    expect(closedPeriodText(['2023-24', '2024-25', '2025-26'], 'Flat One')).toBe(
      'The 2023-24, 2024-25 and 2025-26 settlements of Flat One are closed: to make this change, reopen them with «Reopen the settlement» in the Settlement tab.',
    );
    expect(closedPeriodText(['2025-26'], undefined, true)).toBe(
      'The 2025-26 settlement is closed: with closed periods, the settlement of the contract stays the one they were closed with.',
    );
  });

  it('says a refused undo, a stale write and any other failure', () => {
    expect(saveErrorMessage(new ClosingUndoError('reopen-changed', 'apt-x', '2025-26'))).toBe(
      'The 2025-26 settlement changed after it was reopened: close it again with «Close the settlement» in the Settlement tab.',
    );
    expect(saveErrorMessage(new ClosingUndoError('deposit-marked', 'apt-x', '2025-26'))).toContain(
      'in History, first undo the closing',
    );
    const stale = new Error('x');
    stale.name = 'StaleWriteError';
    expect(saveErrorMessage(stale)).toBe(
      'Someone else changed this utility. Reload and try again.',
    );
    expect(saveErrorMessage(new Error('secret path /x'))).toBe(
      'The change could not be saved. Try again in a moment.',
    );
    expect(saveErrorMessage(new OlderFormatError())).toBe(
      'The folder is read-only: press «Upgrade the data» in the notice at the top, then try again.',
    );
  });
});
