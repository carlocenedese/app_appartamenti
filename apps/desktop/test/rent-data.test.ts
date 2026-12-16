import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace } from '@bollette/core';
import type {
  Account,
  Apartment,
  ISODate,
  Payment,
  Statement,
  Tenancy,
  Tenant,
  YearMonth,
} from '@bollette/core';
import { loadRentData, rentGrid, rentYears } from '../src/rent-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const apartment = {
  id: 'a1',
  v: 1,
  rev: 1,
  name: 'Appartamento Uno',
  locatore: 'Locatore',
  posti: 4,
  annualitaStart: { month: 10, day: 1 },
} as Apartment;

const stay = (
  id: string,
  tenantId: string,
  from: string,
  to: string | undefined,
  rent: number,
  extra: Record<string, unknown> = {},
): Tenancy =>
  ({
    id,
    v: 1,
    rev: 1,
    apartmentId: 'a1',
    tenantId,
    from,
    ...(to === undefined ? {} : { to }),
    monthlyRent: rent,
    monthlyForfait: 5000,
    ...extra,
  }) as Tenancy;

const pay = (
  id: string,
  tenantId: string,
  amount: number,
  forMonth: string,
  extra: Partial<Payment> = {},
): Payment =>
  ({
    id,
    v: 1,
    rev: 1,
    apartmentId: 'a1',
    tenantId,
    date: `${forMonth}-03`,
    amount,
    confirmed: true,
    kind: 'canone',
    forMonth,
    source: 'csv',
    ...extra,
  }) as Payment;

const tenant = (id: string, name: string): Tenant => ({ id, v: 1, rev: 1, name }) as Tenant;

const input = () => ({
  apartment,
  today: '2026-11-24' as ISODate,
  tenants: [
    tenant('t1', 'Inquilino Uno'),
    tenant('t2', 'Inquilino Due'),
    tenant('t3', 'Inquilino Tre'),
    tenant('t4', 'Inquilino Quattro'),
    tenant('t5', 'Inquilino Cinque'),
  ],
  tenancies: [
    stay('n1', 't1', '2026-10', undefined, 43000, { room: 'camera 1', expectedDeposit: 50000 }),
    // Left in October, no deposit set.
    stay('n2', 't2', '2025-10', '2026-10', 40000),
    // Two stays, one row.
    stay('n3', 't3', '2026-11', '2027-02', 40000, { expectedDeposit: 90000 }),
    stay('n3b', 't3', '2027-03', undefined, 42000),
    // Gone before the year: no row, its deposit not counted.
    stay('n4', 't4', '2025-10', '2026-08', 40000, { expectedDeposit: 50000 }),
    stay('n5', 't5', '2026-09', undefined, 40000, { expectedDeposit: 50000 }),
    // Another apartment.
    { ...stay('x1', 't1', '2026-10', undefined, 99000), apartmentId: 'a2' },
  ],
  payments: [
    pay('p1', 't1', 48000, '2026-10'),
    // Only an unconfirmed one: not an arrear (R117), not collected either.
    pay('p2', 't2', 45000, '2026-10', { confirmed: false }),
    pay('p3', 't3', 20000, '2026-11'),
    // In advance: paid, not in the amounts up to today.
    pay('p4', 't3', 45000, '2026-12'),
    pay('c1', 't1', 50000, '2026-10', { kind: 'caparra' }),
    pay('c4', 't4', 50000, '2025-10', { kind: 'caparra' }),
    pay('c5', 't5', 30000, '2026-09', { kind: 'caparra' }),
  ],
  accounts: [{ id: 'acc1', v: 1, rev: 1, apartmentId: 'a1' } as Account],
  // October covered from the first to the last day, November not yet.
  statements: [
    { id: 's1', v: 1, rev: 1, accountId: 'acc1', from: '2026-10-01', to: '2026-11-15' },
  ] as Statement[],
});

const rowOf = (grid: ReturnType<typeof rentGrid>, name: string) => {
  const row = grid.rows.find((r) => r.name === name);
  if (row === undefined) throw new Error(name);
  return row;
};

describe('rentGrid', () => {
  it('gives each month of the lease year of today its state, in the order of the plan', () => {
    const grid = rentGrid(input());
    expect(grid.label).toBe('2026-27');
    expect(grid.months).toHaveLength(12);
    expect(grid.months[0]).toBe('2026-10');
    expect(grid.months[11]).toBe('2027-09');
    expect(grid.current).toBe('2026-11');
    expect(grid.rows.map((r) => r.name)).toEqual([
      'Inquilino Cinque',
      'Inquilino Due',
      'Inquilino Tre',
      'Inquilino Uno',
    ]);
    const byName = (name: string) => rowOf(grid, name);
    // Covered October with nothing: an arrear; November in course: not due yet.
    expect(byName('Inquilino Cinque').months.slice(0, 3)).toEqual(['unpaid', 'not-due', 'not-due']);
    // October only, with an unconfirmed payment: to check; then gone.
    expect(byName('Inquilino Due').months.slice(0, 3)).toEqual(['unchecked', 'absent', 'absent']);
    // Not there in October, part of November, December in advance, then on.
    expect(byName('Inquilino Tre').months.slice(0, 4)).toEqual([
      'absent',
      'partial',
      'paid',
      'not-due',
    ]);
    expect(byName('Inquilino Uno').months.slice(0, 2)).toEqual(['paid', 'not-due']);
  });

  it('gives the same grid whatever the order of the records', () => {
    const base = input();
    const reversed = { ...base, tenancies: [...base.tenancies].reverse() };
    expect(rentGrid(reversed)).toEqual(rentGrid(base));
  });

  it('takes the month of the date without forMonth, nets a refund, leaves out a deleted tenant', () => {
    const base = input();
    const grid = rentGrid({
      ...base,
      tenants: base.tenants.map((t) => (t.id === 't5' ? { ...t, deleted: true } : t)),
      payments: [
        { ...pay('p1', 't1', 48000, '2026-10'), forMonth: undefined, date: '2026-10-02' },
        pay('p8', 't1', 48000, '2026-11'),
        pay('p9', 't1', -20000, '2026-11'),
      ] as Payment[],
    });
    expect(grid.rows.map((r) => r.name)).not.toContain('Inquilino Cinque');
    expect(rowOf(grid, 'Inquilino Uno').months.slice(0, 2)).toEqual(['paid', 'partial']);
    expect(rowOf(grid, 'Inquilino Uno').collected).toBe(48000 + 28000);
  });

  it('says a past month with no statement is to check, not unpaid', () => {
    const grid = rentGrid({ ...input(), statements: [] });
    const row = rowOf(grid, 'Inquilino Cinque');
    expect(row.months.slice(0, 2)).toEqual(['unchecked', 'not-due']);
  });

  it('gives the amounts of the box and of the table from the same months', () => {
    const grid = rentGrid(input());
    // Rent plus flat charge of the months with a stay, October and November.
    expect(grid.expected).toBe(48000 * 2 + 45000 + 45000 + 45000 * 2);
    expect(grid.collected).toBe(48000 + 20000);
    expect(grid.toReceive).toBe(grid.expected - grid.collected);
    expect(grid.rows.reduce((sum, r) => sum + r.collected, 0)).toBe(grid.collected);
    // Uno paid October; Due is to check, Tre is partial, Cinque did not pay.
    expect(grid.regular).toEqual({ n: 1, of: 4 });
    expect(grid.monthCounts.slice(0, 3)).toEqual([
      { paid: 1, present: 3 },
      { paid: 0, present: 3 },
      null,
    ]);
  });

  it('never gives a negative amount to receive', () => {
    const base = input();
    const grid = rentGrid({
      ...base,
      tenancies: base.tenancies.filter((t) => t.id === 'n1'),
      payments: [pay('p1', 't1', 48000, '2026-10'), pay('p9', 't1', 99000, '2026-11')],
    });
    expect(grid.toReceive).toBe(0);
  });

  it('gives the deposit of the tenants shown, with its state', () => {
    const grid = rentGrid(input());
    const deposits = Object.fromEntries(grid.rows.map((r) => [r.name, r.deposit]));
    expect(deposits).toEqual({
      'Inquilino Cinque': { status: 'diversa', amount: 30000 },
      'Inquilino Due': { status: 'non-impostata' },
      'Inquilino Tre': { status: 'mancante', amount: 90000 },
      'Inquilino Uno': { status: 'versata', amount: 50000 },
    });
    expect(grid.deposits).toEqual({ versate: 1, of: 4, paid: 80000 });
  });

  it('a deposit kept whole (E6) reads like one returned: still paid, nothing more to ask', () => {
    const base = input();
    const grid = rentGrid({
      ...base,
      payments: [...base.payments, pay('k1', 't1', 0, '2026-12', { kind: 'caparra' })],
    });
    const uno = grid.rows.find((r) => r.name === 'Inquilino Uno');
    expect(uno?.deposit).toEqual({ status: 'versata', amount: 50000 });
    expect(grid.deposits).toEqual({ versate: 1, of: 4, paid: 80000 });
  });

  it('gives each row its room and the monthly due of today', () => {
    const grid = rentGrid(input());
    const one = rowOf(grid, 'Inquilino Uno');
    expect(one).toMatchObject({ tenantId: 't1', room: 'camera 1', monthly: 48000 });
    expect(rowOf(grid, 'Inquilino Due').monthly).toBe(45000);
  });
});

describe('rentYears (R549)', () => {
  const october = { month: 10, day: 1 };
  const today = '2026-11-24' as ISODate;
  const contract = (start: string, end: string) =>
    ({ start, end }) as { start: YearMonth; end: YearMonth };

  it('gives the five lease years of a 3+2, oldest first, today’s among them', () => {
    expect(rentYears([contract('2024-10', '2029-09')], october, today)).toEqual([
      '2024-25',
      '2025-26',
      '2026-27',
      '2027-28',
      '2028-29',
    ]);
  });

  it('goes from the first month of the first contract to the last of the last', () => {
    // A 3+2 from April, then a 4+4: the year cut by the change is there once.
    expect(
      rentYears([contract('2027-04', '2035-03'), contract('2022-04', '2027-03')], october, today),
    ).toEqual([
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
      '2025-26',
      '2026-27',
      '2027-28',
      '2028-29',
      '2029-30',
      '2030-31',
      '2031-32',
      '2032-33',
      '2033-34',
      '2034-35',
    ]);
  });

  it('always has today’s, alone without a contract', () => {
    expect(rentYears([], october, today)).toEqual(['2026-27']);
    expect(rentYears([contract('2020-10', '2022-09')], october, today)).toEqual([
      '2020-21',
      '2021-22',
      '2026-27',
    ]);
    // A lease year from January: the calendar year.
    expect(rentYears([contract('2025-01', '2026-12')], { month: 1, day: 1 }, today)).toEqual([
      '2025-26',
      '2026-27',
    ]);
  });
});

describe('rentGrid of another lease year (R549)', () => {
  it('expects a past year whole, with the months up to today', () => {
    const grid = rentGrid({ ...input(), label: '2025-26' });
    expect(grid.months[0]).toBe('2025-10');
    expect(grid.months.at(-1)).toBe('2026-09');
    // Due n2 and Quattro from October to August, Due in September and Cinque in September.
    expect(grid.expected).toBe(45000 * 12 + 45000 * 11 + 45000);
    expect(grid.monthCounts.every((m) => m !== null)).toBe(true);
    expect(grid.toReceive).toBe(grid.expected - grid.collected);
  });

  it('expects nothing yet of a future year', () => {
    const grid = rentGrid({ ...input(), label: '2027-28' });
    expect(grid.months[0]).toBe('2027-10');
    expect(grid.expected).toBe(0);
    expect(grid.collected).toBe(0);
    expect(grid.toReceive).toBe(0);
    expect(grid.monthCounts.every((m) => m === null)).toBe(true);
    expect(grid.regular).toEqual({ n: 0, of: 0 });
    expect(new Set(grid.rows.flatMap((r) => r.months))).toEqual(new Set(['not-due']));
  });
});

describe('loadRentData', () => {
  const ROOT = '/Dropbox/Gruppo';
  let fs: MemoryFs;
  let store: TauriStore;
  beforeEach(async () => {
    fs = new MemoryFs();
    fs.dirs.add('/Dropbox');
    fs.dirs.add(ROOT);
    store = new TauriStore(ROOT, fs);
    let n = 0;
    await createWorkspace(
      store,
      { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
      [],
      () => '2026-11-13T10:00:00.000Z',
      () => `op-${String(n++)}`,
    );
  });
  const put = (kind: string, value: { id: string }) =>
    fs.put(`${ROOT}/_app/dati/${kind}/${value.id}.json`, JSON.stringify(value));

  it('reads the records of the folder into the grid', async () => {
    put('apartment', apartment);
    put('tenant', tenant('t1', 'Inquilino Uno'));
    put('tenancy', stay('n1', 't1', '2026-10', undefined, 43000));
    put('payment', pay('p1', 't1', 48000, '2026-10'));
    const data = await loadRentData(store, { apartmentId: 'a1', today: '2026-11-24' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.grid.rows.map((r) => r.months.slice(0, 2))).toEqual([['paid', 'not-due']]);
  });

  it('still loads when a tenant folder record does not read (review R548)', async () => {
    put('apartment', apartment);
    put('tenant', tenant('t1', 'Inquilino Uno'));
    put('tenancy', stay('n1', 't1', '2026-10', undefined, 43000));
    fs.put(`${ROOT}/_app/dati/tenantFolder/f1.json`, '{"id":"f1"}');
    const data = await loadRentData(store, { apartmentId: 'a1', today: '2026-11-24' });
    expect(data.status).toBe('loaded');
  });

  it('gives the lease years of the contracts and the one chosen, today’s for one gone (R549)', async () => {
    put('apartment', apartment);
    put('tenant', tenant('t1', 'Inquilino Uno'));
    put('tenancy', stay('n1', 't1', '2024-10', undefined, 43000));
    const contract = {
      id: 'c1',
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      type: '3+2',
      start: '2024-10',
      end: '2029-09',
      settlement: 'annuale',
    };
    put('contract', contract);
    const data = await loadRentData(store, { apartmentId: 'a1', today: '2026-11-24' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.years).toEqual(['2024-25', '2025-26', '2026-27', '2027-28', '2028-29']);
    expect(data.grid.label).toBe('2026-27');
    const past = await loadRentData(store, {
      apartmentId: 'a1',
      today: '2026-11-24',
      label: '2024-25',
    });
    if (past.status !== 'loaded') throw new Error(past.status);
    expect(past.grid.months[0]).toBe('2024-10');
    const gone = await loadRentData(store, {
      apartmentId: 'a1',
      today: '2026-11-24',
      label: '2019-20',
    });
    if (gone.status !== 'loaded') throw new Error(gone.status);
    expect(gone.grid.label).toBe('2026-27');
  });

  it('says so for an apartment that is not there, a folder with no group, records that do not read', async () => {
    expect(await loadRentData(store, { apartmentId: 'a9', today: '2026-11-24' })).toEqual({
      status: 'missing',
    });
    const gone = new TauriStore('/Dropbox/Altrove', new MemoryFs());
    expect(await loadRentData(gone, { apartmentId: 'a1', today: '2026-11-24' })).toEqual({
      status: 'unreachable',
    });
    fs.put(`${ROOT}/_app/dati/apartment/a1.json`, '{"id":"a1"}');
    expect(await loadRentData(store, { apartmentId: 'a1', today: '2026-11-24' })).toEqual({
      status: 'unreadable',
    });
  });
});
