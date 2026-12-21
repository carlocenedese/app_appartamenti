/**
 * «Bollette» of an apartment (Figma 07, plan 37): the bills and instalments of the settlement
 * period in course, each with its state as the core counts it (`calcConguaglio`: counted when in
 * `excelItems`, waiting when in `pending`, R2), and the three amounts of the box. Choices of
 * user1 of 1 December 2026 (R426): the box adds up the amounts of the documents, so the total is
 * always counted plus waiting; the items out of the settlement are listed with their own state.
 */
import {
  ApartmentSchema,
  BillSchema,
  ContractSchema,
  PeriodCloseSchema,
  TenancySchema,
  RECOVERY_WAITING,
  SettlementInputError,
  UNVERIFIED,
  UnreadableRecordsError,
  billPdf,
  calcConguaglio,
  excelItems,
  isLiveClose,
  loadAll,
  expectedDebit,
  loadExcelInput,
  monthsInPeriod,
} from '@bollette/core';
import { closedLocks, lockOf } from './closed-lock';
import type {
  Bill,
  Cents,
  ConguaglioInput,
  ConguaglioResult,
  CostCategory,
  ISODate,
  Instalment,
  ExcelInput,
  Store,
  TariDebit,
  YearMonth,
} from '@bollette/core';
import type { FiledDocument } from './open-file';
import { periodsOf } from './settlement-data';
import type { PeriodChoice } from './settlement-data';

/**
 * `paid`: counted, debited as the document; `different`: counted with another amount, or an
 * instalment waiting for that reason; `waiting`: no debit yet; `unchecked`: no statement covers
 * it (B1); `check`: waiting for another reason of the core; `excluded`: not in the settlement.
 */
export type BillState = 'paid' | 'different' | 'waiting' | 'unchecked' | 'check' | 'excluded';

export interface BillRow {
  itemType: 'bill' | 'instalment';
  id: string;
  category: CostCategory;
  /** What the document says: supplier and number, or kind, instalment and year. */
  supplier?: string;
  number?: string;
  instalment?: { index: number; count: number; esercizio: string };
  from: YearMonth;
  to: YearMonth;
  /** The amount of the document (`expectedDebit`); of a shared notice, the share (`expectedOf`). */
  amount: Cents;
  dueDate?: ISODate;
  debitDates: ISODate[];
  /** What was debited, only when it differs from `amount`. */
  debited?: Cents;
  state: BillState;
  /**
   * Plan 80: the PDF where Robin filed a bill (`billFileMove`); none for an instalment or one
   * document of a file with several.
   */
  document?: FiledDocument;
  /** Plan 87: a bill without a PDF, which «Collega il PDF» may link one to. */
  linkable?: true;
  /**
   * Plan 88 (answer 2 of user1): a bill whose months go outside the period, with its share of the
   * period when the core counts it (`excelItems`, «Bolletta a cavallo»).
   */
  crossing?: { inPeriod?: Cents };
  /** Review M2: the closed period that counted it; read only until that is reopened. */
  locked?: string;
  /** R547: a bill counted as marked paid by hand (no debit matched to it), with its note. */
  byHand?: { date: ISODate; note?: string };
  /** R609: how a TARI notice was split, once its debit is known. */
  tari?: TariDebit;
}

export interface BillsList {
  label: string;
  from: YearMonth;
  to: YearMonth;
  /** Most recent first: by due date, else last debit, else end of the period; then by id. */
  rows: BillRow[];
  /** Amounts of the documents: all the rows in the settlement, counted, waiting. */
  total: { amount: Cents; count: number };
  counted: { amount: Cents; count: number };
  waiting: { amount: Cents; count: number };
  /** Plan 88: the period is closed now (answer 7 of user1: the bills it counted are read only). */
  closed?: true;
}

const month = (date: ISODate): YearMonth => date.slice(0, 7) as YearMonth;
const sum = (rows: readonly BillRow[]) => ({
  amount: rows.reduce((total, r) => total + r.amount, 0) as Cents,
  count: rows.length,
});

export function billsList(
  input: ConguaglioInput & Pick<ExcelInput, 'tari' | 'shares'>,
  result: ConguaglioResult,
): BillsList {
  const { apartment, period } = input;
  const periodMonths = new Set(
    monthsInPeriod(`${period.from}-01` as ISODate, `${period.to}-01` as ISODate),
  );
  const touches = (from: YearMonth, to: YearMonth) =>
    monthsInPeriod(`${from}-01` as ISODate, `${to}-01` as ISODate).some((m) => periodMonths.has(m));
  const key = (itemType: string, id: string) => `${itemType}\u0000${id}`;
  const counted = new Map(excelItems(input, result).map((i) => [key(i.itemType, i.itemId), i]));
  // A recovery waiting is on an extraordinary instalment, the owner's: out of the settlement (R3).
  const pending = new Map(
    result.pending
      .filter((p) => p.reason !== RECOVERY_WAITING)
      .map((p) => [key(p.itemType, p.itemId), p]),
  );
  // The debits of an item still pending for a reason (an instalment debited with another amount).
  const debited = new Map<string, ISODate[]>();
  for (const m of input.matches) {
    if (m.deleted === true || !m.confirmed || m.by === 'assumed' || m.part !== 'amount') continue;
    const k = key(m.itemType, m.itemId);
    debited.set(k, [...new Set([...(debited.get(k) ?? []), m.transactionDate])].sort());
  }

  const stateOf = (
    itemType: string,
    id: string,
    amount: Cents,
  ): Pick<BillRow, 'state' | 'debitDates' | 'debited'> => {
    const item = counted.get(key(itemType, id));
    if (item !== undefined) {
      // For an instalment the item gives the tenants' part, not the debit: only bills compare.
      const different = itemType === 'bill' && item.amount !== amount;
      return {
        state: different ? 'different' : 'paid',
        debitDates: item.debitDates,
        ...(different ? { debited: item.amount } : {}),
      };
    }
    const waiting = pending.get(key(itemType, id));
    if (waiting === undefined) return { state: 'excluded', debitDates: [] };
    const state: BillState =
      waiting.reason === undefined
        ? 'waiting'
        : waiting.reason === UNVERIFIED
          ? 'unchecked'
          : waiting.reason === 'importo diverso'
            ? 'different'
            : 'check';
    return { state, debitDates: debited.get(key(itemType, id)) ?? [] };
  };

  const own = <T extends { apartmentId: string; deleted?: boolean }>(records: readonly T[]) =>
    records.filter((r) => r.deleted !== true && r.apartmentId === apartment.id);
  const billRow = (bill: Bill): BillRow => {
    const pdf = billPdf(apartment, bill);
    const outside = monthsInPeriod(bill.periodStart, bill.periodEnd).some(
      (m) => !periodMonths.has(m),
    );
    const share = counted.get(key('bill', bill.id))?.inPeriod;
    return {
      itemType: 'bill',
      id: bill.id,
      category: bill.category,
      supplier: bill.supplier,
      ...(bill.number === undefined ? {} : { number: bill.number }),
      from: month(bill.periodStart),
      to: month(bill.periodEnd),
      amount: expectedDebit(bill),
      ...(bill.dueDate === undefined ? {} : { dueDate: bill.dueDate }),
      ...stateOf('bill', bill.id, expectedDebit(bill)),
      // One document of a file with several never moves (R315): nothing filed to open.
      ...(pdf === undefined
        ? { linkable: true as const }
        : bill.fileDocument === undefined
          ? { document: { path: pdf.filed, fileHash: pdf.fileHash } }
          : {}),
      ...(outside ? { crossing: share === undefined ? {} : { inPeriod: share } } : {}),
      ...(bill.paidByHand !== undefined &&
      counted.has(key('bill', bill.id)) &&
      !debited.has(key('bill', bill.id))
        ? { byHand: bill.paidByHand }
        : {}),
    };
  };
  const instalmentRow = (i: Instalment): BillRow => {
    const tari = input.tari?.get(i.id);
    const amount = input.shares?.get(i.id) ?? expectedDebit(i);
    return {
      itemType: 'instalment',
      id: i.id,
      category: i.kind,
      instalment: { index: i.rateIndex, count: i.rateCount, esercizio: i.esercizio },
      from: i.coversFrom,
      to: i.coversTo,
      amount,
      dueDate: i.dueDate,
      ...stateOf('instalment', i.id, amount),
      ...(tari === undefined ? {} : { tari }),
    };
  };
  const rows = [
    ...own(input.bills).map(billRow),
    ...own(input.instalments).map(instalmentRow),
  ].filter(
    // Counted or waiting by the core, whatever its months; out of it, only when it touches the period.
    (r) => r.state !== 'excluded' || touches(r.from, r.to),
  );
  const when = (r: BillRow): string => r.dueDate ?? r.debitDates.at(-1) ?? `${r.to}-99`;
  // Most recent first; equal dates by kind and id, so a bill and an instalment never tie.
  const tie = (r: BillRow): string => `${r.itemType}\u0000${r.id}`;
  rows.sort((a, b) =>
    when(a) !== when(b)
      ? when(a) > when(b)
        ? -1
        : 1
      : tie(a) < tie(b)
        ? -1
        : tie(a) > tie(b)
          ? 1
          : 0,
  );

  const inside = rows.filter((r) => r.state !== 'excluded');
  return {
    label: period.label,
    from: period.from,
    to: period.to,
    rows,
    total: sum(inside),
    counted: sum(inside.filter((r) => counted.has(key(r.itemType, r.id)))),
    waiting: sum(inside.filter((r) => pending.has(key(r.itemType, r.id)))),
  };
}

/**
 * The lease year as a whole, in Bollette, for a contract settled every 3 or 6 months (user1,
 * 16 Dec 2026): the value of its choice is this prefix and the lease year (`annualita:2024-25`).
 */
export const LEASE_YEAR = 'annualita:';

/**
 * The lease years made of shorter periods, oldest first, each with the months it covers: quarters,
 * halves, and the parts of a lease year cut by a change of tenants (R550).
 */
export function leaseYears(
  periods: readonly PeriodChoice[],
): { label: string; from: YearMonth; to: YearMonth; periods: string[] }[] {
  const out = new Map<
    string,
    { label: string; from: YearMonth; to: YearMonth; periods: string[] }
  >();
  for (const p of periods) {
    if (p.settlement === 'intero-contratto' || !p.label.includes(', ')) continue;
    const year = p.label.split(', ')[0] ?? p.label;
    const known = out.get(year);
    out.set(year, {
      label: year,
      from: known === undefined || p.from < known.from ? p.from : known.from,
      to: known === undefined || p.to > known.to ? p.to : known.to,
      periods: [...(known?.periods ?? []), p.label],
    });
  }
  return [...out.values()];
}

/** Counted by the core in its period: paid, or paid with another amount (`debited`). */
const countedRow = (r: BillRow): boolean =>
  r.state === 'paid' || (r.state === 'different' && r.debited !== undefined);

/**
 * The bills of a lease year from the lists of its periods: a bill across two periods once, as
 * counted when a period counts it; the figures add each bill once, as `billsList` adds them.
 */
export function leaseYearList(
  year: { label: string; from: YearMonth; to: YearMonth },
  lists: readonly BillsList[],
): BillsList {
  const key = (r: BillRow): string => `${r.itemType}\u0000${r.id}`;
  // Of the periods of a bill, the one that counts it; else the one that waits for it.
  const rank = (r: BillRow): number => (countedRow(r) ? 2 : r.state === 'excluded' ? 0 : 1);
  const rows = new Map<string, BillRow>();
  for (const r of lists.flatMap((l) => l.rows)) {
    const known = rows.get(key(r));
    if (known !== undefined && rank(known) >= rank(r)) continue;
    // A share of one period says nothing of the year: a bill across it shows only that.
    const whole: BillRow = { ...r };
    delete whole.crossing;
    // As `billsList`: only a bill is a cavallo, never an instalment.
    const across = r.itemType === 'bill' && (r.from < year.from || r.to > year.to);
    rows.set(key(r), across ? { ...whole, crossing: {} } : whole);
  }
  const all = [...rows.values()];
  const when = (r: BillRow): string => r.dueDate ?? r.debitDates.at(-1) ?? `${r.to}-99`;
  all.sort((x, y) =>
    when(x) !== when(y)
      ? when(x) > when(y)
        ? -1
        : 1
      : key(x) < key(y)
        ? -1
        : key(x) > key(y)
          ? 1
          : 0,
  );
  const inside = all.filter((r) => r.state !== 'excluded');
  return {
    label: `${LEASE_YEAR}${year.label}`,
    from: year.from,
    to: year.to,
    rows: all,
    total: sum(inside),
    counted: sum(inside.filter(countedRow)),
    waiting: sum(inside.filter((r) => !countedRow(r))),
  };
}

export type BillsData =
  /** `periods`: every settlement period of the apartment, oldest first (plan 87, addendum). */
  | { status: 'loaded'; list: BillsList; periods: PeriodChoice[] }
  /**
   * As the Home, plus `missing` (no such apartment), `no-period` (no period with that label, or
   * two) and `not-computable` (the core cannot compute the settlement: `SettlementInputError`).
   */
  | {
      status:
        'unreachable' | 'inconsistent' | 'unreadable' | 'missing' | 'no-period' | 'not-computable';
    };

/** Reads and computes the settlement period `periodLabel` of the apartment. */
export async function loadBillsData(
  store: Store,
  query: { apartmentId: string; periodLabel: string },
): Promise<BillsData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  if (query.periodLabel.startsWith(LEASE_YEAR)) {
    const periods = await apartmentPeriods(store, query.apartmentId);
    const year = leaseYears(periods).find((y) => `${LEASE_YEAR}${y.label}` === query.periodLabel);
    if (year === undefined) return { status: 'no-period' };
    const lists: BillsList[] = [];
    for (const label of year.periods) {
      const one = await loadBillsData(store, { ...query, periodLabel: label });
      // A period the settlement cannot find (two contracts with it) leaves the others to show.
      if (one.status === 'no-period') continue;
      if (one.status !== 'loaded') return one;
      lists.push(one.list);
    }
    if (lists.length === 0) return { status: 'no-period' };
    return { status: 'loaded', list: leaseYearList(year, lists), periods };
  }
  try {
    const loaded = await loadExcelInput(store, query);
    if (loaded.status === 'refused') {
      return {
        status:
          loaded.reason === 'inconsistent-store'
            ? 'inconsistent'
            : loaded.reason === 'unknown-apartment'
              ? 'missing'
              : 'no-period',
      };
    }
    const list = billsList(loaded.input, calcConguaglio(loaded.input));
    const locks = await closedLocks(store);
    const closed = locks.some(
      (c) => c.apartmentId === query.apartmentId && c.label === query.periodLabel,
    );
    // Review M2: a bill is read only when a live closing counted it, in any period it shows in.
    const rows = list.rows.map((r) => {
      const locked = lockOf(locks, query.apartmentId, `bill/${r.id}`, r);
      return locked === undefined ? r : { ...r, locked };
    });
    return {
      status: 'loaded',
      list: closed ? { ...list, rows, closed: true } : { ...list, rows },
      periods: await apartmentPeriods(store, query.apartmentId),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    if (error instanceof SettlementInputError) return { status: 'not-computable' };
    throw error;
  }
}

/**
 * Reads the period chosen in Bollette, else the one in course (`label`: the one read). A chosen
 * period no longer there (a contract changed) falls back to the one in course (review A-M2).
 */
export async function loadChosenBills(
  read: (label: string) => Promise<BillsData>,
  chosen: string | undefined,
  current: string | undefined,
): Promise<{ label?: string; data: BillsData }> {
  if (chosen !== undefined && chosen !== current) {
    const data = await read(chosen);
    if (data.status !== 'no-period' || current === undefined) return { label: chosen, data };
  }
  return current === undefined
    ? { data: { status: 'no-period' } }
    : { label: current, data: await read(current) };
}

type Months = Pick<Bill, 'periodStart' | 'periodEnd'>;
const touchesPeriod = (p: Pick<PeriodChoice, 'from' | 'to'>, bill: Months) =>
  p.from <= month(bill.periodEnd) && p.to >= month(bill.periodStart);

/**
 * Plan 87, addendum (user1, 8 Dec 2026): the settlement period Bollette opens after a bill is
 * added (plan 88: the bill is listed in every period its months touch, as `billsList` and the
 * closed-period guard read it): `current` when they touch it, else the latest period they touch;
 * `undefined` outside every period (then it is in Storico).
 */
export function billPeriod(
  periods: readonly Pick<PeriodChoice, 'label' | 'from' | 'to'>[],
  bill: Months,
  current?: string,
): string | undefined {
  const touched = periods.filter((p) => touchesPeriod(p, bill));
  // The lease year shown whole stays when the bill is in one of its periods (review R546).
  const year = current?.startsWith(LEASE_YEAR) ? current.slice(LEASE_YEAR.length) : undefined;
  if (year !== undefined && touched.some((p) => p.label.split(', ')[0] === year)) return current;
  return (touched.find((p) => p.label === current) ?? touched.at(-1))?.label;
}

/** The settlement periods of the live contracts of the apartment, oldest first. */
export async function apartmentPeriods(store: Store, apartmentId: string): Promise<PeriodChoice[]> {
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  if (apartment === undefined) return [];
  const contracts = (await loadAll(store, 'contract', ContractSchema)).records.filter(
    (c) => c.apartmentId === apartmentId,
  );
  return periodsOf(
    contracts,
    apartment.annualitaStart,
    (await loadAll(store, 'tenancy', TenancySchema)).records,
  );
}

/** The settlement periods of the apartment touched by the months of `bill` and closed now. */
export async function closedPeriodsOf(
  store: Store,
  periods: readonly Pick<PeriodChoice, 'label' | 'from' | 'to'>[],
  apartmentId: string,
  bill: Months,
): Promise<string[]> {
  const closes = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records.filter(
    (c) => c.apartmentId === apartmentId && isLiveClose(c),
  );
  return periods
    .filter((p) => touchesPeriod(p, bill) && closes.some((c) => c.periodLabel === p.label))
    .map((p) => p.label);
}

/**
 * A bill outside every settlement period of the apartment, for «Storico»; plan 88 (answer 3 of
 * user1): its PDF to open, or «Collega il PDF», as in Bollette.
 */
export type OutOfPeriodBill = Pick<
  BillRow,
  'id' | 'category' | 'supplier' | 'number' | 'from' | 'to' | 'amount' | 'document' | 'linkable'
> & { dueDate?: ISODate; issueDate?: ISODate };

/** The live bills of the apartment outside every settlement period, oldest first. */
export async function outOfPeriods(store: Store, apartmentId: string): Promise<OutOfPeriodBill[]> {
  const periods = await apartmentPeriods(store, apartmentId);
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  return (await loadAll(store, 'bill', BillSchema)).records
    .filter((b) => b.apartmentId === apartmentId && billPeriod(periods, b) === undefined)
    .sort((a, b) => (a.periodStart < b.periodStart ? -1 : a.periodStart > b.periodStart ? 1 : 0))
    .map((b) => {
      const pdf = apartment === undefined ? undefined : billPdf(apartment, b);
      return {
        id: b.id,
        category: b.category,
        supplier: b.supplier,
        ...(b.number === undefined ? {} : { number: b.number }),
        ...(b.issueDate === undefined ? {} : { issueDate: b.issueDate }),
        ...(b.dueDate === undefined ? {} : { dueDate: b.dueDate }),
        from: month(b.periodStart),
        to: month(b.periodEnd),
        amount: b.amount,
        // As in Bollette: one document of a file with several has nothing filed to open.
        ...(pdf === undefined
          ? { linkable: true as const }
          : b.fileDocument === undefined
            ? { document: { path: pdf.filed, fileHash: pdf.fileHash } }
            : {}),
      };
    });
}
