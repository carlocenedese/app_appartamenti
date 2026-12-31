import { describe, expect, it } from 'vitest';
import type { CheckAbout, ProposalCheck, YearMonth } from '@bollette/core';
import { bannerLines } from '../../src/review-model';

const ITALIAN = 'Frase italiana del core.';
const said = (about: CheckAbout) => {
  const check: ProposalCheck = { code: 'x', severity: 'warn', message: ITALIAN, about };
  return bannerLines([], [check]).shown;
};
const m = (s: string) => s as YearMonth;

describe('every check of the core in English (plan 106, R591)', () => {
  it('the six checks of the PDF reader, by their code', () => {
    expect(
      [
        'period-order',
        'due-after-issue',
        'items-sum',
        'parts-found',
        'parts-unique',
        'profile-unique',
      ].map((code) => said({ what: 'extraction', code })[0]),
    ).toEqual([
      'The supply period ends before it starts.',
      'The due date is before the issue date.',
      'The sum of the items is not the total amount.',
      'No part of the notice was read.',
      'A part of the notice appears on more than one page and was counted once.',
      'Several profiles of different suppliers recognise the document.',
    ]);
    expect(said({ what: 'extraction', code: 'new-one' })).toEqual([
      'The reading check «new-one» failed.',
    ]);
  });

  it('each kind of check has an English sentence, never the Italian one', () => {
    const all: CheckAbout[] = [
      { what: 'to-confirm' },
      { what: 'not-read', status: 'non-riconosciuta' },
      { what: 'not-read', status: 'senza-testo' },
      { what: 'not-read', status: 'illeggibile' },
      { what: 'unknown-kind' },
      { what: 'missing-field', field: 'amount' },
      { what: 'missing-category' },
      { what: 'period-order' },
      { what: 'apartment-codes' },
      { what: 'months-without-tenants', months: [m('2026-10')] },
      {
        what: 'consumption-anomaly',
        quantity: '120',
        unit: 'Smc',
        percent: 40,
        before: '80',
        beforeUnit: 'Smc',
      },
      { what: 'duplicate-number', supplier: 'Gas One', number: '7' },
      { what: 'file-name' },
      { what: 'amount-not-positive' },
      { what: 'date-far-ahead', field: 'periodEnd' },
      { what: 'date-far-ahead', field: 'issueDate' },
      { what: 'tari-months', from: m('2026-01'), to: m('2026-04') },
      {
        what: 'tari-months',
        from: m('2026-01'),
        to: m('2026-04'),
        declared: { start: '2026-01-01', end: '2026-03-31' },
      },
      { what: 'missing-parts' },
      { what: 'duplicate-supply', label: 'Gas' },
      { what: 'unknown-part', label: 'Gas' },
      { what: 'part-amount', label: 'Gas' },
      { what: 'part-share', label: 'Gas' },
      { what: 'duplicate-apartment' },
      { what: 'duplicate-instalment', rateIndex: 2, esercizio: '2026' },
    ] as CheckAbout[];
    for (const about of all) {
      const [line] = said(about);
      expect(line, about.what).toMatch(/^[A-Z].+\.$/);
      expect(line, about.what).not.toBe(ITALIAN);
      expect(line, about.what).not.toMatch(/\b(il|la|di|del|della|non|sono)\b/);
    }
  });

  it('an implausible bill says what to check (user1, 30 Dec 2026)', () => {
    expect(said({ what: 'amount-not-positive' })).toEqual([
      'Amount zero or negative: check it on the PDF. If it is right (for example a credit note), confirm.',
    ]);
    expect(said({ what: 'date-far-ahead', field: 'periodEnd' })).toEqual([
      'The end of the period is more than 12 months in the future: check the date on the PDF.',
    ]);
    expect(said({ what: 'date-far-ahead', field: 'issueDate' })).toEqual([
      'The issue date is more than 12 months in the future: check the date on the PDF.',
    ]);
  });
});
