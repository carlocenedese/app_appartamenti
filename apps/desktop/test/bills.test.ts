import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, TariDebit, YearMonth } from '@bollette/core';
import { billTitle, debitText, renderBills } from '../src/bills';
import { infoText } from './helpers/info';
import type { BillRow, BillsList } from '../src/bills-data';
import type { BillsState } from '../src/bills';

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
      amount: c(8947),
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
    // R547: a bill counted as paid by hand.
    expect(
      debitText(
        row({ debitDates: [d('2025-01-05')], state: 'paid', byHand: { date: d('2025-01-05') } }),
      ),
    ).toBe('Pagata a mano il 05/01/2025');
  });
});

/** The TARI of `list()` with the data of its note (R609): one notice for two apartments. */
const withTari = (over: Partial<TariDebit> = {}): BillsList => {
  const months = { from: ym('2026-09'), to: ym('2026-12') };
  const tari: TariDebit = {
    issueDate: d('2026-10-05'),
    ...months,
    total: c(16500),
    commission: c(0),
    date: d('2026-11-16'),
    share: c(8947),
    payer: { id: 'a1', name: 'Appartamento Uno' },
    parts: [
      {
        apartmentId: 'a1',
        apartmentName: 'Appartamento Uno',
        ...months,
        inNotice: c(9003),
        share: c(8947),
      },
      {
        apartmentId: 'a2',
        apartmentName: 'Appartamento Due',
        ...months,
        inNotice: c(7600),
        share: c(7553),
      },
    ],
    debts: [
      {
        apartmentId: 'a2',
        apartmentName: 'Appartamento Due',
        amount: c(7553),
        commission: c(0),
      },
    ],
    ...over,
  };
  const all = list();
  return { ...all, rows: all.rows.map((r) => (r.id === 'i1' ? { ...r, tari } : r)) };
};
const drawTari = (over: Partial<TariDebit> = {}): HTMLButtonElement => {
  renderBills(outlet, { kind: 'ready', list: withTari(over), annual: true });
  const info = outlet.querySelector<HTMLButtonElement>('button[aria-controls="tari-quota"]');
  if (info === null) throw new Error('no «i»');
  return info;
};
/** The detail open: its lines, its table by row, its last sentence (non-breaking spaces as spaces). */
const detail = () => {
  const plain = (n: Element | null) => n?.textContent?.replace(/\u00a0/g, ' ');
  const panel = outlet.querySelector('#tari-quota');
  return {
    lines: [...(panel?.querySelectorAll('dl > *') ?? [])].map(plain),
    table: [...(panel?.querySelectorAll('tr') ?? [])].map((tr) => [...tr.children].map(plain)),
    owes: [...(panel?.querySelectorAll('p') ?? [])].map(plain),
  };
};

describe('the note of a TARI notice (R609)', () => {
  it('opens under the row: notice, months, debit, the split and who owes whom', () => {
    const info = drawTari();
    expect(outlet.querySelectorAll('button[aria-controls="tari-quota"]')).toHaveLength(1);
    expect(info.getAttribute('aria-label')).toBe(
      'Come è calcolata la quota: TARI · avviso 3/3 2026',
    );
    expect(info.getAttribute('aria-expanded')).toBe('false');
    info.click();
    expect(info.getAttribute('aria-expanded')).toBe('true');
    expect(info.closest('tr')?.nextElementSibling?.querySelector('#tari-quota')).not.toBeNull();
    const title = outlet.querySelector('#tari-quota h2');
    expect(title?.textContent).toBe('Come è calcolata la quota');
    expect(document.activeElement).toBe(title);
    expect(detail()).toEqual({
      lines: [
        'Avviso',
        'emesso il 05/10/2026',
        'Mesi assegnati',
        'settembre–dicembre 2026',
        'Addebito',
        '€ 165,00 il 16/11/2026, conto Appartamento Uno',
      ],
      table: [
        ['Appartamento', "Nell'avviso", "Quota dell'addebito"],
        ['Appartamento Uno', '€ 90,03', '€ 89,47'],
        ['Appartamento Due', '€ 76,00', '€ 75,53'],
      ],
      owes: ['Appartamento Due deve € 75,53 a Appartamento Uno.'],
    });
  });

  it('closes with the «i» or Esc, the focus back on the «i»', () => {
    const info = drawTari();
    info.click();
    info.click();
    expect(outlet.querySelector('#tari-quota')).toBeNull();
    expect(info.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(info);
    info.click();
    outlet
      .querySelector('#tari-quota')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('#tari-quota')).toBeNull();
    expect(info.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(info);
  });

  it('has only the lines for one apartment, and no line for an issue date not known', () => {
    const [part] = withTari().rows[2]?.tari?.parts ?? [];
    if (part === undefined) throw new Error('no part');
    drawTari({ issueDate: undefined, parts: [part], debts: [] }).click();
    expect(detail()).toEqual({
      lines: [
        'Mesi assegnati',
        'settembre–dicembre 2026',
        'Addebito',
        '€ 165,00 il 16/11/2026, conto Appartamento Uno',
      ],
      table: [],
      owes: [],
    });
  });

  it('R611: shows the part of a utility not in Robin beside the one apartment', () => {
    const [part] = withTari().rows[2]?.tari?.parts ?? [];
    if (part === undefined) throw new Error('no part');
    drawTari({
      parts: [part],
      debts: [],
      outside: { inNotice: c(4000), share: c(5000) },
    }).click();
    const text = outlet.querySelector('#tari-quota tbody')?.textContent?.replace(/\u00a0/g, ' ');
    expect(text).toBe('Appartamento Uno€ 90,03€ 89,47Non in Robin€ 40,00€ 50,00');
  });

  it('says the number of the notice when it is known', () => {
    const notice = (over: Partial<TariDebit>) => {
      drawTari(over).click();
      return detail().lines.slice(0, 2);
    };
    const number = '2026/1/00000';
    expect(notice({ number })).toEqual(['Avviso', '2026/1/00000 del 05/10/2026']);
    expect(notice({ number, issueDate: undefined })).toEqual(['Avviso', '2026/1/00000']);
  });

  it('names the months of each part when they differ', () => {
    const [one, two] = withTari().rows[2]?.tari?.parts ?? [];
    if (one === undefined || two === undefined) throw new Error('no parts');
    drawTari({
      parts: [
        one,
        { ...two, to: ym('2026-10'), share: c(4000) },
        { ...two, from: ym('2026-11'), share: c(4496) },
      ],
    }).click();
    expect(detail().table.map((r) => r[0])).toEqual([
      'Appartamento',
      'Appartamento Uno, settembre–dicembre 2026',
      'Appartamento Due, settembre–ottobre 2026',
      'Appartamento Due, novembre–dicembre 2026',
    ]);
  });

  it('says the commission in the debt, one line for each apartment that owes', () => {
    const debt = (id: string, name: string, amount: number, commission: number) => ({
      apartmentId: id,
      apartmentName: name,
      amount: c(amount),
      commission: c(commission),
    });
    const debts = [debt('a2', 'Appartamento Due', 7590, 37), debt('a3', 'Appartamento Tre', 9, 0)];
    drawTari({ debts }).click();
    expect(detail().owes).toEqual([
      'Appartamento Due deve € 75,90 a Appartamento Uno (di cui € 0,37 di commissione).',
      'Appartamento Tre deve € 0,09 a Appartamento Uno.',
    ]);
  });

  it('says the debt of a notice of one apartment paid from the account of another', () => {
    const two = withTari().rows[2]?.tari?.parts[1];
    if (two === undefined) throw new Error('no part');
    drawTari({ parts: [two] }).click();
    expect(detail().table).toEqual([]);
    expect(detail().owes).toEqual(['Appartamento Due deve € 75,53 a Appartamento Uno.']);
  });

  it('closes with Esc from the «i» too, after the Esc that closes its tooltip', () => {
    const info = drawTari();
    info.click();
    info.focus();
    const esc = () =>
      info.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    esc();
    esc();
    expect(outlet.querySelector('#tari-quota')).toBeNull();
    expect(info.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(info);
    // Closed, Esc opens nothing.
    esc();
    expect(outlet.querySelector('#tari-quota')).toBeNull();
  });

  it('gives way to another «i» and to «Segna pagata»: one panel, the first «i» closed', () => {
    const all = withTari();
    const tari = all.rows[2];
    if (tari === undefined) throw new Error('no TARI');
    const paid = () => {
      const panel = document.createElement('section');
      panel.id = 'segna-pagata';
      panel.append(document.createElement('h2'));
      return panel;
    };
    renderBills(
      outlet,
      { kind: 'ready', list: { ...all, rows: [...all.rows, { ...tari, id: 'i2' }] }, annual: true },
      undefined,
      undefined,
      undefined,
      { panel: paid, paid },
    );
    const [one, two] = [
      ...outlet.querySelectorAll<HTMLButtonElement>('button[aria-controls="tari-quota"]'),
    ];
    const expanded = () => [one, two].map((n) => n?.getAttribute('aria-expanded'));
    one?.click();
    expect(expanded()).toEqual(['true', 'false']);
    two?.click();
    expect(expanded()).toEqual(['false', 'true']);
    expect(outlet.querySelectorAll('#tari-quota')).toHaveLength(1);
    outlet.querySelector<HTMLButtonElement>('button[aria-label^="Segna pagata"]')?.click();
    expect(outlet.querySelector('#segna-pagata')).not.toBeNull();
    expect(outlet.querySelector('#tari-quota')).toBeNull();
    expect(expanded()).toEqual(['false', 'false']);
  });

  it('names the € of «Segna pagata» in the house tooltip, never `title`, as in «Scadenze» (audit SCREENS-4)', () => {
    const paid = () => {
      const panel = document.createElement('section');
      panel.append(document.createElement('h2'));
      return panel;
    };
    renderBills(
      outlet,
      { kind: 'ready', list: list(), annual: true },
      undefined,
      undefined,
      undefined,
      {
        panel: paid,
        paid,
      },
    );
    const euro = outlet.querySelector<HTMLButtonElement>('button[aria-label^="Segna pagata"]');
    expect(euro?.classList.contains('icon-action')).toBe(true);
    expect(euro?.getAttribute('title')).toBeNull();
    expect(euro?.querySelector('[title]')).toBeNull();
    expect(euro?.parentElement?.querySelector('[role=tooltip]')?.textContent).toBe(
      'In attesa di pagamento · Segna pagata',
    );
  });

  it('has no «i» without the data of the note', () => {
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    expect(outlet.querySelector('[aria-controls="tari-quota"]')).toBeNull();
  });
});

describe('renderBills', () => {
  it('shows the note of a bill paid by hand under its title (R547)', () => {
    const one = list();
    one.rows = [
      row({
        state: 'paid',
        debitDates: [d('2026-11-18')],
        byHand: { date: d('2026-11-18'), note: 'In posta' },
      }),
      row({
        id: 'b2',
        state: 'paid',
        debitDates: [d('2026-11-18')],
        byHand: { date: d('2026-11-18') },
      }),
    ];
    renderBills(outlet, { kind: 'ready', list: one, annual: true });
    expect(texts('.bill-hand-note')).toEqual(['In posta']);
    expect(texts('td.debit')).toEqual([
      'Pagata a mano il 18/11/2026',
      'Pagata a mano il 18/11/2026',
    ]);
  });

  it('shows the period, the box and a row for each item with its named sign', () => {
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    expect(texts('.period-chip')).toEqual(['Annualità 2026-27']);
    expect(texts('.rent-box .figure-value')).toEqual(['€ 271,74', '€ 128,94', '€ 142,80']);
    expect(texts('.rent-box .figure-label')).toEqual([
      "Bollette dell'annualità",
      '3 voci da ottobre',
      'Contano nel conguaglio',
      'In attesa di pagamento',
      // The count is data: it stays under its figure (R603 round 1, I5).
      '1 voce',
    ]);
    // Choice 20 (R603): what the figures mean is in the «i» of the tab, word for word.
    expect(infoText(outlet, 'Informazioni su Bollette')).toBe(
      "Ordinate dalla più recente. Le annualità precedenti sono nello Storico.\n«Contano nel conguaglio»: le bollette pagate, nell'estratto conto o segnate a mano.\n«In attesa di pagamento»: fuori dal conguaglio finché non c'è l'addebito.",
    );
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(4);
    expect(rows[0]?.querySelector('.bill-category')?.getAttribute('aria-label')).toBe('Luce');
    expect(texts('tbody .list-detail')[0]).toBe('ottobre–novembre 2026');
    expect(
      rows.map((r) => r.querySelector('.state [role=img]')?.getAttribute('aria-label')),
    ).toEqual(['In attesa di pagamento', 'Importo diverso', 'Pagata', 'Fuori conguaglio']);
    // R585: a € coloured by the state. R605: the columns Bolletta, Importo, Stato, Addebito.
    expect(rows.map((r) => r.querySelector('.state .bill-euro')?.classList[2])).toEqual([
      'bill-euro-todo',
      'bill-euro-different',
      'bill-euro-ok',
      'bill-euro-none',
    ]);
    expect([...(rows[0]?.children ?? [])].map((c) => c.className)).toEqual([
      '',
      'num',
      'state',
      'debit',
    ]);
    expect([...outlet.querySelectorAll('thead th')].map((t) => t.firstChild?.textContent)).toEqual([
      'Bolletta',
      'Importo',
      'Stato',
      'Addebito',
    ]);
    expect(rows[3]?.querySelector('.amount.negative')?.textContent).toBe('- € 5,00');
    expect(texts('.bills-filters > .muted')).toEqual(['4 bollette']);
    expect(outlet.querySelector('#bills-legend')?.textContent).toContain('Fuori conguaglio');
    expect(
      [...outlet.querySelectorAll('#bills-legend .legend-item')].map((i) => i.textContent),
    ).toEqual([
      'Pagata',
      'In attesa di pagamento · Da verificare · Da controllare',
      'Importo diverso',
      'Fuori conguaglio · Nota di credito',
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
    // No count in the options: the live count beside the filters says it (UI audit B 9).
    expect([...kind.options].map((o) => o.text)).toEqual([
      'Tipologia: tutte',
      'Luce',
      'Internet',
      'Altro',
      'TARI',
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
    expect(texts('.page-note')).toEqual([]);
    expect(infoText(outlet, 'Informazioni su Bollette')).toMatch(/^Ordinate dalla più recente\.\n/);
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
    expect(infoText(outlet, 'Informazioni su Bollette')).toMatch(
      /^Ordinate dalla più recente\. Le annualità precedenti si scelgono nel periodo\.\n/,
    );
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

  it('offers a lease year cut by a change of tenants whole, before its parts (R550)', () => {
    const part = (label: string, from: string, to: string) => ({
      label,
      from: ym(from),
      to: ym(to),
      settlement: 'annuale' as const,
    });
    renderBills(outlet, {
      kind: 'ready',
      list: { ...list(), label: '2026-27, da aprile', from: ym('2027-04'), to: ym('2027-09') },
      annual: true,
      periods: [
        part('2025-26', '2025-10', '2026-09'),
        part('2026-27, fino a marzo', '2026-10', '2027-03'),
        part('2026-27, da aprile', '2027-04', '2027-09'),
      ],
      onPeriod: vi.fn(),
    });
    const choice = outlet.querySelector<HTMLSelectElement>('select[aria-label="Periodo"]');
    expect([...(choice?.options ?? [])].map((o) => [o.value, o.text])).toEqual([
      ['2025-26', 'Annualità 2025-26'],
      ['annualita:2026-27', 'Annualità 2026-27'],
      ['2026-27, fino a marzo', 'Annualità 2026-27, fino a marzo'],
      ['2026-27, da aprile', 'Annualità 2026-27, da aprile'],
    ]);
    expect(choice?.value).toBe('2026-27, da aprile');
  });

  it('offers each lease year of quarters whole, before its quarters (user1, 16 Dec 2026)', () => {
    const onPeriod = vi.fn();
    const q = (label: string, from: string, to: string) => ({
      label,
      from: ym(from),
      to: ym(to),
      settlement: 'trimestrale' as const,
    });
    const periods = [
      q('2024-25, 1° trimestre', '2024-10', '2024-12'),
      q('2024-25, 2° trimestre', '2025-01', '2025-03'),
      q('2025-26, 1° trimestre', '2025-10', '2025-12'),
    ];
    renderBills(outlet, {
      kind: 'ready',
      list: { ...list(), label: 'annualita:2024-25', from: ym('2024-10'), to: ym('2025-09') },
      annual: false,
      periods,
      onPeriod,
    });
    const choice = outlet.querySelector<HTMLSelectElement>('select[aria-label="Periodo"]');
    expect([...(choice?.options ?? [])].map((o) => [o.value, o.text])).toEqual([
      ['annualita:2024-25', 'Annualità 2024-25'],
      ['2024-25, 1° trimestre', '2024-25, 1° trimestre'],
      ['2024-25, 2° trimestre', '2024-25, 2° trimestre'],
      // Its months all in 2025: the year alone, as an annualità shows it.
      ['annualita:2025-26', 'Annualità 2025'],
      ['2025-26, 1° trimestre', '2025-26, 1° trimestre'],
    ]);
    expect(choice?.value).toBe('annualita:2024-25');
    expect(texts('.figure-label')[0]).toBe("Bollette dell'annualità");
    renderBills(outlet, {
      kind: 'ready',
      list: { ...list(), label: 'annualita:2024-25', rows: [] },
      annual: false,
      periods,
      onPeriod,
    });
    expect(texts('p.muted')[0]).toContain('Nessuna bolletta nell’annualità 2024-25.');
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
    // R585: an icon, a file «PDF» beside the title, named on hover by the house tooltip (R603).
    expect([buttons[0]?.textContent, buttons[0]?.title]).toEqual(['', '']);
    expect(buttons[0]?.closest('.icon-action-host')?.textContent).toContain('Apri il PDF');
    expect(buttons[0]?.querySelector('.icon-file-pdf')).not.toBeNull();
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
    // R585: on the line of the months.
    expect(texts('tbody .list-detail')[1]).toBe(
      'ottobre–novembre 2026 · A cavallo con un altro periodo',
    );
  });

  it('choice 4 (R603): the period first, «Aggiungi bolletta» the one primary, the folders in «⋯»', () => {
    const importPdfs = vi.fn();
    const openInbox = vi.fn();
    const add = { panel: () => document.createElement('section') } as never;
    renderBills(
      outlet,
      { kind: 'ready', list: list(), annual: true },
      importPdfs,
      openInbox,
      undefined,
      add,
    );
    const top = outlet.querySelector('.condo-bar');
    const bar = outlet.querySelector('.bills-actions');
    expect(top?.compareDocumentPosition(bar as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(outlet.querySelectorAll('.btn-primary')).toHaveLength(1);
    expect(texts('.bills-actions [role=menuitem]')).toEqual([
      'Importa da un’altra cartella',
      'Apri la cartella Da_smistare',
    ]);
    const items = [...outlet.querySelectorAll<HTMLButtonElement>('.bills-actions [role=menuitem]')];
    items[1]?.click();
    expect(openInbox).toHaveBeenCalledOnce();
    // Choice 25: an empty period is Robin asleep.
    renderBills(outlet, { kind: 'ready', list: { ...list(), rows: [] }, annual: true });
    expect(outlet.querySelector('.empty-state .robin-sleep')).not.toBeNull();
  });

  it('offers «Importa da un’altra cartella» once loaded, with no folder to choose (plan 94)', () => {
    const importPdfs = vi.fn();
    renderBills(outlet, { kind: 'no-period' }, importPdfs);
    // Choice 4 (R603): in the «⋯» of the folders, not a button of its own.
    expect(texts('.bills-actions [role=menuitem]')).toEqual(['Importa da un’altra cartella']);
    expect(outlet.querySelector('select')).toBeNull();
    outlet.querySelector<HTMLButtonElement>('.bills-actions [role=menuitem]')?.click();
    expect(importPdfs).toHaveBeenCalledOnce();
    renderBills(outlet, { kind: 'loading' }, importPdfs);
    expect(outlet.querySelector('.bills-actions')).toBeNull();
    renderBills(outlet, { kind: 'ready', list: list(), annual: true });
    expect(outlet.querySelector('.bills-actions')).toBeNull();
  });
});
