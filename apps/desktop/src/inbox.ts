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
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import { samePeriodOf } from './bill-add-data';
import { inboxFolder } from './bills-folder-data';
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
  /**
   * R533: the readings of this session (`readingKey`): a scan read by OCR takes seconds, and the
   * same file was read again at the start and at every opening of «Da rivedere».
   */
  readings?: Map<string, Promise<ExtractionResult>>;
}

/**
 * What a reading depends on besides the file and the day: the profiles of the suppliers, by name
 * and rev. Like the reader, only `.json` files, and one that does not read counts as unknown.
 */
export async function profilesKey(store: InboxStore): Promise<string> {
  const dir = PROFILES;
  const parts: string[] = [];
  for (const name of await store.list(dir)) {
    if (!name.endsWith('.json')) continue;
    const rev = await store.readJson(`${dir}/${name}`).then(
      (record) => String((record as { rev?: unknown } | undefined)?.rev),
      () => '?',
    );
    parts.push(`${name}:${rev}`);
  }
  return parts.join(',');
}

/**
 * The reading of the PDF at `path` (its name goes into the bill), kept in `readings` by file,
 * path, day (`--at` counts only for its day) and profiles; one that fails is tried again later.
 */
export function rememberedReading(
  readings: Map<string, Promise<ExtractionResult>> | undefined,
  key: { fileHash: string; path: string; at: string; profiles: string },
  read: () => Promise<ExtractionResult>,
): Promise<ExtractionResult> {
  if (readings === undefined) return read();
  const id = [key.fileHash, key.path, key.at.slice(0, 10), key.profiles].join('|');
  let found = readings.get(id);
  if (found === undefined) {
    found = read();
    readings.set(id, found);
    found.catch(() => readings.delete(id));
  }
  // A copy for each caller: one that changes its reading does not change it for the others.
  return found.then((reading) => structuredClone(reading));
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
}

export interface InboxReport {
  registered: RegisteredByItself[];
  /** Documents now waiting in «Da rivedere» (each counted once). */
  waiting: number;
  /** PDFs left where they are, by why: never a path in a message. */
  skipped: { file: string; why: 'unreadable' | 'duplicate' | 'rejected' | 'not-moved' }[];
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

/**
 * R583: whether no Da_smistare holds a PDF, by the names alone (no PDF is opened),
 * as `readInbox` chooses them: «Controlla Da_smistare» is off then.
 */
export async function inboxIsEmpty(store: InboxStore): Promise<boolean> {
  for (const apartment of (await loadAll(store, 'apartment', ApartmentSchema)).records) {
    const names = await store.list(inboxFolder(apartment));
    if (names.some((name) => name.toLowerCase().endsWith('.pdf') && !isArchived(name))) {
      return false;
    }
  }
  return true;
}

/** Fills `report`; false when the core refused to write and the reading stopped. */
async function readAll(input: InboxInput, report: InboxReport): Promise<boolean> {
  const { store } = input;
  const waiting = new Set<string>();
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const stateOf = await inboxIndex(store);
  const profiles = await store.absolutePath(PROFILES);
  let known: string | undefined;

  for (const apartment of apartments) {
    // Plan 94: only Robin's own Da_smistare, never one in a folder of the owners.
    const inbox = inboxFolder(apartment);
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
        const fileHash = await hashBytes(bytes);
        state = stateOf(fileHash);
        if (state !== 'new' && state !== 'undone') continue;
        const at = input.clock();
        known ??= input.readings === undefined ? '' : await profilesKey(store);
        const key = { fileHash, path, at, profiles: known };
        result = await rememberedReading(input.readings, key, async () =>
          input.readPdf({ pdf: await store.absolutePath(path), profiles, at }),
        );
      } catch {
        // Gone, held open, or not read: it stays and is read again next time. No detail: the
        // reader's message never holds a path, but nothing of it is needed here.
        report.skipped.push({ file: name, why: 'unreadable' });
        continue;
      }
      const imported = await importBill(
        store,
        {
          result,
          bytes,
          apartmentId: apartment.id,
          mode: 'auto',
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
      const entry: RegisteredByItself = {
        apartmentName: apartment.name,
        what:
          bill === undefined
            ? 'avviso TARI'
            : `bolletta ${bill.supplier} ${day(bill.periodStart)}–${day(bill.periodEnd)}`,
        operationId: imported.operationId,
      };
      if (bill !== undefined && (await samePeriodOf(store, bill)) !== '') entry.samePeriod = true;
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
  return true;
}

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
    sentences.push(`Robin ha registrato da solo ${what}${where}: le trovi in Cronologia.`);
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
  if (result.status === 'refused') {
    sentences.push(
      'La lettura delle cartelle Da_smistare si è fermata: la cartella del gruppo va controllata.',
    );
  }
  return sentences.length === 0 ? undefined : sentences.join(' ');
}
