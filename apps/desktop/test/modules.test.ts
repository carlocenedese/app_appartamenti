import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADVANCE_NOTE,
  MODULE_KINDS,
  TenancySchema,
  loadAll,
  recordPath,
  starterDocx,
} from '@bollette/core';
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
  moduleTemplates,
} from '../src/modules-data';
import type { ModuleNeeds, ModulesView } from '../src/modules-data';
import { TauriStore } from '../src/tauri-store';
import { ensureTenantFolder } from '../src/tenant-folder-data';
import { openTrialFolder } from '../src/trial-folder';
import { MemoryFs } from './helpers/memory-fs';
import { infoText } from './helpers/info';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;

const RENT = 'Casa [user1]/04.Affitti e contratti';

async function trial() {
  const t = await openTrialFolder();
  const { store } = t;
  // Plan 94: an owners' rent folder chosen before (plan 74) stays in the data, never used.
  await store.makeFolder(RENT);
  await store.writeJsonAtomic(recordPath('moduleTemplate', FLAT), {
    id: FLAT,
    v: 1,
    rev: 1,
    templates: {},
    rentFolder: RENT,
  });
  const view = async (): Promise<ModulesView> => {
    const data = await loadModulesPage(store, { apartmentId: FLAT, today });
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.view;
  };
  const choice = async () => {
    const [stay] = (await view()).stays;
    return {
      kind: 'impegno-canone' as const,
      tenancyId: stay?.tenancyId ?? '',
      templatePath: 'Modelli/impegno-canone.docx',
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
    expect(done.text).toMatch(
      /^Modulo salvato in [^/[]+\/Contratti\/\d{4}-\d{4}\/Inquilini\/.+__impegno_canone\.docx\.$/,
    );
    expect((await createModule({ store }, c, values, today)).text).toContain('c’è già');
    // Said before anything is typed too.
    const again = await moduleNeeds(store, c, today);
    expect(!again.ok && again.text).toContain('c’è già');
    const last = (await view()).forms.find((f) => f.kind === 'impegno-canone')?.last;
    expect(last?.on).toBe(today);
    expect((await view()).stays.map((s) => s.tenant)).toContain(last?.tenant);
  });
  it("writes nothing in the owners' rent folder of old data (plan 94)", async () => {
    const { store, choice } = await trial();
    const c = await choice();
    const result = await moduleNeeds(store, c, today);
    if (!result.ok) throw new Error(result.text);
    const values = Object.fromEntries([...result.needs.asked, ADVANCE_NOTE].map((f) => [f, 'x']));
    expect((await createModule({ store }, c, values, today)).ok).toBe(true);
    expect(await store.list(RENT)).toEqual([]);
    expect(await store.listFolders(RENT)).toEqual([]);
  });
  it('refuses in words: a file that is no template, a field the form does not know', async () => {
    const { store, choice } = await trial();
    const c = await choice();
    const text = async (templatePath: string) => {
      const r = await moduleNeeds(store, { ...c, templatePath }, today);
      return r.ok ? '' : r.text;
    };
    expect(await text('Modelli/no.docx')).toContain('scegli un altro file Word');
    await store.writeNewFile('Modelli/rotto.docx', new TextEncoder().encode('no'));
    expect(await text('Modelli/rotto.docx')).toContain('non è un file Word');
    await store.writeNewFile('Modelli/altro.docx', starterDocx('restituzione'));
    expect(await text('Modelli/altro.docx')).toMatch(/non conosce: .*quota_pulizia/);
    expect(await prepareModulo(store, { ...c, tenancyId: 'no', today })).toMatchObject({
      reason: 'unknown-tenancy',
    });
  });
  it('names nobody in a folder two tenants share, and refuses a name with no folder at once', async () => {
    const { store, view, choice } = await trial();
    const c = await choice();
    const stays = (await view()).stays;
    const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
    const ids = [
      ...new Set(stays.map((s) => tenancies.find((t) => t.id === s.tenancyId)?.tenantId)),
    ];
    const rename = async (id: string | undefined, name: string) => {
      const path = `_app/dati/tenant/${id ?? ''}.json`;
      await store.writeJsonAtomic(path, { ...((await store.readJson(path)) as object), name });
    };
    const mine = tenancies.find((t) => t.id === c.tenancyId)?.tenantId;
    await rename(ids[0], 'Anna Prova');
    await rename(ids[1], 'Anna Prova');
    const result = await moduleNeeds(store, c, today);
    if (!result.ok) throw new Error(result.text);
    const values = Object.fromEntries([...result.needs.asked, ADVANCE_NOTE].map((f) => [f, 'x']));
    expect((await createModule({ store }, c, values, today)).ok).toBe(true);
    // Folders go by lease year (R494): namesakes share one only within the same year.
    expect((await view()).forms.find((f) => f.kind === c.kind)?.last).toMatchObject({ on: today });
    await rename(mine, '___');
    const none = await moduleNeeds(store, c, today);
    expect(!none.ok && none.text).toContain('non si ricava una cartella');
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

describe('the folder and the template of an apartment (R494)', () => {
  it('writes in the folder Robin made, and remembers the template used', async () => {
    const t = await openTrialFolder();
    const io = { store: t.store, profileId: t.userId, clock: t.clock, newId: t.newId };
    const view = async () => {
      const data = await loadModulesPage(t.store, { apartmentId: FLAT, today });
      if (data.status !== 'loaded') throw new Error(data.status);
      return data.view;
    };
    expect((await view()).templates).toEqual({});
    const [stay] = (await view()).stays;
    const made = await ensureTenantFolder(io, stay?.tenancyId ?? '');
    if (!made.ok || made.path === undefined) throw new Error(made.text);
    const c = {
      kind: 'impegno-canone' as const,
      tenancyId: stay?.tenancyId ?? '',
      templatePath: 'Modelli/impegno-canone.docx',
    };
    const needs = await moduleNeeds(t.store, c, today);
    if (!needs.ok) throw new Error(needs.text);
    const values = Object.fromEntries([...needs.needs.asked, ADVANCE_NOTE].map((f) => [f, 'x']));
    const written = (await createModule(io, c, values, today)).text;
    expect(written.startsWith(`Modulo salvato in ${made.path}/${today.replaceAll('-', '')}_`)).toBe(
      true,
    );
    expect(written.endsWith('__impegno_canone.docx.')).toBe(true);
    expect((await view()).templates).toEqual({ 'impegno-canone': 'Modelli/impegno-canone.docx' });
    expect((await view()).forms.find((f) => f.kind === 'impegno-canone')?.last?.on).toBe(today);
  });
});

describe('moduleTemplates', () => {
  it('lists the Word files of the Modelli folder only, without hidden files or subfolders', async () => {
    const fs = new MemoryFs();
    const root = '/Casa';
    for (const path of [
      'a.docx',
      'Modelli/Promessa.DOCX',
      'Modelli/~$Promessa.docx',
      'Modelli/nota.txt',
      'Modelli/.x/b.docx',
      'Modelli/con:due.docx',
      'Casa-Nord/Contratti/Anna/2026-11-16_promessa.docx',
      'Casa-Nord/Contratti/Anna/2026-11-16_altro.docx',
      '_app/x.docx',
      '1/2/3/4/ok.docx',
      '1/2/3/4/5/no.docx',
    ]) {
      fs.put(`${root}/${path}`, 'x');
    }
    // R521, answer (b) of user1: Robin's own `Modelli` folder only, nothing else of the group.
    expect(await moduleTemplates(new TauriStore(root, fs))).toEqual(['Modelli/Promessa.DOCX']);
    expect(await moduleTemplates(new TauriStore('/no', fs))).toEqual([]);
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
      templates: vi.fn(() => Promise.resolve(['M/a.docx'])),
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
    await settle();
    q<HTMLSelectElement>('#modulo-inquilino').value = 'p1';
    q<HTMLSelectElement>('#modulo-modello').value = 'M/a.docx';
    submit();
    await settle();
  };

  it('opens the form asked for from a tenant, with the stay and the template of the apartment', async () => {
    const actions = {
      templates: vi.fn(() => Promise.resolve(['M/a.docx', 'M/b.docx'])),
      needs: vi.fn(() =>
        Promise.resolve({ ok: true as const, needs: { filled: [], asked: [], note: false } }),
      ),
      create: vi.fn(() => Promise.resolve({ ok: true as const, text: 'fatto' })),
      toast: vi.fn(),
      reload: vi.fn(),
    };
    const outlet = document.createElement('main');
    document.body.append(outlet);
    renderModules(outlet, {
      kind: 'ready',
      view: { ...view, templates: { 'conferma-cauzione': 'M/b.docx', subentro: 'M/via.docx' } },
      actions,
      open: { kind: 'conferma-cauzione', tenancyId: 'p1' },
    });
    await settle();
    expect(q<HTMLSelectElement>('#modulo-inquilino').value).toBe('p1');
    expect(q<HTMLSelectElement>('#modulo-modello').value).toBe('M/b.docx');
    expect(q('.payable-panel').textContent).toContain('scegline un altro per cambiarlo');
    submit();
    await settle();
    expect(actions.needs).toHaveBeenCalledWith({
      kind: 'conferma-cauzione',
      tenancyId: 'p1',
      templatePath: 'M/b.docx',
    });
  });

  it('goes from the tenant and the template to what is missing, and writes it', async () => {
    const actions = ready({ filled: ['inquilino'], asked: ['canone_massimo'], note: false });
    await open();
    const choice = { kind: 'promessa', tenancyId: 'p1', templatePath: 'M/a.docx' };
    expect(actions.needs).toHaveBeenCalledWith(choice);
    expect(q('.payable-panel').textContent).toContain('Dalle schede: Inquilino');
    expect(q('.payable-panel').textContent).toContain(
      'Per Anna V. (da ottobre 2026), dal modello M/a.docx',
    );
    submit();
    expect(actions.create).not.toHaveBeenCalled();
    q<HTMLInputElement>('#modulo-canone_massimo').value = ' 400 ';
    submit();
    await settle();
    expect(actions.create).toHaveBeenCalledWith(choice, { canone_massimo: '400' });
    expect(actions.reload).toHaveBeenCalledWith('promessa');
  });
  it('C-L4: «Indietro» on step 2 shows step 1 again with the tenant and template kept', async () => {
    const actions = ready(
      { filled: ['inquilino'], asked: ['canone_massimo'], note: false },
      { templates: vi.fn(() => Promise.resolve(['M/a.docx', 'M/b.docx'])) },
    );
    q<HTMLButtonElement>('[aria-label^="Prepara"]').click();
    await settle();
    q<HTMLSelectElement>('#modulo-inquilino').value = 'p1';
    q<HTMLSelectElement>('#modulo-modello').value = 'M/b.docx';
    submit();
    await settle();
    const names = () =>
      [...document.querySelectorAll('.review-actions button')].map((b) => b.textContent);
    expect(names()).toEqual(['Annulla', 'Indietro', 'Crea il modulo']);
    const back = [...document.querySelectorAll<HTMLButtonElement>('.review-actions button')][1];
    expect(back?.className).toBe('btn btn-secondary');
    back?.click();
    expect(q<HTMLSelectElement>('#modulo-inquilino').value).toBe('p1');
    expect(q<HTMLSelectElement>('#modulo-modello').value).toBe('M/b.docx');
    expect(document.activeElement).toBe(q('.payable-panel h2'));
    expect(names()).toEqual(['Annulla', 'Continua']);
    // Nothing written going back; «Continua» reads the same choice again.
    expect(actions.create).not.toHaveBeenCalled();
    submit();
    await settle();
    expect(actions.needs).toHaveBeenLastCalledWith({
      kind: 'promessa',
      tenancyId: 'p1',
      templatePath: 'M/b.docx',
    });
    expect(q('#modulo-canone_massimo')).not.toBeNull();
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
  it('stops without a tenant or a template, and says when there is none', async () => {
    const actions = ready(
      { filled: [], asked: [], note: false },
      { templates: () => Promise.resolve([]) },
    );
    await open();
    expect(actions.needs).not.toHaveBeenCalled();
    expect(q('#modulo-modello-errore').textContent).not.toBe('');
    expect(q('.payable-panel').textContent).toContain(
      'La cartella Modelli non ha ancora nessun modello Word (.docx): mettine uno lì e riapri.',
    );
  });
  it('says a remembered template outside Modelli is missing, and how to add one (R521 (b))', async () => {
    const actions = {
      templates: vi.fn(() => Promise.resolve(['Modelli/a.docx'])),
      needs: vi.fn(),
      create: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
      importTemplates: vi.fn(),
    };
    const outlet = document.createElement('main');
    document.body.append(outlet);
    renderModules(outlet, {
      kind: 'ready',
      view: { ...view, templates: { promessa: 'Esempio [user1]/promessa.docx' } },
      actions,
    });
    q<HTMLButtonElement>('[aria-label^="Prepara"]').click();
    await settle();
    expect(q<HTMLSelectElement>('#modulo-modello').value).toBe('');
    expect(q('.payable-panel').textContent).toContain(
      'Il modello usato l’ultima volta (Esempio [user1]/promessa.docx) non è nella cartella Modelli: scegline un altro, oppure mettine uno nella cartella Modelli o copialo con «Importa modelli».',
    );
    const button = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Importa modelli',
    );
    // In the bar of the tab, with the line on where templates are looked for in sight (R542).
    expect(button?.closest('.condo-bar')?.textContent).toContain(
      'I modelli Word si cercano solo nella cartella Modelli.',
    );
    expect(infoText(document.body, 'Informazioni su Moduli')).not.toContain('cartella Modelli.');
    button?.click();
    expect(actions.importTemplates).toHaveBeenCalledTimes(1);
    document.body.replaceChildren();
    ready({ filled: [], asked: [], note: false });
    expect([...document.querySelectorAll('button')].map((b) => b.textContent)).not.toContain(
      'Importa modelli',
    );
  });
  it('wants the note when the advance is typed, and says when the folder cannot be read', async () => {
    const actions = ready({ filled: [], asked: ['acconto_spese_mensile'], note: true });
    await open();
    expect(actions.toast).toHaveBeenCalledWith('Modello letto: 2 dati da scrivere.');
    q<HTMLInputElement>('#modulo-acconto_spese_mensile').value = '50,00';
    submit();
    expect(actions.create).not.toHaveBeenCalled();
    document.body.replaceChildren();
    const other = ready(
      { filled: [], asked: [], note: false },
      { templates: () => Promise.reject(new Error()) },
    );
    q<HTMLButtonElement>('[aria-label^="Prepara"]').click();
    await settle();
    expect(other.toast).toHaveBeenCalledWith(expect.stringContaining('leggere la cartella'));
    expect(document.activeElement).toBe(q('[aria-label^="Prepara"]'));
  });
  it('gives the keyboard back to the form just made', () => {
    const outlet = document.createElement('main');
    document.body.append(outlet);
    renderModules(outlet, {
      kind: 'ready',
      view,
      actions: {} as ModulesActions,
      focus: 'subentro',
    });
    expect(document.activeElement?.getAttribute('aria-label')).toContain('Subentro');
    // Where the file goes is in the «i» of the tab, first on the page (R542).
    expect(outlet.firstElementChild?.querySelector('.info-button')).not.toBeNull();
    expect(infoText(outlet, 'Informazioni su Moduli')).toBe(
      'Il file va nella cartella dell’inquilino, Contratti/<annualità>/Inquilini/<nome>; il contratto in Contratti/<annualità>/Contratto. Solo Word: il PDF si fa da lì.',
    );
    expect(outlet.querySelector('.page-note')).toBeNull();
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
    // «Annulla» stays on while the template is read (R600, R601).
    q<HTMLButtonElement>('.review-actions .btn-secondary').click();
    answer({ ok: true, needs: { filled: [], asked: [], note: false } });
    await settle();
    expect(document.querySelector('.payable-panel')).toBeNull();
  });
  it('opens the last form asked for, also when the one before is read after it', async () => {
    const answers: ((v: string[]) => void)[] = [];
    ready(
      { filled: [], asked: [], note: false },
      { templates: () => new Promise((done) => answers.push(done)) },
    );
    const buttons = document.querySelectorAll<HTMLButtonElement>('[aria-label^="Prepara"]');
    buttons[0]?.click();
    buttons[1]?.click();
    answers[1]?.(['M/a.docx']);
    await settle();
    const title = q('.payable-panel h2').textContent;
    answers[0]?.(['M/a.docx']);
    await settle();
    expect(q('.payable-panel h2').textContent).toBe(title);
    expect(title).toContain(view.forms[1]?.title);
  });
  it('without a tenant offers nothing to prepare', () => {
    const outlet = document.createElement('main');
    const data = demoModules(FLAT);
    if (data.status !== 'loaded') throw new Error();
    renderModules(outlet, { kind: 'ready', view: data.view, actions: {} as ModulesActions });
    expect(outlet.querySelector('button:not(.info-button)')).toBeNull();
    expect(outlet.textContent).toContain('almeno un inquilino');
    // The «i» of the tab is there in every state (audit L3).
    expect(outlet.querySelector('.condo-bar .info-button')).not.toBeNull();
    expect(fieldLabel('canone_massimo')).toBe('Canone massimo');
  });
});
