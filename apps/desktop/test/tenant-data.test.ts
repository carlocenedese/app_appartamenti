import { describe, expect, it } from 'vitest';
import type {
  Apartment,
  Cents,
  Contract,
  ISODate,
  Payment,
  Statement,
  Tenancy,
  Tenant,
  YearMonth,
} from '@bollette/core';
import { demoTenant } from '../src/demo-data';
import { rentGrid } from '../src/rent-data';
import type { PeriodChoice } from '../src/settlement-data';
import { reminderText, tenantPage } from '../src/tenant-data';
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
      uncomputed: [],
    });
    // Invented, but of one piece with the page: the deposit less what the settlements leave.
    expect(anna.exitTotal).toBe(50000 - anna.settlements.reduce((t, s) => t + s.remaining, 0));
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
    // Who has left has had the deposit back: no figure at the exit.
    expect(page('t7').exitTotal).toBeUndefined();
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

// Records written by hand, for the cases the invented apartment does not have.
describe('tenantPage, edge cases', () => {
  const base = { v: 1 as const, rev: 1 };
  const apartment = (day = 1) =>
    ({
      ...base,
      id: 'a1',
      name: 'Appartamento Uno',
      annualitaStart: { month: 10, day },
    }) as Apartment;
  const stay = (id: string, tenantId: string, from: string, more: Record<string, unknown> = {}) =>
    ({
      ...base,
      id,
      apartmentId: 'a1',
      tenantId,
      room: 'camera 1',
      from,
      monthlyRent: 40000,
      monthlyForfait: 3000,
      ...more,
    }) as Tenancy;
  const rent = (id: string, month: string, amount: number, tenantId = 't1') =>
    ({
      ...base,
      id,
      apartmentId: 'a1',
      tenantId,
      date: `${month}-05`,
      amount,
      confirmed: true,
      kind: 'canone',
      forMonth: month,
      source: 'csv',
    }) as Payment;
  const periods = [
    { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
    { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
  ] as PeriodChoice[];
  const make = (input: {
    tenancies: Tenancy[];
    payments?: Payment[];
    takeovers?: Contract['takeovers'];
    today?: string;
    tenantId?: string;
    day?: number;
    statements?: Statement[];
  }) => {
    const page = tenantPage({
      apartment: apartment(input.day),
      tenantId: input.tenantId ?? 't1',
      today: (input.today ?? '2026-11-24') as ISODate,
      periods,
      tenants: ['t1', 't2', 't3'].map((id) => ({ ...base, id, name: `Nome ${id}` }) as Tenant),
      tenancies: input.tenancies,
      contracts: [
        {
          ...base,
          id: 'c1',
          apartmentId: 'a1',
          type: '1+1',
          start: '2025-10',
          end: '2027-09',
          settlement: 'annuale',
          tenancyIds: input.tenancies.map((t) => t.id),
          ...(input.takeovers === undefined ? {} : { takeovers: input.takeovers }),
        } as Contract,
      ],
      payments: input.payments ?? [],
      notes: [],
      accounts: [],
      statements: input.statements ?? [],
      settlements: [],
    });
    if (page === undefined) throw new Error('missing');
    return page;
  };

  it('says for each year the rent of that year, and each kind of month', () => {
    const page = make({
      tenancies: [
        stay('n1', 't1', '2025-10', { to: '2026-09' }),
        stay('n2', 't1', '2026-10', { monthlyRent: 45000 }),
      ],
      payments: [
        rent('p1', '2025-10', 43000),
        rent('p2', '2025-11', 20000),
        // Taken back: the month is not paid and has no day under it.
        rent('p3', '2025-12', 43000),
        rent('p4', '2025-12', -43000),
      ],
    });
    expect(page.years.map((y) => [y.label, y.monthly])).toEqual([
      ['2025-26', 43000],
      ['2026-27', 48000],
    ]);
    expect(page.years[0]?.months.slice(0, 3)).toEqual([
      { month: '2025-10', state: 'paid', paidOn: '2025-10-05' },
      { month: '2025-11', state: 'partial', paidOn: '2025-11-05' },
      { month: '2025-12', state: 'unchecked' },
    ]);
    // The grid of «Affitti» asked for that year gives the same row.
    const grid = rentGrid({
      apartment: apartment(),
      today: '2026-11-24' as ISODate,
      label: '2025-26',
      tenants: [{ ...base, id: 't1', name: 'Nome t1' } as Tenant],
      tenancies: [
        stay('n1', 't1', '2025-10', { to: '2026-09' }),
        stay('n2', 't1', '2026-10', { monthlyRent: 45000 }),
      ],
      payments: [],
      accounts: [],
      statements: [],
    });
    expect(grid.months[0]).toBe('2025-10');
    expect(grid.rows[0]?.monthly).toBe(43000);
  });

  it('names who takes over only for the stay that ends, and only a live one', () => {
    // t1 left in 2025 to t2, came back, and leaves again with nobody after.
    const twice = make({
      tenancies: [
        stay('n1', 't1', '2025-10', { to: '2025-11' }),
        stay('n2', 't2', '2025-12', { to: '2026-03' }),
        stay('n3', 't1', '2026-04', { to: '2026-12' }),
      ],
      takeovers: [
        { month: '2025-12', outTenancyId: 'n1', inTenancyId: 'n2' },
      ] as Contract['takeovers'],
    });
    expect(twice.years.at(-1)?.months.at(-1)).toEqual({ month: '2027-09', state: 'after' });
    const gone = make({
      tenancies: [
        stay('n1', 't1', '2025-10', { to: '2026-12' }),
        stay('n2', 't2', '2027-01', { deleted: true }),
      ],
      takeovers: [
        { month: '2027-01', outTenancyId: 'n1', inTenancyId: 'n2' },
      ] as Contract['takeovers'],
    });
    expect(gone.years.at(-1)?.months[3]).toEqual({ month: '2027-01', state: 'after' });
  });

  it('shows the year a tenant still to come comes in, and a year that starts mid month', () => {
    const later = make({ tenancies: [stay('n1', 't1', '2027-01')], today: '2026-06-10' });
    expect(later.years.map((y) => y.label)).toEqual(['2026-27']);
    expect(later.years[0]?.months.slice(2, 4).map((m) => m.state)).toEqual(['absent', 'not-due']);
    const mid = make({ tenancies: [stay('n1', 't1', '2025-10')], day: 15 });
    expect(mid.years.map((y) => [y.label, y.months[0]?.month])).toEqual([
      ['2025-26', '2025-10'],
      ['2026-27', '2026-10'],
    ]);
  });
});

describe('reminderText (plan 82, #22)', () => {
  it('names one month, or each with the total, and no due date', () => {
    const one = reminderText('Anna V.', [
      { month: '2026-10' as YearMonth, amount: 48000 as Cents },
    ]);
    expect(one).toBe(
      'Ciao Anna,\nnon mi risulta ancora arrivato l’affitto di ottobre 2026 (€ 480,00).\nPuoi controllare? Se l’hai già pagato, mandami la ricevuta del bonifico.\nGrazie!',
    );
    const two = reminderText('Anna V.', [
      { month: '2026-10' as YearMonth, amount: 48000 as Cents },
      { month: '2026-11' as YearMonth, amount: 50000 as Cents },
    ]);
    expect(two).toContain(
      'non mi risultano ancora arrivati gli affitti di ottobre 2026 (€ 480,00) e novembre 2026 (€ 500,00), in tutto € 980,00.',
    );
    expect(two).toContain('Se li hai già pagati');
  });
});

describe('«Pagina da completare» (R518, answer 17)', () => {
  it('marks the page as the list of «Inquilini» marks its row, from the same reading', async () => {
    const { openTrialFolder } = await import('../src/trial-folder');
    const { loadTenantPage } = await import('../src/tenant-data');
    const { loadTenantsData, pageToDo } = await import('../src/tenants-data');
    const { DEMO_TODAY } = await import('../src/demo-data');
    const { chooseRentFolder, ensureTenantFolder } = await import('../src/tenant-folder-data');
    const { TenancySchema, loadAll } = await import('@bollette/core');
    const t = await openTrialFolder();
    const { store } = t;
    const io = { store, profileId: t.userId, clock: t.clock, newId: t.newId };
    // A folder for one stay of demo-1, with nothing in it yet: its documents are missing.
    const rent = 'Affitti di prova';
    await store.makeFolder(rent);
    expect((await chooseRentFolder(io, 'demo-1', rent)).ok).toBe(true);
    const stay = (await loadAll(store, 'tenancy', TenancySchema)).records.find(
      (s) => s.apartmentId === 'demo-1' && s.to === undefined,
    );
    expect((await ensureTenantFolder(io, stay?.id ?? '')).ok).toBe(true);
    let marked = 0;
    for (const apartmentId of ['demo-1', 'demo-2', 'demo-3']) {
      const list = await loadTenantsData(store, { apartmentId, today: DEMO_TODAY });
      if (list.status !== 'loaded') continue;
      for (const row of list.view.rows) {
        const read = await loadTenantPage(store, {
          apartmentId,
          tenantId: row.tenantId,
          today: DEMO_TODAY,
        });
        if (read.status !== 'loaded') continue;
        expect(read.page.incomplete === true).toBe(pageToDo(row));
        if (pageToDo(row)) marked += 1;
      }
    }
    // The trial folder has pages to complete: the test is not empty.
    expect(marked).toBeGreaterThan(0);
  });

  it('counts the files to put in order, and not a deposit never set once gone (review M8)', async () => {
    const { pageToDo } = await import('../src/tenants-data');
    type Line = Parameters<typeof pageToDo>[0];
    const line = {
      tenantId: 't',
      name: 'user2',
      situation: 'normale',
      stay: { from: '2026-01' },
      rent: 0,
      forfait: 0,
      deposit: { state: 'versata', amount: 1, on: '2026-01-01' },
      notes: 0,
    } as unknown as Line;
    expect(pageToDo(line)).toBe(false);
    expect(pageToDo({ ...line, filesToFix: 2 })).toBe(true);
    const unset = { ...line, deposit: { state: 'non-impostata' } } as Line;
    expect(pageToDo(unset)).toBe(true);
    expect(pageToDo({ ...unset, situation: 'uscito' })).toBe(false);
  });
});
