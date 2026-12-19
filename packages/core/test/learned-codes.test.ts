import { describe, expect, it } from 'vitest';
import {
  ApartmentSchema,
  BillSchema,
  ExtractionResultSchema,
  SupplierProfileSchema,
  cents,
  codesToLearn,
  forgetLearnedCodes,
  hashBytes,
  importBill,
  loadAll,
  readJournal,
  recordPath,
  saveApartment,
  undoBillImport,
} from '../src/index';
import type { ExtractionResult, ImportBillInput } from '../src/index';
import { MemoryStore } from './helpers/memory-store';

// R571. Fake codes only: never real POD or PDR codes.
const POD = 'IT001E00000000';
const PDR = '00000000000000';
const source = { page: 1, box: [10, 20, 110, 40], text: 'testo' };
const field = (value: unknown) => ({ value, confidence: 'high', source });

function tickingClock(): () => string {
  let tick = 0;
  return () => new Date(Date.UTC(2026, 11, 18, 9, 0, 0, tick++)).toISOString();
}
function ids(prefix: string): () => string {
  let count = 0;
  return () => `${prefix}-${String(++count)}`;
}

const apartment = (id: string, supplyCodes?: string[]) => ({
  id,
  v: 1,
  rev: 1,
  name: `Appartamento ${id}`,
  locatore: 'user1',
  posti: 2,
  annualitaStart: { month: 10, day: 1 },
  ...(supplyCodes === undefined ? {} : { supplyCodes }),
});

async function bill(
  text: string,
  month: number,
  identifiers: { kind: 'pod' | 'pdr' | 'customer'; value: string }[] = [
    { kind: 'pod', value: POD },
  ],
  profileRev = 1,
): Promise<{ bytes: Uint8Array; result: ExtractionResult }> {
  const bytes = new TextEncoder().encode(`%PDF-1.7 ${text}`);
  const mm = String(month).padStart(2, '0');
  const result = ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash: await hashBytes(bytes),
    fileName: `${text}.pdf`,
    pages: 1,
    pageRange: [1, 1],
    status: 'riconosciuta',
    profileId: 'prof-luce',
    profileRev,
    kind: 'bill',
    documentKind: 'bill',
    category: 'elettricita',
    fields: {
      supplier: field('Fornitore Luce'),
      number: field(`2026/${text}`),
      issueDate: field(`2026-${mm}-05`),
      dueDate: field(`2026-${mm}-25`),
      periodStart: field(`2026-${mm}-01`),
      periodEnd: field(`2026-${mm}-28`),
      amount: field(9846),
    },
    parts: [],
    identifiers,
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
  });
  return { bytes, result };
}

async function setup(apartments = [apartment('apt-1')]) {
  const store = new MemoryStore();
  for (const a of apartments) await store.writeJsonAtomic(recordPath('apartment', a.id), a);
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
      status: 'bozza',
      autoRegister: true,
      validFrom: '2025-01-01',
      recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
      fields: {},
      identifiers: [],
    }),
  );
  return { store, clock: tickingClock() };
}

const input = (
  doc: { bytes: Uint8Array; result: ExtractionResult },
  mode: 'auto' | 'manual',
  apartmentId = 'apt-1',
): ImportBillInput => ({ result: doc.result, bytes: doc.bytes, apartmentId, mode });

const codesOf = async (store: MemoryStore, id = 'apt-1') =>
  ApartmentSchema.parse(await store.readJson(recordPath('apartment', id))).supplyCodes;

describe('codesToLearn (R571)', () => {
  it('takes POD and PDR, once each, compacted; the customer code only without them', async () => {
    const base = (await bill('base', 1)).result;
    const read = (identifiers: { kind: 'pod' | 'pdr' | 'customer'; value: string }[]) =>
      ExtractionResultSchema.parse({ ...base, identifiers });
    expect(
      codesToLearn(
        read([
          { kind: 'pod', value: 'it001e 00000000' },
          { kind: 'pod', value: POD },
          { kind: 'customer', value: '123' },
          { kind: 'pdr', value: PDR },
        ]),
      ),
    ).toEqual([POD, PDR]);
    expect(codesToLearn(read([{ kind: 'customer', value: 'c 9' }]))).toEqual(['C9']);
    expect(codesToLearn(read([]))).toEqual([]);
  });
});

describe('learning the codes on confirmation (R571)', () => {
  it('adds the code of a confirmed bill, then the next bill registers by itself', async () => {
    const { store, clock } = await setup();
    const first = await bill('a', 1);
    expect(await importBill(store, input(first, 'auto'), 'user1', clock, ids('a'))).toMatchObject({
      status: 'da-rivedere',
      codes: expect.arrayContaining(['apartment-codes-unknown']),
    });
    const confirmed = await importBill(store, input(first, 'manual'), 'user1', clock, ids('c'));
    expect(confirmed).toMatchObject({ status: 'confermata' });
    expect(await codesOf(store)).toEqual([POD]);
    const ops = (await readJournal(store)).operations.filter((o) => o.kind === 'apartment.codes');
    expect(ops).toHaveLength(1);
    expect(ops[0]?.summary).toBe('Aggiunto un codice di utenza a un appartamento.');
    expect(ops[0]?.summary).not.toContain(POD);

    // Trusted by the confirmation (R564), and the code is known: the next one goes by itself.
    const second = await bill('b', 2, [{ kind: 'pod', value: POD }], 2);
    expect(await importBill(store, input(second, 'auto'), 'user1', clock, ids('n'))).toMatchObject({
      status: 'registrata-automaticamente',
    });
  });

  it('keeps the wrong-folder check: a code not among the known ones goes to a person', async () => {
    const { store, clock } = await setup([apartment('apt-1', ['IT000E00000001'])]);
    const path = recordPath('supplierProfile', 'prof-luce');
    const profile = SupplierProfileSchema.parse(await store.readJson(path));
    await store.writeJsonAtomic(path, { ...profile, status: 'confermato' });
    const doc = await bill('a', 1);
    expect(await importBill(store, input(doc, 'auto'), 'user1', clock, ids('a'))).toMatchObject({
      status: 'da-rivedere',
      codes: ['apartment-codes'],
    });
    const known = await bill('b', 2, [{ kind: 'pod', value: 'IT000E00000001' }]);
    expect(await importBill(store, input(known, 'auto'), 'user1', clock, ids('b'))).toMatchObject({
      status: 'registrata-automaticamente',
    });
  });

  it('learns from a corrected reading too, for the apartment confirmed', async () => {
    const { store, clock } = await setup([apartment('apt-1'), apartment('apt-2')]);
    const doc = await bill('a', 1);
    const confirmed = await importBill(
      store,
      { ...input(doc, 'manual', 'apt-2'), corrections: { amount: cents(1234) } },
      'user1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confermata' });
    expect(await codesOf(store, 'apt-2')).toEqual([POD]);
    expect(await codesOf(store, 'apt-1')).toBeUndefined();
  });

  it('does not repeat a code the apartment has, however it is written', async () => {
    const { store, clock } = await setup([apartment('apt-1', ['it001e 00000000'])]);
    await importBill(store, input(await bill('a', 1), 'manual'), 'user1', clock, ids('c'));
    expect(await codesOf(store)).toEqual(['it001e 00000000']);
    const kinds = (await readJournal(store)).operations.map((o) => o.kind);
    expect(kinds).not.toContain('apartment.codes');
  });

  it('does not add a code another apartment has: the bill is confirmed all the same', async () => {
    const { store, clock } = await setup([apartment('apt-1'), apartment('apt-2', [POD])]);
    const doc = await bill('a', 1, [
      { kind: 'pod', value: POD },
      { kind: 'pdr', value: PDR },
    ]);
    const confirmed = await importBill(store, input(doc, 'manual'), 'user1', clock, ids('c'));
    expect(confirmed).toMatchObject({ status: 'confermata' });
    expect(await codesOf(store)).toEqual([PDR]);
    expect(await codesOf(store, 'apt-2')).toEqual([POD]);
  });

  it('writes nothing in a folder that is read-only', async () => {
    const { store, clock } = await setup();
    // A record changed outside Robin (a sync not finished): `checkConsistency` stops every write.
    await saveApartment(store, { id: 'apt-1', locatore: 'user2' }, 'user1', clock, ids('s'));
    const path = recordPath('apartment', 'apt-1');
    await store.writeJsonAtomic(path, {
      ...((await store.readJson(path)) as object),
      locatore: 'altro',
    });
    const before = (await readJournal(store)).operations.length;
    const doc = await bill('a', 1);
    expect(await importBill(store, input(doc, 'manual'), 'user1', clock, ids('c'))).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await codesOf(store)).toBeUndefined();
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('keeps the bill confirmed when the code write fails', async () => {
    const { store: inner, clock } = await setup();
    const path = recordPath('apartment', 'apt-1');
    let writes = 0;
    const store = Object.assign(Object.create(inner) as MemoryStore, {
      writeJsonAtomic: async (at: string, value: unknown) => {
        if (at === path && ++writes === 1) throw new Error('file in uso');
        await inner.writeJsonAtomic(at, value);
      },
    });
    const doc = await bill('a', 1);
    const confirmed = await importBill(store, input(doc, 'manual'), 'user1', clock, ids('c'));
    expect(confirmed).toMatchObject({ status: 'confermata' });
    expect((await loadAll(inner, 'bill', BillSchema)).records).toHaveLength(1);
    expect(await codesOf(inner)).toBeUndefined();
  });

  it('learns nothing from a registration by itself', async () => {
    const { store, clock } = await setup([apartment('apt-1', [PDR])]);
    const path = recordPath('supplierProfile', 'prof-luce');
    const profile = SupplierProfileSchema.parse(await store.readJson(path));
    await store.writeJsonAtomic(path, { ...profile, status: 'confermato' });
    const doc = await bill('a', 1, [
      { kind: 'pdr', value: PDR },
      { kind: 'pod', value: POD },
    ]);
    expect(await importBill(store, input(doc, 'auto'), 'user1', clock, ids('a'))).toMatchObject({
      status: 'registrata-automaticamente',
    });
    expect(await codesOf(store)).toEqual([PDR]);
  });
});

describe('undoing a confirmation takes back the codes it added (R571)', () => {
  it('only those: older codes, codes of a later confirmation and its bill stay', async () => {
    const { store, clock } = await setup([apartment('apt-1', ['IT000E00000001'])]);
    const a = await bill('a', 1, [{ kind: 'pod', value: POD }]);
    const b = await bill('b', 2, [{ kind: 'pdr', value: PDR }]);
    await importBill(store, input(a, 'manual'), 'user1', clock, ids('a'));
    await importBill(store, input(b, 'manual'), 'user1', clock, ids('b'));
    expect(await codesOf(store)).toEqual(['IT000E00000001', POD, PDR]);
    // A change of the apartment in between does not block the undo.
    expect(
      await saveApartment(store, { id: 'apt-1', locatore: 'user2' }, 'user1', clock, ids('s')),
    ).toMatchObject({ status: 'updated' });

    const undone = await undoBillImport(store, a.result.fileHash, 'user1', clock, ids('u'));
    expect(undone).toMatchObject({ status: 'undone' });
    expect(await codesOf(store)).toEqual(['IT000E00000001', PDR]);
    const bills = (await loadAll(store, 'bill', BillSchema)).records;
    expect(bills.map((x) => x.id)).toEqual(['b-1']);
    const last = (await readJournal(store)).operations.at(-1);
    expect(last).toMatchObject({
      kind: 'apartment.codes',
      summary: 'Tolto un codice di utenza da un appartamento.',
    });
    // Again: nothing more to take back.
    await undoBillImport(store, a.result.fileHash, 'user1', clock, ids('v'));
    expect(await codesOf(store)).toEqual(['IT000E00000001', PDR]);
  });

  it('keeps a code a later confirmation learned again', async () => {
    const { store, clock } = await setup();
    const a = await bill('a', 1);
    const b = await bill('b', 2);
    await importBill(store, input(a, 'manual'), 'user1', clock, ids('a'));
    // Taken away by hand, then learned again from bill B.
    await saveApartment(store, { id: 'apt-1', supplyCodes: null }, 'user1', clock, ids('s'));
    await importBill(store, input(b, 'manual'), 'user1', clock, ids('b'));
    expect(await codesOf(store)).toEqual([POD]);
    await undoBillImport(store, a.result.fileHash, 'user1', clock, ids('u'));
    expect(await codesOf(store)).toEqual([POD]);
    // Undoing B, whose learning is the live one, takes it.
    await undoBillImport(store, b.result.fileHash, 'user1', clock, ids('v'));
    expect(await codesOf(store)).toBeUndefined();
  });

  it('reads nothing when no registration was undone', async () => {
    const { store, clock } = await setup();
    let reads = 0;
    const counting = Object.assign(Object.create(store) as MemoryStore, {
      list: async (dir: string) => {
        reads += 1;
        return store.list(dir);
      },
    });
    expect(await forgetLearnedCodes(counting, [], 'user1', clock, ids('u'))).toEqual([]);
    expect(reads).toBe(0);
  });

  it('keeps a code a live supply of the apartment uses', async () => {
    const { store, clock } = await setup();
    const a = await bill('a', 1);
    await importBill(store, input(a, 'manual'), 'user1', clock, ids('a'));
    await store.writeJsonAtomic(recordPath('supply', 'sup-1'), {
      id: 'sup-1',
      v: 1,
      rev: 1,
      label: 'Luce condivisa',
      apartments: [{ apartmentId: 'apt-1', weight: 10000 }],
      supplyCodes: [POD],
    });
    await undoBillImport(store, a.result.fileHash, 'user1', clock, ids('u'));
    expect(await codesOf(store)).toEqual([POD]);
  });

  it('removes nothing when the code was not added by that confirmation', async () => {
    const { store, clock } = await setup([apartment('apt-1', [POD])]);
    const a = await bill('a', 1);
    await importBill(store, input(a, 'manual'), 'user1', clock, ids('a'));
    await undoBillImport(store, a.result.fileHash, 'user1', clock, ids('u'));
    expect(await codesOf(store)).toEqual([POD]);
  });
});

describe('saveApartment of the codes (R571)', () => {
  it('takes them away with null, and refuses one a live supply uses', async () => {
    const { store, clock } = await setup([apartment('apt-1', [POD, PDR])]);
    expect(
      await saveApartment(store, { id: 'apt-1', supplyCodes: [PDR] }, 'u', clock, ids('s')),
    ).toMatchObject({ status: 'updated' });
    expect(await codesOf(store)).toEqual([PDR]);
    await store.writeJsonAtomic(recordPath('supply', 'sup-1'), {
      id: 'sup-1',
      v: 1,
      rev: 1,
      label: 'Gas',
      apartments: [{ apartmentId: 'apt-1', weight: 10000 }],
      supplyCodes: [PDR],
    });
    expect(
      await saveApartment(store, { id: 'apt-1', supplyCodes: null }, 'u', clock, ids('t')),
    ).toMatchObject({ status: 'refused', reason: 'codes-in-use' });
    await store.writeJsonAtomic(recordPath('supply', 'sup-1'), {
      ...((await store.readJson(recordPath('supply', 'sup-1'))) as object),
      rev: 2,
      deleted: true,
    });
    expect(
      await saveApartment(store, { id: 'apt-1', supplyCodes: null }, 'u', clock, ids('w')),
    ).toMatchObject({ status: 'updated' });
    expect(await codesOf(store)).toBeUndefined();
  });
});
