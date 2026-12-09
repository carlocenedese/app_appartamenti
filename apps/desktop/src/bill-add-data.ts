/**
 * «Aggiungi bolletta» and «Collega il PDF» in «Bollette» (plan 87, choice 1 of user1, 8 December
 * 2026): a bill typed by hand, with or without a PDF picked on the computer, and a PDF linked
 * later to a bill that has none. Robin writes a copy of the PDF where it files bills (the bills
 * folder of plan 78, else `<Appartamento>/Bollette/<Tipo>/<anno>`), at the first free name and
 * never over a file; the file picked stays where it was. Choice 2: after a save, a warning when a
 * bill of the same type and period is already there (`samePeriodBills`), never a block.
 */
import {
  ApartmentSchema,
  BillSchema,
  billFileMove,
  freeFilePath,
  hashBytes,
  holdsFile,
  linkBillFile,
  loadAll,
  monthRangeLabel,
  registerBill,
  samePeriodBills,
  suggestedFilePath,
  undoOperation,
  writesBlocked,
} from '@bollette/core';
import type { Apartment, Bill, Cents, ISODate, Store, YearMonth } from '@bollette/core';
import { billPlace, skippedYearsText, writeCopies } from './bills-folder-data';
import { apartmentPeriods, billPeriod, closedPeriodsOf } from './bills-data';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { saveErrorMessage } from './view-util';

/** What the panel asks; the bill counts in the settlement and is shared, as one read by Robin. */
export interface ManualBill {
  category: Bill['category'];
  supplier: string;
  number?: string;
  issueDate?: ISODate;
  dueDate?: ISODate;
  periodStart: ISODate;
  periodEnd: ISODate;
  /** Below zero for a credit note (plan 87, addendum). */
  amount: Cents;
  /** «Fuori conguaglio» and «Non condivisa con gli inquilini» when false; true when absent. */
  includedInConguaglio?: boolean;
  sharedWithTenants?: boolean;
}

/** A PDF picked on the computer: its name (screen only) and its bytes. */
export interface PickedPdf {
  name: string;
  bytes: Uint8Array;
}

const BLOCKED = 'La cartella va controllata: per ora non si può scrivere.';
const TAKEN = 'Questo PDF è già di un’altra bolletta.';
const NOT_COPIED =
  'Robin non ha potuto copiare il PDF nella cartella delle bollette: niente è stato salvato.';
/** Also «Conferma» in Da rivedere (review M7). */
export const NOT_ALL_COPIED =
  'Robin non ha potuto copiare il PDF nella cartella di ogni annualità della bolletta: niente è stato salvato. Le copie già fatte restano nella cartella delle bollette: toglile tu se non servono.';

/** Review I1: the undo after a failed copy failed too; the bill stays. R1-N2: which year folder. */
export const copyMissing = (year: string): string =>
  `la copia nella cartella dell’annualità ${year} non è stata fatta: copiala tu.`;
const LINK_NOT_THERE =
  'Robin non ha potuto copiare il PDF: la bolletta risulta collegata a un PDF che non è nella cartella delle bollette. Annulla il collegamento da Notifiche e riprova.';
const NOT_THERE =
  'Robin non ha potuto copiare il PDF né togliere la bolletta: la bolletta è salvata ma il suo PDF non è nella cartella delle bollette. Annullala da Notifiche e riprova.';

const month = (date: ISODate) => date.slice(0, 7) as YearMonth;

/** Choice 2 of user1: the bills of the same type and period, in words; `''` when none. */
export function samePeriodWarning(same: readonly Bill[]): string {
  if (same.length === 0) return '';
  const names = same.map(
    (b) =>
      `${b.number === undefined ? b.supplier : `${b.supplier} · N. ${b.number}`} (${monthRangeLabel(month(b.periodStart), month(b.periodEnd))})`,
  );
  return same.length === 1
    ? `Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo: ${names.join('')}.`
    : `Attenzione: ci sono già ${String(same.length)} bollette dello stesso tipo e dello stesso periodo: ${names.join('; ')}.`;
}

/** The warning for `bill` among the live bills of the folder. */
export async function samePeriodOf(store: Store, bill: Bill): Promise<string> {
  return samePeriodWarning(
    samePeriodBills((await loadAll(store, 'bill', BillSchema)).records, bill),
  );
}

/**
 * Where the PDF of `bill` goes: bills folder (year and type) or Robin's own, at a free name. The
 * name opens with the issue date; plan 88: the year folders are those of its consumption period,
 * `copies` the other lease years it touches (only in the bills folder).
 */
async function placeOf(
  io: SettlementIo,
  apartment: Apartment,
  bill: ManualBill,
  fileHash: string,
): Promise<{ file: { filePath: string; folder?: string }; copies: string[]; skipped: string[] }> {
  const issueDate = bill.issueDate ?? bill.periodEnd;
  const proposed = suggestedFilePath({ ...bill, issueDate });
  const name = proposed.split('/').pop() ?? proposed;
  const place = await billPlace(io.store, apartment, {
    date: issueDate,
    category: bill.category,
    period: { start: bill.periodStart, end: bill.periodEnd },
  });
  const draft =
    place === undefined
      ? { filePath: proposed }
      : { folder: place.folder, filePath: `${place.dir}/${name}` };
  return {
    file: { ...draft, filePath: await freeFilePath(io.store, apartment, draft, fileHash) },
    copies: place?.copies ?? [],
    skipped: place?.skipped ?? [],
  };
}

/** Writes the copy; true when the PDF is there now (written, or the same PDF already was). */
async function copied(
  io: SettlementIo,
  apartment: Apartment,
  file: { filePath: string; folder?: string },
  pdf: PickedPdf,
  fileHash: string,
): Promise<boolean> {
  const { filed } = billFileMove(apartment, file.filePath, undefined, file);
  const written = await io.store.writeNewFile(filed, pdf.bytes).catch(() => 'failed' as const);
  return (
    written === 'written' ||
    (written === 'file-exists' && (await holdsFile(io.store, filed, fileHash)))
  );
}

/**
 * Writes the copy of the PDF of a bill just written, then (plan 88) one for each other lease year
 * in `copies`; when one cannot, the write is undone, so no bill names a PDF that is not there.
 * `undefined` when all went well; else the words: `ok: false` when undone, or (review I1) when
 * the undo failed too after the PDF itself could not be written; `ok: true` when the undo failed
 * but the PDF is there and only a copy for another year is missing (the bill stays).
 */
async function copiedOrUndone(
  io: SettlementIo,
  apartment: Apartment,
  written: { bill: Bill; operationId: string },
  pdf: PickedPdf,
  copies: readonly string[],
  /** «Collega il PDF»: the words of a link, not of a new bill. */
  link = false,
): Promise<ActionOutcome | undefined> {
  const { bill } = written;
  if (bill.filePath === undefined || bill.fileHash === undefined) return undefined;
  const file = {
    filePath: bill.filePath,
    ...(bill.folder === undefined ? {} : { folder: bill.folder }),
  };
  let failed: string | undefined;
  let year: string | undefined;
  if (!(await copied(io, apartment, file, pdf, bill.fileHash))) failed = NOT_COPIED;
  else if (bill.folder !== undefined) {
    year = await writeCopies(
      io.store,
      { folder: bill.folder, copies },
      bill.filePath,
      pdf.bytes,
      bill.fileHash,
    );
    if (year !== undefined) failed = NOT_ALL_COPIED;
  }
  if (failed === undefined) return undefined;
  try {
    await undoOperation(io.store, written.operationId, io.profileId, io.clock, io.newId);
  } catch {
    return year === undefined
      ? { ok: false, text: link ? LINK_NOT_THERE : NOT_THERE }
      : { ok: true, text: copyMissing(year) };
  }
  return { ok: false, text: failed };
}

async function apartmentOf(io: SettlementIo, id: string): Promise<Apartment | undefined> {
  return (await loadAll(io.store, 'apartment', ApartmentSchema)).records.find((a) => a.id === id);
}

/** «Aggiungi bolletta»: one operation `bill.manual`, then the copy of the PDF when picked. */
export async function addBill(
  io: SettlementIo,
  apartmentId: string,
  fields: ManualBill,
  pdf?: PickedPdf,
  /** The period Bollette shows: kept when the bill touches it. */
  current?: string,
  /** `closed`: plan 88, the closed periods it counts in (supplementary), for their links. */
): Promise<ActionOutcome & { period?: string; closed?: string[] }> {
  try {
    if (await writesBlocked(io.store)) return { ok: false, text: BLOCKED };
    const apartment = await apartmentOf(io, apartmentId);
    if (apartment === undefined) {
      return { ok: false, text: 'Questo appartamento non è nel gruppo.' };
    }
    const base = {
      id: io.newId(),
      apartmentId,
      includedInConguaglio: true,
      sharedWithTenants: true,
      ...fields,
    };
    const fileHash = pdf === undefined ? undefined : await hashBytes(pdf.bytes);
    const place =
      fileHash === undefined ? undefined : await placeOf(io, apartment, fields, fileHash);
    // The record first: a refusal (a duplicate, a closed period) leaves no copy on the disk.
    const result = await registerBill(
      io.store,
      { ...base, ...place?.file },
      pdf?.bytes,
      io.profileId,
      io.clock,
      io.newId,
      { kind: 'bill.manual' },
    );
    if (result.status !== 'registered') return refusal(result.status);
    const failed =
      pdf === undefined
        ? undefined
        : await copiedOrUndone(io, apartment, result, pdf, place?.copies ?? []);
    if (failed?.ok === false) return failed;
    const done =
      pdf === undefined
        ? 'Bolletta aggiunta.'
        : failed === undefined
          ? 'Bolletta aggiunta con il suo PDF.'
          : `Bolletta aggiunta con il suo PDF, ma ${failed.text}`;
    // Addendum (user1): opened on a period its months touch (plan 88: listed in each); a closed
    // one takes a new bill into its supplementary settlement (R344); outside every period, in
    // «Storico» with a warning.
    const periods = await apartmentPeriods(io.store, apartmentId);
    const period = billPeriod(periods, result.bill, current);
    // Every closed period its months touch; none for a bill out of the conguaglio (review A-M1).
    const closed = result.bill.includedInConguaglio
      ? await closedPeriodsOf(io.store, periods, apartmentId, result.bill)
      : [];
    const where =
      period === undefined
        ? 'Attenzione: è fuori da ogni annualità registrata: la trovi nello Storico.'
        : closed.length === 1
          ? `Il conguaglio ${closed.join('')} è chiuso: la bolletta conta nel conguaglio supplementare.`
          : closed.length > 1
            ? `I conguagli ${closed.join(' e ')} sono chiusi: la bolletta conta nei loro conguagli supplementari.`
            : '';
    const text = [
      done,
      skippedYearsText(place?.skipped ?? []),
      where,
      await samePeriodOf(io.store, result.bill),
    ]
      .filter((t) => t !== '')
      .join(' ');
    return {
      ok: true,
      text,
      undo: [result.operationId],
      ...(period === undefined ? {} : { period }),
      ...(closed.length === 0 ? {} : { closed }),
    };
  } catch (error) {
    return { ok: false, text: saveErrorMessage(error) };
  }
}

function refusal(status: 'duplicate' | 'possible-duplicate'): ActionOutcome {
  return {
    ok: false,
    text:
      status === 'duplicate'
        ? TAKEN
        : 'C’è già una bolletta con lo stesso fornitore, numero, periodo e importo: non l’ho aggiunta. Se è la stessa bolletta senza PDF, usa «Collega il PDF» nella sua riga.',
  };
}

/** «Collega il PDF»: one operation `bill.link-file`, then the copy. */
export async function linkPdf(
  io: SettlementIo,
  billId: string,
  pdf: PickedPdf,
): Promise<ActionOutcome> {
  try {
    if (await writesBlocked(io.store)) return { ok: false, text: BLOCKED };
    const bills = (await loadAll(io.store, 'bill', BillSchema)).records;
    const bill = bills.find((b) => b.id === billId);
    const apartment = bill === undefined ? undefined : await apartmentOf(io, bill.apartmentId);
    if (bill === undefined || apartment === undefined) {
      return { ok: false, text: 'Questa bolletta non c’è più.' };
    }
    if (bill.fileHash !== undefined)
      return { ok: false, text: 'Questa bolletta ha già il suo PDF.' };
    const place = await placeOf(io, apartment, bill, await hashBytes(pdf.bytes));
    const result = await linkBillFile(
      io.store,
      billId,
      { bytes: pdf.bytes, ...place.file },
      io.profileId,
      io.clock,
      io.newId,
    );
    if (result.status !== 'linked') {
      return {
        ok: false,
        text: result.status === 'duplicate' ? TAKEN : 'I dati sono cambiati: riprova.',
      };
    }
    const failed = await copiedOrUndone(io, apartment, result, pdf, place.copies, true);
    if (failed?.ok === false) return failed;
    const done =
      failed === undefined
        ? 'PDF collegato alla bolletta.'
        : `PDF collegato alla bolletta, ma ${failed.text}`;
    return {
      ok: true,
      text: [done, skippedYearsText(place.skipped)].filter((t) => t !== '').join(' '),
      undo: [result.operationId],
    };
  } catch (error) {
    return { ok: false, text: saveErrorMessage(error) };
  }
}
