/**
 * «Conguaglio» of an apartment (Figma 08 and P4a, plan 39): one settlement period with where it
 * stands, a row for each tenant and the bills by kind, read from the core (`calcConguaglio`, and
 * `closingOf` through `loadPeriodClosing` when the period is closed), plus the actions of the tab.
 * Choices of user1 of 1 December 2026 (R428): the tab opens on the latest period over and not yet
 * settled, else on the one in course; a settlement is marked with the amount received (#29, whole by default); an open
 * period shows its provisional calculation only; the message to the tenants is a text of the app.
 */
import {
  ApartmentSchema,
  CATEGORY_ORDER,
  ContractSchema,
  TenancySchema,
  SettlementInputError,
  UnreadableRecordsError,
  calcConguaglio,
  cedolareOnRents,
  rentsCollected,
  closePeriod,
  continuousStays,
  contractPeriods,
  excelItems,
  formatEuro,
  inSettlement,
  isoDate,
  loadAll,
  loadExcelInput,
  loadPeriodClosing,
  markPeriodSent,
  markTenantSettled,
  monthsInPeriod,
  reopenPeriod,
  settlementPeriods,
  settlementStatus,
  refuseNewerData,
  withContractEnds,
} from '@bollette/core';
import type {
  Bill,
  Cents,
  CloseMissing,
  ClosePeriodResult,
  CloseWaiting,
  ConguaglioResult,
  Contract,
  CostCategory,
  ExcelInput,
  ISODate,
  MarkCloseResult,
  PeriodClosed,
  SettlementMode,
  SettlementStatus,
  Store,
  Tenancy,
  YearMonth,
} from '@bollette/core';
// shortcut: function-only cycle with bills-data (periodsOf), and every settlement read pays for
// Storico's count; move billsList to its own module if a top-level use or import/no-cycle appears.
import { billsList } from './bills-data';
import { excelPlace } from './bills-folder-data';
import { day, monthName } from './view-util';
import { localStamp, writeConguaglioExcel } from './documents';
import type { DocumentRefusalReason, DocumentResult } from './documents';
import type { TauriStore } from './tauri-store';

/**
 * The state of the settlement of a tenant, as the Excel writes it (`settlementStatus`, R178,
 * choice of user1 of 1 December 2026): `deposit` is `da-restituire` for a tenant whose stay in
 * the apartment ends in the period, given back with the deposit (decision of 26 November 2026).
 */
export type TenantState =
  'saldato' | 'parziale' | 'da-pagare' | 'da-restituire' | 'deposit' | 'versato-in-piu';

export interface TenantRow {
  tenantId: string;
  name: string;
  /** Months of the period with a tenancy of the tenant in the apartment. */
  months: number;
  /** Bills, condominium, commission and recovery: what the flat charge is compared with. */
  costs: Cents;
  forfait: Cents;
  /** `due` of the core: costs less the flat charge collected. */
  due: Cents;
  /** The settlement payments counted in the period (R172, as the Excel); undefined when none. */
  paid?: Cents;
  /** Due less paid, as the Excel. */
  remaining: Cents;
  state: TenantState;
  /**
   * What «Segna un saldo» would mark, from the closing of the period (`closingOf`): the main and
   * the supplementary left. Absent when the period is not closed, nothing is left, or the tenant
   * leaves in the period (settled with the deposit, choice of user1).
   */
  settle?: {
    main: Cents;
    supplementary: Cents;
    /** #29: partial main marks already made. */ marked?: Cents;
  };
}

export type SettlementStep =
  | { state: 'provisional'; reopenedOn?: string }
  | { state: 'closed' | 'sent' | 'settled'; closedOn: string; sentOn?: string; settled: number };

export interface SettlementView {
  label: string;
  from: YearMonth;
  to: YearMonth;
  step: SettlementStep;
  costs: Cents;
  forfait: Cents;
  /** Costs less flat charge: the sum of the dues. */
  difference: Cents;
  /** Bills and instalments counted (found in the statement). */
  items: number;
  /** Items of the period that do not count yet. */
  pending: number;
  /** Months with no tenant, left to the owners. */
  unassigned: Cents;
  toReceive: { amount: Cents; names: string[] };
  /** `deposit`: of `names`, those given back with the deposit. */
  toReturn: { amount: Cents; names: string[]; deposit: string[] };
  rows: TenantRow[];
  categories: { category: CostCategory; amount: Cents; count: number }[];
  /** Plan 96: the rows Bollette lists for the period (`billsList`), for «Bollette (n)» of Storico. */
  bills: number;
  /** Cedolare on the rents collected (rule 7), for «Storico»; absent without one rate a year. */
  cedolare?: Cents;
  /** #69: the rents collected in the period (no forfait, no caparra), for «Storico». */
  rentsCollected?: Cents;
}

const sum = (values: readonly number[]): Cents =>
  values.reduce((total, value) => total + value, 0) as Cents;

const STATE_OF: Record<SettlementStatus, TenantState> = {
  saldato: 'saldato',
  parziale: 'parziale',
  'da pagare': 'da-pagare',
  'da restituire': 'da-restituire',
  'versato in più': 'versato-in-piu',
};

/**
 * The view of one period: pure, from the input and result of the core and its closing (live or
 * reopened). Paid, remaining and state as the Excel (choice of user1); what can be marked and the
 * steps from the closing.
 */
export function settlementView(
  input: ExcelInput,
  result: ConguaglioResult,
  closed?: PeriodClosed,
  /**
   * The stays as the deposit statement reads them (`depositTenancies`): an end taken from a
   * contract still running is no exit yet. Without them, the tenancies of the input.
   */
  exits: readonly Tenancy[] = input.tenancies,
  /** R554: the contracts of the apartment, so a stay goes on across months without any. */
  contracts?: readonly Contract[],
): SettlementView {
  const { period } = input;
  const months = monthsInPeriod(isoDate(`${period.from}-01`), isoDate(`${period.to}-01`));
  const tenancies = input.tenancies.filter(
    (t) => t.deleted !== true && t.apartmentId === input.apartment.id,
  );
  const live = closed?.status === 'closed' ? closed : undefined;
  // R172, as `buildConguaglioWorkbook`: the live confirmed settlement payments of the period.
  const spans = input.periods ?? [period];
  const payments = input.payments.filter(
    (p) =>
      p.deleted !== true &&
      p.confirmed &&
      p.apartmentId === input.apartment.id &&
      p.kind === 'conguaglio' &&
      inSettlement(p, period, spans),
  );
  const rows = result.tenants.map((t): TenantRow => {
    const own = tenancies.filter((x) => x.tenantId === t.tenantId);
    const present = months.filter((m) => own.some((x) => x.from <= m && (x.to ?? m) >= m));
    const mine = payments.filter((p) => p.tenantId === t.tenantId);
    const paid = sum(mine.map((p) => p.amount));
    const status = settlementStatus(t.due, mine);
    // The stay ends in the period: what is given back goes with the deposit (as deposit.ts).
    const stay = continuousStays(
      exits.filter((x) => x.apartmentId === input.apartment.id && x.tenantId === t.tenantId),
      contracts,
    ).at(-1);
    const leaves = stay?.to !== undefined && period.from <= stay.to && stay.to <= period.to;
    // Choice 6: leaving and getting money back, whatever the status says (part paid, paid more).
    const state: TenantState = leaves && t.due - paid < 0 ? 'deposit' : STATE_OF[status];
    // What a mark would declare: the main and the supplementary still left in the closing.
    const ledger = live?.tenants.find((r) => r.tenantId === t.tenantId);
    // D2 (plan 99): the deposit already given back, what is left of a credit is marked from here.
    const given = input.payments.some(
      (p) =>
        p.deleted !== true &&
        p.confirmed &&
        p.apartmentId === input.apartment.id &&
        p.tenantId === t.tenantId &&
        p.kind === 'caparra' &&
        p.amount <= 0,
    );
    const main = ledger?.mainRemaining ?? (0 as Cents);
    const supplementary = ((ledger?.remaining ?? 0) - main) as Cents;
    return {
      tenantId: t.tenantId,
      name: input.tenants.find((n) => n.id === t.tenantId)?.name ?? 'Inquilino senza scheda',
      months: present.length,
      costs: (t.due + t.forfaitIncassato) as Cents,
      forfait: t.forfaitIncassato,
      due: t.due,
      ...(mine.length === 0 ? {} : { paid }),
      remaining: (t.due - paid) as Cents,
      state,
      // Choice 6 of user1: who gets money back with the deposit is not marked from here, until the
      // deposit is given back (D2).
      ...(ledger === undefined ||
      (state === 'deposit' && !given) ||
      (main === 0 && supplementary === 0)
        ? {}
        : {
            settle: {
              main,
              supplementary,
              ...(ledger.mainMarked === 0 ? {} : { marked: ledger.mainMarked }),
            },
          }),
    };
  });
  const owe = rows.filter((r) => r.remaining > 0);
  const back = rows.filter((r) => r.remaining < 0);
  const items = excelItems(input, result);
  const categories = CATEGORY_ORDER.map((category) => ({
    category,
    amount: sum(result.tenants.map((t) => t.byCategory[category] ?? 0)),
    count: items.filter((i) => i.category === category).length,
  })).filter((c) => c.amount !== 0 || c.count > 0);
  const step: SettlementStep =
    live === undefined
      ? closed?.reopened === undefined
        ? { state: 'provisional' }
        : { state: 'provisional', reopenedOn: closed.reopened.on }
      : {
          state: live.state === 'chiuso' ? 'closed' : live.state === 'inviato' ? 'sent' : 'settled',
          // The day of the closing, as the core writes it (UTC).
          closedOn: live.closedAt.slice(0, 10),
          ...(live.sentOn === undefined ? {} : { sentOn: live.sentOn }),
          settled: rows.filter((r) => !live.unsettled.includes(r.tenantId)).length,
        };
  const cedolare = cedolareOnRents({
    apartmentId: input.apartment.id,
    contracts: input.contracts ?? [],
    tenancies: input.tenancies,
    payments: input.payments,
    months,
  });
  return {
    label: period.label,
    from: period.from,
    to: period.to,
    step,
    costs: sum(rows.map((r) => r.costs)),
    forfait: sum(rows.map((r) => r.forfait)),
    difference: sum(rows.map((r) => r.due)),
    items: items.length,
    pending: result.pending.length,
    unassigned: result.unassigned,
    toReceive: { amount: sum(owe.map((r) => r.remaining)), names: owe.map((r) => r.name) },
    toReturn: {
      amount: sum(back.map((r) => -r.remaining)),
      names: back.map((r) => r.name),
      deposit: back.filter((r) => r.state === 'deposit').map((r) => r.name),
    },
    rows,
    categories,
    bills: billsList(input, result).rows.length,
    ...(cedolare === undefined ? {} : { cedolare }),
    rentsCollected: rentsCollected({
      apartmentId: input.apartment.id,
      tenancies: input.tenancies,
      payments: input.payments,
      months,
    }),
  };
}

/** The first word of a name: «Marco T.» is «Marco». */
export const firstName = (name: string): string => name.split(' ')[0] ?? name;

/** The first names, or the whole names when two start alike: «Prova 2» and «Prova 3». */
export function shortNames(names: readonly string[]): string[] {
  const first = names.map(firstName);
  return new Set(first).size === first.length ? first : [...names];
}

/**
 * «Marco e Sofia», «Marco, Sofia e Luca»: the first names of the tenants, decided by `shortNames`
 * over `among` (all the names shown side by side; a name not in it is said whole), each followed
 * by its `note`.
 */
export function namesList(
  names: readonly string[],
  more: { note?: (name: string) => string; among?: readonly string[] } = {},
): string {
  const among = more.among ?? names;
  const short = shortNames(among);
  const first = names.map((n) => `${short[among.indexOf(n)] ?? n}${more.note?.(n) ?? ''}`);
  return first.length <= 1
    ? (first[0] ?? '')
    : `${first.slice(0, -1).join(', ')} e ${first.at(-1) ?? ''}`;
}

/** «a Marco», «ad Anna»: the Italian «a», with its «d» before a vowel a. */
export const toWhom = (names: string): string => `${/^[aA]/.test(names) ? 'ad' : 'a'} ${names}`;

/** The message to the tenants (choice 4): the amounts of the core in one text, no IBAN. */
export function tenantMessage(view: SettlementView, apartmentName: string): string {
  const short = shortNames(view.rows.map((r) => r.name));
  const first = (name: string) => short[view.rows.findIndex((r) => r.name === name)] ?? name;
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const lines = [
    `Ciao a tutti, ecco il conguaglio${view.step.state === 'provisional' ? ' provvisorio' : ''} ${view.label} di ${apartmentName}: costi ${formatEuro(view.costs)}, forfait versati ${formatEuro(view.forfait)}.`,
  ];
  const owe = view.rows.filter((r) => r.remaining > 0);
  if (owe.length > 0) {
    const each = owe.map((r) => {
      const paid = r.paid !== undefined && r.paid > 0 ? ` (già versati ${formatEuro(r.paid)})` : '';
      return `${first(r.name)} ${formatEuro(r.remaining)}${paid}`;
    });
    lines.push(`Da pagare: ${each.join(', ')}.`);
  }
  for (const r of view.rows.filter((x) => x.remaining < 0)) {
    const amount = formatEuro(-r.remaining as Cents);
    lines.push(
      r.state === 'deposit'
        ? `${capital(toWhom(first(r.name)))} restituisco ${amount} insieme alla caparra.`
        : `${capital(toWhom(first(r.name)))} restituisco ${amount}.`,
    );
  }
  if (owe.length === 0 && view.rows.every((r) => r.remaining >= 0)) {
    lines.push('Nessuno deve niente.');
  }
  return lines.join(' ');
}

export interface PeriodChoice {
  label: string;
  from: YearMonth;
  to: YearMonth;
  settlement: SettlementMode;
}

export type SettlementData =
  | { status: 'loaded'; view: SettlementView; periods: PeriodChoice[]; apartmentName: string }
  /** As Bollette (plan 37); `no-period`: the apartment has no settlement period at all. */
  | {
      status:
        'unreachable' | 'inconsistent' | 'unreadable' | 'missing' | 'no-period' | 'not-computable';
    }
  /**
   * The chosen period cannot be shown: two contracts give it different dates (`ambiguous`), or
   * the core cannot compute it; the other periods stay to choose from.
   */
  | {
      status: 'period-refused';
      reason: 'ambiguous' | 'not-computable';
      label: string;
      periods: PeriodChoice[];
    };

/**
 * The tenancies as the deposit statement reads them (`loadDepositReturn`, F9 a): a stay without
 * a written end ends with its contract, but only once that month is over.
 */
export function depositTenancies(
  written: Tenancy[],
  contracts: readonly Contract[],
  today: ISODate,
): Tenancy[] {
  const now = today.slice(0, 7);
  return withContractEnds(written, contracts).map((t, i) =>
    written[i]?.to === undefined && t.to !== undefined && t.to >= now ? (written[i] as Tenancy) : t,
  );
}

/**
 * Every settlement period of the live contracts of the apartment, oldest first, once each, as the
 * core reads them (`contractPeriods`, R550: a period cut by a change of contract is one, or two
 * parts when the tenants change there). A contract the settlement cannot read is left out (the
 * Home says why); a label the core refuses (`ambiguous-period`) is listed once over its months.
 */
export function periodsOf(
  contracts: readonly Contract[],
  annualitaStart: Parameters<typeof settlementPeriods>[1],
  tenancies: readonly Tenancy[],
): PeriodChoice[] {
  const byLabel = new Map<string, PeriodChoice>();
  for (const p of contractPeriods(contracts, annualitaStart, tenancies, { skipUnreadable: true })) {
    const known = byLabel.get(p.label);
    byLabel.set(p.label, {
      label: p.label,
      from: known === undefined || p.from < known.from ? p.from : known.from,
      to: known === undefined || p.to > known.to ? p.to : known.to,
      settlement: known?.settlement ?? p.settlement,
    });
  }
  return [...byLabel.values()].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/**
 * Reads the periods of the apartment, picks `periodLabel` or (choice 1) the latest period over
 * and not yet settled, else the one holding today, else the latest; then computes it.
 */
export async function loadSettlementData(
  store: Store,
  query: { apartmentId: string; periodLabel?: string; today: ISODate },
): Promise<SettlementData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === query.apartmentId && a.deleted !== true,
    );
    if (apartment === undefined) return { status: 'missing' };
    const allContracts = (await loadAll(store, 'contract', ContractSchema)).records;
    const contracts = allContracts.filter(
      (c) => c.apartmentId === apartment.id && c.deleted !== true,
    );
    const periods = periodsOf(
      contracts,
      apartment.annualitaStart,
      (await loadAll(store, 'tenancy', TenancySchema)).records,
    );
    const month = query.today.slice(0, 7) as YearMonth;
    const closingOfPeriod = (label: string) =>
      loadPeriodClosing(store, { apartmentId: apartment.id, periodLabel: label }, query.today);
    // Choice 1: the latest period over and not settled; a period the core refuses is skipped.
    const seen = new Map<string, Awaited<ReturnType<typeof closingOfPeriod>>>();
    let chosen = periods.find((p) => p.label === query.periodLabel);
    if (chosen === undefined) {
      for (const p of [...periods].reverse().filter((x) => x.to < month)) {
        let closing;
        try {
          closing = await closingOfPeriod(p.label);
        } catch (error) {
          // A contract the settlement cannot read: this period is skipped.
          if (error instanceof RangeError || error instanceof SettlementInputError) continue;
          throw error;
        }
        seen.set(p.label, closing);
        if (closing.status === 'refused') continue;
        if (closing.status === 'open' || closing.state !== 'saldato') {
          chosen = p;
          break;
        }
      }
    }
    chosen ??= periods.find((p) => p.from <= month && month <= p.to) ?? periods.at(-1);
    if (chosen === undefined) return { status: 'no-period' };
    const { label } = chosen;
    const refused = (reason: 'ambiguous' | 'not-computable'): SettlementData => ({
      status: 'period-refused',
      reason,
      label,
      periods,
    });
    let loaded;
    try {
      loaded = await loadExcelInput(store, { apartmentId: apartment.id, periodLabel: label });
    } catch (error) {
      if (error instanceof RangeError) return refused('not-computable');
      throw error;
    }
    if (loaded.status === 'refused') {
      if (loaded.reason === 'inconsistent-store') return { status: 'inconsistent' };
      return refused(loaded.reason === 'ambiguous-period' ? 'ambiguous' : 'not-computable');
    }
    let result;
    try {
      result = calcConguaglio(loaded.input);
    } catch (error) {
      if (error instanceof SettlementInputError) return refused('not-computable');
      throw error;
    }
    // Live or reopened (choice 3 of user1): the core's closing, whatever its state.
    let closing;
    try {
      closing = seen.get(label) ?? (await closingOfPeriod(label));
    } catch (error) {
      if (error instanceof RangeError || error instanceof SettlementInputError) {
        return refused('not-computable');
      }
      throw error;
    }
    const closed =
      closing.status === 'closed' || closing.status === 'reopened' ? closing : undefined;
    const written = (await loadAll(store, 'tenancy', TenancySchema)).records;
    return {
      status: 'loaded',
      view: settlementView(
        loaded.input,
        result,
        closed,
        depositTenancies(written, allContracts, query.today),
        allContracts,
      ),
      periods,
      apartmentName: apartment.name,
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    if (error instanceof SettlementInputError) return { status: 'not-computable' };
    throw error;
  }
}

export interface SettlementIo {
  store: TauriStore;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** What an action did, in words for the screen (never the core's text, R386). */
/** `undo`: the operations written, oldest first, that the message offers to undo (R518). */
/** `gone` (R594): the record the write was about is no longer there, so the page is read again. */
export type ActionOutcome =
  { ok: true; text: string; undo?: readonly string[] } | { ok: false; text: string; gone?: true };

/** The operation a write of the core made, for «Annulla» in its message (R518). */
export const undoOf = (result: object): { undo?: readonly string[] } =>
  'operationId' in result && typeof result.operationId === 'string'
    ? { undo: [result.operationId] }
    : {};

type MarkRefusal = Extract<MarkCloseResult, { status: 'refused' }>['reason'];
const AGAIN = 'Non è stato possibile salvare. Riprova tra poco.';
const STALE = 'I dati sono cambiati: apri di nuovo il conguaglio e riprova.';
const MARK_REFUSALS: Record<MarkRefusal, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'not-closed': 'Il conguaglio non è chiuso: il saldo si segna dopo la chiusura.',
  'unknown-tenant': 'Questo inquilino non è nel conguaglio chiuso.',
  'unknown-movement': STALE,
  'missing-reason': AGAIN,
  'no-supplementary': 'Per questo inquilino non resta niente da segnare.',
  'nothing-to-check': STALE,
  'nothing-to-mark': STALE,
  'invalid-input': STALE,
  'use-supplementary': STALE,
  'invalid-amount': 'Scrivi un importo più di zero.',
  'over-remaining': "L'importo è più di quanto resta.",
};

const overText = (left: Cents): string =>
  `L'importo è più di quanto resta (${formatEuro(left)}): un pagamento in più si registra come pagamento, non come saldo.`;
/** The words of a refused mark; `over-remaining` says how much is left (E2). */
const markRefusal = (result: Extract<MarkCloseResult, { status: 'refused' }>): string =>
  result.reason === 'over-remaining'
    ? overText(Math.abs(result.left) as Cents)
    : MARK_REFUSALS[result.reason];

/**
 * «Segna saldato» (P4a, choice 2): the whole of what is left, so the main settlement and then,
 * if one is left too, the supplementary. #29: with `amount` (positive) only that much, to the main
 * first and then to the supplementary (proposal, as R428); a main and a supplementary of opposite
 * sign net: the amount reduces the net, the smaller part is marked whole and the larger by the
 * amount plus the smaller (Q2 A, R538, as `depositMarks`). `undo` lists the operations written,
 * oldest first.
 */
export async function markSettled(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; row: TenantRow; on: ISODate; amount?: Cents },
): Promise<ActionOutcome> {
  const { row } = input;
  const mark = (supplementary: boolean, amount?: number) =>
    markTenantSettled(
      io.store,
      {
        apartmentId: input.apartmentId,
        periodLabel: input.periodLabel,
        tenantId: row.tenantId,
        on: input.on,
        ...(supplementary ? { supplementary: true } : {}),
        ...(amount === undefined ? {} : { amount: amount as Cents }),
      },
      io.profileId,
      io.clock,
      io.newId,
    );
  const settle = row.settle;
  if (settle === undefined) return { ok: false, text: MARK_REFUSALS['no-supplementary'] };
  const [m, s] = [Math.abs(settle.main), Math.abs(settle.supplementary)];
  const opposite = m !== 0 && s !== 0 && Math.sign(settle.main) !== Math.sign(settle.supplementary);
  // What the amount can reach: both parts together, or their net when the signs differ (Q2 A).
  const limit = opposite ? Math.abs(m - s) : m + s;
  if (input.amount !== undefined && input.amount > limit) {
    return { ok: false, text: overText(limit as Cents) };
  }
  // Opposite signs: the whole net, or no amount, marks both parts whole.
  const asked = opposite && input.amount === limit ? undefined : input.amount;
  const mainBig = m > s;
  // Opposite: the smaller part is marked whole, the larger by the amount plus the smaller (R538).
  const mainPart =
    asked === undefined ? m : opposite ? (mainBig ? asked + s : m) : Math.min(asked, m);
  const supPart =
    asked === undefined ? s : opposite ? (mainBig ? s : asked + m) : Math.max(asked - m, 0);
  const rest = asked === undefined ? 0 : limit - asked;
  const undo: string[] = [];
  const written = (result: object) => undo.push(...(undoOf(result).undo ?? []));
  const outcome = (text: string): ActionOutcome => ({
    ok: true,
    text,
    ...(undo.length === 0 ? {} : { undo }),
  });
  if (mainPart !== 0) {
    const main = await mark(false, asked === undefined ? undefined : mainPart);
    if (main.status === 'refused') return { ok: false, text: markRefusal(main) };
    written(main);
  }
  if (supPart !== 0) {
    const sup = await mark(true, asked === undefined ? undefined : supPart);
    // Nothing written: what the screen offered is not what the core would mark.
    if (sup.status === 'unchanged' && mainPart === 0) return { ok: false, text: STALE };
    if (sup.status === 'refused') {
      return mainPart === 0
        ? { ok: false, text: markRefusal(sup) }
        : outcome(
            `Saldo di ${row.name} segnato; il conguaglio supplementare non si è potuto segnare: riprova.`,
          );
    }
    written(sup);
  }
  if (opposite && asked !== undefined) {
    // What is left of each, signed as the panel shows it: no amount stays hidden in the text.
    const larger = mainBig ? settle.main : settle.supplementary;
    const left = formatEuro(((larger > 0 ? 1 : -1) * rest) as Cents);
    return outcome(`Saldo parziale di ${row.name} segnato: resta da segnare ${left}.`);
  }
  return outcome(
    rest > 0
      ? `Saldo parziale di ${row.name} segnato: restano ${formatEuro(rest as Cents)}.`
      : `Saldo di ${row.name} segnato.`,
  );
}

/** A line of a refused closing, and where it is fixed when that page exists (plan 83). */
export interface CloseLine {
  text: string;
  target?: { tab: 'bollette' | 'condominio' } | { tenantId: string } | { page: 'scadenze' };
}

/** «Chiudi il conguaglio»: the words of the outcome, with the lines of a `cannot-close`. */
export type CloseOutcome = ActionOutcome & { lines?: CloseLine[] };

const BILL_WORDS: Record<Bill['category'], string> = {
  elettricita: 'della luce',
  gas: 'del gas',
  acqua: "dell'acqua",
  internet: 'di internet',
  altro: 'di altro tipo',
};

const WAITING_WORDS: Record<CloseWaiting, string> = {
  debit: 'in attesa di pagamento',
  unverified: 'da verificare',
  'amount-differs': 'importo diverso',
  'owner-share': 'la parte della proprietà è maggiore della rata',
  recovery: 'il recupero aspetta il pagamento della rata',
};

/**
 * The lines of what holds the period open (`cannot-close`), in the order of the core: rents and
 * flat charges month by month, then the items with their reason. Pure.
 */
export function closeLines(
  missing: readonly CloseMissing[],
  input: Pick<ExcelInput, 'tenants' | 'bills' | 'instalments'>,
): CloseLine[] {
  return missing.map((m): CloseLine => {
    if (m.kind !== 'item') {
      const name = input.tenants.find((t) => t.id === m.tenantId)?.name ?? 'Inquilino senza scheda';
      const what = m.kind === 'rent' ? 'Affitto' : 'Forfait';
      return {
        text: `${what} di ${monthName(m.month)} di ${name}: mancano ${formatEuro(m.amount)}.`,
        target: { tenantId: m.tenantId },
      };
    }
    const why = WAITING_WORDS[m.reason];
    if (m.itemType === 'bill') {
      const bill = input.bills.find((b) => b.id === m.itemId);
      // A credit note waits for money coming in: the words only, not what holds the period.
      const waits =
        bill !== undefined && bill.amount < 0 && m.reason === 'debit'
          ? "in attesa dell'accredito"
          : why;
      return {
        text:
          bill === undefined
            ? `Una bolletta: ${why}.`
            : // Supplier and amount: two bills of one type and period are told apart.
              `Bolletta ${BILL_WORDS[bill.category]} ${bill.supplier} di ${formatEuro(bill.amount)} dal ${day(bill.periodStart)} al ${day(bill.periodEnd)}: ${waits}.`,
        target: { tab: 'bollette' },
      };
    }
    const rate = input.instalments.find((i) => i.id === m.itemId);
    if (rate === undefined) return { text: `Una rata: ${why}.` };
    const text = `Rata ${String(rate.rateIndex)} ${rate.kind === 'tari' ? 'della TARI' : 'del condominio'}, scadenza ${day(rate.dueDate)}: ${why}.`;
    // The TARI rates are in «Scadenze e pagamenti».
    return {
      text,
      target: rate.kind === 'condominio' ? { tab: 'condominio' } : { page: 'scadenze' },
    };
  });
}

type CloseRefusal = Exclude<
  Extract<ClosePeriodResult, { status: 'refused' }>['reason'],
  'cannot-close' | 'tari-december-missing'
>;
const CLOSE_REFUSALS: Record<CloseRefusal, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'unknown-apartment': STALE,
  'unknown-period': STALE,
  'ambiguous-period': 'Due contratti danno a questo periodo date diverse: controlla i contratti.',
  'already-closed': 'Il conguaglio è già chiuso.',
  'settlement-error': 'Il conguaglio di questo periodo non si può calcolare: controlla le rate.',
};

/**
 * «Chiudi il conguaglio» (R-G12, plan 83): `closePeriod`, whose refusals say why, a line for each
 * rent, flat charge or item still missing.
 */
export async function closeSettlement(
  io: SettlementIo,
  query: { apartmentId: string; periodLabel: string },
): Promise<CloseOutcome> {
  const result = await closePeriod(io.store, query, io.profileId, io.clock, io.newId);
  const named =
    result.status === 'refused'
      ? result.reason === 'cannot-close'
      : result.depositSettled !== undefined;
  if (!named) return closeOutcome(result);
  const loaded = await loadExcelInput(io.store, query);
  return closeOutcome(result, loaded.status === 'ok' ? loaded.input : undefined);
}

/** E7: the returned deposit marked the settlement of these tenants in the closing. */
function depositSentence(ids: readonly string[] | undefined, input?: Pick<ExcelInput, 'tenants'>) {
  if (ids === undefined || ids.length === 0) return [];
  const names = ids.map(
    (id) => input?.tenants.find((t) => t.id === id)?.name ?? 'Inquilino senza scheda',
  );
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)}` : names[0];
  return [
    names.length > 1
      ? `I saldi di ${list} sono segnati con la caparra.`
      : `Il saldo di ${list} è segnato con la caparra.`,
  ];
}

/**
 * The words of a closing (pure): closed, with what the closing warns of; refused, a sentence, or
 * the list of what is missing read with `input` (without it, the data changed in between).
 */
export function closeOutcome(
  result: ClosePeriodResult,
  input?: Pick<ExcelInput, 'tenants' | 'bills' | 'instalments'>,
): CloseOutcome {
  if (result.status === 'closed') {
    const rents = result.rentMissing?.length ?? 0;
    return {
      ok: true,
      text: [
        'Conguaglio chiuso.',
        ...(rents === 0
          ? []
          : [
              `${rents === 1 ? 'Un canone non incassato resta' : `${String(rents)} canoni non incassati restano`} nel conguaglio come «Canone non incassato».`,
            ]),
        ...(result.rentExcesses === undefined || result.rentExcesses.length === 0
          ? []
          : ['Ci sono affitti pagati in più da decidere in Da rivedere.']),
        ...depositSentence(result.depositSettled, input),
      ].join(' '),
    };
  }
  if (result.reason === 'tari-december-missing') {
    // R3: a December of the shared TARI notice not debited yet, a line like the others.
    return {
      ok: false,
      text: 'Il conguaglio non si può ancora chiudere:',
      lines: [
        {
          text: `Avviso TARI di ${monthName(result.month)}: in attesa di pagamento.`,
          target: { page: 'scadenze' },
        },
      ],
    };
  }
  if (result.reason !== 'cannot-close') return { ok: false, text: CLOSE_REFUSALS[result.reason] };
  if (input === undefined) return { ok: false, text: STALE };
  return {
    ok: false,
    text: 'Il conguaglio non si può ancora chiudere:',
    lines: closeLines(result.missing, input),
  };
}

/**
 * «Riapri il conguaglio» (plan 88, answers 1 and 7 of user1, 9 Dec 2026): `reopenPeriod` on `on`
 * for `reason`. The snapshot stays in the history; a later closing takes a new one (R5).
 */
export async function reopenSettlement(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; reason: string; on: ISODate },
): Promise<ActionOutcome> {
  const result = await reopenPeriod(io.store, input, io.profileId, io.clock, io.newId);
  if (result.status === 'saved') {
    return { ok: true, text: 'Conguaglio riaperto: il calcolo è di nuovo provvisorio.' };
  }
  if (result.status === 'unchanged') return { ok: false, text: STALE };
  const own: Partial<Record<MarkRefusal, string>> = {
    'not-closed': 'Il conguaglio non è chiuso: non c’è niente da riaprire.',
    'missing-reason': 'Scrivi il motivo della riapertura.',
  };
  return { ok: false, text: own[result.reason] ?? markRefusal(result) };
}

/** «Segna inviato»: the settlement was sent to the tenants today (F1). */
export async function markSent(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; on: ISODate },
): Promise<ActionOutcome> {
  const result = await markPeriodSent(io.store, input, io.profileId, io.clock, io.newId);
  if (result.status === 'refused') return { ok: false, text: markRefusal(result) };
  return { ok: true, text: 'Conguaglio segnato come inviato.' };
}

/** The words of an Excel written or refused (never the core's text). */
export function excelText(result: DocumentResult): ActionOutcome {
  if (result.status === 'written') {
    if (result.unchanged === true) {
      return {
        ok: true,
        text: `L'Excel in ${result.path} è già aggiornato: non c'era niente di nuovo da salvare.`,
      };
    }
    // M6: on macOS the file is replaced under an open Excel, which would save the old numbers back.
    const kept =
      result.version === undefined
        ? ''
        : " La versione di prima è in _app/excel_versioni. Se l'Excel era aperto, chiudilo senza salvare e riaprilo.";
    return { ok: true, text: `Excel salvato in ${result.path}.${kept}` };
  }
  const reason = result.status === 'failed' ? undefined : result.reason;
  const texts: Partial<Record<DocumentRefusalReason, string>> = {
    // Plan 90: only a file that appears between the check and the write.
    'file-exists': 'Un file con lo stesso nome è appena comparso: riprova.',
    'newer-data': 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    'missing-tenant': 'Manca la scheda di un inquilino del periodo: aggiungila e riprova.',
    'settlement-input': 'Il conguaglio di questo periodo non si può calcolare: controlla le rate.',
    'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
    'ambiguous-period': 'Due contratti danno a questo periodo date diverse: controlla i contratti.',
    'bad-periods': 'Le date del periodo non si possono usare: controlla i contratti.',
    'bad-default-folder':
      "La cartella dell'Excel non si può usare: controlla che non ci sia un file con lo stesso nome.",
    'write-interrupted':
      "La scrittura dell'Excel si è interrotta: cancella il file a metà nella cartella Excel e riprova.",
    'old-unreadable':
      "Robin non ha potuto leggere l'Excel che c'è già: controlla il file e riprova; non è stato toccato.",
    'version-failed':
      "Robin non ha potuto conservare l'Excel di prima in _app/excel_versioni: l'Excel non è stato rifatto ed è rimasto com'era.",
    'replace-failed':
      "Robin non ha potuto sostituire l'Excel: forse è aperto in un altro programma. Chiudilo e riprova; la versione di prima è già in _app/excel_versioni.",
  };
  const text = reason === undefined ? undefined : texts[reason];
  return { ok: false, text: text ?? "Non è stato possibile creare l'Excel." };
}

/**
 * «Esporta Excel»: the tenants' file of the period in Robin's own folder (plan 94); one already
 * there is kept in `_app/excel_versioni` before the new one takes its place (plan 90).
 */
export async function exportExcel(
  io: SettlementIo,
  input: { apartmentId: string; period: { label: string; from: YearMonth }; today: ISODate },
): Promise<ActionOutcome> {
  const { apartmentId, period, today } = input;
  return excelText(
    await writeConguaglioExcel(io.store, {
      apartmentId,
      periodLabel: period.label,
      today,
      at: localStamp(io.clock()),
    }),
  );
}

/**
 * «Salva come .txt»: next to the period's Excel where it is or will be (plan 78), the period
 * folder for the old `…/Excel` place; dated, never over an existing file.
 */
export async function saveMessage(
  io: SettlementIo,
  input: {
    apartmentId: string;
    period: { label: string; from: YearMonth };
    today: ISODate;
    text: string;
  },
): Promise<ActionOutcome> {
  try {
    await refuseNewerData(io.store);
  } catch {
    return {
      ok: false,
      text: 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    };
  }
  const failed = { ok: false, text: 'Non è stato possibile salvare il messaggio.' } as const;
  let place;
  try {
    const apartment = (await loadAll(io.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === input.apartmentId,
    );
    if (apartment === undefined) return failed;
    place = await excelPlace(io.store, apartment, input.period);
  } catch {
    return failed;
  }
  const slash = place.path.lastIndexOf('/');
  const name = /^Conguaglio_(.+)\.xlsx$/.exec(place.path.slice(slash + 1));
  // Never the text over the Excel path, should its name ever change.
  if (name === null) return failed;
  const folder = place.path.slice(0, slash).replace(/\/Excel$/, '');
  const path = `${folder}/Messaggio_conguaglio_${name[1] ?? ''}_${input.today}.txt`;
  const outcome = await io.store.writeNewFile(path, new TextEncoder().encode(input.text));
  if (outcome === 'written') {
    return { ok: true, text: `Messaggio salvato in ${path.normalize('NFC')}.` };
  }
  return outcome === 'file-exists'
    ? {
        ok: false,
        text: "Il messaggio di oggi c'è già: spostalo o rinominalo per farne uno nuovo.",
      }
    : outcome === 'write-interrupted'
      ? {
          ok: false,
          text: 'La scrittura si è interrotta: cancella il file a metà e riprova.',
        }
      : { ok: false, text: 'Non è stato possibile salvare il messaggio.' };
}
