import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordPath } from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY, demoExcel } from '../src/demo-data';
import { renderExcel } from '../src/excel';
import { infoText } from './helpers/info';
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
  it('puts the tenants’ Excel in the own folder, never in an old bills folder (plan 94)', async () => {
    const t = await openTrialFolder();
    const { store } = t;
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
    expect(tenants).toEqual({ owners: false, path: old, exists: false });
    expect(owners?.path).toBe(
      `Riservato_proprietari/Excel/${folder}/2025-26/Proprietari_${folder}_2025-26.xlsx`,
    );
    // Plan 94: an owners' bills folder in old data, with its year folder, is never used.
    await store.makeFolder('Esempio/03.Bollette/01.2025-2026');
    await store.writeJsonAtomic(recordPath('moduleTemplate', FLAT), {
      id: FLAT,
      v: 1,
      rev: 3,
      templates: {},
      billsFolder: 'Esempio/03.Bollette',
    });
    expect((await page())[0]).toEqual(tenants);
    const input = { apartmentId: FLAT, periodLabel: '2025-26', owners: false, today };
    expect((await writeExcel({ store, clock }, input)).text).toBe(`Excel salvato in ${old}.`);
    expect((await page())[0]).toEqual({ owners: false, path: old, exists: true });
    const message = {
      apartmentId: FLAT,
      period: { label: '2025-26', from: '2025-10' as YearMonth },
      today,
      text: 'Ciao',
    };
    expect((await saveMessage(io, message)).text).toBe(
      `Messaggio salvato in ${folder}/2025-26/Messaggio_conguaglio_${folder}_2025-26_${today}.txt.`,
    );
    expect(await store.list('Esempio/03.Bollette/01.2025-2026')).toEqual([]);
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
    return {
      actions,
      buttons: [...outlet.querySelectorAll<HTMLButtonElement>('button:not(.info-button)')],
      outlet,
    };
  };
  const settle = () => new Promise((done) => setTimeout(done));
  const texts = (root: ParentNode, selector: string) =>
    [...root.querySelectorAll(selector)].map((n) => n.textContent);

  it('creates the file of its card and reads the page again', async () => {
    const { actions, buttons, outlet } = draw([false, false]);
    // How the tab works is in its «i» (R542), not on the page.
    expect(infoText(outlet, 'Informazioni su Excel')).toBe(
      'Due file per periodo: uno per gli inquilini, uno riservato ai proprietari.\nLe correzioni si fanno in Robin: quello che si cambia a mano nell’Excel Robin non lo legge.',
    );
    expect(outlet.querySelector('.page-note')).toBeNull();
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
    // Choice 31: «Crea di nuovo» is discreet; what remaking keeps is in the folder's «i».
    expect(buttons.map((b) => b.classList.contains('btn-link'))).toEqual([true, false]);
    const kept = 'Rifacendolo, Robin tiene quello di prima in _app/excel_versioni.';
    const [first, second] = [...outlet.querySelectorAll<HTMLElement>('.excel-path')];
    const name = (p?: HTMLElement) => `Cartella di ${p?.firstChild?.textContent ?? ''}`;
    expect(infoText(first as HTMLElement, name(first))?.split('\n')[1]).toBe(kept);
    expect(infoText(second as HTMLElement, name(second))).not.toContain(kept);
    expect(texts(outlet, '.list-detail')).not.toContain(kept);
    expect(outlet.textContent).not.toContain('sposta o rinomina');
    buttons[1]?.click();
    await settle();
    expect(actions.toast).toHaveBeenCalledWith('no');
    expect(actions.reload).toHaveBeenCalled();
  });
  it('opens a file that is there with «Apri», and «Crea» alone goes busy (plan 79)', async () => {
    const open = vi.fn();
    const { buttons, outlet } = draw([true, false], { open });
    // Choice 31: «Apri» first, the secondary; «Crea di nuovo» after it, discreet.
    expect(buttons.map((b) => b.textContent)).toEqual(['Apri', 'Crea di nuovo', 'Crea']);
    expect(buttons[0]?.className).toBe('btn btn-secondary');
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    buttons[0]?.click();
    expect(open).toHaveBeenCalledWith(data.view.files[0]?.path);
    buttons[2]?.click();
    expect(buttons.map((b) => b.disabled)).toEqual([false, true, true]);
    await settle();
    expect(outlet.querySelectorAll('button:not(.info-button)')).toHaveLength(3);
    // Without the action (the fixed data, the trial folder) there is no «Apri».
    expect(draw([true, true]).buttons.map((b) => b.textContent)).toEqual([
      'Crea di nuovo',
      'Crea di nuovo',
    ]);
  });
  it('shows the file name; its folder is in the «i» beside it, reached by Tab', () => {
    const { outlet } = draw([false, false]);
    const data = demoExcel(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    const paths = data.view.files.map((f) => f.path);
    const names = [...outlet.querySelectorAll('.excel-path')];
    expect(names.map((p) => p.firstChild?.textContent)).toEqual(
      paths.map((p) => p.split('/').at(-1)),
    );
    for (const [i, path] of paths.entries()) {
      const name = path.split('/').at(-1) ?? '';
      expect(outlet.textContent).not.toContain(path);
      const info = names[i]?.querySelector<HTMLButtonElement>('button.info-button');
      expect(info?.getAttribute('aria-label')).toBe(`Cartella di ${name}`);
      expect(info?.tabIndex).toBe(0);
      expect(infoText(names[i] as HTMLElement, `Cartella di ${name}`)).toBe(
        path.slice(0, -name.length - 1),
      );
    }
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
