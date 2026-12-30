import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ContactSchema,
  cents,
  closePeriod,
  recordPath,
  recordSchemas,
  saveCondoInstalment,
  saveContact,
} from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { renderCondo } from '../src/condo';
import type { CondoActions } from '../src/condo';
import {
  addCondoDocument,
  addCondoRate,
  GONE_SUPPLIER,
  loadCondoPage,
  removeSupplier,
  saveSupplier,
  setAutoRegister,
} from '../src/condo-data';
import type { CondoView, NewCondoRate } from '../src/condo-data';
import { DEMO_TODAY, demoCondo } from '../src/demo-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { openTrialFolder } from '../src/trial-folder';
import { infoText } from './helpers/info';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;

async function trial() {
  const folder = await openTrialFolder();
  const io = {
    store: folder.store,
    profileId: folder.userId,
    clock: folder.clock,
    newId: folder.newId,
  };
  const view = async (esercizio?: string): Promise<CondoView> => {
    const data = await loadCondoPage(folder.store, {
      apartmentId: FLAT,
      today,
      ...(esercizio === undefined ? {} : { esercizio }),
    });
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.view;
  };
  return { io, view, folder };
}
const rate = (over: Partial<NewCondoRate> = {}): NewCondoRate => ({
  apartmentId: FLAT,
  esercizio: '2027-28',
  rateIndex: 1,
  rateCount: 3,
  dueDate: '2027-10-10' as ISODate,
  rata: cents(41333),
  quotaProprieta: cents(28000),
  conguaglioPrec: cents(-4800),
  extraordinary: false,
  ...over,
});

describe('loadCondoPage', () => {
  it('reads the fiscal year of today with its document, rates and administrator', async () => {
    const { view } = await trial();
    const v = await view();
    expect([v.esercizio, v.range]).toEqual(['2026-27', { from: '2026-10-01', to: '2027-09-30' }]);
    // The tenants' share from the lines, the rest of the owners.
    expect(v.document).toMatchObject({ total: 108600, tenants: 84300, owner: 24300 });
    expect(v.rates.map((r) => [r.index, r.status])).toEqual([
      [1, 'pagata'],
      // No statement for their months yet, and not due yet (answer 16 of R453).
      [2, 'in-programma'],
      [3, 'in-programma'],
    ]);
    expect(v.totals.expected).toBe(108600);
    expect(v.administrators.map((a) => a.name)).toEqual(['Studio Ferri']);
  });

  it('says which apartment is not there and which folder cannot be read', async () => {
    const { io } = await trial();
    expect(await loadCondoPage(io.store, { apartmentId: 'no', today })).toEqual({
      status: 'missing',
    });
    await io.store.writeJsonAtomic('_app/dati/instalment/rotto.json', { id: 'rotto' });
    expect((await loadCondoPage(io.store, { apartmentId: FLAT, today })).status).not.toBe('loaded');
  });
});

describe('the writes', () => {
  it('adds a document, shows the difference, never writes over it, and is undone', async () => {
    const { io, view } = await trial();
    const doc = {
      apartmentId: FLAT,
      esercizio: '2026-27',
      kind: 'consuntivo',
      total: cents(110000),
    } as const;
    expect((await addCondoDocument(io, doc)).ok).toBe(true);
    const v = await view();
    expect([v.hasConsuntivo, v.document?.owner, v.difference?.difference]).toEqual([
      true,
      undefined,
      1400,
    ]);
    const again = await addCondoDocument(io, { ...doc, total: cents(1) });
    expect(again.ok).toBe(false);
    expect(again.text).toContain('c’è già');
    const [op] = await recentOperations(io.store);
    expect(op?.undoable).toBe(true);
    expect(await undoAutomatic(io.store, op?.id ?? '', io)).toBe('undone-record');
    expect((await view()).hasConsuntivo).toBe(false);
  });

  it('adds an instalment with its months, its signed settlement and its owner share', async () => {
    const { io, view } = await trial();
    expect(await addCondoRate(io, rate())).toEqual({
      ok: true,
      text: 'Rata aggiunta. Si annulla da Cronologia.',
    });
    const v = await view('2027-28');
    expect(v.rates).toMatchObject([
      { from: '2027-10', to: '2028-01', previous: -4800, expected: 36533, owner: 9334 },
    ]);
    expect((await addCondoRate(io, rate())).ok).toBe(false);
    expect((await addCondoRate(io, rate({ extraordinary: true }))).ok).toBe(true);
    expect((await addCondoRate(io, rate({ rata: cents(0) }))).ok).toBe(true);
    const differs = await addCondoRate(io, rate({ rateIndex: 2, quotaProprieta: cents(1) }));
    expect(differs.text).toContain('non si calcola');
  });

  it('refuses another form of fiscal year and an instalment without a start', async () => {
    const { io } = await trial();
    const other = await addCondoDocument(io, {
      apartmentId: FLAT,
      esercizio: '2028',
      kind: 'preventivo',
      total: cents(1),
    });
    expect(other.text).toContain('nello stesso modo');
    expect((await addCondoRate(io, rate({ esercizio: '2028' }))).text).toContain(
      'nello stesso modo',
    );
    expect((await addCondoRate(io, rate({ apartmentId: 'no' }))).text).toContain('non è più');
  });
});

describe('what cannot be right is refused', () => {
  it('a share above the total, a rate of nothing, an owner share above the rate', async () => {
    const { io } = await trial();
    const doc = { apartmentId: FLAT, esercizio: '2025-26', kind: 'preventivo' } as const;
    const over = await addCondoDocument(io, { ...doc, total: cents(100), tenants: cents(101) });
    expect(over.text).toContain('non può superare');
    const none = await addCondoRate(io, rate({ rata: cents(0), conguaglioPrec: cents(0) }));
    expect(none.text).toContain('fanno zero');
    const owner = await addCondoRate(io, rate({ quotaProprieta: cents(3 * 41333 + 3) }));
    expect(owner.text).toContain('supera l’importo');
    // A negative ordinary instalment is refused as before, with words of its own.
    for (const quotaProprieta of [cents(0), cents(2400)]) {
      const negative = await addCondoRate(io, rate({ rata: cents(-3000), quotaProprieta }));
      expect(negative).toEqual({
        ok: false,
        text: 'Una rata ordinaria non può avere un importo negativo: scrivi un importo, anche 0,00.',
      });
    }
  });

  it('a document of another form than the instalments', async () => {
    const { io } = await trial();
    // This apartment has instalments only.
    const doc = { apartmentId: 'demo-2', esercizio: '2026', kind: 'preventivo' } as const;
    expect((await addCondoDocument(io, { ...doc, total: cents(1) })).text).toContain('stesso modo');
  });

  it('the undo of a correction of an instalment', async () => {
    const { io } = await trial();
    await addCondoRate(io, rate());
    const save = (rata: number) =>
      saveCondoInstalment(
        io.store,
        {
          id: 'r-fix',
          apartmentId: FLAT,
          esercizio: '2027-28',
          rateIndex: 2,
          rateCount: 3,
          dueDate: '2028-02-10' as ISODate,
          rata: cents(rata),
          quotaProprieta: cents(28000),
          conguaglioPrec: cents(0),
        },
        io.profileId,
        io.clock,
        io.newId,
      );
    await save(100000);
    await save(90000);
    const [correction, made] = await recentOperations(io.store);
    // The first one is refused by the core (changed since), the second here.
    expect([correction?.undoable, made?.summary]).toEqual([false, 'Rata del condominio salvata.']);
    expect(await undoAutomatic(io.store, correction?.id ?? '', io)).toBe('refused-record');
  });
});

describe('renderCondo', () => {
  let outlet: HTMLElement;
  beforeEach(() => {
    outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
  });
  const demo = (): CondoView => {
    const data = demoCondo(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.view;
  };
  const actions = () => ({
    addDocument: vi.fn<CondoActions['addDocument']>(() =>
      Promise.resolve({ ok: true, text: 'fatto' }),
    ),
    addRate: vi.fn<CondoActions['addRate']>(() => Promise.resolve({ ok: true, text: 'fatto' })),
    toast: vi.fn(),
    reload: vi.fn(),
    refresh: vi.fn(),
    autoRegister: vi.fn<CondoActions['autoRegister']>(() =>
      Promise.resolve({ ok: true, text: 'fatto', undo: ['op-1'] }),
    ),
    saveSupplier: vi.fn<CondoActions['saveSupplier']>(() =>
      Promise.resolve({ ok: true, text: 'fatto' }),
    ),
    removeSupplier: vi.fn<CondoActions['removeSupplier']>(() =>
      Promise.resolve({ ok: true, text: 'tolto', undo: ['op-2'] }),
    ),
  });
  const show = (view: CondoView, writable?: boolean) => {
    const a = actions();
    renderCondo(outlet, {
      kind: 'ready',
      view,
      actions: a,
      ...(writable === undefined ? {} : { writable }),
    });
    return a;
  };
  const press = (label: string): void => {
    const all = [...outlet.querySelectorAll('button')].filter((b) => b.textContent === label);
    const last = all.at(-1);
    if (last === undefined) throw new Error(label);
    last.click();
  };
  const type = (id: string, value: string): void => {
    const node = outlet.querySelector<HTMLInputElement>(`#${id}`);
    if (node === null) throw new Error(id);
    node.value = value;
  };

  it('shows the figures, the rows and the total', () => {
    show(demo());
    const text = outlet.textContent ?? '';
    for (const t of ['€ 1.240,00', '€ 960,00', '€ 280,00', '€ 461,33', '€ 1.288,00']) {
      expect(text).toContain(t);
    }
    expect(outlet.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(text).toContain('Studio Ferri');
    expect(text).toContain('Non ancora arrivato');
    // The rule said once; what the card does not do in its «i» (audit L8).
    expect(text).toContain('Regola dell’appartamento per la differenza: agli inquilini.');
    expect(infoText(outlet, 'Informazioni su Consuntivo 2026-27')).toBe('Qui non si scrive nulla.');
    // When a rate counts is in the «i» beside the title of the rates (R542).
    expect(outlet.querySelector('.condo-heading p')).toBeNull();
    // C-L14: «Amministratore» and «Consuntivo» one under the other, on the page itself.
    expect(outlet.querySelector('.condo-cards')).toBeNull();
    expect(
      [...outlet.children]
        .filter((c) => c.matches('section.card'))
        .map((c) => c.querySelector('h3')?.firstChild?.textContent),
    ).toEqual(['Amministratore', 'Consuntivo 2026-27']);
    expect(
      infoText(
        outlet.querySelector('.condo-heading') ?? outlet,
        'Informazioni su Rate dell’esercizio',
      ),
    ).toBe('Una rata entra nel conguaglio quando l’addebito è nell’estratto conto.');
  });

  it('hides «di cui proprietà» and «Conguaglio» when no rate has one (16 Dec 2026)', () => {
    // The last one, «Stato», has its legend inside.
    const heads = () =>
      [...outlet.querySelectorAll('thead th')].map((th) => th.textContent).slice(0, -1);
    const widths = () =>
      [...outlet.querySelectorAll('tbody tr, tfoot tr')].map((tr) => tr.children.length);
    const view = demo();
    const rates = view.rates.map((r) => ({ ...r, owner: cents(0), previous: cents(0) }));
    const totals = { ...view.totals, owner: cents(0), previous: cents(0) };
    show({ ...view, rates, totals });
    expect(heads()).toEqual(['Rata', 'Scadenza', 'Importo rata', 'Addebito atteso']);
    expect(new Set(widths())).toEqual(new Set([5]));
    // One rate with a value: the column is there, the empty rows say «—».
    const one = rates.map((r, i) => (i === 0 ? { ...r, previous: cents(-4800) } : r));
    show({ ...view, rates: one, totals: { ...totals, previous: cents(-4800) } });
    expect(heads()).toEqual(['Rata', 'Scadenza', 'Importo rata', 'Conguaglio', 'Addebito atteso']);
    expect(new Set(widths())).toEqual(new Set([6]));
    expect(outlet.querySelectorAll('tbody tr')[1]?.children[3]?.textContent).toBe('—');
  });

  it('is empty without documents and rates, and says why no rate can be added', () => {
    const view = { ...demo(), esercizi: [], rates: [], canAddRate: false, administrators: [] };
    delete view.esercizio;
    delete view.document;
    delete view.range;
    show(view);
    expect(outlet.textContent).toContain('Non c’è ancora nessun documento');
    expect(outlet.textContent).toContain('serve il mese in cui comincia');
    // Right under the bar, where «Aggiungi rata» would be (audit L7).
    expect(outlet.querySelector('.condo-bar')?.nextElementSibling?.textContent).toContain(
      'serve il mese in cui comincia',
    );
    expect(outlet.textContent).toContain('Non è ancora nella rubrica');
    expect(outlet.querySelector('select')).toBeNull();
  });

  it('adds a document and goes to its year; a wrong year stops the write', async () => {
    const a = show(demo());
    press('Aggiungi documento');
    expect(
      infoText(
        outlet.querySelector('[role=dialog]') ?? outlet,
        'Informazioni su Aggiungi documento',
      ),
    ).toBe('Gli importi di un preventivo o di un consuntivo, come li scrive l’amministratore.');
    type('condo-tipo', 'consuntivo');
    type('condo-esercizio', '2026-28');
    type('condo-totale', '1.300,00');
    press('Aggiungi documento');
    expect(a.addDocument).not.toHaveBeenCalled();
    type('condo-esercizio', '2025-26');
    const form = outlet.querySelector('form');
    form?.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(a.reload).toHaveBeenCalledWith('2025-26'));
    expect(a.addDocument).toHaveBeenCalledWith({
      apartmentId: FLAT,
      kind: 'consuntivo',
      esercizio: '2025-26',
      total: 130000,
    });
  });

  it('adds an instalment, and refuses one past the number of the year', async () => {
    const a = show(demo());
    press('Aggiungi rata');
    expect(
      infoText(outlet.querySelector('[role=dialog]') ?? outlet, 'Informazioni su Aggiungi rata'),
    ).toBe('Una rata alla volta, come nel piano dell’amministratore.');
    type('condo-genere', 'ordinaria');
    type('condo-rate', '3');
    type('condo-rata', '4');
    type('condo-scadenza', '10/02/2027');
    type('condo-importo', '413,34');
    type('condo-proprieta', '0,00');
    type('condo-conguaglio', '-48,00');
    const submit = () =>
      outlet.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    submit();
    expect(a.addRate).not.toHaveBeenCalled();
    expect(outlet.textContent).toContain('oltre il numero di rate');
    // A negative amount stops at its field, before the action is asked.
    type('condo-rata', '3');
    type('condo-importo', '-30,00');
    submit();
    expect(a.addRate).not.toHaveBeenCalled();
    expect(outlet.textContent).toContain('Scrivi un importo, come 67,00; anche 0,00.');
    type('condo-importo', '413,34');
    submit();
    await vi.waitFor(() => expect(a.reload).toHaveBeenCalled());
    expect(a.addRate.mock.calls[0]?.[0]).toMatchObject({
      rateIndex: 3,
      rateCount: 3,
      rata: 41334,
      conguaglioPrec: -4800,
      extraordinary: false,
    });
  });

  it('chooses another year, and says the other states', () => {
    const a = show({ ...demo(), esercizi: ['2026-27', '2025-26'] });
    const pill = outlet.querySelector('select');
    if (pill === null) throw new Error('select');
    pill.value = '2025-26';
    pill.dispatchEvent(new Event('change'));
    expect(a.reload).toHaveBeenCalledWith('2025-26');
    renderCondo(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    renderCondo(outlet, { kind: 'missing' });
    expect(outlet.textContent).toContain('non è nel gruppo');
  });
});

describe('review I3: «Aggiungi rata» on a closed period (answer 7 of user1)', () => {
  it('stays on: the core accepts a new rate over closed months', async () => {
    const { io } = await trial();
    const closed = await closePeriod(
      io.store,
      { apartmentId: FLAT, periodLabel: '2025-26' },
      io.profileId,
      io.clock,
      io.newId,
    );
    expect(closed.status).toBe('closed');
    const added = await addCondoRate(
      io,
      rate({ esercizio: '2025-26', dueDate: '2025-10-10' as ISODate, extraordinary: true }),
    );
    expect(added).toEqual({ ok: true, text: 'Rata aggiunta. Si annulla da Cronologia.' });
  });
});

// R565: «Fornitori» at the bottom of the tab.
describe('the suppliers of the tab (R565)', () => {
  it('reads the utilities from the bills and the suppliers typed by hand', async () => {
    const { io, view } = await trial();
    const put = (id: string, over: object) =>
      io.store.writeJsonAtomic(
        recordPath('bill', id),
        recordSchemas.bill.parse({
          id,
          v: 1,
          rev: 1,
          apartmentId: FLAT,
          category: 'gas',
          supplier: 'Gasnova',
          periodStart: '2026-09-01',
          periodEnd: '2026-10-31',
          amount: 5000,
          includedInConguaglio: true,
          sharedWithTenants: true,
          ...over,
        }),
      );
    await put('b-1', { issueDate: '2026-11-12' });
    await put('b-2', { supplier: 'GASNOVA', issueDate: '2026-09-01' });
    await put('b-3', { category: 'acqua', supplier: 'Acque Chiare' });
    const v = await view();
    expect(v.utilities).toEqual([
      {
        supplier: 'Gasnova',
        category: 'gas',
        lastBill: '2026-11-12',
        profile: { id: 'prof-gas', status: 'bozza', autoRegister: false },
      },
      { supplier: 'Acque Chiare', category: 'acqua' },
    ]);
    expect(v.suppliers).toMatchObject([
      { id: 'forn-1', trade: 'idraulico', name: 'Idraulico Prova', others: [] },
    ]);
    expect(v.apartments.map((a) => a.id)).toEqual(['demo-1', 'demo-2', 'demo-3']);
  });

  it('a supplier profile that cannot be read leaves only «Utenze» short', async () => {
    const { io, view } = await trial();
    await io.store.writeJsonAtomic(recordPath('supplierProfile', 'rotto'), { id: 'rotto' });
    const v = await view();
    expect(v.utilitiesIncomplete).toBe(true);
    expect(v.rates).toHaveLength(3);
    expect(v.administrators.map((a) => a.name)).toEqual(['Studio Ferri']);
    expect(v.document).toBeDefined();
  });

  it('«Registra da solo» writes one operation, undone from the message', async () => {
    const { io, view } = await trial();
    const on = await setAutoRegister(io, 'prof-gas', true);
    expect(on).toMatchObject({ ok: true, text: 'Le bollette di Gasnova si registrano da sole.' });
    const [op] = await recentOperations(io.store);
    expect(on.ok && on.undo).toEqual([op?.id]);
    expect(op?.undoable).toBe(true);
    expect(op?.icon).toBe('bill-gas');
    // Already so: nothing written.
    expect((await setAutoRegister(io, 'prof-gas', true)).ok).toBe(true);
    expect((await recentOperations(io.store))[0]?.id).toBe(op?.id);
    expect(await undoAutomatic(io.store, op?.id ?? '', io)).toBe('undone-change');
    await view();
    expect((await setAutoRegister(io, 'no', true)).text).toContain('non c’è più');
  });

  it('undoes from Cronologia a supplier added, and one edited', async () => {
    const { io, view } = await trial();
    await saveSupplier(io, { trade: 'pulizie', name: 'Pulizie Prova', apartmentIds: [FLAT] });
    const [added] = await recentOperations(io.store);
    expect(await undoAutomatic(io.store, added?.id ?? '', io)).toBe('undone-new');
    expect((await view()).suppliers.map((s) => s.id)).toEqual(['forn-1']);
    await saveSupplier(io, {
      id: 'forn-1',
      trade: 'idraulico',
      name: 'Idraulico Nuovo',
      phone: '333 000 0009',
      apartmentIds: [FLAT],
    });
    const [edited] = await recentOperations(io.store);
    expect(edited?.undoable).toBe(true);
    expect(await undoAutomatic(io.store, edited?.id ?? '', io)).toBe('undone-change');
    expect((await view()).suppliers).toMatchObject([
      { id: 'forn-1', name: 'Idraulico Prova', phone: '333 000 0000' },
    ]);
  });

  it('adds, edits (keeping what the form does not show), removes and undoes a supplier', async () => {
    const { io, view } = await trial();
    const added = await saveSupplier(io, {
      trade: 'elettricista',
      name: 'Elettricista Prova',
      phone: '333 000 0001',
      apartmentIds: [FLAT, 'demo-2'],
    });
    expect(added).toMatchObject({ ok: true, text: 'Fornitore aggiunto.' });
    const v = await view();
    const made = v.suppliers.find((s) => s.trade === 'elettricista');
    expect(made?.others).toEqual(['Corte degli Olmi 2']);
    expect(made?.id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    const id = made?.id ?? '';
    const [saved] = await recentOperations(io.store);
    expect(saved?.summary).toBe('Salvato il fornitore Elettricista.');
    expect(saved?.icon).toBe('bill-condominium');
    expect(saved?.undoable).toBe(true);
    // A supply linked elsewhere (the rubrica) stays through «Modifica».
    const path = recordPath('contact', id);
    const raw = ContactSchema.parse(await io.store.readJson(path));
    await saveContact(io.store, { ...raw, categories: ['gas'] }, io.profileId, io.clock, io.newId);
    const edited = await saveSupplier(io, {
      id,
      trade: 'elettricista',
      name: 'Elettricista Nuovo',
      apartmentIds: [FLAT],
    });
    expect(edited).toMatchObject({ ok: true, text: 'Fornitore salvato.' });
    expect(await io.store.readJson(path)).toMatchObject({
      name: 'Elettricista Nuovo',
      categories: ['gas'],
    });
    expect((await io.store.readJson(path)) as object).not.toHaveProperty('phone');
    const removed = await removeSupplier(io, id);
    expect(removed).toMatchObject({ ok: true, text: 'Fornitore tolto.' });
    const [gone] = await recentOperations(io.store);
    expect([gone?.summary, gone?.undoable]).toEqual(['Tolto il fornitore Elettricista.', true]);
    expect((await view()).suppliers.map((s) => s.id)).toEqual(['forn-1']);
    expect((await removeSupplier(io, id)).text).toContain('non c’è più');
    expect(await undoAutomatic(io.store, gone?.id ?? '', io)).toBe('undone-removal');
    expect((await view()).suppliers.map((s) => s.name)).toEqual([
      'Idraulico Prova',
      'Elettricista Nuovo',
    ]);
    expect(
      (await saveSupplier(io, { id: 'no', trade: 'altro', name: 'x', apartmentIds: [FLAT] })).ok,
    ).toBe(false);
    expect(
      (await saveSupplier(io, { trade: 'altro', name: 'x', apartmentIds: ['demo-x'] })).text,
    ).toContain('non è più nel gruppo');
  });
});

describe('renderCondo: «Fornitori» (R565)', () => {
  let outlet: HTMLElement;
  beforeEach(() => {
    outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
  });
  const demo = (): CondoView => {
    const data = demoCondo(FLAT);
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.view;
  };
  const actions = () => ({
    addDocument: vi.fn<CondoActions['addDocument']>(),
    addRate: vi.fn<CondoActions['addRate']>(),
    toast: vi.fn(),
    reload: vi.fn(),
    refresh: vi.fn(),
    autoRegister: vi.fn<CondoActions['autoRegister']>(() =>
      Promise.resolve({ ok: true, text: 'fatto', undo: ['op-1'] }),
    ),
    saveSupplier: vi.fn<CondoActions['saveSupplier']>(() =>
      Promise.resolve({ ok: true, text: 'salvato', undo: ['op-3'] }),
    ),
    removeSupplier: vi.fn<CondoActions['removeSupplier']>(() =>
      Promise.resolve({ ok: true, text: 'tolto', undo: ['op-2'] }),
    ),
  });
  const show = (view: CondoView, writable?: boolean) => {
    const a = actions();
    renderCondo(outlet, {
      kind: 'ready',
      view,
      actions: a,
      ...(writable === undefined ? {} : { writable }),
    });
    return a;
  };
  const section = (): HTMLElement => {
    const node = outlet.querySelector<HTMLElement>('.condo-suppliers');
    if (node === null) throw new Error('section');
    return node;
  };
  const submit = () =>
    section()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
  const type = (id: string, value: string): void => {
    const node = outlet.querySelector<HTMLInputElement>(`#${id}`);
    if (node === null) throw new Error(id);
    node.value = value;
  };

  it('is the last part of the tab, with its two groups and their rows', () => {
    show(demo());
    expect(outlet.lastElementChild).toBe(section());
    expect(section().querySelector('h2')?.textContent).toBe('Fornitori');
    expect(
      [...section().querySelectorAll('button')].some(
        (b) => b.textContent === '+ Aggiungi fornitore',
      ),
    ).toBe(true);
    const text = section().textContent ?? '';
    for (const t of [
      'Utenze (dalle bollette)',
      'Elettra Energia · Luce',
      'Ultima bolletta 12/11/2026 · fidato',
      'Gasnova · Gas',
      'Ultima bolletta 20/10/2026 · da confermare una volta',
      'Acque Chiare · Acqua',
      'Manutenzione e altri contatti',
      'Idraulico · Idraulico Prova',
      '333 000 0000 · idraulico@example.com · anche Appartamento due',
    ]) {
      expect(text).toContain(t);
    }
    // The icons say nothing more than the words beside them.
    expect(section().querySelector('.bill-gas')?.getAttribute('aria-hidden')).toBe('true');
    const boxes = [...section().querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    // No profile, no «Registra da solo».
    expect(boxes.map((b) => b.checked)).toEqual([true, false]);
    expect(boxes[0]?.closest('label')?.textContent).toContain('Registra da solo');
    expect(boxes[1]?.getAttribute('aria-label')).toBe('Registra da solo: Gasnova · Gas');
    // R543: what it means is in the «i» beside it.
    expect(infoText(section(), 'Informazioni su Registra da solo')).toBe(
      'Vale per questo fornitore in tutti gli appartamenti. Spento: Robin chiede sempre conferma.',
    );
    expect(boxes[0]?.closest('label')?.title).toBe('');
    expect(section().textContent).not.toContain('Alcuni dati dei fornitori non si leggono');
    show({ ...demo(), utilitiesIncomplete: true });
    expect(section().textContent).toContain(
      'Alcuni dati dei fornitori non si leggono: qui può mancare un fornitore.',
    );
  });

  it('«Registra da solo» calls its action and says the outcome with «Annulla»', async () => {
    const a = show(demo());
    const box = section().querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1];
    if (box === undefined) throw new Error('box');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(a.autoRegister).toHaveBeenCalledWith('prof-gas', true);
    await vi.waitFor(() => expect(a.toast).toHaveBeenCalledWith('fatto', ['op-1']));
    expect(a.refresh).toHaveBeenCalled();
    expect(a.reload).not.toHaveBeenCalled();
  });

  it('a refused «Registra da solo» goes back as it was', async () => {
    const a = show(demo());
    a.autoRegister.mockResolvedValue({ ok: false, text: 'no' });
    const box = section().querySelector<HTMLInputElement>('input[type=checkbox]');
    if (box === null) throw new Error('box');
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(a.toast).toHaveBeenCalledWith('no', undefined));
    expect(box.checked).toBe(true);
    expect(box.disabled).toBe(false);
  });

  it('says when a group is empty', () => {
    show({ ...demo(), utilities: [], suppliers: [] });
    const text = section().textContent ?? '';
    expect(text).toContain('Ancora nessuna bolletta per questo appartamento.');
    expect(text).toContain(
      'Nessun contatto. Aggiungi l’idraulico o l’elettricista di fiducia con «+ Aggiungi fornitore».',
    );
  });

  it('adds a supplier: required fields, at least one apartment, this one ticked', async () => {
    const a = show(demo());
    const add = [...section().querySelectorAll('button')].find(
      (b) => b.textContent === '+ Aggiungi fornitore',
    );
    add?.click();
    const form = section().querySelector('form');
    expect(form?.textContent).toContain('Mestiere *');
    expect(form?.querySelector('legend')?.textContent).toBe('Appartamenti serviti *');
    expect(form?.textContent).toContain('Riservate ai proprietari: interventi, costi, orari.');
    const ticks = [...section().querySelectorAll<HTMLInputElement>('fieldset input')];
    expect(ticks.map((t) => t.checked)).toEqual([true, false]);
    submit();
    expect(a.saveSupplier).not.toHaveBeenCalled();
    expect(form?.textContent).toContain('Scegli il mestiere.');
    expect(form?.textContent).toContain('Scrivi il nome.');
    type('forn-mestiere', 'fabbro');
    type('forn-nome', ' Fabbro Prova ');
    type('forn-telefono', '333 000 0002');
    for (const t of ticks) t.checked = false;
    submit();
    expect(a.saveSupplier).not.toHaveBeenCalled();
    expect(form?.textContent).toContain('Scegli almeno un appartamento.');
    const group = section().querySelector('fieldset');
    expect(group?.getAttribute('aria-invalid')).toBe('true');
    const said = document.getElementById(group?.getAttribute('aria-describedby') ?? '');
    expect(said?.textContent).toBe('Scegli almeno un appartamento.');
    expect(document.activeElement).toBe(group);
    ticks[1]?.click();
    type('forn-note', 'Chiamare la mattina.');
    submit();
    await vi.waitFor(() => expect(a.refresh).toHaveBeenCalled());
    expect(a.saveSupplier).toHaveBeenCalledWith({
      trade: 'fabbro',
      name: 'Fabbro Prova',
      phone: '333 000 0002',
      notes: 'Chiamare la mattina.',
      apartmentIds: ['demo-2'],
    });
    expect(a.toast).toHaveBeenCalledWith('salvato', ['op-3']);
  });

  it('«⋯»: «Modifica» opens the form filled, «Togli» takes it away at once', async () => {
    const a = show(demo());
    const menu = section().querySelector<HTMLButtonElement>('.row-menu-button');
    expect(menu?.getAttribute('aria-label')).toBe('Azioni: Idraulico · Idraulico Prova');
    const item = (label: string) =>
      [...section().querySelectorAll<HTMLButtonElement>('.row-menu-item')].find(
        (b) => b.textContent === label,
      );
    // The icons of the same actions elsewhere (R601).
    expect(item('Modifica')?.querySelector('.icon-pencil')).not.toBeNull();
    expect(item('Togli')?.querySelector('.icon-trash')).not.toBeNull();
    menu?.click();
    item('Modifica')?.click();
    expect(outlet.querySelector<HTMLInputElement>('#forn-nome')?.value).toBe('Idraulico Prova');
    expect(outlet.querySelector<HTMLSelectElement>('#forn-mestiere')?.value).toBe('idraulico');
    const ticks = [...section().querySelectorAll<HTMLInputElement>('fieldset input')];
    expect(ticks.map((t) => t.checked)).toEqual([true, true]);
    type('forn-email', '');
    submit();
    await vi.waitFor(() => expect(a.saveSupplier).toHaveBeenCalled());
    expect(a.saveSupplier.mock.calls[0]?.[0]).toEqual({
      id: 'forn-1',
      trade: 'idraulico',
      name: 'Idraulico Prova',
      phone: '333 000 0000',
      apartmentIds: [FLAT, 'demo-2'],
    });
    const b = show(demo());
    section().querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    item('Togli')?.click();
    expect(b.removeSupplier).toHaveBeenCalledWith('forn-1');
    await vi.waitFor(() => expect(b.toast).toHaveBeenCalledWith('tolto', ['op-2']));
    expect(b.refresh).toHaveBeenCalled();
  });

  it('a supplier gone meanwhile: the tab is read again, for «Togli» and «Modifica»', async () => {
    const a = show(demo());
    const gone = { ok: false, text: GONE_SUPPLIER, gone: true } as const;
    a.removeSupplier.mockResolvedValue(gone);
    a.saveSupplier.mockResolvedValue(gone);
    const item = (label: string) =>
      [...section().querySelectorAll<HTMLButtonElement>('.row-menu-item')].find(
        (b) => b.textContent === label,
      );
    section().querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    item('Togli')?.click();
    await vi.waitFor(() => expect(a.toast).toHaveBeenCalledWith(GONE_SUPPLIER, undefined));
    expect(a.refresh).toHaveBeenCalledTimes(1);
    expect(GONE_SUPPLIER).not.toContain('ricarica');
    section().querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    item('Modifica')?.click();
    submit();
    await vi.waitFor(() => expect(a.refresh).toHaveBeenCalledTimes(2));
  });

  it('after a write of its own the keyboard goes back to its title', () => {
    renderCondo(outlet, { kind: 'ready', view: demo(), actions: actions(), focus: 'suppliers' });
    expect(document.activeElement).toBe(section().querySelector('h2'));
  });

  it('read-only: nothing to press, the boxes off', () => {
    show(demo(), false);
    const boxes = [...section().querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    expect(boxes.every((b) => b.disabled)).toBe(true);
    expect(section().querySelector('.row-menu')).toBeNull();
    const add = [...section().querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === '+ Aggiungi fornitore',
    );
    expect(add?.disabled).toBe(true);
  });
});
