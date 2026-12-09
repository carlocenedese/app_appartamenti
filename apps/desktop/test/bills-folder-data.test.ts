import { describe, expect, it } from 'vitest';
import { ApartmentSchema, apartmentFolder, loadAll, saveBillsFolder } from '@bollette/core';
import {
  billsFolderChoices,
  billsFolderOf,
  chooseBillsFolder,
  excelPlace,
  inboxFolders,
  inboxToOpen,
} from '../src/bills-folder-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';
import type { YearMonth } from '@bollette/core';

const io = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
// The apartment without a bills folder in the trial folder (demo-1 has one chosen already).
const FLAT = 'demo-2';

describe('the bills folder of an apartment (plan 78)', () => {
  it('offers the folders with «bollett» at the top or one level down', async () => {
    const t = await openTrialFolder();
    for (const dir of ['Esempio/03.Bollette', '03.Bollette', '_app/Bollette', '.x/Bollette']) {
      await t.store.makeFolder(dir);
    }
    await t.store.makeFolder('Esempio/a/Bollette 2020');
    expect(await billsFolderChoices(t.store)).toEqual([
      '03.Bollette',
      'Esempio/03.Bollette',
      'Esempio [user1]/03.Bollette',
    ]);
  });

  it('leaves out the own Bollette folder of every apartment', async () => {
    const t = await openTrialFolder();
    const names = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.map((a) =>
      apartmentFolder(a.name),
    );
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) await t.store.makeFolder(`${n}/Bollette`);
    const choices = await billsFolderChoices(t.store);
    for (const n of names) expect(choices).not.toContain(`${n}/Bollette`);
    expect(choices).toContain('Esempio [user1]/03.Bollette');
  });

  it('remembers the folder chosen, if it is there, and says when it is gone', async () => {
    const t = await openTrialFolder();
    await t.store.makeFolder('Esempio/03.Bollette');
    expect(await billsFolderOf(t.store, FLAT)).toBeUndefined();
    expect(await chooseBillsFolder(io(t), FLAT, 'Esempio/Manca')).toEqual({
      ok: false,
      text: 'Questa cartella non c’è: scegline una che esiste nel gruppo.',
    });
    expect(await chooseBillsFolder(io(t), FLAT, 'Esempio/03.Bollette')).toEqual({
      ok: true,
      text: 'Cartella delle bollette: Esempio/03.Bollette.',
    });
    expect(await billsFolderOf(t.store, FLAT)).toEqual({
      path: 'Esempio/03.Bollette',
      there: true,
    });
    await t.store.makeFolder('_app/x');
    expect(await chooseBillsFolder(io(t), FLAT, '_app/x')).toEqual({
      ok: false,
      text: 'Questa cartella non si può usare: scegline una dentro la cartella del gruppo.',
    });
    // Remembered, then gone from the disk (here: never made).
    await saveBillsFolder(
      t.store,
      { apartmentId: FLAT, path: 'Altra/Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(await billsFolderOf(t.store, FLAT)).toEqual({ path: 'Altra/Bollette', there: false });
  });

  it('reads the new Da_smistare first when the bills folder is on the disk, then the own one', async () => {
    const t = await openTrialFolder();
    const apartment = { id: FLAT, name: 'Esempio' };
    const own = `${apartmentFolder('Esempio')}/Da_smistare`;
    expect(await inboxFolders(t.store, apartment)).toEqual([own]);
    await saveBillsFolder(
      t.store,
      { apartmentId: FLAT, path: 'Esempio/03.Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(await inboxFolders(t.store, apartment)).toEqual([own]);
    await t.store.makeFolder('Esempio/03.Bollette');
    expect(await inboxFolders(t.store, apartment)).toEqual([
      'Esempio/03.Bollette/Da_smistare',
      own,
    ]);
    // The bills folder being the apartment folder: the same Da_smistare is read once.
    await saveBillsFolder(
      t.store,
      { apartmentId: FLAT, path: apartmentFolder('Esempio') },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(await inboxFolders(t.store, apartment)).toEqual([own]);
    // Writes nothing: the new Da_smistare is made by the reading only.
    expect(await t.store.listFolders('Esempio/03.Bollette')).toEqual([]);
  });

  it('opens the Da_smistare that is there, the bills folder one first, never making one (plan 79)', async () => {
    const t = await openTrialFolder();
    const apartment = { id: FLAT, name: 'Esempio' };
    const own = `${apartmentFolder('Esempio')}/Da_smistare`;
    await saveBillsFolder(
      t.store,
      { apartmentId: FLAT, path: 'Esempio/03.Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    await t.store.makeFolder('Esempio/03.Bollette');
    const ownThere = (await t.store.listFolders(apartmentFolder('Esempio'))).includes(
      'Da_smistare',
    );
    expect(await inboxToOpen(t.store, apartment)).toBe(ownThere ? own : undefined);
    await t.store.makeFolder(own);
    expect(await inboxToOpen(t.store, apartment)).toBe(own);
    await t.store.makeFolder('Esempio/03.Bollette/Da_smistare');
    expect(await inboxToOpen(t.store, apartment)).toBe('Esempio/03.Bollette/Da_smistare');
    expect(await inboxToOpen(t.store, { id: FLAT, name: 'Altro' })).toBe(
      'Esempio/03.Bollette/Da_smistare',
    );
  });

  it('places the tenants’ Excel in the year folder, finding the old one when only that is there', async () => {
    const t = await openTrialFolder();
    const apartment = { id: FLAT, name: 'Esempio', annualitaStart: { month: 10, day: 1 } };
    const period = { label: '2025-26', from: '2025-10' as YearMonth };
    const old = 'Esempio/2025-26/Excel/Conguaglio_Esempio_2025-26.xlsx';
    const place = () => excelPlace(t.store, apartment, period);
    expect(await place()).toEqual({ path: old, exists: false, target: old });
    await saveBillsFolder(
      t.store,
      { apartmentId: FLAT, path: 'Esempio/03.Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(await place()).toEqual({ path: old, exists: false, target: old });
    await t.store.makeFolder('Esempio/03.Bollette/01.2025-2026');
    const target = 'Esempio/03.Bollette/01.2025-2026/Conguaglio_Esempio_2025-26.xlsx';
    expect(await place()).toEqual({ path: target, exists: false, target });
    await t.store.writeNewFile(old, new Uint8Array([1]));
    expect(await place()).toEqual({ path: old, exists: true, target });
    await t.store.writeNewFile(target, new Uint8Array([1]));
    expect(await place()).toEqual({ path: target, exists: true, target });
  });

  it('puts the Excel of a quarter from January in the folder of its lease year (R515)', async () => {
    const t = await openTrialFolder();
    const apartment = { id: FLAT, name: 'Esempio', annualitaStart: { month: 10, day: 1 } };
    await saveBillsFolder(
      t.store,
      { apartmentId: FLAT, path: 'Esempio/03.Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    await t.store.makeFolder('Esempio/03.Bollette/01.2025-2026');
    await t.store.makeFolder('Esempio/03.Bollette/02.2026-2027');
    const quarter = { label: '2025-26, 2° trimestre', from: '2026-01' as YearMonth };
    const { target } = await excelPlace(t.store, apartment, quarter);
    expect(target).toMatch(
      /^Esempio\/03\.Bollette\/01\.2025-2026\/Conguaglio_Esempio_[^/]+\.xlsx$/,
    );
  });
});
