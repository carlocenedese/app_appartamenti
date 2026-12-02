import { describe, expect, it } from 'vitest';
import { demoTenant } from '../src/demo-data';
import type { TenantPageData } from '../src/tenant-data';

// The invented apartment goes through `tenantPage` with the records a folder would hold: who
// leaves in December 2026 with a takeover, who left in 2025, who is to come.
const page = (tenantId: string, apartmentId = 'demo-1') => {
  const data: TenantPageData = demoTenant(apartmentId, tenantId);
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.page;
};

describe('tenantPage', () => {
  it('says who the tenant is, as «Inquilini» does', () => {
    const anna = page('t4');
    expect(anna).toMatchObject({
      name: 'Anna V.',
      apartmentName: 'Via dei Tigli 4',
      room: 'camera 4',
      situation: 'uscita',
      since: '2025-10',
      exit: '2026-12-31',
      rent: 45000,
      forfait: 3000,
      exitTotal: 32545,
    });
    expect(page('t1')).toMatchObject({ situation: 'normale', since: '2025-10' });
    expect(page('t1').exit).toBe('2027-09-30');
    expect(page('t1').exitTotal).toBeUndefined();
  });

  it('gives a row of months for each year, from the first of the stay to the one of today', () => {
    const anna = page('t4');
    expect(anna.years.map((y) => [y.label, y.monthly])).toEqual([
      ['2025-26', 48000],
      ['2026-27', 48000],
    ]);
    const [first, second] = anna.years;
    expect(first?.months.map((m) => m.state)).toEqual(Array.from({ length: 12 }, () => 'paid'));
    expect(first?.months[0]).toEqual({ month: '2025-10', state: 'paid', paidOn: '2025-10-03' });
    // Paid, paid, the month to come awaited, then the months after the exit with who takes over.
    expect(second?.months.slice(0, 4)).toEqual([
      { month: '2026-10', state: 'paid', paidOn: '2026-10-03' },
      { month: '2026-11', state: 'paid', paidOn: '2026-11-03' },
      { month: '2026-12', state: 'not-due' },
      { month: '2027-01', state: 'after', successor: 'Chiara M.' },
    ]);
    expect(second?.months.at(-1)).toEqual({
      month: '2027-09',
      state: 'after',
      successor: 'Chiara M.',
    });
  });

  it('stops at the year of the exit for who has left, and starts where who comes starts', () => {
    const paolo = page('t7');
    expect(paolo.situation).toBe('uscito');
    expect(paolo.years.map((y) => y.label)).toEqual(['2025-26']);
    expect(paolo.years[0]?.months.slice(0, 3).map((m) => [m.state, m.successor])).toEqual([
      ['paid', undefined],
      ['paid', undefined],
      ['after', 'Luca P.'],
    ]);
    // Who has not come yet: the year of today, absent until their first month.
    const chiara = page('t6');
    expect(chiara.years.map((y) => y.label)).toEqual(['2026-27']);
    expect(chiara.years[0]?.months.slice(2, 4).map((m) => m.state)).toEqual(['absent', 'not-due']);
    // The first of the list has not paid the month in course yet.
    expect(page('t1').years.at(-1)?.months[1]).toEqual({ month: '2026-11', state: 'not-due' });
  });

  it('lists the settlements of the tenant, closed and provisional', () => {
    expect(page('t4').settlements).toEqual([
      {
        label: '2025-26',
        step: { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 3 },
        due: -5460,
        remaining: -5460,
        state: 'deposit',
      },
      expect.objectContaining({ label: '2026-27', step: { state: 'provisional' } }),
    ]);
    expect(page('t2').settlements[0]).toMatchObject({ paid: 2000, remaining: 2215 });
    // Not there in a period: no line for it.
    expect(page('t7').settlements.map((s) => s.label)).toEqual(['2025-26']);
  });

  it('says so for who was never in the apartment', () => {
    expect(demoTenant('demo-1', 'u1').status).toBe('missing');
    expect(demoTenant('boh', 't1').status).toBe('missing');
    expect(page('u1', 'demo-2').years.map((y) => y.label)).toEqual([
      '2023-24',
      '2024-25',
      '2025-26',
      '2026-27',
    ]);
  });
});
