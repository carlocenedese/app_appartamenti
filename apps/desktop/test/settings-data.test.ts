import { beforeEach, describe, expect, it } from 'vitest';
import { removeItem } from '../src/removals-data';
import { createUser, createWorkspace, recordPath } from '@bollette/core';
import { recentOperations, undoAutomatic, undoWrote } from '../src/notifications';
import { loadSettingsPage, saveImuTolerance, saveRate, saveThresholds } from '../src/settings-data';
import type { SettlementIo } from '../src/settlement-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let store: TauriStore;
let io: SettlementIo;
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  store.writeJsonAtomic(recordPath(kind, value.id), { v: 1, rev: 1, ...value });
const view = async (userId?: string) => {
  const data = await loadSettingsPage(store, userId);
  if (data.status !== 'loaded') throw new Error(data.status);
  return data;
};

beforeEach(async () => {
  const fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  let n = 0;
  let tick = 0;
  io = {
    store,
    profileId: 'u-1',
    clock: () => `2026-11-13T10:00:00.${String(tick++).padStart(3, '0')}Z`,
    newId: () => `op-${String(n++)}`,
  };
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo di prova', user: { id: 'u-1', name: 'user1' } },
    [],
    io.clock,
    io.newId,
  );
  for (const [id, name] of [
    ['a-1', 'Beta'],
    ['a-2', 'Alfa'],
  ] as const) {
    await put('apartment', {
      id,
      name,
      locatore: 'L',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    });
  }
});

describe('settings data (plan 55)', () => {
  it('reads the group, the people with their last change, and nothing typed yet', async () => {
    await createUser(store, { id: 'u-2', name: 'user2' }, 'u-2', io.clock, io.newId);
    await createUser(store, { id: 'u-3', name: 'user3' }, 'u-2', io.clock, io.newId);
    const data = await view('u-2');
    expect(data).toMatchObject({
      groupName: 'Gruppo di prova',
      imuTolerance: { isDefault: true },
      thresholds: [
        { name: 'Tutti gli appartamenti' },
        { name: 'Alfa', apartmentId: 'a-2' },
        { name: 'Beta', apartmentId: 'a-1' },
      ],
      rates: [],
    });
    expect(data.thresholds.every((t) => t.limits === undefined)).toBe(true);
    expect(data.people.map((p) => [p.name, p.you, p.lastAt !== undefined])).toEqual([
      ['user2', true, true],
      ['user1', false, true],
      ['user3', false, false],
    ]);
    const [me, other] = data.people;
    expect((me?.lastAt ?? '') > (other?.lastAt ?? '')).toBe(true);
    expect((await view()).people.some((p) => p.you)).toBe(false);
  });

  it('reads the remembered rules in words; one taken away comes back with «Annulla»', async () => {
    const rule = (id: string, more: object = {}) =>
      put('movementRule', {
        id,
        direction: 'out',
        accountId: 'acc',
        key: 'name:fornitore',
        kind: 'utenze',
        apartmentId: 'a-1',
        ...more,
      });
    await put('bankProfile', {
      id: 'bp',
      bank: 'Banca',
      validFrom: '2020-01-01',
      container: 'csv',
      csvSeparator: ';',
      header: { allOf: ['Data', 'Importo'] },
      columns: { date: 'Data', description: ['Descrizione'], amount: 'Importo' },
      dateFormat: 'DD/MM/YYYY',
    });
    await put('account', { id: 'acc', apartmentId: 'a-1', label: 'Conto', bankProfileId: 'bp' });
    await rule('rule-1');
    await put('imuYear', {
      id: 'imu-a-2-2026',
      apartmentId: 'a-2',
      year: '2026',
      f24Group: 'g',
      rates: [{ index: 1 }],
    });
    await put('imuRule', { id: 'imur-1', accountId: 'acc', f24Group: 'g' });
    expect((await view()).rules).toEqual([
      { kind: 'imuRule', id: 'imur-1', incoming: false, apartments: ['Alfa'], account: 'Conto' },
      {
        kind: 'movementRule',
        id: 'rule-1',
        counterparty: 'fornitore',
        incoming: false,
        as: 'utenze',
        apartments: ['Beta'],
        account: 'Conto',
      },
    ]);
    expect(await removeItem(io, 'movementRule', 'rule-1')).toEqual({
      ok: true,
      text: 'Regola tolta. Si annulla da Cronologia.',
    });
    expect((await view()).rules.map((r) => r.id)).toEqual(['imur-1']);
    expect((await removeItem(io, 'movementRule', 'rule-1')).text).toContain('ricarica');
    const [last] = await recentOperations(store);
    expect(last?.undoable).toBe(true);
    // Another rule of the same counterparty that says otherwise: the old one does not come back.
    await rule('rule-2', { kind: 'condominio' });
    const refused = await undoAutomatic(store, last?.id ?? '', io);
    expect([refused, undoWrote(refused)]).toEqual(['refused-removal', false]);
    await rule('rule-2', { kind: 'condominio', deleted: true });
    expect(await undoAutomatic(store, last?.id ?? '', io)).toBe('undone-removal');
    expect((await view()).rules.map((r) => r.id)).toEqual(['imur-1', 'rule-1']);
  });

  it('says when an item cannot be taken away', async () => {
    const item = { apartmentId: 'a-1', kind: 'bollo', dueDate: '2026-11-16' };
    await put('payable', { id: 'scad-1', ...item, repeatYearly: true });
    await put('payable', { id: 'scad-2', ...item, previousId: 'scad-1' });
    await put('payable', { id: 'scad-3', ...item, paid: { date: '2026-11-16' } });
    expect((await removeItem(io, 'payable', 'scad-1')).text).toContain('ripetuta');
    expect((await removeItem(io, 'payable', 'scad-3')).text).toContain('pagata');
    expect((await removeItem(io, 'payable', 'scad-2')).ok).toBe(true);
  });

  it('says when there is no group, or its file does not read', async () => {
    await store.writeJsonAtomic('_app/workspace.json', { name: '' });
    expect(await loadSettingsPage(store)).toEqual({ status: 'unreadable' });
    const fs = new MemoryFs();
    fs.put('/Rotta/_app/workspace.json', '{"name": ');
    expect(await loadSettingsPage(new TauriStore('/Rotta', fs))).toEqual({ status: 'unreadable' });
    fs.dirs.add('/Vuota');
    expect(await loadSettingsPage(new TauriStore('/Vuota', fs))).toEqual({ status: 'unreachable' });
  });

  it('saves the tolerance, gives it back to the value of the start, and Cronologia undoes it', async () => {
    expect(await saveImuTolerance(io, 250)).toEqual({
      ok: true,
      text: 'Tolleranza salvata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect((await view()).imuTolerance).toEqual({ bp: 250, isDefault: false });
    expect((await saveImuTolerance(io, 250)).text).toBe('Nessun cambiamento da salvare.');
    await saveImuTolerance(io, null);
    expect((await view()).imuTolerance.isDefault).toBe(true);
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, op?.id ?? '', io)).toBe('undone-settings');
    expect((await view()).imuTolerance).toEqual({ bp: 250, isDefault: false });
    expect(await undoAutomatic(store, op?.id ?? '', io)).toBe('refused-settings');
    expect(undoWrote('refused-settings')).toBe(false);
    expect((await saveImuTolerance(io, 10001)).ok).toBe(false);
  });

  it('saves thresholds common and of an apartment; an empty level is not written', async () => {
    expect(
      (await saveThresholds(io, { giallo: { amount: 1500, consumption: 12050 }, rosso: {} })).ok,
    ).toBe(true);
    await saveThresholds(io, { apartmentId: 'a-1', giallo: {}, rosso: { unitPrice: 0 } });
    const { thresholds } = await view();
    expect(thresholds.map((t) => t.limits)).toEqual([
      { giallo: { amount: 1500, consumption: 12050 }, rosso: {} },
      undefined,
      { giallo: {}, rosso: { unitPrice: 0 } },
    ]);
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, op?.id ?? '', io)).toBe('undone-settings');
    // The apartment follows the common ones again.
    expect((await view()).thresholds[2]?.limits).toBeUndefined();
    expect(await saveThresholds(io, { apartmentId: 'gone', giallo: {}, rosso: {} })).toEqual({
      ok: false,
      text: 'Questo appartamento non è più nel gruppo: ricarica la pagina.',
    });
  });

  it('saves a legal rate, replaces the one of the same year, newest first', async () => {
    expect((await saveRate(io, { year: '2025', bp: 200 })).ok).toBe(true);
    await saveRate(io, { year: '2026', bp: 160 });
    await saveRate(io, { year: '2025', bp: 250 });
    expect((await view()).rates).toEqual([
      { year: '2026', bp: 160 },
      { year: '2025', bp: 250 },
    ]);
    const of2025 = async () => (await view()).rates.find((r) => r.year === '2025')?.bp;
    const ops = (await recentOperations(store)).filter((o) => o.undoable);
    const [second, , first] = ops;
    // Changed since: the latest goes first.
    expect(await undoAutomatic(store, first?.id ?? '', io)).toBe('refused-settings');
    expect(await undoAutomatic(store, second?.id ?? '', io)).toBe('undone-settings');
    expect(await of2025()).toBe(200);
    expect(await undoAutomatic(store, first?.id ?? '', io)).toBe('undone-settings');
    expect(await of2025()).toBeUndefined();
    expect((await saveRate(io, { year: '26', bp: 160 })).text).toBe(
      'Controlla i valori: Robin non può salvarli.',
    );
  });

  it('takes away own thresholds and a rate; Cronologia undoes both (plan 85)', async () => {
    await saveThresholds(io, { giallo: { amount: 2000 }, rosso: {} });
    await saveThresholds(io, { apartmentId: 'a-1', giallo: {}, rosso: {} });
    await saveRate(io, { year: '2026', bp: 160 });
    expect(await removeItem(io, 'consumptionSettings', 'soglie-consumi-a-1')).toEqual({
      ok: true,
      text: 'Soglie proprie tolte: l’appartamento usa quelle comuni. Si annulla da Cronologia.',
    });
    expect((await view()).thresholds.find((r) => r.apartmentId === 'a-1')).toEqual({
      apartmentId: 'a-1',
      name: 'Beta',
    });
    expect(await removeItem(io, 'legalRate', 'tasso-2026')).toEqual({
      ok: true,
      text: 'Tasso tolto. Si annulla da Cronologia.',
    });
    expect((await view()).rates).toEqual([]);
    const [rate, thresholds] = await recentOperations(store, 2);
    expect([rate?.summary, rate?.undoable]).toEqual(['Tolto un tasso legale.', true]);
    expect(thresholds?.undoable).toBe(true);
    for (const op of [rate, thresholds]) {
      expect(undoWrote(await undoAutomatic(store, op?.id ?? '', io))).toBe(true);
    }
    expect((await view()).rates).toEqual([{ year: '2026', bp: 160 }]);
    expect((await view()).thresholds.find((r) => r.apartmentId === 'a-1')?.limits).toEqual({
      giallo: {},
      rosso: {},
    });
  });

  it('writes nothing for an empty box over nothing saved', async () => {
    const before = (await recentOperations(store)).length;
    const text = 'Nessun cambiamento da salvare.';
    expect((await saveImuTolerance(io, null)).text).toBe(text);
    expect((await saveThresholds(io, { giallo: {}, rosso: {} })).text).toBe(text);
    expect(await recentOperations(store)).toHaveLength(before);
    // An apartment without thresholds of its own leaves the common ones: that is a choice.
    expect((await saveThresholds(io, { apartmentId: 'a-1', giallo: {}, rosso: {} })).ok).toBe(true);
    await saveThresholds(io, { giallo: { amount: 1 }, rosso: {} });
    expect((await saveThresholds(io, { giallo: {}, rosso: {} })).text).toContain('Soglie salvate');
  });

  it('says that a folder of a newer Robin is not written', async () => {
    const workspace = (await store.readJson('_app/workspace.json')) as { schemaVersion: number };
    await store.writeJsonAtomic('_app/workspace.json', { ...workspace, schemaVersion: 999 });
    const result = await saveRate(io, { year: '2025', bp: 1 });
    expect(result).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
  });

  it('writes nothing while the folder needs a look', async () => {
    await saveRate(io, { year: '2026', bp: 160 });
    await put('legalRate', { id: 'tasso-2026', year: '2026', rateBp: 999 });
    const blocked = 'La cartella va controllata: per ora non si può scrivere.';
    expect((await saveRate(io, { year: '2025', bp: 1 })).text).toBe(blocked);
    expect((await saveImuTolerance(io, 1)).text).toBe(blocked);
    expect((await saveThresholds(io, { giallo: { amount: 1 }, rosso: {} })).text).toBe(blocked);
  });
});
