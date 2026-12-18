// Plan 87: «Aggiungi bolletta» and «Collega il PDF». Invented data only.
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BillSchema,
  apartmentFolder,
  cents,
  hashBytes,
  isoDate,
  loadAll,
  readJournal,
  recordPath,
} from '@bollette/core';
import { addBill, linkPdf, markBillPaid, samePeriodWarning } from '../src/bill-add-data';
import type { ManualBill } from '../src/bill-add-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
const FOLDER = apartmentFolder('Appartamento Uno');
let fs: MemoryFs;
let store: TauriStore;
let ids: number;
const newId = () => `id-${String(ids++)}`;
const clock = () => '2026-12-08T09:00:00.000Z';
const io = () => ({ store, profileId: 'u-1', clock, newId });
const pdf = (text: string) => ({ name: 'scelto.pdf', bytes: new TextEncoder().encode(text) });
const bills = async () => (await loadAll(store, 'bill', BillSchema)).records;

const fields: ManualBill = {
  category: 'elettricita',
  supplier: 'Fornitore Luce',
  number: '42',
  issueDate: isoDate('2026-11-05'),
  periodStart: isoDate('2026-10-01'),
  periodEnd: isoDate('2026-10-31'),
  amount: cents(4620),
};

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  ids = 0;
  await store.writeJsonAtomic(recordPath('apartment', 'apt-1'), {
    id: 'apt-1',
    v: 1,
    rev: 1,
    name: 'Appartamento Uno',
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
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
});

describe("plan 94: the owners' bills folder of old data is never used", () => {
  const BILLS = 'Esempio/03.Bollette';
  beforeEach(async () => {
    fs.dirs.add(`${ROOT}/Esempio`);
    fs.dirs.add(`${ROOT}/${BILLS}`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2025-2026`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2026-2027`);
    await store.writeJsonAtomic(recordPath('moduleTemplate', 'apt-1'), {
      id: 'apt-1',
      v: 1,
      rev: 1,
      templates: {},
      billsFolder: BILLS,
    });
  });

  it('files a bill a cavallo once, in the own Bollette, and writes nothing there', async () => {
    const across: ManualBill = {
      ...fields,
      periodStart: isoDate('2026-09-01'),
      periodEnd: isoDate('2026-10-31'),
    };
    expect((await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).ok).toBe(true);
    await addBill(io(), 'apt-1', fields);
    const [bill] = await bills();
    expect(bill?.folder).toBeUndefined();
    expect(bill?.filePath).toMatch(/^Bollette\/Elettricita\/2026\/.+\.pdf$/);
    expect([...fs.files.keys()].filter((f) => f.startsWith(`${ROOT}/Esempio/`))).toEqual([]);
    const id = (await bills()).find((b) => b.fileHash === undefined)?.id ?? '';
    expect((await linkPdf(io(), id, pdf('%PDF ottobre'))).ok).toBe(true);
    expect([...fs.files.keys()].filter((f) => f.startsWith(`${ROOT}/Esempio/`))).toEqual([]);
  });
});

describe('addBill', () => {
  it('saves a bill without a PDF, counted and shared as one read by Robin', async () => {
    expect(await addBill(io(), 'apt-1', fields)).toEqual({
      ok: true,
      text: 'Bolletta aggiunta.',
      period: '2026-27',
      undo: [expect.any(String)],
    });
    const [bill] = await bills();
    expect(bill).toMatchObject({ ...fields, includedInConguaglio: true, sharedWithTenants: true });
    expect(bill?.fileHash).toBeUndefined();
    expect((await readJournal(store)).operations.map((o) => o.kind)).toEqual(['bill.manual']);
  });

  it('keeps «Fuori conguaglio», «Non condivisa» and a credit note as typed (plan 87, addendum)', async () => {
    await addBill(io(), 'apt-1', {
      ...fields,
      amount: cents(-500),
      includedInConguaglio: false,
      sharedWithTenants: false,
    });
    const [bill] = await bills();
    expect(bill).toMatchObject({
      amount: -500,
      includedInConguaglio: false,
      sharedWithTenants: false,
    });
  });

  it('warns, and still saves, when a bill of the same type and period is there', async () => {
    await addBill(io(), 'apt-1', fields);
    const second = await addBill(io(), 'apt-1', { ...fields, number: '43', amount: cents(10) });
    expect(second).toEqual({
      ok: true,
      text: 'Bolletta aggiunta. Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo: Fornitore Luce · N. 42 (ottobre 2026).',
      period: '2026-27',
      undo: [expect.any(String)],
    });
    expect(await bills()).toHaveLength(2);
  });

  it('refuses the same bill typed again, writing nothing', async () => {
    await addBill(io(), 'apt-1', fields);
    expect((await addBill(io(), 'apt-1', fields)).ok).toBe(false);
    expect(await bills()).toHaveLength(1);
  });

  it('copies the PDF where Robin files bills, at a free name, never over a file', async () => {
    const name = '2026-11-05_Elettricita_Fornitore-Luce_20261001-20261031.pdf';
    const first = `${ROOT}/${FOLDER}/Bollette/Elettricita/2026/${name}`;
    fs.put(first, 'un altro file');
    expect(await addBill(io(), 'apt-1', fields, pdf('%PDF uno'))).toEqual({
      ok: true,
      text: 'Bolletta aggiunta con il suo PDF.',
      period: '2026-27',
      undo: [expect.any(String)],
    });
    const [bill] = await bills();
    expect(bill?.filePath).toBe(`Bollette/Elettricita/2026/${name.replace('.pdf', ' (2).pdf')}`);
    expect(bill?.fileHash).toBe(await hashBytes(pdf('%PDF uno').bytes));
    expect(fs.files.has(`${ROOT}/${FOLDER}/${bill?.filePath ?? ''}`)).toBe(true);
  });

  it('points to «Collega il PDF» when the same bill is there without a PDF', async () => {
    await addBill(io(), 'apt-1', fields);
    expect(await addBill(io(), 'apt-1', fields, pdf('%PDF uno'))).toEqual({
      ok: false,
      text: 'C’è già una bolletta con lo stesso fornitore, numero, periodo e importo: non l’ho aggiunta. Se è la stessa bolletta senza PDF, usa «Collega il PDF» nella sua riga.',
    });
  });

  it('copies nothing for a PDF that is already the file of a bill', async () => {
    await addBill(io(), 'apt-1', fields, pdf('%PDF uno'));
    const before = fs.files.size;
    const again = await addBill(io(), 'apt-1', { ...fields, number: '9' }, pdf('%PDF uno'));
    expect(again).toEqual({ ok: false, text: 'Questo PDF è già di un’altra bolletta.' });
    expect(fs.files.size).toBe(before);
  });
});

describe('a PDF that cannot be copied', () => {
  it('saves nothing: the bill is undone, and a PDF is not linked', async () => {
    // A file where the folder of the copy should be.
    fs.put(`${ROOT}/${FOLDER}/Bollette`, 'un file, non una cartella');
    expect(await addBill(io(), 'apt-1', fields, pdf('%PDF uno'))).toMatchObject({ ok: false });
    expect(await bills()).toEqual([]);
    await addBill(io(), 'apt-1', fields);
    const [bill] = await bills();
    expect(await linkPdf(io(), bill?.id ?? '', pdf('%PDF uno'))).toMatchObject({ ok: false });
    expect((await bills())[0]?.fileHash).toBeUndefined();
  });
});

describe('linkPdf', () => {
  it('links a PDF to a bill without one, and only to that', async () => {
    await addBill(io(), 'apt-1', fields);
    const [bill] = await bills();
    const id = bill?.id ?? '';
    expect(await linkPdf(io(), id, pdf('%PDF due'))).toEqual({
      ok: true,
      text: 'PDF collegato alla bolletta.',
      undo: [expect.any(String)],
    });
    const [linked] = await bills();
    expect(linked?.filePath).toMatch(/^Bollette\/Elettricita\/2026\/.+\.pdf$/);
    expect(fs.files.has(`${ROOT}/${FOLDER}/${linked?.filePath ?? ''}`)).toBe(true);
    expect((await linkPdf(io(), id, pdf('%PDF tre'))).text).toBe(
      'Questa bolletta ha già il suo PDF.',
    );
  });
});

describe('«Annulla» in Cronologia', () => {
  it('takes back a bill added and a PDF linked, leaving the copy of the PDF', async () => {
    await addBill(io(), 'apt-1', fields);
    const [bill] = await bills();
    await linkPdf(io(), bill?.id ?? '', pdf('%PDF due'));
    const [linked] = await bills();
    const [added, link] = (await readJournal(store)).operations;
    const who = { profileId: 'u-1', clock, newId };
    expect(
      (await recentOperations(store)).map((o) => [o.summary.split(' ')[0], o.undoable]),
    ).toEqual([
      ['Collegato', true],
      ['Registrata', true],
    ]);
    expect(await undoAutomatic(store, link?.id ?? '', who)).toBe('undone-bill');
    expect((await bills())[0]?.fileHash).toBeUndefined();
    expect(fs.files.has(`${ROOT}/${FOLDER}/${linked?.filePath ?? ''}`)).toBe(true);
    expect(await undoAutomatic(store, added?.id ?? '', who)).toBe('undone-bill');
    expect(await bills()).toEqual([]);
  });
});

describe('«Segna pagata» by hand (R547)', () => {
  it('marks the bill, says how to undo it, and Cronologia takes it back', async () => {
    await addBill(io(), 'apt-1', fields);
    const [bill] = await bills();
    const id = bill?.id ?? '';
    const today = isoDate('2026-12-08');
    expect(await markBillPaid(io(), id, { date: isoDate('2026-12-09') }, today)).toEqual({
      ok: false,
      text: 'La data non può essere dopo oggi.',
    });
    const done = await markBillPaid(io(), id, { date: today, note: 'In posta' }, today);
    expect(done).toEqual({
      ok: true,
      text: 'Bolletta segnata pagata a mano. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect((await bills())[0]?.paidByHand).toEqual({ date: today, note: 'In posta' });
    expect((await markBillPaid(io(), id, { date: today }, today)).text).toBe(
      'Questa bolletta risulta già pagata.',
    );
    expect((await markBillPaid(io(), 'nessuna', { date: today }, today)).text).toBe(
      'Questa bolletta non c’è più.',
    );
    const [first] = await recentOperations(store);
    expect([first?.summary, first?.undoable]).toEqual([
      'Bolletta segnata pagata a mano: In posta',
      true,
    ]);
    const who = { profileId: 'u-1', clock, newId };
    if (!done.ok) throw new Error(done.text);
    expect(await undoAutomatic(store, done.undo?.[0] ?? '', who)).toBe('undone-change');
    expect((await bills())[0]?.paidByHand).toBeUndefined();
  });
});

describe('samePeriodWarning', () => {
  it('says nothing without bills, and counts several', () => {
    expect(samePeriodWarning([])).toBe('');
    const bill = {
      id: 'b',
      v: 1 as const,
      rev: 1,
      apartmentId: 'a',
      supplier: 'Gas Uno',
      periodStart: isoDate('2026-01-01'),
      periodEnd: isoDate('2026-02-28'),
      amount: cents(1),
      category: 'gas' as const,
      includedInConguaglio: true,
      sharedWithTenants: true,
    };
    expect(samePeriodWarning([bill, bill])).toBe(
      'Attenzione: ci sono già 2 bollette dello stesso tipo e dello stesso periodo: Gas Uno (gennaio–febbraio 2026); Gas Uno (gennaio–febbraio 2026).',
    );
  });
});
