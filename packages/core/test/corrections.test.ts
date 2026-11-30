import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  ExtractionResultSchema,
  SupplierProfileSchema,
  correctedReading,
  dismissPendingDocument,
  hashBytes,
  importBill,
  inboxFileState,
  loadAll,
  pendingDocuments,
  readJournal,
  recordPath,
  undoOperation,
} from '../src/index';
import type { ExtractionResult, ImportBillInput } from '../src/index';
import { MemoryStore } from './helpers/memory-store';

// Synthetic data only (the POD is the fictitious one of fixtures/README.md).
const POD = 'IT001E12345678';
const PDF = new TextEncoder().encode('%PDF-1.7 bolletta sintetica da correggere');
const source = { page: 1, box: [10, 20, 110, 40], text: 'testo' };
const field = (value: unknown, confidence = 'high') => ({ value, confidence, source });

function tickingClock(): () => string {
  let tick = 0;
  return () => new Date(Date.UTC(2026, 10, 30, 9, 0, 0, tick++)).toISOString();
}
function ids(prefix: string): () => string {
  let count = 0;
  return () => `${prefix}-${String(++count)}`;
}

function reading(fileHash: string, overrides: Record<string, unknown> = {}): ExtractionResult {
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
      dueDate: '2026-12-20' as never,
      amount: 4700 as never,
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
    expect(correctedReading(unknown, { amount: 100 as never }).status).toBe('non-riconosciuta');
  });
});

describe('importBill with corrections', () => {
  it('registers the bill with the fields written by hand, and says which in the journal', async () => {
    const { store, input, clock } = await setup();
    const waiting = await importBill(store, input, 'user1', clock, ids('a'));
    expect(waiting).toMatchObject({ status: 'da-rivedere' });

    const confirmed = await importBill(
      store,
      { ...input, mode: 'manual', corrections: { dueDate: '2026-12-20', amount: 4700 } as never },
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
      importBill(store, { ...input, corrections: { amount: 1 as never } }, 'u', clock, ids('a')),
    ).rejects.toThrow(RangeError);
    await expect(
      importBill(
        store,
        { ...input, mode: 'manual', corrections: { amount: 46.2, extra: 1 } as never },
        'u',
        clock,
        ids('a'),
      ),
    ).rejects.toThrow();
    await expect(
      importBill(
        store,
        { ...input, mode: 'manual', corrections: { dueDate: '20/12/2026' } as never },
        'u',
        clock,
        ids('a'),
      ),
    ).rejects.toThrow();
    expect((await readJournal(store)).operations).toEqual([]);
  });

  it('checks the bytes against the reading, not against the corrections', async () => {
    const { store, input, clock } = await setup();
    const other = new TextEncoder().encode('%PDF-1.7 un altro file');
    const result = await importBill(
      store,
      { ...input, bytes: other, mode: 'manual', corrections: { amount: 4700 as never } },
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
});
