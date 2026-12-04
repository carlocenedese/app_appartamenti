import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISODate } from '@bollette/core';
import { DEMO_TODAY, demoExcel } from '../src/demo-data';
import { renderExcel } from '../src/excel';
import type { ExcelActions } from '../src/excel';
import { loadExcelPage, writeExcel } from '../src/excel-data';
import type { ExcelView } from '../src/excel-data';
import { loadSettlementData } from '../src/settlement-data';
import { openTrialFolder } from '../src/trial-folder';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;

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
    const done = await writeExcel({ store }, input);
    expect(done).toEqual({ ok: true, text: `Excel salvato in ${v.files[1]?.path ?? ''}.` });
    expect(v.files[1]?.path.startsWith('Riservato_proprietari/')).toBe(true);
    expect((await view()).files.map((f) => f.exists)).toEqual([false, true]);
    // Never over it.
    expect((await writeExcel({ store }, input)).ok).toBe(false);
    expect((await writeExcel({ store }, { ...input, owners: false })).ok).toBe(true);
    expect((await view()).files.map((f) => f.exists)).toEqual([true, true]);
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
  it('a file already there cannot be created again; a refusal reads the page again', async () => {
    const write = vi.fn(() => Promise.resolve({ ok: false as const, text: 'no' }));
    const { actions, buttons, outlet } = draw([true, false], { write });
    expect(buttons.map((b) => b.disabled)).toEqual([true, false]);
    expect(outlet.textContent).toContain('sposta o rinomina');
    buttons[1]?.click();
    await settle();
    expect(actions.toast).toHaveBeenCalledWith('no');
    expect(actions.reload).toHaveBeenCalled();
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
