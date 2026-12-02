/**
 * The page of a tenant in an apartment (Figma 10, plan 42): who they are, their months year by
 * year and their settlements. It reads what the other tabs compute: the line of «Inquilini»
 * (`tenantsView`), the months of «Affitti» (`rentGrid`), the row of «Conguaglio» (`settlementView`
 * through its loader) and, for who leaves, the statement of the deposit of the core.
 */
import {
  AccountSchema,
  ApartmentSchema,
  ContractSchema,
  NoteSchema,
  PaymentSchema,
  StatementSchema,
  TenancySchema,
  TenantSchema,
  UnreadableRecordsError,
  addMonths,
  annualitaOf,
  annualitaRange,
  lastDayOfMonth,
  loadAll,
  loadDepositReturn,
} from '@bollette/core';
import type {
  Account,
  Apartment,
  Cents,
  Contract,
  ISODate,
  Note,
  Payment,
  Statement,
  Store,
  Tenancy,
  Tenant,
  YearMonth,
} from '@bollette/core';
import { rentGrid } from './rent-data';
import type { MonthState } from './rent-data';
import { loadSettlementData, periodsOf } from './settlement-data';
import type { PeriodChoice, SettlementView, TenantRow } from './settlement-data';
import { tenantsView } from './tenants-data';
import type { Situation } from './tenants-data';

/** A month of a tenant: `after` is a month after they left. */
export interface MonthTile {
  month: YearMonth;
  state: MonthState | 'after';
  /** The day of the latest confirmed rent of the month. */
  paidOn?: ISODate;
  /** Who took the place over, in the months after. */
  successor?: string;
}

/** The tenant in one settlement period. */
export interface SettlementLine {
  label: string;
  /** `provisional`: not closed yet. */
  step: SettlementView['step'];
  due: Cents;
  paid?: Cents;
  remaining: Cents;
  state: TenantRow['state'];
}

export interface TenantPage {
  tenantId: string;
  name: string;
  apartmentId: string;
  apartmentName: string;
  room?: string;
  situation: Situation;
  since: YearMonth;
  /** The last day of the stay, when it has an end. */
  exit?: ISODate;
  rent: Cents;
  forfait: Cents;
  /** A year for each row, oldest first. */
  years: { label: string; monthly: Cents; months: MonthTile[] }[];
  settlements: SettlementLine[];
  /** What goes back at the exit, as the statement of the deposit of the core says. */
  exitTotal?: Cents;
}

export type TenantPageData =
  { status: 'loaded'; page: TenantPage } | { status: 'unreachable' | 'unreadable' | 'missing' };

export interface TenantPageInput {
  apartment: Apartment;
  tenantId: string;
  today: ISODate;
  periods: readonly PeriodChoice[];
  tenants: readonly Tenant[];
  tenancies: Tenancy[];
  contracts: readonly Contract[];
  payments: readonly Payment[];
  notes: readonly Note[];
  accounts: readonly Account[];
  statements: readonly Statement[];
  /** The settlement of each period the stay touches, as «Conguaglio» shows it. */
  settlements: readonly SettlementView[];
  exitTotal?: Cents;
}

/** The page of `tenantId`, or nothing when they were never in the apartment. */
export function tenantPage(input: TenantPageInput): TenantPage | undefined {
  const { apartment, tenantId, today } = input;
  const month = today.slice(0, 7) as YearMonth;
  // The line of «Inquilini»: in the period of today, else in the latest that has them.
  const now = (p: PeriodChoice): number => Number(p.from <= month && month <= p.to);
  const line = [...input.periods]
    .reverse()
    .sort((a, b) => now(b) - now(a))
    .map((period) =>
      tenantsView({ ...input, apartmentId: apartment.id, period, month }).rows.find(
        (r) => r.tenantId === tenantId,
      ),
    )
    .find((found) => found !== undefined);
  if (line === undefined) return undefined;

  // Who comes in after them (a takeover out of one of their stays).
  const own = new Set(
    input.tenancies
      .filter((t) => t.tenantId === tenantId && t.apartmentId === apartment.id)
      .map((t) => t.id),
  );
  const into = input.contracts
    .flatMap((c) => (c.deleted === true ? [] : (c.takeovers ?? [])))
    .find((t) => own.has(t.outTenancyId));
  const successorId = input.tenancies.find((t) => t.id === into?.inTenancyId)?.tenantId;
  const successor = input.tenants.find((t) => t.id === successorId)?.name;

  // The latest confirmed rent of each month.
  const paidOn = new Map<string, ISODate>();
  for (const p of input.payments) {
    if (p.deleted === true || !p.confirmed || p.kind !== 'canone') continue;
    if (p.tenantId !== tenantId || p.apartmentId !== apartment.id || p.amount <= 0) continue;
    const m = p.forMonth ?? p.date.slice(0, 7);
    if ((paidOn.get(m) ?? '') < p.date) paidOn.set(m, p.date);
  }

  // From the year they came in to the year of today, or of the exit when that is over.
  const last = line.stay.to !== undefined && line.stay.to < month ? line.stay.to : month;
  const years: TenantPage['years'] = [];
  for (
    let first = annualitaRange(
      annualitaOf(`${line.stay.from}-01` as ISODate, apartment.annualitaStart),
      apartment.annualitaStart,
    ).from.slice(0, 7) as YearMonth;
    first <= last;
    first = addMonths(first, 12)
  ) {
    const label = annualitaOf(`${first}-01` as ISODate, apartment.annualitaStart);
    const grid = rentGrid({ ...input, label });
    const row = grid.rows.find((r) => r.tenantId === tenantId);
    years.push({
      label,
      monthly: row?.monthly ?? ((line.rent + line.forfait) as Cents),
      months: grid.months.map((m, i): MonthTile => {
        const after = line.stay.to !== undefined && m > line.stay.to;
        const day = paidOn.get(m);
        return {
          month: m,
          state: after ? 'after' : (row?.months[i] ?? 'absent'),
          ...(day === undefined || after ? {} : { paidOn: day }),
          ...(after && successor !== undefined ? { successor } : {}),
        };
      }),
    });
  }

  const settlements = input.settlements.flatMap((view): SettlementLine[] => {
    const row = view.rows.find((r) => r.tenantId === tenantId);
    return row === undefined
      ? []
      : [
          {
            label: view.label,
            step: view.step,
            due: row.due,
            ...(row.paid === undefined ? {} : { paid: row.paid }),
            remaining: row.remaining,
            state: row.state,
          },
        ];
  });

  return {
    tenantId,
    name: line.name,
    apartmentId: apartment.id,
    apartmentName: apartment.name,
    ...(line.room === undefined ? {} : { room: line.room }),
    situation: line.situation,
    since: line.stay.from,
    ...(line.stay.to === undefined ? {} : { exit: lastDayOfMonth(line.stay.to) }),
    rent: line.rent,
    forfait: line.forfait,
    years,
    settlements,
    ...(input.exitTotal === undefined ? {} : { exitTotal: input.exitTotal }),
  };
}

/** Reads the folder once, then the settlement of each period and the statement of the deposit. */
export async function loadTenantPage(
  store: Store,
  query: { apartmentId: string; tenantId: string; today: ISODate },
): Promise<TenantPageData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === query.apartmentId && a.deleted !== true,
    );
    if (apartment === undefined) return { status: 'missing' };
    const [contracts, tenancies, tenants, payments, notes, accounts, statements] =
      await Promise.all([
        loadAll(store, 'contract', ContractSchema),
        loadAll(store, 'tenancy', TenancySchema),
        loadAll(store, 'tenant', TenantSchema),
        loadAll(store, 'payment', PaymentSchema),
        loadAll(store, 'note', NoteSchema),
        loadAll(store, 'account', AccountSchema),
        loadAll(store, 'statement', StatementSchema),
      ]);
    const periods = periodsOf(
      contracts.records.filter((c) => c.apartmentId === apartment.id && c.deleted !== true),
      apartment.annualitaStart,
    );
    // The settlement of each period: the ones the core refuses are left out, as in «Conguaglio».
    const settlements: SettlementView[] = [];
    for (const period of periods) {
      const data = await loadSettlementData(store, { ...query, periodLabel: period.label });
      if (data.status === 'loaded' && data.view.label === period.label) settlements.push(data.view);
    }
    // The statement of the deposit, without other charges: they are typed in its own screen.
    const back = await loadDepositReturn(store, { ...query, extraCharges: [] });
    const page = tenantPage({
      apartment,
      tenantId: query.tenantId,
      today: query.today,
      periods,
      tenants: tenants.records,
      tenancies: tenancies.records,
      contracts: contracts.records,
      payments: payments.records,
      notes: notes.records,
      accounts: accounts.records,
      statements: statements.records,
      settlements,
      ...(back.status === 'computed' ? { exitTotal: back.statement.total } : {}),
    });
    return page === undefined ? { status: 'missing' } : { status: 'loaded', page };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}
