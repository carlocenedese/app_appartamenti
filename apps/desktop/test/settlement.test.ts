import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate } from '@bollette/core';
import { renderSettlement } from '../src/settlement';
import type { SettlementActions, SettlementState } from '../src/settlement';
import type { PeriodChoice, SettlementView, TenantRow } from '../src/settlement-data';
import { infoText } from './helpers/info';

const c = (n: number) => n as Cents;
const row = (over: Partial<TenantRow>): TenantRow => ({
  tenantId: 't',
  name: 'Marco T.',
  months: 12,
  costs: c(41860),
  forfait: c(36000),
  due: c(5860),
  remaining: c(5860),
  state: 'da-pagare',
  settle: { main: c(5860), supplementary: c(0) },
  ...over,
});
const view = (over: Partial<SettlementView> = {}): SettlementView => ({
  label: '2025-26',
  from: '2025-10' as SettlementView['from'],
  to: '2026-09' as SettlementView['to'],
  step: { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 1 },
  costs: c(187300),
  forfait: c(174000),
  difference: c(13300),
  items: 31,
  pending: 0,
  bills: 31,
  unassigned: c(0),
  toReceive: { amount: c(5860), names: ['Marco T.'] },
  toReturn: { amount: c(5460), names: ['Anna V.'], deposit: ['Anna V.'] },
  rows: [
    row({ tenantId: 't1' }),
    row({
      tenantId: 't2',
      name: 'Anna V.',
      due: c(-5460),
      remaining: c(-5460),
      state: 'deposit',
      settle: undefined,
    }),
    row({
      tenantId: 't3',
      name: 'Irene C.',
      due: c(8685),
      paid: c(8685),
      remaining: c(0),
      state: 'saldato',
      settle: undefined,
    }),
  ],
  categories: [
    { category: 'elettricita', amount: c(61240), count: 6 },
    { category: 'tari', amount: c(21300), count: 3 },
  ],
  ...over,
});
const PERIODS: PeriodChoice[] = [
  { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
  { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
] as PeriodChoice[];

let outlet: HTMLElement;
let actions: { [K in keyof SettlementActions]: ReturnType<typeof vi.fn> };
const ok = (text: string) => Promise.resolve({ ok: true as const, text });
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  actions = {
    period: vi.fn(),
    markSent: vi.fn(() => ok('Conguaglio segnato come inviato.')),
    markSettled: vi.fn(() => ok('Saldo di Marco T. segnato.')),
    copy: vi.fn(() => ok('Testo copiato.')),
    saveMessage: vi.fn(() => ok('Messaggio salvato in Y.')),
    close: vi.fn(() => ok('Conguaglio chiuso.')),
    reopen: vi.fn(() => ok('Conguaglio riaperto: il calcolo è di nuovo provvisorio.')),
    toast: vi.fn(),
    reload: vi.fn(),
  };
});
const draw = (over: Partial<SettlementView> = {}, billsPeriod = '2025-26') =>
  renderSettlement(outlet, {
    kind: 'ready',
    view: view(over),
    periods: PERIODS,
    apartmentId: 'a1',
    apartmentName: 'Via dei Tigli',
    today: '2026-11-24' as ISODate,
    actions: actions as unknown as SettlementActions,
    billsPeriod,
  });
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');
const button = (name: string) => {
  const found = [...outlet.querySelectorAll('button')].find((b) => b.textContent === name);
  if (found === undefined) throw new Error(name);
  return found;
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('renderSettlement', () => {
  it('shows the period, the steps and the two boxes of what is left', () => {
    draw();
    const period = outlet.querySelector<HTMLSelectElement>('.settlement-bar select');
    expect(period?.value).toBe('2025-26');
    expect([...(period?.options ?? [])].map((o) => o.text)).toEqual([
      'Annualità 2025-26',
      'Annualità 2026-27',
    ]);
    expect(texts('.steps .step-text')).toEqual([
      'Chiuso il 12/10/2026',
      'Inviato il 15/10/2026',
      'Saldato: 1/3',
    ]);
    expect(texts('.settlement-box .figure-value')).toEqual([
      '€ 1.873,00',
      '€ 1.740,00',
      '€ 133,00',
      '€ 58,60',
      '€ 54,60',
    ]);
    expect(texts('.settlement-box .figure-label')).toContain('da Marco');
    expect(texts('.settlement-box .figure-label')).toContain('ad Anna, con la caparra');
    expect(texts('.section-head .muted')).toEqual(['3 inquilini · 36 mesi di presenza']);
    // Only the one leaving goes with the deposit.
    draw({
      toReturn: { amount: c(5560), names: ['Anna V.', 'Irene C.'], deposit: ['Anna V.'] },
    });
    expect(texts('.settlement-box .figure-label')).toContain(
      'ad Anna\u00a0(con\u00a0la\u00a0caparra) e Irene',
    );
    // Two tenants of one first name: the full names (prova app).
    draw({
      toReceive: { amount: c(100), names: ['Prova 2', 'Prova 3'] },
      toReturn: { amount: c(5560), names: ['Prova 4', 'Prova 5'], deposit: ['Prova 4'] },
    });
    expect(texts('.settlement-box .figure-label')).toContain('da Prova 2 e Prova 3');
    expect(texts('.settlement-box .figure-label')).toContain(
      'a Prova 4\u00a0(con\u00a0la\u00a0caparra) e Prova 5',
    );
    // One to receive from, one to pay back, of one first name: decided over all the tenants.
    draw({
      toReceive: { amount: c(100), names: ['Prova 2'] },
      toReturn: { amount: c(200), names: ['Prova 3'], deposit: [] },
      rows: [row({ tenantId: 't2', name: 'Prova 2' }), row({ tenantId: 't3', name: 'Prova 3' })],
    });
    expect(texts('.settlement-box .figure-label')).toContain('da Prova 2');
    expect(texts('.settlement-box .figure-label')).toContain('a Prova 3');
    // Different first names keep the short ones.
    draw({
      toReceive: { amount: c(100), names: ['Marco T.'] },
      toReturn: { amount: c(200), names: ['Anna V.'], deposit: [] },
    });
    expect(texts('.settlement-box .figure-label')).toContain('da Marco');
    expect(texts('.settlement-box .figure-label')).toContain('ad Anna');
  });

  it('draws a row for each tenant with its sign, the total and the details on demand', () => {
    draw();
    const rows = [
      ...outlet.querySelectorAll<HTMLTableRowElement>('tbody tr:not(.settlement-detail)'),
    ];
    expect(rows.map((r) => r.querySelector('[role=img]')?.getAttribute('aria-label'))).toEqual([
      'Da incassare',
      'Si restituisce con la caparra',
      'Saldato',
    ]);
    expect(outlet.textContent).toContain('Da incassare');
    expect(rows[1]?.querySelector('.amount.negative')?.textContent).toBe('- € 54,60');
    expect(rows[1]?.textContent).toContain('Si restituisce con la caparra');
    expect(rows[0]?.textContent).toContain('—');
    // The rule of 26 November (choice 6): «Differenza» is in the box, the total of «Dovuto» is «—».
    expect(texts('tfoot td')).toEqual(['—', '€ 86,85', '—', '', '']);
    const more = rows[0]?.querySelector('button');
    const detail = rows[0]?.nextElementSibling as HTMLElement;
    expect(detail.hidden).toBe(true);
    more?.click();
    expect(more?.getAttribute('aria-expanded')).toBe('true');
    expect(detail.hidden).toBe(false);
    expect(detail.textContent).toContain('Quota costi € 418,60');
    expect(detail.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti/a1/bollette');
  });

  it('lists the bills by kind and writes the message, with copy and save', async () => {
    draw();
    expect(texts('.category-row .list-detail')).toEqual(['6 bollette', '3 avvisi']);
    expect(texts('.message-text')[0]).toMatch(/^Ciao a tutti, ecco il conguaglio 2025-26/);
    // The notes are in the «i» of the message and of the tab (R542), not on the page.
    expect(texts('.page-note').join()).not.toMatch(/L'invio|Nel conguaglio entrano/);
    // Its «i» said only what Robin does not do: gone (16 Dec 2026).
    expect(infoText(outlet, 'Informazioni su Messaggio agli inquilini')).toBeUndefined();
    expect(
      infoText(outlet.querySelector('.settlement-bar') ?? outlet, 'Informazioni su Conguaglio'),
    ).toBe(
      "Nel conguaglio entrano solo le voci trovate nell'estratto conto. «Saldato» lo segni tu.",
    );
    button('Copia il testo').click();
    await flush();
    expect(actions.copy).toHaveBeenCalledWith(expect.stringContaining('Da pagare: Marco'));
    expect(actions.toast).toHaveBeenCalledWith('Testo copiato.');
    button('Salva come .txt').click();
    await flush();
    expect(actions.saveMessage).toHaveBeenCalled();
  });

  it('marks sent, saying the outcome and reading again', async () => {
    draw({ step: { state: 'closed', closedOn: '2026-10-12', settled: 0 } });
    expect(texts('.steps .step-text')[1]).toBe('Da inviare');
    button('Segna inviato').click();
    await flush();
    expect(actions.markSent).toHaveBeenCalledOnce();
    expect(actions.reload).toHaveBeenCalledOnce();
  });

  it('choice 7: no «Esporta Excel», a link to the «Excel» tab (the same period, shared)', () => {
    draw();
    expect(texts('button')).not.toContain('Esporta Excel');
    const link = outlet.querySelector<HTMLAnchorElement>('.settlement-bar a.link');
    expect(link?.textContent).toBe('Vai alla scheda Excel');
    expect(link?.getAttribute('href')).toBe('#/appartamenti/a1/excel');
  });

  it('choice 30: «Segna saldato» in the details of a row opens the panel on that tenant', async () => {
    const second = row({
      tenantId: 't4',
      name: 'Luca B.',
      due: c(2000),
      remaining: c(2000),
      settle: { main: c(2000), supplementary: c(0) },
    });
    const rows = [...view().rows, second];
    draw({ rows });
    // Only rows with something to mark have it: Marco and Luca.
    const marks = [
      ...outlet.querySelectorAll<HTMLButtonElement>('.settlement-detail .icon-action'),
    ];
    expect(marks.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Segna saldato: Marco T.',
      'Segna saldato: Luca B.',
    ]);
    // Its tooltip says what it does, not the word of a bill (kind `markSettled`).
    expect(marks[0]?.parentElement?.querySelector('[role=tooltip]')?.textContent).toBe(
      'Segna saldato',
    );
    marks[1]?.click();
    // Choice 11's rule: under the row it came from, not above the table.
    const under = () => outlet.querySelector('.settle-panel')?.closest('tr');
    expect(under()?.previousElementSibling?.id).toBe('dettaglio-t4');
    const who = outlet.querySelector<HTMLSelectElement>('#saldo-inquilino');
    expect(who?.value).toBe('t4');
    // The amount is the one of the tenant chosen, not of the first.
    expect(outlet.querySelector<HTMLInputElement>('#saldo-importo')?.value).toBe('20,00');
    expect(document.activeElement).toBe(outlet.querySelector('.settle-panel h2'));
    // Open already: another row switches the tenant.
    marks[0]?.click();
    expect(who?.value).toBe('t1');
    expect(outlet.querySelector<HTMLInputElement>('#saldo-importo')?.value).toBe('58,60');
    // The same panel moves under that row; one panel at a time.
    expect(under()?.previousElementSibling?.id).toBe('dettaglio-t1');
    expect(outlet.querySelectorAll('.settle-panel')).toHaveLength(1);
    // Closing gives the keyboard back to the € that asked last.
    button('Annulla').click();
    expect(document.activeElement).toBe(marks[0]);
    expect(outlet.querySelector('.settlement-panel-row')).toBeNull();
    marks[1]?.click();
    button('Segna saldato').click();
    await flush();
    const fromRow = actions.markSettled.mock.calls[0];
    // The bar path with the same tenant chosen gives the same arguments.
    draw({ rows });
    button('Segna un saldo').click();
    // From the top button: above the table, as before.
    expect(outlet.querySelector('.settle-panel')?.closest('table')).toBeNull();
    const select = outlet.querySelector<HTMLSelectElement>('#saldo-inquilino');
    if (select === null) throw new Error('no select');
    select.value = 't4';
    select.dispatchEvent(new Event('change'));
    button('Segna saldato').click();
    await flush();
    expect(actions.markSettled.mock.calls[1]).toEqual(fromRow);
    expect(fromRow?.[0]).toMatchObject({ tenantId: 't4' });
    // Closing gives the keyboard back to the icon it came from.
    draw({ rows });
    const again = outlet.querySelectorAll<HTMLButtonElement>('.settlement-detail .icon-action')[0];
    again?.click();
    button('Annulla').click();
    expect(document.activeElement).toBe(again);
  });

  it('marks a settlement from the panel, with a checked date', async () => {
    draw();
    button('Segna un saldo').click();
    const panel = outlet.querySelector('.settle-panel');
    expect(document.activeElement).toBe(panel?.querySelector('h2'));
    const who = outlet.querySelector<HTMLSelectElement>('#saldo-inquilino');
    // Anna leaves with the deposit and Irene is settled: only Marco.
    expect([...(who?.options ?? [])].map((o) => o.text)).toEqual(['Marco T. · da saldare € 58,60']);
    const date = outlet.querySelector<HTMLInputElement>('#saldo-data');
    expect(date?.value).toBe('24/11/2026');
    if (date === null) throw new Error('no date');
    date.value = '31/02/2026';
    button('Segna saldato').click();
    expect(actions.markSettled).not.toHaveBeenCalled();
    expect(outlet.querySelector('#saldo-data-errore')?.textContent).toBe(
      'Scrivi una data come 24/11/2026.',
    );
    date.value = '23/11/2026';
    button('Segna saldato').click();
    await flush();
    expect(actions.markSettled).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't1' }),
      '2026-11-23',
    );
    expect(actions.toast).toHaveBeenCalledWith('Saldo di Marco T. segnato.');
    expect(actions.reload).toHaveBeenCalledOnce();
    // Off until the data are read again.
    expect(button('Segna saldato').disabled).toBe(true);
    draw();
    button('Segna un saldo').click();
    button('Annulla').click();
    expect(outlet.querySelector('.settle-panel')).toBeNull();
    expect(document.activeElement).toBe(button('Segna un saldo'));
  });

  it('keeps the panel and its buttons after a refusal, and closes it with Escape', async () => {
    draw();
    actions.markSettled.mockResolvedValueOnce({ ok: false, text: 'I dati sono cambiati.' });
    button('Segna un saldo').click();
    button('Segna saldato').click();
    await flush();
    expect(actions.toast).toHaveBeenCalledWith('I dati sono cambiati.');
    expect(actions.reload).not.toHaveBeenCalled();
    expect(button('Segna saldato').disabled).toBe(false);
    outlet
      .querySelector('.settle-panel')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('.settle-panel')).toBeNull();
  });

  it('audit H1, H2: «Segna un saldo» is the house panel, with «i», stars and «×»', () => {
    draw();
    button('Segna un saldo').click();
    const panel = outlet.querySelector<HTMLElement>('.settle-panel');
    if (panel === null) throw new Error('no panel');
    expect(texts('.settle-panel label')).toEqual(['Inquilino *', 'Importo *', 'Data *']);
    expect(texts('.settle-panel .field-help')).toContain('* Campo obbligatorio');
    expect(texts('.settle-panel > p.field-help')).toEqual(['Via dei Tigli']);
    expect(infoText(panel, 'Informazioni su Segna un saldo · Annualità 2025-26')).toBe(
      'Robin non segna saldato da solo: lo fai tu quando ricevi o restituisci i soldi.',
    );
    // An inline panel closes with «Annulla», no «×» (choice 9, R601).
    expect(panel.querySelector('.icon-button')).toBeNull();
    // The notes of the figures are in their «i»; a negative difference is red (audit H8).
    expect(infoText(outlet, 'Informazioni su Forfait incassato')).toBe(
      'Rate mensili degli inquilini.',
    );
    draw({ difference: c(-6300) });
    const value = [...outlet.querySelectorAll('.figure')].find((f) =>
      f.textContent?.startsWith('Differenza'),
    );
    expect(value?.querySelector('.figure-value')?.className).toBe('figure-value negative');
  });

  it('gives each state its own sign and names the table (testing of 2 December)', () => {
    draw();
    const signs = [...outlet.querySelectorAll('.legend-item > *:first-child')].map(
      (s) => s.className,
    );
    expect(new Set(signs).size).toBe(signs.length);
    const table = outlet.querySelector('.settlement-table');
    const name = table?.getAttribute('aria-labelledby');
    expect(
      name === null || name === undefined ? '' : outlet.querySelector(`#${name}`)?.textContent,
    ).toBe('Inquilini');
  });

  it('opens a row from anywhere on it', () => {
    draw();
    const first = outlet.querySelector<HTMLTableRowElement>('tbody tr');
    expect(first?.classList.contains('clickable')).toBe(true);
    const detail = first?.nextElementSibling as HTMLElement;
    first?.querySelector('th')?.click();
    expect(detail.hidden).toBe(false);
    expect(first?.querySelector('button')?.getAttribute('aria-expanded')).toBe('true');
    first?.querySelector('button')?.click();
    expect(detail.hidden).toBe(true);
  });

  it('says what was paid beside what a mark closes, refuses a day after today, keeps the panel', () => {
    draw({ rows: [row({ tenantId: 't1', paid: c(2000), remaining: c(3860), state: 'parziale' })] });
    button('Segna un saldo').click();
    const who = outlet.querySelector<HTMLSelectElement>('#saldo-inquilino');
    expect([...(who?.options ?? [])].map((o) => o.text)).toEqual([
      'Marco T. · conguaglio € 58,60, già versati € 20,00',
    ]);
    const date = outlet.querySelector<HTMLInputElement>('#saldo-data');
    if (date === null) throw new Error('no date');
    date.value = '25/11/2026';
    button('Segna saldato').click();
    expect(actions.markSettled).not.toHaveBeenCalled();
    expect(outlet.querySelector('#saldo-data-errore')?.textContent).toBe(
      'La data non può essere dopo oggi.',
    );
    // A second click keeps what was chosen.
    button('Segna un saldo').click();
    expect(outlet.querySelector<HTMLInputElement>('#saldo-data')?.value).toBe('25/11/2026');
    expect(document.activeElement).toBe(outlet.querySelector('.settle-panel h2'));
  });

  it('gives the focus back to the period after a change of period', () => {
    renderSettlement(outlet, {
      kind: 'ready',
      view: view(),
      periods: PERIODS,
      apartmentId: 'a1',
      apartmentName: 'Via dei Tigli',
      today: '2026-11-24' as ISODate,
      actions: actions as unknown as SettlementActions,
      focusPeriod: true,
    });
    expect(document.activeElement).toBe(outlet.querySelector('.settlement-bar select'));
  });

  it('links to the bills only when they show this period', () => {
    draw();
    expect(new Set(texts('.settlement-detail a'))).toEqual(new Set(['Vedi le bollette']));
    expect(outlet.querySelectorAll('a.category-row')).toHaveLength(2);
    draw({}, '2026-27');
    expect(outlet.querySelector('.settlement-detail a')).toBeNull();
    expect(outlet.querySelector('a.category-row')).toBeNull();
    expect(texts('.category-row .list-detail')).toEqual(['6 bollette', '3 avvisi']);
    button('Segna un saldo').click();
    expect(outlet.querySelector('.settle-panel h2')?.textContent).toBe(
      'Segna un saldo · Annualità 2025-26',
    );
  });

  it('names the period in words when nobody is in it', () => {
    draw({ rows: [] });
    expect(texts('p.muted')).toContain('Nessun inquilino nel periodo Annualità 2025-26.');
  });

  it('keeps the choice of period when one cannot be shown', () => {
    const onPeriod = vi.fn();
    renderSettlement(outlet, {
      kind: 'period-refused',
      reason: 'ambiguous',
      label: '2025-26',
      periods: PERIODS,
      onPeriod,
    });
    expect(texts('p.muted')).toEqual([
      'Due contratti danno al periodo 2025-26 date diverse: controlla i contratti.',
    ]);
    const period = outlet.querySelector<HTMLSelectElement>('select');
    if (period === null) throw new Error('no period');
    expect(period.value).toBe('2025-26');
    period.value = '2026-27';
    period.dispatchEvent(new Event('change'));
    expect(onPeriod).toHaveBeenCalledWith('2026-27');
    renderSettlement(outlet, {
      kind: 'period-refused',
      reason: 'ambiguous',
      label: '2025-26',
      periods: PERIODS,
      onPeriod,
      focusPeriod: true,
    });
    expect(document.activeElement).toBe(outlet.querySelector('select'));
  });

  it('says what was paid only when something was, and takes a settlement on today', async () => {
    draw({
      rows: [
        row({ tenantId: 't1', paid: c(0) }),
        row({
          tenantId: 't2',
          name: 'Sofia B.',
          paid: c(2000),
          remaining: c(-6300),
          state: 'versato-in-piu',
          settle: { main: c(-4300), supplementary: c(0) },
        }),
      ],
    });
    button('Segna un saldo').click();
    const who = outlet.querySelector<HTMLSelectElement>('#saldo-inquilino');
    expect([...(who?.options ?? [])].map((o) => o.text)).toEqual([
      'Marco T. · da saldare € 58,60',
      'Sofia B. · da restituire € 43,00, già versati € 20,00',
    ]);
    const date = outlet.querySelector<HTMLInputElement>('#saldo-data');
    expect(date?.value).toBe('24/11/2026');
    button('Segna saldato').click();
    await flush();
    expect(actions.markSettled).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 't1' }),
      '2026-11-24',
    );
  });

  describe('the amount of a mark (#29)', () => {
    const open = (rows: TenantRow[]) => {
      draw({ rows });
      button('Segna un saldo').click();
    };
    const amount = () => outlet.querySelector<HTMLInputElement>('#saldo-importo');
    const type = (value: string) => {
      const input = amount();
      if (input === null) throw new Error('no amount');
      input.value = value;
    };
    const left = () => outlet.querySelector('.settle-left')?.textContent;

    it('asks for the amount, written with what is left, which follows the tenant', () => {
      open([
        row({
          tenantId: 't1',
          name: 'Inquilino Uno',
          settle: { main: c(55000), supplementary: c(0) },
        }),
        row({
          tenantId: 't2',
          name: 'Inquilino Due',
          settle: { main: c(-15000), supplementary: c(0), marked: c(-5000) },
        }),
      ]);
      expect(outlet.querySelector('label[for="saldo-importo"]')?.textContent).toBe('Importo *');
      expect(amount()?.value).toBe('550,00');
      expect(left()).toBe('Resta da segnare € 550,00');
      const who = outlet.querySelector<HTMLSelectElement>('#saldo-inquilino');
      expect([...(who?.options ?? [])].map((o) => o.text)).toEqual([
        'Inquilino Uno · da saldare € 550,00',
        'Inquilino Due · da restituire € 150,00, segnati € 50,00',
      ]);
      if (who === null) throw new Error('no select');
      who.value = 't2';
      who.dispatchEvent(new Event('change'));
      expect(amount()?.value).toBe('150,00');
      expect(left()).toBe('Resta da segnare € 150,00');
      expect(button('Segna saldato')).toBeDefined();
    });

    it('says what was already marked', () => {
      open([
        row({
          name: 'Inquilino Uno',
          settle: { main: c(25000), supplementary: c(0), marked: c(30000) },
        }),
      ]);
      expect(texts('#saldo-inquilino option')).toEqual([
        'Inquilino Uno · da saldare € 250,00, segnati € 300,00',
      ]);
    });

    it('refuses an empty or zero amount, and sends the whole without an amount', async () => {
      open([row({ tenantId: 't1', settle: { main: c(55000), supplementary: c(0) } })]);
      for (const bad of ['', '0', '0,00', 'dieci']) {
        type(bad);
        button('Segna saldato').click();
        expect(outlet.querySelector('#saldo-importo-errore')?.textContent).toBe(
          'Scrivi un importo maggiore di zero, come 67,00.',
        );
        expect(amount()?.getAttribute('aria-invalid')).toBe('true');
      }
      expect(actions.markSettled).not.toHaveBeenCalled();
      type('€ 550,00');
      button('Segna saldato').click();
      await flush();
      expect(actions.markSettled).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 't1' }),
        '2026-11-24',
      );
    });

    it('sends the mark without an amount when main and supplementary cancel out (final review I2)', async () => {
      open([row({ tenantId: 't1', settle: { main: c(4000), supplementary: c(-4000) } })]);
      expect(amount()?.value).toBe('0,00');
      button('Segna saldato').click();
      await flush();
      expect(outlet.querySelector('#saldo-importo-errore')?.textContent).toBe('');
      expect(actions.markSettled).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 't1' }),
        '2026-11-24',
      );
    });

    it('sends a part of it, and the message offers «Annulla»', async () => {
      actions.markSettled.mockResolvedValueOnce({
        ok: true,
        text: 'Saldo parziale di Marco T. segnato: restano € 250,00.',
        undo: ['op-1'],
      });
      open([row({ tenantId: 't1', settle: { main: c(55000), supplementary: c(0) } })]);
      type('300');
      button('Segna saldato').click();
      await flush();
      expect(actions.markSettled).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 't1' }),
        '2026-11-24',
        30000,
      );
      expect(actions.toast).toHaveBeenCalledWith(
        'Saldo parziale di Marco T. segnato: restano € 250,00.',
        ['op-1'],
      );
    });

    it('is the house amount field: no € sign, placeholder «0,00», the date with its hint (audit SCREENS-3)', () => {
      open([row({ tenantId: 't1', settle: { main: c(5860), supplementary: c(0) } })]);
      expect(amount()?.value).toBe('58,60');
      expect(amount()?.placeholder).toBe('0,00');
      expect(outlet.querySelector<HTMLInputElement>('#saldo-data')?.placeholder).toBe('gg/mm/aaaa');
    });

    it('says how an amount is written, as every amount field (audit SCREENS-3)', () => {
      open([row({ tenantId: 't1', settle: { main: c(5860), supplementary: c(0) } })]);
      type('46.20');
      button('Segna saldato').click();
      expect(outlet.querySelector('#saldo-importo-errore')?.textContent).toBe(
        "Scrivi l'importo con la virgola, come 67,50.",
      );
      expect(actions.markSettled).not.toHaveBeenCalled();
    });

    it('parts that cancel out and an emptied field: the mark goes without an amount, as before (review M2)', async () => {
      open([row({ tenantId: 't1', settle: { main: c(4000), supplementary: c(-4000) } })]);
      type('');
      button('Segna saldato').click();
      await flush();
      expect(actions.markSettled).toHaveBeenCalledTimes(1);
      expect(actions.markSettled.mock.calls[0]).toHaveLength(2);
    });

    it('says an amount over what is left under the field, without asking the core (audit SCREENS-2)', async () => {
      // Opposite signs: the limit is the net, € 30,00.
      open([row({ tenantId: 't1', settle: { main: c(5000), supplementary: c(-2000) } })]);
      type('900,00');
      button('Segna saldato').click();
      await flush();
      expect(actions.markSettled).not.toHaveBeenCalled();
      expect(outlet.querySelector('#saldo-importo-errore')?.textContent).toBe(
        'Scrivi al massimo € 30,00: il di più registralo come pagamento, non come saldo.',
      );
      expect(amount()?.getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(amount());
      // Leaving the field does not take it back while it is still too much.
      amount()?.dispatchEvent(new Event('blur'));
      expect(outlet.querySelector('#saldo-importo-errore')?.textContent).toBe(
        'Scrivi al massimo € 30,00: il di più registralo come pagamento, non come saldo.',
      );
      expect(amount()?.getAttribute('aria-invalid')).toBe('true');
      type('30,00');
      // Corrected: the line that was said keeps its place (VISUAL-3, review M3).
      amount()?.dispatchEvent(new Event('blur'));
      expect(outlet.querySelector('#saldo-importo-errore')?.className).toContain(
        'field-error-said',
      );
      button('Segna saldato').click();
      await flush();
      expect(actions.markSettled).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 't1' }),
        '2026-11-24',
      );
    });
  });

  it('shows a provisional period without marks, and changes period', () => {
    draw({
      step: { state: 'provisional' },
      pending: 2,
      rows: view().rows.map((r) => ({ ...r, settle: undefined })),
    });
    expect(texts('.settlement-provisional')).toEqual([
      'Conguaglio provvisorio: il periodo non è ancora chiuso. 2 voci in attesa.',
    ]);
    expect(texts('button')).not.toContain('Segna un saldo');
    const period = outlet.querySelector<HTMLSelectElement>('.settlement-bar select');
    if (period === null) throw new Error('no period');
    period.value = '2026-27';
    period.dispatchEvent(new Event('change'));
    expect(actions.period).toHaveBeenCalledWith('2026-27');
  });

  const provisional = { step: { state: 'provisional' as const } };
  const confirmClose = () => {
    const confirm = outlet.querySelector<HTMLButtonElement>('.close-panel .btn-primary');
    if (confirm === null) throw new Error('no confirmation');
    confirm.click();
  };

  it('plan 83: «Chiudi il conguaglio» asks first, says what it does, and Esc or Annulla cancel', () => {
    draw(provisional);
    button('Chiudi il conguaglio').click();
    expect(actions.close).not.toHaveBeenCalled();
    expect(texts('.close-panel h2')).toEqual(['Chiudere il conguaglio · Annualità 2025-26?']);
    expect(texts('.close-panel p')).toEqual([
      'Gli importi di questo conguaglio non cambieranno più. Presenze, contratti, bollette, rate e pagamenti del periodo non si potranno più modificare (la caparra sì); quello che arriva dopo va nel conguaglio supplementare.',
      'Si annulla con «Riapri il conguaglio».',
    ]);
    expect(outlet.querySelector('.close-panel .close-panel-warning')?.textContent).toBe(
      'Si annulla con «Riapri il conguaglio».',
    );
    // The house panel (audit H1), inline: «Annulla», no «×» (choice 9, R601).
    expect(texts('.close-panel button')).toEqual(['Annulla', 'Chiudi il conguaglio']);
    expect(document.activeElement).toBe(outlet.querySelector('.close-panel h2'));
    outlet
      .querySelector('.close-panel')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('.close-panel')).toBeNull();
    expect(document.activeElement).toBe(button('Chiudi il conguaglio'));
    button('Chiudi il conguaglio').click();
    button('Annulla').click();
    expect(outlet.querySelector('.close-panel')).toBeNull();
    expect(actions.close).not.toHaveBeenCalled();
  });

  it('plan 83: «Chiudi il conguaglio» only on a period over; a refusal is a list of links', async () => {
    draw(provisional);
    actions.close.mockReturnValueOnce(
      Promise.resolve({
        ok: false,
        text: 'Il conguaglio non si può ancora chiudere:',
        lines: [
          {
            text: 'Affitto di settembre 2026 di Marco T.: mancano € 400,00.',
            target: { tenantId: 't1' },
          },
          { text: 'Bolletta della luce: in attesa.', target: { tab: 'bollette' } },
          { text: 'Rata 2 del condominio: importo diverso.', target: { tab: 'condominio' } },
          { text: 'Rata 3 della TARI: in attesa.', target: { page: 'scadenze' } },
          { text: 'Una rata: in attesa.' },
        ],
      }),
    );
    button('Chiudi il conguaglio').click();
    confirmClose();
    await flush();
    expect(actions.close).toHaveBeenCalledOnce();
    expect(actions.toast).not.toHaveBeenCalled();
    expect(actions.reload).not.toHaveBeenCalled();
    expect(outlet.querySelector('.close-panel')).toBeNull();
    expect(texts('.settlement-refusal p')).toEqual(['Il conguaglio non si può ancora chiudere:']);
    expect(texts('.settlement-refusal li')).toEqual([
      'Affitto di settembre 2026 di Marco T.: mancano € 400,00.',
      'Bolletta della luce: in attesa.',
      'Rata 2 del condominio: importo diverso.',
      'Rata 3 della TARI: in attesa.',
      'Una rata: in attesa.',
    ]);
    expect(
      [...outlet.querySelectorAll('.settlement-refusal a')].map((a) => a.getAttribute('href')),
    ).toEqual([
      '#/appartamenti/a1/inquilini/t1',
      '#/appartamenti/a1/bollette',
      '#/appartamenti/a1/condominio',
      '#/scadenze',
    ]);
    expect(document.activeElement).toBe(outlet.querySelector('.settlement-refusal'));
    expect(button('Chiudi il conguaglio').disabled).toBe(false);

    // «Bollette» shows another period: that line is no link (R431, 9).
    draw(provisional, '2026-27');
    actions.close.mockReturnValueOnce(
      Promise.resolve({
        ok: false,
        text: 'Il conguaglio non si può ancora chiudere:',
        lines: [{ text: 'Bolletta della luce: in attesa.', target: { tab: 'bollette' } }],
      }),
    );
    button('Chiudi il conguaglio').click();
    confirmClose();
    await flush();
    expect(outlet.querySelectorAll('.settlement-refusal a')).toHaveLength(0);

    // A refusal of one sentence goes to the toast.
    actions.close.mockReturnValueOnce(
      Promise.resolve({ ok: false, text: 'Il conguaglio è già chiuso.' }),
    );
    button('Chiudi il conguaglio').click();
    confirmClose();
    await flush();
    expect(actions.toast).toHaveBeenLastCalledWith('Il conguaglio è già chiuso.');
    expect(actions.reload).not.toHaveBeenCalled();

    button('Chiudi il conguaglio').click();
    confirmClose();
    await flush();
    expect(actions.toast).toHaveBeenLastCalledWith('Conguaglio chiuso.');
    expect(actions.reload).toHaveBeenCalledOnce();

    // A period still running, or closed: no button.
    draw({ ...provisional, to: '2026-11' as SettlementView['to'] });
    expect(texts('button')).not.toContain('Chiudi il conguaglio');
    draw();
    expect(texts('button')).not.toContain('Chiudi il conguaglio');
  });

  it('R601: a panel left while the closing runs keeps «Chiudi il conguaglio» off until it settles', async () => {
    draw(provisional);
    let settle: (value: { ok: false; text: string }) => void = () => undefined;
    actions.close.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
    button('Chiudi il conguaglio').click();
    confirmClose();
    outlet.querySelector<HTMLButtonElement>('.close-panel .btn-secondary')?.click();
    expect(outlet.querySelector('.close-panel')).toBeNull();
    expect(button('Chiudi il conguaglio').disabled).toBe(true);
    settle({ ok: false, text: 'Il conguaglio è già chiuso.' });
    await flush();
    expect(button('Chiudi il conguaglio').disabled).toBe(false);
  });

  it('R601: leaving the panel while the closing runs puts the focus on the closing, not the page', () => {
    draw(provisional);
    actions.close.mockReturnValueOnce(new Promise(() => undefined));
    button('Chiudi il conguaglio').click();
    confirmClose();
    outlet.querySelector<HTMLButtonElement>('.close-panel .btn-secondary')?.click();
    expect(document.activeElement).toBe(outlet.querySelector('.settlement-close'));
  });

  it('R601: a panel left while the reopening runs keeps «Riapri» off; a late refusal is a toast', async () => {
    draw({ step: { state: 'closed', closedOn: '2026-10-12', settled: 0 } });
    let settle: (value: { ok: false; text: string }) => void = () => undefined;
    actions.reopen.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
    button('Riapri il conguaglio').click();
    const reason = outlet.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '#riapertura-motivo',
    );
    if (reason === null) throw new Error('no reason');
    reason.value = 'Bolletta tardiva';
    outlet.querySelector<HTMLButtonElement>('.reopen-panel .btn-primary')?.click();
    outlet.querySelector<HTMLButtonElement>('.reopen-panel .btn-secondary')?.click();
    expect(outlet.querySelector('.reopen-panel')).toBeNull();
    expect(button('Riapri il conguaglio').disabled).toBe(true);
    expect(document.activeElement).toBe(outlet.querySelector('.settlement-close'));
    settle({ ok: false, text: 'Il conguaglio non è chiuso.' });
    await flush();
    expect(button('Riapri il conguaglio').disabled).toBe(false);
    expect(actions.toast).toHaveBeenCalledWith('Il conguaglio non è chiuso.');
  });

  it('plan 83: a closing that fails says so and gives the button back', async () => {
    draw(provisional);
    actions.close.mockReturnValueOnce(Promise.reject(new Error('x')));
    button('Chiudi il conguaglio').click();
    confirmClose();
    await flush();
    expect(actions.toast).toHaveBeenCalledWith(
      'Non è stato possibile completare. Riprova tra poco.',
    );
    expect(actions.reload).not.toHaveBeenCalled();
    expect(outlet.querySelector('.close-panel')).toBeNull();
    expect(button('Chiudi il conguaglio').disabled).toBe(false);
  });

  it('plan 88: a closed period has «Riapri il conguaglio», with a reason required', async () => {
    draw({ step: { state: 'closed', closedOn: '2026-10-12', settled: 0 } });
    // R542: the note of a closed period stays in sight, on its own line under the steps.
    expect(texts('.settlement-closed-note')).toEqual([
      'Periodo chiuso: per cambiarlo riaprilo con «Riapri il conguaglio».',
    ]);
    expect(outlet.querySelector('.steps')?.nextElementSibling?.className).toContain(
      'settlement-closed-note',
    );
    button('Riapri il conguaglio').click();
    expect(actions.reopen).not.toHaveBeenCalled();
    expect(texts('.reopen-panel h2')).toEqual(['Riaprire il conguaglio · Annualità 2025-26?']);
    expect(document.activeElement).toBe(outlet.querySelector('.reopen-panel h2'));
    expect(texts('.reopen-panel label')).toEqual(['Motivo *']);
    // Review M5: the closing named is the one shown, not today's.
    expect(texts('.reopen-panel > p.field-help')[0]).toContain(
      'La chiusura del 12/10/2026 resta nello storico',
    );
    expect(button('Riapri il conguaglio').disabled).toBe(true);
    const reason = outlet.querySelector<HTMLInputElement>('#riapertura-motivo');
    if (reason === null) throw new Error('no reason');
    expect(reason.getAttribute('aria-required')).toBe('true');
    const confirm = outlet.querySelector<HTMLButtonElement>('.reopen-panel .btn-primary');
    confirm?.click();
    expect(actions.reopen).not.toHaveBeenCalled();
    expect(texts('.reopen-panel .field-error')).toEqual(['Scrivi il motivo della riapertura.']);
    expect(document.activeElement).toBe(reason);
    reason.value = '  Bolletta tardiva ';
    actions.reopen.mockReturnValueOnce(
      Promise.resolve({
        ok: false,
        text: 'Il conguaglio non è chiuso: non c’è niente da riaprire.',
      }),
    );
    confirm?.click();
    await flush();
    expect(actions.reopen).toHaveBeenCalledWith('Bolletta tardiva');
    // Audit M12: the refusal is said in the panel only, not in the toast too.
    expect(actions.toast).not.toHaveBeenCalled();
    expect(actions.reload).not.toHaveBeenCalled();
    expect(confirm?.disabled).toBe(false);
    // Review M4: the refusal stays in the panel, and the focus goes to it.
    expect(texts('.reopen-panel .reopen-problem')).toEqual([
      'Il conguaglio non è chiuso: non c’è niente da riaprire.',
    ]);
    expect(document.activeElement).toBe(outlet.querySelector('.reopen-problem'));
    confirm?.click();
    await flush();
    expect(actions.toast).toHaveBeenLastCalledWith(
      'Conguaglio riaperto: il calcolo è di nuovo provvisorio.',
    );
    expect(actions.reload).toHaveBeenCalledOnce();
    // Escape takes the panel away and gives the button back.
    draw({ step: { state: 'settled', closedOn: '2026-10-12', settled: 3 } });
    button('Riapri il conguaglio').click();
    outlet
      .querySelector('.reopen-panel')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('.reopen-panel')).toBeNull();
    expect(document.activeElement).toBe(button('Riapri il conguaglio'));
    // An open period has none.
    draw(provisional);
    expect(texts('button')).not.toContain('Riapri il conguaglio');
    expect(outlet.querySelector('.settlement-closed-note')).toBeNull();
  });

  it('plan 88: the marks stay on a closed period (they do not change what was closed)', () => {
    draw({ step: { state: 'closed', closedOn: '2026-10-12', settled: 0 } });
    expect(button('Segna inviato').disabled).toBe(false);
    expect(button('Segna un saldo').disabled).toBe(false);
  });

  it('shows loading, the error with Riprova and each state without data', () => {
    renderSettlement(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    const onRetry = vi.fn();
    renderSettlement(outlet, { kind: 'error', reason: 'inconsistent', onRetry });
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
    const states: SettlementState['kind'][] = ['missing', 'no-period', 'not-computable'];
    for (const kind of states) {
      renderSettlement(outlet, { kind } as SettlementState);
      expect(texts('p.muted')).toHaveLength(1);
    }
  });
});
