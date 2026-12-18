import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cents, closePeriod, saveCondoInstalment } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { renderCondo } from '../src/condo';
import type { CondoActions } from '../src/condo';
import { addCondoDocument, addCondoRate, loadCondoPage } from '../src/condo-data';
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
  return { io, view };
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
  });
  const show = (view: CondoView) => {
    const a = actions();
    renderCondo(outlet, { kind: 'ready', view, actions: a });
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
    // When a rate counts is in the «i» beside the title of the rates (R542).
    expect(outlet.querySelector('.condo-heading p')).toBeNull();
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
    type('condo-rata', '3');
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
