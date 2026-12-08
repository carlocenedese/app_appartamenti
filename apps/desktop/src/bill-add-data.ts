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
  InstalmentSchema,
  billFileMove,
  findBillDuplicate,
  freeFilePath,
  hashBytes,
  holdsFile,
  linkBillFile,
  loadAll,
  monthRangeLabel,
  registerBill,
  samePeriodBills,
  suggestedFilePath,
  writesBlocked,
} from '@bollette/core';
import type { Apartment, Bill, Cents, ISODate, Store, YearMonth } from '@bollette/core';
import { billPlace } from './bills-folder-data';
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
  amount: Cents;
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

/** Where the PDF of `bill` goes: bills folder (year and type) or Robin's own, at a free name. */
async function placeOf(
  io: SettlementIo,
  apartment: Apartment,
  bill: ManualBill,
  fileHash: string,
): Promise<{ filePath: string; folder?: string }> {
  const issueDate = bill.issueDate ?? bill.periodEnd;
  const proposed = suggestedFilePath({ ...bill, issueDate });
  const name = proposed.split('/').pop() ?? proposed;
  const place = await billPlace(io.store, apartment, { date: issueDate, category: bill.category });
  const draft =
    place === undefined
      ? { filePath: proposed }
      : { folder: place.folder, filePath: `${place.dir}/${name}` };
  return { ...draft, filePath: await freeFilePath(io.store, apartment, draft, fileHash) };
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

async function apartmentOf(io: SettlementIo, id: string): Promise<Apartment | undefined> {
  return (await loadAll(io.store, 'apartment', ApartmentSchema)).records.find((a) => a.id === id);
}

/** «Aggiungi bolletta»: one operation `bill.manual`; the PDF, when picked, is copied first. */
export async function addBill(
  io: SettlementIo,
  apartmentId: string,
  fields: ManualBill,
  pdf?: PickedPdf,
): Promise<ActionOutcome> {
  try {
    if (await writesBlocked(io.store)) return { ok: false, text: BLOCKED };
    const apartment = await apartmentOf(io, apartmentId);
    if (apartment === undefined) {
      return { ok: false, text: 'Questo appartamento non è nel gruppo.' };
    }
    const base = {
      id: io.newId(),
      apartmentId,
      ...fields,
      includedInConguaglio: true,
      sharedWithTenants: true,
    };
    let file: { filePath: string; folder?: string } | undefined;
    if (pdf !== undefined) {
      const fileHash = await hashBytes(pdf.bytes);
      file = await placeOf(io, apartment, fields, fileHash);
      // Nothing copied for a bill that would not be registered: the app cannot delete a file.
      const known = await findBillDuplicate(io.store, { ...base, ...file, fileHash, v: 1, rev: 1 });
      if (known !== undefined) return refusal(known.status);
      if (!(await copied(io, apartment, file, pdf, fileHash)))
        return { ok: false, text: NOT_COPIED };
    }
    const result = await registerBill(
      io.store,
      { ...base, ...file },
      pdf?.bytes,
      io.profileId,
      io.clock,
      io.newId,
      { kind: 'bill.manual' },
    );
    if (result.status !== 'registered') return refusal(result.status);
    const done = pdf === undefined ? 'Bolletta aggiunta.' : 'Bolletta aggiunta con il suo PDF.';
    const warning = await samePeriodOf(io.store, result.bill);
    return { ok: true, text: warning === '' ? done : `${done} ${warning}` };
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
        : 'C’è già una bolletta con lo stesso fornitore, numero, periodo e importo: non l’ho aggiunta.',
  };
}

/** «Collega il PDF»: the copy, then one operation `bill.link-file`. */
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
    const fileHash = await hashBytes(pdf.bytes);
    const instalments = (await loadAll(io.store, 'instalment', InstalmentSchema)).records;
    if ([...bills, ...instalments].some((r) => r.fileHash === fileHash)) {
      return { ok: false, text: TAKEN };
    }
    const file = await placeOf(io, apartment, bill, fileHash);
    if (!(await copied(io, apartment, file, pdf, fileHash))) return { ok: false, text: NOT_COPIED };
    const result = await linkBillFile(
      io.store,
      billId,
      { bytes: pdf.bytes, ...file },
      io.profileId,
      io.clock,
      io.newId,
    );
    return result.status === 'linked'
      ? { ok: true, text: 'PDF collegato alla bolletta.' }
      : {
          ok: false,
          text: result.status === 'duplicate' ? TAKEN : 'I dati sono cambiati: riprova.',
        };
  } catch (error) {
    return { ok: false, text: saveErrorMessage(error) };
  }
}
