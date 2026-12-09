import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordPath, saveBillsFolder } from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY, demoExcel } from '../src/demo-data';
import { renderExcel } from '../src/excel';
import type { ExcelActions } from '../src/excel';
import { loadExcelPage, writeExcel } from '../src/excel-data';
import type { ExcelView } from '../src/excel-data';
import { loadSettlementData, saveMessage } from '../src/settlement-data';
import { openTrialFolder } from '../src/trial-folder';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;
const clock = (): string => '2026-12-09T10:11:12.345Z';

async function trial() {
  const { store } = await openTrialFolder();
  const view = async (periodLabel?: string): Promise<ExcelView> => {
    const data = await loadExcelPage(store, {
      apartmentId: FLAT,
      today,
      ...(periodLabel === undefined ? {} : { periodLabel }),
    });
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.view;
  };
  return { store, view };
}

describe('loadExcelPage', () => {
  it('shows the period of «Conguaglio» and the two files, and each one once written', async () => {
    const { store, view } = await trial();
    const settlement = await loadSettlementData(store, { apartmentId: FLAT, today });
    const v = await view();
    expect(settlement.status === 'loaded' && settlement.view.label).toBe(v.label);
    expect(v.files.map((f) => [f.owners, f.exists])).toEqual([
      [false, false],
      [true, false],
    ]);
    const input = { apartmentId: FLAT, periodLabel: v.label, owners: true, today };
    const done = await writeExcel({ store, clock }, input);
    expect(done).toEqual({ ok: true, text: `Excel salvato in ${v.files[1]?.path ?? ''}.` });
    expect(v.files[1]?.path.startsWith('Riservato_proprietari/')).toBe(true);
    expect((await view()).files.map((f) => f.exists)).toEqual([false, true]);
    // Plan 90: the same file again is left as it is; a new one keeps the old as a version.
    expect((await writeExcel({ store, clock }, input)).text).toContain('è già aggiornato');
    expect(
      (await writeExcel({ store, clock }, { ...input, today: '2099-01-01' as ISODate })).text,
    ).toContain('La versione di prima è in _app/excel_versioni.');
    expect(await store.list(`_app/excel_versioni/${FLAT}/${v.label}`)).toHaveLength(1);
    expect((await writeExcel({ store, clock }, { ...input, owners: false })).ok).toBe(true);
    expect((await view()).files.map((f) => f.exists)).toEqual([true, true]);
  });
  it('puts the tenants’ Excel in the year folder of the bills folder, an old one found first (plan 78)', async () => {
    const t = await openTrialFolder();
    const { store } = t;
    // The trial folder has a bills folder chosen already: start from none.
    await store.writeJsonAtomic(recordPath('moduleTemplate', FLAT), {
      id: FLAT,
      v: 1,
      rev: 2,
      templates: {},
    });
    const io = { store, profileId: t.userId, clock: t.clock, newId: t.newId };
    const page = async () => {
      const data = await loadExcelPage(store, { apartmentId: FLAT, today, periodLabel: '2025-26' });
      if (data.status !== 'loaded') throw new Error(data.status);
      return data.view.files;
    };
    const [tenants, owners] = await page();
    const old = tenants?.path ?? '';
    const name = old.split('/').at(-1) ?? '';
    const folder = old.split('/')[0] ?? '';
    expect(old).toBe(`${folder}/2025-26/Excel/${name}`);
    expect(tenants).toEqual({ owners: false, path: old, exists: false, target: old });
    expect(owners?.path).toBe(
      `Riservato_proprietari/Excel/${folder}/2025-26/Proprietari_${folder}_2025-26.xlsx`,
    );
    await saveBillsFolder(
      store,
      { apartmentId: FLAT, path: 'Esempio/03.Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    // A bills folder not on the disk counts as not chosen.
    expect((await page())[0]).toEqual(tenants);
    await store.makeFolder('Esempio/03.Bollette/01.2025-2026');
    const target = `Esempio/03.Bollette/01.2025-2026/${name}`;
    expect(await page()).toEqual([{ owners: false, path: target, exists: false, target }, owners]);
    // An Excel written at the old place is found there; the message goes next to it.
    const input = { apartmentId: FLAT, periodLabel: '2025-26', owners: false, today };
    expect((await writeExcel({ store, clock }, input)).ok).toBe(true);
    expect((await page())[0]).toEqual({ owners: false, path: old, exists: true, target });
    const message = {
      apartmentId: FLAT,
      period: { label: '2025-26', from: '2025-10' as YearMonth },
      today,
      text: 'Ciao',
    };
    expect((await saveMessage(io, message)).text).toBe(
      `Messaggio salvato in ${folder}/2025-26/Messaggio_conguaglio_${folder}_2025-26_${today}.txt.`,
    );
    // Written at the new place, it is the one found.
    expect((await writeExcel({ store, clock }, { ...input, path: target })).text).toBe(
      `Excel salvato in ${target}.`,
    );
    expect((await page())[0]).toEqual({ owners: false, path: target, exists: true, target });
    // Plan 90 (M4): made again there, the one in the year folder of the bills folder is replaced.
    expect(
      (
        await writeExcel(
          { store, clock },
          { ...input, today: '2099-01-01' as ISODate, path: target },
        )
      ).text,
    ).toContain('La versione di prima è in _app/excel_versioni.');
    // The owners' file never leaves Riservato_proprietari.
    expect(
      (await writeExcel({ store, clock }, { ...input, owners: true, path: `${target}.x` })).text,
    ).toBe(`Excel salvato in ${owners?.path ?? ''}.`);
    expect(await store.newFileProblem(`${target}.x`)).toBeUndefined();
    expect((await saveMessage(io, message)).text).toBe(
      `Messaggio salvato in Esempio/03.Bollette/01.2025-2026/Messaggio_conguaglio_${folder}_2025-26_${today}.txt.`,
    );
  });
  it('makes the year folder when the bills folder has none for the period (plan 78)', async () => {
    const t = await openTrialFolder();
    const { store } = t;
    await store.makeFolder('Esempio/03.Bollette');
    await saveBillsFolder(
      store,
      { apartmentId: FLAT, path: 'Esempio/03.Bollette' },
      t.userId,
      t.clock,
      t.newId,
    );
    const data = await loadExcelPage(store, { apartmentId: FLAT, today, periodLabel: '2025-26' });
    if (data.status !== 'loaded') throw new Error(data.status);
    const tenants = data.view.files[0];
    const name = tenants?.path.split('/').at(-1) ?? '';
    expect(tenants?.target).toBe(`Esempio/03.Bollette/2025-2026/${name}`);
    expect(await store.listFolders('Esempio/03.Bollette')).toEqual([]);
    const input = { apartmentId: FLAT, periodLabel: '2025-26', owners: false, today };
    expect((await writeExcel({ store, clock }, { ...input, path: tenants?.target ?? '' })).ok).toBe(
      true,
    );
    expect(await store.listFolders('Esempio/03.Bollette')).toEqual(['2025-2026']);
  });
  it('says which apartment is not there and which folder cannot be read', async () => {
    const { store } = await trial();
    expect(await loadExcelPage(store, { apartmentId: 'no', today })).toEqual({ status: 'missing' });
    await store.writeJsonAtomic('_app/dati/contract/rotto.json', { id: 'rotto' });
    expect(await loadExcelPage(store, { apartmentId: FLAT, today })).toEqual({
      status: 'unreadable',
    });
  });
});

describe('renderExcel', () => {
  beforeEach(() => document.body.replaceChildren());
  const draw = (exists: [boolean, boolean], over: Partial<ExcelActions> = {}) => {
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    const actions = {
      write: vi.fn(() => Promise.resolve({ ok: true as const, text: 'fatto' })),
      period: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
      ...over,
    };
    const files = data.view.files.map((f, i) => ({ ...f, exists: exists[i] === true }));
    const outlet = document.createElement('main');
    document.body.append(outlet);
    renderExcel(outlet, { kind: 'ready', view: { ...data.view, files }, actions });
    return { actions, buttons: [...outlet.querySelectorAll('button')], outlet };
  };
  const settle = () => new Promise((done) => setTimeout(done));

  it('creates the file of its card and reads the page again', async () => {
    const { actions, buttons } = draw([false, false]);
    buttons[1]?.click();
    expect(buttons.map((b) => b.disabled)).toEqual([true, true]);
    await settle();
    expect(actions.write).toHaveBeenCalledWith(true);
    expect(actions.toast).toHaveBeenCalledWith('fatto');
    expect(actions.reload).toHaveBeenCalled();
  });
  it('plan 90: a file already there can be made again; a refusal reads the page again', async () => {
    const write = vi.fn(() => Promise.resolve({ ok: false as const, text: 'no' }));
    const { actions, buttons, outlet } = draw([true, false], { write });
    expect(buttons.map((b) => [b.textContent, b.disabled])).toEqual([
      ['Crea di nuovo', false],
      ['Crea', false],
    ]);
    expect(outlet.textContent).toContain('Robin tiene quello di prima in _app/excel_versioni');
    expect(outlet.textContent).not.toContain('sposta o rinomina');
    buttons[1]?.click();
    await settle();
    expect(actions.toast).toHaveBeenCalledWith('no');
    expect(actions.reload).toHaveBeenCalled();
    // A file at the old place with another target is not replaced: no word of a version.
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    const old = { owners: false, path: 'A/x.xlsx', exists: true, target: 'B/x.xlsx' };
    const other = document.createElement('main');
    renderExcel(other, {
      kind: 'ready',
      view: { ...data.view, files: [old] },
      actions: { write, period: vi.fn(), toast: vi.fn(), reload: vi.fn() },
    });
    expect(other.textContent).not.toContain('excel_versioni');
    expect(other.textContent).toContain(
      "Il nuovo va nella cartella dell'anno delle bollette; quello di prima resta dov'è.",
    );
  });
  it('opens a file that is there with «Apri», and «Crea» alone goes busy (plan 79)', async () => {
    const open = vi.fn();
    const { buttons, outlet } = draw([true, false], { open });
    expect(buttons.map((b) => b.textContent)).toEqual(['Crea di nuovo', 'Apri', 'Crea']);
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    buttons[1]?.click();
    expect(open).toHaveBeenCalledWith(data.view.files[0]?.path);
    buttons[2]?.click();
    expect(buttons.map((b) => b.disabled)).toEqual([true, false, true]);
    await settle();
    expect(outlet.querySelectorAll('button')).toHaveLength(3);
    // Without the action (the fixed data, the trial folder) there is no «Apri».
    expect(draw([true, true]).buttons.map((b) => b.textContent)).toEqual([
      'Crea di nuovo',
      'Crea di nuovo',
    ]);
  });
  it('changes the period, and keeps the keyboard on it', () => {
    const { actions, outlet } = draw([false, false]);
    const node = outlet.querySelector('select');
    expect(document.activeElement).not.toBe(node);
    node?.dispatchEvent(new Event('change'));
    expect(actions.period).toHaveBeenCalledWith(node?.value);
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    renderExcel(outlet, { kind: 'ready', view: data.view, actions, focusPeriod: true });
    expect(document.activeElement).toBe(outlet.querySelector('select'));
  });
  it('says when something fails, and tells an apartment with no period', async () => {
    const { actions, buttons } = draw([false, false], { write: () => Promise.reject(new Error()) });
    buttons[0]?.click();
    await settle();
    expect(actions.toast).toHaveBeenCalledWith(expect.stringContaining('Riprova'));
    const outlet = document.createElement('main');
    renderExcel(outlet, { kind: 'no-period' });
    expect(outlet.textContent).toContain('contratto');
  });
});
