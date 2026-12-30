// Decisions of user1 of 30 Dec 2026 on the supplementary settlement of a closed period (R5) and
// the condominium: a period closed before a negative instalment stopped taking the owner share,
// and the owner's part of last year's settlement (the months with nobody present), kept in the
// snapshot from data format 23. Invented amounts.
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
import type { ConguaglioInput, ConguaglioResult, Instalment, PeriodClose } from '../src/index';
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

describe("the owner's part of last year's condominium settlement in the supplementary (format 23)", () => {
  const months = period('2024-10', '2025-09', '2024-25');
  const asOf = isoDate('2025-11-20');
  const base = (start: { month: number; day: number }, until: string | undefined) => ({
    apartment: apartment({ posti: 4, condominioStart: start }),
    period: months,
    bills: [],
    tenancies: ['a', 'b', 'c', 'd'].map((id) => tenancy(id, '2024-10', until)),
    payments: [],
  });
  /** The period closed without `late`, then `late` debited: the closing and today's calculation. */
  const lateOn = (input: ReturnType<typeof base>, late: Instalment) => {
    const atClosing = calcConguaglio({ ...input, instalments: [], matches: [] });
    const current = calcConguaglio({
      ...input,
      instalments: [late],
      matches: [match(late, late.rata + late.conguaglioPrec)],
    });
    return { atClosing, current, tenancies: input.tenancies };
  };
  /** A snapshot as format 22 stored it: without the owner's part of last year's settlement. */
  const format22 = (result: ConguaglioResult) => {
    const { tenants, emptyBeds } = snapshotOf(result);
    return { tenants, emptyBeds };
  };
  // Last year's settlement of 36,00 € paid on its own, fiscal year September 2025 – August 2026:
  // of the closed period only September 2025 (3,00 €), with nobody present from September.
  const alone = instalment('cond-0', {
    esercizio: '2025-26',
    rateCount: 3,
    conguaglioPrec: cents(3600),
    coversFrom: yearMonth('2025-09'),
    coversTo: yearMonth('2025-09'),
  });
  const audit = () => lateOn(base({ month: 9, day: 1 }, '2025-08'), alone);
  // Rate 3 of 3 of the fiscal year of the period (June–September, 120,00 €) with 36,00 € of last
  // year, no owner share: the late debit is 156,00 €.
  const rate = instalment('cond-3', {
    esercizio: '2024-25',
    rateIndex: 3,
    rateCount: 3,
    rata: cents(12000),
    conguaglioPrec: cents(3600),
    coversFrom: yearMonth('2025-06'),
    coversTo: yearMonth('2025-09'),
  });
  const year = { month: 10, day: 1 };

  it('keeps the figure in the snapshot, 0 included', () => {
    const { atClosing, current } = audit();
    expect(snapshotOf(atClosing).emptyBedsConguaglioPrec).toBe(0);
    expect(snapshotOf(current)).toMatchObject({ emptyBeds: 0, emptyBedsConguaglioPrec: 300 });
  });

  it('the settlement falls only on months with nobody present: changed, an owner delta', () => {
    const { atClosing, current, tenancies } = audit();
    const result = closingOf(closeOf(months, snapshotOf(atClosing)), current, { tenancies }, asOf);
    expect(result.tenants.map((t) => t.total)).toEqual([0, 0, 0, 0]);
    expect(result).toMatchObject({ changed: true, dataChanged: false, unassignedDelta: 300 });
  });

  it('the deltas of the tenants and of the owner add up to the late debit', () => {
    // Nobody in August and September: 60,00 € of rata and 6,00 € of last year reach the owner.
    const { atClosing, current, tenancies } = lateOn(base(year, '2025-07'), rate);
    const result = closingOf(closeOf(months, snapshotOf(atClosing)), current, { tenancies }, asOf);
    expect(result.tenants.map((t) => t.delta)).toEqual([2250, 2250, 2250, 2250]);
    expect(result).toMatchObject({ changed: true, unassignedDelta: 6600 });
    expect(sum(result.tenants.map((t) => t.delta)) + result.unassignedDelta).toBe(15600);
  });

  it('with tenants in every month nothing changes: no owner delta', () => {
    const { atClosing, current, tenancies } = lateOn(base(year, undefined), rate);
    const result = closingOf(closeOf(months, snapshotOf(atClosing)), current, { tenancies }, asOf);
    expect(result.tenants.map((t) => t.delta)).toEqual([3900, 3900, 3900, 3900]);
    expect(result).toMatchObject({ changed: true, unassignedDelta: 0 });
  });

  it('a closing of format 22 has no such figure, and absent is not 0: it shows what it showed', () => {
    const none = audit();
    const stored = closeOf(months, format22(none.atClosing));
    expect('emptyBedsConguaglioPrec' in stored.snapshot).toBe(false);
    const result = closingOf(stored, none.current, { tenancies: none.tenancies }, asOf);
    expect(result).toMatchObject({ changed: false, dataChanged: false, unassignedDelta: 0 });
    expect(result.tenants.map((t) => t.total)).toEqual([0, 0, 0, 0]);
    // The rata of the empty months is there as before, last year's settlement is not.
    const some = lateOn(base(year, '2025-07'), rate);
    const before = closingOf(
      closeOf(months, format22(some.atClosing)),
      some.current,
      { tenancies: some.tenancies },
      asOf,
    );
    expect(before.tenants.map((t) => t.delta)).toEqual([2250, 2250, 2250, 2250]);
    expect(before).toMatchObject({ changed: true, unassignedDelta: 6000 });
  });
});
