import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_FORMAT,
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
  saveSupply,
  undoBillImport,
  BillSchema,
  InstalmentSchema,
  SupplySchema,
  billFileMove,
  commitChange,
  loadAll,
  closePeriod,
  checkConsistency,
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import { inboxIsEmpty, inboxLeft, inboxMessage, inboxWarnings, readInbox } from '../src/inbox';
import type { InboxResult, Seen } from '../src/inbox';
import { assessFolder } from '../src/folder-data';
import { canUndo, recentOperations, undoAll, undoAutomatic, undoText } from '../src/notifications';
import { renderReview } from '../src/review';
import { confirmDoc, dismissDoc, loadReviewDocs, registerTrustedDocs } from '../src/review-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

// Invented data only (the POD is the fictitious one of fixtures/README.md).
const ROOT = '/Dropbox/Gruppo';
const POD = 'IT001E12345678';
const FOLDER = apartmentFolder('Appartamento Uno');
const INBOX = `${ROOT}/${FOLDER}/Da_smistare`;
const WORKSPACE = {
  workspaceId: 'gruppo-1',
  name: 'Gruppo',
  schemaVersion: DATA_FORMAT,
  minAppVersion: '0.1.0',
  createdAt: '2026-01-01T00:00:00.000Z',
};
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
/** In milliseconds, as `tick`. */
const MINUTE = 60_000;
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
let seen: Seen;
const memory = {
  load: () => Promise.resolve(seen),
  save: (next: Seen) => {
    seen = next;
    return Promise.resolve();
  },
};
const run = () => readInbox({ store, readPdf, profileId: 'u-1', clock, newId, seen: memory });
/** The reading that first sees what is left, and one eleven minutes later (R610). */
const runLater = async () => {
  await run();
  tick += 11 * MINUTE;
  return run();
};

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  readings = new Map();
  tick = 0;
  seen = {};
  ids = 0;
  readPdf.mockClear();
  // A writable group: a folder that is not one is left as it is (R610).
  await store.writeJsonAtomic('_app/workspace.json', WORKSPACE);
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

/** The PDFs filed in the Bollette of the first apartment. */
const underBollette = () =>
  [...fs.files.keys()].filter((k) => k.startsWith(`${ROOT}/${FOLDER}/Bollette/`));

describe('inboxIsEmpty (R583)', () => {
  it('looks at the names only: empty with nothing Robin reads or lists (R610)', async () => {
    expect(await inboxIsEmpty(store)).toBe(true);
    fs.put(`${INBOX}/.DS_Store`, 'x');
    fs.put(`${INBOX}/desktop.ini`, 'x');
    fs.put(`${INBOX}/vecchia_archivio.pdf`, new TextEncoder().encode('%PDF archivio'));
    expect(await inboxIsEmpty(store)).toBe(true);
    // Listed by the reading, so there is something to check.
    fs.put(`${INBOX}/note.txt`, 'non un pdf');
    expect(await inboxIsEmpty(store)).toBe(false);
    fs.files.delete(`${INBOX}/note.txt`);
    await fs.mkdir(`${INBOX}/scansioni`);
    expect(await inboxIsEmpty(store)).toBe(false);
    const read = vi.spyOn(store, 'readBytes');
    await inboxIsEmpty(store);
    expect(read).not.toHaveBeenCalled();
  });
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
    // In the strip of «Da rivedere», not in the message (choice 3, R603).
    expect(inboxMessage(result)).not.toContain('Attenzione');
    expect(inboxWarnings(result).join(' ')).toContain(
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
    expect(again).toEqual({
      status: 'read',
      saidBefore: true,
      registered: [],
      waiting: 0,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    });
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
      skipped: [
        { file: 'note.txt', why: 'other' },
        { file: 'rotto.pdf', why: 'unreadable' },
      ],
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
    expect(await run()).toEqual({
      status: 'refused',
      registered: [],
      waiting: 0,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    });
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
    // The second copy is not needed: its PDF is filed (R610).
    expect(result).toMatchObject({ trashed: 0, skipped: [{ file: 'b.pdf', why: 'later' }] });
    expect(await runLater()).toMatchObject({ trashed: 1, skipped: [] });
    expect([...fs.trash.keys()]).toEqual([`${INBOX}/b.pdf`]);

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

  it('NATIVE-2: a PDF open in another program stays in Da_smistare, with what to do', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const held = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('busy' as const),
    });
    const result = await readInbox({ store: held, readPdf, profileId: 'u-1', clock, newId });
    // Registered all the same, as for any PDF that did not move; nothing is left in Bollette.
    expect(result.registered).toHaveLength(1);
    expect(result.registered[0]?.filedTo).toBeUndefined();
    expect(result.registered[0]?.emptyFileAt).toBeUndefined();
    expect(result.skipped).toEqual([
      { file: 'bolletta.pdf', apartmentName: 'Appartamento Uno', why: 'busy' },
    ]);
    expect(inboxLeft(result)).toEqual([
      '1 PDF già registrato resta in Da_smistare: è aperto in un altro programma. Chiudilo e premi «Controlla Da_smistare». bolletta.pdf (Appartamento Uno).',
    ]);
    expect(inboxWarnings(result)).toEqual([]);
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
    ({
      status,
      registered,
      waiting: 0,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    }) as InboxResult;

  it('has nothing to say when nothing happened', () => {
    expect(inboxMessage(result([]))).toBeUndefined();
  });

  it('says how many and where the PDFs are, in the singular and the plural', () => {
    expect(inboxMessage(result([entry({ filedTo: 'A/x.pdf' })]))).toBe(
      'Robin ha registrato da solo una bolletta e spostato il PDF: le trovi in Cronologia.',
    );
    expect(inboxMessage(result([entry()]))).toBe(
      'Robin ha registrato da solo una bolletta; il PDF è rimasto in Da_smistare: le trovi in Cronologia.',
    );
    expect(inboxMessage(result([entry({ filedTo: 'a' }), entry({ filedTo: 'b' })]))).toBe(
      'Robin ha registrato da solo 2 bollette e spostato i PDF: le trovi in Cronologia.',
    );
    expect(inboxMessage(result([entry(), entry()]))).toBe(
      'Robin ha registrato da solo 2 bollette; i PDF sono rimasti in Da_smistare: le trovi in Cronologia.',
    );
    expect(inboxMessage(result([entry({ filedTo: 'a' }), entry(), entry()]))).toBe(
      'Robin ha registrato da solo 3 bollette; 2 PDF sono rimasti in Da_smistare: le trovi in Cronologia.',
    );
  });

  it('names the empty files to remove, and says when the reading stopped, for the strip (choice 3)', () => {
    const stopped = result(
      [entry({ emptyFileAt: 'A/x.pdf' }), entry({ emptyFileAt: 'A/y.pdf' })],
      'refused',
    );
    // The message says only what was done.
    expect(inboxMessage(stopped)).toBe(
      'Robin ha registrato da solo 2 bollette; i PDF sono rimasti in Da_smistare: le trovi in Cronologia.',
    );
    expect(inboxWarnings(stopped)).toEqual([
      'Togli a mano i file vuoti in A/x.pdf e A/y.pdf.',
      'La lettura delle cartelle Da_smistare si è fermata: la cartella del gruppo va controllata.',
    ]);
    expect(inboxWarnings(result([entry({ emptyFileAt: 'A/x.pdf' })]))).toEqual([
      'Togli a mano il file vuoto in A/x.pdf.',
    ]);
    expect(inboxWarnings(result([entry()]))).toEqual([]);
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

  it('NATIVE-2: says that the PDF is open in another program when it could not go back', async () => {
    await putPdf('bolletta.pdf', '%PDF luce ottobre');
    const read = await run();
    const held = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('busy' as const),
    });
    const undo = (id: string) => undoAutomatic(held, id, who);
    expect(await undoAll(undo, [read.registered[0]?.operationId ?? ''])).toEqual({
      text: 'Registrazione annullata. Il PDF è aperto in un altro programma ed è rimasto nella cartella della bolletta: chiudilo e spostalo tu in Da_smistare.',
      wrote: true,
    });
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
    expect(docs[0]?.reasons.some((r) => r.kind === 'undone-registration')).toBe(false);
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('keeps a reading for the session: the same file, day and profiles are not read again (R533)', async () => {
    // A scan read by OCR takes seconds: «Da rivedere» read every waiting PDF at every opening.
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    const readings = new Map();
    readPdf.mockClear();
    const first = await loadReviewDocs({ ...io(), readings });
    const again = await loadReviewDocs({ ...io(), readings });
    expect(readPdf).toHaveBeenCalledTimes(1);
    expect(again[0]?.reading).toEqual(first[0]?.reading);
    // A profile of a supplier that changes reads it again.
    await store.writeJsonAtomic('_app/dati/supplierProfile/p-nuovo.json', {
      id: 'p-nuovo',
      rev: 1,
    });
    await loadReviewDocs({ ...io(), readings });
    expect(readPdf).toHaveBeenCalledTimes(2);
    // A file that is not a profile, or does not read, does not stop «Da rivedere».
    await store.writeJsonAtomic('_app/dati/supplierProfile/.DS_Store', {});
    fs.put(
      `${ROOT}/_app/dati/supplierProfile/rovinato.json`,
      new TextEncoder().encode('{ non json'),
    );
    expect(await loadReviewDocs({ ...io(), readings })).toHaveLength(1);
  });

  it('reads at start what the reading of Da_smistare read, and the warm-up writes nothing (R533)', async () => {
    const readings = new Map();
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await readInbox({ store, readPdf, profileId: 'u-1', clock, newId, readings });
    readPdf.mockClear();
    const before = (await readJournal(store)).operations.length;
    expect(await loadReviewDocs({ ...io(), readings }, true)).toEqual([]);
    expect((await readJournal(store)).operations).toHaveLength(before);
    await loadReviewDocs({ ...io(), readings });
    expect(readPdf).not.toHaveBeenCalled();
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
    // R518 (answer 26): «Annulla» in its message takes it back as Cronologia does, PDF and all.
    expect(result.status === 'saved' && result.undo).toEqual([op?.id]);
    const [row] = await recentOperations(store, 1);
    expect(row).toMatchObject({ id: op?.id, undoable: true, automatic: false });
    expect(await undoAutomatic(store, op?.id ?? '', { profileId: 'u-1', clock, newId })).toBe(
      'undone',
    );
    expect(fs.files.has(`${INBOX}/dubbio.pdf`)).toBe(true);
  });

  it('a credit note of a trusted supplier waits, says why, and a person confirms it as read', async () => {
    // Decided by user1 on 30 Dec 2026: an amount of zero or less never goes in by itself.
    await putPdf('nota.pdf', '%PDF nota di credito');
    const read = readings.get(`${INBOX}/nota.pdf`);
    if (read === undefined) throw new Error('no reading');
    readings.set(`${INBOX}/nota.pdf`, {
      ...read,
      fields: { ...read.fields, amount: field(cents(-6300)) as typeof read.fields.amount },
    });
    expect(await run()).toMatchObject({ waiting: 1, registered: [] });
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    expect(doc.reasons.map((r) => r.message)).toEqual([
      'Importo zero o negativo: controllalo sul PDF. Se è giusto (per esempio una nota di credito), conferma.',
    ]);
    // Not among «Registra le N» (R568): the supplier is trusted, this bill is not.
    expect(doc.trusted).toBeUndefined();
    expect(await confirmDoc(io(), doc, { apartmentId: 'apt-1', corrections: {} })).toMatchObject({
      status: 'saved',
      moved: true,
    });
    expect((await loadAll(store, 'bill', BillSchema)).records.map((b) => b.amount)).toEqual([
      -6300,
    ]);
    expect(await pendingDocuments(store)).toEqual([]);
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

  it('undoes «Non è una bolletta» from Cronologia: the document waits again (prova app)', async () => {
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

  it('R518: a TARI notice confirmed by hand is taken back by «Annulla», its PDF filed and back (R396, R610)', async () => {
    await putPdf('tari.pdf', '%PDF avviso tari', 'da-confermare');
    const path = `${INBOX}/tari.pdf`;
    const read = readings.get(path) as ExtractionResult;
    readings.set(path, { ...read, kind: 'tari', documentKind: 'tari', category: null });
    await run();
    const io = { store, readPdf, profileId: 'u-1', clock, newId };
    const [doc] = await loadReviewDocs(io);
    if (doc === undefined) throw new Error('no doc');
    const result = await confirmDoc(io, doc, { apartmentId: 'apt-1', corrections: {} });
    expect(result).toMatchObject({ status: 'saved', moved: true });
    expect(fs.files.has(path)).toBe(false);
    expect(underBollette()).toHaveLength(1);
    expect(underBollette()[0]).toContain('/Bollette/Rifiuti/2026/');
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

  describe('R611: a shared TARI notice whose utilities have no apartment yet', () => {
    const who = { profileId: 'u-1', clock, newId };
    const io = () => ({ store, readPdf, ...who });
    const supplies = async () => (await loadAll(store, 'supply', SupplySchema)).records;
    const waiting = async () => {
      const first = await store.readJson(recordPath('apartment', 'apt-1'));
      await store.writeJsonAtomic(recordPath('apartment', 'apt-2'), {
        ...(first as object),
        id: 'apt-2',
        name: 'Appartamento Due',
      });
      await putPdf('tari.pdf', '%PDF avviso tari', 'da-confermare');
      const path = `${INBOX}/tari.pdf`;
      const read = readings.get(path) as ExtractionResult;
      const parts = [
        { label: '00000000000001', amount: cents(3000), source },
        { label: '00000000000002', amount: cents(1620), source },
      ];
      readings.set(path, { ...read, kind: 'tari', documentKind: 'tari', category: null, parts });
      await run();
      const [doc] = await loadReviewDocs(io());
      if (doc === undefined) throw new Error('no doc');
      return doc;
    };
    const links = [
      { label: '00000000000001', apartmentId: 'apt-1' },
      { label: '00000000000002', apartmentId: 'apt-2' },
    ];

    it('links them and registers one instalment each; «Annulla» takes all of it back', async () => {
      const doc = await waiting();
      const choice = { apartmentId: 'apt-1', corrections: {} };
      expect(await confirmDoc(io(), doc, choice)).toMatchObject({ status: 'rejected' });
      const result = await confirmDoc(io(), doc, { ...choice, links });
      expect(result).toMatchObject({ status: 'saved', moved: true });
      const rate = (await loadAll(store, 'instalment', InstalmentSchema)).records;
      expect(rate.map((r) => [r.apartmentId, r.rata]).sort()).toEqual([
        ['apt-1', 3000],
        ['apt-2', 1620],
      ]);
      const undo = result.status === 'saved' ? (result.undo ?? []) : [];
      expect(undo).toHaveLength(3);
      const { text } = await undoAll((id) => undoAutomatic(store, id, who), undo);
      expect(text).not.toBe('');
      expect(await supplies()).toEqual([]);
      expect((await loadAll(store, 'instalment', InstalmentSchema)).records).toEqual([]);
      expect(fs.files.has(`${INBOX}/tari.pdf`)).toBe(true);
    });

    it('registers only the apartment in Robin and remembers the other utility', async () => {
      const doc = await waiting();
      const mine = [{ label: '00000000000001', apartmentId: 'apt-1' }, { label: '00000000000002' }];
      const choice = { apartmentId: 'apt-1', corrections: {}, links: mine };
      const result = await confirmDoc(io(), doc, choice);
      expect(result).toMatchObject({ status: 'saved', moved: true });
      const rates = async () => (await loadAll(store, 'instalment', InstalmentSchema)).records;
      expect(await rates()).toMatchObject([
        {
          apartmentId: 'apt-1',
          rata: 3000,
          shared: {
            groupTotal: 4620,
            weight: 3000,
            outside: [{ label: '00000000000002', amount: 1620 }],
          },
        },
      ]);
      expect(await supplies()).toHaveLength(1);

      // The next notice of the same utilities asks nothing: both are known.
      await putPdf('tari-2.pdf', '%PDF secondo avviso', 'da-confermare');
      const path = `${INBOX}/tari-2.pdf`;
      const read = readings.get(path) as ExtractionResult;
      const { parts } = doc.reading as ExtractionResult;
      const fields = { ...read.fields, dueDate: field('2027-03-16') };
      readings.set(path, {
        ...read,
        fields,
        kind: 'tari',
        documentKind: 'tari',
        category: null,
        parts,
      } as ExtractionResult);
      await run();
      const [next] = await loadReviewDocs(io());
      expect(next?.checks.flatMap((c) => (c.about?.what === 'unknown-part' ? c : []))).toEqual([]);
      // R614: the one linked comes with its apartment, for the line under the question.
      expect(next?.linked).toEqual([{ label: '00000000000001', apartments: [expect.any(String)] }]);

      // «Annulla» forgets the answer with the notice.
      const undo = result.status === 'saved' ? (result.undo ?? []) : [];
      await undoAll((id) => undoAutomatic(store, id, who), undo);
      expect(await rates()).toEqual([]);
      expect(await supplies()).toEqual([]);
    });

    it('R614: no line for a label two supplies share, nor for an apartment that is gone', async () => {
      await waiting();
      const supply = (id: string, label: string, ...apartmentIds: string[]) =>
        store.writeJsonAtomic(recordPath('supply', id), {
          id,
          v: 1,
          rev: 1,
          label,
          apartments: apartmentIds.map((apartmentId) => ({
            apartmentId,
            weight: 10000 / apartmentIds.length,
          })),
        });
      // The core uses neither of two supplies with one label (`duplicate-supply`).
      await supply('s-1', '00000000000001', 'apt-1');
      await supply('s-2', '00000000000001', 'apt-2');
      await supply('s-3', '00000000000002', 'apt-2', 'apt-andato');
      const [doc] = await loadReviewDocs(io());
      expect(doc?.linked).toEqual([]);
    });

    it('says that the PDF did not go back, though the links are undone after it', async () => {
      const said: Record<string, 'undone' | 'undone-not-moved'> = { r: 'undone-not-moved' };
      const { text } = await undoAll((id) => Promise.resolve(said[id] ?? 'undone'), ['l', 'r']);
      expect(text).toContain('Da_smistare');
    });

    it('refuses the apartment another utility of the notice already has', async () => {
      const doc = await waiting();
      const choice = { apartmentId: 'apt-1', corrections: {} };
      const row = [{ apartmentId: 'apt-1', basisPoints: 10000 }];
      const known = { label: '00000000000001', rows: row, note: '' };
      await saveSupply(store, known, 'u-1', clock, newId);
      const second = (apartmentId: string) => [{ label: '00000000000002', apartmentId }];
      expect(await confirmDoc(io(), doc, { ...choice, links: second('apt-1') })).toEqual({
        status: 'apartment-taken',
      });
      expect(await supplies()).toHaveLength(1);
      expect(await confirmDoc(io(), doc, { ...choice, links: second('apt-2') })).toMatchObject({
        status: 'saved',
      });
    });

    it('keeps no link when the notice is not registered, so another choice can be made', async () => {
      const doc = await waiting();
      const choice = { apartmentId: 'apt-1', corrections: {} };
      // The PDF changed after it was read: the core refuses it.
      const changed = { ...doc, bytes: new TextEncoder().encode('%PDF un altro') };
      expect(await confirmDoc(io(), changed, { ...choice, links })).toMatchObject({
        status: 'rejected',
      });
      expect(await supplies()).toEqual([]);
      expect(await confirmDoc(io(), doc, { ...choice, links })).toMatchObject({
        status: 'saved',
      });
    });
  });
});

describe('R568: «Registra quelle dei fornitori fidati»', () => {
  const io = () => ({ store, readPdf, profileId: 'u-1', clock, newId });
  const profile = (status: 'bozza' | 'confermato') =>
    store.writeJsonAtomic(
      recordPath('supplierProfile', 'prof-luce'),
      SupplierProfileSchema.parse({
        id: 'prof-luce',
        v: 1,
        rev: 1,
        supplier: 'Fornitore Luce',
        kind: 'bill',
        category: 'elettricita',
        status,
        autoRegister: true,
        validFrom: '2025-01-01',
        recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
        fields: {},
        identifiers: [],
      }),
    );
  /** Two clean bills and a doubtful one wait, read while the supplier was not yet trusted. */
  const waitThenTrust = async () => {
    await profile('bozza');
    await putPdf('luce-1.pdf', '%PDF luce uno');
    await putPdf('luce-2.pdf', '%PDF luce due');
    await putPdf('dubbio.pdf', '%PDF letto con dubbi', 'da-confermare');
    await run();
    // Trusted afterwards, at the same rev the readings name.
    await profile('confermato');
  };

  it('NATIVE-2: counts the PDFs open in another program among those that stayed', async () => {
    await waitThenTrust();
    const held = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('busy' as const),
    });
    const result = await registerTrustedDocs({ ...io(), store: held }, await loadReviewDocs(io()));
    expect(result).toMatchObject({ registered: 2, notMoved: 2, busy: 2 });
    expect(result.emptyFiles).toBeUndefined();
  });

  it('marks only what the trusted supplier would register by itself, writing nothing', async () => {
    await waitThenTrust();
    const before = (await readJournal(store)).operations.length;
    const docs = await loadReviewDocs(io());
    expect(docs.map((d) => [d.fileName, d.trusted]).sort()).toEqual([
      ['dubbio.pdf', undefined],
      ['luce-1.pdf', true],
      ['luce-2.pdf', true],
    ]);
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('registers them in one go and moves their PDFs; «Annulla» takes them back, and they no longer count', async () => {
    await waitThenTrust();
    const result = await registerTrustedDocs(io(), await loadReviewDocs(io()));
    const ops = (await readJournal(store)).operations.filter(
      (o) => o.kind === 'bill.register-auto',
    );
    expect(result).toEqual({
      registered: 2,
      stayed: 0,
      notMoved: 0,
      // The second has the type and period of the first (plan 87).
      samePeriod: 1,
      undo: ops.map((o) => o.id),
    });
    // No personal data in the journal: the summary of an automatic registration only.
    expect(ops.every((o) => !o.summary.includes('luce-'))).toBe(true);
    expect(fs.files.has(`${INBOX}/luce-1.pdf`)).toBe(false);
    expect(fs.files.has(`${INBOX}/luce-2.pdf`)).toBe(false);
    expect((await pendingDocuments(store)).length).toBe(1);
    for (const id of [...result.undo].reverse()) {
      expect(await undoAutomatic(store, id, { profileId: 'u-1', clock, newId })).toBe('undone');
    }
    // The undo takes back the whole file, its waiting document too (`undoBillImport`): it comes
    // back only when Da_smistare is read again, at the next opening of Robin (review of R568).
    expect(await loadReviewDocs(io())).toHaveLength(1);
    await run();
    const again = await loadReviewDocs(io());
    expect(again).toHaveLength(3);
    // user1 undid them on purpose: a person decides now.
    expect(again.filter((d) => d.trusted === true)).toEqual([]);
  });

  it('offers one «Annulla» for all, as the message does, and it takes every one back', async () => {
    await waitThenTrust();
    const { undo } = await registerTrustedDocs(io(), await loadReviewDocs(io()));
    expect(undo).toHaveLength(2);
    expect(await canUndo(store, undo)).toBe(true);
    const said = await undoAll(
      (id) => undoAutomatic(store, id, { profileId: 'u-1', clock, newId }),
      undo,
    );
    expect(said.wrote).toBe(true);
    expect(said.text.startsWith('Annullato in parte')).toBe(false);
    expect((await loadAll(store, 'bill', BillSchema)).records).toEqual([]);
    expect(fs.files.has(`${INBOX}/luce-1.pdf`)).toBe(true);
    expect(fs.files.has(`${INBOX}/luce-2.pdf`)).toBe(true);
  });

  it('counts a registered one whose filing fails as not moved, never as stayed too', async () => {
    await waitThenTrust();
    const docs = (await loadReviewDocs(io())).filter((d) => d.trusted === true);
    // After the registration, the folder stops answering on the bills: the filing throws.
    let armed = false;
    const shaky = new Proxy(store, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver) as unknown;
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (key === 'list' && armed && String(args[0]).endsWith('/bill')) {
            return Promise.reject(new Error('folder gone'));
          }
          const out = (value as (...a: unknown[]) => unknown).apply(target, args);
          if (key === 'appendJournal' || String(key).startsWith('write')) {
            if (String(args[0]).includes('/bill/')) armed = true;
          }
          return out;
        };
      },
    });
    const result = await registerTrustedDocs({ ...io(), store: shaky }, docs.slice(0, 1));
    expect(result).toMatchObject({ registered: 1, stayed: 0, notMoved: 1 });
  });

  it('says how many have a bill of the same type and period already (plan 87)', async () => {
    // Registered by itself while trusted, then another of the same period waits.
    await putPdf('luce-0.pdf', '%PDF luce zero');
    await run();
    await profile('bozza');
    await putPdf('luce-1.pdf', '%PDF luce uno');
    await run();
    await profile('confermato');
    const result = await registerTrustedDocs(io(), await loadReviewDocs(io()));
    expect(result).toMatchObject({ registered: 1, samePeriod: 1 });
  });

  it('keeps going when one is no longer clean, and says how many stayed', async () => {
    await waitThenTrust();
    const [first, second] = (await loadReviewDocs(io())).filter((d) => d.trusted === true);
    if (first?.reading === undefined || second === undefined) throw new Error('no docs');
    // The profile changed since the list was drawn: the core sends it back to a person.
    const stale = { ...first, reading: { ...first.reading, profileRev: 2 } };
    expect(await registerTrustedDocs(io(), [stale, second])).toMatchObject({
      registered: 1,
      stayed: 1,
    });
    expect((await pendingDocuments(store)).length).toBe(2);
  });

  it('R571: a confirmation teaches the apartment its code; the next bill is then trusted, and «Annulla» takes the code back', async () => {
    // user1's folder: no codes on the apartment, a supplier not yet trusted.
    const path = recordPath('apartment', 'apt-1');
    const stored = (await store.readJson(path)) as Record<string, unknown>;
    delete stored.supplyCodes;
    await store.writeJsonAtomic(path, { ...stored, rev: 2 });
    await profile('bozza');
    await putPdf('luce-1.pdf', '%PDF luce uno');
    await putPdf('luce-2.pdf', '%PDF luce due');
    await run();
    const codes = async () =>
      ((await store.readJson(path)) as { supplyCodes?: string[] }).supplyCodes;
    const first = (await loadReviewDocs(io())).find((d) => d.fileName === 'luce-1.pdf');
    if (first === undefined) throw new Error('no doc');
    const saved = await confirmDoc(io(), first, { apartmentId: 'apt-1', corrections: {} });
    expect(saved).toMatchObject({ status: 'saved' });
    expect(await codes()).toEqual([POD]);
    const learned = (await readJournal(store)).operations.find((o) => o.kind === 'apartment.codes');
    expect(learned?.summary).toBe('Aggiunto un codice di utenza a un appartamento.');

    // Read again with the profile as the confirmation left it (rev 2): now «Registra le 1».
    const second = `${INBOX}/luce-2.pdf`;
    const read = readings.get(second);
    if (read !== undefined) readings.set(second, { ...read, profileRev: 2 });
    const waiting = await loadReviewDocs(io());
    expect(waiting.map((d) => [d.fileName, d.trusted])).toEqual([['luce-2.pdf', true]]);

    // «Annulla» of the confirmation: the bill, its PDF and the code it taught go back.
    const undo = saved.status === 'saved' ? (saved.undo ?? []) : [];
    const said = await undoAll(
      (id) => undoAutomatic(store, id, { profileId: 'u-1', clock, newId }),
      undo,
    );
    expect(said.wrote).toBe(true);
    expect(await codes()).toBeUndefined();
    expect(fs.files.has(`${INBOX}/luce-1.pdf`)).toBe(true);
  });

  it('R571: the code a confirmation added is undone alone from Cronologia too', async () => {
    const path = recordPath('apartment', 'apt-1');
    const stored = (await store.readJson(path)) as Record<string, unknown>;
    delete stored.supplyCodes;
    await store.writeJsonAtomic(path, { ...stored, rev: 2 });
    await putPdf('luce-1.pdf', '%PDF luce uno', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    await confirmDoc(io(), doc, { apartmentId: 'apt-1', corrections: {} });
    const learned = (await readJournal(store)).operations.find((o) => o.kind === 'apartment.codes');
    expect(await undoAutomatic(store, learned?.id ?? '', { profileId: 'u-1', clock, newId })).toBe(
      'undone-record',
    );
    expect(
      ((await store.readJson(path)) as { supplyCodes?: string[] }).supplyCodes,
    ).toBeUndefined();
    expect((await loadAll(store, 'bill', BillSchema)).records).toHaveLength(1);
  });
});

describe('R610: what is left in Da_smistare', () => {
  const who = { profileId: 'u-1', clock, newId };
  const text = '%PDF luce ottobre';
  /** A bill registered and filed, with the same PDF put back by hand in Da_smistare. */
  const putBack = async (name = 'copia.pdf') => {
    await putPdf('bolletta.pdf', text);
    const first = await run();
    fs.put(`${INBOX}/${name}`, text);
    return first.registered[0]?.operationId ?? '';
  };
  const untouched = () => {
    expect(fs.trash.size).toBe(0);
    expect(fs.files.has(`${INBOX}/copia.pdf`)).toBe(true);
  };

  it('puts in the trash a PDF whose bill is registered and filed, and says how many once', async () => {
    await putBack();
    fs.put(`${INBOX}/copia 2.pdf`, text);
    readPdf.mockClear();
    const result = await runLater();
    expect(result).toMatchObject({ registered: [], waiting: 0, trashed: 2, filed: 0, skipped: [] });
    expect(inboxMessage(result)).toBe('2 PDF già registrati, spostati nel Cestino.');
    expect(inboxLeft(result)).toEqual([]);
    expect([...fs.trash.keys()].sort()).toEqual([`${INBOX}/copia 2.pdf`, `${INBOX}/copia.pdf`]);
    expect(underBollette()).toHaveLength(1);
    expect(readPdf).not.toHaveBeenCalled();
    expect(inboxMessage(await run())).toBeUndefined();
  });

  it('undoes the registration after its leftover went to the trash', async () => {
    const op = await putBack();
    expect((await runLater()).trashed).toBe(1);
    expect(await undoAutomatic(store, op, who)).toBe('undone');
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
    // Held for a person now: never trashed.
    expect(await run()).toMatchObject({ waiting: 1, trashed: 0 });
    expect(await run()).toMatchObject({ waiting: 0, trashed: 0 });
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
  });

  it('never trashes a PDF whose registration was undone, its copy still filed', async () => {
    const op = await putBack();
    // The undo could not bring the PDF back: every check of the backend would pass.
    const stuck = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.reject(new Error('EBUSY')),
    });
    expect(await undoAutomatic(stuck, op, who)).toBe('undone-not-moved');
    expect(underBollette()).toHaveLength(1);
    readings.set(
      `${INBOX}/copia.pdf`,
      reading(await hashBytes(new TextEncoder().encode(text)), 'copia.pdf'),
    );
    const trash = vi.spyOn(store, 'trashFiled');
    expect(await run()).toMatchObject({ registered: [], waiting: 1, trashed: 0, filed: 0 });
    expect(await runLater()).toMatchObject({ trashed: 0, filed: 0 });
    expect(trash).not.toHaveBeenCalled();
    untouched();
  });

  it('writes nothing in the data or in the journal when it trashes one', async () => {
    await putBack();
    const before = (await readJournal(store)).operations.length;
    expect((await runLater()).trashed).toBe(1);
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('files it again when the filed copy is missing', async () => {
    await putBack();
    const [filed] = underBollette();
    fs.files.delete(filed ?? '');
    const result = await run();
    expect(result).toMatchObject({ trashed: 0, filed: 1, skipped: [] });
    expect(inboxMessage(result)).toBe('1 PDF già registrato, spostato da Da_smistare in Bollette.');
    expect(underBollette()).toEqual([filed]);
    expect(fs.trash.size).toBe(0);
  });

  it('leaves and lists it when another file has the place of the filed copy', async () => {
    await putBack();
    fs.put(underBollette()[0] ?? '', '%PDF un altro');
    const result = await run();
    expect(result).toMatchObject({ trashed: 0, filed: 0 });
    expect(inboxLeft(result)).toEqual([
      '1 PDF già registrato resta in Da_smistare: al suo posto in Bollette c’è un altro file. copia.pdf (Appartamento Uno).',
    ]);
    untouched();
    // An empty file there (a move that stopped half way) has its own words.
    fs.put(underBollette()[0] ?? '', new Uint8Array());
    expect(inboxLeft(await run())?.[0]).toContain('un file vuoto, da togliere a mano');
    untouched();
  });

  it('leaves and lists it when the trash is not available, never deleting', async () => {
    await putBack();
    vi.spyOn(fs, 'trashIfFiled').mockRejectedValue(new Error('no trash'));
    const result = await runLater();
    expect(result.skipped).toEqual([
      { file: 'copia.pdf', apartmentName: 'Appartamento Uno', why: 'not-moved' },
    ]);
    untouched();
  });

  it('says where a new move left an empty file', async () => {
    await putBack();
    fs.files.delete(underBollette()[0] ?? '');
    const half = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('reserved-left' as const),
    });
    const result = await readInbox({ store: half, readPdf, ...who });
    expect(result.skipped).toMatchObject([{ why: 'not-moved' }]);
    expect(inboxWarnings(result)[0]).toContain('Togli a mano il file vuoto in');
  });

  it('NATIVE-2: a leftover open in another program stays, said as such, and leaves no empty file', async () => {
    await putBack();
    fs.files.delete(underBollette()[0] ?? '');
    const held = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('busy' as const),
    });
    const result = await readInbox({ store: held, readPdf, ...who });
    expect(result.skipped).toMatchObject([{ file: 'copia.pdf', why: 'busy' }]);
    expect(result.emptyFiles).toEqual([]);
    expect(inboxLeft(result)?.[0]).toContain('è aperto in un altro programma');
  });

  it('waits ten minutes from when this computer first saw it, by its own notes (I2)', async () => {
    await putBack();
    const first = await run();
    expect(first).toMatchObject({ trashed: 0, skipped: [{ file: 'copia.pdf', why: 'later' }] });
    expect(inboxLeft(first)).toEqual([
      '1 PDF già registrato: Robin lo sposta nel Cestino alla prossima lettura, dopo 10 minuti. copia.pdf (Appartamento Uno).',
    ]);
    // Said once; the notes hold no name and no path.
    expect(first.saidBefore).toBe(false);
    expect(Object.keys(seen)).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)]);
    tick += 9 * MINUTE;
    expect(await run()).toMatchObject({ trashed: 0, saidBefore: true });
    untouched();
    tick += MINUTE;
    expect(await run()).toMatchObject({ trashed: 1, skipped: [] });
    // Gone from the folder, gone from the notes.
    expect(seen).toEqual({});
  });

  it('starts the wait again for another place, another file or a clock put back', async () => {
    await putBack();
    await run();
    tick += 11 * MINUTE;
    fs.files.delete(`${INBOX}/copia.pdf`);
    fs.put(`${INBOX}/altra.pdf`, text);
    expect((await run()).trashed).toBe(0);
    // First seen in a time to come.
    for (const entry of Object.values(seen)) entry.at = '2027-01-01T00:00:00.000Z';
    tick += 11 * MINUTE;
    expect((await run()).trashed).toBe(0);
    expect(fs.trash.size).toBe(0);
    expect((await runLater()).trashed).toBe(1);
  });

  it.each([
    ['absent', undefined],
    [
      'failing',
      { load: () => Promise.reject(new Error('x')), save: () => Promise.reject(new Error('x')) },
    ],
  ])('never trashes when the notes of this computer are %s', async (_, notes) => {
    await putBack();
    const input = { store, readPdf, ...who, ...(notes === undefined ? {} : { seen: notes }) };
    await readInbox(input);
    tick += 24 * 60 * MINUTE;
    expect(await readInbox(input)).toMatchObject({
      status: 'read',
      trashed: 0,
      skipped: [{ why: 'later' }],
    });
    untouched();
  });

  it('two computers: a file an undo brought back elsewhere is not trashed at first sight (I2)', async () => {
    const op = await putBack();
    await run();
    fs.files.delete(`${INBOX}/copia.pdf`);
    await run();
    // This computer has the PDF of the undo already, not yet the rest of it.
    fs.put(`${INBOX}/bolletta.pdf`, text);
    tick += 11 * MINUTE;
    expect((await run()).trashed).toBe(0);
    // The rest arrives within the ten minutes.
    expect(await undoAutomatic(store, op, who)).toBe('undone');
    for (const path of underBollette()) fs.files.delete(path);
    expect(await runLater()).toMatchObject({ trashed: 0 });
    expect(fs.trash.size).toBe(0);
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
  });

  it('never trashes the PDF of a bill undone during the reading (I1)', async () => {
    const op = await putBack('a.pdf');
    fs.put(`${INBOX}/bolletta.pdf`, text);
    await run();
    tick += 11 * MINUTE;
    const trashFiled = store.trashFiled.bind(store);
    const during = Object.assign(Object.create(store) as TauriStore, {
      trashFiled: async (...args: Parameters<typeof trashFiled>) => {
        const done = await trashFiled(...args);
        await undoAutomatic(store, op, who);
        return done;
      },
    });
    await readInbox({ store: during, readPdf, ...who, seen: memory });
    expect([...fs.trash.keys()]).toEqual([`${INBOX}/a.pdf`]);
    expect(fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(true);
    readings.set(
      `${INBOX}/bolletta.pdf`,
      reading(await hashBytes(new TextEncoder().encode(text)), 'bolletta.pdf'),
    );
    expect((await run()).waiting).toBe(1);
  });

  it('never files the PDF of a bill undone during the reading (I1)', async () => {
    const op = await putBack('a.pdf');
    fs.put(`${INBOX}/b.pdf`, text);
    fs.files.delete(underBollette()[0] ?? '');
    const moveFiled = store.moveFiled.bind(store);
    const during = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: async (...args: Parameters<typeof moveFiled>) => {
        const done = await moveFiled(...args);
        // The filed copy goes back to Da_smistare with the undo: missing again for the second.
        await undoAutomatic(store, op, who);
        return done;
      },
    });
    expect(await readInbox({ store: during, readPdf, ...who, seen: memory })).toMatchObject({
      filed: 1,
      skipped: [],
    });
    expect(underBollette()).toEqual([]);
    expect(fs.files.has(`${INBOX}/b.pdf`)).toBe(true);
  });

  it.each(['', '1', 'abc', '2020', '2026-11-01', '2026-13-45T00:00:00.000Z'])(
    'takes a stored time that is not a full instant as never seen: «%s»',
    async (at) => {
      await putBack();
      await run();
      for (const entry of Object.values(seen)) entry.at = at;
      tick += 11 * MINUTE;
      expect((await run()).trashed).toBe(0);
      untouched();
      // The wait starts again from there.
      expect((await runLater()).trashed).toBe(1);
    },
  );

  it('says nothing of a file gone just before the trash', async () => {
    await putBack();
    await run();
    tick += 11 * MINUTE;
    vi.spyOn(store, 'trashFiled').mockResolvedValue('missing');
    expect(await run()).toMatchObject({ trashed: 0, skipped: [] });
  });

  it('never moves a leftover the trash refused', async () => {
    await putBack();
    await run();
    tick += 11 * MINUTE;
    const move = vi.spyOn(store, 'moveFiled');
    for (const refusal of ['no-copy', 'not-the-file'] as const) {
      vi.spyOn(store, 'trashFiled').mockResolvedValue(refusal);
      expect(await run()).toMatchObject({ trashed: 0, skipped: [{ why: 'not-moved' }] });
    }
    expect(move).not.toHaveBeenCalled();
    untouched();
  });

  it('says its PDF is filed when the same one was already there (Minor 1)', async () => {
    const op = await putBack('bolletta.pdf');
    // The undo finds the PDF in Da_smistare and leaves the filed one.
    expect(await undoAutomatic(store, op, who)).toBe('undone');
    expect(underBollette()).toHaveLength(1);
    await run();
    const io = { store, readPdf, ...who };
    const [doc] = await loadReviewDocs(io);
    if (doc === undefined) throw new Error('no doc');
    expect(await confirmDoc(io, doc, { apartmentId: 'apt-1', corrections: {} })).toMatchObject({
      moved: true,
    });
    expect(await runLater()).toMatchObject({ trashed: 1, skipped: [] });
  });

  it('registered by itself with the same PDF already in Bollette: filed, and a leftover (Minor 1)', async () => {
    await putPdf('bolletta.pdf', text);
    const moveFiled = store.moveFiled.bind(store);
    // Another computer files it first.
    vi.spyOn(store, 'moveFiled').mockImplementationOnce(async (from, to, hash) => {
      fs.dirs.add(`${ROOT}/${to.slice(0, to.lastIndexOf('/'))}`);
      fs.put(`${ROOT}/${to}`, text);
      return moveFiled(from, to, hash);
    });
    const result = await run();
    expect(result.registered[0]?.filedTo).toBeDefined();
    expect(result.skipped).toMatchObject([{ why: 'later' }]);
  });

  it('lists a folder, once: the next reading says nothing new (Minor 3 and 5)', async () => {
    await fs.mkdir(`${INBOX}/scansioni`);
    await fs.mkdir(`${INBOX}/_archivio`);
    const first = await run();
    expect(inboxLeft(first)).toEqual([
      '1 cartella è in Da_smistare: Robin non legge i file che contiene. scansioni (Appartamento Uno).',
    ]);
    expect(first.saidBefore).toBe(false);
    expect((await run()).saidBefore).toBe(true);
    fs.put(`${INBOX}/note.txt`, 'x');
    expect((await run()).saidBefore).toBe(false);
  });

  it.each([
    ['newer format', { ...WORKSPACE, schemaVersion: DATA_FORMAT + 1 }],
    ['older format', { ...WORKSPACE, schemaVersion: DATA_FORMAT - 1 }],
    ['newer app asked', { ...WORKSPACE, minAppVersion: '9.0.0' }],
    ['not a group', {}],
  ])('touches nothing in a read-only folder: %s', async (_, workspace) => {
    await putBack();
    await store.writeJsonAtomic('_app/workspace.json', workspace);
    expect(await runLater()).toMatchObject({
      trashed: 0,
      filed: 0,
      skipped: [{ why: 'read-only' }],
    });
    untouched();
    // Nor is a missing copy filed.
    fs.files.delete(underBollette()[0] ?? '');
    expect(await run()).toMatchObject({ trashed: 0, filed: 0 });
    untouched();
  });

  it('touches nothing in a folder with a conflict copy', async () => {
    await putBack();
    const [bill] = [...fs.files.keys()].filter((k) => k.includes('/_app/dati/bill/'));
    fs.put(
      (bill ?? '').replace('.json', ' (Copia in conflitto di Uno 2026-12-01).json'),
      fs.files.get(bill ?? '') ?? '',
    );
    expect((await runLater()).trashed).toBe(0);
    untouched();
  });

  it('never trashes a document waiting, set aside, undone or not registered', async () => {
    await putPdf('dubbio.pdf', '%PDF dubbio', 'da-confermare');
    await putPdf('via.pdf', '%PDF non una bolletta', 'da-confermare');
    await run();
    const io = { store, readPdf, ...who };
    const doc = (await loadReviewDocs(io)).find((d) => d.fileName === 'via.pdf');
    if (doc === undefined) throw new Error('no doc');
    await dismissDoc(io, doc);
    fs.put(`${INBOX}/sconosciuto.pdf`, '%PDF mai visto');
    const trash = vi.spyOn(fs, 'trashIfFiled');
    const result = await runLater();
    expect(result.trashed).toBe(0);
    expect(trash).not.toHaveBeenCalled();
    expect(result.skipped).toMatchObject([{ file: 'sconosciuto.pdf', why: 'unreadable' }]);
    expect(fs.files.has(`${INBOX}/dubbio.pdf`)).toBe(true);
    expect(fs.files.has(`${INBOX}/via.pdf`)).toBe(true);
  });

  it('never trashes a file with a part registered or waiting', async () => {
    await putBack();
    const fileHash = await hashBytes(new TextEncoder().encode(text));
    const waiting = recordPath('pendingDocument', 'doc-parte');
    await store.writeJsonAtomic(waiting, {
      id: 'doc-parte',
      v: 1,
      rev: 1,
      apartmentId: 'apt-1',
      fileHash,
      pages: [2, 2],
      documentKind: 'bill',
    });
    expect((await inboxFileState(store, fileHash)) === 'registered').toBe(true);
    expect(await runLater()).toMatchObject({ trashed: 0, filed: 0, skipped: [] });
    untouched();
    fs.files.delete(`${ROOT}/${waiting}`);
    // The same file, registered in part too.
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    await store.writeJsonAtomic(recordPath('bill', 'bill-parte'), {
      ...bill,
      id: 'bill-parte',
      fileDocument: { pages: [2, 2], documentKind: 'bill' },
    });
    // By design: nothing to do by hand, so nothing said.
    expect(await runLater()).toMatchObject({ trashed: 0, filed: 0, skipped: [] });
    untouched();
  });

  it('never touches a PDF filed in a folder of the owners (before plan 94)', async () => {
    await putBack();
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    await store.writeJsonAtomic(recordPath('bill', bill?.id ?? ''), {
      ...bill,
      folder: 'Proprietari/Bollette',
      inbox: 'Proprietari/Da_smistare',
    });
    // Old data: no operation that says otherwise, so the folder stays writable.
    for (const key of [...fs.files.keys()])
      if (key.includes('/_app/journal/')) fs.files.delete(key);
    expect(await assessFolder(store)).toEqual([]);
    const trash = vi.spyOn(store, 'trashFiled');
    const move = vi.spyOn(store, 'moveFiled');
    expect(await runLater()).toMatchObject({ trashed: 0, filed: 0, skipped: [{ why: 'owners' }] });
    expect(trash).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
    untouched();
  });

  it('undoes a bill filed in a folder of the owners and leaves its PDF there (before plan 94)', async () => {
    const op = await putBack();
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    if (bill === undefined) throw new Error('no bill');
    // As an app between plans 78 and 94 wrote it: by hand, in the record and in its operation.
    const path = recordPath('bill', bill.id);
    const places = { folder: 'Proprietari/Bollette', inbox: 'Proprietari/Da_smistare' };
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
    expect(await assessFolder(store)).toEqual([]);
    const filed = `${ROOT}/${places.folder}/${bill.filePath ?? ''}`;
    fs.put(filed, text);
    const move = vi.spyOn(store, 'moveFiled');
    const undone = await undoAutomatic(store, op, who);
    expect(undone).toBe('undone-owners');
    expect(undoText(undone)).toBe(
      'Registrazione annullata. Il PDF resta nella tua cartella delle bollette, dove era archiviato: Robin non la usa più.',
    );
    expect(move).not.toHaveBeenCalled();
    expect(fs.files.has(filed)).toBe(true);
    expect((await loadAll(store, 'bill', BillSchema)).records).toEqual([]);
  });

  it('lists a PDF of a bill registered from another file, and other files, once per reason', async () => {
    await putPdf('bolletta.pdf', text);
    await run();
    await putPdf('riscaricata.pdf', '%PDF luce ottobre, scaricata di nuovo');
    const path = `${INBOX}/riscaricata.pdf`;
    const read = readings.get(path) as ExtractionResult;
    // The same supplier, number, period and amount in other bytes.
    readings.set(path, {
      ...read,
      fields: { ...read.fields, number: field('bolletta.pdf') },
    } as ExtractionResult);
    for (const name of ['a', 'b.txt', 'c.docx', 'd.jpg']) fs.put(`${INBOX}/${name}`, 'x');
    fs.put(`${INBOX}/estratto.xlsx`, 'x');
    for (const name of ['.DS_Store', '~$c.docx', 'nota_archivio.txt', 'Thumbs.db']) {
      fs.put(`${INBOX}/${name}`, 'x');
    }
    const result = await run();
    expect(result.trashed).toBe(0);
    expect(inboxLeft(result)).toEqual([
      '1 PDF in Da_smistare forse è di una bolletta già registrata, ma il file è diverso: controlla in Bollette. riscaricata.pdf (Appartamento Uno).',
      '1 file Excel è in Da_smistare, dove Robin legge solo i PDF: un estratto conto si importa in «Movimenti». estratto.xlsx (Appartamento Uno).',
      {
        text: '4 file in Da_smistare non finiscono con «.pdf»: Robin non li legge.',
        files: ['a', 'b.txt', 'c.docx', 'd.jpg'].map((n) => `${n} (Appartamento Uno)`),
      },
    ]);
    expect(inboxMessage(result)).toBeUndefined();
    // A reading that stopped does not know them all.
    expect(inboxLeft({ ...result, status: 'refused' })).toBeUndefined();
  });

  describe('a TARI notice (R396)', () => {
    const tari = async (name = 'tari.pdf', status?: ExtractionResult['status']) => {
      await putPdf(name, '%PDF avviso tari', status);
      const path = `${INBOX}/${name}`;
      const read = readings.get(path) as ExtractionResult;
      // The four months of its instalment: a clean reading.
      const fields = {
        ...read.fields,
        periodStart: field('2026-09-01'),
        periodEnd: field('2026-12-31'),
      };
      readings.set(path, {
        ...read,
        fields,
        kind: 'tari',
        documentKind: 'tari',
        category: null,
      } as ExtractionResult);
    };

    it('registered by itself: its PDF is filed, a second notice under a free name', async () => {
      await tari();
      const first = await run();
      expect(first.registered).toMatchObject([{ what: 'avviso TARI' }]);
      expect(first.registered[0]?.filedTo).toContain('/Bollette/Rifiuti/2026/');
      expect(inboxMessage(first)).toBe(
        'Robin ha registrato da solo una bolletta e spostato il PDF: le trovi in Cronologia.',
      );
      expect(fs.files.has(`${INBOX}/tari.pdf`)).toBe(false);
      const op = first.registered[0]?.operationId ?? '';
      // The place of the notice taken by another file: undone, then registered again.
      const [filed = ''] = underBollette();
      expect(await undoAutomatic(store, op, who)).toBe('undone');
      expect(fs.files.has(`${INBOX}/tari.pdf`)).toBe(true);
      fs.put(filed, '%PDF un altro avviso');
      await run();
      const io = { store, readPdf, ...who };
      const [doc] = await loadReviewDocs(io);
      if (doc === undefined) throw new Error('no doc');
      expect(await confirmDoc(io, doc, { apartmentId: 'apt-1', corrections: {} })).toMatchObject({
        moved: true,
      });
      expect(underBollette().sort()).toEqual([filed.replace('.pdf', ' (2).pdf'), filed].sort());
    });

    it('says why when the record names no place for the PDF (Minor 3)', async () => {
      await tari();
      await run();
      const [notice] = (await loadAll(store, 'instalment', InstalmentSchema)).records;
      const bare: Record<string, unknown> = { ...notice };
      delete bare.filePath;
      await store.writeJsonAtomic(recordPath('instalment', notice?.id ?? ''), bare);
      for (const key of [...fs.files.keys()])
        if (key.includes('/_app/journal/')) fs.files.delete(key);
      fs.put(`${INBOX}/tari.pdf`, '%PDF avviso tari');
      expect(await runLater()).toMatchObject({
        trashed: 0,
        filed: 0,
        skipped: [{ why: 'no-place' }],
      });
      expect(fs.files.has(`${INBOX}/tari.pdf`)).toBe(true);
    });

    it('two registered before with one path: the second gets a free name, and both undo (Minor 4)', async () => {
      const stuck = Object.assign(Object.create(store) as TauriStore, {
        moveFiled: () => Promise.resolve('missing' as const),
      });
      await tari('uno.pdf');
      const one = await readInbox({ store: stuck, readPdf, ...who });
      // Another notice of the same day and months, left there by an earlier version of Robin.
      const other = '%PDF avviso tari, un altro';
      fs.put(`${INBOX}/due.pdf`, other);
      const [first] = (await loadAll(store, 'instalment', InstalmentSchema)).records;
      await commitChange(
        store,
        {
          profileId: 'u-1',
          kind: 'instalment.register',
          apartmentId: 'apt-1',
          summary: 'Prova',
          changes: [
            {
              path: recordPath('instalment', 'tari-due'),
              before: undefined,
              after: {
                ...first,
                id: 'tari-due',
                rev: 1,
                originalName: 'due.pdf',
                fileHash: await hashBytes(new TextEncoder().encode(other)),
              },
            },
          ],
        },
        clock,
        () => 'op-due',
      );
      expect(await run()).toMatchObject({ filed: 2, skipped: [] });
      const [plain = ''] = underBollette().sort((a, b) => a.length - b.length);
      expect(underBollette().sort()).toEqual([plain.replace('.pdf', ' (2).pdf'), plain].sort());
      // The first is undone; the second is still found under its own name.
      const op = one.registered[0]?.operationId ?? '';
      const freed = await undoAutomatic(store, op, who);
      expect(freed).toBe('undone');
      expect(await undoAutomatic(store, 'op-due', who)).toBe('undone');
      expect(underBollette()).toEqual([]);
      expect(fs.files.has(`${INBOX}/uno.pdf`)).toBe(true);
      expect(fs.files.has(`${INBOX}/due.pdf`)).toBe(true);
    });

    it('registered with «Registra le N»: its PDF is filed', async () => {
      const profile = recordPath('supplierProfile', 'prof-luce');
      const trusted = await store.readJson(profile);
      await store.writeJsonAtomic(profile, { ...(trusted as object), status: 'bozza' });
      await tari();
      expect(await run()).toMatchObject({ registered: [], waiting: 1 });
      await store.writeJsonAtomic(profile, trusted);
      const io = { store, readPdf, ...who };
      expect(await registerTrustedDocs(io, await loadReviewDocs(io))).toMatchObject({
        registered: 1,
        notMoved: 0,
      });
      expect(underBollette()).toHaveLength(1);
      expect(fs.files.has(`${INBOX}/tari.pdf`)).toBe(false);
    });

    it('registered before, its PDF still in Da_smistare, is filed at the next reading', async () => {
      await tari('tari.pdf', 'da-confermare');
      await run();
      const stuck = Object.assign(Object.create(store) as TauriStore, {
        moveFiled: () => Promise.resolve('file-exists' as const),
      });
      const [doc] = await loadReviewDocs({ store, readPdf, ...who });
      if (doc === undefined) throw new Error('no doc');
      const saved = await confirmDoc({ store: stuck, readPdf, ...who }, doc, {
        apartmentId: 'apt-1',
        corrections: {},
      });
      expect(saved).toMatchObject({ status: 'saved', moved: false });
      expect(await run()).toMatchObject({ filed: 1, trashed: 0, skipped: [] });
      expect(underBollette()[0]).toContain('/Bollette/Rifiuti/2026/');
      // A copy put back, also in the Da_smistare of another apartment (a shared notice).
      await store.writeJsonAtomic(recordPath('apartment', 'apt-2'), {
        id: 'apt-2',
        v: 1,
        rev: 1,
        name: 'Appartamento Due',
        locatore: 'Locatore',
        posti: 2,
        annualitaStart: { month: 10, day: 1 },
      });
      fs.put(
        `${ROOT}/${apartmentFolder('Appartamento Due')}/Da_smistare/t.pdf`,
        '%PDF avviso tari',
      );
      expect(await runLater()).toMatchObject({ trashed: 1, skipped: [] });
      const [op] = saved.status === 'saved' ? (saved.undo ?? []) : [];
      expect(await undoAutomatic(store, op ?? '', who)).toBe('undone');
      expect(fs.files.has(`${INBOX}/tari.pdf`)).toBe(true);
      expect(underBollette()).toEqual([]);
    });
  });
});

describe('audit fixes (import)', () => {
  const INBOX2 = `${ROOT}/${apartmentFolder('Appartamento Due')}/Da_smistare`;
  const io = () => ({ store, readPdf, profileId: 'u-1', clock, newId });
  const second = (codes: string[]) =>
    store.writeJsonAtomic(recordPath('apartment', 'apt-2'), {
      id: 'apt-2',
      v: 1,
      rev: 1,
      name: 'Appartamento Due',
      locatore: 'Locatore',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
      supplyCodes: codes,
    });
  const badNameLine = (n: number) =>
    n === 1
      ? '1 file in Da_smistare ha un nome che Robin non può leggere: rinominalo senza i caratteri : ? * " < > | e senza punto o spazio alla fine.'
      : `${String(n)} file in Da_smistare hanno un nome che Robin non può leggere: rinominali senza i caratteri : ? * " < > | e senza punto o spazio alla fine.`;

  describe('IMPORT-1: a name the store refuses never stops the reading', () => {
    it('a «:» in a PDF name (a «/» typed in Finder): skipped and listed, the others are read', async () => {
      await putPdf('luce 10:2026.pdf', '%PDF due punti');
      await putPdf('z-ottobre.pdf', '%PDF ottobre');
      const result = await run();
      expect(result.status).toBe('read');
      expect(result.registered).toHaveLength(1);
      expect(result.skipped).toEqual([
        { file: 'luce 10:2026.pdf', apartmentName: 'Appartamento Uno', why: 'bad-name' },
      ]);
      expect(inboxLeft(result)).toEqual([`${badNameLine(1)} luce 10:2026.pdf (Appartamento Uno).`]);
      // Remembered: the next reading says nothing new.
      expect(Object.keys(seen)).toHaveLength(1);
      expect((await run()).saidBefore).toBe(true);
    });

    it('a non-PDF or a folder with a «?»: listed with the same reason', async () => {
      fs.put(`${INBOX}/nota?.txt`, 'x');
      fs.dirs.add(`${INBOX}/vecchie?`);
      await putPdf('z-ottobre.pdf', '%PDF ottobre');
      const result = await run();
      expect(result.registered).toHaveLength(1);
      expect(result.skipped.map((s) => [s.file, s.why])).toEqual([
        ['vecchie?', 'bad-name'],
        ['nota?.txt', 'bad-name'],
      ]);
      expect(inboxLeft(result)).toEqual([
        `${badNameLine(2)} vecchie? (Appartamento Uno) e nota?.txt (Appartamento Uno).`,
      ]);
    });

    it('a Windows reserved name, a trailing dot or space: listed, never read', async () => {
      await putPdf('con.pdf', '%PDF con');
      await putPdf('luce.pdf.', '%PDF punto');
      await putPdf('luce.pdf ', '%PDF spazio');
      const result = await run();
      expect(result.registered).toEqual([]);
      expect(readPdf).not.toHaveBeenCalled();
      expect(result.skipped.map((s) => s.why)).toEqual(['bad-name', 'bad-name', 'bad-name']);
    });

    it('the other apartment is still read, and the bill registered before is reported', async () => {
      await second([POD]);
      await putPdf('a-luce.pdf', '%PDF prima');
      fs.put(`${INBOX}/luce 10:2026.pdf`, new TextEncoder().encode('%PDF due punti'));
      await putPdf('b-luce.pdf', '%PDF secondo appartamento', undefined, INBOX2);
      const result = await run();
      expect(result.status).toBe('read');
      expect(result.registered.map((r) => r.apartmentName)).toEqual(['Appartamento Uno']);
      expect(inboxMessage(result)).toBe(
        'Robin ha registrato da solo una bolletta e spostato il PDF: le trovi in Cronologia.',
      );
      // The second apartment is read too (it has no tenancy: its bill waits for a person).
      expect(readPdf).toHaveBeenCalledWith(
        expect.objectContaining({ pdf: `${INBOX2}/b-luce.pdf` }),
      );
      expect(result.waiting).toBe(1);
      expect(Object.keys(seen)).toHaveLength(1);
    });
  });

  it('the same PDF in two apartments registers in the one that has the supply (IMPORT-6 not taken)', async () => {
    // Read first, and without the supply: its copy alone would wait under the wrong apartment.
    await store.writeJsonAtomic(recordPath('apartment', 'apt-0'), {
      id: 'apt-0',
      v: 1,
      rev: 1,
      name: 'Appartamento Zero',
      locatore: 'Locatore',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
      supplyCodes: ['00000000000002'],
    });
    const other = `${ROOT}/${apartmentFolder('Appartamento Zero')}/Da_smistare`;
    await putPdf('luce.pdf', '%PDF luce comune', undefined, other);
    await putPdf('luce.pdf', '%PDF luce comune');
    const result = await run();
    expect(result.registered.map((r) => r.apartmentName)).toEqual(['Appartamento Uno']);
    expect(await pendingDocuments(store)).toEqual([]);
  });

  it('IMPORT-9: says the PDF was already in Bollette, not that it was moved', async () => {
    const text = '%PDF luce ottobre';
    await putPdf('bolletta.pdf', text);
    const moveFiled = store.moveFiled.bind(store);
    // Another computer files it first.
    vi.spyOn(store, 'moveFiled').mockImplementationOnce(async (from, to, hash) => {
      fs.dirs.add(`${ROOT}/${to.slice(0, to.lastIndexOf('/'))}`);
      fs.put(`${ROOT}/${to}`, text);
      return moveFiled(from, to, hash);
    });
    const result = await run();
    expect(result.registered[0]).toMatchObject({ alreadyFiled: true });
    expect(inboxMessage(result)).toBe(
      'Robin ha registrato da solo una bolletta; il PDF era già in Bollette: le trovi in Cronologia.',
    );
    const entry = { apartmentName: 'A', what: 'x', operationId: 'op' };
    expect(
      inboxMessage({
        ...result,
        registered: [
          { ...entry, filedTo: 'a', alreadyFiled: true },
          { ...entry, filedTo: 'b' },
        ],
      }),
    ).toBe(
      'Robin ha registrato da solo 2 bollette e spostato i PDF; 1 PDF era già in Bollette: le trovi in Cronologia.',
    );
  });

  describe('IMPORT-3: a late bill in a closed period', () => {
    const SUPPLEMENTARY =
      'Il conguaglio 2025-26 è chiuso: la bolletta conta nel conguaglio supplementare.';
    const late = { issueDate: '2026-03-05', periodStart: '2026-01-01', periodEnd: '2026-02-28' };
    const closeYear = async () => {
      await store.writeJsonAtomic(recordPath('contract', 'c1'), {
        id: 'c1',
        v: 1,
        rev: 1,
        apartmentId: 'apt-1',
        type: '1+1',
        start: '2025-10',
        end: '2027-09',
        settlement: 'annuale',
      });
      for (let i = 0; i < 12; i++) {
        const m = `${String(2025 + Math.floor((9 + i) / 12))}-${String(((9 + i) % 12) + 1).padStart(2, '0')}`;
        await store.writeJsonAtomic(recordPath('payment', `p-${m}`), {
          id: `p-${m}`,
          v: 1,
          rev: 1,
          apartmentId: 'apt-1',
          tenantId: 't-1',
          date: `${m}-03`,
          amount: 45000,
          confirmed: true,
          kind: 'canone',
          forMonth: m,
          source: 'manual',
        });
      }
      const closed = await closePeriod(
        store,
        { apartmentId: 'apt-1', periodLabel: '2025-26' },
        'u-1',
        clock,
        newId,
      );
      expect(closed).toMatchObject({ status: 'closed' });
    };
    const putLate = async (status?: ExtractionResult['status']) => {
      await putPdf('tardiva.pdf', '%PDF tardiva', status);
      const path = `${INBOX}/tardiva.pdf`;
      const read = readings.get(path) as ExtractionResult;
      readings.set(path, {
        ...read,
        fields: {
          ...read.fields,
          issueDate: field(late.issueDate),
          periodStart: field(late.periodStart),
          periodEnd: field(late.periodEnd),
        },
      } as ExtractionResult);
    };

    it('registered by Robin itself: the strip says so', async () => {
      await closeYear();
      await putLate();
      const result = await run();
      expect(result.registered).toMatchObject([{ closed: ['2025-26'] }]);
      expect(inboxWarnings(result)).toEqual([
        `${SUPPLEMENTARY} bolletta Fornitore Luce 01/01/2026–28/02/2026 (Appartamento Uno).`,
      ]);
    });

    it('a close changed on two computers loses the sentence, not the bill (review)', async () => {
      await closeYear();
      const [name] = (await store.list('_app/dati/periodClose')).filter((n) => n.endsWith('.json'));
      const path = `_app/dati/periodClose/${name ?? ''}`;
      const close = JSON.parse(await fs.readText(`${ROOT}/${path}`)) as { rev: number };
      const change = (sentOn: string) => ({ ...close, rev: close.rev + 1, sentOn });
      await commitChange(
        store,
        {
          profileId: 'u-1',
          kind: 'period.sent',
          apartmentId: 'apt-1',
          summary: 'x',
          changes: [{ path, before: close, after: change('2026-11-20') }],
        },
        clock,
        newId,
      );
      // The same step taken on another computer: the close is now forked.
      const last = (await store.list('_app/journal')).sort().at(-1) ?? '';
      const op = JSON.parse(await fs.readText(`${ROOT}/_app/journal/${last}`)) as { at: string };
      fs.put(
        `${ROOT}/_app/journal/${op.at.replaceAll(':', '-')}-u-2-zz-twin.json`,
        JSON.stringify({
          ...op,
          id: 'zz-twin',
          profileId: 'u-2',
          changes: [{ path, before: close, after: change('2026-11-21') }],
        }),
      );
      expect((await checkConsistency(store)).map((p) => p.reason)).toContain('forked');
      await putPdf('ottobre.pdf', '%PDF ottobre 2026');
      const result = await run();
      expect(result).toMatchObject({ status: 'read', registered: [{ what: expect.any(String) }] });
      expect(fs.files.has(`${INBOX}/ottobre.pdf`)).toBe(false);
    });

    it('confirmed in «Da rivedere»: the message says so', async () => {
      await closeYear();
      await putLate('da-confermare');
      await run();
      const [doc] = await loadReviewDocs(io());
      if (doc === undefined) throw new Error('no doc');
      expect(await confirmDoc(io(), doc, { apartmentId: 'apt-1', corrections: {} })).toMatchObject({
        status: 'saved',
        moved: true,
        note: SUPPLEMENTARY,
      });
    });
  });

  it('IMPORT-7: «Conferma» and «Registra le N» say where an empty file was left', async () => {
    await putPdf('dubbio.pdf', '%PDF dubbio', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    const half = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('reserved-left' as const),
    });
    const result = await confirmDoc({ ...io(), store: half }, doc, {
      apartmentId: 'apt-1',
      corrections: {},
    });
    expect(result).toMatchObject({ status: 'saved', moved: false });
    const note = result.status === 'saved' ? (result.note ?? '') : '';
    expect(note).toMatch(/^Togli a mano il file vuoto in .+\/Bollette\/.+\.pdf\.$/);
  });

  it('NATIVE-2: «Conferma» and «Registra le N» say that the PDF is open in another program', async () => {
    await putPdf('dubbio.pdf', '%PDF dubbio', 'da-confermare');
    await run();
    const [doc] = await loadReviewDocs(io());
    if (doc === undefined) throw new Error('no doc');
    const held = Object.assign(Object.create(store) as TauriStore, {
      moveFiled: () => Promise.resolve('busy' as const),
    });
    const result = await confirmDoc({ ...io(), store: held }, doc, {
      apartmentId: 'apt-1',
      corrections: {},
    });
    expect(result).toMatchObject({
      status: 'saved',
      moved: false,
      note: 'Il PDF è aperto in un altro programma: chiudilo e premi «Controlla Da_smistare».',
    });
  });

  it('NATIVE-1: a reader that cannot start is said once, not as unreadable PDFs', async () => {
    await putPdf('a.pdf', '%PDF a');
    await putPdf('b.pdf', '%PDF b');
    fs.put(`${INBOX}/nota.txt`, 'x');
    const missing = vi.fn(() =>
      Promise.reject(
        Object.assign(new Error('Il lettore dei PDF non è disponibile.'), {
          code: 'python-missing',
        }),
      ),
    );
    const result = await readInbox({ store, readPdf: missing, profileId: 'u-1', clock, newId });
    expect(missing).toHaveBeenCalledTimes(1);
    expect(result.skipped.map((s) => [s.file, s.why])).toEqual([
      ['a.pdf', 'no-reader'],
      ['b.pdf', 'no-reader'],
      ['nota.txt', 'other'],
    ]);
    expect(inboxLeft(result)).toEqual([
      'Robin non riesce ad avviare il lettore dei PDF: le bollette in Da_smistare restano lì. Chiudi e riapri Robin; se succede ancora, installalo di nuovo.',
      '1 file in Da_smistare non finisce con «.pdf»: Robin non lo legge. nota.txt (Appartamento Uno).',
    ]);
  });
});
