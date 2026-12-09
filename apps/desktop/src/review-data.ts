/**
 * «Da rivedere · Documenti», the folder side (plan 32): the documents waiting for a person with
 * their PDF found again in Da_smistare (the core keeps only its hash, R260) and read again (codes
 * are made at each reading), the confirmation with the fields written by hand (plan 30) and
 * «Non è una bolletta». Reads and moves only inside the folder of the group.
 */
import {
  ApartmentSchema,
  BillSchema,
  billPdf,
  dismissPendingDocument,
  hashBytes,
  importBill,
  isArchived,
  loadAll,
  pendingDocuments,
  undoOperation,
} from '@bollette/core';
import type { BillCorrections, ExtractionResult, ProposalCheck } from '@bollette/core';
import { copyMissing, samePeriodOf } from './bill-add-data';
import { billFiling, inboxFolders, skippedYearsText, writeCopies } from './bills-folder-data';
import type { InboxStore } from './inbox';
import { undoOf } from './settlement-data';
import { isTari } from './review-model';

export interface ReviewDoc {
  pendingId: string;
  apartmentId: string;
  apartmentName: string;
  /** Where the PDF is, relative to the folder (screen only), and its name. */
  path?: string;
  fileName?: string;
  bytes?: Uint8Array;
  reading?: ExtractionResult;
  /** Why it waits for a person, in Italian, from the core. */
  reasons: string[];
  checks: ProposalCheck[];
  /** `not-found`: no PDF of it in Da_smistare; `unreadable`: the reader could not read it. */
  problem?: 'not-found' | 'unreadable';
}

export interface ReviewIo {
  store: InboxStore;
  readPdf: (input: { pdf: string; profiles: string; at: string }) => Promise<ExtractionResult>;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** Every document waiting, oldest first, each with its PDF read again when it is found. */
export async function loadReviewDocs(io: ReviewIo): Promise<ReviewDoc[]> {
  const { store } = io;
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const waiting = await pendingDocuments(store);
  if (waiting.length === 0) return [];
  // The PDFs of every Da_smistare, by hash: read once. A copy in the document's own apartment
  // wins; copies only in other apartments are used when there is one.
  type Copy = { path: string; name: string; bytes: Uint8Array; apartmentId: string };
  const byHash = new Map<string, Copy[]>();
  for (const apartment of apartments) {
    for (const inbox of await inboxFolders(store, apartment)) {
      for (const name of await store.list(inbox)) {
        if (!name.toLowerCase().endsWith('.pdf') || isArchived(name)) continue;
        const path = `${inbox}/${name}`;
        try {
          const bytes = await store.readBytes(path);
          const hash = await hashBytes(bytes);
          byHash.set(hash, [
            ...(byHash.get(hash) ?? []),
            { path, name, bytes, apartmentId: apartment.id },
          ]);
        } catch {
          // Held open or gone: its document says «not found» until it can be read.
        }
      }
    }
  }
  const profiles = await store.absolutePath('_app/dati/supplierProfile');
  const docs: ReviewDoc[] = [];
  for (const doc of waiting) {
    const apartment = apartments.find((a) => a.id === doc.apartmentId);
    const base = {
      pendingId: doc.id,
      apartmentId: doc.apartmentId,
      apartmentName: apartment?.name ?? '',
      reasons: [],
      checks: [],
    };
    const copies = byHash.get(doc.fileHash) ?? [];
    const file =
      copies.find((c) => c.apartmentId === doc.apartmentId) ??
      (copies.length === 1 ? copies[0] : undefined);
    if (file === undefined) {
      docs.push({ ...base, problem: 'not-found' });
      continue;
    }
    const found = { ...base, path: file.path, fileName: file.name, bytes: file.bytes };
    let reading: ExtractionResult;
    try {
      reading = await io.readPdf({
        pdf: await store.absolutePath(file.path),
        profiles,
        at: io.clock(),
      });
    } catch {
      docs.push({ ...found, problem: 'unreadable' });
      continue;
    }
    // The same call as the reading of Da_smistare, held: it writes nothing for a document that
    // waits already (same file, apartment and pages), and gives why it waits. When the new reading
    // covers other pages it would write a second document: then no call, and no reasons.
    const whole =
      reading.pageRange === null ||
      (reading.pageRange[0] === 1 && reading.pageRange[1] === reading.pages);
    const samePart =
      doc.pages === undefined
        ? whole
        : reading.pageRange !== null &&
          reading.pageRange[0] === doc.pages[0] &&
          reading.pageRange[1] === doc.pages[1];
    if (!samePart) {
      docs.push({ ...found, reading });
      continue;
    }
    const why = await importBill(
      store,
      {
        result: reading,
        bytes: file.bytes,
        apartmentId: doc.apartmentId,
        mode: 'auto',
        holdForReview: true,
      },
      io.profileId,
      io.clock,
      io.newId,
    );
    docs.push({
      ...found,
      reading,
      // Every document here is read held (`holdForReview`): its «registrazione annullata» reason
      // says only that, and is not repeated (R420).
      reasons:
        why.status === 'da-rivedere'
          ? why.reasons.filter((r) => !r.startsWith('Una registrazione di questo file'))
          : [],
      checks: 'checks' in why ? why.checks : [],
    });
  }
  return docs;
}

export type ConfirmResult =
  /** `warning`: plan 87, a bill of the same type and period is there (`samePeriodWarning`). */
  | {
      status: 'saved';
      apartmentName: string;
      moved: boolean;
      warning?: string;
      /** R518: the registration, for «Annulla» in its message. */
      undo?: readonly string[];
    }
  /** The core's Italian reason (no path, no command line). */
  | { status: 'rejected'; reason: string }
  | { status: 'duplicate' | 'possible-duplicate' }
  /** Plan 88: a copy for another lease year failed: nothing is saved, the document waits. */
  | { status: 'not-copied' }
  | { status: 'refused' };

/** «Conferma la bolletta»: registers it with the corrections, then moves its PDF (R315). */
export async function confirmDoc(
  io: ReviewIo,
  doc: ReviewDoc,
  input: { apartmentId: string; corrections: BillCorrections },
): Promise<ConfirmResult> {
  const { store } = io;
  if (doc.reading === undefined || doc.bytes === undefined || doc.path === undefined) {
    return { status: 'refused' };
  }
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === input.apartmentId,
  );
  // A TARI notice is confirmed as read (R418): the screen sends no corrections for it.
  const corrections =
    Object.keys(input.corrections).length === 0 || isTari(doc.reading)
      ? undefined
      : input.corrections;
  // Plan 78: filed in the bills folder, and back to the Da_smistare the PDF was in on undo.
  const place =
    apartment === undefined
      ? undefined
      : await billFiling(
          store,
          apartment,
          doc.path.slice(0, doc.path.lastIndexOf('/')),
          doc.reading,
          corrections,
        );
  const filing = place && { folder: place.folder, dir: place.dir, inbox: place.inbox };
  const result = await importBill(
    store,
    {
      result: doc.reading,
      bytes: doc.bytes,
      apartmentId: input.apartmentId,
      mode: 'manual',
      ...(corrections === undefined ? {} : { corrections }),
      ...(filing === undefined ? {} : { filing }),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status === 'refused') return { status: 'refused' };
  if (result.status === 'rejected') return { status: 'rejected', reason: result.reason };
  if (!('ids' in result)) {
    return { status: result.status === 'possible-duplicate' ? 'possible-duplicate' : 'duplicate' };
  }
  const bill = (await loadAll(store, 'bill', BillSchema)).records.find((b) =>
    result.ids.includes(b.id),
  );
  const apartmentName = apartment?.name ?? '';
  const warnings = [bill === undefined ? '' : await samePeriodOf(store, bill)];
  const said = () => {
    const warning = warnings.filter((w) => w !== '').join(' ');
    return warning === '' ? {} : { warning };
  };
  const pdf = apartment === undefined || bill === undefined ? undefined : billPdf(apartment, bill);
  if (pdf === undefined || bill?.fileDocument !== undefined) {
    return { status: 'saved', apartmentName, moved: false, ...said(), ...undoOf(result) };
  }
  // Plan 88: a copy for each other lease year first; one that fails undoes it all (R505).
  const year =
    place === undefined || bill?.filePath === undefined
      ? undefined
      : await writeCopies(store, place, bill.filePath, doc.bytes, pdf.fileHash);
  if (year !== undefined) {
    try {
      await undoOperation(store, result.operationId, io.profileId, io.clock, io.newId);
      return { status: 'not-copied' };
    } catch {
      // Review I1: the undo failed too; the bill stays, filed as usual, the missing copy said.
      warnings.push(`Attenzione: ${copyMissing(year)}`);
    }
  }
  if (place !== undefined) warnings.push(skippedYearsText(place.skipped));
  let moved = false;
  try {
    moved = (await store.moveFiled(doc.path, pdf.filed, pdf.fileHash)) === 'moved';
  } catch {
    // Registered all the same: the screen says the PDF stayed in Da_smistare.
  }
  return { status: 'saved', apartmentName, moved, ...said(), ...undoOf(result) };
}

/** «Non è una bolletta». */
export async function dismissDoc(io: ReviewIo, doc: ReviewDoc): Promise<boolean> {
  const result = await dismissPendingDocument(
    io.store,
    doc.pendingId,
    io.profileId,
    io.clock,
    io.newId,
  );
  return result.status === 'dismissed';
}
