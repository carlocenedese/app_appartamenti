/**
 * What a person does with a document «da rivedere» besides confirming it as read (plan 30): the
 * fields of a bill written by hand, «Non è una bolletta», and what the group already knows of a
 * PDF found in a Da_smistare folder.
 */
import { z } from 'zod';
import { samePages } from './dedupe';
import { commitChange, latestOperationByPath, readJournal, writesBlocked } from './journal';
import type { ExtractionResult } from './extraction';
import type { FileDocument } from './model';
import {
  BillCategorySchema,
  BillSchema,
  CentsSchema,
  ISODateSchema,
  InstalmentSchema,
  PendingDocumentSchema,
} from './model';
import { FIELD_LABELS } from './proposal';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';

/** The fields of a bill a person can write by hand; absent ones keep the value read. */
const NonEmptyString = z.string().min(1);

export const BillCorrectionsSchema = z
  .object({
    category: BillCategorySchema,
    supplier: NonEmptyString.regex(/\S/),
    number: NonEmptyString.regex(/\S/),
    issueDate: ISODateSchema,
    dueDate: ISODateSchema,
    periodStart: ISODateSchema,
    periodEnd: ISODateSchema,
    amount: CentsSchema,
  })
  .partial()
  .strict();
export type BillCorrections = z.infer<typeof BillCorrectionsSchema>;

type FieldName = Exclude<keyof BillCorrections, 'category'>;
const FIELDS: readonly FieldName[] = [
  'supplier',
  'number',
  'issueDate',
  'dueDate',
  'periodStart',
  'periodEnd',
  'amount',
];

/** The Italian names of the corrected fields, in a fixed order, for the journal. */
export function correctedFieldNames(corrections: BillCorrections): string[] {
  return [
    ...(corrections.category === undefined ? [] : ['tipo']),
    ...FIELDS.filter((name) => corrections[name] !== undefined).map((name) => FIELD_LABELS[name]),
  ];
}

/**
 * The reading with the fields written by hand in place of the ones read: confidence `high`, no
 * source (they come from no page). A written type makes a document no profile recognised, or one
 * with no text, a bill to confirm. Only for the proposal of a manual confirmation: the result is
 * not a reading of the extractor, and is never stored or checked as one.
 */
export function correctedReading(
  result: ExtractionResult,
  corrections: BillCorrections,
): ExtractionResult {
  const fields = { ...result.fields };
  for (const name of FIELDS) {
    const value = corrections[name];
    if (value !== undefined) {
      (fields as Record<string, unknown>)[name] = { value, confidence: 'high', source: null };
    }
  }
  const category = corrections.category ?? result.category;
  const asBill = corrections.category !== undefined && result.kind !== 'tari';
  return {
    ...result,
    fields,
    category,
    ...(asBill ? { kind: 'bill' as const } : {}),
    // Typed by a person: it no longer waits for a profile or a text layer.
    ...(asBill && result.status !== 'riconosciuta' ? { status: 'da-confermare' as const } : {}),
  };
}

export type DismissResult =
  | { status: 'dismissed'; operationId: string }
  | { status: 'refused'; reason: 'unknown-document' | 'inconsistent-store' };

/** The kind of the operation of «Non è una bolletta». */
export const DISMISS_KIND = 'document.dismiss';

/**
 * «Non è una bolletta»: the live document `pendingId` is marked `deleted` with one operation
 * `document.dismiss`, which can be undone. The PDF stays where it is; `inboxFileState` then says
 * `dismissed`, so it is not read again. Refused while `checkConsistency` reports a problem, as
 * every write of a document.
 */
export async function dismissPendingDocument(
  store: Store,
  pendingId: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<DismissResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const doc = (await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records.find(
    (d) => d.id === pendingId,
  );
  if (doc === undefined) return { status: 'refused', reason: 'unknown-document' };
  const after = { ...doc, rev: doc.rev + 1, deleted: true };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: DISMISS_KIND,
      apartmentId: doc.apartmentId,
      summary: 'Documento segnato come «non è una bolletta»',
      changes: [{ path: recordPath('pendingDocument', doc.id), before: doc, after }],
    },
    clock,
    newId,
  );
  return { status: 'dismissed', operationId: operation.id };
}

/**
 * For the pages read (absent: the whole file), in this order:
 * - `registered`: a live bill or instalment comes from these same pages;
 * - `waiting`: a live document of these same pages waits for a person;
 * - `dismissed`: the latest change of a document of these pages was «Non è una bolletta» (an undo
 *   does not count as one); it comes before `undone`, being the explicit word of a person;
 * - `undone`: a registration of these pages was undone: it is not registered by itself again
 *   (the person who undid it decides);
 * - `partial`: live records come from other pages of the file only (a file registered by parts,
 *   R260): a person looks at it, also when the pages do not overlap;
 * - `new`: none of these.
 */
export type InboxFileState = 'registered' | 'waiting' | 'dismissed' | 'undone' | 'partial' | 'new';

/**
 * What the group knows of the PDFs of a folder, read once for a whole scan: the returned function
 * gives the state of a file of hash `fileHash`, for the pages `pages`. Two page ranges are the
 * same part only when they are equal; the whole file (no range) is the same only as the whole file.
 */
export async function inboxIndex(
  store: Store,
): Promise<(fileHash: string, pages?: [number, number]) => InboxFileState> {
  const all = { includeDeleted: true };
  const records = [
    ...(await loadAll(store, 'bill', BillSchema, all)).records,
    ...(await loadAll(store, 'instalment', InstalmentSchema, all)).records,
  ];
  const docs = (await loadAll(store, 'pendingDocument', PendingDocumentSchema, all)).records;
  const latest = latestOperationByPath((await readJournal(store)).operations);
  return (fileHash, pages) => {
    const part = pages === undefined ? undefined : { pages, documentKind: 'unknown' as const };
    const same = (doc?: FileDocument): boolean => samePages(doc, part) === 'same';
    const mine = records.filter((r) => r.fileHash === fileHash);
    const live = mine.filter((r) => r.deleted !== true);
    if (live.some((r) => same(r.fileDocument))) return 'registered';
    const ownDocs = docs.filter(
      (d) =>
        d.fileHash === fileHash &&
        same(d.pages === undefined ? undefined : { pages: d.pages, documentKind: d.documentKind }),
    );
    if (ownDocs.some((d) => d.deleted !== true)) return 'waiting';
    const dismissed = ownDocs.some(
      (d) =>
        latest.get(recordPath('pendingDocument', d.id).normalize('NFC'))?.kind === DISMISS_KIND,
    );
    if (dismissed) return 'dismissed';
    if (mine.some((r) => same(r.fileDocument))) return 'undone';
    return live.length > 0 ? 'partial' : 'new';
  };
}

/** `inboxIndex` for one file; for a folder, build the index once. */
export async function inboxFileState(
  store: Store,
  fileHash: string,
  pages?: [number, number],
): Promise<InboxFileState> {
  return (await inboxIndex(store))(fileHash, pages);
}

/**
 * R568: whether a registration of the pages `pages` of the file `fileHash` was undone (a deleted
 * bill or instalment of the same part), also while the file waits for a person, where
 * `inboxIndex` says `waiting`. Read once for a whole list.
 */
export async function undoneIndex(
  store: Store,
): Promise<(fileHash: string, pages?: [number, number]) => boolean> {
  const all = { includeDeleted: true };
  const deleted = [
    ...(await loadAll(store, 'bill', BillSchema, all)).records,
    ...(await loadAll(store, 'instalment', InstalmentSchema, all)).records,
  ].filter((r) => r.deleted === true);
  return (fileHash, pages) => {
    const part = pages === undefined ? undefined : { pages, documentKind: 'unknown' as const };
    return deleted.some(
      (r) => r.fileHash === fileHash && samePages(r.fileDocument, part) === 'same',
    );
  };
}
