/**
 * «Bollette» of an apartment (Figma 07, plan 37): the bills and instalments of the settlement
 * period in course, each with its state as the core counts it (`calcConguaglio`: counted when in
 * `excelItems`, waiting when in `pending`, R2), and the three amounts of the box. Choices of
 * user1 of 1 December 2026 (R426): the box adds up the amounts of the documents, so the total is
 * always counted plus waiting; the items out of the settlement are listed with their own state.
 */
import {
  RECOVERY_WAITING,
  SettlementInputError,
  UNVERIFIED,
  UnreadableRecordsError,
  billPdf,
  calcConguaglio,
  excelItems,
  expectedDebit,
  loadExcelInput,
  monthsInPeriod,
} from '@bollette/core';
import type {
  Bill,
  Cents,
  ConguaglioInput,
  ConguaglioResult,
  CostCategory,
  ISODate,
  Instalment,
  Store,
  YearMonth,
} from '@bollette/core';
import type { FiledDocument } from './open-file';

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
  /** The amount of the document (`expectedDebit`). */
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
}

const month = (date: ISODate): YearMonth => date.slice(0, 7) as YearMonth;
const sum = (rows: readonly BillRow[]) => ({
  amount: rows.reduce((total, r) => total + r.amount, 0) as Cents,
  count: rows.length,
});

export function billsList(input: ConguaglioInput, result: ConguaglioResult): BillsList {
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
    };
  };
  const instalmentRow = (i: Instalment): BillRow => ({
    itemType: 'instalment',
    id: i.id,
    category: i.kind,
    instalment: { index: i.rateIndex, count: i.rateCount, esercizio: i.esercizio },
    from: i.coversFrom,
    to: i.coversTo,
    amount: expectedDebit(i),
    dueDate: i.dueDate,
    ...stateOf('instalment', i.id, expectedDebit(i)),
  });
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

export type BillsData =
  | { status: 'loaded'; list: BillsList }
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
    return { status: 'loaded', list: billsList(loaded.input, calcConguaglio(loaded.input)) };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    if (error instanceof SettlementInputError) return { status: 'not-computable' };
    throw error;
  }
}
