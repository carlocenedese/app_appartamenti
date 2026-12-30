/**
 * «Da rivedere · Documenti», the folder side (plan 32): the documents waiting for a person with
 * their PDF found again in Da_smistare (the core keeps only its hash, R260) and read again (codes
 * are made at each reading), the confirmation with the fields written by hand (plan 30) and
 * «Non è una bolletta». Reads and moves only inside the folder of the group.
 */
import {
  ApartmentSchema,
  BillSchema,
  dismissPendingDocument,
  foldText,
  hashBytes,
  holdsFile,
  importBill,
  isArchived,
  loadAll,
  pendingDocuments,
  registeredPdf,
  saveSupply,
  SupplySchema,
  undoByHand,
  undoneIndex,
} from '@bollette/core';
import type {
  BillCorrections,
  ConsumptionAlarm,
  ExtractionResult,
  ProposalCheck,
  RegistrationReason,
  RejectionCode,
} from '@bollette/core';
import { samePeriodOf } from './bill-add-data';
import { TEXT as ADD } from './bill-add-data.text';
import { apartmentPeriods, closedPeriodsOf } from './bills-data';
import { inboxFolder } from './bills-folder-data';
import { TEXT as INBOX } from './inbox.text';
import type { InboxStore } from './inbox';
import { profilesKey, rememberedReading } from './inbox';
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
  /** Why it waits for a person, from the core: each with its Italian sentence and as data. */
  reasons: RegistrationReason[];
  checks: ProposalCheck[];
  /** The comparison of the consumption, whose levels the alarm among `checks` says (plan 106). */
  consumption?: ConsumptionAlarm;
  /** `not-found`: no PDF of it in Da_smistare; `unreadable`: the reader could not read it. */
  problem?: 'not-found' | 'unreadable';
  /**
   * R568: read again now, the core would register it by itself but for the hold of this page
   * (trusted supplier, clean reading, known codes, no duplicate), and no registration of it was
   * undone.
   */
  trusted?: true;
  /** R614: the utilities of a shared TARI notice already linked, with the names of their apartments. */
  linked?: { label: string; apartments: string[] }[];
}

export interface ReviewIo {
  store: InboxStore;
  readPdf: (input: { pdf: string; profiles: string; at: string }) => Promise<ExtractionResult>;
  profileId: string;
  clock: () => string;
  newId: () => string;
  /** R533: the readings of this session, shared with the reading of Da_smistare (inbox.ts). */
  readings?: Map<string, Promise<ExtractionResult>>;
}

/**
 * Every document waiting, oldest first, each with its PDF read again when it is found.
 * `onlyRead` (R533, in the background at start): the PDFs are read into `io.readings` and
 * nothing is written, so a document dismissed meanwhile does not come back.
 */
export async function loadReviewDocs(io: ReviewIo, onlyRead = false): Promise<ReviewDoc[]> {
  const { store } = io;
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const waiting = await pendingDocuments(store);
  if (waiting.length === 0) return [];
  // The PDFs of every Da_smistare, by hash: read once. A copy in the document's own apartment
  // wins; copies only in other apartments are used when there is one.
  type Copy = { path: string; name: string; bytes: Uint8Array; apartmentId: string };
  const byHash = new Map<string, Copy[]>();
  for (const apartment of apartments) {
    // Plan 94: Robin's own Da_smistare only.
    const inbox = inboxFolder(apartment);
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
  const profiles = await store.absolutePath('_app/dati/supplierProfile');
  const known = io.readings === undefined ? '' : await profilesKey(store);
  const undone = await undoneIndex(store);
  // For a line of the screen only (R614): a supply that cannot be read gives no line.
  const supplies = (await loadAll(store, 'supply', SupplySchema, { tolerant: true })).records;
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
      const at = io.clock();
      const key = { fileHash: doc.fileHash, path: file.path, at, profiles: known };
      reading = await rememberedReading(io.readings, key, async () =>
        io.readPdf({ pdf: await store.absolutePath(file.path), profiles, at }),
      );
    } catch {
      docs.push({ ...found, problem: 'unreadable' });
      continue;
    }
    if (onlyRead) continue;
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
          ? why.details.filter((r) => r.kind !== 'undone-registration')
          : [],
      checks: 'checks' in why ? why.checks : [],
      ...('consumption' in why && why.consumption !== undefined
        ? { consumption: why.consumption }
        : {}),
      // R568: the hold is the only reason, so the core would register it by itself.
      ...(why.status === 'da-rivedere' &&
      why.codes.every((c) => c === 'undone-registration') &&
      !undone(doc.fileHash, doc.pages)
        ? { trusted: true as const }
        : {}),
      // No line for a label two supplies share (the core uses neither, `duplicate-supply`) or for
      // a supply with an apartment that is gone.
      linked: supplies.flatMap((s) => {
        const key = foldText(s.label);
        const names = s.apartments.flatMap(
          (a) => apartments.find((x) => x.id === a.apartmentId)?.name ?? [],
        );
        return names.length === s.apartments.length &&
          supplies.filter((o) => foldText(o.label) === key).length === 1 &&
          reading.parts.some((p) => foldText(p.label) === key)
          ? [{ label: s.label, apartments: names }]
          : [];
      }),
    });
  }
  return onlyRead ? [] : docs;
}

export type ConfirmResult =
  /** `warning`: plan 87, a bill of the same type and period is there (`samePeriodWarning`). */
  | {
      status: 'saved';
      apartmentName: string;
      moved: boolean;
      warning?: string;
      /** For the message: the closed periods it counts in (R505), an empty file left (inbox). */
      note?: string;
      /** R518: the registration, for «Annulla» in its message. */
      undo?: readonly string[];
    }
  /**
   * The core's Italian reason (no path, no command line), its code and, for a proposal with
   * nothing to register, the checks that say why. Without `code` (the browser demo), `reason` is
   * said as it is.
   */
  | { status: 'rejected'; reason: string; code?: RejectionCode; checks?: ProposalCheck[] }
  | { status: 'duplicate' | 'possible-duplicate' }
  /** R611: a utility already linked has the apartment chosen; the links changed meanwhile. */
  | { status: 'apartment-taken' | 'stale' }
  | { status: 'refused' };

/** R611: whose a utility of a shared TARI notice is, as the person chose; none: not in Robin. */
export interface SupplyLink {
  label: string;
  apartmentId?: string;
}

/** «Conferma la bolletta»: registers it with the corrections, then moves its PDF (R315). */
export async function confirmDoc(
  io: ReviewIo,
  doc: ReviewDoc,
  input: { apartmentId: string; corrections: BillCorrections; links?: readonly SupplyLink[] },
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
  const linked: string[] = [];
  // A link of a notice that is not registered goes back: the next choice would find it taken. The
  // core refuses it when a record already uses it; one that fails does not stop the others.
  const unlink = async (): Promise<void> => {
    for (const id of [...linked].reverse()) {
      await undoByHand(store, id, io.profileId, io.clock, io.newId).catch(() => undefined);
    }
  };
  const links = (input.links ?? []).flatMap(({ label, apartmentId }) =>
    apartmentId === undefined ? [] : [{ label, apartmentId }],
  );
  const outside = (input.links ?? []).flatMap((l) => (l.apartmentId === undefined ? l.label : []));
  if (links.length > 0) {
    // An apartment another utility of this notice already has: it would be charged twice.
    const asked = new Set(links.map((l) => foldText(l.label)));
    const others = new Set(
      doc.reading.parts.map((p) => foldText(p.label)).filter((label) => !asked.has(label)),
    );
    const taken = (await loadAll(store, 'supply', SupplySchema)).records
      .filter((s) => others.has(foldText(s.label)))
      .flatMap((s) => s.apartments.map((a) => a.apartmentId));
    if (links.some((l) => taken.includes(l.apartmentId))) return { status: 'apartment-taken' };
  }
  let result: Awaited<ReturnType<typeof importBill>>;
  try {
    for (const { label, apartmentId } of links) {
      const saved = await saveSupply(
        store,
        { label, rows: [{ apartmentId, basisPoints: 10000 }], note: '' },
        io.profileId,
        io.clock,
        io.newId,
      );
      if (saved.status === 'refused') {
        await unlink();
        // Linked or removed elsewhere after the page was read: read again, it asks what is left.
        const stale = saved.reason === 'label-in-use' || saved.reason === 'unknown-apartment';
        return { status: stale ? 'stale' : 'refused' };
      }
      if (saved.status === 'saved') linked.push(saved.operationId);
    }
    result = await importBill(
      store,
      {
        result: doc.reading,
        bytes: doc.bytes,
        apartmentId: input.apartmentId,
        mode: 'manual',
        ...(corrections === undefined ? {} : { corrections }),
        ...(outside.length === 0 ? {} : { outside }),
      },
      io.profileId,
      io.clock,
      io.newId,
    );
  } catch (error) {
    await unlink();
    throw error;
  }
  if (!('ids' in result)) await unlink();
  if (result.status === 'refused') return { status: 'refused' };
  if (result.status === 'rejected') {
    return { status: 'rejected', reason: result.reason, code: result.code, checks: result.checks };
  }
  if (!('ids' in result)) {
    return { status: result.status === 'possible-duplicate' ? 'possible-duplicate' : 'duplicate' };
  }
  const { bill, moved, emptyFileAt, busy } = await fileRegistered(io, doc, result.ids);
  const apartmentName = apartment?.name ?? '';
  const warning = bill === undefined ? '' : await samePeriodOf(store, bill);
  // As «Aggiungi bolletta»: none for a bill out of the conguaglio. The bill is saved by now: a
  // close that does not read (changed on two computers) loses only this sentence.
  const closed =
    bill?.includedInConguaglio === true
      ? await apartmentPeriods(store, bill.apartmentId)
          .then((periods) => closedPeriodsOf(store, periods, bill.apartmentId, bill))
          .catch(() => [])
      : [];
  const note = [
    ...(closed.length === 0 ? [] : [ADD.where(false, closed)]),
    ...(emptyFileAt === undefined ? [] : [INBOX.emptyFiles([emptyFileAt])]),
    ...(busy === true ? [INBOX.busy(1)] : []),
  ].join(' ');
  return {
    status: 'saved',
    apartmentName,
    moved: moved === true,
    ...(warning === '' ? {} : { warning }),
    ...(note === '' ? {} : { note }),
    // «Annulla» takes the links back too, after the registration.
    undo: [...linked, ...(undoOf(result).undo ?? [])],
  };
}

/**
 * After a registration: the PDF of a whole-file bill or TARI notice goes where its record says
 * (R315, R396). `moved` is `undefined` when nothing was to move (a part of a file).
 */
async function fileRegistered(io: ReviewIo, doc: ReviewDoc, ids: readonly string[]) {
  const bill = (await loadAll(io.store, 'bill', BillSchema)).records.find((b) =>
    ids.includes(b.id),
  );
  const pdf = (await registeredPdf(io.store, (r) => ids.includes(r.id)))?.pdf;
  if (pdf === undefined || doc.path === undefined) return { bill };
  let moved = false;
  let emptyFileAt: string | undefined;
  let busy = false;
  try {
    const result = await io.store.moveFiled(doc.path, pdf.filed, pdf.fileHash);
    // The same PDF already there (an undo left it, or a reading filed it) is filed too (R610).
    moved = result === 'moved' || (await holdsFile(io.store, pdf.filed, pdf.fileHash));
    // The move failed after the name was taken: an empty file is left there (as inbox.ts).
    if (!moved && result === 'reserved-left') emptyFileAt = pdf.filed;
    // Another program holds the PDF open (Windows): nothing was put in Bollette.
    busy = !moved && result === 'busy';
  } catch {
    // Registered all the same: the screen says the PDF stayed in Da_smistare.
  }
  return { bill, moved, emptyFileAt, busy };
}

export interface TrustedResult {
  registered: number;
  /** Still waiting: the core no longer registers them by itself, or the folder refused. */
  stayed: number;
  /** Registered, their PDF left in Da_smistare. */
  notMoved: number;
  /** Registered beside a bill of the same type and period (plan 87). */
  samePeriod: number;
  /** Empty files left by a move that failed half way (relative paths, screen only). */
  emptyFiles?: string[];
  /** Of `notMoved`, those whose PDF is open in another program. */
  busy?: number;
  /** The registrations, oldest first, for «Annulla» in the message. */
  undo: string[];
}

/**
 * R568, «Registra quelle dei fornitori fidati»: each document marked `trusted` goes through the
 * core as the reading of Da_smistare would, without the hold; one the core does not register by
 * itself any more stays, and the others go on.
 */
export async function registerTrustedDocs(
  io: ReviewIo,
  docs: readonly ReviewDoc[],
): Promise<TrustedResult> {
  const out: TrustedResult = { registered: 0, stayed: 0, notMoved: 0, samePeriod: 0, undo: [] };
  for (const doc of docs) {
    if (doc.trusted !== true) continue;
    try {
      if (doc.reading === undefined || doc.bytes === undefined) throw new Error('not read');
      const result = await importBill(
        io.store,
        { result: doc.reading, bytes: doc.bytes, apartmentId: doc.apartmentId, mode: 'auto' },
        io.profileId,
        io.clock,
        io.newId,
      );
      if (result.status !== 'registrata-automaticamente') throw new Error(result.status);
      out.registered += 1;
      out.undo.push(result.operationId);
      // Registered: from here a failure leaves its PDF where it is, never the bill unsaid.
      try {
        const { bill, moved, emptyFileAt, busy } = await fileRegistered(io, doc, result.ids);
        if (moved === false) out.notMoved += 1;
        if (emptyFileAt !== undefined) (out.emptyFiles ??= []).push(emptyFileAt);
        if (busy === true) out.busy = (out.busy ?? 0) + 1;
        if (bill !== undefined && (await samePeriodOf(io.store, bill)) !== '') out.samePeriod += 1;
      } catch {
        out.notMoved += 1;
      }
    } catch {
      out.stayed += 1;
    }
  }
  return out;
}

/** «Non è una bolletta»; `wrote` gets its operation, for «Annulla» in the message (choice 24, R603). */
export async function dismissDoc(io: ReviewIo, doc: ReviewDoc, wrote?: string[]): Promise<boolean> {
  const result = await dismissPendingDocument(
    io.store,
    doc.pendingId,
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status !== 'dismissed') return false;
  wrote?.push(result.operationId);
  return true;
}
