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

const BLOCKED = 'La cartella va controllata: per ora non si può scrivere.';
const rows = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** The sentence of each outcome of the core. */
export function pastImportText(result: ImportPastResult): ActionOutcome {
  if (result.status === 'imported') {
    const skipped =
      result.skipped === 0
        ? ''
        : ` ${rows(result.skipped, 'riga era già importata ed è stata lasciata fuori', 'righe erano già importate e sono state lasciate fuori')}.`;
    return {
      ok: true,
      text:
        `Annualità importata: ${rows(result.bills, 'bolletta', 'bollette')}, ` +
        `${rows(result.settlements, 'riga', 'righe')} di conguaglio.${skipped}`,
      ...undoOf(result),
    };
  }
  switch (result.reason) {
    case 'overlap':
      return {
        ok: false,
        text: `Questi mesi sono già nei periodi che Robin gestisce (${result.periodLabels.join(', ')}): scegli mesi che finiscono prima.`,
      };
    case 'nothing-new':
      return { ok: false, text: 'Queste righe sono già tutte importate: niente di nuovo.' };
    case 'empty':
      return { ok: false, text: 'Non resta nessuna riga da importare.' };
    case 'invalid':
      return { ok: false, text: 'Controlla il nome e i mesi dell’annualità.' };
    case 'contracts':
      return {
        ok: false,
        text: 'Prima vanno controllati i contratti dell’appartamento: Robin non sa quali mesi gestisce.',
      };
    case 'unknown-apartment':
      return { ok: false, text: 'L’appartamento non c’è più: ricarica la pagina.' };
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
    return {
      ok: false,
      text: 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    };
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

const MISSING_WORDS: [keyof PastSummary['missing'], string][] = [
  ['type', 'il tipo'],
  ['amount', 'l’importo'],
  ['finalAmount', 'l’importo finale'],
  ['issueDate', 'la data di emissione'],
  ['months', 'i mesi'],
];

/** What the file lacks, in words: «il tipo in 2 bollette, …; nessun foglio Conguagli». */
export function missingText(summary: PastSummary): string | undefined {
  const parts = MISSING_WORDS.flatMap(([key, words]) => {
    const n = summary.missing[key];
    if (n === undefined) return [];
    return [
      `${words} ${n === summary.bills ? 'in tutte' : `in ${rows(n, 'bolletta', 'bollette')}`}`,
    ];
  });
  if (summary.settlements === undefined) parts.push('nessun foglio Conguagli');
  return parts.length === 0 ? undefined : `Non nel file: ${parts.join(', ')}.`;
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
