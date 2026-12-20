import { describe, expect, it } from 'vitest';
import { periodName } from '../../src/period-title';
import type { Contract, Tenancy } from '@bollette/core';
import { periodsOf } from '../../src/settlement-data';
import { periodCell, periodText } from '../../src/apartments';
import type { PeriodChoice } from '../../src/settlement-data';

const part = (
  label: string,
  from: string,
  to: string,
  kind: NonNullable<PeriodChoice['split']>['kind'],
  of = '2026-27',
): PeriodChoice =>
  ({ label, from, to, settlement: 'annuale', split: { of, kind } }) as unknown as PeriodChoice;

describe('the parts of a split period, in English (R595)', () => {
  it('words each part from its months, not from the Italian label', () => {
    expect(periodName(part('2026-27, fino a marzo', '2026-10', '2027-03', 'until'))).toBe(
      'Lease year 2026-27, until March',
    );
    expect(periodName(part('2026-27, da aprile', '2027-04', '2027-09', 'from'))).toBe(
      'Lease year 2026-27, from April',
    );
    expect(periodName(part('2026-27, solo aprile', '2027-04', '2027-04', 'only'))).toBe(
      'Lease year 2026-27, April only',
    );
    expect(periodName(part('2026-27, da aprile a giugno', '2027-04', '2027-06', 'between'))).toBe(
      'Lease year 2026-27, April to June',
    );
  });

  it('keeps the lease year whole even when the part falls in one calendar year', () => {
    expect(periodName(part('2026-27, fino a dicembre', '2026-10', '2026-12', 'until'))).toBe(
      'Lease year 2026-27, until December',
    );
  });
});

describe('the periods of an apartment carry the split (R595)', () => {
  it('names the parts of a lease year cut by a change of tenants', () => {
    const contract = (id: string, start: string, end: string) =>
      ({
        id,
        v: 1,
        rev: 1,
        apartmentId: 'apt',
        type: '3+2',
        start,
        end,
        settlement: 'annuale',
      }) as Contract;
    const stay = (tenantId: string, from: string, to?: string) =>
      ({
        id: `s-${tenantId}`,
        v: 1,
        rev: 1,
        apartmentId: 'apt',
        tenantId,
        from,
        ...(to === undefined ? {} : { to }),
        monthlyRent: 45000,
        monthlyForfait: 3000,
      }) as unknown as Tenancy;
    const periods = periodsOf(
      [contract('c-old', '2022-04', '2027-03'), contract('c-new', '2027-04', '2035-03')],
      { month: 10, day: 1 },
      [stay('t-a', '2025-10'), stay('t-b', '2026-01', '2027-03')],
    );
    expect(periods.filter((p) => p.label.startsWith('2026-27')).map(periodName)).toEqual([
      'Lease year 2026-27, until March',
      'Lease year 2026-27, from April',
    ]);
  });

  it('names the part on the card of the apartment too', () => {
    const p = {
      label: '2026-27, da aprile',
      settlement: 'annuale',
      from: '2027-04',
      to: '2027-09',
      split: { of: '2026-27', kind: 'from' },
    } as const;
    expect(periodText([p] as never)).toBe('2026-27, from April · April – September');
    expect(periodCell([p] as never)[0]?.[0]).toBe('Lease year 2026-27, from April');
  });
});
