// Decisions of user1 of 30 Dec 2026 on the supplementary settlement of a closed period (R5) and
// the condominium: a period closed before a negative instalment stopped taking the owner share.
// Invented amounts.
import { describe, expect, it } from 'vitest';
import {
  PeriodCloseSchema,
  calcConguaglio,
  cents,
  closingOf,
  isoDate,
  snapshotOf,
  yearMonth,
} from '../src/index';
import type { ConguaglioInput, PeriodClose } from '../src/index';
import {
  APT,
  apartment,
  instalment,
  match,
  period,
  sum,
  tenancy,
} from './helpers/conguaglio-builders';

/** A closing of `months` as it is stored, with `snapshot`. */
const closeOf = (months: ConguaglioInput['period'], snapshot: unknown): PeriodClose =>
  PeriodCloseSchema.parse({
    id: `chiusura-${APT}-${months.label}`,
    v: 1,
    rev: 1,
    apartmentId: APT,
    periodLabel: months.label,
    from: months.from,
    to: months.to,
    closedAt: '2027-05-10T09:00:00.000Z',
    engineVersion: '0.3.0',
    snapshot,
  });
const rows = (result: ReturnType<typeof closingOf>) =>
  result.tenants.map((t) => [t.tenantId, t.delta, t.total, t.departed, t.action]);

describe('a period closed before a negative instalment stopped taking the owner share', () => {
  // Fiscal year from May, 4 rates; rate 1 (May–July) is a refund of 30,00 €, the owner's yearly
  // share is 24,00 € (6,00 € a rate). Nobody in May, a and b in June, only a from July.
  const months = period('2026-05', '2027-04', '2026-27');
  const tenancies = [tenancy('a', '2026-06', undefined), tenancy('b', '2026-06', '2026-06')];
  const credit = instalment('cond-1', {
    rateIndex: 1,
    rateCount: 4,
    rata: cents(-3000),
    quotaProprieta: cents(2400),
    coversFrom: yearMonth('2026-05'),
    coversTo: yearMonth('2026-07'),
  });
  const current = calcConguaglio({
    apartment: apartment({ posti: 2, condominioStart: { month: 5, day: 1 } }),
    period: months,
    bills: [],
    instalments: [credit],
    matches: [match(credit, -3000)],
    tenancies,
    payments: [],
  });
  const row = (tenantId: string, rata: number) => ({
    tenantId,
    spese: 0,
    rata,
    commissione: 0,
    recupero: 0,
    forfaitIncassato: 0,
    conguaglioPrec: 0,
  });

  it('shows the 6,00 € of the owner as a supplementary difference: tenants and empty months', () => {
    expect(snapshotOf(current)).toMatchObject({
      tenants: [row('a', -1500), row('b', -500)],
      emptyBeds: -1000,
    });
    // As stored then: −36,00 € shared out (12,00 € a month), the owner's 6,00 € off the credit.
    const stored = closeOf(months, {
      tenants: [row('a', -1800), row('b', -600)],
      emptyBeds: -1200,
    });
    const result = closingOf(stored, current, { tenancies }, isoDate('2027-05-20'));
    expect(rows(result)).toEqual([
      ['a', 300, 300, false, 'da-pagare'],
      ['b', 100, 100, true, 'da-trattenere-o-richiedere'],
    ]);
    expect(result).toMatchObject({ changed: true, dataChanged: false, unassignedDelta: 200 });
    expect(sum(result.tenants.map((t) => t.delta)) + result.unassignedDelta).toBe(600);
  });
});
