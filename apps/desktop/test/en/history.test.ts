import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY, demoSettlement } from '../../src/demo-data';
import { loadHistory, renderHistory } from '../../src/history';
import type { HistoryData } from '../../src/history';
import type { PastRow } from '../../src/past-import-data';

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const texts = (selector: string, root: ParentNode = outlet) =>
  [...root.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');
const rowsOf = (data: HistoryData) => {
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.rows;
};
const past = (over: Partial<PastRow> = {}): PastRow => ({
  id: 'p1',
  label: '2020',
  from: '2020-01' as YearMonth,
  to: '2020-06' as YearMonth,
  summary: { bills: 3, amount: 9000 as Cents, finalAmount: 9100 as Cents, missing: {} },
  bills: [
    { row: 2, type: 'Bolletta gas', category: 'gas', amount: 9000 as Cents },
    { row: 3, periodText: 'Inverno' },
  ],
  byCategory: [
    { category: 'gas', amount: 9000 as Cents, count: 1, lacking: 0 },
    { category: 'acqua', count: 2, lacking: 2 },
  ],
  ...over,
});

describe('«Storico» in English (Past periods)', () => {
  it('the table of the periods: headings, states, the details of a row', async () => {
    const rows = rowsOf(
      await loadHistory((label) => Promise.resolve(demoSettlement('demo-1', label)), DEMO_TODAY),
    );
    renderHistory(outlet, { kind: 'ready', apartmentId: 'demo-1', rows });
    expect(texts('.history-table thead th').filter((t) => t !== '')).toEqual(
      expect.arrayContaining(['Period', 'Tenants', 'Received', 'Costs', 'Settlement']),
    );
    expect(outlet.querySelector('.history-table caption')?.textContent).toBe('Settlement periods');
    // A period from a month to a month, in English.
    expect(texts('.history-table tbody .list-detail')[0]).toMatch(/^from [A-Z][a-z]+ \d{4} to /);
  });

  it('the empty states and the loading', () => {
    renderHistory(outlet, { kind: 'missing' });
    expect(outlet.textContent).toBe('This apartment is not in the group.');
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [] });
    expect(outlet.querySelector('p.muted')?.textContent).toBe(
      'No settlement period has started yet.',
    );
    renderHistory(outlet, { kind: 'loading' });
    expect(outlet.querySelector('[role="status"]')?.textContent).toBe('Loading the data…');
  });

  it('a bill outside every lease year: the warning and its buttons', () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [],
      outOfPeriods: [
        {
          id: 'b1',
          category: 'elettricita',
          supplier: 'Power One',
          from: '2023-01' as YearMonth,
          to: '2023-02' as YearMonth,
          amount: 4200 as Cents,
          dueDate: '2023-03-10' as ISODate,
          document: { path: 'x.pdf', fileHash: 'h' },
          linkable: true,
        },
      ],
      openDocument: vi.fn(),
      link: vi.fn(),
    });
    expect(outlet.querySelector('.out-of-periods h2')?.textContent).toBe(
      'Bills outside every recorded lease year',
    );
    expect(outlet.querySelector('.out-of-period-row')?.textContent).toBe(
      'Power One · January–February 2023 · € 42,00',
    );
    expect(texts('.out-of-period-detail .settlement-facts span')).toEqual([
      'Electricity',
      'Due 10/03/2023',
    ]);
    expect(
      [...outlet.querySelectorAll('.out-of-period-detail button')].map((b) =>
        b.getAttribute('aria-label'),
      ),
    ).toEqual(['Document: Power One', 'Link the PDF: Power One']);
    expect(texts('.out-of-period-detail [role=tooltip]')).toEqual(['Open the PDF', 'Link the PDF']);
  });

  it('the imported lease years: the names of the file stay as they are, marked Italian', () => {
    renderHistory(outlet, { kind: 'ready', apartmentId: 'a', rows: [], past: [past()] });
    expect(outlet.querySelector('.past-annualita h2')?.textContent).toContain(
      'Imported lease years',
    );
    expect(texts('.past-annualita .history-table thead th')).toEqual([
      'Lease year',
      'Bills',
      'Amount',
      'Final amount',
      'Flat-rate contribution paid',
      'Settlement paid',
      'To pay',
    ]);
    const toggle = outlet.querySelector<HTMLButtonElement>('.past-annualita .history-bills-toggle');
    expect(toggle?.textContent).toBe('Bills (2)');
    toggle?.click();
    const type = [...outlet.querySelectorAll('.history-bills .list-title-plain')].find(
      (n) => n.textContent === 'Bolletta gas',
    );
    expect(type?.getAttribute('lang')).toBe('it');
    expect(texts('.history-bills .past-missing')).toContain('not in the file');
  });

  it('«Compare two lease years»: the kinds of Robin are the part charged to the tenants', async () => {
    const rows = rowsOf(
      await loadHistory((label) => Promise.resolve(demoSettlement('demo-1', label)), DEMO_TODAY),
    );
    renderHistory(outlet, { kind: 'ready', apartmentId: 'demo-1', rows });
    expect(texts('.compare-table thead th.compare-head .list-detail')).toContain(
      'By type: charged to the tenants',
    );
    // Why it differs from the Excel is behind the «i» of the title, not in sight.
    expect(outlet.querySelector('.history-compare [role=tooltip]')?.textContent).toContain(
      'For the lease years of Robin, the amounts by type are the part charged to the tenants. The amounts of the Bollette sheet of the Excel for the tenants can be higher: they also hold the bank fees and what stays with the owners, such as the months without tenants.',
    );
    // With imported lease years only there is nothing of Robin to explain.
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [],
      past: [past(), past({ id: 'p2', label: '2021', from: '2021-01' as YearMonth })],
    });
    expect(outlet.querySelector('.history-compare [role=tooltip]')?.textContent).not.toContain(
      'charged to the tenants',
    );
  });

  it('«Compare two lease years»: kinds with one and with several items', () => {
    renderHistory(outlet, {
      kind: 'ready',
      apartmentId: 'a',
      rows: [],
      past: [past(), past({ id: 'p2', label: '2021', from: '2021-01' as YearMonth })],
    });
    expect(outlet.querySelector('.history-compare h2')?.textContent).toContain(
      'Compare two lease years',
    );
    const cells = texts('.compare-table tbody td .list-detail');
    expect(cells).toContain('1 item');
    expect(cells).toContain('2 items');
    expect(cells).toContain('2 without an amount');
    expect(texts('.compare-table .compare-group')).toEqual(['By type', 'From the imported file']);
  });
});
