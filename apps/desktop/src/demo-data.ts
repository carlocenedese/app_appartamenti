/**
 * Invented data of the browser, where there is no folder (plan 41 C, R433): one list of tenants for
 * each apartment and one day, so that «Affitti», «Bollette», «Conguaglio» and «Inquilini» tell the
 * same story. The names and the cases are those of the Figma screens.
 */
import {
  DEFAULT_IMU_TOLERANCE_BP,
  ExtractionResultSchema,
  MODULE_KINDS,
  MODULE_TITLES,
  TAX_DISCREPANCY_TOLERANCE,
  accountBalances,
  addMonths,
  excelFilePath,
  ownersFilePath,
  payableExpectedItems,
  scadenzario,
  taxTable,
  taxDebits,
  taxYearWarnings,
  withStartOfYear,
} from '@bollette/core';
import type { MovementRow } from './movements-data';
import type { RegistrationLine } from './registration-data';
import type { ReviewDoc } from './review-data';
import type { CondoData, CondoView } from './condo-data';
import type { ExcelData } from './excel-data';
import type { ModulesData } from './modules-data';
import type {
  Account,
  Apartment,
  BankTransaction,
  BillMatch,
  Cents,
  Contract,
  ISODate,
  ImuYear,
  Instalment,
  MovementClass,
  Note,
  Payable,
  Payment,
  Statement,
  TaxConfirmation,
  TaxEstimate,
  Tenancy,
  Tenant,
  Transfer,
  YearMonth,
} from '@bollette/core';
import { balancesView } from './balances-data';
import type { BalancesData } from './balances-data';
import type { BillsData, BillsList } from './bills-data';
import { imuYearsView, payableRows } from './payables-data';
import type { PayablesData } from './payables-data';
import { rentGrid } from './rent-data';
import type { RentData } from './rent-data';
import type { PeriodChoice, SettlementData, SettlementView, TenantRow } from './settlement-data';
import type { SettingsData } from './settings-data';
import { taxYears, taxesView } from './taxes-data';
import type { TaxesData } from './taxes-data';
import { tenantPage } from './tenant-data';
import type { TenantPageData } from './tenant-data';
import { tenantsView } from './tenants-data';
import type { TenantsData } from './tenants-data';

/** The day of the invented data: the bills and the rents are written for it. */
export const DEMO_TODAY = '2026-11-24' as ISODate;
const MONTH = DEMO_TODAY.slice(0, 7) as YearMonth;
/** The months the invented bills and rents cover. */
const BILLED: YearMonth[] = ['2026-10' as YearMonth, MONTH];
const FORFAIT = 3000;
const DEPOSIT = 50000;

interface Person {
  id: string;
  name: string;
  room: string;
  from: string;
  to?: string;
  rent: number;
  /** The day the deposit was paid, and the day it was given back. */
  deposit?: string;
  returned?: string;
  notes?: number;
}

interface Flat {
  id: string;
  name: string;
  /** The settlement periods, oldest first; the last is the one in course. */
  periods: PeriodChoice[];
  contract: { start: string; end: string };
  people: Person[];
  /** A takeover: who leaves, who comes in. */
  takeovers: [out: string, into: string][];
}

const annual = (label: string, from: string, to: string): PeriodChoice =>
  ({ label, from, to, settlement: 'annuale' }) as PeriodChoice;

const FLATS: Flat[] = [
  {
    id: 'demo-1',
    name: 'Via dei Tigli 4',
    periods: [annual('2025-26', '2025-10', '2026-09'), annual('2026-27', '2026-10', '2027-09')],
    contract: { start: '2025-10', end: '2027-09' },
    people: [
      {
        id: 't1',
        name: 'Marco T.',
        room: 'camera 1',
        from: '2025-10',
        rent: 45000,
        deposit: '2025-09-22',
      },
      {
        id: 't2',
        name: 'Sofia B.',
        room: 'camera 2',
        from: '2025-10',
        rent: 45000,
        deposit: '2025-09-20',
        notes: 1,
      },
      {
        id: 't7',
        name: 'Paolo R.',
        room: 'camera 3',
        from: '2025-10',
        to: '2025-11',
        rent: 43000,
        deposit: '2025-09-15',
        returned: '2025-12-10',
      },
      {
        id: 't3',
        name: 'Luca P.',
        room: 'camera 3',
        from: '2025-12',
        rent: 43000,
        deposit: '2025-11-25',
        notes: 2,
      },
      {
        id: 't4',
        name: 'Anna V.',
        room: 'camera 4',
        from: '2025-10',
        to: '2026-12',
        rent: 45000,
        deposit: '2025-09-21',
        notes: 3,
      },
      { id: 't6', name: 'Chiara M.', room: 'camera 4', from: '2027-01', rent: 45000 },
      {
        id: 't5',
        name: 'Irene C.',
        room: 'camera 5',
        from: '2025-10',
        rent: 47000,
        deposit: '2025-09-18',
      },
    ],
    takeovers: [
      ['t7', 't3'],
      ['t4', 't6'],
    ],
  },
  {
    id: 'demo-2',
    name: 'Corte degli Olmi 2',
    periods: [
      {
        label: '2024-29',
        from: '2024-04',
        to: '2029-03',
        settlement: 'intero-contratto',
      } as PeriodChoice,
    ],
    contract: { start: '2024-04', end: '2029-03' },
    people: [
      {
        id: 'u1',
        name: 'Giulia R.',
        room: 'camera 1',
        from: '2024-04',
        rent: 40000,
        deposit: '2024-03-20',
      },
      {
        id: 'u2',
        name: 'Tommaso F.',
        room: 'camera 2',
        from: '2024-04',
        rent: 37000,
        deposit: '2024-03-21',
      },
      {
        id: 'u3',
        name: 'Chiara L.',
        room: 'camera 3',
        from: '2024-04',
        rent: 37000,
        deposit: '2024-03-22',
      },
      {
        id: 'u4',
        name: 'Davide M.',
        room: 'camera 4',
        from: '2024-04',
        rent: 37000,
        deposit: '2024-03-25',
      },
    ],
    takeovers: [],
  },
  {
    id: 'demo-3',
    name: 'Vicolo del Pozzo 7',
    periods: [annual('2026-27', '2026-10', '2027-09')],
    contract: { start: '2026-10', end: '2027-09' },
    people: [
      {
        id: 'v1',
        name: 'Elisa N.',
        room: 'camera 1',
        from: '2026-10',
        rent: 42000,
        deposit: '2026-09-18',
      },
      {
        id: 'v2',
        name: 'Pietro S.',
        room: 'camera 2',
        from: '2026-10',
        rent: 42000,
        deposit: '2026-09-19',
      },
      {
        id: 'v3',
        name: 'Marta G.',
        room: 'camera 3',
        from: '2026-10',
        rent: 40000,
        deposit: '2026-09-22',
      },
      {
        id: 'v4',
        name: 'Dario P.',
        room: 'camera 4',
        from: '2026-10',
        rent: 40000,
        deposit: '2026-09-24',
      },
    ],
    takeovers: [],
  },
];

const flat = (apartmentId: string): Flat | undefined => FLATS.find((f) => f.id === apartmentId);
const currentPeriod = (f: Flat): PeriodChoice => f.periods.at(-1) as PeriodChoice;
/** Every month from `from` to `to`, both in. */
const monthsUpTo = (from: string, to: YearMonth): YearMonth[] => {
  const list: YearMonth[] = [];
  for (let m = from as YearMonth; m <= to; m = addMonths(m, 1)) list.push(m);
  return list;
};
/** In `m` and with its rent paid: everyone, but the first of the list has not paid the last yet. */
const hasPaid = (f: Flat, p: Person, m: YearMonth): boolean =>
  p.from <= m && (p.to ?? m) >= m && !(p === f.people[0] && m === MONTH);

/** The apartments of the invented data, for the frame. */
export const DEMO_APARTMENTS = FLATS.map(({ id, name }) => ({ id, name }));
/** The settlement periods of an invented apartment, oldest first. */
export const demoPeriods = (apartmentId: string): PeriodChoice[] =>
  flat(apartmentId)?.periods ?? [];
const c = (n: number): Cents => n as Cents;
const record = { v: 1 as const, rev: 1 };

/** The records of an apartment, as the folder would hold them. */
function records(f: Flat): {
  tenants: Tenant[];
  tenancies: Tenancy[];
  contracts: Contract[];
  payments: Payment[];
  notes: Note[];
} {
  const tenancyOf = (id: string): string => `n-${id}`;
  const pay = (id: string, tenantId: string, date: string, amount: number, more: object): Payment =>
    ({
      ...record,
      id,
      apartmentId: f.id,
      tenantId,
      date,
      amount,
      confirmed: true,
      source: 'csv',
      ...more,
    }) as Payment;
  return {
    tenants: f.people.map((p) => ({ ...record, id: p.id, name: p.name }) as Tenant),
    tenancies: f.people.map(
      (p) =>
        ({
          ...record,
          id: tenancyOf(p.id),
          apartmentId: f.id,
          tenantId: p.id,
          room: p.room,
          from: p.from,
          ...(p.to === undefined ? {} : { to: p.to }),
          monthlyRent: p.rent,
          monthlyForfait: FORFAIT,
          expectedDeposit: DEPOSIT,
        }) as Tenancy,
    ),
    contracts: [
      {
        ...record,
        id: `c-${f.id}`,
        apartmentId: f.id,
        type: '1+1',
        start: f.contract.start,
        end: f.contract.end,
        settlement: currentPeriod(f).settlement,
        tenancyIds: f.people.map((p) => tenancyOf(p.id)),
        takeovers: f.takeovers.map(([out, into]) => ({
          month: f.people.find((p) => p.id === into)?.from,
          outTenancyId: tenancyOf(out),
          inTenancyId: tenancyOf(into),
        })),
      } as Contract,
    ],
    payments: [
      ...f.people.flatMap((p) => [
        ...(p.deposit === undefined
          ? []
          : [pay(`d-${p.id}`, p.id, p.deposit, DEPOSIT, { kind: 'caparra' })]),
        ...(p.returned === undefined
          ? []
          : [pay(`r-${p.id}`, p.id, p.returned, -DEPOSIT, { kind: 'caparra' })]),
      ]),
      // The rents of every month up to the day of the data.
      ...f.people.flatMap((p) =>
        monthsUpTo(p.from, MONTH)
          .filter((m) => hasPaid(f, p, m))
          .map((m) =>
            pay(`a-${p.id}-${m}`, p.id, `${m}-03`, p.rent + FORFAIT, {
              kind: 'canone',
              forMonth: m,
            }),
          ),
      ),
    ],
    notes: f.people.flatMap((p) =>
      Array.from(
        { length: p.notes ?? 0 },
        (_, n) =>
          ({
            ...record,
            id: `note-${p.id}-${String(n)}`,
            targetType: 'tenancy',
            targetId: tenancyOf(p.id),
            text: 'Nota',
            profileId: 'u-1',
            at: '2026-11-01T10:00:00.000Z',
          }) as Note,
      ),
    ),
  };
}

/** Invented rents of screen 06: November in course, October covered by a statement. */
export function demoRent(apartmentId: string): RentData {
  const f = flat(apartmentId);
  if (f === undefined) return { status: 'missing' };
  const { tenants, tenancies, payments } = records(f);
  const grid = rentGrid({
    apartment: { ...record, id: f.id, annualitaStart: { month: 10, day: 1 } } as Apartment,
    today: DEMO_TODAY,
    tenants,
    tenancies,
    payments,
    accounts: [{ ...record, id: 'acc', apartmentId: f.id } as Account],
    statements: [
      { ...record, id: 's', accountId: 'acc', from: '2026-10-01', to: '2026-11-20' } as Statement,
    ],
  });
  return { status: 'loaded', grid };
}

/** Invented tenants of screen 09, through `tenantsView` as inside the app. */
export function demoTenants(apartmentId: string, periodLabel?: string): TenantsData {
  const f = flat(apartmentId);
  if (f === undefined) return { status: 'missing' };
  const period = f.periods.find((p) => p.label === periodLabel) ?? currentPeriod(f);
  return {
    status: 'loaded',
    periods: f.periods,
    view: tenantsView({
      apartmentId: f.id,
      period,
      month: MONTH,
      today: DEMO_TODAY,
      ...records(f),
    }),
  };
}

/** Invented page of a tenant (screen 10), through `tenantPage` as inside the app. */
export function demoTenant(apartmentId: string, tenantId: string): TenantPageData {
  const f = flat(apartmentId);
  if (f === undefined) return { status: 'missing' };
  const settlements = f.periods.flatMap((p) => {
    const data = demoSettlement(f.id, p.label);
    return data.status === 'loaded' ? [data.view] : [];
  });
  const leaving = f.people.find((p) => p.id === tenantId);
  const owed = settlements
    .flatMap((view) => view.rows.filter((r) => r.tenantId === tenantId))
    .reduce((sum, r) => sum + r.remaining, 0);
  const page = tenantPage({
    apartment: {
      ...record,
      id: f.id,
      name: f.name,
      annualitaStart: { month: 10, day: 1 },
    } as Apartment,
    tenantId,
    today: DEMO_TODAY,
    periods: f.periods,
    ...records(f),
    accounts: [{ ...record, id: 'acc', apartmentId: f.id } as Account],
    statements: [
      { ...record, id: 's', accountId: 'acc', from: '2026-10-01', to: '2026-11-20' } as Statement,
    ],
    settlements,
    // What goes back to who leaves: the folder is not there to compute it, so the deposit less
    // what the settlements leave, without interest.
    ...(leaving?.to !== undefined && leaving.deposit !== undefined && leaving.returned === undefined
      ? { exitTotal: c(DEPOSIT - owed) }
      : {}),
  });
  return page === undefined ? { status: 'missing' } : { status: 'loaded', page };
}

/** A period still open, from the invented bills: each tenant its share of what counts so far. */
function provisional(f: Flat, period: PeriodChoice): SettlementView {
  const bills = billsOf(f);
  const counted = bills.rows.filter((r) => r.state === 'paid' || r.state === 'different');
  const present = f.people
    .map((p) => ({ p, months: BILLED.filter((m) => p.from <= m && (p.to ?? m) >= m).length }))
    .filter((x) => x.months > 0);
  const all = present.reduce((t, x) => t + x.months, 0);
  let left = bills.counted.amount as number;
  const rows = present.map(({ p, months }, i): TenantRow => {
    // The last one takes what the rounding leaves.
    const costs =
      i === present.length - 1 ? left : Math.round((bills.counted.amount * months) / all);
    left -= costs;
    // The flat charge is the one collected with the rents (as the core counts it).
    const forfait = BILLED.filter((m) => hasPaid(f, p, m)).length * FORFAIT;
    const due = costs - forfait;
    return {
      tenantId: p.id,
      name: p.name,
      months,
      costs: c(costs),
      forfait: c(forfait),
      due: c(due),
      remaining: c(due),
      state: due > 0 ? 'da-pagare' : due < 0 ? 'da-restituire' : 'saldato',
    };
  });
  const side = (list: TenantRow[]): { amount: Cents; names: string[] } => ({
    amount: c(Math.abs(list.reduce((t, r) => t + r.remaining, 0))),
    names: list.map((r) => r.name),
  });
  const forfait = rows.reduce((t, r) => t + r.forfait, 0);
  const kinds = [...new Set(counted.map((r) => r.category))];
  return {
    label: period.label,
    from: period.from,
    to: period.to,
    step: { state: 'provisional' },
    costs: bills.counted.amount,
    forfait: c(forfait),
    difference: c(bills.counted.amount - forfait),
    items: counted.length,
    pending: bills.waiting.count,
    unassigned: c(0),
    toReceive: side(rows.filter((r) => r.remaining > 0)),
    toReturn: { ...side(rows.filter((r) => r.remaining < 0)), deposit: [] },
    rows,
    categories: kinds.map((category) => {
      const own = counted.filter((r) => r.category === category);
      return { category, amount: c(own.reduce((t, r) => t + r.amount, 0)), count: own.length };
    }),
    bills: bills.rows.length,
    // The rents collected: the flat charge left out, as in «Affitti».
    rentsCollected: c(
      present.reduce((t, { p }) => t + BILLED.filter((m) => hasPaid(f, p, m)).length * p.rent, 0),
    ),
  } as SettlementView;
}

/**
 * Invented settlement of screen 08. The year closed of the first apartment is the one of the Figma
 * (sent, two tenants still to settle, one to be given back with the deposit); a period still open
 * comes from the invented bills.
 */
export function demoSettlement(apartmentId: string, periodLabel?: string): SettlementData {
  const f = flat(apartmentId);
  if (f === undefined) return { status: 'missing' };
  const period = f.periods.find((p) => p.label === periodLabel) ?? (f.periods[0] as PeriodChoice);
  const loaded = (view: SettlementView): SettlementData =>
    ({ status: 'loaded', apartmentName: f.name, periods: f.periods, view }) as SettlementData;
  // Only that year of that apartment is closed: its rows are written for its tenants.
  if (f.id !== 'demo-1' || period.label !== '2025-26') return loaded(provisional(f, period));
  const row = (
    tenantId: string,
    months: number,
    costs: number,
    paid: number | undefined,
    state: TenantRow['state'],
    marked = 0,
  ): TenantRow => {
    const forfait = months * FORFAIT;
    return {
      tenantId,
      name: f.people.find((p) => p.id === tenantId)?.name ?? '',
      months,
      costs: c(costs),
      forfait: c(forfait),
      due: c(costs - forfait),
      ...(paid === undefined ? {} : { paid: c(paid) }),
      remaining: c(costs - forfait - (paid ?? 0)),
      state,
      ...(state === 'saldato' || state === 'deposit'
        ? {}
        : {
            settle: {
              main: c(costs - forfait - marked),
              supplementary: c(0),
              ...(marked === 0 ? {} : { marked: c(marked) }),
            },
          }),
    };
  };
  const rows = [
    row('t1', 12, 41860, undefined, 'da-pagare'),
    // A partial mark of 100,00 already made (#29).
    row('t2', 12, 40215, 2000, 'parziale', 10000),
    row('t7', 2, 6200, 200, 'saldato'),
    row('t3', 10, 30000, undefined, 'saldato'),
    row('t4', 12, 30540, undefined, 'deposit'),
    row('t5', 12, 44685, 8685, 'saldato'),
  ];
  return loaded({
    label: period.label,
    from: period.from,
    to: period.to,
    step: { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 3 },
    costs: c(193500),
    forfait: c(180000),
    difference: c(13500),
    items: 31,
    pending: 0,
    bills: 31,
    unassigned: c(0),
    toReceive: { amount: c(8075), names: ['Marco T.', 'Sofia B.'] },
    toReturn: { amount: c(5460), names: ['Anna V.'], deposit: ['Anna V.'] },
    rows,
    categories: [
      { category: 'elettricita', amount: c(61240), count: 6 },
      { category: 'gas', amount: c(56020), count: 6 },
      { category: 'acqua', amount: c(21460), count: 4 },
      { category: 'internet', amount: c(33480), count: 12 },
      { category: 'tari', amount: c(21300), count: 3 },
    ],
    // Rent of each tenant for the months of the row, the flat charge left out.
    rentsCollected: c(
      rows.reduce(
        (t, r) => t + r.months * (f.people.find((p) => p.id === r.tenantId)?.rent ?? 0),
        0,
      ),
    ),
  } as SettlementView);
}

/** Invented bills of screen 07: the same documents in every apartment, in its period in course. */
export function demoBills(apartmentId: string): BillsData {
  const f = flat(apartmentId);
  return f === undefined
    ? { status: 'missing' }
    : { status: 'loaded', list: billsOf(f), periods: [] };
}

function billsOf(f: Flat): BillsList {
  const period = currentPeriod(f);
  const row = (r: Partial<BillsList['rows'][number]> & Pick<BillsList['rows'][number], 'id'>) =>
    ({
      itemType: 'bill',
      category: 'elettricita',
      from: '2026-10',
      to: '2026-10',
      amount: 0,
      debitDates: [],
      state: 'paid',
      ...r,
    }) as BillsList['rows'][number];
  const rows = [
    row({
      id: '1',
      category: 'internet',
      supplier: 'Rete Fibra Uno',
      number: 'RF-11-2611',
      from: '2026-11' as YearMonth,
      to: '2026-11' as YearMonth,
      amount: 2790 as Cents,
      dueDate: '2026-12-12' as ISODate,
      state: 'waiting',
    }),
    row({
      id: '2',
      supplier: 'Elettra Energia',
      number: '2026/97120',
      to: '2026-11' as YearMonth,
      amount: 14280 as Cents,
      dueDate: '2026-12-10' as ISODate,
      state: 'waiting',
    }),
    row({
      id: '3',
      itemType: 'instalment',
      category: 'tari',
      instalment: { index: 3, count: 3, esercizio: '2026' },
      from: '2026-09' as YearMonth,
      to: '2026-12' as YearMonth,
      amount: 10052 as Cents,
      debitDates: ['2026-11-16' as ISODate],
    }),
    row({
      id: '4',
      category: 'gas',
      supplier: 'Gasnova',
      number: '2026-10-4471',
      amount: 3840 as Cents,
      debitDates: ['2026-11-18' as ISODate],
    }),
    row({
      id: '5',
      category: 'internet',
      supplier: 'Rete Fibra Uno',
      number: 'RF-10-2611',
      amount: 2790 as Cents,
      debited: 2990 as Cents,
      debitDates: ['2026-11-12' as ISODate],
      state: 'different',
    }),
    row({
      id: '6',
      supplier: 'Elettra Energia',
      number: '2026/88120',
      from: '2026-09' as YearMonth,
      amount: 6678 as Cents,
      debitDates: ['2026-10-28' as ISODate],
    }),
    row({
      id: '7',
      itemType: 'instalment',
      category: 'condominio',
      instalment: { index: 1, count: 3, esercizio: '2026-27' },
      to: '2027-01' as YearMonth,
      amount: 36200 as Cents,
      debitDates: ['2026-10-10' as ISODate],
    }),
  ];
  const sum = (pick: (r: BillsList['rows'][number]) => boolean) => {
    const chosen = rows.filter(pick);
    return { amount: chosen.reduce((t, r) => t + r.amount, 0) as Cents, count: chosen.length };
  };
  return {
    label: period.label,
    from: period.from,
    to: period.to,
    rows,
    total: sum(() => true),
    counted: sum((r) => r.state === 'paid' || r.state === 'different'),
    waiting: sum((r) => r.state === 'waiting'),
  };
}

// Who each apartment is in the name of, and its IMU rate.
const OWNERS: Record<string, [string, number]> = {
  'demo-1': ['Elena', 41200],
  'demo-2': ['Elena', 38800],
  'demo-3': ['Paolo', 29800],
};
/** The `locatore` of an invented apartment: one source for the Home and the payables. */
export const demoOwner = (apartmentId: string): string => OWNERS[apartmentId]?.[0] ?? '';

/**
 * «Scadenze e pagamenti» (15): the list of the core on invented records. It tells what the Home
 * says (one late item, of «Vicolo del Pozzo 7») and what «Bollette» shows (the instalments
 * already debited, same day and amount).
 */
export function demoPayables(): PayablesData {
  const r = payableRecords();
  const { items } = scadenzario({
    today: DEMO_TODAY,
    ...r,
    contracts: [],
    statementPeriods: FLATS.map((f) => ({
      apartmentId: f.id,
      from: '2026-01-01' as ISODate,
      to: DEMO_TODAY,
    })),
  });
  return {
    status: 'loaded',
    rows: payableRows({
      items,
      apartments: r.apartments,
      instalments: r.instalments,
      payables: r.payables,
    }),
    apartments: [...DEMO_APARTMENTS].sort((a, b) => a.name.localeCompare(b.name, 'it')),
    imuYears: imuYearsView(r.imuYears),
    // The F24s of the fixed data are on their rate, but one that waits for the second (#58).
    f24s:
      FLATS[0] === undefined
        ? []
        : [
            {
              transactionId: 'tx-imu-attesa',
              date: '2026-11-20' as ISODate,
              amount: (OWNERS[FLATS[0].id]?.[1] ?? 0) as Cents,
              apartmentId: FLATS[0].id,
              description: 'PAGAMENTO F24',
              suggested: { f24Group: FLATS[0].id, year: '2026', rateIndex: 2 },
            },
          ],
  };
}

/** The records behind the payables: of the fixed data, and of the trial folder (plan 45). */
function payableRecords() {
  const ids = FLATS.map((f) => f.id);
  const apartments = FLATS.map((f) => ({
    ...record,
    id: f.id,
    name: f.name,
    locatore: demoOwner(f.id),
  })) as Apartment[];
  const rate = (id: string): number => OWNERS[id]?.[1] ?? 0;
  // The first rate of the IMU was paid in June, each apartment with its own F24.
  const imuYears = ids.map((id) => ({
    ...record,
    id: `imu-${id}-2026`,
    apartmentId: id,
    year: '2026',
    f24Group: id,
    rates: [
      { index: 1, expected: rate(id), dueDate: '2026-06-16' },
      { index: 2, expected: rate(id), dueDate: '2026-12-16' },
    ],
  })) as ImuYear[];
  const transactions = ids.map((id) => ({
    ...record,
    id: `tx-imu-${id}`,
    // As the trial folder completes them: «Tasse e stime» lists the debit by them (plan 53).
    apartmentId: id,
    description: 'PAGAMENTO F24',
    date: '2026-06-16',
    amount: -rate(id),
  })) as BankTransaction[];
  const classes = ids.map((id) => ({
    ...record,
    id: `mc-tx-imu-${id}`,
    transactionId: `tx-imu-${id}`,
    kind: 'tasse',
    f24: true,
    apartmentId: id,
    imu: { f24Group: id, year: '2026', rateIndex: 1 },
  })) as MovementClass[];
  // As in `billsOf`: the last TARI notice of 2026 and the first condominium rate are debited.
  const instalment = (
    id: string,
    kind: 'condominio' | 'tari',
    rateIndex: number,
    dueDate: string,
    rata: number,
  ) =>
    ({
      ...record,
      id: `${kind}-${id}-${String(rateIndex)}`,
      apartmentId: id,
      kind,
      esercizio: kind === 'tari' ? '2026' : '2026-27',
      rateIndex,
      rateCount: 3,
      dueDate,
      rata,
      quotaProprieta: 0,
      conguaglioPrec: 0,
    }) as Instalment;
  const instalments = ids.flatMap((id) => [
    instalment(id, 'tari', 3, '2026-11-16', 10052),
    instalment(id, 'condominio', 1, '2026-10-10', 36200),
    instalment(id, 'condominio', 2, '2027-02-10', 36200),
    instalment(id, 'condominio', 3, '2027-06-10', 36200),
  ]);
  const matches = instalments
    .filter((i) => i.dueDate < DEMO_TODAY)
    .map((i) => ({
      ...record,
      id: `m-${i.id}`,
      itemType: 'instalment',
      itemId: i.id,
      transactionId: `tx-${i.id}`,
      transactionDate: i.dueDate,
      amount: i.rata,
      part: 'amount',
      confirmed: true,
      by: 'auto',
    })) as BillMatch[];
  const payables = [
    // The registration of the takeover, not paid: the late item of the Home.
    {
      id: 'scad-1',
      apartmentId: 'demo-3',
      kind: 'registro',
      dueDate: '2026-10-30',
      expected: 6700,
    },
    // An amount still to type, of an item that comes back every year.
    { id: 'scad-2', apartmentId: 'demo-2', kind: 'f24', dueDate: '2027-01-31', repeatYearly: true },
  ].map((p) => ({ ...record, ...p })) as Payable[];
  return { apartments, imuYears, classes, transactions, instalments, matches, payables };
}

/** The account of an invented apartment: one each. */
export const demoAccountId = (apartmentId: string): string => `acc-${apartmentId}`;
/**
 * Whose account paid an instalment of another apartment (plan 46): the first paid two of the
 * second, still to give back, and one of the third, given back since.
 */
const PAID_BY: Record<string, string> = {
  'tari-demo-2-3': 'demo-1',
  'condominio-demo-2-1': 'demo-1',
  'condominio-demo-3-1': 'demo-1',
};

/** The debits of the instalments the records give as paid, each on the account that paid it. */
export function demoDebits(): BankTransaction[] {
  const { instalments, matches } = payableRecords();
  return matches.map((m) => {
    const item = instalments.find((i) => i.id === m.itemId);
    const apartmentId = PAID_BY[m.itemId] ?? item?.apartmentId ?? '';
    return {
      ...record,
      id: m.transactionId,
      apartmentId,
      accountId: demoAccountId(apartmentId),
      date: m.transactionDate,
      amount: -m.amount,
      description: item?.kind === 'tari' ? 'ADDEBITO TARI' : 'ADDEBITO CONDOMINIO',
    } as BankTransaction;
  });
}

/** The accounts of the invented apartments, each with an invented IBAN (fixtures/README.md). */
export const demoAccounts = (): Account[] =>
  FLATS.map((f, n) => ({
    ...record,
    id: demoAccountId(f.id),
    apartmentId: f.id,
    label: 'Conto',
    bankProfileId: 'bp-prova',
    iban: [
      'IT52A9999999999000000000001',
      'IT29B9999999999000000000002',
      'IT85X0542811101000000000301',
    ][n],
  })) as Account[];

/**
 * A transfer to confirm (plan 47): the second apartment sends 100 euro to the account of the
 * first. Only the outgoing side is in a statement, so nothing changes on the account of the first.
 */
export const DEMO_GIRO = {
  ...record,
  id: 'tx-giro',
  apartmentId: 'demo-2',
  accountId: demoAccountId('demo-2'),
  date: '2026-11-23',
  amount: -10000,
  description: 'GIROCONTO',
  counterparty: { name: 'Conto Via dei Tigli 4', iban: 'IT52A9999999999000000000001' },
} as BankTransaction;

/**
 * An outgoing to classify (plan 48): the account of the first apartment paid an invented firm.
 * Classified for the third apartment, it opens their pair in «Saldo tra conti».
 */
export const DEMO_EXPENSE = {
  ...record,
  id: 'tx-idraulico',
  apartmentId: 'demo-1',
  accountId: demoAccountId('demo-1'),
  date: '2026-11-18',
  amount: -12000,
  description: 'BONIFICO TERMOIDRAULICA ALFA',
  counterparty: { name: 'Termoidraulica Alfa' },
} as BankTransaction;

/** What the third apartment gave back to the first, recorded by hand. */
const demoTransfers = (): Transfer[] =>
  [
    {
      ...record,
      id: 'tr-demo-1',
      fromAccountId: demoAccountId('demo-3'),
      toAccountId: demoAccountId('demo-1'),
      amount: 36200,
      date: '2026-10-20',
      purpose: 'saldo',
      source: 'manual',
    },
  ] as Transfer[];

/**
 * «Saldo tra conti» of the invented data: the balance the core computes (`accountBalances`) on
 * the same records the trial folder holds.
 */
export function demoBalances(): BalancesData {
  const r = payableRecords();
  const records = {
    accounts: demoAccounts(),
    bills: [],
    instalments: r.instalments,
    transfers: demoTransfers(),
    classes: r.classes,
    imuYears: r.imuYears,
  };
  return {
    status: 'loaded',
    ...balancesView({
      ...records,
      apartments: r.apartments,
      balances: accountBalances({
        ...records,
        matches: r.matches,
        unverified: [],
        transactions: [...r.transactions, ...demoDebits()],
      }),
    }),
  };
}

/**
 * The start-of-year estimates of 2026 (plan 49), in euro for each apartment and voce, chosen so
 * that the states the core can give show: the IMU in line, the TARI of the first taxpayer a
 * difference confirmed with a note, the one of the second a discrepancy.
 */
const ESTIMATES: Record<string, Record<string, number>> = {
  'demo-1': { cedolare: 2160, imu: 800, registro: 67, tari: 100, condominio: 280 },
  'demo-2': { cedolare: 1440, imu: 800, registro: 0, tari: 100, condominio: 280 },
  'demo-3': { cedolare: 1800, imu: 596, registro: 67, tari: 90, condominio: 280 },
};
const taxRecords = (): { estimates: TaxEstimate[]; confirmations: TaxConfirmation[] } => ({
  estimates: Object.entries(ESTIMATES).flatMap(([apartmentId, voci]) =>
    Object.entries(voci).map(([voce, euro]) => ({
      ...record,
      id: `tax-${apartmentId}-2026-${voce}`,
      apartmentId,
      year: '2026',
      voce,
      amount: euro * 100,
    })),
  ) as TaxEstimate[],
  confirmations: [
    {
      ...record,
      id: 'taxc-demo-1-2026-tari',
      apartmentId: 'demo-1',
      year: '2026',
      voce: 'tari',
      difference: 104,
      note: 'Conguaglio dell’avviso di novembre.',
    },
  ] as TaxConfirmation[],
});

/**
 * «Tasse e stime» of the invented data: the tables the core computes (`taxTable`) on the same
 * records the trial folder holds.
 */
export function demoTaxes(year = DEMO_TODAY.slice(0, 4)): TaxesData {
  const r = payableRecords();
  const tax = taxRecords();
  const transactions = [...r.transactions, ...demoDebits()];
  const expectedItems = payableExpectedItems({
    payables: r.payables,
    transactions,
    classes: r.classes,
  });
  return {
    status: 'loaded',
    year,
    thisYear: DEMO_TODAY.slice(0, 4),
    years: taxYears(DEMO_TODAY.slice(0, 4), [
      year,
      ...tax.estimates.map((e) => e.year),
      ...r.imuYears.map((y) => y.year),
    ]),
    tables: taxesView({
      tables: withStartOfYear(
        taxTable({
          year,
          tolerance: TAX_DISCREPANCY_TOLERANCE,
          apartments: r.apartments,
          estimates: tax.estimates,
          imuYears: r.imuYears,
          classes: r.classes,
          transactions,
          instalments: r.instalments,
          matches: r.matches,
          taxPayments: [],
          contracts: FLATS.flatMap((f) => records(f).contracts),
          rentYears: [],
          expectedItems,
          confirmations: tax.confirmations,
        }),
        taxYearWarnings({
          today: DEMO_TODAY,
          apartments: r.apartments,
          estimates: tax.estimates,
        }),
      ).map((table) => ({
        ...table,
        debits: taxDebits({
          year,
          apartmentIds: table.apartmentIds,
          classes: r.classes,
          transactions,
          taxPayments: [],
          expectedItems,
        }),
      })),
      apartments: DEMO_APARTMENTS,
      year,
      estimates: tax.estimates,
      // No journal here: the condominio estimates are the invented copies from 2025 (#52).
      sources: new Map(
        tax.estimates.map((e) => [e.id, e.voce === 'condominio' ? 'copied' : 'typed'] as const),
      ),
    }),
  };
}

/**
 * Every invented record by kind, as the fixed data use them (casts, not checked): the trial folder
 * completes them and checks each with its schema (trial-folder.ts).
 */
export function demoRecords(): Record<string, { id: string }[]> {
  const p = payableRecords();
  const flats = FLATS.map(records);
  return {
    apartment: p.apartments,
    tenant: flats.flatMap((r) => r.tenants),
    tenancy: flats.flatMap((r) => r.tenancies),
    contract: flats.flatMap((r) => r.contracts),
    payment: flats.flatMap((r) => r.payments),
    note: flats.flatMap((r) => r.notes),
    imuYear: p.imuYears,
    transaction: p.transactions,
    movementClass: p.classes,
    instalment: p.instalments,
    match: p.matches,
    payable: p.payables,
    transfer: demoTransfers(),
    taxEstimate: taxRecords().estimates,
    taxConfirmation: taxRecords().confirmations,
  };
}

/** «Impostazioni» (18): the group and the people of the Figma screens; no number typed yet. */
export function demoSettings(): SettingsData {
  return {
    status: 'loaded',
    groupName: 'Gruppo di prova',
    people: [
      { id: 'u-1', name: 'Elena', you: true, lastAt: '2026-11-24T08:00:00.000Z' },
      { id: 'u-2', name: 'Paolo', you: false, lastAt: '2026-11-23T17:10:00.000Z' },
    ],
    imuTolerance: { bp: DEFAULT_IMU_TOLERANCE_BP, isDefault: true },
    thresholds: [
      { name: 'Tutti gli appartamenti' },
      ...DEMO_APARTMENTS.map(({ id, name }) => ({ apartmentId: id, name })),
    ],
    rates: [],
    rules: [],
  };
}

/** «Excel» with the fixed data: the files of the period of «Conguaglio», none made. */
export function demoExcel(apartmentId: string, periodLabel?: string): ExcelData {
  const data = demoSettlement(apartmentId, periodLabel);
  if (data.status === 'period-refused') return { status: 'not-computable' };
  if (data.status !== 'loaded') return { status: data.status };
  const period = { label: data.view.label };
  const apartment = { name: data.apartmentName };
  return {
    status: 'loaded',
    view: {
      apartmentId,
      label: period.label,
      periods: data.periods,
      files: [
        { owners: false, path: excelFilePath(apartment, period), exists: false },
        { owners: true, path: ownersFilePath(apartment, period), exists: false },
      ],
    },
  };
}

/** «Moduli» with the fixed data: the forms, and no stay to write one for. */
export function demoModules(apartmentId: string): ModulesData {
  return {
    status: 'loaded',
    view: {
      apartmentId,
      stays: [],
      forms: MODULE_KINDS.map((kind) => ({ kind, title: MODULE_TITLES[kind] })),
      templates: {},
    },
  };
}

/** «Condominio» with the fixed data: the figures of the Figma screen 11. */
export function demoCondo(apartmentId: string): CondoData {
  const rate = (
    index: number,
    from: string,
    to: string,
    dueDate: string,
    amounts: [number, number, number],
    status: CondoView['rates'][number]['status'],
  ): CondoView['rates'][number] =>
    ({
      index,
      extraordinary: false,
      from,
      to,
      dueDate,
      rata: amounts[0],
      owner: amounts[1],
      previous: amounts[2],
      expected: amounts[0] + amounts[2],
      status,
    }) as CondoView['rates'][number];
  return {
    status: 'loaded',
    view: {
      apartmentId,
      esercizi: ['2026-27'],
      esercizio: '2026-27',
      range: { from: '2026-05-01', to: '2027-04-30' },
      document: { kind: 'preventivo', total: 124000, tenants: 96000, owner: 28000, lines: [] },
      hasConsuntivo: false,
      rates: [
        rate(1, '2026-05', '2026-08', '2026-07-10', [41333, 9333, 4800], 'pagata'),
        rate(2, '2026-09', '2026-12', '2026-10-10', [41333, 9333, 0], 'pagata'),
        rate(3, '2027-01', '2027-04', '2027-02-10', [41334, 9334, 0], 'in-programma'),
      ],
      totals: { rata: 124000, owner: 28000, previous: 4800, expected: 128800 },
      administrators: [{ id: 'amm-1', name: 'Studio Ferri', others: [] }],
      recoveryAbove: false,
      canAddRate: true,
      differenceTo: 'tenants',
      // R565: invented suppliers.
      utilities: [
        {
          supplier: 'Elettra Energia',
          category: 'elettricita',
          lastBill: '2026-11-12',
          profile: { id: 'prof-luce', status: 'confermato', autoRegister: true },
        },
        {
          supplier: 'Gasnova',
          category: 'gas',
          lastBill: '2026-10-20',
          profile: { id: 'prof-gas', status: 'bozza', autoRegister: false },
        },
        { supplier: 'Acque Chiare', category: 'acqua' },
      ],
      suppliers: [
        {
          id: 'forn-1',
          trade: 'idraulico',
          name: 'Idraulico Prova',
          phone: '333 000 0000',
          email: 'idraulico@example.com',
          apartmentIds: [apartmentId, 'demo-2'],
          others: ['Appartamento due'],
        },
      ],
      apartments: [
        { id: apartmentId, name: 'Appartamento uno' },
        { id: 'demo-2', name: 'Appartamento due' },
      ],
    } as unknown as CondoView,
  };
}

/** «Registrazione del contratto» with the fixed data: one receipt found, one contract registered. */
export const DEMO_REGISTRATION: RegistrationLine[] = [
  {
    contractId: 'demo-contract-old',
    months: 'ott 2025 – set 2026',
    registered: { code: 'TXX24T123456000AA', date: '2025-10-20' as ISODate },
  },
  {
    contractId: 'demo-contract',
    months: 'ott 2026 – set 2027',
    found: { file: 'ricevuta.pdf', code: 'TXX24T123456000AA', date: '2026-10-29' as ISODate },
  },
];

// One invented document to review, the case of the Figma screen 03 (development only).
const at = (page: number) => ({
  page,
  box: [60, 300, 160, 316] as [number, number, number, number],
  text: '',
});
export const DEMO_REVIEW: ReviewDoc[] = [
  {
    pendingId: 'doc-demo',
    apartmentId: 'demo-2',
    apartmentName: 'Corte degli Olmi 2',
    path: 'Corte_degli_Olmi_2/Da_smistare/2026-11-23_Gas_Gasnova_2026-10.pdf',
    fileName: '2026-11-23_Gas_Gasnova_2026-10.pdf',
    bytes: new Uint8Array(),
    reading: ExtractionResultSchema.parse({
      v: 1,
      engineVersion: 'demo',
      fileHash: '0'.repeat(64),
      fileName: '2026-11-23_Gas_Gasnova_2026-10.pdf',
      pages: 2,
      pageRange: [1, 2],
      status: 'da-confermare',
      profileId: 'demo',
      profileRev: 1,
      kind: 'bill',
      documentKind: 'bill',
      category: 'gas',
      fields: {
        supplier: { value: 'Gasnova', confidence: 'high', source: at(1) },
        dueDate: { value: null, confidence: 'missing', source: at(1) },
        number: { value: null, confidence: 'missing', source: null },
        periodStart: { value: '2026-10-01', confidence: 'high', source: at(1) },
        periodEnd: { value: '2026-10-31', confidence: 'high', source: at(1) },
        amount: { value: 4620, confidence: 'high', source: at(1) },
      },
      parts: [],
      identifiers: [],
      checks: [],
      warnings: [],
      textSource: 'pdf',
      ocrPages: [],
    }),
    reasons: [
      {
        kind: 'field',
        field: 'dueDate',
        state: 'doubtful',
        message: 'La scadenza non si legge con sicurezza.',
      },
    ],
    checks: [],
  },
];

/** The four invented movements of «Da rivedere · Movimenti» (shell-demo.ts). */
export const DEMO_MOVEMENT_ROWS: MovementRow[] = [
  {
    transactionId: 'tx-demo-1',
    apartmentId: 'demo-2',
    apartmentName: 'Corte degli Olmi 2',
    date: '2026-11-05' as MovementRow['date'],
    amount: 86000 as MovementRow['amount'],
    description: 'Bonifico «affitto camera 1»',
    counterparty: 'M. Rossi',
    proposal: {
      kind: 'income',
      id: 'p-demo',
      reason: 'new-payer',
      tenants: [{ id: 'u1', name: 'Giulia R.' }],
      newPayer: true,
      noGuess: false,
    },
  },
  {
    transactionId: 'tx-demo-2',
    apartmentId: 'demo-1',
    apartmentName: 'Via dei Tigli 4',
    date: '2026-11-12' as MovementRow['date'],
    amount: -2990 as MovementRow['amount'],
    description: 'Addebito diretto Rete Fibra Uno',
    proposal: {
      kind: 'match',
      itemType: 'bill',
      itemId: 'b-demo',
      reason: 'amount-differs',
      what: 'Bolletta Rete Fibra Uno · ottobre 2026',
      expected: 2790 as MovementRow['amount'],
    },
  },
  {
    transactionId: DEMO_GIRO.id,
    apartmentId: 'demo-2',
    apartmentName: 'Corte degli Olmi 2',
    date: DEMO_GIRO.date,
    amount: DEMO_GIRO.amount,
    description: DEMO_GIRO.description,
    proposal: {
      kind: 'transfer',
      id: `p-giro-${DEMO_GIRO.id}`,
      reason: 'new-pair',
      from: 'Corte degli Olmi 2 · Conto',
      to: 'Via dei Tigli 4 · Conto',
      legs: [],
      sameFlat: false,
      manual: [],
    },
  },
  {
    transactionId: DEMO_EXPENSE.id,
    apartmentId: 'demo-1',
    apartmentName: 'Via dei Tigli 4',
    date: DEMO_EXPENSE.date,
    amount: DEMO_EXPENSE.amount,
    description: DEMO_EXPENSE.description,
    counterparty: 'Termoidraulica Alfa',
    proposal: {
      kind: 'outgoing',
      id: `p-uscita-${DEMO_EXPENSE.id}`,
      f24: false,
      reason: 'new-counterparty',
      apartments: [...DEMO_APARTMENTS].sort((a, b) => a.name.localeCompare(b.name, 'it')),
      canRemember: true,
      toTenant: false,
      tenants: [],
    },
  },
];

/** Two invented versions of a record changed in two places (`?stati`, development only). */
export const DEMO_VERSIONS = [
  {
    opId: 'a',
    who: 'Elena',
    at: '2026-11-23T17:02:00Z',
    summary: 'Canone di Tommaso F.: € 370,00 al mese.',
  },
  {
    opId: 'b',
    who: 'Paolo',
    at: '2026-11-23T17:05:00Z',
    summary: 'Canone di Tommaso F.: € 380,00 al mese.',
  },
];

/** The one invented line of «Cronologia» (development only). */
export const DEMO_OPERATION = {
  id: 'demo-op',
  at: '2026-11-20T08:00:00Z',
  who: 'Elena',
  whoId: 'auto',
  summary: 'Registrata bolletta Elettra Energia 2026-10-01–2026-10-31',
  automatic: true,
  undoable: true,
  icon: 'bill-electricity',
} as const;

/** Who uses the invented data. */
export const DEMO_USER_NAME = 'Elena';

/** The invented folder of a tenant: one form, one file to put in order (shell-demo.ts). */
export const DEMO_TENANT_FOLDER = {
  form: '20261103_Persona uno__cauzione_conferma.docx',
  path: 'Casa/2026-2027/Inquilini/Persona uno',
  scan: 'scansione 12.pdf',
  suggestions: [
    {
      label: 'È «Cauzione o conferma» firmato',
      name: '20261103_Persona uno__cauzione_conferma_firmato.pdf',
    },
    {
      label: 'È «Cauzione o conferma» (da firmare)',
      name: '20261103_Persona uno__cauzione_conferma.pdf',
    },
  ],
};
