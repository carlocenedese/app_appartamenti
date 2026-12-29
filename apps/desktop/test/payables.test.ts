import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate } from '@bollette/core';
import {
  dateField,
  payableSign,
  payableTitle,
  paymentText,
  renderPayables,
  yearField,
} from '../src/payables';
import type { PayableActions, PayablesState } from '../src/payables';
import type { F24View, ImuYearView, PayableRow } from '../src/payables-data';
import { infoText } from './helpers/info';

// Dates and amounts as plain strings and numbers: the brands are of the core.
const row = (over: Record<string, unknown>): PayableRow =>
  ({
    key: 'payable:scad-1',
    source: 'payable',
    id: 'scad-1',
    kind: 'registro',
    apartments: ['Vicolo del Pozzo 7'],
    taxpayers: ['Paolo'],
    shared: false,
    state: 'da-pagare',
    ...over,
  }) as PayableRow;

const ROWS: PayableRow[] = [
  row({ id: 'scad-1', state: 'in-ritardo', dueDate: '2026-10-30', expected: 6700 as Cents }),
  row({
    id: 'g/2026/2',
    source: 'imu',
    kind: 'imu',
    rate: { index: 2, count: 2, label: '2026' },
    imu: { apartmentIds: ['a1', 'a2'], year: '2026', group: 'g', index: 2 },
    apartments: ['Via dei Tigli 4', 'Corte degli Olmi 2'],
    taxpayers: ['Elena'],
    dueDate: '2026-12-16',
    expected: 80000 as Cents,
  }),
  row({
    id: 'i2',
    source: 'instalment',
    kind: 'condominio',
    rate: { index: 2, count: 3, label: '2026-27' },
    apartments: ['Via dei Tigli 4'],
    taxpayers: ['Elena'],
    state: 'in-scadenza',
    dueDate: '2026-12-05',
    expected: 38600 as Cents,
  }),
  row({ id: 'scad-2', kind: 'f24', dueDate: '2027-01-31' }),
  row({
    id: 'i1',
    source: 'instalment',
    kind: 'condominio',
    rate: { index: 1, count: 3, label: '2026-27' },
    state: 'pagata',
    dueDate: '2026-10-10',
    expected: 36200 as Cents,
    paidOn: '2026-10-10',
  }),
  row({
    id: 't3',
    source: 'instalment',
    kind: 'tari',
    rate: { index: 3, count: 3, label: '2026' },
    shared: true,
    state: 'pagata',
    dueDate: '2026-11-16',
    expected: 8947 as Cents,
    paidOn: '2026-11-16',
  }),
].map((r) => ({
  ...r,
  key: `${r.source}:${r.id}`,
  // What an item typed by hand holds; the F24 comes back every year.
  ...(r.source === 'payable'
    ? {
        edit: {
          apartmentId: 'a3',
          kind: r.kind,
          repeatYearly: r.id === 'scad-2',
          repeatable: r.id === 'scad-2',
        },
      }
    : {}),
})) as PayableRow[];

const APARTMENTS = [
  { id: 'a1', name: 'Via dei Tigli 4' },
  { id: 'a3', name: 'Vicolo del Pozzo 7' },
];
const TODAY = '2026-11-24' as ISODate;
/** The first apartment has the IMU of 2026 in two rates; the other one only that of 2025. */
const IMU_YEARS = [
  {
    id: 'imu-a1-2026',
    apartmentId: 'a1',
    year: '2026',
    group: 'g',
    annualTotal: 160000,
    rates: [
      { expected: 80000, dueDate: '2026-06-16' },
      { expected: 80000, dueDate: '2026-12-16' },
    ],
  },
  // With an apartment that left the list: the F24 is still of both.
  { apartmentId: 'a2', year: '2026', group: 'g', rates: [{}, {}] },
  { apartmentId: 'a3', year: '2025', group: 'g3', rates: [{}] },
] as ImuYearView[];
/** Writes that answer well, each to be looked at. */
const actionsOf = (text = 'Fatto.') => {
  const done = () => Promise.resolve({ ok: true as const, text });
  return {
    add: vi.fn<PayableActions['add']>(done),
    edit: vi.fn<PayableActions['edit']>(done),
    amount: vi.fn<PayableActions['amount']>(done),
    paid: vi.fn<PayableActions['paid']>(done),
    repeat: vi.fn<PayableActions['repeat']>(done),
    imu: vi.fn<PayableActions['imu']>(done),
    f24: vi.fn<PayableActions['f24']>(done),
    remove: vi.fn<PayableActions['remove']>(done),
    toast: vi.fn<PayableActions['toast']>(),
    reload: vi.fn<PayableActions['reload']>(),
  };
};
const ready = (
  rows: readonly PayableRow[],
  over: Partial<Extract<PayablesState, { kind: 'ready' }>> = {},
): PayablesState => ({
  kind: 'ready',
  rows,
  apartments: APARTMENTS,
  imuYears: IMU_YEARS,
  f24s: [],
  today: TODAY,
  actions: actionsOf(),
  ...over,
});

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map(
    (n) => n.textContent?.replace(/\u00a0/g, ' ').trim() ?? '',
  );
const titles = () => texts('tbody .list-title-plain');
const press = (label: string) =>
  [...outlet.querySelectorAll<HTMLButtonElement>('.chip-toggle')]
    .find((b) => b.textContent === label)
    ?.click();

describe('the shared fields', () => {
  const typed = <T>(f: { wrap: HTMLElement; read: () => T | null }, text: string) => {
    const input = f.wrap.querySelector('input') as HTMLInputElement;
    input.value = text;
    return { value: f.read(), line: f.wrap.querySelector('.field-error') as HTMLElement };
  };

  it('a reference year is 1900-2099: «0000» and «0026» are said, 1999 is a year (SCREENS-9, review M6)', () => {
    expect(typed(yearField('y'), '1999').value).toBe(1999);
    expect(typed(yearField('y'), '0000').value).toBeNull();
    expect(typed(yearField('y'), '0026').line.textContent).toBe(
      'Scrivi un anno di quattro cifre, come 2026.',
    );
    expect(typed(yearField('y'), '2026').value).toBe(2026);
  });

  it('an error that was said keeps its line when corrected, so nothing below moves (VISUAL-3)', () => {
    const field = dateField('d', 'Data', '');
    expect(typed(field, '01/10/2026').line.classList.contains('field-error-said')).toBe(false);
    expect(typed(field, '31/02/2026').line.textContent).not.toBe('');
    const { value, line } = typed(field, '01/10/2026');
    expect(value).toBe('2026-10-01');
    expect(line.textContent).toBe('');
    expect(line.classList.contains('field-error-said')).toBe(true);
  });
});

describe('payableTitle, payableSign and paymentText', () => {
  it('names an item by its kind, its rate and its year', () => {
    expect(ROWS.map(payableTitle)).toEqual([
      'Imposta di registro',
      'IMU · rata 2/2 2026',
      'Condominio · rata 2/3 2026-27',
      'F24',
      'Condominio · rata 1/3 2026-27',
      'TARI · avviso 3/3 2026',
    ]);
    expect(payableTitle(row({ kind: 'cedolare', taxYear: 2026 }))).toBe('Cedolare secca 2026');
    expect(payableTitle(row({ kind: 'bollo' }))).toBe('Imposta di bollo');
    expect(payableTitle(row({ kind: 'altro' }))).toBe('Altra voce');
    // An instalment whose record is gone keeps its kind.
    expect(payableTitle(row({ source: 'instalment', kind: 'tari' }))).toBe('TARI');
  });

  it('gives one shape to each meaning: late first, then different, then to do (R432)', () => {
    const amount = { expected: 100 };
    const sign = (over: Record<string, unknown>) => payableSign(row({ ...amount, ...over }));
    expect(sign({ state: 'pagata', check: 'importo-diverso' })).toEqual(['ok', 'Pagata']);
    // Late wins over every check, as on the Home.
    for (const check of ['importo-diverso', 'da-riconciliare', 'importo-mancante', undefined]) {
      expect(sign({ state: 'in-ritardo', check })).toEqual(['late', 'In ritardo']);
    }
    // A debit that differs from what was expected: the half circle, also when due soon.
    expect(sign({ check: 'importo-diverso' })).toEqual(['partial', 'Importo diverso']);
    expect(sign({ state: 'in-scadenza', check: 'da-riconciliare' })).toEqual([
      'partial',
      'Da riconciliare',
    ]);
    // The word of the Home first.
    expect(sign({ state: 'in-scadenza' })).toEqual(['todo', 'In scadenza']);
    expect(payableSign(row({ state: 'in-scadenza' }))).toEqual(['todo', 'In scadenza']);
    expect(sign({ check: 'importo-mancante' })).toEqual(['todo', 'Importo da inserire']);
    // An amount to type is of an item typed by hand; an IMU rate of a year known by its total
    // has none and asks for nothing.
    expect(payableSign(row({}))).toEqual(['todo', 'Importo da inserire']);
    expect(payableSign(row({ source: 'imu', kind: 'imu' }))).toEqual(['soon', 'Programmata']);
    // Not due yet: nothing to do now.
    expect(sign({ check: 'periodo-senza-estratto' })).toEqual(['soon', 'Programmata']);
  });

  it('says how an item was paid, or what does not check', () => {
    expect(paymentText(row({ state: 'pagata', paidOn: '2026-06-16' }))).toBe(
      'pagata il 16/06/2026',
    );
    expect(paymentText(row({ state: 'pagata' }))).toBe('pagata');
    expect(paymentText(row({ check: 'importo-diverso' }))).toBe('addebito di importo diverso');
    expect(paymentText(row({ check: 'da-riconciliare' }))).toBe("F24 diverso dall'atteso");
    expect(paymentText(row({ check: 'importo-mancante' }))).toBe(
      "F24 trovato, manca l'importo atteso",
    );
    // No statement can cover a day still to come: said only when the item is late.
    expect(paymentText(row({ check: 'periodo-senza-estratto' }))).toBe('');
    expect(paymentText(row({ state: 'in-ritardo', check: 'periodo-senza-estratto' }))).toBe(
      'nessun estratto copre la scadenza',
    );
    expect(paymentText(row({}))).toBe('');
  });
});

describe('renderPayables', () => {
  it('opens on what is to do, with a row for each item', () => {
    renderPayables(outlet, ready(ROWS));
    expect(outlet.querySelector('h1')?.textContent).toBe('Scadenze e pagamenti');
    expect(
      [...outlet.querySelectorAll('.chip-toggle')].map((b) => [
        b.textContent,
        b.getAttribute('aria-pressed'),
      ]),
    ).toEqual([
      ['Da fare', 'true'],
      ['Pagate', 'false'],
      ['Tutte', 'false'],
    ]);
    expect(
      [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent),
    ).toEqual(['Voce', 'Scadenza', 'Importo', 'Stato', 'Pagamento', 'Azioni']);
    const rows = [...outlet.querySelectorAll('tbody tr')];
    const cells = (r: Element) =>
      [...r.querySelectorAll('th, td')].map((c) => c.textContent?.replace(/\u00a0/g, ' ') ?? '');
    expect(rows.map(cells)).toEqual([
      [
        'Imposta di registroVicolo del Pozzo 7 · a nome di Paolo',
        '30/10/2026',
        '€ 67,00',
        '',
        // What the sign asks for is in the cell; the rest in the menu (plan 44).
        'Segna pagata',
        '⋯AzioniModifica',
      ],
      [
        'IMU · rata 2/2 2026Via dei Tigli 4 e Corte degli Olmi 2 · a nome di Elena',
        '16/12/2026',
        '€ 800,00',
        '',
        '—',
        '⋯AzioniModifica l’IMU',
      ],
      [
        'Condominio · rata 2/3 2026-27Via dei Tigli 4 · a nome di Elena',
        '05/12/2026',
        '€ 386,00',
        '',
        '—',
        '',
      ],
      [
        'F24Vicolo del Pozzo 7 · a nome di Paolo',
        '31/01/2027',
        '—',
        '',
        'Inserisci importo',
        '⋯AzioniSegna pagataModificaRipeti',
      ],
    ]);
    expect(
      rows.map((r) => r.querySelector('.state [role=img]')?.getAttribute('aria-label')),
    ).toEqual(['In ritardo', 'Programmata', 'In scadenza', 'Importo da inserire']);
    // The kind of each item, as in «Bollette».
    expect(rows.map((r) => r.querySelector('.bill-category')?.getAttribute('aria-label'))).toEqual([
      'Imposte',
      'Imposte',
      'Condominio',
      'Imposte',
    ]);
    expect(texts('.payables-filters [aria-live]')).toEqual(['4 voci']);
    // One shape, one entry in the legend (signs.ts).
    const shapes = [...outlet.querySelectorAll('.legend .legend-item > *:first-child')].map(
      (s) => s.className,
    );
    expect(new Set(shapes).size).toBe(shapes.length);
    expect(texts('.legend .legend-item')).toEqual([
      'Pagata',
      'In ritardo',
      'Importo diverso · Da riconciliare',
      'In scadenza · Importo da inserire',
      'Programmata',
    ]);
    // Read once: the visible word names the group.
    const group = outlet.querySelector('.payables-states');
    expect(group?.getAttribute('aria-label')).toBeNull();
    expect(
      outlet.querySelector(`#${group?.getAttribute('aria-labelledby') ?? 'x'}`)?.textContent,
    ).toBe('Stato');
    // Each dash says what is not there.
    expect(
      [...(rows[3]?.querySelectorAll('.dash') ?? [])].map((d) => d.getAttribute('aria-label')),
    ).toEqual(['Senza importo']);
    // The page says how it works in the «i» of its title (R542): no notes on the page.
    expect(texts('.page-note')).toEqual([]);
    expect(infoText(outlet, 'Informazioni su Scadenze e pagamenti')).toBe(
      'Imposte, rate e altre voci dei proprietari, per tutti gli appartamenti. Una voce risulta pagata quando il suo addebito è abbinato nell’estratto conto, o quando è segnata pagata a mano.\nRobin tiene traccia delle scadenze e cerca il pagamento negli estratti conto. Se non lo trova, la voce resta in ritardo qui e sulla Home.',
    );
    expect(outlet.querySelector('.page-head p')).toBeNull();
  });

  it('shows what was paid, the latest first, and everything', () => {
    renderPayables(outlet, ready(ROWS));
    press('Pagate');
    expect(titles()).toEqual(['TARI · avviso 3/3 2026', 'Condominio · rata 1/3 2026-27']);
    expect(texts('tbody td.payment')).toEqual(['pagata il 16/11/2026', 'pagata il 10/10/2026']);
    expect(texts('tbody .list-detail')[0]).toBe(
      'Vicolo del Pozzo 7 · a nome di Paolo · avviso comune',
    );
    expect(texts('.payables-filters [aria-live]')).toEqual(['2 voci']);
    press('Tutte');
    expect(titles()).toHaveLength(6);
    // In the order of the core.
    expect(titles()[0]).toBe('Imposta di registro');
    expect(
      [...outlet.querySelectorAll('.chip-toggle')].map((b) => b.getAttribute('aria-pressed')),
    ).toEqual(['false', 'false', 'true']);
  });

  it('filters by kind, with only the kinds that are there', () => {
    renderPayables(outlet, ready(ROWS));
    // With the other filter of the list, not at the top of the page (UI audit B 11).
    expect(outlet.querySelector('.payables-tools select')).toBeNull();
    const kind = outlet.querySelector<HTMLSelectElement>(
      '.payables-filters select[aria-label="Tipo"]',
    );
    if (kind === null) throw new Error('no kind');
    expect([...kind.options].map((o) => [o.value, o.textContent])).toEqual([
      ['', 'Tutti i tipi'],
      ['imu', 'IMU'],
      ['condominio', 'Condominio'],
      ['tari', 'TARI'],
      ['registro', 'Imposta di registro'],
      ['f24', 'F24'],
    ]);
    kind.value = 'condominio';
    kind.dispatchEvent(new Event('change'));
    expect(titles()).toEqual(['Condominio · rata 2/3 2026-27']);
    kind.value = 'tari';
    kind.dispatchEvent(new Event('change'));
    expect(titles()).toEqual([]);
    expect(outlet.querySelector('.table-wrap')?.hasAttribute('hidden')).toBe(true);
    expect(texts('p.muted:not([hidden])')).toContain('Nessuna voce con questi filtri.');
  });

  it('says whose an item was when its apartment is no longer in the group', () => {
    renderPayables(outlet, ready([row({ apartments: [], taxpayers: [] })]));
    expect(texts('tbody .list-detail')).toEqual(['appartamento non più nel gruppo']);
  });

  it('says when there is nothing to do, and when there is nothing at all', () => {
    renderPayables(outlet, ready(ROWS.filter((r) => r.state === 'pagata')));
    expect(texts('p.muted:not([hidden])')).toContain('Niente da fare: tutte le voci sono pagate.');
    renderPayables(outlet, ready([]));
    expect(outlet.querySelector('table')).toBeNull();
    expect(outlet.querySelector('.chip-toggle')).toBeNull();
    expect(texts('p.muted')).toContain(
      'Nessuna voce. Le rate di condominio e TARI compaiono qui quando sono registrate; quelle dell’IMU quando le inserisci con «Aggiungi voce», tipo «IMU».',
    );
  });

  it('shows loading and the error with Riprova', () => {
    renderPayables(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    expect(outlet.querySelector('h1')?.textContent).toBe('Scadenze e pagamenti');
    const onRetry = vi.fn();
    renderPayables(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.getAttribute('aria-busy')).toBeNull();
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('the writes of «Scadenze e pagamenti» (plan 44)', () => {
  const input = (id: string) => {
    const node = outlet.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (node === null) throw new Error(`no ${id}`);
    return node;
  };
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('change'));
  };
  const submit = async () => {
    outlet
      .querySelector('.payable-panel form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    // The answer of the write, then what the panel does with it.
    await Promise.resolve();
    await Promise.resolve();
  };
  const errorOf = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent ?? '';
  const panelTitle = () => outlet.querySelector('.payable-panel h2')?.textContent;
  const rowOf = (title: string) => {
    const tr = [...outlet.querySelectorAll('tbody tr')].find(
      (r) => r.querySelector('.list-title-plain')?.textContent === title,
    );
    if (tr === undefined) throw new Error(`no row ${title}`);
    return tr;
  };
  /** Opens the menu of a row and presses one of its items. */
  const choose = (title: string, label: string) => {
    const tr = rowOf(title);
    tr.querySelector<HTMLButtonElement>('.row-menu-button')?.click();
    [...tr.querySelectorAll<HTMLButtonElement>('[role=menuitem]')]
      .find((b) => b.textContent === label)
      ?.click();
  };
  const add = () =>
    [...outlet.querySelectorAll<HTMLButtonElement>('.page-head button')].find(
      (b) => b.textContent === 'Aggiungi voce',
    );

  it('offers «Aggiungi voce», and a menu on the items typed by hand and on the IMU', () => {
    renderPayables(outlet, ready(ROWS));
    press('Tutte');
    expect(add()).toBeDefined();
    expect(
      [...outlet.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('[role=menuitem]')].map((b) => b.textContent),
      ),
    ).toEqual([
      ['Modifica'],
      ['Modifica l’IMU'],
      [],
      ['Segna pagata', 'Modifica', 'Ripeti'],
      [],
      [],
    ]);
    // The action in the cell names its item for who does not see the row.
    expect(
      [...outlet.querySelectorAll('.row-action')].map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Inserisci importo: F24, Vicolo del Pozzo 7, scadenza 31/01/2027']);
    // R605: «Segna pagata» is the € of «Bollette» (`iconAction('markPaid')`): its word in the
    // house tooltip, its whole name for a screen reader; in the «⋯» the same € beside the word.
    const euro = [...outlet.querySelectorAll<HTMLElement>('td.payment .icon-action')];
    expect(euro.map((b) => [b.getAttribute('aria-label'), b.getAttribute('title')])).toEqual([
      ['Segna pagata: Imposta di registro, Vicolo del Pozzo 7, scadenza 30/10/2026', null],
    ]);
    expect(euro[0]?.querySelector('.icon-euro')).not.toBeNull();
    expect(euro[0]?.parentElement?.querySelector('[role=tooltip]')?.textContent).toBe(
      'Segna pagata',
    );
    expect(
      [...rowOf('F24').querySelectorAll('[role=menuitem]')].map(
        (b) => b.querySelector('.icon-euro') !== null,
      ),
    ).toEqual([true, false, false]);
    // A paid item is still changed and repeated, not paid again; one that only waits has the
    // payment in its menu, not in its cell.
    renderPayables(
      outlet,
      ready([
        row({
          state: 'pagata',
          paidOn: '2026-11-02',
          paidNote: 'In posta',
          edit: { apartmentId: 'a3', kind: 'registro', repeatYearly: true, repeatable: true },
        }),
        row({
          id: 'scad-3',
          key: 'payable:scad-3',
          kind: 'bollo',
          dueDate: '2027-06-30',
          expected: 1600,
          edit: { apartmentId: 'a3', kind: 'bollo', repeatYearly: false, repeatable: false },
        }),
      ]),
    );
    press('Tutte');
    expect(
      [...outlet.querySelectorAll('tbody tr')].map((tr) => [
        tr.querySelector('.payment')?.textContent,
        [...tr.querySelectorAll('[role=menuitem]')].map((b) => b.textContent).join(' '),
      ]),
    ).toEqual([
      ['pagata il 02/11/2026', 'Modifica Ripeti'],
      ['—', 'Segna pagata Modifica'],
    ]);
    // R607: the note of a payment under the name of the item, as a bill paid by hand.
    expect(
      [...outlet.querySelectorAll('tbody tr')].map(
        (tr) => tr.querySelector('.bill-hand-note')?.textContent,
      ),
    ).toEqual(['In posta', undefined]);
    // An item whose apartment left the group is still paid, not changed: the core would refuse.
    renderPayables(
      outlet,
      ready([
        row({
          apartments: [],
          dueDate: '2027-06-30',
          edit: { apartmentId: 'a9', kind: 'registro', repeatYearly: false, repeatable: false },
        }),
      ]),
    );
    expect(
      [...outlet.querySelectorAll('.row-action, [role=menuitem]')].map((b) => b.textContent),
    ).toEqual(['Segna pagata']);
    // Its amount cannot be typed: the sign does not ask for it.
    expect(outlet.querySelector('tbody .state [role=img]')?.getAttribute('aria-label')).toBe(
      'Programmata',
    );
    // Without an apartment there is nothing an item could belong to.
    renderPayables(outlet, ready([], { apartments: [] }));
    expect(add()).toBeUndefined();
    renderPayables(outlet, ready([]));
    expect(add()).toBeDefined();
  });

  it('the menu opens and closes by the keyboard, and a choice opens its panel', () => {
    renderPayables(outlet, ready(ROWS));
    const button = rowOf('F24').querySelector<HTMLButtonElement>('.row-menu-button');
    const menu = rowOf('F24').querySelector<HTMLElement>('[role=menu]');
    if (button === null || menu === null) throw new Error('no menu');
    expect([
      button.getAttribute('aria-label'),
      menu.getAttribute('aria-label'),
      button.getAttribute('aria-expanded'),
    ]).toEqual([
      'Azioni: F24, Vicolo del Pozzo 7, scadenza 31/01/2027',
      'Azioni: F24, Vicolo del Pozzo 7, scadenza 31/01/2027',
      'false',
    ]);
    expect(menu.hidden).toBe(true);
    button.click();
    expect([menu.hidden, button.getAttribute('aria-expanded')]).toEqual([false, 'true']);
    expect(document.activeElement?.textContent).toBe('Segna pagata');
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement?.textContent).toBe('Modifica');
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement?.textContent).toBe('Ripeti');
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect([menu.hidden, document.activeElement]).toEqual([true, button]);
    // From «⋯»: the last going up; a second press on «⋯» closes; the focus that leaves closes.
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect([menu.hidden, document.activeElement?.textContent]).toEqual([false, 'Ripeti']);
    button.click();
    expect([menu.hidden, document.activeElement]).toEqual([true, button]);
    button.click();
    outlet.querySelector<HTMLElement>('.chip-toggle')?.focus();
    expect(menu.hidden).toBe(true);
    // With the menu open and the focus on «⋯»: the first going down.
    button.click();
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement?.textContent).toBe('Segna pagata');
    // Something scrolls: the menu closes and the focus is not left on a hidden item.
    window.dispatchEvent(new Event('scroll'));
    expect([menu.hidden, document.activeElement]).toEqual([true, button]);
    // A press does not move the focus by itself (WebKit would take it out of the menu, which
    // closes it before the click arrives).
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    // Near the end of the window the list opens above the button.
    Object.defineProperty(menu, 'offsetHeight', { value: 2000, configurable: true });
    button.click();
    expect([menu.style.top, menu.style.bottom === '']).toEqual(['', false]);
    button.click();
    // An item of a menu is reached with the arrows, not with Tab.
    expect([...menu.querySelectorAll('button')].map((b) => b.tabIndex)).toEqual([-1, -1, -1]);
    choose('F24', 'Ripeti');
    expect(menu.hidden).toBe(true);
    expect(panelTitle()).toBe('Ripeti · F24');
    expect(document.activeElement?.textContent).toBe('Ripeti · F24');
    expect(infoText(outlet, 'Informazioni su Ripeti · F24')).toBe(
      'La voce dell’anno dopo: Robin non calcola data né importo, li scrivi tu.',
    );
  });

  it('«Aggiungi voce» sends what was typed, and says what is missing first', async () => {
    const actions = actionsOf('Voce aggiunta.');
    renderPayables(outlet, ready(ROWS, { actions }));
    add()?.click();
    expect(panelTitle()).toBe('Aggiungi voce');
    // The introduction is in the «i» beside the title (R542); Escape on it closes only the tooltip.
    const panel = outlet.querySelector<HTMLElement>('.payable-panel');
    expect(panel?.querySelector('.settle-head .title-info h2 + .legend-host')).not.toBeNull();
    expect(panel?.querySelector(':scope > .field-help')).toBeNull();
    expect(infoText(panel ?? outlet, 'Informazioni su Aggiungi voce')).toBe(
      'Una voce scritta a mano: IMU, registro, bollo, cedolare, F24 o altro. Con il tipo «IMU» compaiono le rate dell’anno. Condominio e TARI arrivano dai loro documenti.',
    );
    panel
      ?.querySelector('.info-button')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('.payable-panel')).not.toBeNull();
    expect([...outlet.querySelectorAll('.payable-panel label')].map((l) => l.textContent)).toEqual([
      'Tipo *',
      'Appartamento *',
      'Scadenza *',
      'Importo',
      'Anno di riferimento',
      'Voce nella tabella delle tasse',
      'Si ripete ogni anno',
    ]);
    // R543: no hint that only says a field is optional; examples as placeholders. How a field
    // works is in the «i» beside its label (UI audit B 5).
    expect(outlet.querySelectorAll('.payable-panel .field .field-help')).toHaveLength(0);
    const shown = outlet.querySelector<HTMLElement>('.payable-panel') ?? outlet;
    expect(infoText(shown, 'Informazioni su Voce nella tabella delle tasse')).toBe(
      'Dove contarla in «Tasse e stime».',
    );
    expect(infoText(shown, 'Informazioni su Si ripete ogni anno')).toBe(
      'Robin non crea da solo la voce dell’anno dopo: la aggiungi tu con «Ripeti».',
    );
    expect(input('voce-ripete').getAttribute('aria-describedby')).toBe('voce-ripete-aiuto');
    expect(
      ['voce-importo', 'voce-anno'].map((id) => (input(id) as HTMLInputElement).placeholder),
    ).toEqual(['0,00', '2026']);
    expect(input('voce-anno').getAttribute('aria-describedby')).toBe('voce-anno-errore');
    // A registro is its own voce of the tax table: nothing to choose.
    expect(input('voce-tipo').value).toBe('registro');
    expect(input('voce-tasse').closest('.field')?.hasAttribute('hidden')).toBe(true);
    type('voce-importo', 'dieci');
    type('voce-anno', '26');
    await submit();
    expect(actions.add).not.toHaveBeenCalled();
    expect([errorOf('voce-scadenza'), errorOf('voce-importo'), errorOf('voce-anno')]).toEqual([
      'Scrivi una data come 24/11/2026.',
      'Scrivi un importo maggiore di zero, come 67,00.',
      'Scrivi un anno di quattro cifre, come 2026.',
    ]);
    expect(document.activeElement).toBe(input('voce-scadenza'));
    expect(input('voce-scadenza').getAttribute('aria-invalid')).toBe('true');

    // An optional field emptied and left takes back what was said of it.
    type('voce-importo', '');
    input('voce-importo').dispatchEvent(new Event('blur'));
    expect([errorOf('voce-importo'), input('voce-importo').hasAttribute('aria-invalid')]).toEqual([
      '',
      false,
    ]);
    type('voce-appartamento', 'a3');
    type('voce-tipo', 'bollo');
    expect(input('voce-tasse').closest('.field')?.hasAttribute('hidden')).toBe(false);
    type('voce-scadenza', '1/3/2027');
    type('voce-importo', '16,00');
    type('voce-anno', '2027');
    type('voce-tasse', 'registro');
    (input('voce-ripete') as HTMLInputElement).checked = true;
    await submit();
    expect(actions.add).toHaveBeenCalledWith({
      apartmentId: 'a3',
      kind: 'bollo',
      dueDate: '2027-03-01',
      expected: 1600,
      taxYear: 2027,
      taxVoice: 'registro',
      repeatYearly: true,
    });
    expect(actions.toast).toHaveBeenCalledWith('Voce aggiunta.');
    expect(actions.reload).toHaveBeenCalledOnce();
  });

  it('a save the core refuses in a folder of an older format says what to press, not «Riprova» (audit SCREENS-1)', async () => {
    const { OlderFormatError } = await import('@bollette/core');
    const actions = actionsOf();
    actions.add.mockRejectedValue(new OlderFormatError());
    renderPayables(outlet, ready(ROWS, { actions }));
    add()?.click();
    type('voce-scadenza', '1/3/2027');
    await submit();
    await vi.waitFor(() =>
      expect(actions.toast).toHaveBeenCalledWith(
        'La cartella è in sola lettura: premi «Aggiorna i dati» nell’avviso in alto, poi riprova.',
      ),
    );
    expect(actions.reload).not.toHaveBeenCalled();
  });

  it('what is optional may stay empty, and a kind with its own voce sends none', async () => {
    const actions = actionsOf();
    renderPayables(outlet, ready(ROWS, { actions }));
    add()?.click();
    type('voce-tipo', 'f24');
    type('voce-tasse', 'cedolare');
    type('voce-tipo', 'cedolare');
    type('voce-scadenza', '30/06/2027');
    await submit();
    expect(actions.add).toHaveBeenCalledWith({
      apartmentId: 'a1',
      kind: 'cedolare',
      dueDate: '2027-06-30',
      repeatYearly: false,
    });
  });

  it('«Togli» takes the item away, and is not there for one that is paid', async () => {
    const actions = actionsOf('Voce tolta.');
    const edit = {
      apartmentId: 'a3',
      kind: 'bollo' as const,
      repeatYearly: false,
      repeatable: false,
    };
    const one = row({ id: 'scad-7', key: 'payable:scad-7', kind: 'bollo', edit });
    const open = (item: PayableRow) => {
      renderPayables(outlet, ready([item], { actions, view: { filter: 'all', kind: '' } }));
      [...outlet.querySelectorAll('button')].find((b) => b.textContent === 'Modifica')?.click();
      return outlet.querySelector<HTMLButtonElement>('.form-remove');
    };
    const take = open(one);
    expect(take?.textContent).toBe('Togli la voce');
    take?.click();
    expect(take?.disabled).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(actions.remove).toHaveBeenCalledExactlyOnceWith('payable', 'scad-7');
    expect(actions.toast).toHaveBeenCalledWith('Voce tolta.');
    expect(actions.reload).toHaveBeenCalledOnce();
    expect(open({ ...one, state: 'pagata', paidOn: TODAY })).toBeNull();
    expect(panelTitle()).toContain('Modifica');
  });

  it('«Togli l’IMU dell’anno» is there only for an IMU that is', () => {
    const actions = actionsOf();
    renderPayables(outlet, ready(ROWS, { actions }));
    add()?.click();
    type('voce-tipo', 'imu');
    const take = outlet.querySelector<HTMLButtonElement>('.form-remove');
    expect(take?.hidden).toBe(false);
    take?.click();
    expect(actions.remove).toHaveBeenCalledExactlyOnceWith('imuYear', 'imu-a1-2026');
    type('imu-anno', '2031');
    expect(take?.hidden).toBe(true);
    // A year half typed, then another apartment: never the IMU of before.
    type('imu-anno', '2026');
    expect(take?.hidden).toBe(false);
    type('imu-anno', '202');
    expect(take?.hidden).toBe(true);
    type('imu-appartamento', 'a3');
    expect(take?.hidden).toBe(true);
    take?.click();
    expect(actions.remove).toHaveBeenCalledOnce();
  });

  it('«Modifica» opens on the item as it is and sends all of it', async () => {
    const actions = actionsOf();
    const item = row({
      id: 'scad-7',
      key: 'payable:scad-7',
      kind: 'bollo',
      taxYear: 2026,
      dueDate: '2026-12-31',
      expected: 123456,
      edit: {
        apartmentId: 'a3',
        kind: 'bollo',
        repeatYearly: true,
        taxVoice: 'cedolare',
        repeatable: false,
      },
    });
    renderPayables(outlet, ready([item], { actions }));
    choose('Imposta di bollo 2026', 'Modifica');
    expect(panelTitle()).toBe('Modifica · Imposta di bollo 2026');
    expect(
      ['appartamento', 'tipo', 'scadenza', 'importo', 'anno', 'tasse'].map(
        (id) => input(`voce-${id}`).value,
      ),
    ).toEqual(['a3', 'bollo', '31/12/2026', '1.234,56', '2026', 'cedolare']);
    expect((input('voce-ripete') as HTMLInputElement).checked).toBe(true);
    type('voce-importo', '');
    await submit();
    expect(actions.edit).toHaveBeenCalledWith('scad-7', {
      apartmentId: 'a3',
      kind: 'bollo',
      dueDate: '2026-12-31',
      taxYear: 2026,
      taxVoice: 'cedolare',
      repeatYearly: true,
    });
  });

  it('«Inserisci importo» asks for an amount above zero', async () => {
    const actions = actionsOf();
    renderPayables(outlet, ready(ROWS, { actions }));
    rowOf('F24').querySelector<HTMLButtonElement>('.row-action')?.click();
    expect(panelTitle()).toBe('Inserisci importo · F24');
    expect(infoText(outlet, 'Informazioni su Inserisci importo · F24')).toBe(
      'L’importo atteso, come lo leggi sul documento.',
    );
    expect(outlet.querySelector('.payable-panel label')?.textContent).toBe('Importo *');
    for (const wrong of ['', '0', '-5']) {
      type('voce-importo', wrong);
      await submit();
      expect(errorOf('voce-importo')).toBe('Scrivi un importo maggiore di zero, come 67,00.');
    }
    // An amount with a dot is refused with its own words (prova app).
    type('voce-importo', '12.5');
    await submit();
    expect(errorOf('voce-importo')).toBe("Scrivi l'importo con la virgola, come 67,50.");
    expect(actions.amount).not.toHaveBeenCalled();
    type('voce-importo', '€ 1.250,50');
    await submit();
    expect(errorOf('voce-importo')).toBe('');
    expect(actions.amount).toHaveBeenCalledWith('scad-2', 125050);
  });

  it('«Segna pagata» proposes the due date, never after today, as «Bollette» (R605)', async () => {
    const actions = actionsOf();
    renderPayables(outlet, ready(ROWS, { actions }));
    // Still to come (31/01/2027): today.
    choose('F24', 'Segna pagata');
    expect(input('voce-data').value).toBe('24/11/2026');
    const euro = rowOf('Imposta di registro').querySelector<HTMLButtonElement>('.icon-action');
    euro?.click();
    // Under its row, which is marked; the same fields in the same order as «Bollette»: the day
    // and the optional «Nota» (R607).
    expect(rowOf('Imposta di registro').getAttribute('aria-current')).toBe('true');
    expect(
      rowOf('Imposta di registro').nextElementSibling?.querySelector('.payable-panel'),
    ).not.toBeNull();
    expect([...outlet.querySelectorAll('.payable-panel label')].map((l) => l.textContent)).toEqual([
      'Data del pagamento *',
      'Nota',
    ]);
    expect(panelTitle()).toBe('Segna pagata · Imposta di registro');
    // What it acts on stays in sight (R542); «Si annulla da Cronologia» is in the message only
    // (UI audit B 38): no «i».
    expect(outlet.querySelector('.payable-panel .field-help')?.textContent).toMatch(
      /^Vicolo del Pozzo 7\.$/,
    );
    expect(outlet.querySelector('.payable-panel .settle-head .info-button')).toBeNull();
    // Past its day (30/10/2026): that day.
    expect(input('voce-data').value).toBe('30/10/2026');
    type('voce-data', '25/11/2026');
    await submit();
    expect(errorOf('voce-data')).toBe('La data non può essere dopo oggi.');
    expect(actions.paid).not.toHaveBeenCalled();
    type('voce-data', '20/11/2026');
    await submit();
    // No note typed, no note sent.
    expect(actions.paid.mock.calls).toEqual([['scad-1', '2026-11-20']]);
    type('voce-nota', '  In posta ');
    await submit();
    expect(actions.paid).toHaveBeenLastCalledWith('scad-1', '2026-11-20', 'In posta');
    // Closed, the keyboard is back on the €.
    euro?.click();
    outlet
      .querySelector('.payable-panel')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).toBe(euro);
  });

  it('«Ripeti» opens empty and sends only what was typed', async () => {
    const actions = actionsOf();
    renderPayables(outlet, ready(ROWS, { actions }));
    choose('F24', 'Ripeti');
    expect(['scadenza', 'importo', 'anno'].map((id) => input(`voce-${id}`).value)).toEqual([
      '',
      '',
      '',
    ]);
    await submit();
    expect(actions.repeat).not.toHaveBeenCalled();
    type('voce-scadenza', '31/01/2028');
    await submit();
    expect(actions.repeat).toHaveBeenCalledWith('scad-2', { dueDate: '2028-01-31' });
    type('voce-importo', '90');
    type('voce-anno', '2027');
    await submit();
    expect(actions.repeat).toHaveBeenLastCalledWith('scad-2', {
      dueDate: '2028-01-31',
      expected: 9000,
      taxYear: 2027,
    });
  });

  it('a write that is refused says why and leaves the panel open to try again', async () => {
    const actions = actionsOf();
    actions.paid.mockResolvedValueOnce({ ok: false, text: 'Questa voce è già segnata pagata.' });
    actions.paid.mockRejectedValueOnce(new Error('disk'));
    renderPayables(outlet, ready(ROWS, { actions }));
    rowOf('Imposta di registro').querySelector<HTMLButtonElement>('.icon-action')?.click();
    const save = outlet.querySelector<HTMLButtonElement>('.payable-panel [type=submit]');
    await submit();
    expect(actions.toast).toHaveBeenLastCalledWith('Questa voce è già segnata pagata.');
    expect([actions.reload.mock.calls.length, save?.disabled]).toEqual([0, false]);
    await submit();
    expect(actions.toast).toHaveBeenLastCalledWith(
      'Non è stato possibile salvare. Riprova tra poco.',
    );
    expect([panelTitle(), save?.disabled]).toEqual(['Segna pagata · Imposta di registro', false]);
  });

  it('one panel at a time; closing it gives the keyboard back to what opened it', () => {
    renderPayables(outlet, ready(ROWS));
    const opener = rowOf('F24').querySelector<HTMLButtonElement>('.row-action');
    opener?.click();
    add()?.click();
    expect(outlet.querySelectorAll('.payable-panel')).toHaveLength(1);
    expect(panelTitle()).toBe('Aggiungi voce');
    outlet
      .querySelector('.payable-panel')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('.payable-panel')).toBeNull();
    expect(document.activeElement).toBe(add());
    opener?.click();
    outlet
      .querySelector<HTMLButtonElement>('.payable-panel .review-actions .btn-secondary')
      ?.click();
    expect(document.activeElement).toBe(opener);
    // Choice 11 (R603): the panel of a row right under it; «Aggiungi voce» above the table.
    opener?.click();
    const holder = outlet.querySelector('tr.effect-row');
    expect(holder?.previousElementSibling).toBe(rowOf('F24'));
    expect(holder?.querySelector('.payable-panel')).not.toBeNull();
    expect(rowOf('F24')?.getAttribute('aria-current')).toBe('true');
    expect(outlet.querySelector('.payables-slot')?.childElementCount).toBe(0);
    add()?.click();
    expect([
      outlet.querySelector('[aria-current="true"]'),
      outlet.querySelector('tr.effect-row'),
      outlet.querySelectorAll('.payable-panel').length,
    ]).toEqual([null, null, 1]);
    expect(outlet.querySelector('.payables-slot .payable-panel')).not.toBeNull();
    // The row that opened the panel is gone with the filter: its panel goes with it.
    opener?.click();
    press('Pagate');
    expect(outlet.querySelector('.payable-panel')).toBeNull();
  });

  it('choice 25 (R603): a page with nothing is Robin asleep', () => {
    renderPayables(outlet, ready([]));
    expect(outlet.querySelector('.empty-state .robin-sleep')).not.toBeNull();
  });

  it('keeps the filters over a redraw, and gives the title the focus after a write', () => {
    const onView = vi.fn();
    renderPayables(outlet, ready(ROWS, { onView }));
    press('Tutte');
    const kind = outlet.querySelector<HTMLSelectElement>('select[aria-label="Tipo"]');
    if (kind === null) throw new Error('no kind');
    kind.value = 'f24';
    kind.dispatchEvent(new Event('change'));
    expect(onView.mock.calls).toEqual([
      [{ filter: 'all', kind: '' }],
      [{ filter: 'all', kind: 'f24' }],
    ]);
    renderPayables(outlet, ready(ROWS, { view: { filter: 'all', kind: 'f24' }, focusTitle: true }));
    expect(titles()).toEqual(['F24']);
    expect(outlet.querySelector<HTMLSelectElement>('select[aria-label="Tipo"]')?.value).toBe('f24');
    expect(outlet.querySelector('[aria-pressed=true]')?.textContent).toBe('Tutte');
    expect(document.activeElement).toBe(outlet.querySelector('h1'));
    // A kind that a write took away: all the kinds again, and the frame is told.
    onView.mockClear();
    renderPayables(outlet, ready(ROWS, { view: { filter: 'paid', kind: 'bollo' }, onView }));
    expect(titles()).toHaveLength(2);
    expect(onView.mock.calls).toEqual([[{ filter: 'paid', kind: '' }]]);
  });

  it('a new item is shown: after «Aggiungi voce» and «Ripeti» the list is on what is to do', async () => {
    const onView = vi.fn();
    const actions = actionsOf();
    actions.add.mockResolvedValueOnce({ ok: false, text: 'Questa voce c’è già.' });
    renderPayables(outlet, ready(ROWS, { actions, onView, view: { filter: 'paid', kind: '' } }));
    add()?.click();
    type('voce-scadenza', '30/06/2027');
    await submit();
    // Nothing was added: the filters stay.
    expect(onView).not.toHaveBeenCalled();
    await submit();
    expect(onView.mock.calls).toEqual([[{ filter: 'todo', kind: '' }]]);
    press('Tutte');
    onView.mockClear();
    choose('F24', 'Ripeti');
    type('voce-scadenza', '31/01/2028');
    await submit();
    expect(onView.mock.calls).toEqual([[{ filter: 'todo', kind: '' }]]);
    // A change of an item that is there moves nothing.
    onView.mockClear();
    choose('F24', 'Modifica');
    await submit();
    expect([actions.edit.mock.calls.length, onView.mock.calls.length]).toEqual([1, 0]);
  });

  // R573: the IMU of a year is a type of «Aggiungi voce».
  const imuButton = () => ({
    click: () => {
      add()?.click();
      type('voce-tipo', 'imu');
    },
  });
  const labels = () =>
    [...outlet.querySelectorAll('.payable-panel label')].map((l) => l.textContent);
  const pressable = (label: string) =>
    [...outlet.querySelectorAll<HTMLButtonElement>('.payable-panel button')].find(
      (b) => b.textContent === label,
    );
  const pressIn = (label: string) => pressable(label)?.click();
  const options = (id: string) =>
    [...input(id).querySelectorAll('option')].map((o) => [o.value, o.textContent]);

  it('«Aggiungi voce» is the only button; the type «IMU» shows the fields of the IMU (R573)', async () => {
    const actions = actionsOf('IMU salvata.');
    renderPayables(outlet, ready(ROWS, { actions }));
    expect(texts('.page-head button.btn')).toEqual(['Aggiungi voce']);
    add()?.click();
    expect(options('voce-tipo').map(([value]) => value)).toEqual([
      'imu',
      'registro',
      'bollo',
      'cedolare',
      'f24',
      'altro',
    ]);
    type('voce-appartamento', 'a3');
    type('voce-tipo', 'imu');
    // The same panel, with the fields of the IMU; the keyboard stays on the type.
    expect(outlet.querySelectorAll('.payable-panel')).toHaveLength(1);
    expect(panelTitle()).toBe('Aggiungi voce');
    expect(document.activeElement).toBe(input('voce-tipo'));
    expect([input('voce-tipo').value, input('imu-appartamento').value]).toEqual(['imu', 'a3']);
    expect(labels().slice(0, 4)).toEqual(['Tipo *', 'Appartamento *', 'Anno *', 'Pagato con']);
    // How one F24 pays several apartments: in the «i» of «Pagato con» (UI audit B 5).
    expect(
      infoText(
        outlet.querySelector<HTMLElement>('.payable-panel') ?? outlet,
        'Informazioni su Pagato con',
      ),
    ).toBe('Un F24 può pagare l’IMU di più appartamenti: allora hanno le stesse rate.');
    expect(outlet.querySelector('#imu-gruppo-aiuto')).toBeNull();
    expect(outlet.querySelector('.payable-panel > .field-help')?.textContent).toBe(
      'Le rate compaiono tra le scadenze; se quell’anno c’è già, qui la modifichi. Va nel registro delle modifiche: si annulla da Cronologia.',
    );
    type('imu-anno', '2031');
    type('imu-rata-1-importo', '120,00');
    await submit();
    // The write of the IMU, never the one of an item typed by hand.
    expect(actions.add).not.toHaveBeenCalled();
    expect(actions.imu).toHaveBeenCalledExactlyOnceWith({
      apartmentId: 'a3',
      apartment: 'Vicolo del Pozzo 7',
      year: '2031',
      group: 'g3',
      rates: [{ expected: 12000 }],
    });
  });

  it('another type brings back the fields of an item; «Modifica» offers no IMU (R573)', () => {
    renderPayables(outlet, ready(ROWS));
    press('Tutte');
    imuButton().click();
    type('imu-appartamento', 'a3');
    type('voce-tipo', 'bollo');
    expect(panelTitle()).toBe('Aggiungi voce');
    expect([input('voce-tipo').value, input('voce-appartamento').value]).toEqual(['bollo', 'a3']);
    expect(document.activeElement).toBe(input('voce-tipo'));
    expect(outlet.querySelector('#imu-anno')).toBeNull();
    choose('F24', 'Modifica');
    expect(options('voce-tipo').map(([value]) => value)).not.toContain('imu');
    choose('IMU · rata 2/2 2026', 'Modifica l’IMU');
    expect(outlet.querySelector('#voce-tipo')).toBeNull();
  });

  it('«Modifica l’IMU» shows the IMU that is there, and sends what was changed (plan 51)', async () => {
    const actions = actionsOf('IMU salvata.');
    const onView = vi.fn();
    renderPayables(outlet, ready(ROWS, { actions, onView }));
    press('Tutte');
    onView.mockClear();
    choose('IMU · rata 2/2 2026', 'Modifica l’IMU');
    expect(panelTitle()).toBe('IMU dell’anno');
    // What it changes and what cannot be undone stay in sight; the rest is in the «i» (R542).
    const imu = outlet.querySelector<HTMLElement>('.payable-panel') ?? outlet;
    expect(imu.querySelector(':scope > .field-help')?.textContent).toBe(
      'Le rate compaiono tra le scadenze; se quell’anno c’è già, qui la modifichi. Va nel registro delle modifiche: si annulla da Cronologia.',
    );
    // R543: the limit of the undo is in the «i».
    expect(infoText(imu, 'Informazioni su IMU dell’anno')).toBe(
      'Gli importi dell’IMU di un appartamento per un anno, come li leggi sull’F24 o dal commercialista: Robin non li calcola.\nCon un F24 già assegnato alle rate, non si annulla un cambio del numero di rate né di con chi è pagata, salvo l’ingresso in un gruppo la cui rata era già pagata prima.',
    );
    // R543: «Totale dell’anno» keeps a short hint; how it is compared is in an «i» beside it.
    expect(imu.querySelector('#imu-totale-aiuto')?.textContent).toBe('Se conosci solo il totale.');
    expect(infoText(imu, 'Informazioni su Totale dell’anno')).toBe(
      'Robin non lo divide tra le rate: lo confronta con la somma degli F24 solo se nessuna rata ha un importo (con un F24 comune: di nessun appartamento, e ognuno ha il suo totale).',
    );
    // No hint that only says a field is optional, or how an amount is written (R543).
    expect(imu.querySelector('#imu-rata-1-importo-aiuto')).toBeNull();
    expect(input('imu-rata-1-importo').getAttribute('aria-describedby')).toBe(
      'imu-rata-1-importo-errore',
    );
    expect((input('imu-rata-1-importo') as HTMLInputElement).placeholder).toBe('0,00');
    expect(labels()).toEqual([
      'Appartamento *',
      'Anno *',
      'Pagato con',
      'Rata 1: importo atteso',
      'Rata 1: scadenza',
      'Rata 2: importo atteso',
      'Rata 2: scadenza',
      'Totale dell’anno',
    ]);
    // The first apartment of the rate that is on the screen; the group is never named.
    expect([input('imu-appartamento').value, input('imu-anno').value]).toEqual(['a1', '2026']);
    expect(options('imu-gruppo')).toEqual([
      ['g', 'Lo stesso F24 di un appartamento non più nel gruppo'],
      ['a1', 'Un F24 solo per questo appartamento'],
    ]);
    expect(outlet.querySelector<HTMLElement>('.imu-count')?.hidden).toBe(true);
    expect(
      ['imu-rata-1-importo', 'imu-rata-2-scadenza', 'imu-totale'].map((id) => input(id).value),
    ).toEqual(['800,00', '16/12/2026', '1.600,00']);
    type('imu-rata-2-importo', '810,50');
    type('imu-rata-2-scadenza', '');
    // A slip in the year does not take away what was changed.
    type('imu-anno', '202');
    type('imu-anno', '2026');
    type('imu-totale', '');
    await submit();
    expect(actions.imu).toHaveBeenCalledWith({
      apartmentId: 'a1',
      apartment: 'Via dei Tigli 4',
      year: '2026',
      group: 'g',
      rates: [{ expected: 80000, dueDate: '2026-06-16' }, { expected: 81050 }],
    });
    expect(actions.toast).toHaveBeenCalledWith('IMU salvata.');
    // A year that was there: the filters stay.
    expect(onView).not.toHaveBeenCalled();
  });

  it('«Salva» of the IMU first says what a paid rate changes; «Salva lo stesso» writes (#56)', async () => {
    const actions = {
      ...actionsOf('IMU salvata.'),
      imuEffects: vi.fn<NonNullable<PayableActions['imuEffects']>>(() =>
        Promise.resolve(['La rata 1 del 2026 ha già il suo F24.', 'Saldo tra conti: pari.']),
      ),
    };
    renderPayables(outlet, ready(ROWS, { actions }));
    press('Tutte');
    choose('IMU · rata 2/2 2026', 'Modifica l’IMU');
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    await submit();
    await settle();
    expect(actions.imuEffects).toHaveBeenCalledOnce();
    expect(actions.imu).not.toHaveBeenCalled();
    expect(texts('.imu-effects li')).toEqual([
      'La rata 1 del 2026 ha già il suo F24.',
      'Saldo tra conti: pari.',
    ]);
    expect(pressable('Salva lo stesso')).toBeDefined();
    await submit();
    expect(actions.imu).toHaveBeenCalledOnce();
    expect(actions.imuEffects).toHaveBeenCalledOnce();
  });

  it('«Salva» with nothing to say writes at the first press (#56)', async () => {
    const actions = {
      ...actionsOf('IMU salvata.'),
      imuEffects: vi.fn<NonNullable<PayableActions['imuEffects']>>(() => Promise.resolve([])),
    };
    renderPayables(outlet, ready(ROWS, { actions }));
    press('Tutte');
    choose('IMU · rata 2/2 2026', 'Modifica l’IMU');
    await submit();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.imu).toHaveBeenCalledOnce();
    expect(outlet.querySelector<HTMLElement>('.imu-effects')?.hidden).toBe(true);
  });

  it('«IMU dell’anno» starts from one empty rate; rates are added and taken away (plan 51)', async () => {
    const actions = actionsOf();
    const onView = vi.fn();
    renderPayables(outlet, ready(ROWS, { actions, onView, view: { filter: 'paid', kind: '' } }));
    imuButton().click();
    // The year of today; nothing proposed: no amount, no due date, one rate.
    expect([input('imu-appartamento').value, input('imu-anno').value]).toEqual(['a1', '2026']);
    // That pair is there: its rates show, and go when the year changes.
    expect(input('imu-rata-2-scadenza').value).toBe('16/12/2026');
    type('imu-anno', '2027');
    expect(labels()).toHaveLength(7);
    expect(pressable('Togli l’ultima rata')?.disabled).toBe(true);
    expect(
      ['imu-rata-1-importo', 'imu-rata-1-scadenza', 'imu-totale'].map((id) => input(id).value),
    ).toEqual(['', '', '']);
    expect(texts('.payable-panel [aria-live]')).toContain('Rate: 1.');
    pressIn('Aggiungi una rata');
    pressIn('Aggiungi una rata');
    pressIn('Togli l’ultima rata');
    expect(texts('.payable-panel [aria-live]')).toContain('Rate: 2.');
    // What the command does not refuse by name is stopped by the fields.
    type('imu-rata-1-importo', '0');
    type('imu-rata-1-scadenza', '31/02/2027');
    type('imu-totale', 'mille');
    await submit();
    expect(actions.imu).not.toHaveBeenCalled();
    expect(
      ['imu-rata-1-importo', 'imu-rata-1-scadenza', 'imu-totale'].map((id) => errorOf(id) !== ''),
    ).toEqual([true, true, true]);
    // A year that is not one is said; corrected, what was typed for the rates is still there.
    type('imu-anno', '27');
    await submit();
    expect(errorOf('imu-anno')).toBe('Scrivi un anno di quattro cifre, come 2026.');
    expect(actions.imu).not.toHaveBeenCalled();
    type('imu-anno', '2028');
    expect(labels()).toHaveLength(9);
    type('imu-anno', '2027');
    type('imu-rata-1-importo', '500,00');
    type('imu-rata-1-scadenza', '');
    type('imu-totale', '');
    await submit();
    expect(actions.imu).toHaveBeenCalledWith({
      apartmentId: 'a1',
      apartment: 'Via dei Tigli 4',
      year: '2027',
      // The group it had the year before.
      group: 'g',
      rates: [{ expected: 50000 }, {}],
    });
    // A new year: its rates are not paid, the list goes where they show.
    expect(onView.mock.calls).toEqual([[{ filter: 'todo', kind: '' }]]);
  });

  it('an apartment paid with the F24 of another has as many rates as that one (plan 51)', async () => {
    const actions = actionsOf();
    renderPayables(outlet, ready(ROWS, { actions }));
    imuButton().click();
    type('imu-appartamento', 'a3');
    // Its own group of the year before first; the other one by its apartments.
    expect(options('imu-gruppo')).toEqual([
      ['g3', 'Un F24 solo per questo appartamento'],
      ['g', 'Lo stesso F24 di Via dei Tigli 4 e un appartamento non più nel gruppo'],
    ]);
    expect(labels()).toHaveLength(7);
    // Three rates typed: the group has two, and two stay.
    pressIn('Aggiungi una rata');
    pressIn('Aggiungi una rata');
    expect(labels()).toHaveLength(11);
    type('imu-gruppo', 'g');
    // A slip in the year keeps the choice made.
    type('imu-anno', '202');
    type('imu-anno', '2026');
    expect(input('imu-gruppo').value).toBe('g');
    expect(labels()).toHaveLength(9);
    expect(texts('.payable-panel [aria-live]')).toContain('Rate: 2, quante ne ha lo stesso F24.');
    expect(outlet.querySelector<HTMLElement>('.imu-count')?.hidden).toBe(true);
    type('imu-gruppo', 'g3');
    expect(outlet.querySelector<HTMLElement>('.imu-count')?.hidden).toBe(false);
    type('imu-gruppo', 'g');
    await submit();
    expect(actions.imu).toHaveBeenCalledWith({
      apartmentId: 'a3',
      apartment: 'Vicolo del Pozzo 7',
      year: '2026',
      group: 'g',
      rates: [{}, {}],
    });
    // Out of a shared F24: a group of its own, with the rates free again.
    type('imu-appartamento', 'a1');
    type('imu-gruppo', 'a1');
    expect(outlet.querySelector<HTMLElement>('.imu-count')?.hidden).toBe(false);
    pressable('Togli l’ultima rata')?.focus();
    pressIn('Togli l’ultima rata');
    expect(document.activeElement).toBe(pressable('Aggiungi una rata'));
    await submit();
    expect(actions.imu).toHaveBeenLastCalledWith({
      apartmentId: 'a1',
      apartment: 'Via dei Tigli 4',
      year: '2026',
      group: 'a1',
      annualTotal: 160000,
      rates: [{ expected: 80000, dueDate: '2026-06-16' }],
    });
  });

  it('no way out is offered under a name another apartment holds (plan 51)', () => {
    const imuYears = [
      ...IMU_YEARS,
      { apartmentId: 'a3', year: '2026', group: 'a1', rates: [{}] },
    ] as ImuYearView[];
    renderPayables(outlet, ready(ROWS, { imuYears }));
    imuButton().click();
    expect(options('imu-gruppo')).toEqual([
      ['g', 'Lo stesso F24 di un appartamento non più nel gruppo'],
      ['a1', 'Lo stesso F24 di Vicolo del Pozzo 7'],
    ]);
  });

  it('«Assegna F24» offers the F24s of the accounts of the rate, and sends the one chosen (plan 52)', async () => {
    const f24 = (transactionId: string, date: string, amount: number, apartmentId: string) =>
      ({ transactionId, date, amount, apartmentId, description: 'DELEGA F24' }) as F24View;
    const f24s = [
      f24('t-new', '2026-12-15', 80000, 'a1'),
      f24('t-old', '2026-12-01', 79000, 'a2'),
      // Of an account of another apartment: not for this rate.
      f24('t-other', '2026-12-10', 80000, 'a3'),
    ];
    const actions = actionsOf('F24 assegnato.');
    const menuOf = (title: string) =>
      [...rowOf(title).querySelectorAll('[role=menuitem]')].map((b) => b.textContent);
    // Without an F24 that waits the rate has nothing to take.
    renderPayables(outlet, ready(ROWS));
    press('Tutte');
    expect(menuOf('IMU · rata 2/2 2026')).toEqual(['Modifica l’IMU']);
    // A rate that has its F24: paid, or not proved paid by its amount.
    for (const over of [
      { state: 'pagata' },
      { check: 'da-riconciliare' },
      { check: 'importo-mancante' },
    ]) {
      renderPayables(
        outlet,
        ready(
          ROWS.map((r) => (r.imu === undefined ? r : ({ ...r, ...over } as PayableRow))),
          { f24s },
        ),
      );
      press('Tutte');
      expect(menuOf(payableTitle(ROWS[1] as PayableRow))).toEqual(['Modifica l’IMU']);
    }
    renderPayables(outlet, ready(ROWS, { actions, f24s }));
    press('Tutte');
    expect(menuOf('IMU · rata 2/2 2026')).toEqual(['Assegna F24', 'Modifica l’IMU']);
    choose('IMU · rata 2/2 2026', 'Assegna F24');
    expect(panelTitle()).toBe('Assegna F24 · IMU · rata 2/2 2026');
    // The outcome of the write stays in sight; the register line is in the «i» (R542).
    const assign = outlet.querySelector<HTMLElement>('.payable-panel') ?? outlet;
    expect(assign.querySelector(':scope > .field-help')?.textContent).toMatch(
      /\. Se l’importo corrisponde all’atteso la rata risulta pagata; altrimenti resta da pagare e la riga dice perché\.$/,
    );
    // «Si annulla da Cronologia» is in the message only (UI audit B 38).
    expect(assign.querySelector('.settle-head .info-button')).toBeNull();
    // A short label; the rest, and what the list holds, in an «i» (UI audit B 5, 6).
    expect(labels()).toEqual(['F24 *', 'Ricorda il gruppo']);
    expect(infoText(assign, 'Informazioni su Ricorda il gruppo')).toBe(
      'I prossimi F24 di questo conto con la stessa controparte saranno proposti per questa rata, sempre da confermare. Si toglie da Impostazioni.',
    );
    expect(infoText(assign, 'Informazioni su F24')).toBe(
      'Gli addebiti riconosciuti come F24, o confermati come F24 in «Da rivedere», dai conti degli appartamenti di questa rata.',
    );
    expect(input('f24-ricorda').getAttribute('aria-describedby')).toBe('f24-ricorda-aiuto');
    expect((input('f24-ricorda') as HTMLInputElement).checked).toBe(true);
    expect(
      options('f24-movimento').map(([key, text]) => [key, text?.replace(/\u00a0/g, ' ')]),
    ).toEqual([
      ['', 'Scegli l’F24'],
      ['t-new', '15/12/2026 · € 800,00 · DELEGA F24 · dal conto di Via dei Tigli 4'],
      // The second apartment of the rate is not in the list of this test: said without a name.
      [
        't-old',
        '01/12/2026 · € 790,00 · DELEGA F24 · dal conto di un appartamento non più nel gruppo',
      ],
    ]);
    // Several F24s: none is chosen for the person, and «Assegna» says so.
    expect(input('f24-movimento').value).toBe('');
    await submit();
    expect(actions.f24).not.toHaveBeenCalled();
    expect(errorOf('f24-movimento')).toBe('Scegli un F24.');
    type('f24-movimento', 't-old');
    await submit();
    expect(actions.f24).toHaveBeenCalledWith({
      transactionId: 't-old',
      group: 'g',
      year: '2026',
      index: 2,
      remember: true,
    });
    expect(actions.toast).toHaveBeenCalledWith('F24 assegnato.');
    expect(actions.reload).toHaveBeenCalledOnce();
    // Unticked: «solo questa volta».
    choose('IMU · rata 2/2 2026', 'Assegna F24');
    type('f24-movimento', 't-new');
    (input('f24-ricorda') as HTMLInputElement).checked = false;
    await submit();
    expect(actions.f24).toHaveBeenLastCalledWith({
      transactionId: 't-new',
      group: 'g',
      year: '2026',
      index: 2,
      remember: false,
    });
    // One only: it is the one.
    renderPayables(outlet, ready(ROWS, { f24s: f24s.slice(0, 1) }));
    press('Tutte');
    choose('IMU · rata 2/2 2026', 'Assegna F24');
    expect(options('f24-movimento').map(([key]) => key)).toEqual(['t-new']);
    expect(input('f24-movimento').value).toBe('t-new');
  });

  it('«Assegna F24» chooses the F24 a learnt rule suggests for this rate, only if it is one (#58)', () => {
    const f24 = (transactionId: string, rateIndex: number, apartmentId = 'a1') =>
      ({
        transactionId,
        date: '2026-12-15',
        amount: 80000,
        apartmentId,
        description: 'DELEGA F24',
        suggested: { f24Group: 'g', year: '2026', rateIndex },
      }) as F24View;
    const open = (f24s: F24View[]) => {
      renderPayables(outlet, ready(ROWS, { actions: actionsOf('x'), f24s }));
      press('Tutte');
      choose('IMU · rata 2/2 2026', 'Assegna F24');
    };
    // One suggested for this rate (index 2), one for another rate.
    open([f24('t-a', 2), f24('t-b', 1)]);
    expect(input('f24-movimento').value).toBe('t-a');
    expect(
      options('f24-movimento').map(([, text]) => text?.includes('riconosciuto da Robin')),
    ).toEqual([false, true, false]);
    // Two suggested: none is chosen.
    open([f24('t-a', 2), f24('t-c', 2)]);
    expect(input('f24-movimento').value).toBe('');
  });
});
