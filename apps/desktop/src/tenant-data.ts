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
  TenantCardSchema,
  TenantSchema,
  SettlementInputError,
  UserSchema,
  UnreadableRecordsError,
  addMonths,
  annualitaOf,
  formatEuro,
  MONTH_NAMES,
  lastDayOfMonth,
  loadAll,
  loadDepositReturn,
  tenantReminder,
  withContractEnds,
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
  TenantCard,
  TenantReminder,
  User,
  YearMonth,
} from '@bollette/core';
import { rentGrid } from './rent-data';
import type { MonthState } from './rent-data';
import { firstName, loadSettlementData, periodsOf } from './settlement-data';
import type { PeriodChoice, SettlementView, TenantRow } from './settlement-data';
import { stayDocuments, unsignedStays } from './tenant-folder-data';
import type { StayDocuments } from './tenant-folder-data';
import { filesToFixOf, pageToDo, tenantsView } from './tenants-data';
import type { Situation, TenantLine } from './tenants-data';

/** A month of a tenant: `after` is a month after they left. */
export interface MonthTile {
  month: YearMonth;
  state: MonthState | 'after';
  /** The day of the latest confirmed rent of a month paid, whole or in part. */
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
  /** The periods of the stay whose settlement cannot be computed now. */
  uncomputed: string[];
  /** What the statement of the deposit of the core gives today, without other charges. */
  exitTotal?: Cents;
  /** Plan 82: the months to remind and the movements that may be theirs; absent when none. */
  reminder?: TenantReminder;
  /** Plan 82: the live notes on their stays in the apartment, oldest first (as «Inquilini» counts). */
  notes: { text: string; by: string; at: string }[];
  language?: 'it' | 'en';
  /** The personal data saved for the forms (plan 17), shown in «Dati»; absent when none. */
  card?: Partial<TenantCard>;
  /** R518: «Pagina da completare», as the list of «Inquilini» marks it (`pageToDo`). */
  incomplete?: true;
}

/**
 * The reminder to copy (plan 82, #22): the months not collected with their amounts, no due date
 * (not a rule, R425). Robin sends nothing.
 */
export function reminderText(name: string, months: TenantReminder['months']): string {
  // Italian whatever the language of the screens (plan 106): the message is for the tenant.
  const each = months.map(
    (m) =>
      `${MONTH_NAMES[Number(m.month.slice(5, 7)) - 1] ?? m.month} ${m.month.slice(0, 4)} (${formatEuro(m.amount)})`,
  );
  const total = months.reduce((sum, m) => sum + m.amount, 0) as Cents;
  const one = months.length === 1;
  return [
    `Ciao ${firstName(name)},`,
    one
      ? `non mi risulta ancora arrivato l’affitto di ${each.join('')}.`
      : `non mi risultano ancora arrivati gli affitti di ${each.slice(0, -1).join(', ')} e ${each.at(-1) ?? ''}, in tutto ${formatEuro(total)}.`,
    `Puoi controllare? Se ${one ? 'l’hai già pagato' : 'li hai già pagati'}, mandami la ricevuta del bonifico.`,
    'Grazie!',
  ].join('\n');
}

export type TenantPageData =
  | { status: 'loaded'; page: TenantPage }
  | { status: 'unreachable' | 'inconsistent' | 'unreadable' | 'missing' };

interface Records {
  apartment: Apartment;
  tenantId: string;
  today: ISODate;
  periods: readonly PeriodChoice[];
  tenants: readonly Tenant[];
  tenancies: Tenancy[];
  contracts: readonly Contract[];
  payments: readonly Payment[];
  notes: readonly Note[];
  /** As «Inquilini» reads them (plan 75, plan 82): for «Pagina da completare» (R518). */
  unsigned?: ReadonlySet<string>;
  filesToFix?: ReadonlyMap<string, number>;
  documents?: ReadonlyMap<string, StayDocuments>;
}

export interface TenantPageInput extends Records {
  accounts: readonly Account[];
  statements: readonly Statement[];
  /** The settlement of each period the stay touches, as «Conguaglio» shows it. */
  settlements: readonly SettlementView[];
  uncomputed?: readonly string[];
  exitTotal?: Cents;
  /** Who wrote the notes. */
  users?: readonly User[];
  cards?: readonly TenantCard[];
}

/** The line of «Inquilini» of the tenant: in the period of today, else in the latest with them. */
export function tenantLine(input: Records): TenantLine | undefined {
  const month = input.today.slice(0, 7) as YearMonth;
  const now = (p: PeriodChoice): number => Number(p.from <= month && month <= p.to);
  for (const period of [...input.periods].reverse().sort((a, b) => now(b) - now(a))) {
    const found = tenantsView({
      ...input,
      apartmentId: input.apartment.id,
      period,
      month,
    }).rows.find((r) => r.tenantId === input.tenantId);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The page of `tenantId`, or nothing when they were never in the apartment. */
export function tenantPage(input: TenantPageInput): TenantPage | undefined {
  const { apartment, tenantId, today } = input;
  const month = today.slice(0, 7) as YearMonth;
  const line = tenantLine(input);
  if (line === undefined) return undefined;
  const { stay } = line;

  // Who comes in the month after the stay ends, by a takeover out of one of their live stays.
  const own = new Set(
    input.tenancies
      .filter(
        (t) => t.tenantId === tenantId && t.apartmentId === apartment.id && t.deleted !== true,
      )
      .map((t) => t.id),
  );
  const next = stay.to === undefined ? undefined : addMonths(stay.to, 1);
  const into = input.contracts
    .flatMap((c) => (c.deleted === true ? [] : (c.takeovers ?? [])))
    .find((t) => own.has(t.outTenancyId) && t.month === next);
  const successorId = input.tenancies.find(
    (t) => t.id === into?.inTenancyId && t.deleted !== true,
  )?.tenantId;
  const successor = input.tenants.find((t) => t.id === successorId && t.deleted !== true)?.name;
  const stayIds = own;

  // The latest confirmed rent of each month.
  const paidOn = new Map<string, ISODate>();
  for (const p of input.payments) {
    if (p.deleted === true || !p.confirmed || p.kind !== 'canone') continue;
    if (p.tenantId !== tenantId || p.apartmentId !== apartment.id || p.amount <= 0) continue;
    const m = p.forMonth ?? p.date.slice(0, 7);
    if ((paidOn.get(m) ?? '') < p.date) paidOn.set(m, p.date);
  }

  // From the year they come in to the year of today, or of the exit when that is over; for who
  // is still to come, the year they come in. The year of a month is the one its last day is in
  // (a year may start on another day than the first).
  const last =
    stay.to !== undefined && stay.to < month ? stay.to : stay.from > month ? stay.from : month;
  const labelOf = (m: YearMonth): string =>
    annualitaOf(lastDayOfMonth(m), apartment.annualitaStart);
  const years: TenantPage['years'] = [];
  for (let label = labelOf(stay.from); ;) {
    const grid = rentGrid({ ...input, label });
    const first = grid.months[0];
    if (first === undefined || first > last) break;
    const row = grid.rows.find((r) => r.tenantId === tenantId);
    years.push({
      label,
      monthly: row?.monthly ?? ((line.rent + line.forfait) as Cents),
      months: grid.months.map((m, i): MonthTile => {
        const after = stay.to !== undefined && m > stay.to;
        const state = after ? 'after' : (row?.months[i] ?? 'absent');
        // A rent taken back leaves no day under its month.
        const day = state === 'paid' || state === 'partial' ? paidOn.get(m) : undefined;
        return {
          month: m,
          state,
          ...(day === undefined ? {} : { paidOn: day }),
          ...(after && successor !== undefined ? { successor } : {}),
        };
      }),
    });
    label = labelOf(addMonths(first, 12));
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

  const notes = input.notes
    .filter((n) => n.deleted !== true && n.targetType === 'tenancy' && stayIds.has(n.targetId))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1))
    .map((n) => ({
      text: n.text,
      by: input.users?.find((u) => u.id === n.profileId)?.name ?? n.profileId,
      at: n.at,
    }));
  const tenant = input.tenants.find((t) => t.id === tenantId);
  const saved = input.cards?.find((c) => c.id === tenantId && c.deleted !== true);
  const card: Partial<TenantCard> | undefined = saved === undefined ? undefined : { ...saved };
  delete card?.id;
  delete card?.v;
  delete card?.rev;
  delete card?.deleted;
  return {
    tenantId,
    name: line.name,
    notes,
    ...(tenant?.language === undefined ? {} : { language: tenant.language }),
    ...(card === undefined ? {} : { card }),
    ...(pageToDo(line) ? { incomplete: true as const } : {}),
    apartmentId: apartment.id,
    apartmentName: apartment.name,
    ...(line.room === undefined ? {} : { room: line.room }),
    situation: line.situation,
    since: stay.from,
    ...(stay.to === undefined ? {} : { exit: lastDayOfMonth(stay.to) }),
    rent: line.rent,
    forfait: line.forfait,
    years,
    settlements,
    uncomputed: [...(input.uncomputed ?? [])],
    ...(input.exitTotal === undefined ? {} : { exitTotal: input.exitTotal }),
  };
}

/**
 * Reads the records, then only what the tenant needs: the settlement of the periods their stays
 * touch and, for who leaves, the statement of the deposit.
 */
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
    const [contracts, tenancies, tenants, payments, notes, accounts, statements, users, cards] =
      await Promise.all([
        loadAll(store, 'contract', ContractSchema),
        loadAll(store, 'tenancy', TenancySchema),
        loadAll(store, 'tenant', TenantSchema),
        loadAll(store, 'payment', PaymentSchema),
        loadAll(store, 'note', NoteSchema),
        loadAll(store, 'account', AccountSchema),
        loadAll(store, 'statement', StatementSchema),
        loadAll(store, 'user', UserSchema),
        loadAll(store, 'tenantCard', TenantCardSchema),
      ]);
    const records: Records = {
      apartment,
      tenantId: query.tenantId,
      today: query.today,
      periods: periodsOf(
        contracts.records.filter((c) => c.apartmentId === apartment.id && c.deleted !== true),
        apartment.annualitaStart,
        tenancies.records,
      ),
      tenants: tenants.records,
      tenancies: tenancies.records,
      contracts: contracts.records,
      payments: payments.records,
      notes: notes.records,
    };
    // The documents and the signed form, as «Inquilini» reads them (R518): the same mark.
    const month = query.today.slice(0, 7) as YearMonth;
    records.unsigned = new Set((await unsignedStays(store, month, apartment.id)).map((t) => t.id));
    records.filesToFix = await filesToFixOf(store, month, apartment.id);
    records.documents = await stayDocuments(
      store,
      apartment,
      tenancies.records.filter(
        (t) => t.apartmentId === apartment.id && t.tenantId === query.tenantId,
      ),
    );
    const line = tenantLine(records);
    if (line === undefined) return { status: 'missing' };

    // The settlement of the periods a live stay of the tenant touches. A folder to check stops
    // the page; a period the core cannot compute is said as such.
    // (With the end of the contract for a stay without one, as «Inquilini» reads it.)
    const stays = withContractEnds(tenancies.records, contracts.records).filter(
      (t) => t.tenantId === query.tenantId && t.apartmentId === apartment.id && t.deleted !== true,
    );
    const settlements: SettlementView[] = [];
    const uncomputed: string[] = [];
    for (const period of records.periods) {
      if (!stays.some((t) => t.from <= period.to && (t.to ?? period.from) >= period.from)) continue;
      const data = await loadSettlementData(store, { ...query, periodLabel: period.label });
      if (data.status === 'loaded' && data.view.label === period.label) settlements.push(data.view);
      else if (
        data.status === 'unreachable' ||
        data.status === 'unreadable' ||
        data.status === 'inconsistent'
      ) {
        return { status: data.status };
      } else uncomputed.push(period.label);
    }
    // The statement of the deposit of who leaves, without other charges: they are typed in its
    // own screen. What the core cannot compute now leaves the page without the figure.
    let exitTotal: Cents | undefined;
    if (line.situation === 'uscita' || line.situation === 'uscito') {
      try {
        const back = await loadDepositReturn(store, { ...query, extraCharges: [] });
        if (back.status === 'computed') exitTotal = back.statement.total;
      } catch (error) {
        if (!(error instanceof RangeError || error instanceof SettlementInputError)) throw error;
      }
    }
    const page = tenantPage({
      ...records,
      accounts: accounts.records,
      statements: statements.records,
      users: users.records,
      cards: cards.records,
      settlements,
      uncomputed,
      ...(exitTotal === undefined ? {} : { exitTotal }),
    });
    // The line was found above: the page is there.
    if (page === undefined) return { status: 'missing' };
    // Read only, from a dry run of the reconciliation (plan 82); if that fails, the page stays,
    // without the reminder.
    const reminder = await tenantReminder(store, query).catch(() => 'refused' as const);
    return reminder === 'refused' ||
      (reminder.months.length === 0 && reminder.proposals.length === 0)
      ? { status: 'loaded', page }
      : { status: 'loaded', page: { ...page, reminder } };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}
