/**
 * The reading of the Da_smistare folders when Robin opens (plan 31, choice of user1 of 30
 * November 2026): every PDF the group does not know yet is read and imported as the command line
 * does; a bill the core registers by itself is moved to its folder (R315) and said so, the others
 * wait in «Da rivedere». A file whose registration was undone is never registered by itself again
 * (R418). Reads and moves only inside the folder of the group.
 */
import {
  ApartmentSchema,
  BillSchema,
  billPdf,
  hashBytes,
  UnreadableRecordsError,
  importBill,
  inboxIndex,
  isArchived,
  isFileAccessError,
  loadAll,
  undoOperation,
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import { samePeriodOf } from './bill-add-data';
import {
  billFiling,
  billsFolderOf,
  inboxFolders,
  skippedYearsText,
  writeCopies,
} from './bills-folder-data';
import type { TauriStore } from './tauri-store';
import { day } from './view-util';

/** The store of the app, with the two file operations of the reading. */
export type InboxStore = Pick<
  TauriStore,
  | 'list'
  | 'readBytes'
  | 'moveFiled'
  | 'absolutePath'
  | 'listFolders'
  | 'makeFolder'
  | 'writeNewFile'
  | 'fileSize'
> &
  Parameters<typeof importBill>[0];

export interface InboxInput {
  store: InboxStore;
  /** The PDF reader (`readBillPdf`): absolute paths inside the folder, the time of the reading. */
  readPdf: (input: { pdf: string; profiles: string; at: string }) => Promise<ExtractionResult>;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** What the core registered by itself, and where its PDF went. */
export interface RegisteredByItself {
  apartmentName: string;
  /** «bolletta <fornitore> gg/mm/aaaa–gg/mm/aaaa», or «avviso TARI». */
  what: string;
  operationId: string;
  /** Relative to the folder of the group; absent when the PDF stays in Da_smistare. */
  filedTo?: string;
  /**
   * The move failed after the name was taken: an empty file is left here (relative path, on
   * screen only) and must be removed by hand.
   */
  emptyFileAt?: string;
  /** Plan 87: a bill of the same type and period was already there. */
  samePeriod?: true;
  /**
   * Review I1: a copy for another lease year failed and so did the undo: the bill stays. R1-N2:
   * the year folder without its copy.
   */
  copyMissing?: string;
  /** Review I2: the lease years left without a copy (no settlement period, no folder). */
  skippedYears?: string[];
}

export interface InboxReport {
  registered: RegisteredByItself[];
  /** Documents now waiting in «Da rivedere» (each counted once). */
  waiting: number;
  /** PDFs left where they are, by why: never a path in a message. */
  /** `not-copied` (plan 88): a copy for another lease year failed, the registration undone. */
  skipped: {
    file: string;
    why: 'unreadable' | 'duplicate' | 'rejected' | 'not-moved' | 'not-copied';
  }[];
}

/**
 * `refused`: the core stopped writing (an operation left half done, data that do not read) part
 * way; what was done before is still in the report.
 */
export type InboxResult = { status: 'read' | 'refused' } & InboxReport;

const PROFILES = '_app/dati/supplierProfile';

/**
 * Reads every Da_smistare folder. `refused` when the core refuses to write (an operation left
 * half done), the data of the group do not read or the folder stops answering: nothing more is
 * read then, and the report says what was done before.
 */
export async function readInbox(input: InboxInput): Promise<InboxResult> {
  const report: InboxReport = { registered: [], waiting: 0, skipped: [] };
  try {
    return { status: (await readAll(input, report)) ? 'read' : 'refused', ...report };
  } catch (error) {
    // Data that do not read, a folder that stops answering: the reading stops, what was done is
    // still reported. Anything else is a mistake of the app and goes up.
    if (error instanceof UnreadableRecordsError || isFileAccessError(error)) {
      return { status: 'refused', ...report };
    }
    throw error;
  }
}

/** Fills `report`; false when the core refused to write and the reading stopped. */
async function readAll(input: InboxInput, report: InboxReport): Promise<boolean> {
  const { store } = input;
  const waiting = new Set<string>();
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const stateOf = await inboxIndex(store);
  const profiles = await store.absolutePath(PROFILES);

  for (const apartment of apartments) {
    const bills = await billsFolderOf(store, apartment.id);
    // Plan 78: the owners' Da_smistare is made when missing; a file in its place lists as empty.
    // When it cannot be made now, only that folder is left for next time.
    let unreachable: string | undefined;
    if (bills?.there === true) {
      const owners = `${bills.path}/Da_smistare`;
      try {
        await store.makeFolder(owners);
      } catch (error) {
        if (!isFileAccessError(error)) throw error;
        unreachable = owners;
      }
    }
    const inboxes = (await inboxFolders(store, apartment)).filter((i) => i !== unreachable);
    for (const inbox of inboxes) {
      const pdfs = (await store.list(inbox)).filter(
        (name) => name.toLowerCase().endsWith('.pdf') && !isArchived(name),
      );
      for (const name of pdfs) {
        const path = `${inbox}/${name}`;
        let bytes: Uint8Array;
        let result: ExtractionResult;
        let state;
        try {
          bytes = await store.readBytes(path);
          state = stateOf(await hashBytes(bytes));
          if (state !== 'new' && state !== 'undone') continue;
          result = await input.readPdf({
            pdf: await store.absolutePath(path),
            profiles,
            at: input.clock(),
          });
        } catch {
          // Gone, held open, or not read: it stays and is read again next time. No detail: the
          // reader's message never holds a path, but nothing of it is needed here.
          report.skipped.push({ file: name, why: 'unreadable' });
          continue;
        }
        const place = await billFiling(store, apartment, inbox, result, undefined, { bills });
        const filing = place && { folder: place.folder, dir: place.dir, inbox: place.inbox };
        const imported = await importBill(
          store,
          {
            result,
            bytes,
            apartmentId: apartment.id,
            mode: 'auto',
            ...(filing === undefined ? {} : { filing }),
            ...(state === 'undone' ? { holdForReview: true as const } : {}),
          },
          input.profileId,
          input.clock,
          input.newId,
        );
        if (imported.status === 'refused') return false;
        if (imported.status === 'da-rivedere') {
          waiting.add(imported.pendingId);
          report.waiting = waiting.size;
          continue;
        }
        if (imported.status === 'rejected') {
          report.skipped.push({ file: name, why: 'rejected' });
          continue;
        }
        if (!('ids' in imported)) {
          report.skipped.push({ file: name, why: 'duplicate' });
          continue;
        }
        const bill = (await loadAll(store, 'bill', BillSchema)).records.find((b) =>
          imported.ids.includes(b.id),
        );
        // Only the whole file of a bill moves (as the command line); a TARI notice stays (R332).
        const pdf =
          bill === undefined || bill.fileDocument !== undefined
            ? undefined
            : billPdf(apartment, bill);
        // Plan 88: a copy for each other lease year first, while the PDF is still here; one that
        // fails undoes the registration (R505), and the PDF waits in Da_smistare for a person.
        const copyMissing =
          pdf === undefined || place === undefined || bill?.filePath === undefined
            ? undefined
            : await writeCopies(store, place, bill.filePath, bytes, pdf.fileHash);
        let kept = false;
        if (copyMissing !== undefined) {
          try {
            await undoOperation(
              store,
              imported.operationId,
              input.profileId,
              input.clock,
              input.newId,
            );
            report.skipped.push({ file: name, why: 'not-copied' });
            continue;
          } catch {
            // Review I1: the undo failed too; the bill stays, filed as usual, and the missing
            // copy is said.
            kept = true;
          }
        }
        const entry: RegisteredByItself = {
          apartmentName: apartment.name,
          what:
            bill === undefined
              ? 'avviso TARI'
              : `bolletta ${bill.supplier} ${day(bill.periodStart)}–${day(bill.periodEnd)}`,
          operationId: imported.operationId,
        };
        if (bill !== undefined && (await samePeriodOf(store, bill)) !== '') entry.samePeriod = true;
        if (kept && copyMissing !== undefined) entry.copyMissing = copyMissing;
        if (pdf !== undefined && place !== undefined && place.skipped.length > 0) {
          entry.skippedYears = place.skipped;
        }
        report.registered.push(entry);
        if (pdf === undefined) continue;
        const { filed } = pdf;
        let moved;
        try {
          // Only this PDF, read and moved in one step (R502): never a file put there since.
          moved = await store.moveFiled(path, filed, pdf.fileHash);
        } catch {
          moved = 'failed';
        }
        if (moved === 'moved') entry.filedTo = filed;
        else {
          if (moved === 'reserved-left') entry.emptyFileAt = filed;
          report.skipped.push({ file: name, why: 'not-moved' });
        }
      }
    }
  }
  return true;
}

const lowerFirst = (text: string): string => text.charAt(0).toLocaleLowerCase('it') + text.slice(1);

/**
 * The message after the reading, or nothing to say: how many were registered by Robin itself,
 * where their PDFs are, the empty files to remove (relative paths, on screen only), and whether
 * the reading stopped.
 */
export function inboxMessage(result: InboxResult): string | undefined {
  const sentences: string[] = [];
  const n = result.registered.length;
  if (n > 0) {
    const moved = result.registered.filter((r) => r.filedTo !== undefined).length;
    const stayed = n - moved;
    const what = n === 1 ? 'una bolletta' : `${String(n)} bollette`;
    const where =
      stayed === 0
        ? n === 1
          ? ' e spostato il PDF'
          : ' e spostato i PDF'
        : stayed === n
          ? n === 1
            ? '; il PDF è rimasto in Da_smistare'
            : '; i PDF sono rimasti in Da_smistare'
          : `; ${String(stayed)} PDF ${stayed === 1 ? 'è rimasto' : 'sono rimasti'} in Da_smistare`;
    sentences.push(`Robin ha registrato da solo ${what}${where}: le trovi in Notifiche.`);
    const empty = result.registered.flatMap((r) =>
      r.emptyFileAt === undefined ? [] : [r.emptyFileAt],
    );
    if (empty.length > 0) {
      sentences.push(
        `${empty.length === 1 ? 'Togli a mano il file vuoto' : 'Togli a mano i file vuoti'} in ${empty.join(', ')}.`,
      );
    }
  }
  const same = result.registered.filter((r) => r.samePeriod === true);
  if (same.length > 0) {
    sentences.push(
      `Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo per ${same
        .map((r) => `${r.what} (${r.apartmentName})`)
        .join(', ')}: controlla in Bollette.`,
    );
  }
  for (const r of result.registered) {
    if (r.copyMissing !== undefined) {
      sentences.push(
        `La copia del PDF della ${r.what} (${r.apartmentName}) nella cartella dell’annualità ${r.copyMissing} non è stata fatta: copiala tu.`,
      );
    }
    const text = skippedYearsText(r.skippedYears ?? []);
    if (text !== '') sentences.push(`Per la ${r.what} (${r.apartmentName}): ${lowerFirst(text)}`);
  }
  if (result.status === 'refused') {
    sentences.push(
      'La lettura delle cartelle Da_smistare si è fermata: la cartella del gruppo va controllata.',
    );
  }
  return sentences.length === 0 ? undefined : sentences.join(' ');
}
