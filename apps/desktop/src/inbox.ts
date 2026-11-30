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
  apartmentFolder,
  billFileMove,
  hashBytes,
  UnreadableRecordsError,
  importBill,
  inboxIndex,
  loadAll,
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import type { TauriStore } from './tauri-store';

/** The store of the app, with the two file operations of the reading. */
export type InboxStore = Pick<TauriStore, 'list' | 'readBytes' | 'moveFile' | 'absolutePath'> &
  Parameters<typeof importBill>[0];

export interface InboxInput {
  store: InboxStore;
  /** The PDF reader (`readBillPdf`): absolute paths inside the folder, the time of the reading. */
  readPdf: (input: { pdf: string; profiles: string; at: string }) => Promise<ExtractionResult>;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** A bill registered by itself, and where its PDF went. */
export interface RegisteredByItself {
  apartmentName: string;
  supplier: string;
  periodStart: string;
  periodEnd: string;
  operationId: string;
  /** Relative to the folder of the group; absent when the PDF could not be moved. */
  filedTo?: string;
}

export interface InboxReport {
  registered: RegisteredByItself[];
  /** Documents now waiting in «Da rivedere». */
  waiting: number;
  /** PDFs left where they are, by why: never a path in a message. */
  skipped: { file: string; why: 'unreadable' | 'duplicate' | 'rejected' | 'not-moved' }[];
}

export type InboxResult = ({ status: 'read' } & InboxReport) | { status: 'refused' };

const PROFILES = '_app/dati/supplierProfile';

/**
 * Reads every Da_smistare folder. `refused` when the core refuses to write (an operation left
 * half done) or the data of the group do not read: nothing more is read then.
 */
export async function readInbox(input: InboxInput): Promise<InboxResult> {
  try {
    return await readAll(input);
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'refused' };
    throw error;
  }
}

async function readAll(input: InboxInput): Promise<InboxResult> {
  const { store } = input;
  const report: InboxReport = { registered: [], waiting: 0, skipped: [] };
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const stateOf = await inboxIndex(store);
  const profiles = await store.absolutePath(PROFILES);

  for (const apartment of apartments) {
    const inbox = `${apartmentFolder(apartment.name)}/Da_smistare`;
    const pdfs = (await store.list(inbox)).filter((name) => name.toLowerCase().endsWith('.pdf'));
    for (const name of pdfs) {
      const path = `${inbox}/${name}`;
      const bytes = await store.readBytes(path);
      const state = stateOf(await hashBytes(bytes));
      if (state !== 'new' && state !== 'undone') continue;

      let result: ExtractionResult;
      try {
        result = await input.readPdf({
          pdf: await store.absolutePath(path),
          profiles,
          at: input.clock(),
        });
      } catch {
        // The reader's message never holds a path, but nothing of it is needed here.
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
      if (imported.status === 'refused') return { status: 'refused' };
      if (imported.status === 'da-rivedere') {
        report.waiting += 1;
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
      {
        const bill = (await loadAll(store, 'bill', BillSchema)).records.find((b) =>
          imported.ids.includes(b.id),
        );
        if (bill === undefined) continue; // a TARI notice: its PDF is copied by hand (R332)
        const entry: RegisteredByItself = {
          apartmentName: apartment.name,
          supplier: bill.supplier,
          periodStart: bill.periodStart,
          periodEnd: bill.periodEnd,
          operationId: imported.operationId,
        };
        // Only a whole file moves (as the command line): a part of a file stays where it is.
        const whole = bill.fileDocument === undefined;
        const { filed } = billFileMove(apartment, bill.filePath, bill.originalName);
        const moved = whole ? await store.moveFile(path, filed) : 'not-whole';
        if (moved === 'moved') entry.filedTo = filed;
        else report.skipped.push({ file: name, why: 'not-moved' });
        report.registered.push(entry);
      }
    }
  }
  return { status: 'read', ...report };
}
