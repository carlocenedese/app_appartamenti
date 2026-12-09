import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { billTitle, debitText, renderBills } from '../src/bills';
import type { BillRow, BillsList } from '../src/bills-data';
import type { BillsState } from '../src/bills';
import type { RentFolderActions } from '../src/rent-folder';

const c = (n: number) => n as Cents;
const ym = (m: string) => m as YearMonth;
const d = (s: string) => s as ISODate;

const row = (over: Partial<BillRow>): BillRow => ({
  itemType: 'bill',
  id: 'b',
  category: 'elettricita',
  supplier: 'Fornitore Luce',
  from: ym('2026-10'),
  to: ym('2026-11'),
  amount: c(14280),
  debitDates: [],
  state: 'waiting',
  ...over,
});

const list = (): BillsList => ({
  label: '2026-27',
  from: ym('2026-10'),
  to: ym('2027-09'),
  rows: [
    row({ id: 'b1', number: '2026/97120', dueDate: d('2026-12-10') }),
    row({
      id: 'b2',
      category: 'internet',
      supplier: 'Fornitore Rete',
      amount: c(2790),
      debited: c(2990),
      debitDates: [d('2026-11-12')],
      state: 'different',
    }),
    row({
      id: 'i1',
      itemType: 'instalment',
      category: 'tari',
      supplier: undefined,
      instalment: { index: 3, count: 3, esercizio: '2026' },
      from: ym('2026-09'),
      to: ym('2026-12'),
      amount: c(10104),
      debitDates: [d('2026-11-16')],
      state: 'paid',
    }),
    row({
      id: 'b4',
      category: 'altro',
      supplier: 'Fornitore Altro',
      amount: c(-500),
      state: 'excluded',
      dueDate: d('2026-10-20'),
    }),
  ],
  total: { amount: c(27174), count: 3 },
  counted: { amount: c(12894), count: 2 },
  waiting: { amount: c(14280), count: 1 },
});

/** The row at `i`, or a failure of the test. */
const at = (rows: readonly BillRow[], i: number): BillRow => {
  const found = rows[i];
  if (found === undefined) throw new Error(String(i));
  return found;
};

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('words of a row', () => {
  it('names a bill by supplier and number, an instalment by kind, position and year', () => {
    expect(billTitle(row({ number: 'N1' }))).toBe('Fornitore Luce · N. N1');
    expect(billTitle(row({}))).toBe('Fornitore Luce');
    expect(billTitle(at(list().rows, 2))).toBe('TARI · avviso 3/3 2026');
    expect(
      billTitle(
        row({ category: 'condominio', instalment: { index: 1, count: 3, esercizio: '2026-27' } }),
      ),
    ).toBe('Condominio · rata 1/3 2026-27');
  });

  it('says when it was debited, and how much when different, else when it is due', () => {
    const rows = list().rows;
    expect(debitText(at(rows, 0))).toBe('Scade il 10/12/2026');
    expect(debitText(at(rows, 1))).toBe('Addebito 12/11/2026 di € 29,90');
    expect(debitText(at(rows, 2))).toBe('Addebito 16/11/2026');
    expect(debitText(at(rows, 3))).toBe('');
    expect(debitText(row({ debitDates: [d('2026-10-10'), d('2026-11-10')], state: 'paid' }))).toBe(
      'Addebito 10/10/2026 e 10/11/2026',
    );
  });
});

describe('renderBills', () => {
  it('shows the period, the box and a row for each item with its named sign', () => {
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    expect(texts('.period-chip')).toEqual(['Annualità 2026-27']);
    expect(texts('.rent-box .figure-value')).toEqual(['€ 271,74', '€ 128,94', '€ 142,80']);
    expect(texts('.rent-box .figure-label')).toEqual([
      "Bollette dell'annualità",
      '3 voci da ottobre',
      'Contano nel conguaglio',
      "pagate e trovate nell'estratto conto",
      'In attesa di pagamento',
      "1 voce: fuori dal conguaglio finché non c'è l'addebito",
    ]);
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(4);
    expect(rows[0]?.querySelector('.bill-category')?.getAttribute('aria-label')).toBe('Luce');
    expect(texts('tbody .list-detail')[0]).toBe('ottobre–novembre 2026');
    expect(
      rows.map((r) => r.querySelector('.state [role=img]')?.getAttribute('aria-label')),
    ).toEqual(['In attesa di pagamento', 'Importo diverso', 'Pagata', 'Fuori conguaglio']);
    // Other than expected: the half disc, as everywhere (signs.ts).
    expect(rows[1]?.querySelector('.state [role=img]')?.className).toBe('sign sign-partial');
    expect(rows[3]?.querySelector('.amount.negative')?.textContent).toBe('- € 5,00');
    expect(texts('.bills-filters > .muted')).toEqual(['4 bollette']);
    expect(outlet.querySelector('#bills-legend')?.textContent).toContain('Fuori conguaglio');
    expect(
      [...outlet.querySelectorAll('#bills-legend .legend-item')].map((i) => i.textContent),
    ).toEqual([
      'Pagata',
      'In attesa di pagamento',
      'Importo diverso',
      'Da verificare · Da controllare',
      '—Fuori conguaglio',
    ]);
    // One shape, one entry (signs.ts).
    const shapes = [...outlet.querySelectorAll('#bills-legend .legend-item > *:first-child')].map(
      (s) => s.className,
    );
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it('filters by kind and by state, and says when nothing is left', () => {
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    const [kind, state] = [...outlet.querySelectorAll('select')];
    if (kind === undefined || state === undefined) throw new Error('no filters');
    expect([...kind.options].map((o) => o.text)).toEqual([
      'Tipologia: tutte (4)',
      'Luce (1)',
      'Internet (1)',
      'Altro (1)',
      'TARI (1)',
    ]);
    expect([...state.options].map((o) => o.text)).toEqual([
      'Stato: tutti',
      'Pagata',
      'In attesa di pagamento',
      'Importo diverso',
      'Fuori conguaglio',
    ]);
    kind.value = 'internet';
    kind.dispatchEvent(new Event('change'));
    expect(outlet.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(texts('.bills-filters > .muted')).toEqual(['1 bolletta']);
    state.value = 'paid';
    state.dispatchEvent(new Event('change'));
    expect(outlet.querySelector<HTMLElement>('.table-wrap')?.hidden).toBe(true);
    expect(outlet.querySelector('p.muted:not([hidden])')?.textContent).toBe(
      'Nessuna bolletta con questi filtri.',
    );
  });

  it('names the whole contract and leaves out the earlier years in the note', () => {
    renderBills(outlet, { kind: 'ready', list: { ...list(), label: '2024-29' }, annual: false });
    expect(texts('.period-chip')).toEqual(['Contratto 2024-29']);
    expect(texts('.rent-box .figure-label').slice(0, 2)).toEqual([
      'Bollette del periodo',
      '3 voci da ottobre 2026',
    ]);
    expect(texts('.page-note')).toEqual(['Ordinate dalla più recente.']);
  });

  it('lets a past annualità be chosen when there is more than one (plan 87, addendum)', () => {
    const onPeriod = vi.fn();
    const periods = [
      { label: '2026-27', from: ym('2026-10'), to: ym('2027-09'), settlement: 'annuale' as const },
      { label: '2025-26', from: ym('2025-10'), to: ym('2026-09'), settlement: 'annuale' as const },
    ];
    renderBills(outlet, { kind: 'ready', list: list(), annual: true, periods, onPeriod });
    expect(outlet.querySelector('.period-chip')).toBeNull();
    const choice = outlet.querySelector<HTMLSelectElement>('select[aria-label="Periodo"]');
    expect(choice?.value).toBe('2026-27');
    expect([...(choice?.options ?? [])].map((o) => o.text)).toEqual([
      'Annualità 2026-27',
      'Annualità 2025-26',
    ]);
    expect(texts('.page-note')).toEqual([
      'Ordinate dalla più recente. Le annualità precedenti si scelgono nel periodo.',
    ]);
    if (choice !== null) {
      choice.value = '2025-26';
      choice.dispatchEvent(new Event('change'));
    }
    expect(onPeriod).toHaveBeenCalledWith('2025-26');
    renderBills(outlet, {
      kind: 'ready',
      list: { ...list(), rows: [] },
      annual: true,
      periods,
      onPeriod,
    });
    expect(texts('p.muted')).toEqual([
      'Nessuna bolletta nel periodo 2026-27. Quelle dei periodi passati si scelgono nel periodo.',
    ]);
  });

  it('shows loading, the error with Riprova, an empty period and each state without a list', () => {
    renderBills(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    const onRetry = vi.fn();
    renderBills(outlet, { kind: 'error', reason: 'inconsistent', onRetry });
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
    renderBills(outlet, { kind: 'ready', list: { ...list(), rows: [] }, annual: true });
    expect(texts('p.muted')).toEqual([
      'Nessuna bolletta nel periodo 2026-27. Quelle dei periodi passati sono nella scheda «Storico».',
    ]);
    renderBills(outlet, { kind: 'no-period' });
    expect(texts('p.muted')[0]).toContain('Nessun periodo di conguaglio in corso');
    renderBills(outlet, { kind: 'not-computable' });
    expect(texts('p.muted')[0]).toContain('non si può calcolare');
    renderBills(outlet, { kind: 'missing' });
    expect(texts('p.muted')).toEqual(['Questo appartamento non è nel gruppo.']);
  });

  it('opens the Da_smistare folder in every state but loading and error (plan 79)', () => {
    const openInbox = vi.fn();
    const button = () =>
      [...outlet.querySelectorAll('button')].find(
        (b) => b.textContent === 'Apri la cartella Da_smistare',
      );
    const states: BillsState[] = [
      { kind: 'ready', list: list(), annual: true },
      { kind: 'ready', list: { ...list(), rows: [] }, annual: true },
      { kind: 'no-period' },
      { kind: 'not-computable' },
    ];
    for (const state of states) {
      renderBills(outlet, state, undefined, openInbox);
      expect(button(), state.kind).toBeDefined();
    }
    button()?.click();
    expect(openInbox).toHaveBeenCalledOnce();
    renderBills(outlet, { kind: 'loading' }, undefined, openInbox);
    expect(button()).toBeUndefined();
    renderBills(
      outlet,
      { kind: 'error', reason: 'failed', onRetry: vi.fn() },
      undefined,
      openInbox,
    );
    expect(button()).toBeUndefined();
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    expect(button()).toBeUndefined();
  });

  it('opens the PDF of a bill with «Documento», only with the action (plan 80)', () => {
    const document = { path: 'Casa/Bollette/b1.pdf', fileHash: 'h1' };
    const withDoc = {
      ...list(),
      rows: list().rows.map((r) => (r.id === 'b1' ? { ...r, document } : r)),
    };
    renderBills(outlet, { kind: 'ready', list: withDoc, annual: true });
    expect(outlet.querySelectorAll('button[aria-label^="Documento"]')).toHaveLength(0);
    const open = vi.fn();
    renderBills(outlet, { kind: 'ready', list: withDoc, annual: true }, undefined, undefined, open);
    const buttons = [
      ...outlet.querySelectorAll<HTMLButtonElement>('button[aria-label^="Documento"]'),
    ];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Documento: Fornitore Luce · N. 2026/97120',
    ]);
    buttons[0]?.click();
    expect(open).toHaveBeenCalledWith(document);
  });

  it('plan 88: a closed period turns «Collega il PDF» off, with the line to «Conguaglio»', () => {
    const closed: BillsList = {
      ...list(),
      closed: true,
      rows: list().rows.map((r) =>
        r.id === 'b1'
          ? { ...r, linkable: true as const, locked: '2026-27' }
          : r.id === 'b2'
            ? { ...r, linkable: true as const }
            : r,
      ),
    };
    const add = { panel: () => document.createElement('section'), link: vi.fn() };
    const href = (label: string) => `#/appartamenti/a1/conguaglio/${label}`;
    renderBills(
      outlet,
      { kind: 'ready', list: closed, annual: true, conguaglioHref: href },
      undefined,
      undefined,
      undefined,
      add,
    );
    expect(texts('.bills-closed-note')).toEqual([
      'Periodo chiuso: per cambiarlo riaprilo dal Conguaglio.',
    ]);
    expect(outlet.querySelector('.bills-closed-note a')?.getAttribute('href')).toBe(
      '#/appartamenti/a1/conguaglio/2026-27',
    );
    // Review M2, M3: off for the bill the closing counted, reachable and said; on for a late one.
    const [link, late] = outlet.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="Collega il PDF"]',
    );
    expect(link?.disabled).toBe(false);
    expect(link?.getAttribute('aria-disabled')).toBe('true');
    expect(link?.getAttribute('aria-describedby')).toBe('periodo-chiuso-2026-27');
    expect(outlet.querySelector('#periodo-chiuso-2026-27')?.textContent).toBe(
      'Periodo chiuso: per cambiarlo riaprilo dal Conguaglio.',
    );
    link?.click();
    expect(add.link).not.toHaveBeenCalled();
    expect(late?.getAttribute('aria-disabled')).toBeNull();
    late?.click();
    expect(add.link).toHaveBeenCalledOnce();
    // A new late bill is still added (answer 1): «Aggiungi bolletta» stays.
    expect(texts('button')).toContain('Aggiungi bolletta');
    // An open period: on, no line.
    renderBills(
      outlet,
      {
        kind: 'ready',
        list: {
          ...closed,
          closed: undefined,
          rows: list().rows.map((r) => ({ ...r, linkable: true as const })),
        },
        annual: true,
      },
      undefined,
      undefined,
      undefined,
      add,
    );
    expect(outlet.querySelector('.bills-closed-note')).toBeNull();
    expect(
      outlet
        .querySelector<HTMLButtonElement>('button[aria-label^="Collega il PDF"]')
        ?.getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('review M2: a bill a cavallo counted by another closed period is off, with its own line', () => {
    const shown: BillsList = {
      ...list(),
      rows: list().rows.map((r) =>
        r.id === 'b1' ? { ...r, linkable: true as const, locked: '2025-26' } : r,
      ),
    };
    const href = (label: string) => `#/appartamenti/a1/conguaglio/${label}`;
    renderBills(
      outlet,
      { kind: 'ready', list: shown, annual: true, conguaglioHref: href },
      undefined,
      undefined,
      undefined,
      { panel: () => document.createElement('section'), link: vi.fn() },
    );
    expect(texts('.bills-closed-note')).toEqual([
      'Il conguaglio 2025-26 è chiuso: per cambiare quello che contava riaprilo dal Conguaglio 2025-26.',
    ]);
    expect(outlet.querySelector('.bills-closed-note a')?.getAttribute('href')).toBe(
      '#/appartamenti/a1/conguaglio/2025-26',
    );
    expect(
      outlet
        .querySelector('button[aria-label^="Collega il PDF"]')
        ?.getAttribute('aria-describedby'),
    ).toBe('periodo-chiuso-2025-26');
  });

  it('plan 88: a bill just added to a closed period links to that «Conguaglio»', () => {
    const href = (label: string) => `#/appartamenti/a1/conguaglio/${label}`;
    renderBills(outlet, {
      kind: 'ready',
      list: list(),
      annual: true,
      conguaglioHref: href,
      late: ['2025-26'],
    });
    expect(texts('.bills-closed-note')).toEqual([
      'Il conguaglio 2025-26 è chiuso: la bolletta aggiunta conta nel suo conguaglio supplementare. Per riaprirlo: Conguaglio 2025-26.',
    ]);
    expect(outlet.querySelector('.bills-closed-note a')?.getAttribute('href')).toBe(
      '#/appartamenti/a1/conguaglio/2025-26',
    );
  });

  it('plan 88: a bill a cavallo says so, with its share of the period when counted', () => {
    const crossing: BillsList = {
      ...list(),
      rows: [
        row({ id: 'b1', crossing: { inPeriod: c(4500) }, state: 'paid' }),
        row({ id: 'b2', crossing: {} }),
      ],
    };
    renderBills(outlet, { kind: 'ready', list: crossing, annual: true });
    expect(texts('.bill-crossing')).toEqual([
      'A cavallo: € 45,00 in questo periodo',
      'A cavallo con un altro periodo',
    ]);
  });

  describe('«Cartella delle bollette» (plan 78)', () => {
    const actions = (over: Partial<RentFolderActions> = {}): RentFolderActions => ({
      choices: () => Promise.resolve(['03.Bollette', 'Esempio/03.Bollette']),
      choose: () => Promise.resolve({ ok: true, text: 'ok' }),
      toast: vi.fn(),
      reload: vi.fn(),
      ...over,
    });

    it('comes first in every state but loading, as a chooser when none is chosen', async () => {
      renderBills(outlet, { kind: 'no-period' }, actions());
      const first = outlet.firstElementChild;
      expect(first?.classList.contains('rent-folder')).toBe(true);
      expect(texts('label')).toEqual(['Cartella delle bollette']);
      expect(texts('.rent-folder p.muted')[0]).toContain('Robin mette lì le bollette');
      expect(outlet.children[1]?.textContent).toContain('Nessun periodo di conguaglio in corso');
      await Promise.resolve();
      await Promise.resolve();
      expect(texts('.rent-folder option')).toEqual(['03.Bollette', 'Esempio/03.Bollette']);
      renderBills(outlet, { kind: 'loading' }, actions());
      expect(outlet.querySelector('.rent-folder')).toBeNull();
      renderBills(outlet, { kind: 'error', reason: 'failed', onRetry: vi.fn() }, actions());
      expect(outlet.firstElementChild?.classList.contains('rent-folder')).toBe(true);
    });

    it('says the folder chosen, with Cambia', () => {
      renderBills(
        outlet,
        { kind: 'ready', list: list(), annual: true },
        actions({ current: 'Esempio/03.Bollette' }),
      );
      expect(outlet.firstElementChild?.textContent).toBe(
        'Cartella delle bollette: Esempio/03.Bollette. Cambia',
      );
    });

    it('offers another when the folder chosen is gone', async () => {
      renderBills(
        outlet,
        { kind: 'ready', list: list(), annual: true },
        actions({ current: 'X', missing: true }),
      );
      const box = outlet.firstElementChild;
      expect(box?.querySelector('p')?.textContent).toBe(
        'La cartella scelta, X, non c’è più: scegline un’altra.',
      );
      expect(box?.querySelector('p code')?.textContent).toBe('X');
      expect(box?.querySelector('select')).not.toBeNull();
      await Promise.resolve();
      await Promise.resolve();
      expect(texts('.rent-folder option')).toEqual(['03.Bollette', 'Esempio/03.Bollette']);
    });

    it('opens the folder chosen with «Apri», only when it is there (plan 79)', () => {
      const open = vi.fn();
      renderBills(
        outlet,
        { kind: 'ready', list: list(), annual: true },
        actions({ current: 'Esempio/03.Bollette', open }),
      );
      expect(outlet.firstElementChild?.textContent).toBe(
        'Cartella delle bollette: Esempio/03.Bollette. Apri Cambia',
      );
      const apri = [...outlet.querySelectorAll('button')].find((b) => b.textContent === 'Apri');
      apri?.click();
      expect(open).toHaveBeenCalledOnce();
      renderBills(
        outlet,
        { kind: 'ready', list: list(), annual: true },
        actions({ current: 'X', missing: true, open }),
      );
      expect(texts('button')).not.toContain('Apri');
    });

    it('is not there without actions, as before', () => {
      renderBills(outlet, { kind: 'ready', list: list(), annual: true });
      expect(outlet.querySelector('.rent-folder')).toBeNull();
    });

    it('says there are no bills folders', async () => {
      renderBills(outlet, { kind: 'missing' }, actions({ choices: () => Promise.resolve([]) }));
      await Promise.resolve();
      await Promise.resolve();
      expect(texts('option')).toEqual(['Nessuna cartella con «Bollette» nel nome']);
    });
  });
});
