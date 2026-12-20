import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  BillSchema,
  cents,
  isoDate,
  undoBillImport,
  ExtractionResultSchema,
  SupplierProfileSchema,
  correctedReading,
  dismissPendingDocument,
  hashBytes,
  importBill,
  inboxFileState,
  inboxIndex,
  undoneIndex,
  loadAll,
  pendingDocuments,
  readJournal,
  recordPath,
  undoOperation,
} from '../src/index';
import type { BillCorrections, ExtractionResult, ImportBillInput } from '../src/index';
import { MemoryStore } from './helpers/memory-store';

// Synthetic data only (the POD is the fictitious one of fixtures/README.md).
const POD = 'IT001E12345678';
const PDF = new TextEncoder().encode('%PDF-1.7 bolletta sintetica da correggere');
const source = {
  page: 1,
  box: [10, 20, 110, 40] as [number, number, number, number],
  text: 'testo',
};
const field = (value: unknown, confidence = 'high') => ({ value, confidence, source });

function tickingClock(): () => string {
  let tick = 0;
  return () => new Date(Date.UTC(2026, 10, 30, 9, 0, 0, tick++)).toISOString();
}
function ids(prefix: string): () => string {
  let count = 0;
  return () => `${prefix}-${String(++count)}`;
}

function reading(fileHash: string, overrides: Partial<ExtractionResult> = {}): ExtractionResult {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash,
    fileName: 'bolletta.pdf',
    pages: 1,
    pageRange: [1, 1],
    status: 'da-confermare',
    profileId: 'prof-gas',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'gas',
    fields: {
      supplier: field('Fornitore Gas'),
      number: field('2026-10-4471'),
      issueDate: field('2026-11-05'),
      dueDate: field(null, 'missing'),
      periodStart: field('2026-10-01'),
      periodEnd: field('2026-10-31'),
      amount: field(4620),
    },
    parts: [],
    identifiers: [{ kind: 'pdr', value: POD }],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...overrides,
  });
}

async function setup() {
  const store = new MemoryStore();
  await store.writeJsonAtomic(recordPath('apartment', 'apt-1'), {
    id: 'apt-1',
    v: 1,
    rev: 1,
    name: 'Appartamento Uno',
    locatore: 'user1',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  await store.writeJsonAtomic(
    recordPath('supplierProfile', 'prof-gas'),
    SupplierProfileSchema.parse({
      id: 'prof-gas',
      v: 1,
      rev: 1,
      supplier: 'Fornitore Gas',
      kind: 'bill',
      category: 'gas',
      status: 'confermato',
      autoRegister: false,
      validFrom: '2025-01-01',
      recognise: { allOf: ['Fornitore Gas'], noneOf: [] },
      fields: {},
      identifiers: [],
    }),
  );
  const fileHash = await hashBytes(PDF);
  const input: ImportBillInput = {
    result: reading(fileHash),
    bytes: PDF,
    apartmentId: 'apt-1',
    knownCodes: [POD],
    mode: 'auto',
  };
  return { store, input, fileHash, clock: tickingClock() };
}

describe('correctedReading', () => {
  it('puts the written values in place of the read ones, sure and from no page', async () => {
    const result = reading(await hashBytes(PDF));
    const corrected = correctedReading(result, {
      dueDate: isoDate('2026-12-20'),
      amount: cents(4700),
    });
    expect(corrected.fields.dueDate).toEqual({
      value: '2026-12-20',
      confidence: 'high',
      source: null,
    });
    expect(corrected.fields.amount).toEqual({ value: 4700, confidence: 'high', source: null });
    expect(corrected.fields.supplier).toEqual(result.fields.supplier);
    expect(corrected.status).toBe('da-confermare');
    // The reading itself is left as it was.
    expect(result.fields.dueDate?.value).toBeNull();
  });

  it('makes a document no profile knew a bill to confirm when its type is written', async () => {
    const unknown = reading(await hashBytes(PDF), {
      status: 'non-riconosciuta',
      profileId: null,
      profileRev: null,
      kind: null,
      documentKind: 'unknown',
      category: null,
    });
    const corrected = correctedReading(unknown, { category: 'acqua' });
    expect(corrected).toMatchObject({ kind: 'bill', category: 'acqua', status: 'da-confermare' });
    expect(correctedReading(unknown, { amount: cents(100) }).status).toBe('non-riconosciuta');
  });
});

describe('importBill with corrections', () => {
  it('registers the bill with the fields written by hand, and says which in the journal', async () => {
    const { store, input, clock } = await setup();
    const waiting = await importBill(store, input, 'user1', clock, ids('a'));
    expect(waiting).toMatchObject({ status: 'da-rivedere' });

    const confirmed = await importBill(
      store,
      {
        ...input,
        mode: 'manual',
        corrections: { dueDate: isoDate('2026-12-20'), amount: cents(4700) },
      },
      'user1',
      clock,
      ids('b'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata', ids: ['b-1'] });
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    expect(bill).toMatchObject({ dueDate: '2026-12-20', amount: 4700, supplier: 'Fornitore Gas' });
    const operation = (await readJournal(store)).operations.find((o) => o.kind === 'bill.register');
    expect(operation?.reason).toBe('Scritti a mano: scadenza, importo.');
    expect(await pendingDocuments(store)).toEqual([]);
  });

  it('confirms by hand a document no profile recognised', async () => {
    const { store, input, fileHash, clock } = await setup();
    const unknown = reading(fileHash, {
      status: 'non-riconosciuta',
      profileId: null,
      profileRev: null,
      kind: null,
      documentKind: 'unknown',
      category: null,
    });
    const confirmed = await importBill(
      store,
      { ...input, result: unknown, mode: 'manual', corrections: { category: 'gas' } },
      'user1',
      clock,
      ids('a'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata' });
    const operation = (await readJournal(store)).operations[0];
    expect(operation?.reason).toBe('Scritti a mano: tipo.');
  });

  it('refuses corrections without a person, and values of the wrong form, writing nothing', async () => {
    const { store, input, clock } = await setup();
    await expect(
      importBill(store, { ...input, corrections: { amount: cents(1) } }, 'u', clock, ids('a')),
    ).rejects.toThrow(/only a manual confirmation/);
    await expect(
      importBill(
        store,
        {
          ...input,
          mode: 'manual',
          corrections: { amount: 46.2, extra: 1 } as unknown as BillCorrections,
        },
        'u',
        clock,
        ids('a'),
      ),
    ).rejects.toThrow(ZodError);
    await expect(
      importBill(
        store,
        {
          ...input,
          mode: 'manual',
          corrections: { dueDate: '20/12/2026' } as unknown as BillCorrections,
        },
        'u',
        clock,
        ids('a'),
      ),
    ).rejects.toThrow(ZodError);
    expect((await readJournal(store)).operations).toEqual([]);
  });

  it('checks the bytes against the reading, not against the corrections', async () => {
    const { store, input, clock } = await setup();
    const other = new TextEncoder().encode('%PDF-1.7 un altro file');
    const result = await importBill(
      store,
      { ...input, bytes: other, mode: 'manual', corrections: { amount: cents(4700) } },
      'u',
      clock,
      ids('a'),
    );
    expect(result).toMatchObject({ status: 'rejected' });
  });
});

describe('dismissPendingDocument and inboxFileState', () => {
  it('follows a PDF from new to waiting, dismissed, back to waiting with an undo, registered', async () => {
    const { store, input, fileHash, clock } = await setup();
    expect(await inboxFileState(store, fileHash)).toBe('new');
    const waiting = await importBill(store, input, 'user1', clock, ids('a'));
    if (waiting.status !== 'da-rivedere') throw new Error(waiting.status);
    expect(await inboxFileState(store, fileHash)).toBe('waiting');

    const dismissed = await dismissPendingDocument(
      store,
      waiting.pendingId,
      'user1',
      clock,
      ids('d'),
    );
    if (dismissed.status !== 'dismissed') throw new Error(dismissed.status);
    expect(await pendingDocuments(store)).toEqual([]);
    expect(await inboxFileState(store, fileHash)).toBe('dismissed');
    const op = (await readJournal(store)).operations.find((o) => o.id === dismissed.operationId);
    expect(op).toMatchObject({ kind: 'document.dismiss', apartmentId: 'apt-1' });

    await undoOperation(store, dismissed.operationId, 'user1', clock, ids('u'));
    expect(await inboxFileState(store, fileHash)).toBe('waiting');

    await importBill(store, { ...input, mode: 'manual' }, 'user1', clock, ids('b'));
    expect(await inboxFileState(store, fileHash)).toBe('registered');
  });

  it('refuses a document that is not waiting', async () => {
    const { store, clock } = await setup();
    expect(await dismissPendingDocument(store, 'doc-nessuno', 'u', clock, ids('d'))).toEqual({
      status: 'refused',
      reason: 'unknown-document',
    });
  });

  it('refuses while the folder is not consistent, writing nothing', async () => {
    const { store, input, clock } = await setup();
    const waiting = await importBill(store, input, 'user1', clock, ids('a'));
    if (waiting.status !== 'da-rivedere') throw new Error(waiting.status);
    // A record that is not as the journal says (a save cut short) blocks every write.
    store.putRaw(recordPath('pendingDocument', waiting.pendingId), '{"id":"x"}');
    const before = (await readJournal(store)).operations.length;
    expect(await dismissPendingDocument(store, waiting.pendingId, 'u', clock, ids('d'))).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('refuses a second «Non è una bolletta» of the same document', async () => {
    const { store, input, clock } = await setup();
    const waiting = await importBill(store, input, 'user1', clock, ids('a'));
    if (waiting.status !== 'da-rivedere') throw new Error(waiting.status);
    await dismissPendingDocument(store, waiting.pendingId, 'u', clock, ids('d'));
    expect(await dismissPendingDocument(store, waiting.pendingId, 'u', clock, ids('e'))).toEqual({
      status: 'refused',
      reason: 'unknown-document',
    });
  });

  it('calls a document taken back by an undo new again, not dismissed', async () => {
    const { store, input, fileHash, clock } = await setup();
    const waiting = await importBill(store, input, 'user1', clock, ids('a'));
    if (waiting.status !== 'da-rivedere' || waiting.operationId === undefined) throw new Error();
    await undoOperation(store, waiting.operationId, 'user1', clock, ids('u'));
    expect(await inboxFileState(store, fileHash)).toBe('new');
  });

  it('never registers again by itself a file whose registration was undone', async () => {
    const { store, input, fileHash, clock } = await setup();
    await importBill(store, { ...input, mode: 'manual' }, 'user1', clock, ids('a'));
    expect(await inboxFileState(store, fileHash)).toBe('registered');
    await undoBillImport(store, fileHash, 'user1', clock, ids('u'));
    expect(await inboxFileState(store, fileHash)).toBe('undone');
    // Even when the policy would register it, the file of an undone registration goes to a person.
    const held = await importBill(
      store,
      { ...input, holdForReview: true },
      'user1',
      clock,
      ids('b'),
    );
    if (held.status !== 'da-rivedere') throw new Error(held.status);
    expect(held.codes).toContain('undone-registration');
    expect(held.reasons).toContain(
      'Una registrazione di questo file è stata annullata: decide una persona.',
    );
    const kinds = (await readJournal(store)).operations.map((o) => o.kind);
    expect(kinds.filter((k) => k.startsWith('bill.register'))).toHaveLength(1);
  });

  it('tells the pages of a file registered by parts', async () => {
    const { store, input, fileHash, clock } = await setup();
    const part = reading(fileHash, { pages: 4, pageRange: [1, 2] });
    await importBill(store, { ...input, result: part, mode: 'manual' }, 'user1', clock, ids('a'));
    expect(await inboxFileState(store, fileHash, [1, 2])).toBe('registered');
    expect(await inboxFileState(store, fileHash, [3, 4])).toBe('partial');
    expect(await inboxFileState(store, fileHash)).toBe('partial');
    // Another part waiting for a person is waiting, whatever the registered parts.
    const onPage3 = { ...source, page: 3 };
    const other = reading(fileHash, {
      pages: 4,
      pageRange: [3, 4],
      fields: {
        supplier: { value: 'Fornitore Gas', confidence: 'high', source: onPage3 },
        amount: { value: cents(1200), confidence: 'medium', source: onPage3 },
      },
    });
    await importBill(store, { ...input, result: other }, 'user1', clock, ids('b'));
    expect(await inboxFileState(store, fileHash, [3, 4])).toBe('waiting');
  });

  it('keeps the word of a person after an undone registration', async () => {
    const { store, input, fileHash, clock } = await setup();
    await importBill(store, { ...input, mode: 'manual' }, 'user1', clock, ids('a'));
    await undoBillImport(store, fileHash, 'user1', clock, ids('u'));
    const held = await importBill(store, { ...input, holdForReview: true }, 'u', clock, ids('b'));
    if (held.status !== 'da-rivedere') throw new Error(held.status);
    expect(await inboxFileState(store, fileHash)).toBe('waiting');
    await dismissPendingDocument(store, held.pendingId, 'u', clock, ids('d'));
    expect(await inboxFileState(store, fileHash)).toBe('dismissed');
  });

  it('still knows an undone registration while its file waits for a person (R568)', async () => {
    const { store, input, fileHash, clock } = await setup();
    await importBill(store, input, 'user1', clock, ids('w'));
    expect((await undoneIndex(store))(fileHash)).toBe(false);
    await importBill(store, { ...input, mode: 'manual' }, 'user1', clock, ids('a'));
    await undoBillImport(store, fileHash, 'user1', clock, ids('u'));
    await importBill(store, { ...input, holdForReview: true }, 'u', clock, ids('b'));
    // `inboxFileState` says `waiting` here: the undone part is still told apart.
    expect(await inboxFileState(store, fileHash)).toBe('waiting');
    const undone = await undoneIndex(store);
    expect(undone(fileHash)).toBe(true);
    expect(undone(fileHash, [1, 1])).toBe(false);
    expect(undone('0'.repeat(64))).toBe(false);
  });

  it('answers for many files from one reading of the folder', async () => {
    const { store, input, fileHash, clock } = await setup();
    await importBill(store, input, 'user1', clock, ids('a'));
    const index = await inboxIndex(store);
    expect(index(fileHash)).toBe('waiting');
    expect(index('0'.repeat(64))).toBe('new');
  });
});

describe('corrections and the checks of the proposal', () => {
  it('still runs the checks on the corrected values', async () => {
    const { store, input, clock } = await setup();
    const reversed = await importBill(
      store,
      {
        ...input,
        mode: 'manual',
        corrections: { periodStart: isoDate('2026-11-30'), periodEnd: isoDate('2026-11-01') },
      },
      'u',
      clock,
      ids('a'),
    );
    expect(reversed).toMatchObject({ status: 'rejected' });
    expect((await readJournal(store)).operations).toEqual([]);
  });

  it('refuses corrections of a TARI notice and an unknown document without a type', async () => {
    const { store, input, fileHash, clock } = await setup();
    const tari = reading(fileHash, { kind: 'tari', documentKind: 'tari', category: null });
    await expect(
      importBill(
        store,
        { ...input, result: tari, mode: 'manual', corrections: { amount: cents(1) } },
        'u',
        clock,
        ids('a'),
      ),
    ).rejects.toThrow(/Corrections are for bills/);
    const unknown = reading(fileHash, {
      status: 'senza-testo',
      profileId: null,
      profileRev: null,
      kind: null,
      documentKind: 'unknown',
      category: null,
      fields: {},
    });
    expect(
      await importBill(
        store,
        { ...input, result: unknown, mode: 'manual', corrections: { amount: cents(4620) } },
        'u',
        clock,
        ids('b'),
      ),
    ).toEqual({
      status: 'rejected',
      reason: 'Per un documento non riconosciuto serve anche il tipo di bolletta.',
      code: 'needs-kind',
      checks: [],
    });
  });

  it('refuses an empty number', async () => {
    const { store, input, clock } = await setup();
    await expect(
      importBill(
        store,
        { ...input, mode: 'manual', corrections: { number: ' ' } },
        'u',
        clock,
        ids('a'),
      ),
    ).rejects.toThrow(ZodError);
  });
});
