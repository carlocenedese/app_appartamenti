/**
 * The reading of the Da_smistare folders when Robin opens (plan 31, choice of user1 of 30
 * November 2026): every PDF the group does not know yet is read and imported as the command line
 * does; a bill the core registers by itself is moved to its folder (R315) and said so, the others
 * wait in «Da rivedere». A file whose registration was undone is never registered by itself again
 * (R418). A PDF already registered that is still there goes to the system trash when its filed copy
 * is the same, else to its folder (R610); what stays and is not waiting is listed with its reason.
 * Reads and moves only inside the folder of the group.
 */
import {
  ApartmentSchema,
  BillSchema,
  hashBytes,
  UnreadableRecordsError,
  importBill,
  InstalmentSchema,
  inboxIndex,
  isArchived,
  isFileAccessError,
  loadAll,
  pendingDocuments,
  registeredPdf,
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import { samePeriodOf } from './bill-add-data';
import { inboxFolder } from './bills-folder-data';
import { assessFolder } from './folder-data';
import { readOnce } from './read-cache';
import type { TauriStore } from './tauri-store';
import { day } from './view-util';
import { TEXT } from './inbox.text';

/** The store of the app, with the two file operations of the reading. */
export type InboxStore = Pick<
  TauriStore,
  | 'list'
  | 'readBytes'
  | 'moveFiled'
  | 'trashFiled'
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

/**
 * Why a file stays in Da_smistare without waiting in «Da rivedere»: `excel` and `other`, not a
 * PDF; `unreadable`, a PDF Robin cannot read or that has nothing to register; `duplicate`, perhaps
 * a bill registered from another file; `not-moved`, registered but neither trashed nor filed.
 */
export type LeftWhy = 'not-moved' | 'duplicate' | 'unreadable' | 'excel' | 'other';

export interface InboxReport {
  registered: RegisteredByItself[];
  /** Documents now waiting in «Da rivedere» (each counted once). */
  waiting: number;
  /** R610: PDFs already registered and filed, now in the system trash. */
  trashed: number;
  /** R610: PDFs registered before whose filed copy was missing, now filed. */
  filed: number;
  /** Empty files left by a move of `filed` that failed half way (relative paths, screen only). */
  emptyFiles: string[];
  /** Files left where they are, by why: never a path in a message. */
  skipped: { file: string; apartmentName: string; why: LeftWhy }[];
}

/**
 * `refused`: the core stopped writing (an operation left half done, data that do not read) part
 * way; what was done before is still in the report.
 */
export type InboxResult = { status: 'read' | 'refused' } & InboxReport;

const PROFILES = '_app/dati/supplierProfile';

/**
 * R610: names of Da_smistare never read nor listed: hidden files, the lock files of Office, what
 * the systems put in a folder by themselves, and `_archivio` (plan 77).
 */
const ignored = (name: string): boolean =>
  /^(?:\.|~\$|desktop\.ini$|thumbs\.db$|icon\r$)/i.test(name) || isArchived(name);
const isPdf = (name: string): boolean => name.toLowerCase().endsWith('.pdf');

/**
 * Reads every Da_smistare folder. `refused` when the core refuses to write (an operation left
 * half done), the data of the group do not read or the folder stops answering: nothing more is
 * read then, and the report says what was done before.
 */
export async function readInbox(input: InboxInput): Promise<InboxResult> {
  const report: InboxReport = {
    registered: [],
    waiting: 0,
    trashed: 0,
    filed: 0,
    emptyFiles: [],
    skipped: [],
  };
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
 * R583: whether no Da_smistare holds a file `readInbox` reads or lists (R610), by the names alone
 * (nothing is opened): «Controlla Da_smistare» is off then.
 */
export async function inboxIsEmpty(store: InboxStore): Promise<boolean> {
  for (const apartment of (await loadAll(store, 'apartment', ApartmentSchema)).records) {
    const names = await store.list(inboxFolder(apartment));
    if (names.some((name) => !ignored(name))) return false;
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
  const leftovers: Leftover[] = [];

  for (const apartment of apartments) {
    // Plan 94: only Robin's own Da_smistare, never one in a folder of the owners.
    const inbox = inboxFolder(apartment);
    const left = (file: string, why: LeftWhy): void => {
      report.skipped.push({ file, apartmentName: apartment.name, why });
    };
    for (const name of await store.list(inbox)) {
      if (ignored(name)) continue;
      if (!isPdf(name)) {
        left(name, name.toLowerCase().endsWith('.xlsx') ? 'excel' : 'other');
        continue;
      }
      const path = `${inbox}/${name}`;
      let bytes: Uint8Array;
      let fileHash: string;
      let result: ExtractionResult;
      let state;
      try {
        bytes = await store.readBytes(path);
        fileHash = await hashBytes(bytes);
        state = stateOf(fileHash);
        if (state === 'registered') {
          leftovers.push({ name, path, fileHash, apartmentName: apartment.name });
          continue;
        }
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
        left(name, 'unreadable');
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
        left(name, 'unreadable');
        continue;
      }
      if (!('ids' in imported)) {
        // The same bytes: a second copy of a PDF registered in this reading.
        if (imported.status === 'duplicate') {
          leftovers.push({ name, path, fileHash, apartmentName: apartment.name });
        } else left(name, 'duplicate');
        continue;
      }
      const bill = (await loadAll(store, 'bill', BillSchema)).records.find((b) =>
        imported.ids.includes(b.id),
      );
      // Only a whole file moves (as the command line): a bill or a TARI notice (R396).
      const pdf = (await registeredPdf(store, (r) => imported.ids.includes(r.id)))?.pdf;
      const entry: RegisteredByItself = {
        apartmentName: apartment.name,
        what:
          bill === undefined
            ? TEXT.tari
            : TEXT.bill(bill.supplier, day(bill.periodStart), day(bill.periodEnd)),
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
        left(name, 'not-moved');
      }
    }
  }
  if (leftovers.length > 0) await clearLeftovers(store, leftovers, report);
  return true;
}

/** A PDF of Da_smistare that is the file of a registered bill or TARI notice. */
interface Leftover {
  name: string;
  path: string;
  fileHash: string;
  apartmentName: string;
}

/**
 * R610 (user1, 21 December 2026): a PDF whose bill is registered goes to the system trash when its
 * filed copy has the same bytes (checked by the backend right before), and to its folder when that
 * copy is missing. Nothing of a folder that is not writable is touched: no write of the core is
 * made here that would refuse. A file with a part registered or waiting stays, unsaid. Any doubt
 * or failure: it stays and is listed.
 */
async function clearLeftovers(
  store: InboxStore,
  leftovers: readonly Leftover[],
  report: InboxReport,
): Promise<void> {
  // Read again, after the registrations of this reading, once for all the files.
  const now = readOnce(store);
  const writable = (await assessFolder(now)).length === 0;
  const waiting = new Set((await pendingDocuments(now)).map((d) => d.fileHash));
  const inParts = new Set(
    [
      ...(await loadAll(now, 'bill', BillSchema)).records,
      ...(await loadAll(now, 'instalment', InstalmentSchema)).records,
    ].flatMap((r) => (r.fileDocument === undefined ? [] : [r.fileHash])),
  );
  for (const { name, path, fileHash, apartmentName } of leftovers) {
    if (waiting.has(fileHash) || inParts.has(fileHash)) continue;
    let done = false;
    try {
      const placed = writable
        ? await registeredPdf(now, (r) => r.fileHash === fileHash)
        : undefined;
      if (placed?.pdf !== undefined && !placed.owners) {
        const { filed } = placed.pdf;
        const trashed = await store.trashFiled(path, filed, fileHash);
        if (trashed === 'trashed') report.trashed += 1;
        const moved =
          trashed === 'no-copy' ? await store.moveFiled(path, filed, fileHash) : undefined;
        if (moved === 'moved') report.filed += 1;
        if (moved === 'reserved-left') report.emptyFiles.push(filed);
        // Gone meanwhile (another computer): nothing is left to say.
        done = trashed === 'trashed' || trashed === 'missing' || moved === 'moved';
      }
    } catch {
      // The trash or the folder refused: the file is where it was. No detail: it may hold paths.
    }
    if (!done) report.skipped.push({ file: name, apartmentName, why: 'not-moved' });
  }
}

/**
 * The message after the reading, or nothing to say: how many were registered by Robin itself and
 * where their PDFs are, and how many PDFs already registered left Da_smistare (R610). Its warnings are in `inboxWarnings` (choice 3, R603).
 */
export function inboxMessage(result: InboxResult): string | undefined {
  const n = result.registered.length;
  const moved = result.registered.filter((r) => r.filedTo !== undefined).length;
  const said = [
    ...(n === 0 ? [] : [TEXT.registered(n, n - moved)]),
    ...(result.trashed === 0 ? [] : [TEXT.trashed(result.trashed)]),
    ...(result.filed === 0 ? [] : [TEXT.filed(result.filed)]),
  ];
  return said.length === 0 ? undefined : said.join(' ');
}

/**
 * Choice 3 (R603): what the reading asks to look at, for the strip of «Da rivedere»: the empty
 * files to remove (relative paths, on screen only), the bills of a period already there, and
 * whether the reading stopped.
 */
export function inboxWarnings(result: InboxResult): string[] {
  const lines: string[] = [];
  const empty = [
    ...result.registered.flatMap((r) => (r.emptyFileAt === undefined ? [] : [r.emptyFileAt])),
    ...result.emptyFiles,
  ];
  if (empty.length > 0) lines.push(TEXT.emptyFiles(empty));
  const same = result.registered.filter((r) => r.samePeriod === true);
  if (same.length > 0) {
    lines.push(TEXT.samePeriod(same.map((r) => TEXT.item(r.what, r.apartmentName))));
  }
  if (result.status === 'refused') lines.push(TEXT.stopped);
  return lines;
}

/** A line of the strip of «Da rivedere»; `files`, when they are many, go behind a disclosure. */
export type Warning = string | { text: string; files: readonly string[] };

const LEFT_ORDER: readonly LeftWhy[] = ['not-moved', 'duplicate', 'unreadable', 'excel', 'other'];

/**
 * R610: what stays in Da_smistare without waiting for a person, one line per reason, for the strip
 * of «Da rivedere». Up to three names are in the line. `undefined` when the reading stopped: it
 * does not know them all, so it does not replace what an earlier one said.
 */
export function inboxLeft(result: InboxResult): Warning[] | undefined {
  if (result.status === 'refused') return undefined;
  return LEFT_ORDER.flatMap((why) => {
    const files = result.skipped
      .filter((s) => s.why === why)
      .map((s) => TEXT.item(s.file, s.apartmentName));
    if (files.length === 0) return [];
    const text = TEXT.left[why](files.length);
    return [files.length <= 3 ? `${text} ${TEXT.names(files)}` : { text, files }];
  });
}
