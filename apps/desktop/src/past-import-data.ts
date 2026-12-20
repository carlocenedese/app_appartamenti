/**
 * «Importa annualità conclusa» in «Storico» (plan 95, request of user1, 10 Dec 2026): an owners'
 * old Excel picked once (its path is never kept, plan 94), read by the core, reviewed, and written
 * as an imported annualità, read only. Storico shows it with what the file lacks.
 */
import {
  OriginalFileNameSchema,
  StatementTableSchema,
  importPastAnnualita,
  loadPastAnnualita,
  pastByCategory,
  pastSummary,
  readPastWorkbook,
  refuseNewerData,
} from '@bollette/core';
import type {
  ImportPastResult,
  PastAnnualita,
  PastBill,
  PastCategoryTotal,
  PastSummary,
  PastWorkbookRead,
  Store,
  YearMonth,
} from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { undoOf } from './settlement-data';
import { TEXT } from './past-import-data.text';

/** The workbook picked: its name (screen only) and what the core read of it. */
export interface PastFile {
  name: string;
  read: PastWorkbookRead;
}

/** `undefined`: not a table of sheets, or no register of the bills nor sheet «Conguagli» in it. */
export function readPastFile(name: string, table: unknown): PastFile | undefined {
  const parsed = StatementTableSchema.safeParse(table);
  if (!parsed.success) return undefined;
  const read = readPastWorkbook(parsed.data);
  return read.sheets.some((s) => s.used !== 'ignored') ? { name, read } : undefined;
}

/** What the review screen decided: the label and months, and the rows left out (by row). */
export interface PastChoice {
  label: string;
  from: YearMonth;
  to: YearMonth;
  leaveOut: { bills: ReadonlySet<number>; settlements: ReadonlySet<number> };
}

const BLOCKED = TEXT.blocked;

/** The sentence of each outcome of the core. */
export function pastImportText(result: ImportPastResult): ActionOutcome {
  if (result.status === 'imported') {
    return {
      ok: true,
      text: TEXT.imported(result.bills, result.settlements, result.skipped),
      ...undoOf(result),
    };
  }
  switch (result.reason) {
    case 'overlap':
      return {
        ok: false,
        text: TEXT.overlap(result.periodLabels),
      };
    case 'nothing-new':
      return { ok: false, text: TEXT.nothingNew };
    case 'empty':
      return { ok: false, text: TEXT.empty };
    case 'invalid':
      return { ok: false, text: TEXT.invalid };
    case 'contracts':
      return { ok: false, text: TEXT.contracts };
    case 'unknown-apartment':
      return { ok: false, text: TEXT.unknownApartment };
    case 'inconsistent-store':
      return { ok: false, text: BLOCKED };
  }
}

/** Writes the rows kept, with the label and months chosen. */
export async function importPastFile(
  io: SettlementIo,
  apartmentId: string,
  file: PastFile,
  choice: PastChoice,
): Promise<ActionOutcome> {
  try {
    await refuseNewerData(io.store);
  } catch {
    return { ok: false, text: TEXT.newer };
  }
  // A name the record cannot hold is left out, not a reason to refuse.
  const named = OriginalFileNameSchema.safeParse(file.name.normalize('NFC'));
  const fileName = named.success ? named.data : undefined;
  const result = await importPastAnnualita(
    io.store,
    {
      apartmentId,
      label: choice.label,
      from: choice.from,
      to: choice.to,
      ...(fileName === undefined ? {} : { fileName }),
      bills: file.read.bills.filter((b) => !choice.leaveOut.bills.has(b.row)),
      settlements: file.read.settlements.filter((r) => !choice.leaveOut.settlements.has(r.row)),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  return pastImportText(result);
}

/** An imported annualità as «Storico» shows it. */
export interface PastRow {
  id: string;
  label: string;
  from: YearMonth;
  to: YearMonth;
  summary: PastSummary;
  /** «Non nel file: …», when something is missing. */
  missing?: string;
  /** Plan 96: «Importo» by kind, for «Confronta due annualità». */
  byCategory: PastCategoryTotal[];
  /** Plan 96: the rows of the register, as read, for «Bollette (n)». */
  bills: readonly PastBill[];
}

const MISSING: readonly (keyof PastSummary['missing'])[] = [
  'type',
  'amount',
  'finalAmount',
  'issueDate',
  'months',
];

/** What the file lacks, in words: «il tipo in 2 bollette, …; nessun foglio Conguagli». */
export function missingText(summary: PastSummary): string | undefined {
  const items = MISSING.flatMap((what) => {
    const n = summary.missing[what];
    return n === undefined ? [] : [{ what, n, all: n === summary.bills }];
  });
  const noSettlements = summary.settlements === undefined;
  return items.length === 0 && !noSettlements ? undefined : TEXT.missing(items, noSettlements);
}

export async function loadPastRows(store: Store, apartmentId: string): Promise<PastRow[]> {
  return (await loadPastAnnualita(store, apartmentId)).map((record: PastAnnualita) => {
    const summary = pastSummary(record);
    const missing = missingText(summary);
    return {
      id: record.id,
      label: record.label,
      from: record.from,
      to: record.to,
      summary,
      ...(missing === undefined ? {} : { missing }),
      bills: record.bills,
      byCategory: pastByCategory(record),
    };
  });
}
