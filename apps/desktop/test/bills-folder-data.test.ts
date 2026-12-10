import { describe, expect, it } from 'vitest';
import { apartmentFolder, recordPath } from '@bollette/core';
import type { YearMonth } from '@bollette/core';
import { excelPlace, inboxFolder, inboxToOpen } from '../src/bills-folder-data';
import { openTrialFolder } from '../src/trial-folder';

// Plan 94: an apartment with the owners' bills folder of plan 78 still in its data.
const FLAT = 'demo-2';
const OWNERS = 'Esempio/03.Bollette';
async function withOldChoice() {
  const t = await openTrialFolder();
  await t.store.makeFolder(`${OWNERS}/Da_smistare`);
  await t.store.makeFolder(`${OWNERS}/01.2025-2026`);
  await t.store.writeJsonAtomic(recordPath('moduleTemplate', FLAT), {
    id: FLAT,
    v: 1,
    rev: 1,
    templates: {},
    billsFolder: OWNERS,
  });
  return t;
}

describe("Robin's own bills folders of an apartment (plan 94)", () => {
  it('reads and opens only the own Da_smistare, never making one', async () => {
    const t = await withOldChoice();
    const apartment = { name: 'Esempio' };
    const own = `${apartmentFolder('Esempio')}/Da_smistare`;
    expect(inboxFolder(apartment)).toBe(own);
    const ownThere = (await t.store.listFolders(apartmentFolder('Esempio'))).includes(
      'Da_smistare',
    );
    expect(await inboxToOpen(t.store, apartment)).toBe(ownThere ? own : undefined);
    await t.store.makeFolder(own);
    expect(await inboxToOpen(t.store, apartment)).toBe(own);
    expect(await inboxToOpen(t.store, { name: 'Altro' })).toBeUndefined();
  });

  it('places the tenants’ Excel in the own folder, whatever the old choice', async () => {
    const t = await withOldChoice();
    const apartment = { name: 'Esempio', annualitaStart: { month: 10, day: 1 } };
    const period = { label: '2025-26', from: '2025-10' as YearMonth };
    const own = 'Esempio/2025-26/Excel/Conguaglio_Esempio_2025-26.xlsx';
    expect(await excelPlace(t.store, apartment, period)).toEqual({
      path: own,
      exists: false,
    });
    await t.store.writeNewFile(
      `${OWNERS}/01.2025-2026/Conguaglio_Esempio_2025-26.xlsx`,
      new Uint8Array([1]),
    );
    expect((await excelPlace(t.store, apartment, period)).exists).toBe(false);
    await t.store.writeNewFile(own, new Uint8Array([1]));
    expect(await excelPlace(t.store, apartment, period)).toEqual({
      path: own,
      exists: true,
    });
  });
});
