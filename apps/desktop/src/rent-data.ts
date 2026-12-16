/**
 * «Affitti e pagamenti» of an apartment (Figma 06, plan 36): the months of the lease year of
 * today for each tenant, the deposits and the amounts of the box, all from one function so the
 * box and the table always agree. The rules are those of user1 of 1 December 2026 (R425): red is
 * an arrear of the core (`rentArrears`, R117); the amounts count the months up to today's.
 */
import {
  AccountSchema,
  ApartmentSchema,
  ContractSchema,
  PaymentSchema,
  StatementSchema,
  TenancySchema,
  TenantSchema,
  UnreadableRecordsError,
  addDays,
  addMonths,
  annualitaOf,
  annualitaRange,
  cents,
  depositChecks,
  isPresent,
  isoDate,
  lastDayOfMonth,
  loadAll,
  rentArrears,
  withContractEnds,
} from '@bollette/core';
import type {
  Account,
  Apartment,
  Cents,
  Contract,
  DepositStatus,
  ISODate,
  Payment,
  Statement,
  Store,
  Tenancy,
  Tenant,
  YearMonth,
} from '@bollette/core';
import { depositPapers, stayDocuments } from './tenant-folder-data';
import type { StayDocuments } from './tenant-folder-data';

/** The state of a month of a tenant, in the order it is decided (plan 36). */
export type MonthState = 'absent' | 'paid' | 'partial' | 'not-due' | 'unpaid' | 'unchecked';

export interface RentRow {
  tenantId: string;
  name: string;
  room?: string;
  /** Rent plus flat charge of the stay of today's month, else of the latest stay of the year. */
  monthly: Cents;
  /**
   * `amount`: what was paid, else what is expected; absent when neither. `papers`: paid, with the
   * deposit form and its signed copy in the folder of a stay of the tenant (R548, R552, `depositPapers`).
   */
  deposit: { status: DepositStatus; amount?: Cents; papers?: true };
  months: MonthState[];
  /** Confirmed rent of the months up to today's. */
  collected: Cents;
}

export interface RentGrid {
  label: string;
  months: YearMonth[];
  current: YearMonth;
  /** By name. */
  rows: RentRow[];
  /** Rent plus flat charge of the months with a stay, up to today's month. */
  expected: Cents;
  collected: Cents;
  /** `expected − collected`, never below zero. */
  toReceive: Cents;
  deposits: { versate: number; of: number; paid: Cents };
  /** For each month up to today's: the tenants who paid it over those present; `null` after. */
  monthCounts: ({ paid: number; present: number } | null)[];
  /**
   * The tenants «in regola» over those with a month up to today's: every such month paid in full
   * (answer 15 of user1, 4 Dec 2026); a month not due yet says nothing.
   */
  regular: { n: number; of: number };
}

export interface RentInput {
  apartment: Apartment;
  today: ISODate;
  /** Another year than the one of today (the page of a tenant, plan 42). */
  label?: string;
  tenants: readonly Tenant[];
  tenancies: readonly Tenancy[];
  /**
   * R549 (review): a stay without a last month ends with its contract, as the settlement reads it
   * (`withContractEnds`); absent, the stays as written.
   */
  contracts?: readonly Contract[];
  payments: readonly Payment[];
  accounts: readonly Account[];
  statements: readonly Statement[];
  /** The documents of the stays with a readable folder, by id (R548): absent, none is known. */
  documents?: ReadonlyMap<string, StayDocuments>;
}

const due = (t: Tenancy): number => t.monthlyRent + t.monthlyForfait;

export function rentGrid(input: RentInput): RentGrid {
  const { apartment, today } = input;
  const label = input.label ?? annualitaOf(today, apartment.annualitaStart);
  const first = annualitaRange(label, apartment.annualitaStart).from.slice(0, 7) as YearMonth;
  const months = Array.from({ length: 12 }, (_, i) => addMonths(first, i));
  const current = today.slice(0, 7) as YearMonth;

  const tenants = new Map(input.tenants.filter((t) => t.deleted !== true).map((t) => [t.id, t]));
  // Oldest first: the stay of a month is the first present, the latest the last (as `rentMonths`).
  const written =
    input.contracts === undefined
      ? input.tenancies
      : withContractEnds([...input.tenancies], input.contracts);
  const stays = written
    .filter((t) => t.deleted !== true && t.apartmentId === apartment.id && tenants.has(t.tenantId))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const payments = input.payments.filter(
    (p) => p.deleted !== true && p.apartmentId === apartment.id,
  );
  // Confirmed rent by tenant and month, net and never below zero (as `rentMonths`).
  const net = new Map<string, number>();
  for (const p of payments) {
    if (!p.confirmed || p.kind !== 'canone') continue;
    const key = `${p.tenantId}\u0000${p.forMonth ?? p.date.slice(0, 7)}`;
    net.set(key, (net.get(key) ?? 0) + p.amount);
  }
  const paidFor = (tenantId: string, month: YearMonth): number =>
    Math.max(net.get(`${tenantId}\u0000${month}`) ?? 0, 0);
  const arrears = new Set(
    rentArrears({
      accounts: input.accounts.filter((a) => a.apartmentId === apartment.id),
      statements: [...input.statements],
      tenancies: stays,
      tenants: [...tenants.values()],
      payments,
    }).map((a) => `${a.tenantId}\u0000${a.month}`),
  );
  const deposits = new Map(
    depositChecks({ tenancies: stays, payments }).map((d) => [d.tenantId, d]),
  );

  const ids = [
    ...new Set(stays.filter((t) => months.some((m) => isPresent(t, m))).map((t) => t.tenantId)),
  ];
  const rows = ids.map((tenantId): RentRow => {
    const own = stays.filter((t) => t.tenantId === tenantId);
    const at = (month: YearMonth) => own.find((t) => isPresent(t, month));
    let collected = 0;
    const states = months.map((month): MonthState => {
      const stay = at(month);
      if (stay === undefined) return 'absent';
      const paid = paidFor(tenantId, month);
      if (month <= current) collected += paid;
      if (paid >= due(stay)) return 'paid';
      if (paid > 0) return 'partial';
      if (month > current) return 'not-due';
      if (arrears.has(`${tenantId}\u0000${month}`)) return 'unpaid';
      return month < current ? 'unchecked' : 'not-due';
    });
    // The stay of today's month only in the year of today: another year has its own latest stay.
    const latest =
      (months.includes(current) ? at(current) : undefined) ??
      own.filter((t) => months.some((m) => isPresent(t, m))).at(-1);
    const deposit = deposits.get(tenantId);
    const amount = deposit === undefined ? 0 : deposit.paid || (deposit.expected ?? 0);
    return {
      tenantId,
      name: tenants.get(tenantId)?.name ?? tenantId,
      ...(latest?.room === undefined ? {} : { room: latest.room }),
      monthly: cents(latest === undefined ? 0 : due(latest)),
      deposit: {
        status: deposit?.status ?? 'non-impostata',
        ...(amount === 0 ? {} : { amount: cents(amount) }),
        // R552 review: the papers are the tenant's in the apartment, over every stay (as the deposit).
        ...(deposit?.status === 'versata' &&
        own.some((t) => depositPapers(input.documents?.get(t.id)))
          ? { papers: true as const }
          : {}),
      },
      months: states,
      collected: cents(collected),
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.tenantId < b.tenantId ? -1 : 1));

  let expected = 0;
  const monthCounts = months.map((month, i) => {
    if (month > current) return null;
    let present = 0;
    let paid = 0;
    for (const row of rows) {
      const stay = stays.find((t) => t.tenantId === row.tenantId && isPresent(t, month));
      if (stay === undefined) continue;
      present += 1;
      expected += due(stay);
      if (row.months[i] === 'paid') paid += 1;
    }
    return { paid, present };
  });
  const upToNow = rows
    .map((r) =>
      r.months.filter(
        (s, i) => (months[i] ?? current) <= current && s !== 'absent' && s !== 'not-due',
      ),
    )
    .filter((states) => states.length > 0);
  const collected = rows.reduce((sum, r) => sum + r.collected, 0);
  return {
    label,
    months,
    current,
    rows,
    expected: cents(expected),
    collected: cents(collected),
    toReceive: cents(Math.max(expected - collected, 0)),
    deposits: {
      versate: rows.filter((r) => r.deposit.status === 'versata').length,
      of: rows.length,
      paid: cents(rows.reduce((sum, r) => sum + (deposits.get(r.tenantId)?.paid ?? 0), 0)),
    },
    monthCounts,
    regular: {
      n: upToNow.filter((states) => states.every((s) => s === 'paid')).length,
      of: upToNow.length,
    },
  };
}

/**
 * R549: the lease years «Affitti» offers, oldest first as the periods of «Bollette»: from the first
 * month of the first contract to the last month of the last, and today's, always there.
 */
export function rentYears(
  contracts: readonly { start: YearMonth; end: YearMonth }[],
  start: Apartment['annualitaStart'],
  today: ISODate,
): string[] {
  const labels = new Set([annualitaOf(today, start)]);
  const first = contracts.map((c) => c.start).sort()[0];
  const last = contracts
    .map((c) => c.end)
    .sort()
    .at(-1);
  if (first !== undefined && last !== undefined) {
    // The month as `rentGrid` places it: in the lease year of its last day.
    const end = annualitaOf(lastDayOfMonth(last), start);
    let label = annualitaOf(lastDayOfMonth(first), start);
    while (label <= end) {
      labels.add(label);
      label = annualitaOf(addDays(annualitaRange(label, start).to, 1), start);
    }
  }
  return [...labels].sort();
}

export type RentData =
  | { status: 'loaded'; grid: RentGrid; years?: string[] }
  /** As the Home (`HomeData`), plus `missing`: no live apartment with that id. */
  | { status: 'unreachable' | 'unreadable' | 'missing' };

/** What `rentGrid` reads besides the apartment, read once for every apartment (review M7). */
export async function rentRecords(
  store: Store,
): Promise<Omit<RentInput, 'apartment' | 'today' | 'label'>> {
  const [tenants, tenancies, contracts, payments, accounts, statements] = await Promise.all([
    loadAll(store, 'tenant', TenantSchema),
    loadAll(store, 'tenancy', TenancySchema),
    loadAll(store, 'contract', ContractSchema),
    loadAll(store, 'payment', PaymentSchema),
    loadAll(store, 'account', AccountSchema),
    loadAll(store, 'statement', StatementSchema),
  ]);
  return {
    tenants: tenants.records,
    tenancies: tenancies.records,
    contracts: contracts.records,
    payments: payments.records,
    accounts: accounts.records,
    statements: statements.records,
  };
}

/** Reads the records of the group for `rentGrid`. Any other failure throws. */
export async function loadRentData(
  store: Store,
  input: { apartmentId: string; today: string; label?: string },
): Promise<RentData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === input.apartmentId,
    );
    if (apartment === undefined) return { status: 'missing' };
    const records = await rentRecords(store);
    const today = isoDate(input.today);
    const contracts = (records.contracts ?? []).filter((c) => c.apartmentId === apartment.id);
    const years = rentYears(contracts, apartment.annualitaStart, today);
    const grid = rentGrid({
      apartment,
      today,
      // A year no longer offered (a contract changed): today's (R549).
      ...(input.label !== undefined && years.includes(input.label) ? { label: input.label } : {}),
      ...records,
      // Only here: the Home reads the records of every apartment and needs no folder (review M7).
      // A folder record that cannot be read leaves the outlined sign, never the tab (review R548).
      documents: await stayDocuments(
        store,
        apartment,
        records.tenancies.filter((t) => t.apartmentId === apartment.id),
      ).catch(() => undefined),
    });
    return { status: 'loaded', grid, years };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}
