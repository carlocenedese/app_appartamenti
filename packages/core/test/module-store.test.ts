import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  ModuleTemplateSchema,
  TenantFolderSchema,
  commitChange,
  isoDate,
  loadAll,
  loadModuleData,
  readJournal,
  recordPath,
  saveModuleTemplate,
  saveBillsFolder,
  saveRentFolder,
  saveTenantFolder,
  writeRecord,
} from '../src/index';
import type { RecordKind } from '../src/index';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Invented records.
const base = { v: 1, rev: 1 };
const RECORDS: [RecordKind, { id: string; rev: number } & Record<string, unknown>][] = [
  [
    'apartment',
    {
      ...base,
      id: 'apt-nord',
      name: 'Casa Nord',
      locatore: 'user1',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    },
  ],
  ['tenant', { ...base, id: 'ten-1', name: 'Anna Prova' }],
  [
    'tenancy',
    {
      ...base,
      id: 'pres-1',
      apartmentId: 'apt-nord',
      tenantId: 'ten-1',
      from: '2026-08',
      monthlyRent: 30000,
      monthlyForfait: 8000,
    },
  ],
  [
    'contract',
    {
      ...base,
      id: 'ctr-1',
      apartmentId: 'apt-nord',
      type: '4+4',
      start: '2023-10',
      end: '2027-09',
      settlement: 'annuale',
      tenancyIds: ['pres-1'],
    },
  ],
  [
    'contract',
    {
      ...base,
      id: 'ctr-old',
      apartmentId: 'apt-nord',
      type: '4+4',
      start: '2019-10',
      end: '2023-09',
      settlement: 'annuale',
      tenancyIds: ['pres-1'],
      deleted: true,
    },
  ],
  [
    'account',
    {
      ...base,
      id: 'acc-1',
      apartmentId: 'apt-nord',
      label: 'Conto',
      bankProfileId: 'bp',
      iban: 'IT60X0542811101000000123456',
    },
  ],
  [
    'account',
    {
      ...base,
      id: 'acc-2',
      apartmentId: 'apt-nord',
      label: 'Conto bis',
      bankProfileId: 'bp',
      iban: 'IT60X0542811101000000123456',
    },
  ],
  [
    'account',
    {
      ...base,
      id: 'acc-3',
      apartmentId: 'apt-sud',
      label: 'Altro',
      bankProfileId: 'bp',
      iban: 'DE89370400440532013000',
    },
  ],
];

async function storeWith(records = RECORDS) {
  const store = new MemoryStore();
  for (const [kind, record] of records) {
    await writeRecord(store, recordPath(kind, record.id), record, { expectedRev: null });
  }
  return store;
}

describe('loadModuleData', () => {
  it('loads the tenancy with its apartment, tenant, live contract and distinct IBANs', async () => {
    const loaded = await loadModuleData(await storeWith(), { tenancyId: 'pres-1' });
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    expect(loaded.data.apartment.id).toBe('apt-nord');
    expect(loaded.data.tenant.id).toBe('ten-1');
    expect(loaded.data.contract?.id).toBe('ctr-1');
    expect(loaded.data.ibans).toEqual(['IT60X0542811101000000123456']);
  });

  it('has no contract when no live contract links the tenancy', async () => {
    const records = RECORDS.filter(([, r]) => r.id !== 'ctr-1');
    const loaded = await loadModuleData(await storeWith(records), { tenancyId: 'pres-1' });
    expect(loaded.status === 'ok' && loaded.data.contract).toBeUndefined();
  });

  it('refuses an unknown tenancy, apartment or tenant, and two live contracts', async () => {
    const store = await storeWith();
    expect(await loadModuleData(store, { tenancyId: 'nessuna' })).toEqual({
      status: 'refused',
      reason: 'unknown-tenancy',
    });
    const without = (id: string) => RECORDS.filter(([, r]) => r.id !== id);
    expect(
      await loadModuleData(await storeWith(without('apt-nord')), { tenancyId: 'pres-1' }),
    ).toMatchObject({ reason: 'unknown-apartment' });
    expect(
      await loadModuleData(await storeWith(without('ten-1')), { tenancyId: 'pres-1' }),
    ).toMatchObject({ reason: 'unknown-tenant' });
    const twice = RECORDS.map(([kind, r]): (typeof RECORDS)[number] =>
      r.id === 'ctr-old' ? [kind, { ...r, deleted: undefined }] : [kind, r],
    );
    expect(await loadModuleData(await storeWith(twice), { tenancyId: 'pres-1' })).toMatchObject({
      reason: 'ambiguous-contract',
    });
  });

  it('refuses a store whose record diverged from the journal', async () => {
    const store = await storeWith();
    const path = recordPath('tenant', 'ten-1');
    const tenant = { ...base, id: 'ten-1', name: 'Anna Prova' };
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.write',
        summary: 'Prova.',
        changes: [{ path, before: tenant, after: { ...tenant, rev: 2 } }],
      },
      clock,
      ids('op'),
    );
    store.putRaw(path, (store.getRaw(path) ?? '').replace('Anna Prova', 'Anna Diversa'));
    expect(await loadModuleData(store, { tenancyId: 'pres-1' })).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });
});

describe('the folder of a stay and the templates of an apartment (R494)', () => {
  const who = ['user1', clock, ids('op')] as const;

  it('remembers the folder, gives it to the forms, ticks and unticks «Firmato ricevuto»', async () => {
    const store = await storeWith();
    const path = 'Casa-Nord/2025-26/Inquilini/Anna-Prova';
    expect((await saveTenantFolder(store, { tenancyId: 'pres-1', path }, ...who)).status).toBe(
      'saved',
    );
    expect(await saveTenantFolder(store, { tenancyId: 'pres-1', path }, ...who)).toEqual({
      status: 'unchanged',
    });
    const loaded = await loadModuleData(store, { tenancyId: 'pres-1' });
    expect(loaded.status === 'ok' && loaded.data.folder).toBe(path);
    const tick = await saveTenantFolder(
      store,
      { tenancyId: 'pres-1', signedOn: isoDate('2026-11-20') },
      ...who,
    );
    expect(tick.status).toBe('saved');
    const read = async () =>
      (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records.find(
        (f) => f.id === 'pres-1',
      );
    expect(await read()).toMatchObject({ path, signedOn: '2026-11-20', apartmentId: 'apt-nord' });
    expect(
      (await saveTenantFolder(store, { tenancyId: 'pres-1', signedOn: null }, ...who)).status,
    ).toBe('saved');
    expect((await read())?.signedOn).toBeUndefined();
    expect((await read())?.path).toBe(path);
  });

  it('ticks a form, replaces the known names, appends renames; old records read the same; no file names in the journal (plan 76)', async () => {
    const store = await storeWith();
    await saveTenantFolder(store, { tenancyId: 'pres-1', path: 'Casa/Anna' }, ...who);
    await saveTenantFolder(store, { tenancyId: 'pres-1', signedOn: isoDate('2026-11-20') }, ...who);
    const read = async () =>
      (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records.find(
        (f) => f.id === 'pres-1',
      );
    expect((await read())?.signed).toBeUndefined();
    const on = isoDate('2026-12-01');
    expect(
      (
        await saveTenantFolder(
          store,
          { tenancyId: 'pres-1', signed: { kind: 'restituzione', on } },
          ...who,
        )
      ).status,
    ).toBe('saved');
    expect(
      await saveTenantFolder(
        store,
        { tenancyId: 'pres-1', signed: { kind: 'restituzione', on } },
        ...who,
      ),
    ).toEqual({ status: 'unchanged' });
    expect(await read()).toMatchObject({ signed: { restituzione: on }, signedOn: '2026-11-20' });
    await saveTenantFolder(
      store,
      { tenancyId: 'pres-1', signed: { kind: 'restituzione', on: null } },
      ...who,
    );
    expect((await read())?.signed).toBeUndefined();
    await saveTenantFolder(store, { tenancyId: 'pres-1', known: ['a.pdf', 'b.pdf'] }, ...who);
    await saveTenantFolder(store, { tenancyId: 'pres-1', known: ['c.pdf'] }, ...who);
    expect(
      await saveTenantFolder(store, { tenancyId: 'pres-1', known: ['c.pdf'] }, ...who),
    ).toEqual({ status: 'unchanged' });
    await saveTenantFolder(
      store,
      { tenancyId: 'pres-1', renamed: { from: 'x.pdf', to: 'y.pdf' } },
      ...who,
    );
    await saveTenantFolder(
      store,
      { tenancyId: 'pres-1', renamed: { from: 'y.pdf', to: 'z.pdf' } },
      ...who,
    );
    expect(await read()).toMatchObject({
      known: ['c.pdf'],
      renamed: [
        { from: 'x.pdf', to: 'y.pdf' },
        { from: 'y.pdf', to: 'z.pdf' },
      ],
      signedOn: '2026-11-20',
      path: 'Casa/Anna',
    });
    const summaries = (await readJournal(store)).operations.map((o) => o.summary);
    expect(summaries).toContain('Firmato ricevuto.');
    expect(summaries).toContain('Tolto «Firmato ricevuto».');
    expect(summaries).toContain('File della cartella dell’inquilino.');
    expect(summaries.join('|')).not.toMatch(/\.pdf/);
  });

  it('refuses a stay that is not there, or a tick before the folder', async () => {
    const store = await storeWith();
    expect(await saveTenantFolder(store, { tenancyId: 'nessuna', path: 'x' }, ...who)).toEqual({
      status: 'refused',
      reason: 'unknown-tenancy',
    });
    expect(
      await saveTenantFolder(
        store,
        { tenancyId: 'pres-1', signedOn: isoDate('2026-11-20') },
        ...who,
      ),
    ).toEqual({ status: 'refused', reason: 'unknown-tenancy' });
  });

  it('remembers one template for each kind of form, changed by choosing another', async () => {
    const store = await storeWith();
    const save = (kind: 'subentro' | 'conferma-cauzione', path: string) =>
      saveModuleTemplate(store, { apartmentId: 'apt-nord', kind, path }, ...who);
    expect((await save('conferma-cauzione', 'Modelli/a.docx')).status).toBe('saved');
    expect((await save('subentro', 'Modelli/b.docx')).status).toBe('saved');
    expect(await save('subentro', 'Modelli/b.docx')).toEqual({ status: 'unchanged' });
    expect((await save('conferma-cauzione', 'Modelli/c.docx')).status).toBe('saved');
    const [record] = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records;
    expect(record?.templates).toEqual({
      'conferma-cauzione': 'Modelli/c.docx',
      subentro: 'Modelli/b.docx',
    });
    expect(
      await saveModuleTemplate(
        store,
        { apartmentId: 'nessuno', kind: 'subentro', path: 'x.docx' },
        ...who,
      ),
    ).toEqual({ status: 'refused', reason: 'unknown-apartment' });
  });

  it('remembers the rent folder of an apartment beside its templates (plan 74)', async () => {
    const store = await storeWith();
    const rent = 'Casa uno [user1, user2]/04.Affitti e contratti';
    const save = (path: string) => saveRentFolder(store, { apartmentId: 'apt-nord', path }, ...who);
    expect((await save(rent)).status).toBe('saved');
    expect(await save(rent)).toEqual({ status: 'unchanged' });
    expect(
      (
        await saveModuleTemplate(
          store,
          { apartmentId: 'apt-nord', kind: 'subentro', path: 'Modelli/b.docx' },
          ...who,
        )
      ).status,
    ).toBe('saved');
    const [record] = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records;
    expect(record).toMatchObject({ rentFolder: rent, templates: { subentro: 'Modelli/b.docx' } });
    const loaded = await loadModuleData(store, { tenancyId: 'pres-1' });
    expect(loaded.status === 'ok' && loaded.data.rentFolder).toBe(rent);
    expect(await save('../fuori')).toEqual({ status: 'refused', reason: 'bad-path' });
    expect(await save('_app/dati')).toEqual({ status: 'refused', reason: 'bad-path' });
    expect(await saveRentFolder(store, { apartmentId: 'nessuno', path: rent }, ...who)).toEqual({
      status: 'refused',
      reason: 'unknown-apartment',
    });
  });
  it('remembers the bills folder beside the rent folder and the templates (plan 78)', async () => {
    const store = await storeWith();
    const bills = 'Casa uno/03.Bollette';
    const save = (path: string) =>
      saveBillsFolder(store, { apartmentId: 'apt-nord', path }, ...who);
    expect((await save(bills)).status).toBe('saved');
    const journal = (await readJournal(store)).operations;
    expect(journal).toHaveLength(1);
    expect(journal[0]?.summary).toBe('Cartella delle bollette scelta.');
    expect(journal[0]?.changes[0]?.after).toMatchObject({ billsFolder: bills });
    expect(await save(bills)).toEqual({ status: 'unchanged' });
    expect((await readJournal(store)).operations).toHaveLength(1);
    for (const path of ['_app/x', '.nascosta', '../fuori']) {
      expect(await save(path)).toEqual({ status: 'refused', reason: 'bad-path' });
    }
    await saveRentFolder(store, { apartmentId: 'apt-nord', path: 'Casa uno/04.Affitti' }, ...who);
    await saveModuleTemplate(
      store,
      { apartmentId: 'apt-nord', kind: 'subentro', path: 'Modelli/b.docx' },
      ...who,
    );
    const [record] = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records;
    expect(record).toMatchObject({
      billsFolder: bills,
      rentFolder: 'Casa uno/04.Affitti',
      templates: { subentro: 'Modelli/b.docx' },
    });
    expect(await save('Casa due/03.Bollette')).toMatchObject({ status: 'saved' });
    const [again] = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records;
    expect(again?.rentFolder).toBe('Casa uno/04.Affitti');
    expect(await saveBillsFolder(store, { apartmentId: 'nessuno', path: bills }, ...who)).toEqual({
      status: 'refused',
      reason: 'unknown-apartment',
    });
    const summaries = (await readJournal(store)).operations.map((o) => o.summary);
    expect(summaries[0]).toBe('Cartella delle bollette scelta.');
    expect(summaries.join()).not.toContain('Bollette');
  });

  it('accepts folder and inbox of a bill, never empty (plan 78)', () => {
    const bill = {
      ...base,
      id: 'b-1',
      apartmentId: 'apt-nord',
      category: 'gas',
      supplier: 'Fornitore',
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      amount: 1000,
      includedInConguaglio: true,
      sharedWithTenants: false,
      fileHash: 'h',
      filePath: 'a.pdf',
    };
    expect(BillSchema.safeParse(bill).success).toBe(true);
    expect(
      BillSchema.safeParse({
        ...bill,
        folder: 'Casa/03.Bollette',
        inbox: 'Casa/03.Bollette/Da_smistare',
      }).success,
    ).toBe(true);
    expect(BillSchema.safeParse({ ...bill, folder: '' }).success).toBe(false);
    expect(BillSchema.safeParse({ ...bill, inbox: '' }).success).toBe(false);
  });
});
