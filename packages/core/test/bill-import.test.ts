import { describe, expect, it } from 'vitest';
import {
  apartmentFolder,
  billFileMove,
  BillSchema,
  cents,
  ExtractionResultSchema,
  PendingDocumentSchema,
  SupplierProfileSchema,
  hashBytes,
  holdsFile,
  importBill,
  InstalmentSchema,
  isoDate,
  loadAll,
  loadDashboard,
  pendingDocuments,
  readJournal,
  recordPath,
  registeredPdf,
  undoBillImport,
} from '../src/index';
import type { ExtractionResult, ImportBillInput } from '../src/index';
import { undoBillCommand } from '../src/commands';
import { MemoryStore } from './helpers/memory-store';

// Synthetic data only: suppliers, numbers and codes are invented (the POD is the fictitious one
// listed in fixtures/README.md).
const POD = 'IT001E12345678';
const PDF = new TextEncoder().encode('%PDF-1.7 bolletta sintetica');
const source = { page: 1, box: [10, 20, 110, 40], text: 'testo' };
const field = (value: unknown, confidence = 'high') => ({ value, confidence, source });

function tickingClock(): () => string {
  let tick = 0;
  return () => new Date(Date.UTC(2026, 10, 17, 9, 0, 0, tick++)).toISOString();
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
    pages: 2,
    pageRange: [1, 2],
    status: 'riconosciuta',
    profileId: 'prof-luce',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'elettricita',
    fields: {
      supplier: field('Fornitore Luce'),
      number: field('2026/0042'),
      issueDate: field('2026-02-05'),
      dueDate: field('2026-02-25'),
      periodStart: field('2025-12-01'),
      periodEnd: field('2026-01-31'),
      amount: field(9846),
      consumption: field({ quantity: '140.0', unit: 'kWh' }),
    },
    parts: [],
    identifiers: [{ kind: 'pod', value: POD }],
    checks: [{ code: 'total-matches-items', ok: true, message: 'Il totale torna.' }],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...overrides,
  });
}

async function setup(profile: Record<string, unknown> = {}) {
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
  await store.writeJsonAtomic(recordPath('tenancy', 'ten-1'), {
    id: 'ten-1',
    v: 1,
    rev: 1,
    apartmentId: 'apt-1',
    tenantId: 't-1',
    from: '2025-01',
    monthlyRent: 40000,
    monthlyForfait: 5000,
  });
  await store.writeJsonAtomic(
    recordPath('supplierProfile', 'prof-luce'),
    SupplierProfileSchema.parse({
      id: 'prof-luce',
      v: 1,
      rev: 1,
      supplier: 'Fornitore Luce',
      kind: 'bill',
      category: 'elettricita',
      status: 'confermato',
      autoRegister: true,
      validFrom: '2025-01-01',
      recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
      fields: {},
      identifiers: [],
      ...profile,
    }),
  );
  const result = reading(await hashBytes(PDF));
  const input: ImportBillInput = {
    result,
    bytes: PDF,
    apartmentId: 'apt-1',
    knownCodes: [POD],
    thresholds: { consumptionAnomalyPercent: 30 },
    mode: 'auto',
  };
  return { store, result, input, clock: tickingClock() };
}

describe('importBill', () => {
  it('registers by itself what passes every check, once', async () => {
    const { store, input, clock } = await setup();
    const first = await importBill(store, input, 'user1', clock, ids('a'));
    expect(first).toMatchObject({ status: 'registrata-automaticamente', ids: ['a-1'] });
    const again = await importBill(store, input, 'user1', clock, ids('b'));
    expect(again).toEqual({ status: 'duplicate', existingId: 'a-1' });
  });

  it('leaves a doubtful reading da rivedere, written once, then a person confirms it', async () => {
    const { store, input, clock } = await setup({ autoRegister: false });
    const first = await importBill(store, input, 'user1', clock, ids('a'));
    expect(first).toMatchObject({
      status: 'da-rivedere',
      pendingId: 'doc-a-2',
      codes: ['profile'],
    });
    expect(first.status === 'da-rivedere' && first.operationId).toBeTruthy();
    const second = await importBill(store, input, 'user1', clock, ids('b'));
    expect(second).toMatchObject({ status: 'da-rivedere', pendingId: 'doc-a-2' });
    expect(second.status === 'da-rivedere' && second.operationId).toBeUndefined();
    expect((await pendingDocuments(store)).map((d) => d.id)).toEqual(['doc-a-2']);

    const confirmed = await importBill(
      store,
      { ...input, mode: 'manual' },
      'user1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata', ids: ['c-1'] });
    expect(await pendingDocuments(store)).toEqual([]);
  });

  // Decided by user1 on 30 Dec 2026 (audit IMPORT-4): never by itself, never refused.
  it.each([0, -6300])(
    'an amount of %i from a trusted supplier waits for a person, who confirms it as read',
    async (amount) => {
      const { store, input, clock } = await setup();
      const result = reading(input.result.fileHash, {
        fields: { ...input.result.fields, amount: field(amount) },
      });
      const held = await importBill(store, { ...input, result }, 'user1', clock, ids('a'));
      expect(held).toMatchObject({
        status: 'da-rivedere',
        codes: ['amount-not-positive'],
        reasons: [
          'Importo zero o negativo: controllalo sul PDF. Se è giusto (per esempio una nota di credito), conferma.',
        ],
        details: [{ kind: 'check', check: { about: { what: 'amount-not-positive' } } }],
      });
      expect((await loadAll(store, 'bill', BillSchema)).records).toEqual([]);

      const confirmed = await importBill(
        store,
        { ...input, result, mode: 'manual' },
        'user1',
        clock,
        ids('c'),
      );
      expect(confirmed).toMatchObject({ status: 'confermata', ids: ['c-1'] });
      expect((await loadAll(store, 'bill', BillSchema)).records.map((b) => b.amount)).toEqual([
        amount,
      ]);
      expect(await pendingDocuments(store)).toEqual([]);
    },
  );

  it('a date more than 12 months after the day of the reading waits for a person', async () => {
    const { store, input, clock } = await setup();
    const ahead = (fields: Record<string, unknown>) =>
      importBill(
        store,
        {
          ...input,
          result: reading(input.result.fileHash, { fields: { ...input.result.fields, ...fields } }),
        },
        'user1',
        clock,
        ids('a'),
      );
    // The clock of the tests says 17 Nov 2026.
    expect(
      await ahead({ periodStart: field('2027-11-01'), periodEnd: field('2027-12-17') }),
    ).toMatchObject({ status: 'da-rivedere', codes: ['date-far-ahead'] });
    expect(await ahead({ issueDate: field('2027-12-17') })).toMatchObject({
      status: 'da-rivedere',
      codes: ['date-far-ahead'],
      reasons: ['La data di emissione è oltre 12 mesi nel futuro: controlla la data sul PDF.'],
    });
    expect(
      await ahead({
        issueDate: field('2027-11-17'),
        periodStart: field('2027-10-01'),
        periodEnd: field('2027-11-17'),
      }),
    ).toMatchObject({ status: 'registrata-automaticamente' });
  });

  it('a bill of two years ago inside a tenancy is still registered by itself', async () => {
    const { store, input, clock } = await setup();
    const tenancy = await store.readJson(recordPath('tenancy', 'ten-1'));
    await store.writeJsonAtomic(recordPath('tenancy', 'ten-1'), {
      ...(tenancy as object),
      from: '2024-01',
    });
    const result = reading(input.result.fileHash, {
      fields: {
        ...input.result.fields,
        issueDate: field('2024-12-05'),
        dueDate: field('2024-12-27'),
        periodStart: field('2024-10-01'),
        periodEnd: field('2024-11-30'),
      },
    });
    const old = await importBill(store, { ...input, result }, 'user1', clock, ids('a'));
    expect(old).toMatchObject({ status: 'registrata-automaticamente', ids: ['a-1'] });
  });

  it('trusts the supplier once a person confirms its reading as read (R564)', async () => {
    const { store, input, clock } = await setup({ status: 'bozza' });
    const first = await importBill(store, input, 'user1', clock, ids('a'));
    expect(first).toMatchObject({ status: 'da-rivedere' });
    const confirmed = await importBill(
      store,
      { ...input, mode: 'manual' },
      'user1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata' });
    const profile = SupplierProfileSchema.parse(
      await store.readJson(recordPath('supplierProfile', 'prof-luce')),
    );
    expect(profile).toMatchObject({ status: 'confermato', rev: 2 });
    const kinds = (await readJournal(store)).operations.map((o) => o.kind);
    expect(kinds).toContain('profile.confirm');
  });

  it('then registers the next bill of that supplier by itself (R564 review)', async () => {
    const { store, input, clock } = await setup({ status: 'bozza' });
    await importBill(store, { ...input, mode: 'manual' }, 'user1', clock, ids('c'));
    const bytes = new TextEncoder().encode('%PDF-1.7 bolletta sintetica seguente');
    const next = reading(await hashBytes(bytes), {
      profileRev: 2,
      fields: {
        ...input.result.fields,
        number: field('2026/0099'),
        issueDate: field('2026-04-05'),
        dueDate: field('2026-04-25'),
        periodStart: field('2026-02-01'),
        periodEnd: field('2026-03-31'),
      },
    });
    const auto = await importBill(
      store,
      { ...input, result: next, bytes },
      'user1',
      clock,
      ids('n'),
    );
    expect(auto).toMatchObject({ status: 'registrata-automaticamente' });
  });

  it('does not trust a profile edited after the reading (R564 review)', async () => {
    const { store, input, clock } = await setup({ status: 'bozza' });
    const path = recordPath('supplierProfile', 'prof-luce');
    const edited = { ...SupplierProfileSchema.parse(await store.readJson(path)), rev: 2 };
    await store.writeJsonAtomic(path, edited);
    const confirmed = await importBill(
      store,
      { ...input, mode: 'manual' },
      'user1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata' });
    expect(await store.readJson(path)).toEqual(edited);
    const kinds = (await readJournal(store)).operations.map((o) => o.kind);
    expect(kinds).not.toContain('profile.confirm');
  });

  it('keeps the bill when the trust step fails (R564 review)', async () => {
    for (const failure of ['stale', 'io'] as const) {
      const { store: inner, input, clock } = await setup({ status: 'bozza' });
      const path = recordPath('supplierProfile', 'prof-luce');
      const original = await inner.readJson(path);
      // The bill is written, then the profile changes under the confirmation, or cannot be read.
      let armed = false;
      const store = Object.assign(Object.create(inner) as MemoryStore, {
        writeJsonAtomic: async (at: string, value: unknown) => {
          await inner.writeJsonAtomic(at, value);
          if (at.startsWith(recordPath('bill', 'x').slice(0, -'x.json'.length))) armed = true;
        },
        readJson: async (at: string) => {
          if (!armed || at !== path) return inner.readJson(at);
          armed = false;
          if (failure === 'io') throw new Error('file in uso');
          const read = await inner.readJson(at);
          await inner.writeJsonAtomic(at, { ...(read as object), rev: 2 });
          return read;
        },
      });
      const confirmed = await importBill(
        store,
        { ...input, mode: 'manual' },
        'user1',
        clock,
        ids('c'),
      );
      expect(confirmed, failure).toMatchObject({ status: 'confermata' });
      expect(await inner.readJson(path), failure).toMatchObject({
        status: 'bozza',
        rev: failure === 'stale' ? 2 : 1,
      });
      if (failure === 'io') expect(await inner.readJson(path)).toEqual(original);
      const kinds = (await readJournal(inner)).operations.map((o) => o.kind);
      expect(kinds, failure).not.toContain('profile.confirm');
    }
  });

  it('keeps the supplier a draft when the person corrected the reading (R564)', async () => {
    const { store, input, clock } = await setup({ status: 'bozza' });
    const confirmed = await importBill(
      store,
      { ...input, mode: 'manual', corrections: { amount: cents(1234) } },
      'user1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata' });
    const profile = SupplierProfileSchema.parse(
      await store.readJson(recordPath('supplierProfile', 'prof-luce')),
    );
    expect(profile).toMatchObject({ status: 'bozza', rev: 1 });
  });

  it('never registers by itself without the codes of the apartment (R261)', async () => {
    const { store, input, clock } = await setup();
    const result = await importBill(store, { ...input, knownCodes: [] }, 'user1', clock, ids('a'));
    expect(result).toMatchObject({ status: 'da-rivedere', codes: ['apartment-codes-unknown'] });
  });

  it('without codes from the caller, takes those kept in the apartment (R314)', async () => {
    const { store, input, clock } = await setup();
    const withoutCodes = { ...input };
    delete withoutCodes.knownCodes;
    const none = await importBill(store, withoutCodes, 'user1', clock, ids('a'));
    expect(none).toMatchObject({ status: 'da-rivedere', codes: ['apartment-codes-unknown'] });
    const path = recordPath('apartment', 'apt-1');
    const apartment = (await store.readJson(path)) as Record<string, unknown>;
    await store.writeJsonAtomic(path, { ...apartment, rev: 2, supplyCodes: [POD] });
    const kept = await importBill(store, withoutCodes, 'user1', clock, ids('b'));
    expect(kept).toMatchObject({ status: 'registrata-automaticamente' });
  });

  it('gives codes for doubtful fields, a wrong apartment code and the reading status', async () => {
    const { store, clock, input } = await setup();
    const doubtful = reading(input.result.fileHash, {
      status: 'da-confermare',
      fields: { ...input.result.fields, number: field('2026/0042', 'medium') },
    });
    const result = await importBill(
      store,
      { ...input, result: doubtful, knownCodes: ['CODICE-INVENTATO-ALTRO'] },
      'user1',
      clock,
      ids('a'),
    );
    expect(result).toMatchObject({
      status: 'da-rivedere',
      codes: ['apartment-codes', 'field:number', 'reading-status', 'status'],
    });
  });

  it('refuses an unknown apartment and an inconsistent store, rejects other bytes', async () => {
    const { store, input, clock } = await setup();
    expect(await importBill(store, { ...input, apartmentId: 'x' }, 'u', clock, ids('a'))).toEqual({
      status: 'refused',
      reason: 'unknown-apartment',
    });
    const other = new TextEncoder().encode('altro');
    expect(await importBill(store, { ...input, bytes: other }, 'u', clock, ids('a'))).toMatchObject(
      { status: 'rejected' },
    );
    await importBill(store, input, 'u', clock, ids('a'));
    await store.writeJsonAtomic(recordPath('bill', 'a-1'), { broken: true });
    expect(await importBill(store, input, 'u', clock, ids('b'))).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });

  it('rejects a manual confirmation of a reading with nothing to register', async () => {
    const { store, input, clock } = await setup();
    const none = reading(input.result.fileHash, { status: 'non-riconosciuta' });
    const result = await importBill(
      store,
      { ...input, result: none, mode: 'manual' },
      'u',
      clock,
      ids('a'),
    );
    expect(result).toMatchObject({ status: 'rejected' });
    expect((await readJournal(store)).operations).toEqual([]);
  });
});

describe('pendingDocuments', () => {
  it('keeps a whole file waiting when only a part of it is registered', async () => {
    const { store, input, clock } = await setup({ autoRegister: false });
    await importBill(store, input, 'u', clock, ids('a'));
    expect(await pendingDocuments(store)).toHaveLength(1);
    const part = reading(input.result.fileHash, { pageRange: [1, 1] });
    const result = await importBill(
      store,
      { ...input, result: part, mode: 'manual' },
      'u',
      clock,
      ids('p'),
    );
    expect(result).toMatchObject({ status: 'confermata' });
    expect(await pendingDocuments(store)).toHaveLength(1);
  });

  it('reports a possible duplicate in auto mode and writes no document to review', async () => {
    const { store, input, clock } = await setup({ autoRegister: false });
    await importBill(store, { ...input, mode: 'manual' }, 'u', clock, ids('a'));
    const again = new TextEncoder().encode('%PDF-1.7 bolletta sintetica, riscaricata');
    const result = await importBill(
      store,
      { ...input, bytes: again, result: reading(await hashBytes(again)) },
      'u',
      clock,
      ids('b'),
    );
    expect(result).toEqual({ status: 'possible-duplicate', existingId: 'a-1' });
    expect((await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records).toEqual([]);
  });
});

describe('importBill of a TARI notice', () => {
  it('writes one instalment per supply read from the store, and takes them back', async () => {
    const { store, clock } = await setup();
    const bytes = new TextEncoder().encode('%PDF-1.7 avviso TARI sintetico');
    for (const [id, label, apartmentId] of [
      ['sup-a', 'Uno', 'apt-1'],
      ['sup-b', 'Due', 'apt-2'],
    ] as const) {
      await store.writeJsonAtomic(recordPath('supply', id), {
        id,
        v: 1,
        rev: 1,
        label,
        apartments: [{ apartmentId, weight: 10000 }],
      });
    }
    const tari = reading(await hashBytes(bytes), {
      kind: 'tari',
      documentKind: 'tari',
      category: null,
      profileId: 'prof-tari',
      fields: {
        supplier: field('Comune di Esempio'),
        number: field('2026/1/00001'),
        issueDate: field('2026-02-20'),
        dueDate: field('2026-03-16'),
        periodStart: field('2026-01-01'),
        periodEnd: field('2026-04-30'),
        amount: field(16603),
      },
      parts: [
        { label: 'Uno', amount: 9003, source },
        { label: 'Due', amount: 7600, source },
      ],
      identifiers: [],
    });
    const input: ImportBillInput = {
      result: tari,
      bytes,
      apartmentId: 'apt-1',
      knownCodes: [],
      thresholds: { consumptionAnomalyPercent: 30 },
      mode: 'manual',
    };
    // R564 review: a TARI confirmation trusts its profile too.
    await store.writeJsonAtomic(
      recordPath('supplierProfile', 'prof-tari'),
      SupplierProfileSchema.parse({
        id: 'prof-tari',
        v: 1,
        rev: 1,
        supplier: 'Comune di Esempio',
        kind: 'tari',
        status: 'bozza',
        autoRegister: true,
        validFrom: '2025-01-01',
        recognise: { allOf: ['Comune di Esempio'], noneOf: [] },
        fields: {},
        identifiers: [],
      }),
    );
    // It waits in «Da rivedere» first: the document kept there only points to the PDF, read again.
    const waiting = await importBill(store, { ...input, mode: 'auto' }, 'u', clock, ids('p'));
    expect(waiting.status).toBe('da-rivedere');
    expect(await pendingDocuments(store)).toHaveLength(1);
    const result = await importBill(store, input, 'u', clock, ids('t'));
    expect(await pendingDocuments(store)).toEqual([]);
    expect(result.status === 'confermata' && result.ids).toHaveLength(2);
    // R609: the number and the declared period are on the disk, for each apartment.
    const saved = (await loadAll(store, 'instalment', InstalmentSchema)).records;
    expect(saved.map((i) => [i.noticeNumber, i.declaredPeriod])).toEqual(
      Array(2).fill(['2026/1/00001', { start: '2026-01-01', end: '2026-04-30' }]),
    );
    expect(await store.readJson(recordPath('supplierProfile', 'prof-tari'))).toMatchObject({
      status: 'confermato',
      rev: 2,
    });
    const undone = await undoBillImport(store, tari.fileHash, 'u', clock, ids('u'));
    // The two instalments, and the document that waits again.
    expect(undone).toMatchObject({ status: 'undone', records: 3 });
    const gone = (await loadAll(store, 'instalment', InstalmentSchema, { includeDeleted: true }))
      .records;
    expect(gone.map((i) => [i.deleted, i.noticeNumber])).toEqual(
      Array(2).fill([true, '2026/1/00001']),
    );
  });

  it('refuses the undo while a live recovery uses an instalment', async () => {
    const { store, clock } = await setup();
    const bytes = new TextEncoder().encode('%PDF-1.7 avviso con recupero');
    await store.writeJsonAtomic(recordPath('supply', 'sup-a'), {
      id: 'sup-a',
      v: 1,
      rev: 1,
      label: 'Uno',
      apartments: [{ apartmentId: 'apt-1', weight: 10000 }],
    });
    const tari = reading(await hashBytes(bytes), {
      kind: 'tari',
      documentKind: 'tari',
      category: null,
      fields: {
        supplier: field('Comune di Esempio'),
        number: field('2026/1/00002'),
        issueDate: field('2026-02-20'),
        dueDate: field('2026-03-16'),
        periodStart: field('2026-01-01'),
        periodEnd: field('2026-04-30'),
        amount: field(9003),
      },
      parts: [{ label: 'Uno', amount: 9003, source }],
      identifiers: [],
    });
    const input: ImportBillInput = {
      result: tari,
      bytes,
      apartmentId: 'apt-1',
      knownCodes: [],
      thresholds: { consumptionAnomalyPercent: 30 },
      mode: 'manual',
    };
    const done = await importBill(store, input, 'u', clock, ids('r'));
    const [instalmentId = ''] = done.status === 'confermata' ? done.ids : [];
    await store.writeJsonAtomic(recordPath('tenantRecovery', 'rec-1'), {
      id: 'rec-1',
      v: 1,
      rev: 1,
      apartmentId: 'apt-1',
      instalmentId,
      amount: 100,
      shares: [{ tenantId: 't-1', amount: 100 }],
      status: 'da-recuperare',
    });
    expect(await undoBillImport(store, tari.fileHash, 'u', clock, ids('u'))).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['rec-1'],
    });
  });
});

describe('undoBillImport of a file with two documents', () => {
  it('asks which one, then takes back only that one', async () => {
    const { store, input, clock } = await setup();
    const part = (first: number, number: string) =>
      reading(input.result.fileHash, {
        pageRange: [first, first],
        fields: Object.fromEntries(
          Object.entries({ ...input.result.fields, number: field(number) }).map(([k, f]) => [
            k,
            { ...f, source: { ...source, page: first } },
          ]),
        ),
      });
    await importBill(
      store,
      { ...input, result: part(1, 'A-1'), mode: 'manual' },
      'u',
      clock,
      ids('a'),
    );
    await importBill(
      store,
      { ...input, result: part(2, 'A-2'), mode: 'manual' },
      'u',
      clock,
      ids('b'),
    );
    const hash = input.result.fileHash;
    expect(await undoBillImport(store, hash, 'u', clock, ids('u'))).toEqual({
      status: 'refused',
      reason: 'several-documents',
      documents: 2,
    });
    expect(
      await undoBillImport(store, hash, 'u', clock, ids('v'), { pages: [1, 1] }),
    ).toMatchObject({ status: 'undone', records: 1 });
    expect((await loadAll(store, 'bill', BillSchema)).records.map((b) => b.id)).toEqual(['b-1']);
    expect(await undoBillImport(store, hash, 'u', clock, ids('w'))).toMatchObject({
      status: 'undone',
      records: 1,
    });
  });
});

describe('undoBillImport', () => {
  it('takes back the bill and the document to review, and can be repeated', async () => {
    const { store, input, result, clock } = await setup({ autoRegister: false });
    await importBill(store, input, 'u', clock, ids('a'));
    await importBill(store, { ...input, mode: 'manual' }, 'u', clock, ids('c'));
    const undone = await undoBillImport(store, result.fileHash, 'u', clock, ids('u'));
    expect(undone).toMatchObject({ status: 'undone', records: 2 });
    expect(undone.status === 'undone' && undone.operations).toHaveLength(2);
    expect((await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records).toEqual([]);
    expect(await undoBillImport(store, result.fileHash, 'u', clock, ids('v'))).toEqual({
      status: 'undone',
      operations: [],
      records: 0,
    });
    // A new reading registers again with new ids.
    expect(
      await importBill(store, { ...input, mode: 'manual' }, 'u', clock, ids('d')),
    ).toMatchObject({ status: 'confermata', ids: ['d-1'] });
  });

  it('refuses while a live match uses the bill', async () => {
    const { store, input, result, clock } = await setup();
    await importBill(store, input, 'u', clock, ids('a'));
    await store.writeJsonAtomic(recordPath('match', 'm-1'), {
      id: 'm-1',
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'a-1',
      transactionId: 'tx-1',
      transactionDate: '2026-02-25',
      amount: 9846,
      part: 'amount',
      confirmed: true,
      by: 'manual',
    });
    expect(await undoBillImport(store, result.fileHash, 'u', clock, ids('u'))).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['m-1'],
    });
  });
});

describe('billFileMove (plan 17, R315)', () => {
  it('files the PDF under the apartment, and brings it back to its Da_smistare', () => {
    expect(billFileMove({ name: 'Casa Nord' }, 'Bollette/Gas/2026/2026-10-05_Gas_X.pdf')).toEqual({
      filed: `${apartmentFolder('Casa Nord')}/Bollette/Gas/2026/2026-10-05_Gas_X.pdf`,
      inbox: `${apartmentFolder('Casa Nord')}/Da_smistare/2026-10-05_Gas_X.pdf`,
    });
  });
});

describe('billFileMove with a folder and an inbox (plan 78)', () => {
  it('uses the folder and the inbox given, else the apartment ones', () => {
    expect(
      billFileMove({ name: 'Casa Nord' }, '01.2026-2027/2026-11-05_Gas_X.pdf', 'scan.pdf', {
        folder: 'Esempio/03.Bollette',
        inbox: 'Esempio/03.Bollette/Da_smistare',
      }),
    ).toEqual({
      filed: 'Esempio/03.Bollette/01.2026-2027/2026-11-05_Gas_X.pdf',
      inbox: 'Esempio/03.Bollette/Da_smistare/scan.pdf',
    });
    expect(
      billFileMove({ name: 'Casa Nord' }, 'x/2026-11-05_Gas_X.pdf', undefined, {
        folder: 'Esempio/03.Bollette',
      }).inbox,
    ).toBe(`${apartmentFolder('Casa Nord')}/Da_smistare/2026-11-05_Gas_X.pdf`);
  });
});

const undoCtx = { who: 'user1', clock: () => '2026-12-08T10:00:00.000Z', newId: ids('u') };

describe('the undo of a bill registered today', () => {
  /** The bill registered, and where its PDF goes and comes back to. */
  async function registered() {
    const { store, input, clock } = await setup();
    await importBill(store, input, 'user1', clock, ids('a'));
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    const plan = billFileMove(
      { name: 'Appartamento Uno' },
      bill?.filePath ?? '',
      bill?.originalName,
    );
    return { store, input, bill, plan };
  }

  it('is filed under the apartment, with no folder of its own', async () => {
    const { bill } = await registered();
    expect(bill?.filePath?.startsWith('Bollette/')).toBe(true);
    expect(bill?.folder).toBeUndefined();
    expect(bill?.inbox).toBeUndefined();
  });

  it('proposes to move its PDF back to Da_smistare', async () => {
    const { store, plan } = await registered();
    store.putBytes(plan.filed, PDF);
    const undone = await undoBillCommand(store, { bytes: PDF }, undoCtx, { details: false });
    expect(undone.body.status).toBe('undone');
    expect(undone.move).toEqual({ from: plan.filed, to: plan.inbox });
  });

  it('never proposes to move back a file Robin did not put there', async () => {
    const { store, plan } = await registered();
    // The name was taken by another file: the move did not happen (file-exists).
    store.putBytes(plan.filed, new TextEncoder().encode('%PDF altro'));
    const undone = await undoBillCommand(store, { bytes: PDF }, undoCtx, { details: false });
    expect(undone.body.status).toBe('undone');
    expect(undone.move).toBeUndefined();
  });

  it('proposes no move when nothing is where the bill was filed', async () => {
    const { store, input, plan } = await registered();
    expect(await holdsFile(store, plan.filed, input.result.fileHash)).toBe(false);
    store.putBytes(plan.filed, PDF);
    expect(await holdsFile(store, plan.filed, input.result.fileHash)).toBe(true);
    store.delete(plan.filed);
    const undone = await undoBillCommand(store, { bytes: PDF }, undoCtx, { details: false });
    expect(undone.body.status).toBe('undone');
    expect(undone.move).toBeUndefined();
  });
});

describe('a bill of older data, filed in a folder of the owners (plan 94)', () => {
  /**
   * A bill as an app between plans 78 and 94 wrote it: `folder` and `inbox` put by hand in the
   * record and in the operation that made it, since nothing writes them any more.
   */
  async function older() {
    const { store, input, clock } = await setup();
    await importBill(store, input, 'user1', clock, ids('a'));
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    if (bill === undefined) throw new Error('no bill');
    // A bill of today is not one of the owners' folders.
    expect(await registeredPdf(store, (r) => r.id === bill.id)).toMatchObject({ owners: false });
    const path = recordPath('bill', bill.id);
    const places = { folder: 'Esempio/03.Bollette', inbox: 'Esempio/03.Bollette/Da_smistare' };
    await store.writeJsonAtomic(path, { ...((await store.readJson(path)) as object), ...places });
    for (const name of await store.list('_app/journal')) {
      const file = `_app/journal/${name}`;
      const operation = (await store.readJson(file)) as {
        changes: { path: string; after: object }[];
      };
      await store.writeJsonAtomic(file, {
        ...operation,
        changes: operation.changes.map((c) =>
          c.path === path ? { ...c, after: { ...c.after, ...places } } : c,
        ),
      });
    }
    return { store, input, bill, places };
  }

  it('is told apart by its `folder`, which nothing writes any more', async () => {
    const { store, bill, places } = await older();
    expect(await registeredPdf(store, (r) => r.id === bill.id)).toMatchObject({
      owners: true,
      pdf: { filed: `${places.folder}/${bill.filePath ?? ''}` },
    });
  });

  it('is undone with its PDF left where it is, never moved', async () => {
    const { store, input, bill } = await older();
    // The same file also where a bill of today is filed: only `folder` keeps it from a move.
    const plan = billFileMove({ name: 'Appartamento Uno' }, bill.filePath ?? '', bill.originalName);
    store.putBytes(plan.filed, PDF);
    expect(await holdsFile(store, plan.filed, input.result.fileHash)).toBe(true);
    const undone = await undoBillCommand(store, { bytes: PDF }, undoCtx, { details: false });
    expect(undone.body.status).toBe('undone');
    expect(undone.move).toBeUndefined();
    expect((await loadAll(store, 'bill', BillSchema)).records).toEqual([]);
  });
});

describe('importBill never names a path another file holds (R502, plan 80)', () => {
  const OTHER = new TextEncoder().encode('%PDF altro file');
  const apartment = { name: 'Appartamento Uno' };

  /** The path the bill gets with nothing in the way, from a store of its own. */
  async function proposed(): Promise<string> {
    const { store, input, clock } = await setup();
    await importBill(store, input, 'u', clock, ids('p'));
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    return bill?.filePath ?? '';
  }
  const at = (filePath: string) => billFileMove(apartment, filePath).filed;

  it('takes the first free name «… (n).pdf»', async () => {
    const name = await proposed();
    const { store, input, clock } = await setup();
    store.putBytes(at(name), OTHER);
    store.putBytes(at(name.replace(/\.pdf$/u, ' (2).pdf')), OTHER);
    await importBill(store, input, 'u', clock, ids('a'));
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    expect(bill?.filePath).toBe(name.replace(/\.pdf$/u, ' (3).pdf'));
  });

  it('keeps the name when the file there is this same PDF, or nothing is there', async () => {
    const name = await proposed();
    const same = await setup();
    same.store.putBytes(at(name), PDF);
    await importBill(same.store, same.input, 'u', same.clock, ids('a'));
    expect((await loadAll(same.store, 'bill', BillSchema)).records[0]?.filePath).toBe(name);
  });

  it('leaves the name of one document of a file with several as it was', async () => {
    const { store, input, clock } = await setup();
    const part = reading(input.result.fileHash, { pageRange: [1, 1] });
    const alone = await setup();
    await importBill(alone.store, { ...alone.input, result: part }, 'u', alone.clock, ids('p'));
    const name = (await loadAll(alone.store, 'bill', BillSchema)).records[0]?.filePath ?? '';
    store.putBytes(at(name), OTHER);
    await importBill(store, { ...input, result: part }, 'u', clock, ids('a'));
    expect((await loadAll(store, 'bill', BillSchema)).records[0]?.filePath).toBe(name);
  });
});

describe('importBill and the consumption alarm (plan 19, R330)', () => {
  // The bill read: 2025-12-01..2026-01-31, 140.0 kWh; the year before 100 kWh, same amount.
  async function withHistory() {
    const ready = await setup();
    await ready.store.writeJsonAtomic(
      recordPath('bill', 'prev'),
      BillSchema.parse({
        id: 'prev',
        v: 1,
        rev: 1,
        apartmentId: 'apt-1',
        category: 'elettricita',
        supplier: 'Fornitore Luce',
        periodStart: '2024-12-01',
        periodEnd: '2025-01-31',
        amount: 9846,
        consumption: { quantity: '100', unit: 'kWh' },
        includedInConguaglio: true,
        sharedWithTenants: true,
        filePath: 'prev.pdf',
        fileHash: 'h-prev',
      }),
    );
    const input = { ...ready.input };
    delete input.thresholds;
    return { ...ready, input };
  }
  const settings = (id: string, extra: Record<string, unknown>) => ({ id, v: 1, rev: 1, ...extra });

  it('without thresholds: no alarm, no error, registered, the comparison without levels', async () => {
    const { store, input, clock } = await withHistory();
    const result = await importBill(store, input, 'user1', clock, ids('a'));
    expect(result).toMatchObject({ status: 'registrata-automaticamente' });
    if (result.status !== 'registrata-automaticamente') return;
    expect(result.checks.map((c) => c.code)).not.toContain('consumption-alarm');
    expect(result.checks.map((c) => c.code)).not.toContain('consumption-anomaly');
    expect(result.consumption?.thresholds).toBe(false);
    expect(result.consumption?.yearBefore?.differences).toEqual([
      { metric: 'consumption', differenceBp: 4000 },
      { metric: 'amount', differenceBp: 0 },
      { metric: 'unitPrice', differenceBp: -2857 },
    ]);
  });

  it('a level of the settings sends the bill to review; the apartment’s own win', async () => {
    const { store, input, clock } = await withHistory();
    await store.writeJsonAtomic(
      recordPath('consumptionSettings', 'soglie-consumi'),
      settings('soglie-consumi', { giallo: { consumption: 3000 }, rosso: { consumption: 5000 } }),
    );
    const flagged = await importBill(store, input, 'user1', clock, ids('a'));
    expect(flagged).toMatchObject({ status: 'da-rivedere', codes: ['consumption-alarm'] });
    if (flagged.status !== 'da-rivedere') return;
    expect(flagged.consumption?.thresholds).toBe(true);
    expect(flagged.consumption?.yearBefore?.differences[0]).toEqual({
      metric: 'consumption',
      differenceBp: 4000,
      level: 'giallo',
    });
    expect(flagged.checks.find((c) => c.code === 'consumption-alarm')).toEqual({
      code: 'consumption-alarm',
      severity: 'warn',
      message:
        "Allarme consumi: consumo +40,00 % rispetto allo stesso periodo dell'anno prima " +
        '(giallo); consumo +40,00 % rispetto alla media dei mesi prima (giallo).',
    });
    // The same file again: the document waiting is found, nothing written, the alarm still there.
    const again = await importBill(store, input, 'user1', clock, ids('w'));
    expect(again).toMatchObject({ status: 'da-rivedere', pendingId: flagged.pendingId });
    expect(again.status === 'da-rivedere' && again.operationId).toBeUndefined();
    expect(again.status === 'da-rivedere' && again.consumption?.thresholds).toBe(true);
    const confirmed = await importBill(
      store,
      { ...input, mode: 'manual' },
      'user1',
      clock,
      ids('m'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata', ids: ['m-1'] });
    const alarms = async () => {
      const r = await loadDashboard(store, { today: isoDate('2026-11-17') });
      return r.status === 'computed' ? r.apartments[0]?.counts : undefined;
    };
    expect(await alarms()).toMatchObject({ 'consumi:giallo': 1 });
    await undoBillImport(store, input.result.fileHash, 'user1', clock, ids('u'));
    expect(Object.keys((await alarms()) ?? {}).filter((c) => c.startsWith('consumi:'))).toEqual([]);

    await store.writeJsonAtomic(
      recordPath('consumptionSettings', 'soglie-consumi-apt-1'),
      settings('soglie-consumi-apt-1', { apartmentId: 'apt-1', rosso: { consumption: 6000 } }),
    );
    const own = await importBill(store, input, 'user1', clock, ids('b'));
    expect(own).toMatchObject({ status: 'registrata-automaticamente' });
    expect(own.status === 'registrata-automaticamente' && own.consumption?.thresholds).toBe(true);
  });

  it('with thresholds, the percentage of the caller adds no second warning', async () => {
    const { store, input, clock } = await withHistory();
    await store.writeJsonAtomic(
      recordPath('consumptionSettings', 'soglie-consumi'),
      settings('soglie-consumi', { giallo: { consumption: 3000 } }),
    );
    const result = await importBill(
      store,
      { ...input, thresholds: { consumptionAnomalyPercent: 30 } },
      'user1',
      clock,
      ids('a'),
    );
    expect(result).toMatchObject({ status: 'da-rivedere', codes: ['consumption-alarm'] });
    expect(result.status === 'da-rivedere' && result.checks.map((c) => c.code)).not.toContain(
      'consumption-anomaly',
    );
  });

  it('a credit note has no level, and a first year without history is registered', async () => {
    const { store, input, clock } = await withHistory();
    await store.writeJsonAtomic(
      recordPath('consumptionSettings', 'soglie-consumi'),
      settings('soglie-consumi', {
        giallo: { consumption: 1, amount: 1, unitPrice: 1 },
        rosso: { consumption: 1, amount: 1, unitPrice: 1 },
      }),
    );
    const credit = reading(input.result.fileHash, {
      fields: {
        ...input.result.fields,
        amount: field(-9846),
        consumption: field({ quantity: '0', unit: 'kWh' }),
      },
    });
    const note = await importBill(store, { ...input, result: credit }, 'user1', clock, ids('a'));
    // A credit note waits for a person (user1, 30 Dec 2026), for its amount only: no alarm.
    expect(note).toMatchObject({ status: 'da-rivedere', codes: ['amount-not-positive'] });
    expect(note.status === 'da-rivedere' && note.consumption?.yearBefore?.differences).toEqual([]);

    const fresh = await setup();
    await fresh.store.writeJsonAtomic(
      recordPath('consumptionSettings', 'soglie-consumi'),
      settings('soglie-consumi', { rosso: { consumption: 1 } }),
    );
    const input2 = { ...fresh.input };
    delete input2.thresholds;
    const first = await importBill(fresh.store, input2, 'user1', fresh.clock, ids('f'));
    expect(first).toMatchObject({ status: 'registrata-automaticamente' });
    if (first.status !== 'registrata-automaticamente') return;
    expect([first.consumption?.thresholds, first.consumption?.yearBefore]).toEqual([
      true,
      undefined,
    ]);
    expect(first.consumption?.recent).toBeUndefined();
  });

  it('only a bill proposal has a comparison', async () => {
    const { store, input, clock } = await withHistory();
    const unknown = reading(input.result.fileHash, { category: null });
    const result = await importBill(store, { ...input, result: unknown }, 'user1', clock, ids('a'));
    expect(result.status).toBe('da-rivedere');
    expect('consumption' in result).toBe(false);
  });
});
