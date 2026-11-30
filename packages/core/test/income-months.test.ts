import { describe, expect, it } from 'vitest';
import { cents, isoDate, proposedRentMonths, rentMonths, rentParts } from '../src/index';
import type { Payment, Tenancy, YearMonth } from '../src/index';

// Invented tenants and amounts.
const stay = (over: Partial<Tenancy> = {}): Tenancy =>
  ({
    id: 'ten-1',
    v: 1,
    rev: 1,
    apartmentId: 'apt-1',
    tenantId: 't-1',
    from: '2026-09',
    monthlyRent: 40000,
    monthlyForfait: 8000,
    ...over,
  }) as Tenancy;
const pay = (forMonth: string, amount: number, over: Partial<Payment> = {}): Payment =>
  ({
    id: `pay-${forMonth}`,
    v: 1,
    rev: 1,
    apartmentId: 'apt-1',
    tenantId: 't-1',
    date: `${forMonth}-05`,
    amount,
    confirmed: true,
    kind: 'canone',
    forMonth,
    source: 'csv',
    ...over,
  }) as Payment;
const m = (s: string) => s as YearMonth;

describe('rentMonths', () => {
  it('lists the months of the stays up to 12 after the payment, with due and paid', () => {
    const months = rentMonths({
      tenancies: [stay()],
      payments: [
        pay('2026-09', 48000),
        pay('2026-10', 20000),
        pay('2026-11', 48000, { confirmed: false }),
        pay('2026-10', 1000, { kind: 'caparra', id: 'cap' }),
        pay('2026-10', 5000, { tenantId: 't-2', id: 'other' }),
      ],
      apartmentId: 'apt-1',
      tenantId: 't-1',
      date: isoDate('2026-11-05'),
    });
    expect(months[0]).toEqual({ month: '2026-09', due: 48000, paid: 48000 });
    expect(months[1]).toEqual({ month: '2026-10', due: 48000, paid: 20000 });
    expect(months[2]).toEqual({ month: '2026-11', due: 48000, paid: 0 });
    expect(months.at(-1)?.month).toBe('2027-11');
  });

  it('follows a change of rent and leaves out the months with no stay', () => {
    const months = rentMonths({
      tenancies: [
        stay({ to: '2026-10' as never }),
        stay({ id: 'ten-2', from: '2026-12' as never, monthlyRent: cents(42000) }),
      ],
      payments: [],
      apartmentId: 'apt-1',
      tenantId: 't-1',
      date: isoDate('2026-11-05'),
    });
    expect(months.map((x) => [x.month, x.due])).toEqual(
      expect.arrayContaining([
        ['2026-10', 48000],
        ['2026-12', 50000],
      ]),
    );
    expect(months.some((x) => x.month === '2026-11')).toBe(false);
  });

  it('is empty for a tenant with no stay there', () => {
    expect(
      rentMonths({
        tenancies: [stay()],
        payments: [],
        apartmentId: 'apt-2',
        tenantId: 't-1',
        date: isoDate('2026-11-05'),
      }),
    ).toEqual([]);
  });
});

describe('rentParts and proposedRentMonths', () => {
  const months = [
    { month: m('2026-10'), due: cents(48000), paid: cents(48000) },
    { month: m('2026-11'), due: cents(48000), paid: cents(0) },
    { month: m('2026-12'), due: cents(48000), paid: cents(8000) },
    { month: m('2027-01'), due: cents(48000), paid: cents(0) },
  ];

  it('proposes the open months from the oldest until the amount is taken', () => {
    expect(proposedRentMonths(months, cents(96000))).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(proposedRentMonths(months, cents(48000))).toEqual(['2026-11']);
  });

  it('shares the amount from the oldest month, the last one in part, and says what is left', () => {
    expect(rentParts(months, [m('2027-01'), m('2026-11'), m('2026-12')], cents(96000))).toEqual({
      parts: [
        { kind: 'canone', forMonth: '2026-11', amount: 48000 },
        { kind: 'canone', forMonth: '2026-12', amount: 40000 },
        { kind: 'canone', forMonth: '2027-01', amount: 8000 },
      ],
      leftover: 0,
      ignored: [],
    });
    expect(rentParts(months, [m('2026-11')], cents(96000))).toEqual({
      parts: [{ kind: 'canone', forMonth: '2026-11', amount: 48000 }],
      leftover: 48000,
      ignored: [],
    });
  });

  it('gives nothing to a month already paid or unknown, and refuses a non positive amount', () => {
    expect(rentParts(months, [m('2026-10'), m('2030-01'), m('2026-11')], cents(1000))).toEqual({
      parts: [{ kind: 'canone', forMonth: '2026-11', amount: 1000 }],
      leftover: 0,
      ignored: ['2026-10', '2030-01'],
    });
    expect(() => rentParts(months, [m('2026-11')], cents(0))).toThrow(RangeError);
    expect(() => rentParts(months, [m('2026-11')], cents(-5))).toThrow(RangeError);
  });
});
