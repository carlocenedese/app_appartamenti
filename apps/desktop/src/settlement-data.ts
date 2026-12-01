/**
 * «Conguaglio» of an apartment (Figma 08 and P4a, plan 39): one settlement period with where it
 * stands, a row for each tenant and the bills by kind, read from the core (`calcConguaglio`, and
 * `closingOf` through `loadPeriodClosing` when the period is closed), plus the actions of the tab.
 * Choices of user1 of 1 December 2026 (R428): the tab opens on the latest period over and not yet
 * settled, else on the one in course; a settlement is marked whole (no partial amount); an open
 * period shows its provisional calculation only; the message to the tenants is a text of the app.
 */
import {
  ApartmentSchema,
  CATEGORY_ORDER,
  ContractSchema,
  SettlementInputError,
  UnreadableRecordsError,
  calcConguaglio,
  excelFilePath,
  excelItems,
  formatEuro,
  isoDate,
  loadAll,
  loadExcelInput,
  loadPeriodClosing,
  markPeriodSent,
  markTenantSettled,
  monthsInPeriod,
  settlementPeriods,
} from '@bollette/core';
import type {
  Cents,
  ConguaglioResult,
  CostCategory,
  ExcelInput,
  ISODate,
  PeriodClosed,
  SettlementMode,
  Store,
  YearMonth,
} from '@bollette/core';
import { writeConguaglioExcel } from './documents';
import type { DocumentResult } from './documents';
import type { TauriStore } from './tauri-store';

/**
 * `due`: something left to receive; `settled`: nothing left, marked (closed period); `even`:
 * nothing to pay either way (open period); `refund`: to give back; `deposit`: to give back with
 * the deposit, to a tenant who left by the end of the period (decision of 26 November 2026).
 */
export type TenantState = 'due' | 'settled' | 'even' | 'refund' | 'deposit';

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
  /** What was marked settled (main and supplementary); undefined when nothing was marked. */
  paid?: Cents;
  /** What is left: the core's `remaining` when closed, else the due. */
  remaining: Cents;
  /** What a main mark would settle now; 0 once marked: the next mark is the supplementary. */
  mainRemaining: Cents;
  state: TenantState;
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
  toReturn: { amount: Cents; names: string[]; withDeposit: boolean };
  rows: TenantRow[];
  categories: { category: CostCategory; amount: Cents; count: number }[];
}

const sum = (values: readonly number[]): Cents =>
  values.reduce((total, value) => total + value, 0) as Cents;

/** The view of one period: pure, from the input and result of the core and its closing. */
export function settlementView(
  input: ExcelInput,
  result: ConguaglioResult,
  closed?: PeriodClosed,
): SettlementView {
  const { period } = input;
  const months = monthsInPeriod(isoDate(`${period.from}-01`), isoDate(`${period.to}-01`));
  const tenancies = input.tenancies.filter(
    (t) => t.deleted !== true && t.apartmentId === input.apartment.id,
  );
  const live = closed !== undefined && closed.status === 'closed' ? closed : undefined;
  const marks = (tenantId: string): number | undefined => {
    const close = input.closing;
    if (live === undefined || close === undefined) return undefined;
    const all = [...(close.settled ?? []), ...(close.supplementarySettled ?? [])].filter(
      (s) => s.tenantId === tenantId,
    );
    return all.length === 0 ? undefined : all.reduce((t, s) => t + (s.amount ?? 0), 0);
  };
  const rows = result.tenants.map((t): TenantRow => {
    const own = tenancies.filter((x) => x.tenantId === t.tenantId);
    const present = months.filter((m) => own.some((x) => x.from <= m && (x.to ?? m) >= m));
    const ledger = live?.tenants.find((r) => r.tenantId === t.tenantId);
    const remaining = ledger?.remaining ?? t.due;
    const left = own.every((x) => x.to !== undefined && x.to <= period.to);
    const paid = marks(t.tenantId);
    return {
      tenantId: t.tenantId,
      name: input.tenants.find((n) => n.id === t.tenantId)?.name ?? '',
      months: present.length,
      costs: (t.due + t.forfaitIncassato) as Cents,
      forfait: t.forfaitIncassato,
      due: t.due,
      ...(paid === undefined ? {} : { paid: paid as Cents }),
      remaining,
      mainRemaining: ledger?.mainRemaining ?? t.due,
      state:
        remaining > 0
          ? 'due'
          : remaining < 0
            ? left
              ? 'deposit'
              : 'refund'
            : live === undefined
              ? 'even'
              : 'settled',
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
          settled: rows.length - live.unsettled.length,
        };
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
      withDeposit: back.length > 0 && back.every((r) => r.state === 'deposit'),
    },
    rows,
    categories,
  };
}

/** «Marco e Sofia», «Marco, Sofia e Luca»: the first names of the tenants. */
export function namesList(names: readonly string[]): string {
  const first = names.map((n) => n.split(' ')[0] ?? n);
  return first.length <= 1
    ? (first[0] ?? '')
    : `${first.slice(0, -1).join(', ')} e ${first.at(-1) ?? ''}`;
}

/** «a Marco», «ad Anna»: the Italian «a», with its «d» before a vowel a. */
export const toWhom = (names: string): string => `${/^[aA]/.test(names) ? 'ad' : 'a'} ${names}`;

/** The message to the tenants (choice 4): the amounts of the core in one text, no IBAN. */
export function tenantMessage(view: SettlementView, apartmentName: string): string {
  const first = (name: string) => name.split(' ')[0] ?? name;
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const lines = [
    `Ciao a tutti, ecco il conguaglio ${view.label} di ${apartmentName}: costi ${formatEuro(view.costs)}, forfait versati ${formatEuro(view.forfait)}.`,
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
    };

/** Every settlement period of the live contracts of the apartment, oldest first, once each. */
function periodsOf(
  contracts: readonly { start: YearMonth; end: YearMonth; settlement: SettlementMode }[],
  annualitaStart: Parameters<typeof settlementPeriods>[1],
): PeriodChoice[] {
  const byLabel = new Map<string, PeriodChoice>();
  for (const contract of contracts) {
    let periods;
    try {
      periods = settlementPeriods(contract, annualitaStart);
    } catch {
      // A contract the settlement cannot read: its periods are left out (the Home says why).
      continue;
    }
    for (const p of periods) {
      const known = byLabel.get(p.label);
      byLabel.set(p.label, {
        label: p.label,
        from: known === undefined || p.from < known.from ? p.from : known.from,
        to: known === undefined || p.to > known.to ? p.to : known.to,
        settlement: known?.settlement ?? contract.settlement,
      });
    }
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
    const contracts = (await loadAll(store, 'contract', ContractSchema)).records.filter(
      (c) => c.apartmentId === apartment.id && c.deleted !== true,
    );
    const periods = periodsOf(contracts, apartment.annualitaStart);
    const month = query.today.slice(0, 7) as YearMonth;
    let chosen = periods.find((p) => p.label === query.periodLabel);
    if (chosen === undefined) {
      for (const p of [...periods].reverse().filter((x) => x.to < month)) {
        const closing = await loadPeriodClosing(
          store,
          { apartmentId: apartment.id, periodLabel: p.label },
          query.today,
        );
        if (!('state' in closing) || closing.state !== 'saldato') {
          chosen = p;
          break;
        }
      }
    }
    chosen ??= periods.find((p) => p.from <= month && month <= p.to) ?? periods.at(-1);
    if (chosen === undefined) return { status: 'no-period' };
    const q = { apartmentId: apartment.id, periodLabel: chosen.label };
    const loaded = await loadExcelInput(store, q);
    if (loaded.status === 'refused') {
      return { status: loaded.reason === 'inconsistent-store' ? 'inconsistent' : 'no-period' };
    }
    const result = calcConguaglio(loaded.input);
    const closing =
      loaded.input.closing === undefined
        ? undefined
        : await loadPeriodClosing(store, q, query.today);
    const closed = closing !== undefined && 'state' in closing ? closing : undefined;
    return {
      status: 'loaded',
      view: settlementView(loaded.input, result, closed),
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
export type ActionOutcome = { ok: true; text: string } | { ok: false; text: string };

const MARK_REFUSALS: Partial<Record<string, string>> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'not-closed': 'Il conguaglio non è chiuso: il saldo si segna dopo la chiusura.',
  'unknown-tenant': 'Questo inquilino non è nel conguaglio chiuso.',
  'no-supplementary': 'Per questo inquilino non resta niente da segnare.',
};
const markText = (reason: string): string =>
  MARK_REFUSALS[reason] ?? 'Non è stato possibile salvare. Riprova tra poco.';

/** «Segna saldato» (P4a): the whole remaining of the tenant, main or else supplementary. */
export async function markSettled(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; row: TenantRow; on: ISODate },
): Promise<ActionOutcome> {
  const result = await markTenantSettled(
    io.store,
    {
      apartmentId: input.apartmentId,
      periodLabel: input.periodLabel,
      tenantId: input.row.tenantId,
      on: input.on,
      ...(input.row.mainRemaining === 0 ? { supplementary: true } : {}),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status === 'refused') return { ok: false, text: markText(result.reason) };
  return { ok: true, text: `Saldo di ${input.row.name} segnato.` };
}

/** «Segna inviato»: the settlement was sent to the tenants today (F1). */
export async function markSent(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; on: ISODate },
): Promise<ActionOutcome> {
  const result = await markPeriodSent(io.store, input, io.profileId, io.clock, io.newId);
  if (result.status === 'refused') return { ok: false, text: markText(result.reason) };
  return { ok: true, text: 'Conguaglio segnato come inviato.' };
}

/** The words of a document written or refused (Excel and message). */
export function documentText(result: DocumentResult, what: string): ActionOutcome {
  if (result.status === 'written') return { ok: true, text: `${what} salvato in ${result.path}.` };
  if (result.status !== 'failed' && result.reason === 'file-exists') {
    return { ok: false, text: `${what} c'è già: spostalo o rinominalo per farne uno nuovo.` };
  }
  if (result.status !== 'failed' && result.reason === 'newer-data') {
    return { ok: false, text: 'Alcuni dati sono di una versione più nuova di Robin: aggiorna.' };
  }
  return { ok: false, text: `Non è stato possibile creare ${what.toLowerCase()}.` };
}

/** «Esporta Excel»: the tenants' file of the period, never over an existing one. */
export async function exportExcel(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; today: ISODate },
): Promise<ActionOutcome> {
  return documentText(await writeConguaglioExcel(io.store, input), "L'Excel");
}

/** «Salva come .txt»: beside the period's Excel folder, dated, never over an existing file. */
export async function saveMessage(
  io: SettlementIo,
  input: { apartmentName: string; periodLabel: string; today: ISODate; text: string },
): Promise<ActionOutcome> {
  const path = excelFilePath({ name: input.apartmentName }, { label: input.periodLabel }).replace(
    /\/Excel\/Conguaglio_([^/]+)\.xlsx$/,
    `/Messaggio_conguaglio_$1_${input.today}.txt`,
  );
  const outcome = await io.store.writeNewFile(path, new TextEncoder().encode(input.text));
  if (outcome === 'written') {
    return { ok: true, text: `Messaggio salvato in ${path.normalize('NFC')}.` };
  }
  return outcome === 'file-exists'
    ? {
        ok: false,
        text: "Il messaggio di oggi c'è già: spostalo o rinominalo per farne uno nuovo.",
      }
    : { ok: false, text: 'Non è stato possibile salvare il messaggio.' };
}
