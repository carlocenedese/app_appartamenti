/**
 * «Inquilini» of an apartment (Figma 09, plan 40): for one period, a row for each tenant with
 * situation, stay, rent and flat charge, deposit and notes, and the takeovers still to come.
 * Read only: everything comes from the records the core writes, nothing is computed anew.
 */
import {
  ApartmentSchema,
  ContractSchema,
  NoteSchema,
  PaymentSchema,
  TenancySchema,
  TenantSchema,
  UnreadableRecordsError,
  addMonths,
  continuousStays,
  depositChecks,
  lastDayOfMonth,
  loadAll,
  withContractEnds,
} from '@bollette/core';
import type {
  Cents,
  Contract,
  ISODate,
  Note,
  Payment,
  Store,
  Tenancy,
  Tenant,
  YearMonth,
} from '@bollette/core';
import { depositTenancies, periodsOf } from './settlement-data';
import type { PeriodChoice } from './settlement-data';
import { depositLine } from './folder-files-data';
import { depositPapers, stayDocuments, stayFilesToFix, unsignedStays } from './tenant-folder-data';
import type { StayDocuments } from './tenant-folder-data';
import { TEXT } from './tenants-data.text';

/**
 * `uscita`: the stay ends in the period, `uscito` once that month is over (choice of user1, R429);
 * `cessionario`: it began with a takeover (spec §31); `arrivo`: that takeover is of a month after
 * today's (as `handovers`).
 */
export type Situation = 'normale' | 'cessionario' | 'arrivo' | 'uscita' | 'uscito';

export type DepositLine =
  /** `papers`: the deposit form and its signed copy are there (R548, `depositPapers`). */
  | { state: 'versata'; amount: Cents; on: ISODate; papers?: true }
  /** Paid, but not what was expected (the core's `diversa`, a warning of the Home). */
  | { state: 'diversa'; amount: Cents; expected: Cents }
  /** `restituita`: the amount given back; the others: paid or expected. */
  | { state: 'restituita' | 'da-restituire' | 'mancante'; amount: Cents }
  /** #31 (E6): kept whole, nothing given back: «Trattenuta». */
  | { state: 'trattenuta' }
  | { state: 'non-impostata' };

export interface TenantLine {
  tenantId: string;
  name: string;
  room?: string;
  situation: Situation;
  /** The continuous stay that touches the period, ended by its contract when it has no end. */
  stay: { from: YearMonth; to?: YearMonth };
  rent: Cents;
  forfait: Cents;
  deposit: DepositLine;
  /** Live notes written on the tenant's stays in this apartment. */
  notes: number;
  /** The signed deposit form of the stay in course is missing (plan 75). */
  unsigned?: true;
  /** Files of the folder of the stay to put in order (R495, as the page and the Home say). */
  filesToFix?: number;
  /**
   * Plan 82 (#15): what the stay of the row misses among its documents, in this order; absent
   * when its folder is not made or cannot be read (nothing is said).
   */
  documents?: DocumentGap[];
}

/**
 * `modulo`: the deposit form (the takeover form for a cessionario); `firmato`: its signed copy;
 * `contratto`: a contract file of its year; `registrazione`: the code saved on its contract;
 * `restituzione`: for who leaves in the period, the signed return form.
 */
export type DocumentGap = 'modulo' | 'firmato' | 'contratto' | 'registrazione' | 'restituzione';

const signed = (f: { signedFile?: string; signedOn?: string } | undefined): boolean =>
  f?.signedFile !== undefined || f?.signedOn !== undefined;

function gapsOf(
  docs: StayDocuments,
  contract: Contract | undefined,
  leaves: boolean,
  /** R552 review: the deposit form signed in an earlier stay of the tenant in the apartment. */
  papers: boolean,
): DocumentGap[] {
  const deposit = depositLine(docs.forms);
  return [
    ...(papers || (deposit !== undefined && signed(deposit))
      ? []
      : deposit === undefined
        ? ['modulo' as const]
        : ['firmato' as const]),
    ...(docs.contractFile === false ? ['contratto' as const] : []),
    ...(contract?.registration?.code === undefined ? ['registrazione' as const] : []),
    ...(leaves && !signed(docs.forms.find((f) => f.kind === 'restituzione'))
      ? ['restituzione' as const]
      : []),
  ];
}

/**
 * R518 (answer 17 of user1): the page of the tenant has things to do, so it is «da completare»:
 * a document missing or unsigned (plan 82, #15) or the deposit not set (R415). Silent when the
 * folder of the stay is not made or cannot be read (R497). The same in the list and in the page.
 */
export const pageToDo = (line: TenantLine): boolean =>
  line.unsigned === true ||
  (line.documents?.length ?? 0) > 0 ||
  (line.filesToFix ?? 0) > 0 ||
  // Review M8: once gone, a deposit never set is no longer something to do.
  (line.deposit.state === 'non-impostata' && line.situation !== 'uscito');

/** A takeover of the period not yet happened: `out` leaves on `lastDay`, `in` comes in `month`. */
export interface Handover {
  out: string;
  lastDay: ISODate;
  in: string;
  month: YearMonth;
}

export interface TenantsView {
  label: string;
  from: YearMonth;
  to: YearMonth;
  rows: TenantLine[];
  handovers: Handover[];
}

const touches = (s: { from: YearMonth; to?: YearMonth }, p: { from: YearMonth; to: YearMonth }) =>
  s.from <= p.to && (s.to === undefined || s.to >= p.from);

const byRoom = (a: TenantLine, b: TenantLine): number =>
  (a.room === undefined ? 1 : 0) - (b.room === undefined ? 1 : 0) ||
  (a.room ?? '').localeCompare(b.room ?? '', 'it', { numeric: true }) ||
  a.name.localeCompare(b.name, 'it');

/** The rows and the takeovers of `period`; `month` is the month of today. */
export function tenantsView(input: {
  apartmentId: string;
  period: { label: string; from: YearMonth; to: YearMonth };
  month: YearMonth;
  today: ISODate;
  tenancies: Tenancy[];
  tenants: readonly Tenant[];
  contracts: readonly Contract[];
  payments: readonly Payment[];
  notes: readonly Note[];
  /** The stays whose signed deposit form is missing (plan 75), by id. */
  unsigned?: ReadonlySet<string>;
  /** The files to put in order in the folder of each stay in course, by id (review M8). */
  filesToFix?: ReadonlyMap<string, number>;
  /** Plan 82: the documents of the stays with a folder, by id. */
  documents?: ReadonlyMap<string, StayDocuments>;
}): TenantsView {
  const { apartmentId, period } = input;
  const live = input.tenancies.filter((t) => t.apartmentId === apartmentId && t.deleted !== true);
  const contracts = input.contracts.filter(
    (c) => c.apartmentId === apartmentId && c.deleted !== true,
  );
  const shown = withContractEnds(live, contracts);
  const exits = depositTenancies(live, contracts, input.today);
  const takeovers = contracts.flatMap((c) => c.takeovers ?? []);
  const entering = new Set(takeovers.map((t) => t.inTenancyId));
  const arriving = new Set(
    takeovers.filter((t) => t.month > input.month).map((t) => t.inTenancyId),
  );
  const nameOf = (tenantId: string): string =>
    input.tenants.find((t) => t.id === tenantId && t.deleted !== true)?.name ?? TEXT.noRecord;
  const deposits = depositChecks({ tenancies: live, payments: input.payments });

  const rows: TenantLine[] = [];
  for (const tenantId of new Set(live.map((t) => t.tenantId))) {
    const mine = (list: Tenancy[]) => list.filter((t) => t.tenantId === tenantId);
    // R554: a stay goes on across months when the apartment had no contract.
    const stay = continuousStays(mine(shown), contracts)
      .filter((s) => touches(s, period))
      .at(-1);
    if (stay === undefined) continue;
    const exit = continuousStays(mine(exits), contracts).find((s) => s.from === stay.from);
    const leaves = exit?.to !== undefined && exit.to >= period.from && exit.to <= period.to;
    const first = mine(live).find((t) => t.from === stay.from);
    const latest = mine(shown)
      .filter((t) => touches(t, period))
      .sort((a, b) => (a.from < b.from ? -1 : 1))
      .at(-1);
    if (latest === undefined) continue;
    const check = deposits.find((d) => d.tenantId === tenantId);
    const paid = input.payments
      .filter(
        (p) =>
          p.deleted !== true &&
          p.confirmed &&
          p.kind === 'caparra' &&
          p.apartmentId === apartmentId &&
          p.tenantId === tenantId &&
          p.amount > 0,
      )
      .map((p) => p.date)
      .sort()
      .at(-1);
    // shortcut: the deposit is the tenant's in the apartment, over every stay (as `depositChecks`
    // counts it); a tenant back after a returned deposit reads «restituita». Upgrade with the core.
    const expected = check?.expected;
    // R552 review: the deposit papers are the tenant's in the apartment, over every stay.
    const papers = mine(live).some((t) => depositPapers(input.documents?.get(t.id)));
    const deposit: DepositLine =
      check === undefined || check.paid === 0
        ? expected === undefined
          ? { state: 'non-impostata' }
          : { state: 'mancante', amount: expected }
        : check.returned > 0
          ? { state: 'restituita', amount: check.returned }
          : check.kept
            ? { state: 'trattenuta' }
            : leaves
              ? { state: 'da-restituire', amount: check.paid }
              : check.status === 'diversa' && expected !== undefined
                ? { state: 'diversa', amount: check.paid, expected }
                : // A positive confirmed `caparra` payment has a date: `paid` > 0 means one exists.
                  {
                    state: 'versata',
                    amount: check.paid,
                    on: paid as ISODate,
                    // R552 review: the tenant's papers in the apartment, over every stay.
                    ...(papers ? { papers: true } : {}),
                  };
    const ids = new Set(mine(live).map((t) => t.id));
    rows.push({
      tenantId,
      name: nameOf(tenantId),
      ...(latest.room === undefined ? {} : { room: latest.room }),
      situation: leaves
        ? (exit?.to ?? '') < input.month
          ? 'uscito'
          : 'uscita'
        : first !== undefined && arriving.has(first.id)
          ? 'arrivo'
          : first !== undefined && entering.has(first.id)
            ? 'cessionario'
            : 'normale',
      stay,
      rent: latest.monthlyRent,
      forfait: latest.monthlyForfait,
      deposit,
      notes: input.notes.filter(
        (n) => n.deleted !== true && n.targetType === 'tenancy' && ids.has(n.targetId),
      ).length,
      // The row's own stay: an older stay of the same tenant does not mark it.
      ...(input.unsigned?.has(latest.id) === true ? { unsigned: true as const } : {}),
      ...((input.filesToFix?.get(latest.id) ?? 0) > 0
        ? { filesToFix: input.filesToFix?.get(latest.id) }
        : {}),
      ...((): { documents?: DocumentGap[] } => {
        const docs = input.documents?.get(latest.id);
        const contract = contracts.find((c) => (c.tenancyIds ?? []).includes(latest.id));
        return docs === undefined ? {} : { documents: gapsOf(docs, contract, leaves, papers) };
      })(),
    });
  }

  const tenantOf = (id: string) => live.find((t) => t.id === id)?.tenantId;
  const handovers = takeovers
    .filter((t) => t.month >= period.from && t.month <= period.to && t.month > input.month)
    .flatMap((t): Handover[] => {
      const out = tenantOf(t.outTenancyId);
      const into = tenantOf(t.inTenancyId);
      if (out === undefined || into === undefined) return [];
      return [
        {
          out: nameOf(out),
          lastDay: lastDayOfMonth(addMonths(t.month, -1)),
          in: nameOf(into),
          month: t.month,
        },
      ];
    });
  return {
    label: period.label,
    from: period.from,
    to: period.to,
    rows: rows.sort(byRoom),
    handovers,
  };
}

export type TenantsData =
  | { status: 'loaded'; view: TenantsView; periods: PeriodChoice[] }
  | { status: 'unreachable' | 'unreadable' | 'missing' | 'no-period' };

/** Reads the periods of the apartment and shows `periodLabel`, else the one of today, else the latest. */
export async function loadTenantsData(
  store: Store,
  query: { apartmentId: string; periodLabel?: string; today: ISODate },
): Promise<TenantsData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === query.apartmentId && a.deleted !== true,
    );
    if (apartment === undefined) return { status: 'missing' };
    const contracts = (await loadAll(store, 'contract', ContractSchema)).records;
    const periods = periodsOf(
      contracts.filter((c) => c.apartmentId === apartment.id && c.deleted !== true),
      apartment.annualitaStart,
      (await loadAll(store, 'tenancy', TenancySchema)).records,
    );
    const month = query.today.slice(0, 7) as YearMonth;
    const period =
      periods.find((p) => p.label === query.periodLabel) ??
      periods.find((p) => p.from <= month && month <= p.to) ??
      periods.at(-1);
    if (period === undefined) return { status: 'no-period' };
    const [tenancies, tenants, payments, notes] = await Promise.all([
      loadAll(store, 'tenancy', TenancySchema),
      loadAll(store, 'tenant', TenantSchema),
      loadAll(store, 'payment', PaymentSchema),
      loadAll(store, 'note', NoteSchema),
    ]);
    const unsigned = new Set((await unsignedStays(store, month, apartment.id)).map((t) => t.id));
    const filesToFix = await filesToFixOf(store, month, apartment.id);
    const documents = await stayDocuments(
      store,
      apartment,
      // Every stay of the apartment: the deposit papers of an earlier stay count (R552 review).
      tenancies.records.filter((t) => t.apartmentId === apartment.id),
    );
    return {
      status: 'loaded',
      view: tenantsView({
        apartmentId: apartment.id,
        period,
        month,
        today: query.today,
        tenancies: tenancies.records,
        tenants: tenants.records,
        contracts,
        payments: payments.records,
        notes: notes.records,
        unsigned,
        filesToFix,
        documents,
      }),
      periods,
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}

/** The files to put in order of each stay in course of the apartment, by stay id (review M8). */
export async function filesToFixOf(
  store: Store,
  month: YearMonth,
  apartmentId: string,
): Promise<Map<string, number>> {
  return new Map(
    (await stayFilesToFix(store, month))
      .filter(({ stay }) => stay.apartmentId === apartmentId)
      .map(({ stay, count }) => [stay.id, count]),
  );
}
