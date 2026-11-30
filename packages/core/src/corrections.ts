/**
 * What a person does with a document «da rivedere» besides confirming it as read (plan 30): the
 * fields of a bill written by hand, «Non è una bolletta», and what the group already knows of a
 * PDF found in a Da_smistare folder.
 */
import { z } from 'zod';
import { commitChange } from './journal';
import type { ExtractionResult } from './extraction';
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
    number: z.string(),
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
  { status: 'dismissed'; operationId: string } | { status: 'refused'; reason: 'unknown-document' };

/**
 * «Non è una bolletta»: the live document `pendingId` is marked `deleted` with one operation
 * `document.dismiss`, which can be undone. The PDF stays where it is; `inboxFileState` then says
 * `dismissed`, so it is not read again.
 */
export async function dismissPendingDocument(
  store: Store,
  pendingId: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<DismissResult> {
  const doc = (await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records.find(
    (d) => d.id === pendingId,
  );
  if (doc === undefined) return { status: 'refused', reason: 'unknown-document' };
  const after = { ...doc, rev: doc.rev + 1, deleted: true };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'document.dismiss',
      apartmentId: doc.apartmentId,
      summary: 'Documento segnato come «non è una bolletta»',
      changes: [{ path: recordPath('pendingDocument', doc.id), before: doc, after }],
    },
    clock,
    newId,
  );
  return { status: 'dismissed', operationId: operation.id };
}

export type InboxFileState = 'registered' | 'waiting' | 'dismissed' | 'new';

/**
 * What the group already knows of a PDF of hash `fileHash`: `registered` when a live bill or
 * instalment comes from it, `waiting` when a live document of it waits for a person, `dismissed`
 * when its only documents were set aside as «non è una bolletta», `new` otherwise. The reading
 * of Da_smistare reads only the `new` ones.
 */
export async function inboxFileState(store: Store, fileHash: string): Promise<InboxFileState> {
  const live = [
    ...(await loadAll(store, 'bill', BillSchema)).records,
    ...(await loadAll(store, 'instalment', InstalmentSchema)).records,
  ];
  if (live.some((r) => r.fileHash === fileHash)) return 'registered';
  const docs = (
    await loadAll(store, 'pendingDocument', PendingDocumentSchema, { includeDeleted: true })
  ).records.filter((d) => d.fileHash === fileHash);
  if (docs.some((d) => d.deleted !== true)) return 'waiting';
  return docs.length > 0 ? 'dismissed' : 'new';
}
