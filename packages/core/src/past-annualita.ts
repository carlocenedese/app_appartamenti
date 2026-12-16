/**
 * Plan 95 (request of user1, 10 Dec 2026: «Posso importare direttamente l'excell e le info che ci
 * sono li anche se parziali bastano?»): an annualità concluded before Robin, imported once from
 * the owners' old Excel (`readPastWorkbook`), closed and read only. Its bills and settlement rows
 * never enter a settlement, a matching, an Excel, a reopening or any calculation: only «Storico»
 * (`pastSummary`) and the consumption alarm (`pastComparables`, as earlier bills) read them.
 */
import { CATEGORY_ORDER, type CostCategory } from './conguaglio';
import type { Comparable } from './consumption';
import { commitChange, writesBlocked } from './journal';
import { contractPeriods } from './contract';
import { ApartmentSchema, ContractSchema, PastAnnualitaSchema, TenancySchema } from './model';
import type { PastAnnualita, PastBill, PastCategory, PastSettlement } from './model';
import { cents, type Cents } from './money';
import { isoDate, lastDayOfMonth, type YearMonth } from './period';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { compareText, foldText } from './text';

export interface ImportPastInput {
  apartmentId: string;
  /** Chosen by the user (the proposal of the reader, changed or not). */
  label: string;
  from: YearMonth;
  to: YearMonth;
  fileName?: string;
  /** The rows the user kept. */
  bills: PastBill[];
  settlements: PastSettlement[];
}

export type ImportPastResult =
  | {
      status: 'imported';
      operationId: string;
      recordId: string;
      bills: number;
      settlements: number;
      /** Rows left out because an earlier import of the apartment has them already. */
      skipped: number;
    }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'unknown-apartment'
        | 'invalid'
        | 'empty'
        | 'nothing-new'
        /** A contract of the apartment whose periods Robin cannot read: which months it manages is unknown. */
        | 'contracts';
    }
  /** The months fall in settlement periods Robin manages for the apartment. */
  | { status: 'refused'; reason: 'overlap'; periodLabels: string[] };

/** The live imported annualità of an apartment, oldest first. */
export async function loadPastAnnualita(
  store: Store,
  apartmentId: string,
): Promise<PastAnnualita[]> {
  return (await loadAll(store, 'pastAnnualita', PastAnnualitaSchema)).records
    .filter((r) => r.apartmentId === apartmentId)
    .sort((a, b) => compareText(a.from, b.from) || compareText(a.id, b.id));
}

/**
 * A bill is the same when code, kind, amount, issue date and period are (case and spaces aside):
 * the same flat fee of another period is another bill. The period is its months when read (the
 * same months written another way are the same), else its text. A row with no code, no issue
 * date and no months has nothing to tell it from the same fee of another year: never compared
 * (`undefined`), always kept.
 */
const billKey = (b: PastBill): string | undefined =>
  b.code === undefined && b.issueDate === undefined && b.from === undefined
    ? undefined
    : JSON.stringify([
        foldText(b.code ?? ''),
        foldText(b.type ?? ''),
        b.amount ?? null,
        b.issueDate ?? null,
        b.from === undefined ? foldText(b.periodText ?? '') : [b.from, b.to],
      ]);
const settlementKey = (r: PastSettlement): string => JSON.stringify({ ...r, row: 0 });

/**
 * Leaves out the rows an earlier import has, one for one (two equal rows of one file are two
 * months of the same flat fee, so a file is never compared with itself). The earlier imports
 * that had some are `from`.
 */
function newRows<T>(
  rows: readonly T[],
  earlier: readonly PastAnnualita[],
  keyOf: (r: T) => string | undefined,
  of: (p: PastAnnualita) => readonly T[],
) {
  const left = new Map<string, string[]>();
  for (const p of earlier) {
    for (const r of of(p)) {
      const key = keyOf(r);
      if (key !== undefined) left.set(key, [...(left.get(key) ?? []), p.id]);
    }
  }
  const kept: T[] = [];
  const from = new Set<string>();
  for (const r of rows) {
    const key = keyOf(r);
    const holder = key === undefined ? undefined : left.get(key)?.shift();
    if (holder === undefined) kept.push(r);
    else from.add(holder);
  }
  return { kept, from };
}

/**
 * «Importa annualità conclusa» (plan 95): one `annualita.import` operation writing one record,
 * undone with the journal (refused while a later import skipped rows as already in this one).
 * Refused without writing: a folder to look at (`inconsistent-store`), an apartment that is not
 * live, a label empty or months backwards (`invalid`), no rows (`empty`), months in a settlement
 * period of the apartment's contracts (`overlap`), every row already imported (`nothing-new`).
 */
export async function importPastAnnualita(
  store: Store,
  input: ImportPastInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ImportPastResult> {
  const refuse = (
    reason: Exclude<Extract<ImportPastResult, { status: 'refused' }>['reason'], 'overlap'>,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === input.apartmentId,
  );
  if (apartment === undefined) return refuse('unknown-apartment');
  if (input.bills.length === 0 && input.settlements.length === 0) return refuse('empty');
  const shape = PastAnnualitaSchema.safeParse({
    id: 'nuova',
    v: 1,
    rev: 1,
    apartmentId: input.apartmentId,
    label: input.label.trim(),
    from: input.from,
    to: input.to,
    ...(input.fileName === undefined ? {} : { fileName: input.fileName }),
    bills: input.bills,
    settlements: input.settlements,
  });
  if (!shape.success) return refuse('invalid');
  const { from, to } = shape.data;

  let periods;
  try {
    periods = contractPeriods(
      (await loadAll(store, 'contract', ContractSchema)).records.filter(
        (c) => c.apartmentId === input.apartmentId,
      ),
      apartment.annualitaStart,
      (await loadAll(store, 'tenancy', TenancySchema)).records,
    );
  } catch (error) {
    if (error instanceof RangeError) return refuse('contracts');
    throw error;
  }
  const labels = periods.filter((p) => p.from <= to && from <= p.to).map((p) => p.label);
  if (labels.length > 0) {
    return {
      status: 'refused',
      reason: 'overlap',
      periodLabels: [...new Set(labels)].sort(compareText),
    };
  }

  const earlier = await loadPastAnnualita(store, input.apartmentId);
  const newBills = newRows(shape.data.bills, earlier, billKey, (p) => p.bills);
  const newSettlements = newRows(
    shape.data.settlements,
    earlier,
    settlementKey,
    (p) => p.settlements,
  );
  if (newBills.kept.length === 0 && newSettlements.kept.length === 0) return refuse('nothing-new');
  const holders = [...new Set([...newBills.from, ...newSettlements.from])].sort(compareText);

  const operationId = newId();
  const recordId = newId();
  const record = PastAnnualitaSchema.parse({
    ...shape.data,
    id: recordId,
    bills: newBills.kept,
    settlements: newSettlements.kept,
    ...(holders.length === 0 ? {} : { dedupedAgainst: holders }),
  });
  const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
  await commitChange(
    store,
    {
      profileId,
      kind: 'annualita.import',
      apartmentId: input.apartmentId,
      summary:
        `Annualità ${record.label} importata da Excel: ` +
        `${count(record.bills.length, 'bolletta', 'bollette')}, ` +
        `${count(record.settlements.length, 'riga', 'righe')} di conguaglio.`,
      changes: [{ path: recordPath('pastAnnualita', recordId), after: record }],
    },
    clock,
    () => operationId,
  );
  return {
    status: 'imported',
    operationId,
    recordId,
    bills: record.bills.length,
    settlements: record.settlements.length,
    skipped:
      shape.data.bills.length -
      record.bills.length +
      shape.data.settlements.length -
      record.settlements.length,
  };
}

/** What «Storico» says of an imported annualità: sums of what was read, and what is missing. */
export interface PastSummary {
  bills: number;
  /** «Importo» of the bills that have one. */
  amount: Cents;
  /** «Importo finale» of the bills that have one. */
  finalAmount: Cents;
  /** How many bills lack each of these (only counts above zero). */
  missing: Partial<Record<'type' | 'amount' | 'finalAmount' | 'issueDate' | 'months', number>>;
  /** Absent when the file had no row of «Conguagli». */
  settlements?: { rows: number; forfait: Cents; paid: Cents; due: Cents };
}

const sum = (values: (Cents | undefined)[]): Cents =>
  cents(values.reduce<number>((total, v) => total + (v ?? 0), 0));

export function pastSummary(record: PastAnnualita): PastSummary {
  const { bills, settlements } = record;
  const lacking = (has: (b: PastBill) => boolean) => bills.filter((b) => !has(b)).length;
  const counts = {
    type: lacking((b) => b.type !== undefined),
    amount: lacking((b) => b.amount !== undefined),
    finalAmount: lacking((b) => b.finalAmount !== undefined),
    issueDate: lacking((b) => b.issueDate !== undefined),
    months: lacking((b) => b.from !== undefined),
  };
  return {
    bills: bills.length,
    amount: sum(bills.map((b) => b.amount)),
    finalAmount: sum(bills.map((b) => b.finalAmount)),
    missing: Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0)),
    ...(settlements.length === 0
      ? {}
      : {
          settlements: {
            rows: settlements.length,
            forfait: sum(settlements.map((r) => r.forfait)),
            paid: sum(settlements.map((r) => r.paid)),
            due: sum(settlements.map((r) => r.due)),
          },
        }),
  };
}

/** The kind of Robin's bills an imported kind is: «rifiuti» is the TARI. */
export const pastCostCategory = (category: PastCategory): CostCategory =>
  category === 'rifiuti' ? 'tari' : category;

/** Plan 96: «Importo» of one kind, for the comparison of two annualità in «Storico». */
export interface PastCategoryTotal {
  category: CostCategory;
  /** «Importo» of the rows that have one; absent when none has. */
  amount?: Cents;
  /** Rows with «Importo». */
  count: number;
  /** Rows of this kind without «Importo». */
  lacking: number;
}

/**
 * Plan 96: «Importo» (the field the consumption alarm reads) totalled by kind, in the order of
 * Bollette, only of the rows that have it. A row of no known kind is in none (Storico says how
 * many with «Non nel file: il tipo …»).
 */
export function pastByCategory(record: Pick<PastAnnualita, 'bills'>): PastCategoryTotal[] {
  return CATEGORY_ORDER.flatMap((category): PastCategoryTotal[] => {
    const rows = record.bills.filter(
      (b) => b.category !== undefined && pastCostCategory(b.category) === category,
    );
    if (rows.length === 0) return [];
    const amounts = rows.flatMap((b) => (b.amount === undefined ? [] : [b.amount]));
    return [
      {
        category,
        ...(amounts.length === 0 ? {} : { amount: sum(amounts) }),
        count: amounts.length,
        lacking: rows.length - amounts.length,
      },
    ];
  });
}

const ROBIN_KINDS = new Set(['elettricita', 'gas', 'acqua', 'internet']);

/**
 * The imported bills the consumption alarm compares with (plan 95): of a live import, with a kind
 * Robin has for bills, its months and «Importo». They have no consumption, so they are compared
 * by amount per day only (`amountOnly`), also with a bill that has one (answer of user1, 10 Dec
 * 2026: «Sì, importo al giorno»): the exact days when the period has both dates, else whole months
 * from the 1st to the last day. Id `<record>#<row>`.
 */
export function pastComparables(records: readonly PastAnnualita[]): Comparable[] {
  return records
    .filter((r) => r.deleted !== true)
    .flatMap((r) =>
      r.bills.flatMap((b) =>
        b.category === undefined ||
        !ROBIN_KINDS.has(b.category) ||
        b.from === undefined ||
        b.to === undefined ||
        b.amount === undefined
          ? []
          : [
              {
                id: `${r.id}#${String(b.row)}`,
                apartmentId: r.apartmentId,
                category: b.category,
                periodStart: b.startDate ?? isoDate(`${b.from}-01`),
                periodEnd: b.endDate ?? lastDayOfMonth(b.to),
                amount: b.amount,
                amountOnly: true,
              },
            ],
      ),
    );
}

/** `pastComparables` of every imported annualità of the store. */
export async function storedPastComparables(store: Store): Promise<Comparable[]> {
  return pastComparables((await loadAll(store, 'pastAnnualita', PastAnnualitaSchema)).records);
}
