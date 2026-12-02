import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents } from '@bollette/core';
import { payableSign, payableTitle, paymentText, renderPayables } from '../src/payables';
import type { PayableRow } from '../src/payables-data';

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
    expected: 10104 as Cents,
    paidOn: '2026-11-16',
  }),
].map((r) => ({ ...r, key: `${r.source}:${r.id}` }));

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
    renderPayables(outlet, { kind: 'ready', rows: ROWS });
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
    ).toEqual(['Voce', 'Scadenza', 'Importo', 'Stato', 'Pagamento']);
    const rows = [...outlet.querySelectorAll('tbody tr')];
    const cells = (r: Element) =>
      [...r.querySelectorAll('th, td')].map((c) => c.textContent?.replace(/\u00a0/g, ' ') ?? '');
    expect(rows.map(cells)).toEqual([
      ['Imposta di registroVicolo del Pozzo 7 · a nome di Paolo', '30/10/2026', '€ 67,00', '', '—'],
      [
        'IMU · rata 2/2 2026Via dei Tigli 4 e Corte degli Olmi 2 · a nome di Elena',
        '16/12/2026',
        '€ 800,00',
        '',
        '—',
      ],
      [
        'Condominio · rata 2/3 2026-27Via dei Tigli 4 · a nome di Elena',
        '05/12/2026',
        '€ 386,00',
        '',
        '—',
      ],
      ['F24Vicolo del Pozzo 7 · a nome di Paolo', '31/01/2027', '—', '', '—'],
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
    ).toEqual(['Senza importo', 'Nessun pagamento']);
    expect(texts('.page-note')[0]).toMatch(/^Robin non compila l'F24/);
  });

  it('shows what was paid, the latest first, and everything', () => {
    renderPayables(outlet, { kind: 'ready', rows: ROWS });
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
    renderPayables(outlet, { kind: 'ready', rows: ROWS });
    const kind = outlet.querySelector<HTMLSelectElement>('select[aria-label="Tipo"]');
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
    renderPayables(outlet, { kind: 'ready', rows: [row({ apartments: [], taxpayers: [] })] });
    expect(texts('tbody .list-detail')).toEqual(['appartamento non più nel gruppo']);
  });

  it('says when there is nothing to do, and when there is nothing at all', () => {
    renderPayables(outlet, { kind: 'ready', rows: ROWS.filter((r) => r.state === 'pagata') });
    expect(texts('p.muted:not([hidden])')).toContain('Niente da fare: tutte le voci sono pagate.');
    renderPayables(outlet, { kind: 'ready', rows: [] });
    expect(outlet.querySelector('table')).toBeNull();
    expect(outlet.querySelector('.chip-toggle')).toBeNull();
    expect(texts('p.muted')).toContain(
      'Nessuna voce. Le rate di IMU, condominio e TARI compaiono qui quando sono registrate.',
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
