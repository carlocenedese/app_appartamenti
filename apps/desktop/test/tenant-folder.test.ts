import { describe, expect, it } from 'vitest';
import { TenancySchema, TenantFolderSchema, loadAll } from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { addTenant, createApartment } from '../src/apartment-new-data';
import type { NewApartment } from '../src/apartment-new-data';
import {
  ensureNewFolders,
  chooseRentFolder,
  ensureTenantFolder,
  rentFolderChoices,
  markSigned,
  stayFolder,
} from '../src/tenant-folder-data';
import { assessFolder } from '../src/folder-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';

const io = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const euro = (n: number) => n as Cents;
const month = (m: string) => m as YearMonth;
const flat: NewApartment = {
  name: 'Casa cartelle',
  locatore: 'user1',
  rooms: [
    {
      name: 'camera 1',
      tenant: {
        who: { name: 'Persona uno' },
        from: month('2026-10'),
        rent: euro(40000),
        forfait: euro(0),
      },
    },
    { name: 'camera 2' },
  ],
  startMonth: 10,
  condoDifferenceTo: 'owner',
  contract: { type: '1+1', start: month('2026-10'), end: month('2027-09'), settlement: 'annuale' },
};

const R = 'Casa cartelle [user1]/04.Affitti e contratti';
const P = `${R}/2026-2027/Inquilini/Persona uno`;

async function withFlat(rent = true) {
  const t = await openTrialFolder();
  expect((await createApartment(io(t), flat)).ok).toBe(true);
  const stays = (await loadAll(t.store, 'tenancy', TenancySchema)).records;
  const stay = stays.find(
    (s) => s.room === 'camera 1' && s.from === '2026-10' && !s.apartmentId.startsWith('demo'),
  );
  if (stay === undefined) throw new Error('no stay');
  if (rent) {
    await t.store.makeFolder(R);
    expect((await chooseRentFolder(io(t), stay.apartmentId, R)).ok).toBe(true);
  }
  return { t, stay };
}
const folders = async (t: TrialFolder) =>
  (await loadAll(t.store, 'tenantFolder', TenantFolderSchema)).records;

describe('the folder of a stay (plan 73, R494)', () => {
  it('makes <apartment>/<lease year>/Inquilini/<tenant>, remembers it, and makes it again if gone', async () => {
    const { t, stay } = await withFlat();
    const out = await ensureTenantFolder(io(t), stay.id);
    expect(out).toEqual({
      ok: true,
      text: `Cartella pronta: ${P}.`,
      path: P,
    });
    expect(await t.store.list(`${R}/2026-2027/Inquilini`)).toEqual([]);
    expect((await folders(t)).map((f) => f.id)).toEqual([stay.id]);
    expect((await ensureTenantFolder(io(t), stay.id)).ok).toBe(true);
    expect(await folders(t)).toHaveLength(1);
    expect(await stayFolder(t.store, stay.apartmentId, stay.tenantId)).toEqual({
      tenancyId: stay.id,
      path: P,
      takeover: false,
      rentFolder: R,
      forms: [],
    });
  });

  it('gives another person with the same folder name a number, and refuses a file in the way', async () => {
    const { t, stay } = await withFlat();
    await ensureTenantFolder(io(t), stay.id);
    expect(
      (
        await addTenant(io(t), stay.apartmentId, {
          room: 'camera 2',
          who: { name: 'Persona uno.' },
          from: month('2026-11'),
          rent: euro(35000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    const other = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
      (s) => s.apartmentId === stay.apartmentId && s.room === 'camera 2',
    );
    expect((await ensureTenantFolder(io(t), other?.id ?? '')).path).toBe(`${P}-2`);
    expect(await ensureTenantFolder(io(t), 'nessuna')).toMatchObject({ ok: false });
  });

  it('after a write, makes the folders of the stays in course or to come that have none', async () => {
    const { t, stay } = await withFlat();
    expect(await ensureNewFolders(io(t), stay.apartmentId, month('2026-11'))).toBeUndefined();
    expect((await folders(t)).map((f) => f.id)).toEqual([stay.id]);
    // A stay that ended before the month gets none.
    expect(
      (
        await addTenant(io(t), stay.apartmentId, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2026-10'),
          to: month('2026-10'),
          rent: euro(35000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    expect(await ensureNewFolders(io(t), stay.apartmentId, month('2026-11'))).toBeUndefined();
    expect(await folders(t)).toHaveLength(1);
  });

  it('says what it could not make, without failing', async () => {
    const { t, stay } = await withFlat();
    await t.store.writeNewFile(P, new Uint8Array());
    expect(await ensureTenantFolder(io(t), stay.id)).toEqual({
      ok: false,
      text: 'Al posto della cartella c’è un file: spostalo, poi riprova.',
    });
    expect(await ensureNewFolders(io(t), stay.apartmentId, month('2026-11'))).toBe(
      '1 cartella non è stata creata: creale dalla scheda dell’inquilino.',
    );
  });
});

describe('undoing what made a stay with a folder (R494, review)', () => {
  it('is not stopped by the folder, which stays on the disk', async () => {
    const { t, stay } = await withFlat();
    const added = await addTenant(io(t), stay.apartmentId, {
      room: 'camera 2',
      who: { name: 'Persona due' },
      from: month('2026-11'),
      rent: euro(35000),
      forfait: euro(0),
    });
    expect(added.ok).toBe(true);
    expect(await ensureNewFolders(io(t), stay.apartmentId, month('2026-11'))).toBeUndefined();
    // The stay of «Aggiungi inquilino»: written just before the folders.
    const ops = await recentOperations(t.store, 20);
    const stayOp = ops.find((o) => o.summary.startsWith('Presenza'));
    expect(stayOp).toBeDefined();
    expect(await undoAutomatic(t.store, stayOp?.id ?? '', io(t))).toBe('undone-record');
    expect(await assessFolder(t.store)).toEqual([]);
    expect(await t.store.list(`${R}/2026-2027/Inquilini/Persona due`)).toEqual([]);
  });
});

describe('the documents of a stay (plan 73b, R495)', () => {
  it('keeps the form, not its signed copy of the same day, as the form made', async () => {
    const { t, stay } = await withFlat();
    expect((await ensureTenantFolder(io(t), stay.id)).ok).toBe(true);
    const bytes = new Uint8Array([1]);
    await t.store.writeNewFile(`${P}/20260926_Persona uno__cauzione_conferma.docx`, bytes);
    await t.store.writeNewFile(`${P}/20260926_Persona uno__cauzione_conferma_firmato.pdf`, bytes);
    expect((await stayFolder(t.store, stay.apartmentId, stay.tenantId))?.forms).toMatchObject([
      {
        file: '20260926_Persona uno__cauzione_conferma.docx',
        signedFile: '20260926_Persona uno__cauzione_conferma_firmato.pdf',
      },
    ]);
  });

  it('finds the form made and a signed PDF in the folder, or takes «Firmato ricevuto» by hand', async () => {
    const { t, stay } = await withFlat();
    const path = P;
    expect((await ensureTenantFolder(io(t), stay.id)).ok).toBe(true);
    const bytes = new Uint8Array([1]);
    await t.store.writeNewFile(`${path}/2026-10-01_conferma-cauzione.docx`, bytes);
    await t.store.writeNewFile(`${path}/20261103_Persona uno__cauzione_conferma.pdf`, bytes);
    await t.store.writeNewFile(`${path}/contratto.pdf`, bytes);
    expect(await stayFolder(t.store, stay.apartmentId, stay.tenantId)).toEqual({
      tenancyId: stay.id,
      path,
      takeover: false,
      rentFolder: R,
      forms: [
        {
          kind: 'conferma-cauzione',
          file: '20261103_Persona uno__cauzione_conferma.pdf',
          on: '2026-11-03',
          needsSignature: true,
        },
      ],
    });
    expect(await markSigned(io(t), stay.id, 'conferma-cauzione', '2026-11-20' as ISODate)).toEqual({
      ok: true,
      text: 'Segnato: modulo firmato ricevuto.',
    });
    expect((await stayFolder(t.store, stay.apartmentId, stay.tenantId))?.forms).toMatchObject([
      { signedOn: '2026-11-20' },
    ]);
    expect(
      (await recentOperations(t.store)).find((o) => o.summary === 'Firmato ricevuto.')?.undoable,
    ).toBe(true);
    expect(await markSigned(io(t), stay.id, 'conferma-cauzione', null)).toEqual({
      ok: true,
      text: 'Tolto: modulo firmato ricevuto.',
    });
    await t.store.writeNewFile(`${path}/caparra non firmato.pdf`, bytes);
    expect(
      (await stayFolder(t.store, stay.apartmentId, stay.tenantId))?.forms[0]?.signedFile,
    ).toBeUndefined();
    await t.store.writeNewFile(`${path}/Caparra FIRMATO.pdf`, bytes);
    const found = await stayFolder(t.store, stay.apartmentId, stay.tenantId);
    expect(found?.forms[0]?.signedFile).toBe('Caparra FIRMATO.pdf');
    expect(found?.forms[0]?.signedOn).toBeUndefined();
  });
});

describe('the rent folder of an apartment (plan 74)', () => {
  it('asks for it before making any folder, and offers the folders of the rents', async () => {
    const { t, stay } = await withFlat(false);
    expect(await ensureTenantFolder(io(t), stay.id)).toEqual({
      ok: false,
      text: 'Scegli prima la cartella degli affitti di questo appartamento.',
    });
    expect(await ensureNewFolders(io(t), stay.apartmentId, month('2026-11'))).toBe(
      'Le cartelle degli inquilini non sono state create: scegli la cartella degli affitti dalla scheda di un inquilino.',
    );
    expect(await stayFolder(t.store, stay.apartmentId, stay.tenantId)).toEqual({
      tenancyId: stay.id,
      takeover: false,
      forms: [],
    });
    await t.store.makeFolder(`${R}/2025-2026`);
    await t.store.makeFolder('Casa due [user1]/03.Contratti/2024:25'.replace(':', '-'));
    await t.store.makeFolder('Casa due [user1]/01.Bollette');
    expect(await rentFolderChoices(t.store)).toEqual([
      R,
      'Casa due [user1]/03.Contratti',
      // Plan 93: the `Contratti` Robin made in the folder of the new apartment.
      'Casa-cartelle/Contratti',
      'Esempio [user1]/04.Affitti e contratti',
    ]);
    expect(await chooseRentFolder(io(t), stay.apartmentId, '../fuori')).toMatchObject({
      ok: false,
    });
    expect(await chooseRentFolder(io(t), stay.apartmentId, 'Non c’è/04.Affitti')).toEqual({
      ok: false,
      text: 'Questa cartella non c’è: scegline una che esiste nel gruppo.',
    });
    await t.store.makeFolder('_app/x');
    expect(await chooseRentFolder(io(t), stay.apartmentId, '_app/x')).toMatchObject({ ok: false });
  });

  it("uses the owners' folders already there: 01.Inquilini and «<Nome>_new»", async () => {
    const { t, stay } = await withFlat();
    await t.store.makeFolder(`${R}/2026-2027/01.Inquilini/Persona Uno_new`);
    await t.store.makeFolder(`${R}/2026-2027/01.Inquilini/Personale`);
    await t.store.makeFolder(`${R}/2026-2027/01.Inquilini/Persona uno Rossi`);
    expect((await ensureTenantFolder(io(t), stay.id)).path).toBe(
      `${R}/2026-2027/01.Inquilini/Persona Uno_new`,
    );
  });

  it("makes a new folder when two of the owners' could be the tenant", async () => {
    const { t, stay } = await withFlat();
    await t.store.makeFolder(`${R}/2026-2027/Inquilini/Persona uno_new`);
    await t.store.makeFolder(`${R}/2026-2027/Inquilini/Persona uno (2025)`);
    await t.store.makeFolder(`${R}/2026-2027/Inquilini/Persona unoaltro`);
    expect((await ensureTenantFolder(io(t), stay.id)).path).toBe(P);
  });
});
