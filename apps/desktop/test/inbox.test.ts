import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExtractionResultSchema,
  FileAccessError,
  cents,
  apartmentFolder,
  SupplierProfileSchema,
  hashBytes,
  inboxFileState,
  pendingDocuments,
  readJournal,
  recordPath,
  isoDate,
  saveBillsFolder,
  undoBillImport,
  BillSchema,
  billFileMove,
  loadAll,
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import { inboxMessage, readInbox } from '../src/inbox';
import type { InboxResult } from '../src/inbox';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { renderReview } from '../src/review';
import { confirmDoc, dismissDoc, loadReviewDocs } from '../src/review-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

// Invented data only (the POD is the fictitious one of fixtures/README.md).
const ROOT = '/Dropbox/Gruppo';
const POD = 'IT001E12345678';
const FOLDER = apartmentFolder('Appartamento Uno');
const INBOX = `${ROOT}/${FOLDER}/Da_smistare`;
const source = { page: 1, box: [1, 2, 3, 4] as [number, number, number, number], text: 't' };
const field = (value: unknown) => ({ value, confidence: 'high', source });

function reading(
  fileHash: string,
  fileName: string,
  status: ExtractionResult['status'] = 'riconosciuta',
): ExtractionResult {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash,
    fileName,
    pages: 1,
    pageRange: [1, 1],
    status,
    profileId: 'prof-luce',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'elettricita',
    fields: {
      supplier: field('Fornitore Luce'),
      number: field(fileName),
      issueDate: field('2026-11-05'),
      dueDate: field('2026-11-25'),
      periodStart: field('2026-10-01'),
      periodEnd: field('2026-10-31'),
      amount: field(4620),
    },
    parts: [],
    identifiers: [{ kind: 'pod', value: POD }],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
  });
}

let fs: MemoryFs;
let store: TauriStore;
let readings: Map<string, ExtractionResult>;
let tick: number;
const clock = () => new Date(Date.UTC(2026, 10, 30, 8, 0, 0, tick++)).toISOString();
let ids: number;
const newId = () => `id-${String(ids++)}`;

async function putPdf(
  name: string,
  text: string,
  status?: ExtractionResult['status'],
  inbox = INBOX,
) {
  const bytes = new TextEncoder().encode(text);
  fs.put(`${inbox}/${name}`, bytes);
  readings.set(`${inbox}/${name}`, reading(await hashBytes(bytes), name, status));
}
const readPdf = vi.fn((input: { pdf: string }) => {
  const result = readings.get(input.pdf);
  return result === undefined ? Promise.reject(new Error('x')) : Promise.resolve(result);
});
const run = () => readInbox({ store, readPdf, profileId: 'u-1', clock, newId });

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  readings = new Map();
  tick = 0;
  ids = 0;
  readPdf.mockClear();
  await store.writeJsonAtomic(recordPath('apartment', 'apt-1'), {
    id: 'apt-1',
    v: 1,
    rev: 1,
    name: 'Appartamento Uno',
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
    supplyCodes: [POD],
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
    }),
  );
});

describe('readInbox', () => {
  const who = { profileId: 'u-1', clock, newId };
  it('registers what the core registers by itself, moves its PDF and says where', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const result = await run();
    if (result.status !== 'read') throw new Error(result.status);
    expect(result.registered).toHaveLength(1);
    const [entry] = result.registered;
    expect(entry).toMatchObject({
      apartmentName: 'Appartamento Uno',
      what: 'bolletta Fornitore Luce 01/10/2026–31/10/2026',
    });
    expect(entry?.filedTo?.startsWith(`${FOLDER}/`)).toBe(true);
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(false);
    expect(fs.files.has(`${ROOT}/${entry?.filedTo ?? ''}`)).toBe(true);
    // The reader gets absolute paths inside the folder.
    expect(readPdf.mock.calls[0]?.[0]).toMatchObject({
      pdf: `${INBOX}/bolletta.pdf`,
      profiles: `${ROOT}/_app/dati/supplierProfile`,
    });
  });

  it('says when a bill filed by itself has the type and period of another (plan 87)', async () => {
    await putPdf('a.pdf', '%PDF luce uno');
    await putPdf('b.pdf', '%PDF luce due');
    const result = await run();
    expect(result.registered.map((r) => r.samePeriod)).toEqual([undefined, true]);
    expect(inboxMessage(result)).toContain(
      'Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo per bolletta Fornitore Luce 01/10/2026–31/10/2026 (Appartamento Uno): controlla in Bollette.',
    );
  });

  it('reads each PDF once: a second reading does nothing', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    // This one stays in Da_smistare, waiting: it must not be read again either.
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    readPdf.mockClear();
    const again = await run();
    expect(again).toEqual({ status: 'read', registered: [], waiting: 0, skipped: [] });
    expect(fs.files.has(`${INBOX}/dubbio.pdf`)).toBe(true);
    expect(readPdf).not.toHaveBeenCalled();
  });

  it('never reads a PDF whose name ends in _archivio (plan 77)', async () => {
    await putPdf('vecchia_archivio.pdf', '%PDF archivio');
    const result = await run();
    expect(readPdf).not.toHaveBeenCalled();
    expect(result).toMatchObject({ registered: [], skipped: [] });
  });

  it('leaves for a person what the core does not register by itself, and skips the rest', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    fs.put(`${INBOX}/rotto.pdf`, new TextEncoder().encode('%PDF illeggibile'));
    fs.put(`${INBOX}/note.txt`, 'non un pdf');
    const result = await run();
    expect(result).toMatchObject({
      status: 'read',
      registered: [],
      waiting: 1,
      skipped: [{ file: 'rotto.pdf', why: 'unreadable' }],
    });
    expect(await pendingDocuments(store)).toHaveLength(1);
    expect(fs.files.has(`${INBOX}/dubbio.pdf`)).toBe(true);
    expect(readPdf).toHaveBeenCalledTimes(2);
  });

  it('never registers again by itself a PDF whose registration was undone', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const first = await run();
    if (first.status !== 'read') throw new Error(first.status);
    const filed = first.registered[0]?.filedTo ?? '';
    const bytes = fs.files.get(`${ROOT}/${filed}`) ?? new Uint8Array();
    await undoBillImport(store, await hashBytes(bytes), 'u-1', clock, newId);
    // The undo brings the PDF back to Da_smistare (here by hand, as the screen will).
    await store.moveFile(filed, `${FOLDER}/Da_smistare/bolletta.pdf`);
    const second = await run();
    expect(second).toMatchObject({ status: 'read', registered: [], waiting: 1 });
    const kinds = (await readJournal(store)).operations.map((o) => o.kind);
    expect(kinds.filter((k) => k === 'bill.register-auto')).toHaveLength(1);
  });

  it('files a copy under the next free name when another file is where it should go', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    // Register once to know the destination, then put a file there and read a copy.
    const first = await run();
    if (first.status !== 'read') throw new Error(first.status);
    const filed = first.registered[0]?.filedTo ?? '';
    await undoBillImport(
      store,
      await hashBytes(fs.files.get(`${ROOT}/${filed}`) ?? new Uint8Array()),
      'u-1',
      clock,
      newId,
    );
    fs.put(`${INBOX}/altra.pdf`, new TextEncoder().encode('%PDF luce ottobre, altra copia'));
    readings.set(
      `${INBOX}/altra.pdf`,
      reading(
        await hashBytes(new TextEncoder().encode('%PDF luce ottobre, altra copia')),
        'altra.pdf', // the reader gives the name of the file it read
      ),
    );
    const second = await run();
    // R502, plan 80: the bill never names the path of the file already there.
    expect(second).toMatchObject({ status: 'read', skipped: [] });
    expect(second.registered[0]?.filedTo).toBe(filed.replace(/\.pdf$/u, ' (2).pdf'));
    expect(fs.files.has(`${INBOX}/altra.pdf`)).toBe(false);
    // The undo brings back its own PDF and leaves the file that was already there.
    const opId = second.status === 'read' ? (second.registered[0]?.operationId ?? '') : '';
    expect(await undoAutomatic(store, opId, who)).toBe('undone');
    expect(new TextDecoder().decode(fs.files.get(`${ROOT}/${filed}`))).toBe('%PDF luce ottobre');
    expect(fs.files.has(`${INBOX}/altra.pdf`)).toBe(true);
  });

  it('never moves back a file Robin did not put there, even once its PDF is gone (undo)', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const first = await run();
    if (first.status !== 'read') throw new Error(first.status);
    const filed = first.registered[0]?.filedTo ?? '';
    await undoBillImport(
      store,
      await hashBytes(fs.files.get(`${ROOT}/${filed}`) ?? new Uint8Array()),
      'u-1',
      clock,
      newId,
    );
    const text = '%PDF luce ottobre, altra copia';
    fs.put(`${INBOX}/altra.pdf`, new TextEncoder().encode(text));
    readings.set(
      `${INBOX}/altra.pdf`,
      reading(await hashBytes(new TextEncoder().encode(text)), 'altra.pdf'),
    );
    const second = await run();
    if (second.status !== 'read') throw new Error(second.status);
    // Another file takes the place of the PDF filed, then the person undoes.
    const copy = second.registered[0]?.filedTo ?? '';
    fs.put(`${ROOT}/${copy}`, 'un altro file');
    expect(await undoAutomatic(store, second.registered[0]?.operationId ?? '', who)).toBe(
      'undone-not-moved',
    );
    expect(new TextDecoder().decode(fs.files.get(`${ROOT}/${copy}`))).toBe('un altro file');
    expect(new TextDecoder().decode(fs.files.get(`${ROOT}/${filed}`))).toBe('%PDF luce ottobre');
    expect(fs.files.has(`${INBOX}/altra.pdf`)).toBe(false);
  });

  it('stops when the data of the group do not read, writing nothing', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    fs.put(`${ROOT}/_app/dati/apartment/apt-1.json`, '{}');
    expect(await run()).toEqual({ status: 'refused', registered: [], waiting: 0, skipped: [] });
    expect((await readJournal(store)).operations).toEqual([]);
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
  });
});

describe('readInbox, the hard cases', () => {
  it('registers once two copies of the same PDF, and counts a waiting document once', async () => {
    await putPdf('a.pdf', '%PDF luce ottobre');
    await putPdf('b.pdf', '%PDF luce ottobre');
    const result = await run();
    expect(result.registered).toHaveLength(1);
    expect(result.skipped).toEqual([{ file: 'b.pdf', why: 'duplicate' }]);

    await putPdf('c.pdf', '%PDF dubbio', 'da-confermare');
    await putPdf('d.pdf', '%PDF dubbio', 'da-confermare');
    expect(await run()).toMatchObject({ waiting: 1 });
  });

  it('keeps the registration and says so when the PDF cannot be moved', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const failing = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.reject(new Error('EBUSY')),
    });
    const result = await readInbox({ store: failing, readPdf, profileId: 'u-1', clock, newId });
    expect(result).toMatchObject({
      status: 'read',
      skipped: [{ file: 'bolletta.pdf', why: 'not-moved' }],
    });
    expect(result.registered[0]?.filedTo).toBeUndefined();
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
    // Its undo finds the PDF still in Da_smistare: undone, nothing to move (plan 80).
    const opId = result.registered[0]?.operationId ?? '';
    expect(await undoAutomatic(store, opId, { profileId: 'u-1', clock, newId })).toBe('undone');
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
  });

  it('says where an empty file was left when the move failed half way', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const half = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('reserved-left' as const),
    });
    const result = await readInbox({ store: half, readPdf, profileId: 'u-1', clock, newId });
    expect(result.registered[0]?.emptyFileAt?.startsWith(`${FOLDER}/`)).toBe(true);
    expect(result.registered[0]?.filedTo).toBeUndefined();
  });

  it('stops, keeping the report, when the folder stops answering', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    // A second apartment, read after the first: its folder no longer answers.
    await store.writeJsonAtomic(recordPath('apartment', 'apt-2'), {
      id: 'apt-2',
      v: 1,
      rev: 1,
      name: 'Appartamento Zeta',
      locatore: 'Locatore',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    });
    const silent = Object.assign(Object.create(store) as TauriStore, {
      list: (dir: string) =>
        dir.endsWith('/Da_smistare') && !dir.startsWith(`${FOLDER}/`)
          ? Promise.reject(new FileAccessError(dir, 'EIO'))
          : store.list(dir),
    });
    const result = await readInbox({ store: silent, readPdf, profileId: 'u-1', clock, newId });
    expect(result.status).toBe('refused');
    expect(result.registered).toHaveLength(1);
  });

  it('lets a mistake of the app go up, not dressed as a problem of the folder', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const buggy = Object.assign(Object.create(store) as TauriStore, {
      list: () => Promise.reject(new TypeError('bug')),
    });
    await expect(
      readInbox({ store: buggy, readPdf, profileId: 'u-1', clock, newId }),
    ).rejects.toThrow(TypeError);
  });

  it('reports what it did before the core stopped it', async () => {
    await putPdf('a.pdf', '%PDF luce ottobre');
    await putPdf('b.pdf', '%PDF luce novembre');
    // While b.pdf is read, the record written for a.pdf is found cut short: writes stop.
    const breaking = (input: { pdf: string }) => {
      if (input.pdf.endsWith('/b.pdf')) {
        const bill = [...fs.files.keys()].find((k) => k.includes('/_app/dati/bill/'));
        if (bill !== undefined) fs.put(bill, '{"id":"x"}');
      }
      return readPdf(input);
    };
    const result = await readInbox({ store, readPdf: breaking, profileId: 'u-1', clock, newId });
    expect(result.status).toBe('refused');
    expect(result.registered).toHaveLength(1);
    expect(fs.files.has(`${INBOX}/b.pdf`)).toBe(true);
  });
});

describe('inboxMessage', () => {
  const entry = (over: Partial<InboxResult['registered'][number]> = {}) => ({
    apartmentName: 'A',
    what: 'bolletta X',
    operationId: 'op',
    ...over,
  });
  const result = (registered: InboxResult['registered'], status: 'read' | 'refused' = 'read') =>
    ({ status, registered, waiting: 0, skipped: [] }) as InboxResult;

  it('has nothing to say when nothing happened', () => {
    expect(inboxMessage(result([]))).toBeUndefined();
  });

  it('says how many and where the PDFs are, in the singular and the plural', () => {
    expect(inboxMessage(result([entry({ filedTo: 'A/x.pdf' })]))).toBe(
      'Robin ha registrato da solo una bolletta e spostato il PDF: le trovi in Notifiche.',
    );
    expect(inboxMessage(result([entry()]))).toBe(
      'Robin ha registrato da solo una bolletta; il PDF è rimasto in Da_smistare: le trovi in Notifiche.',
    );
    expect(inboxMessage(result([entry({ filedTo: 'a' }), entry({ filedTo: 'b' })]))).toBe(
      'Robin ha registrato da solo 2 bollette e spostato i PDF: le trovi in Notifiche.',
    );
    expect(inboxMessage(result([entry(), entry()]))).toBe(
      'Robin ha registrato da solo 2 bollette; i PDF sono rimasti in Da_smistare: le trovi in Notifiche.',
    );
    expect(inboxMessage(result([entry({ filedTo: 'a' }), entry(), entry()]))).toBe(
      'Robin ha registrato da solo 3 bollette; 2 PDF sono rimasti in Da_smistare: le trovi in Notifiche.',
    );
  });

  it('names the empty files to remove, and says when the reading stopped', () => {
    expect(
      inboxMessage(
        result([entry({ emptyFileAt: 'A/x.pdf' }), entry({ emptyFileAt: 'A/y.pdf' })], 'refused'),
      ),
    ).toBe(
      'Robin ha registrato da solo 2 bollette; i PDF sono rimasti in Da_smistare: le trovi in Notifiche. ' +
        'Togli a mano i file vuoti in A/x.pdf, A/y.pdf. ' +
        'La lettura delle cartelle Da_smistare si è fermata: la cartella del gruppo va controllata.',
    );
    expect(inboxMessage(result([entry({ emptyFileAt: 'A/x.pdf' })]))).toContain(
      'Togli a mano il file vuoto in A/x.pdf.',
    );
  });
});

describe('recentOperations and undoAutomatic', () => {
  const who = { profileId: 'u-1', clock, newId };

  it('lists the latest changes, newest first, and offers «Annulla» on a bill registered by itself', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const operations = await recentOperations(store);
    expect(operations.map((o) => [o.automatic, o.undoable])).toEqual([
      [false, false],
      [true, true],
    ]);
    expect(operations[1]?.summary).toMatch(/^Registrata bolletta Fornitore Luce/);
    expect(operations[0]?.who).toBe("Un'altra persona");
    expect(await recentOperations(store, 1)).toHaveLength(1);
  });

  it('undoes it and brings its PDF back to Da_smistare, once', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const read = await run();
    if (read.status !== 'read') throw new Error(read.status);
    const opId = read.registered[0]?.operationId ?? '';
    expect(await undoAutomatic(store, opId, who)).toBe('undone');
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
    expect((await recentOperations(store)).every((o) => !o.undoable)).toBe(true);
    expect(await undoAutomatic(store, opId, who)).toBe('refused');
    // Read again: held for a person, not registered by itself (R418).
    expect(await run()).toMatchObject({ registered: [], waiting: 1 });
  });

  it('says where the empty file is when the PDF went back only half way', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const read = await run();
    const half = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('reserved-left' as const),
    });
    expect(await undoAutomatic(half, read.registered[0]?.operationId ?? '', who)).toBe(
      'undone-empty-left',
    );
  });

  it('undoes an old bill whose path holds another file, its PDF still in Da_smistare (R502)', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    // As a bill recorded before plan 80: the move found the name taken and the PDF stayed.
    const taken = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('file-exists' as const),
    });
    const read = await readInbox({ store: taken, readPdf, profileId: 'u-1', clock, newId });
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    if (bill === undefined) throw new Error('no bill');
    const filed = billFileMove(
      { name: 'Appartamento Uno' },
      bill.filePath ?? '',
      undefined,
      bill,
    ).filed;
    fs.put(`${ROOT}/${filed}`, 'un altro file con lo stesso nome');
    expect(await undoAutomatic(store, read.registered[0]?.operationId ?? '', who)).toBe('undone');
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
    expect(new TextDecoder().decode(fs.files.get(`${ROOT}/${filed}`))).toBe(
      'un altro file con lo stesso nome',
    );
  });

  it('undoes it but says so when the PDF cannot go back', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const read = await run();
    if (read.status !== 'read') throw new Error(read.status);
    fs.put(`${INBOX}/bolletta.pdf`, 'un altro file con lo stesso nome');
    expect(await undoAutomatic(store, read.registered[0]?.operationId ?? '', who)).toBe(
      'undone-not-moved',
    );
  });

  it('refuses an operation that is not a registration made by itself', async () => {
    expect(await undoAutomatic(store, 'op-nessuna', who)).toBe('refused');
  });
});

describe('loadReviewDocs, confirmDoc and dismissDoc', () => {
  const io = () => ({ store, readPdf, profileId: 'u-1', clock, newId });

  it('finds the PDF of each waiting document again and says why it waits, writing nothing', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const before = (await readJournal(store)).operations.length;
    const docs = await loadReviewDocs(io());
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      apartmentName: 'Appartamento Uno',
      fileName: 'dubbio.pdf',
      path: `${FOLDER}/Da_smistare/dubbio.pdf`,
    });
    expect(docs[0]?.reading?.fileName).toBe('dubbio.pdf');
    expect(docs[0]?.reasons.length).toBeGreaterThan(0);
    // Read held, but never undone: the reason of an undone registration does not show.
    expect(docs[0]?.reasons.some((r) => r.includes('annullata'))).toBe(false);
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('says each reason of an unknown document once (prova app)', async () => {
    await putPdf('ignoto.pdf', '%PDF ignoto', 'non-riconosciuta');
    await run();
    const docs = await loadReviewDocs(io());
    const outlet = document.createElement('div');
    renderReview(outlet, {
      docs,
      index: 0,
      apartments: [{ id: 'apt-1', name: 'Appartamento Uno' }],
      pdf: { render: () => Promise.resolve({ pages: 1 }) },
      onShow: vi.fn(),
      onConfirm: vi.fn(),
      onDismiss: vi.fn(),
      toast: vi.fn(),
      onDone: vi.fn(),
    });
    // The core joins the failed check into its reason: «Nessun documento da registrare. …».
    const lines = [...outlet.querySelectorAll('.banner-detail')].map((p) => p.textContent);
    const unknown = 'Documento non riconosciuto: nessun profilo di fornitore lo descrive.';
    expect(lines.filter((l) => l?.includes(unknown))).toHaveLength(1);
  });

  it('never reads a PDF of Da_smistare whose name ends in _archivio (plan 77)', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    await store.moveFile(
      `${FOLDER}/Da_smistare/dubbio.pdf`,
      `${FOLDER}/Da_smistare/dubbio_archivio.pdf`,
    );
    readPdf.mockClear();
    const [doc] = await loadReviewDocs(io());
    expect(doc?.problem).toBe('not-found');
    expect(readPdf).not.toHaveBeenCalled();
  });

  it('confirms with the corrections and moves the PDF', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    const result = await confirmDoc(io(), doc, {
      apartmentId: 'apt-1',
      corrections: { amount: cents(4700) },
    });
    expect(result).toEqual({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: true,
      undo: [expect.any(String)],
    });
    expect(fs.files.has(`${INBOX}/dubbio.pdf`)).toBe(false);
    expect(await pendingDocuments(store)).toEqual([]);
    const op = (await readJournal(store)).operations.find((o) => o.kind === 'bill.register');
    expect(op?.reason).toBe('Scritti a mano: importo.');
    // R518 (answer 26): «Annulla» in its message takes it back as Notifiche does, PDF and all.
    expect(result.status === 'saved' && result.undo).toEqual([op?.id]);
    const [row] = await recentOperations(store, 1);
    expect(row).toMatchObject({ id: op?.id, undoable: true, automatic: false });
    expect(await undoAutomatic(store, op?.id ?? '', { profileId: 'u-1', clock, newId })).toBe(
      'undone',
    );
    expect(fs.files.has(`${INBOX}/dubbio.pdf`)).toBe(true);
  });

  it('warns after a confirmation when a bill of the same type and period is there (plan 87)', async () => {
    await putPdf('luce.pdf', '%PDF luce ottobre');
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    expect(await confirmDoc(io(), doc, { apartmentId: 'apt-1', corrections: {} })).toEqual({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: true,
      warning:
        'Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo: Fornitore Luce · N. luce.pdf (ottobre 2026).',
      undo: [expect.any(String)],
    });
  });

  it('sets a document aside, and it is not read again', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    expect(await dismissDoc(io(), doc)).toBe(true);
    expect(await loadReviewDocs(io())).toEqual([]);
    readPdf.mockClear();
    expect(await run()).toMatchObject({ waiting: 0, registered: [] });
    expect(readPdf).not.toHaveBeenCalled();
  });

  it('undoes «Non è una bolletta» from Notifiche: the document waits again (prova app)', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    expect(await dismissDoc(io(), doc)).toBe(true);
    const [dismissed] = await recentOperations(store);
    expect(dismissed).toMatchObject({
      summary: 'Documento segnato come «non è una bolletta»',
      undoable: true,
    });
    const who = { profileId: 'u-1', clock, newId };
    expect(await undoAutomatic(store, dismissed?.id ?? '', who)).toBe('undone-dismiss');
    const [again] = await loadReviewDocs(io());
    expect(again).toMatchObject({ pendingId: doc.pendingId, fileName: 'dubbio.pdf' });
    const [undo, before] = await recentOperations(store);
    expect(undo?.summary).toBe('Annullata: Documento segnato come «non è una bolletta»');
    expect(undo?.undoable).toBe(false);
    expect(before).toMatchObject({ id: dismissed?.id, undoable: false });
    // Waiting again for a person, no longer dismissed: the next reading leaves it alone.
    expect(await inboxFileState(store, doc.reading?.fileHash ?? '')).toBe('waiting');
    expect(await run()).toMatchObject({ waiting: 0, registered: [] });
  });

  it('writes nothing when the new reading covers other pages than the waiting document', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const path = `${INBOX}/dubbio.pdf`;
    const before = readings.get(path) as ExtractionResult;
    readings.set(path, { ...before, pages: 3, pageRange: [1, 2] });
    const ops = (await readJournal(store)).operations.length;
    const [doc] = await loadReviewDocs(io());
    expect(doc?.reasons).toEqual([]);
    expect((await readJournal(store)).operations).toHaveLength(ops);
  });

  it('prefers the copy of the PDF in the apartment of the document', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    await store.writeJsonAtomic(recordPath('apartment', 'apt-2'), {
      id: 'apt-2',
      v: 1,
      rev: 1,
      name: 'Appartamento Zeta',
      locatore: 'Locatore',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    });
    const other = `${ROOT}/${apartmentFolder('Appartamento Zeta')}/Da_smistare/copia.pdf`;
    fs.put(other, fs.files.get(`${INBOX}/dubbio.pdf`) ?? new Uint8Array());
    const [doc] = await loadReviewDocs(io());
    expect(doc?.path).toBe(`${FOLDER}/Da_smistare/dubbio.pdf`);
  });

  it('says when the PDF of a waiting document is gone', async () => {
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    fs.files.delete(`${INBOX}/dubbio.pdf`);
    const [doc] = await loadReviewDocs(io());
    expect(doc?.problem).toBe('not-found');
    expect(await confirmDoc(io(), doc as never, { apartmentId: 'apt-1', corrections: {} })).toEqual(
      {
        status: 'refused',
      },
    );
  });
});

describe("the owners' bills folder (plan 78)", () => {
  const BILLS = 'Esempio/03.Bollette';
  const NEW_INBOX = `${ROOT}/${BILLS}/Da_smistare`;
  const who = { profileId: 'u-1', clock, newId };
  const choose = () =>
    saveBillsFolder(store, { apartmentId: 'apt-1', path: BILLS }, 'u-1', clock, newId);
  const bills = async () => (await loadAll(store, 'bill', BillSchema)).records;
  const dirsUnder = (dir: string) => [...fs.dirs].filter((d) => d.startsWith(`${ROOT}/${dir}/`));

  it('files a bill in the year and type folders and makes the new Da_smistare', async () => {
    await store.makeFolder(`${BILLS}/01.2026-2027/02.Elettricità`);
    await choose();
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const result = await run();
    const filedTo = result.registered[0]?.filedTo ?? '';
    expect(filedTo).toMatch(
      /^Esempio\/03\.Bollette\/01\.2026-2027\/02\.Elettricità\/2026-11-05_Elettricita_.*\.pdf$/,
    );
    expect(fs.files.has(`${ROOT}/${filedTo}`)).toBe(true);
    const [bill] = await bills();
    expect(bill).toMatchObject({ folder: BILLS, inbox: `${FOLDER}/Da_smistare` });
    expect(`${BILLS}/${bill?.filePath ?? ''}`).toBe(filedTo);
    expect(fs.dirs.has(NEW_INBOX)).toBe(true);
  });

  describe('plan 88: a bill a cavallo', () => {
    // A contract from October 2025: its settlement periods cover the two lease years (review I2).
    const contract = () =>
      store.writeJsonAtomic(recordPath('contract', 'c1'), {
        id: 'c1',
        v: 1,
        rev: 1,
        apartmentId: 'apt-1',
        type: '1+1',
        start: '2025-10',
        end: '2027-09',
        settlement: 'annuale',
      });
    const across = async (inbox = INBOX) => {
      await contract();
      const text = '%PDF luce settembre e ottobre';
      const bytes = new TextEncoder().encode(text);
      fs.put(`${inbox}/cavallo.pdf`, bytes);
      const read = reading(await hashBytes(bytes), 'cavallo.pdf');
      read.fields.periodStart = field('2026-09-01') as typeof read.fields.periodStart;
      readings.set(`${inbox}/cavallo.pdf`, read);
      return bytes;
    };
    const filesUnder = (dir: string) =>
      [...fs.files.keys()].filter((f) => f.startsWith(`${ROOT}/${dir}/`));

    it('files it in the latest annualità, a copy in the other; nothing new next time', async () => {
      await store.makeFolder(BILLS);
      await choose();
      const bytes = await across();
      const result = await run();
      const filedTo = result.registered[0]?.filedTo ?? '';
      expect(filedTo).toMatch(/^Esempio\/03\.Bollette\/2026-2027\/[^/]+\.pdf$/);
      const copy = filedTo.replace('2026-2027', '2025-2026');
      expect(fs.files.get(`${ROOT}/${copy}`)).toEqual(bytes);
      expect(fs.files.has(`${INBOX}/cavallo.pdf`)).toBe(false);
      // The copy is in no Da_smistare: a new reading finds nothing, no duplicate either.
      const again = await run();
      expect(again).toMatchObject({ registered: [], skipped: [], waiting: 0 });
      // Undone: the PDF goes back, the copy stays (Robin never deletes).
      expect(await undoAutomatic(store, result.registered[0]?.operationId ?? '', who)).toBe(
        'undone-copies-left',
      );
      expect(fs.files.has(`${INBOX}/cavallo.pdf`)).toBe(true);
      expect(fs.files.has(`${ROOT}/${copy}`)).toBe(true);
      expect(filesUnder(`${BILLS}/2026-2027`)).toEqual([]);
    });

    it('undoes the registration when the copy fails: the PDF waits for a person', async () => {
      await store.makeFolder(BILLS);
      await choose();
      await across();
      const failing = Object.assign(Object.create(store) as TauriStore, {
        writeNewFile: () => Promise.resolve('bad-default-folder' as const),
      });
      const result = await readInbox({ store: failing, readPdf, profileId: 'u-1', clock, newId });
      expect(result.registered).toEqual([]);
      expect(result.skipped).toEqual([{ file: 'cavallo.pdf', why: 'not-copied' }]);
      expect(await bills()).toEqual([]);
      expect(fs.files.has(`${INBOX}/cavallo.pdf`)).toBe(true);
      expect(filesUnder(BILLS)).toEqual([]);
      // Next time it is never registered by itself: it waits in Da rivedere.
      expect((await run()).waiting).toBe(1);
    });

    it('review I1: an undo that fails keeps the bill, files it and says the copy is missing', async () => {
      await store.makeFolder(BILLS);
      await choose();
      await across();
      let broken = false;
      const failing = Object.assign(Object.create(store) as TauriStore, {
        writeNewFile: () => {
          broken = true;
          return Promise.resolve('bad-default-folder' as const);
        },
        writeJsonAtomic: (path: string, value: unknown) => {
          if (!broken) return store.writeJsonAtomic(path, value);
          broken = false;
          return Promise.reject(new Error('disco non scrivibile'));
        },
      });
      const result = await readInbox({ store: failing, readPdf, profileId: 'u-1', clock, newId });
      expect(result.status).toBe('read');
      expect(result.registered).toHaveLength(1);
      expect(result.registered[0]?.copyMissing).toBe('2025-2026');
      expect(fs.files.has(`${INBOX}/cavallo.pdf`)).toBe(false);
      expect(inboxMessage(result)).toContain(
        'La copia del PDF della bolletta Fornitore Luce 01/09/2026–31/10/2026 (Appartamento Uno) nella cartella dell’annualità 2025-2026 non è stata fatta: copiala tu.',
      );
    });

    // A ten-year period is held for review by the core's checks; three lease years are read.
    it('review I2: a bill of many years is copied only where a period or a folder covers', async () => {
      await store.makeFolder(BILLS);
      await choose();
      await contract();
      const text = '%PDF luce di tre annualità';
      const bytes = new TextEncoder().encode(text);
      fs.put(`${INBOX}/lunga.pdf`, bytes);
      const read = reading(await hashBytes(bytes), 'lunga.pdf');
      read.fields.periodStart = field('2025-03-01') as typeof read.fields.periodStart;
      readings.set(`${INBOX}/lunga.pdf`, read);
      const result = await run();
      expect(result.registered[0]?.skippedYears).toEqual(['2024-2025']);
      const years = new Set(
        [...fs.files.keys()]
          .filter((f) => f.startsWith(`${ROOT}/${BILLS}/`))
          .map((f) => f.slice(`${ROOT}/${BILLS}/`.length).split('/')[0]),
      );
      expect([...years].sort()).toEqual(['2025-2026', '2026-2027']);
      expect(inboxMessage(result)).toContain(
        'Per la bolletta Fornitore Luce 01/03/2025–31/10/2026 (Appartamento Uno): nessuna copia nell’annualità 2024-2025: nessun periodo di conguaglio la copre e non ha una cartella.',
      );
    });

    it('review M6: the copies are said to stay also when the PDF was already back', async () => {
      await store.makeFolder(BILLS);
      await choose();
      await across();
      const result = await run();
      const filedTo = result.registered[0]?.filedTo ?? '';
      // Moved back by hand before the undo.
      fs.put(`${INBOX}/cavallo.pdf`, fs.files.get(`${ROOT}/${filedTo}`) ?? new Uint8Array());
      fs.files.delete(`${ROOT}/${filedTo}`);
      expect(await undoAutomatic(store, result.registered[0]?.operationId ?? '', who)).toBe(
        'undone-copies-left',
      );
    });

    it('«Conferma» copies it too, and a failed copy saves nothing', async () => {
      await store.makeFolder(BILLS);
      await choose();
      await store.writeJsonAtomic(
        recordPath('supplierProfile', 'prof-luce'),
        SupplierProfileSchema.parse({
          id: 'prof-luce',
          v: 1,
          rev: 2,
          supplier: 'Fornitore Luce',
          kind: 'bill',
          category: 'elettricita',
          status: 'confermato',
          autoRegister: false,
          validFrom: '2025-01-01',
          recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
          fields: {},
          identifiers: [],
        }),
      );
      await across();
      expect((await run()).waiting).toBe(1);
      const io = { store, readPdf, profileId: 'u-1', clock, newId };
      const [doc] = await loadReviewDocs(io);
      if (doc === undefined) throw new Error('no document');
      const failing = Object.assign(Object.create(store) as TauriStore, {
        writeNewFile: () => Promise.resolve('bad-default-folder' as const),
      });
      expect(
        await confirmDoc({ ...io, store: failing }, doc, { apartmentId: 'apt-1', corrections: {} }),
      ).toEqual({ status: 'not-copied' });
      expect(await bills()).toEqual([]);
      const [still] = await loadReviewDocs(io);
      expect(still?.pendingId).toBe(doc.pendingId);
      // Review I1: the copy fails again and the undo too: the bill stays, moved, the copy said.
      let broken = false;
      const undoFails = Object.assign(Object.create(store) as TauriStore, {
        writeNewFile: () => {
          broken = true;
          return Promise.resolve('bad-default-folder' as const);
        },
        writeJsonAtomic: (path: string, value: unknown) => {
          if (!broken) return store.writeJsonAtomic(path, value);
          broken = false;
          return Promise.reject(new Error('disco non scrivibile'));
        },
      });
      const kept = await confirmDoc({ ...io, store: undoFails }, still ?? doc, {
        apartmentId: 'apt-1',
        corrections: {},
      });
      expect(kept).toMatchObject({
        status: 'saved',
        moved: true,
        warning:
          'Attenzione: la copia nella cartella dell’annualità 2025-2026 non è stata fatta: copiala tu.',
      });
      const [bill] = await bills();
      expect(
        fs.files.has(`${ROOT}/${BILLS}/2025-2026/${bill?.filePath?.split('/').pop() ?? ''}`),
      ).toBe(false);
    });

    it('«Conferma» after a failed copy finds the copy by hash', async () => {
      await store.makeFolder(BILLS);
      await choose();
      await store.writeJsonAtomic(
        recordPath('supplierProfile', 'prof-luce'),
        SupplierProfileSchema.parse({
          id: 'prof-luce',
          v: 1,
          rev: 2,
          supplier: 'Fornitore Luce',
          kind: 'bill',
          category: 'elettricita',
          status: 'confermato',
          autoRegister: false,
          validFrom: '2025-01-01',
          recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
          fields: {},
          identifiers: [],
        }),
      );
      const bytes = await across();
      expect((await run()).waiting).toBe(1);
      const io = { store, readPdf, profileId: 'u-1', clock, newId };
      const [still] = await loadReviewDocs(io);
      if (still === undefined) throw new Error('no document');
      const saved = await confirmDoc(io, still, { apartmentId: 'apt-1', corrections: {} });
      expect(saved).toMatchObject({ status: 'saved', moved: true });
      const [bill] = await bills();
      expect(
        fs.files.get(`${ROOT}/${BILLS}/2025-2026/${bill?.filePath?.split('/').pop() ?? ''}`),
      ).toEqual(bytes);
    });
  });

  it('makes the year folder by moving, never a type folder', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const result = await run();
    expect(result.registered[0]?.filedTo).toMatch(/^Esempio\/03\.Bollette\/2026-2027\/[^/]+\.pdf$/);
    expect(dirsUnder(`${BILLS}/2026-2027`)).toEqual([]);
  });

  it('reads the new Da_smistare too, and an undo brings the PDF back there', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('nuova.pdf', '%PDF luce ottobre', undefined, NEW_INBOX);
    await putPdf('vecchia_archivio.pdf', '%PDF archivio', undefined, NEW_INBOX);
    const result = await run();
    expect(result.registered).toHaveLength(1);
    expect(readPdf).toHaveBeenCalledTimes(1);
    expect((await bills())[0]?.inbox).toBe(`${BILLS}/Da_smistare`);
    expect(fs.files.has(`${NEW_INBOX}/nuova.pdf`)).toBe(false);
    expect(await undoAutomatic(store, result.registered[0]?.operationId ?? '', who)).toBe('undone');
    expect(fs.files.has(`${NEW_INBOX}/nuova.pdf`)).toBe(true);
  });

  it('registers once the same PDF in both Da_smistare, the other copy stays', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('a.pdf', '%PDF luce ottobre', undefined, NEW_INBOX);
    await putPdf('b.pdf', '%PDF luce ottobre');
    const result = await run();
    expect(result.registered).toHaveLength(1);
    expect(result.skipped).toEqual([{ file: 'b.pdf', why: 'duplicate' }]);
    expect(fs.files.has(`${INBOX}/b.pdf`)).toBe(true);
  });

  it('files under the next free name when its name is taken in the year folder (R502)', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const first = await run();
    const filed = first.registered[0]?.filedTo ?? '';
    expect(await undoAutomatic(store, first.registered[0]?.operationId ?? '', who)).toBe('undone');
    fs.put(`${ROOT}/${filed}`, 'un altro file con lo stesso nome');
    const text = '%PDF luce ottobre, altra copia';
    fs.put(`${INBOX}/altra.pdf`, new TextEncoder().encode(text));
    readings.set(
      `${INBOX}/altra.pdf`,
      reading(await hashBytes(new TextEncoder().encode(text)), 'bolletta.pdf'),
    );
    const second = await run();
    expect(second.registered).toHaveLength(1);
    // The undone PDF back in Da_smistare is the same bill again; nothing is left not moved.
    expect(second.skipped).toEqual([{ file: 'bolletta.pdf', why: 'duplicate' }]);
    // The bill names where its PDF is, never the other file (plan 80).
    expect(second.registered[0]?.filedTo).toBe(filed.replace(/\.pdf$/u, ' (2).pdf'));
    expect(new TextDecoder().decode(fs.files.get(`${ROOT}/${filed}`))).toBe(
      'un altro file con lo stesso nome',
    );
    expect(fs.files.has(`${INBOX}/altra.pdf`)).toBe(false);
  });

  it('never moves a file put in the place of the PDF before the move (R502)', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const swapped = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: (from: string, to: string, hash: string) => {
        fs.put(`${ROOT}/${from}`, 'scambiato');
        return store.moveFiled(from, to, hash);
      },
    });
    const result = await readInbox({ store: swapped, readPdf, profileId: 'u-1', clock, newId });
    expect(result.skipped).toEqual([{ file: 'bolletta.pdf', why: 'not-moved' }]);
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
  });

  it('files as before, making nothing, when the bills folder is gone from the disk', async () => {
    await choose();
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const result = await run();
    expect(result.registered[0]?.filedTo?.startsWith(`${FOLDER}/Bollette/Elettricita/2026/`)).toBe(
      true,
    );
    expect(dirsUnder('Esempio')).toEqual([]);
    expect(fs.dirs.has(`${ROOT}/Esempio`)).toBe(false);
  });

  it('never picks a folder whose name is not a usable path, and the reading goes on', async () => {
    await store.makeFolder(BILLS);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2026-2027 `);
    await choose();
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const result = await run();
    expect(result.status).toBe('read');
    expect(result.registered[0]?.filedTo).toMatch(/^Esempio\/03\.Bollette\/2026-2027\/[^/]+\.pdf$/);
  });

  it('reads the own Da_smistare when the new one cannot be made now', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const blocked = Object.assign(Object.create(store) as TauriStore, {
      makeFolder: (dir: string) => Promise.reject(new FileAccessError(dir, 'EIO')),
    });
    const result = await readInbox({ store: blocked, readPdf, profileId: 'u-1', clock, newId });
    expect(result.status).toBe('read');
    expect(result.registered).toHaveLength(1);
  });

  it('leaves a TARI notice in the new Da_smistare, with no folder of its own', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('tari.pdf', '%PDF avviso tari', undefined, NEW_INBOX);
    const path = `${NEW_INBOX}/tari.pdf`;
    const read = readings.get(path) as ExtractionResult;
    readings.set(path, { ...read, kind: 'tari', documentKind: 'tari', category: null });
    expect((await run()).status).toBe('read');
    expect(fs.files.has(path)).toBe(true);
    expect((await bills()).filter((b) => b.folder !== undefined)).toEqual([]);
  });

  it('R518: a TARI notice confirmed by hand is taken back by «Annulla», its PDF where it was', async () => {
    await putPdf('tari.pdf', '%PDF avviso tari', 'da-confermare');
    const path = `${INBOX}/tari.pdf`;
    const read = readings.get(path) as ExtractionResult;
    readings.set(path, { ...read, kind: 'tari', documentKind: 'tari', category: null });
    await run();
    const io = { store, readPdf, profileId: 'u-1', clock, newId };
    const [doc] = await loadReviewDocs(io);
    if (doc === undefined) throw new Error('no doc');
    const result = await confirmDoc(io, doc, { apartmentId: 'apt-1', corrections: {} });
    expect(result).toMatchObject({ status: 'saved', moved: false });
    const op = (await readJournal(store)).operations.find((o) => o.kind === 'instalment.register');
    expect(result.status === 'saved' && result.undo).toEqual([op?.id]);
    const [row] = await recentOperations(store, 1);
    expect(row).toMatchObject({ id: op?.id, undoable: true });
    expect(await undoAutomatic(store, op?.id ?? '', { profileId: 'u-1', clock, newId })).toBe(
      'undone',
    );
    expect(fs.files.has(path)).toBe(true);
    // Read again at the next opening, it waits again in «Da rivedere».
    await run();
    expect(await pendingDocuments(store)).toHaveLength(1);
  });

  it('remembers the own Da_smistare of a PDF confirmed from there', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const io = { store, readPdf, profileId: 'u-1', clock, newId };
    const [doc] = await loadReviewDocs(io);
    if (doc === undefined) throw new Error('no doc');
    expect(await confirmDoc(io, doc, { apartmentId: 'apt-1', corrections: {} })).toMatchObject({
      status: 'saved',
      moved: true,
    });
    expect((await bills())[0]).toMatchObject({ folder: BILLS, inbox: `${FOLDER}/Da_smistare` });
  });

  it('finds a waiting PDF in the new Da_smistare and files it by the corrected period (plan 88)', async () => {
    await store.makeFolder(BILLS);
    await choose();
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare', NEW_INBOX);
    await run();
    const io = { store, readPdf, profileId: 'u-1', clock, newId };
    const [doc] = await loadReviewDocs(io);
    if (doc === undefined) throw new Error('no doc');
    expect(doc.path).toBe(`${BILLS}/Da_smistare/dubbio.pdf`);
    expect(
      await confirmDoc(io, doc, {
        apartmentId: 'apt-1',
        corrections: {
          periodStart: isoDate('2026-09-01'),
          periodEnd: isoDate('2026-09-30'),
        },
      }),
    ).toMatchObject({ status: 'saved', moved: true });
    const [bill] = await bills();
    expect(bill).toMatchObject({ folder: BILLS, inbox: `${BILLS}/Da_smistare` });
    // The consumption months, not the issue date of November (answer 2 of user1).
    expect(bill?.filePath?.startsWith('2025-2026/2026-11-05_')).toBe(true);
    expect(fs.files.has(`${ROOT}/${BILLS}/${bill?.filePath ?? ''}`)).toBe(true);
  });
});
