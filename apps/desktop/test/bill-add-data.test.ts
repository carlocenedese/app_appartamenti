// Plan 87: «Aggiungi bolletta» and «Collega il PDF». Invented data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BillSchema,
  apartmentFolder,
  cents,
  hashBytes,
  isoDate,
  loadAll,
  readJournal,
  recordPath,
  saveBillsFolder,
} from '@bollette/core';
import { addBill, linkPdf, samePeriodWarning } from '../src/bill-add-data';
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

describe('plan 88: a bill a cavallo, a copy in the year folder of each annualità', () => {
  const BILLS = 'Esempio/03.Bollette';
  const across: ManualBill = {
    ...fields,
    periodStart: isoDate('2026-09-01'),
    periodEnd: isoDate('2026-10-31'),
  };
  const name = '2026-11-05_Elettricita_Fornitore-Luce_20260901-20261031.pdf';
  const older = `${ROOT}/${BILLS}/01.2025-2026/02.Elettricità/${name}`;
  beforeEach(async () => {
    fs.dirs.add(`${ROOT}/Esempio`);
    fs.dirs.add(`${ROOT}/${BILLS}`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2025-2026`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2025-2026/02.Elettricità`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2026-2027`);
    await saveBillsFolder(store, { apartmentId: 'apt-1', path: BILLS }, 'u-1', clock, newId);
  });

  it('files the bill in the latest annualità and copies it into the other', async () => {
    expect((await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).ok).toBe(true);
    const [bill] = await bills();
    // One record, one path: the most recent annualità (the name keeps the issue date).
    expect(bill).toMatchObject({ folder: BILLS, filePath: `01.2026-2027/${name}` });
    expect(fs.files.get(`${ROOT}/${BILLS}/01.2026-2027/${name}`)).toEqual(
      pdf('%PDF a cavallo').bytes,
    );
    expect(fs.files.get(older)).toEqual(pdf('%PDF a cavallo').bytes);
    // A bill inside one annualità: one file, as before.
    await addBill(io(), 'apt-1', { ...fields, number: '7' }, pdf('%PDF ottobre'));
    expect([...fs.files.keys()].filter((f) => f.includes('/03.Bollette/'))).toHaveLength(3);
  });

  it('never writes a second copy of the same PDF where it already is', async () => {
    fs.put(older, pdf('%PDF a cavallo').bytes);
    expect((await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).ok).toBe(true);
    expect(
      [...fs.files.keys()].filter((f) => f.startsWith(`${ROOT}/${BILLS}/01.2025-2026/`)),
    ).toEqual([older]);
  });

  it('copies beside another file of the same name, never over it', async () => {
    fs.put(older, 'un altro file');
    expect((await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).ok).toBe(true);
    expect(new TextDecoder().decode(fs.files.get(older))).toBe('un altro file');
    expect(fs.files.get(older.replace('.pdf', ' (2).pdf'))).toEqual(pdf('%PDF a cavallo').bytes);
  });

  it('undoes the bill when a copy cannot be written: the copies made stay (R505)', async () => {
    const write = store.writeNewFile.bind(store);
    store.writeNewFile = (path, bytes) =>
      path.includes('2025-2026') ? Promise.resolve('bad-default-folder') : write(path, bytes);
    expect(await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).toEqual({
      ok: false,
      text: 'Robin non ha potuto copiare il PDF nella cartella di ogni annualità della bolletta: niente è stato salvato. Le copie già fatte restano nella cartella delle bollette: toglile tu se non servono.',
    });
    expect(await bills()).toEqual([]);
    expect(fs.files.has(`${ROOT}/${BILLS}/01.2026-2027/${name}`)).toBe(true);
  });

  it('review I1: an undo that fails keeps the bill and says the copy is missing', async () => {
    const write = store.writeNewFile.bind(store);
    const json = store.writeJsonAtomic.bind(store);
    let broken = false;
    store.writeNewFile = (path, bytes) => {
      if (!path.includes('2025-2026')) return write(path, bytes);
      broken = true;
      return Promise.resolve('bad-default-folder');
    };
    store.writeJsonAtomic = (path, value) => {
      if (!broken) return json(path, value);
      broken = false;
      return Promise.reject(new Error('disco non scrivibile'));
    };
    const saved = await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'));
    expect(saved.ok).toBe(true);
    expect(saved.text).toContain(
      'Bolletta aggiunta con il suo PDF, ma la copia nella cartella dell’annualità 01.2025-2026 non è stata fatta: copiala tu.',
    );
    expect(await bills()).toHaveLength(1);
  });

  it('review I1: a failed undo after the main copy failed says the PDF is not there', async () => {
    const json = store.writeJsonAtomic.bind(store);
    let broken = false;
    store.writeNewFile = () => {
      broken = true;
      return Promise.resolve('bad-default-folder');
    };
    store.writeJsonAtomic = (path, value) => {
      if (!broken) return json(path, value);
      broken = false;
      return Promise.reject(new Error('disco non scrivibile'));
    };
    expect(await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).toEqual({
      ok: false,
      text: 'Robin non ha potuto copiare il PDF né togliere la bolletta: la bolletta è salvata ma il suo PDF non è nella cartella delle bollette. Annullala da Notifiche e riprova.',
    });
  });

  it('review I2: copies only into lease years a settlement period or a folder covers', async () => {
    const tenYears: ManualBill = {
      ...fields,
      periodStart: isoDate('2016-01-01'),
      periodEnd: isoDate('2026-10-31'),
    };
    fs.dirs.add(`${ROOT}/${BILLS}/2019-2020`);
    const saved = await addBill(io(), 'apt-1', tenYears, pdf('%PDF dieci anni'));
    expect(saved.ok).toBe(true);
    expect(saved.text).toContain(
      'Nessuna copia nelle annualità 2015-2016, 2016-2017, 2017-2018, 2018-2019, 2020-2021, 2021-2022, 2022-2023, 2023-2024, 2024-2025: nessun periodo di conguaglio le copre e non hanno una cartella.',
    );
    const years = [...fs.files.keys()]
      .filter((f) => f.startsWith(`${ROOT}/${BILLS}/`))
      .map((f) => f.slice(`${ROOT}/${BILLS}/`.length).split('/')[0]);
    expect(years.sort()).toEqual(['01.2025-2026', '01.2026-2027', '2019-2020']);
  });

  it('R1-N1: a mistyped end year makes no far-off folder: the latest covered one holds it', async () => {
    const far: ManualBill = { ...across, periodEnd: isoDate('2036-10-31') };
    const saved = await addBill(io(), 'apt-1', far, pdf('%PDF fino al 2036'));
    expect(saved.ok).toBe(true);
    expect(saved.text).toContain('Nessuna copia nelle annualità 2027-2028, ');
    expect(saved.text).toContain('2036-2037: nessun periodo di conguaglio le copre');
    const [bill] = await bills();
    expect(bill?.filePath?.startsWith('01.2026-2027/')).toBe(true);
    expect(fs.dirs.has(`${ROOT}/${BILLS}/2036-2037`)).toBe(false);
  });

  it('R1-N4: reads only the PDFs of the same size, never the whole folder', async () => {
    const dir = `${ROOT}/${BILLS}/01.2025-2026/02.Elettricità`;
    fs.put(`${dir}/altra.pdf`, pdf('%PDF un altro, più lungo di questo').bytes);
    fs.put(`${dir}/stessa misura.pdf`, pdf('%PDF A CAVALLO').bytes);
    const read = vi.spyOn(fs, 'readBytes');
    expect((await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).ok).toBe(true);
    const asked = read.mock.calls.map(([path]) => path);
    expect(asked).not.toContain(`${dir}/altra.pdf`);
    expect(asked).toContain(`${dir}/stessa misura.pdf`);
    expect(fs.files.has(older)).toBe(true);
  });

  it('review M1: no second copy when the same PDF is in the year folder by another name', async () => {
    fs.put(
      `${ROOT}/${BILLS}/01.2025-2026/02.Elettricità/luce settembre.pdf`,
      pdf('%PDF a cavallo').bytes,
    );
    expect((await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'))).ok).toBe(true);
    expect(fs.files.has(older)).toBe(false);
  });

  it('«Collega il PDF» copies into each annualità too', async () => {
    await addBill(io(), 'apt-1', across);
    const [bill] = await bills();
    expect((await linkPdf(io(), bill?.id ?? '', pdf('%PDF a cavallo'))).ok).toBe(true);
    expect(fs.files.has(`${ROOT}/${BILLS}/01.2026-2027/${name}`)).toBe(true);
    expect(fs.files.has(older)).toBe(true);
  });

  it('review I1: «Collega il PDF» says the link, when the copy and its undo both fail', async () => {
    await addBill(io(), 'apt-1', across);
    const [bill] = await bills();
    const json = store.writeJsonAtomic.bind(store);
    let broken = false;
    store.writeNewFile = () => {
      broken = true;
      return Promise.resolve('bad-default-folder');
    };
    store.writeJsonAtomic = (path, value) => {
      if (!broken) return json(path, value);
      broken = false;
      return Promise.reject(new Error('disco non scrivibile'));
    };
    expect(await linkPdf(io(), bill?.id ?? '', pdf('%PDF a cavallo'))).toEqual({
      ok: false,
      text: 'Robin non ha potuto copiare il PDF: la bolletta risulta collegata a un PDF che non è nella cartella delle bollette. Annulla il collegamento da Notifiche e riprova.',
    });
  });

  it('an undo leaves both copies where they are and says so', async () => {
    await addBill(io(), 'apt-1', across, pdf('%PDF a cavallo'));
    const op = (await readJournal(store)).operations.at(-1);
    expect(await undoAutomatic(store, op?.id ?? '', { profileId: 'u-1', clock, newId })).toBe(
      'undone-bill',
    );
    expect(await bills()).toEqual([]);
    expect(fs.files.has(older)).toBe(true);
    expect(fs.files.has(`${ROOT}/${BILLS}/01.2026-2027/${name}`)).toBe(true);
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

  it('copies into the bills folder, in the year and type folders, when there is one', async () => {
    const BILLS = 'Esempio/03.Bollette';
    fs.dirs.add(`${ROOT}/Esempio`);
    fs.dirs.add(`${ROOT}/${BILLS}`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2026-2027`);
    fs.dirs.add(`${ROOT}/${BILLS}/01.2026-2027/02.Elettricità`);
    await saveBillsFolder(store, { apartmentId: 'apt-1', path: BILLS }, 'u-1', clock, newId);
    await addBill(io(), 'apt-1', fields, pdf('%PDF uno'));
    const [bill] = await bills();
    expect(bill).toMatchObject({ folder: BILLS });
    expect(bill?.filePath?.startsWith('01.2026-2027/02.Elettricità/')).toBe(true);
    expect(fs.files.has(`${ROOT}/${BILLS}/${bill?.filePath ?? ''}`)).toBe(true);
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

describe('«Annulla» in Notifiche', () => {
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
