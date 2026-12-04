import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVANCE_NOTE, MODULE_KINDS, TenancySchema, loadAll, starterDocx } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { DEMO_TODAY, demoModules } from '../src/demo-data';
import { prepareModulo } from '../src/documents';
import { renderModules } from '../src/modules';
import type { ModulesActions } from '../src/modules';
import {
  createModule,
  fieldLabel,
  loadModulesPage,
  moduleNeeds,
  pickedTemplate,
} from '../src/modules-data';
import type { ModuleNeeds, ModulesView } from '../src/modules-data';
import { TauriStore } from '../src/tauri-store';
import { openTrialFolder } from '../src/trial-folder';
import { MemoryFs } from './helpers/memory-fs';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;

async function trial() {
  const { store, pickTemplate } = await openTrialFolder();
  const view = async (): Promise<ModulesView> => {
    const data = await loadModulesPage(store, { apartmentId: FLAT, today });
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.view;
  };
  const choice = async () => {
    const picked = await pickTemplate('impegno-canone');
    if (picked.status !== 'picked') throw new Error(picked.status);
    const [stay] = (await view()).stays;
    return {
      kind: 'impegno-canone' as const,
      tenancyId: stay?.tenancyId ?? '',
      templatePath: picked.path,
    };
  };
  return { store, view, choice };
}

describe('loadModulesPage', () => {
  it('gives the eight forms and the stays of the apartment only, the newest first', async () => {
    const { store, view } = await trial();
    const v = await view();
    expect(v.forms.map((f) => f.kind)).toEqual([...MODULE_KINDS]);
    const own = (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
      (t) => t.apartmentId === FLAT,
    );
    expect(v.stays.map((s) => s.tenancyId).sort()).toEqual(own.map((t) => t.id).sort());
    const months = v.stays.map((s) => s.from);
    expect(months).toEqual([...months].sort().reverse());
  });
  it('says which apartment is not there and which folder cannot be read', async () => {
    const { store } = await trial();
    const read = (id: string) => loadModulesPage(store, { apartmentId: id, today });
    expect(await read('no')).toEqual({ status: 'missing' });
    await store.writeJsonAtomic('_app/dati/tenant/rotto.json', { id: 'rotto' });
    expect(await read(FLAT)).toEqual({ status: 'unreadable' });
    const empty = new TauriStore('/vuota', new MemoryFs());
    expect(await loadModulesPage(empty, { apartmentId: FLAT, today })).toEqual({
      status: 'unreachable',
    });
  });
});

describe('writing a form', () => {
  it('asks only what the records leave out, writes it once and shows it as the last one', async () => {
    const { store, view, choice } = await trial();
    const c = await choice();
    const result = await moduleNeeds(store, c, today);
    if (!result.ok) throw new Error(result.text);
    expect(result.needs.filled).toContain('inquilino');
    expect(result.needs.asked).toContain('canone_massimo');
    expect(result.needs.asked).not.toContain('inquilino');
    expect(result.needs).toMatchObject({ note: true });
    expect(result.needs.asked).not.toContain(ADVANCE_NOTE);
    const values = Object.fromEntries([...result.needs.asked, ADVANCE_NOTE].map((f) => [f, 'x']));
    expect((await createModule({ store }, c, { [ADVANCE_NOTE]: 'x' }, today)).ok).toBe(false);
    const done = await createModule({ store }, c, values, today);
    expect(done.text).toMatch(/^Modulo salvato in .+\/Contratti\/.+_impegno-canone\.docx\.$/);
    expect((await createModule({ store }, c, values, today)).text).toContain('c’è già');
    const last = (await view()).forms.find((f) => f.kind === 'impegno-canone')?.last;
    expect(last?.on).toBe(today);
    expect((await view()).stays.map((s) => s.tenant)).toContain(last?.tenant);
  });
  it('refuses in words: a file that is no template, a field the form does not know', async () => {
    const { store, choice } = await trial();
    const c = await choice();
    const text = async (templatePath: string) => {
      const r = await moduleNeeds(store, { ...c, templatePath }, today);
      return r.ok ? '' : r.text;
    };
    expect(await text('Modelli/no.docx')).toContain('scegli un file Word');
    await store.writeNewFile('Modelli/rotto.docx', new TextEncoder().encode('no'));
    expect(await text('Modelli/rotto.docx')).toContain('non è un file Word');
    await store.writeNewFile('Modelli/altro.docx', starterDocx('restituzione'));
    expect(await text('Modelli/altro.docx')).toMatch(/non conosce: .*quota_pulizia/);
    expect(await prepareModulo(store, { ...c, tenancyId: 'no', today })).toMatchObject({
      reason: 'unknown-tenancy',
    });
  });
  it('refuses at once a template with an advance nobody gives and no note', async () => {
    const { store, choice } = await trial();
    const c = { ...(await choice()), templatePath: 'Modelli/senza.docx' };
    await store.writeNewFile(c.templatePath, starterDocx(c.kind));
    const result = await moduleNeeds(store, c, today);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.text).toContain('nota_acconto');
  });
});

describe('the template picked', () => {
  it('is one inside the folder, whatever the spelling and the separator', () => {
    const mac = new TauriStore('/Dropbox/Casà', new MemoryFs());
    expect(pickedTemplate(mac, null)).toEqual({ status: 'none' });
    expect(pickedTemplate(mac, '/Dropbox/Casà/M/a.docx'.normalize('NFD'))).toEqual({
      status: 'picked',
      path: 'M/a.docx',
    });
    expect(pickedTemplate(mac, '/Dropbox/Casà due/a.docx')).toEqual({ status: 'outside' });
    const windows = new TauriStore('C:\\Casa', new MemoryFs());
    expect(pickedTemplate(windows, 'C:\\Casa\\M\\a.docx')).toEqual({
      status: 'picked',
      path: 'M/a.docx',
    });
  });
});

describe('renderModules', () => {
  beforeEach(() => document.body.replaceChildren());
  const view: ModulesView = {
    ...(demoModules(FLAT) as { view: ModulesView }).view,
    stays: [
      { tenancyId: 'p1', tenant: 'Anna V.', from: '2026-10' } as ModulesView['stays'][number],
    ],
  };
  const ready = (
    needs: Extract<ModuleNeeds, { ok: true }>['needs'],
    over: Partial<ModulesActions> = {},
  ) => {
    const actions = {
      pick: vi.fn(() => Promise.resolve({ status: 'picked' as const, path: 'M/a.docx' })),
      needs: vi.fn(() => Promise.resolve({ ok: true as const, needs })),
      create: vi.fn(() => Promise.resolve({ ok: true as const, text: 'fatto' })),
      toast: vi.fn(),
      reload: vi.fn(),
      ...over,
    };
    const outlet = document.createElement('main');
    document.body.append(outlet);
    renderModules(outlet, { kind: 'ready', view, actions });
    return actions;
  };
  const q = <T extends HTMLElement>(selector: string): T => {
    const node = document.querySelector<T>(selector);
    if (node === null) throw new Error(selector);
    return node;
  };
  const settle = () => new Promise((done) => setTimeout(done));
  const submit = () => q('form').dispatchEvent(new Event('submit', { cancelable: true }));
  const open = async () => {
    q<HTMLButtonElement>('[aria-label^="Prepara"]').click();
    q<HTMLSelectElement>('#modulo-inquilino').value = 'p1';
    q<HTMLButtonElement>('.review-form .field button').click();
    await settle();
    submit();
    await settle();
  };

  it('goes from the tenant and the template to what is missing, and writes it', async () => {
    const actions = ready({ filled: ['inquilino'], asked: ['canone_massimo'], note: false });
    await open();
    const choice = { kind: 'promessa', tenancyId: 'p1', templatePath: 'M/a.docx' };
    expect(actions.needs).toHaveBeenCalledWith(choice);
    expect(q('.payable-panel').textContent).toContain('Dalle schede: Inquilino');
    submit();
    expect(actions.create).not.toHaveBeenCalled();
    q<HTMLInputElement>('#modulo-canone_massimo').value = ' 400 ';
    submit();
    await settle();
    expect(actions.create).toHaveBeenCalledWith(choice, { canone_massimo: '400' });
    expect(actions.reload).toHaveBeenCalled();
  });
  it('gives the advance and its note only when the template prints the note', async () => {
    const actions = ready({
      filled: ['acconto_spese_mensile', ADVANCE_NOTE],
      asked: [],
      note: true,
    });
    await open();
    submit();
    await settle();
    expect(actions.create).toHaveBeenLastCalledWith(expect.anything(), { [ADVANCE_NOTE]: '' });
    q<HTMLInputElement>('#modulo-acconto').value = '50,00';
    submit();
    expect(actions.create).toHaveBeenCalledTimes(1);
    q<HTMLInputElement>('#modulo-nota').value = 'concordato';
    submit();
    expect(actions.create).toHaveBeenLastCalledWith(expect.anything(), {
      [ADVANCE_NOTE]: 'concordato',
      acconto_spese_mensile: '50,00',
    });
  });
  it('stops without a tenant or a template, and says when the template is outside', async () => {
    const actions = ready(
      { filled: [], asked: [], note: false },
      { pick: () => Promise.resolve({ status: 'outside' }) },
    );
    await open();
    expect(actions.needs).not.toHaveBeenCalled();
    expect(q('#modulo-modello-errore').textContent).not.toBe('');
  });
  it('does not open the second step over a panel closed meanwhile', async () => {
    let answer: (v: ModuleNeeds) => void = () => undefined;
    ready(
      { filled: [], asked: [], note: false },
      {
        needs: () =>
          new Promise((done) => {
            answer = done;
          }),
      },
    );
    await open();
    q<HTMLButtonElement>('[aria-label="Chiudi"]').click();
    answer({ ok: true, needs: { filled: [], asked: [], note: false } });
    await settle();
    expect(document.querySelector('.payable-panel')).toBeNull();
  });
  it('without a tenant offers nothing to prepare', () => {
    const outlet = document.createElement('main');
    const data = demoModules(FLAT);
    if (data.status !== 'loaded') throw new Error();
    renderModules(outlet, { kind: 'ready', view: data.view, actions: {} as ModulesActions });
    expect(outlet.querySelector('button')).toBeNull();
    expect(outlet.textContent).toContain('almeno un inquilino');
    expect(fieldLabel('canone_massimo')).toBe('Canone massimo');
  });
});
