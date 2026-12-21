import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, YearMonth } from '@bollette/core';
import { renderRent } from '../src/rent';
import type { RentGrid } from '../src/rent-data';

const c = (n: number) => n as Cents;
const months = [
  '2026-10',
  '2026-11',
  '2026-12',
  '2027-01',
  '2027-02',
  '2027-03',
  '2027-04',
  '2027-05',
  '2027-06',
  '2027-07',
  '2027-08',
  '2027-09',
] as YearMonth[];
const rest = Array(10).fill('not-due');

const grid = (): RentGrid => ({
  label: '2026-27',
  months,
  current: '2026-11' as YearMonth,
  rows: [
    {
      tenantId: 't1',
      name: 'Inquilino Uno',
      room: 'camera 1',
      monthly: c(48000),
      deposit: { status: 'versata', amount: c(50000) },
      months: ['paid', 'unpaid', ...rest],
      collected: c(48000),
    },
    {
      tenantId: 't2',
      name: 'Inquilino Due',
      monthly: c(45000),
      deposit: { status: 'non-impostata' },
      months: ['unchecked', 'partial', 'absent', ...rest.slice(1)],
      collected: c(20000),
    },
  ],
  expected: c(186000),
  collected: c(68000),
  toReceive: c(118000),
  deposits: { versate: 1, of: 2, paid: c(50000) },
  monthCounts: [{ paid: 1, present: 2 }, { paid: 0, present: 2 }, ...Array(10).fill(null)],
  regular: { n: 0, of: 2 },
});

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});

// The text of each child on its own, as a reader says them.
const text = (node: Element | null | undefined) =>
  [...(node?.childNodes ?? [])]
    .map((child) => child.textContent ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('renderRent', () => {
  it('shows the box with the amounts up to today and the deposits', () => {
    renderRent(outlet, { kind: 'ready', grid: grid() });
    expect(text(outlet.querySelector('.period-chip'))).toBe('Annualità 2026-27');
    expect(outlet.textContent).toContain('0/2 in regola');
    const figures = [...outlet.querySelectorAll('.rent-box .figure')].map(text);
    // What came in is in the table's total row only (audit A5).
    expect(figures).toEqual([
      'Atteso fino a novembre € 1.860,00',
      'Da ricevere € 1.180,00',
      'Caparre 1/2',
    ]);
    expect(outlet.querySelector('.figure-value.late')?.textContent).toBe('€ 1.180,00');
    expect(outlet.querySelector('h2')?.textContent).toBe('Gli inquilini sono in regola?');
  });

  it('draws a column for each month with a sign named for each state', () => {
    renderRent(outlet, { kind: 'ready', grid: grid() });
    // Its scrolling box is a named stop of the keyboard.
    const wrap = outlet.querySelector<HTMLElement>('.table-wrap');
    expect(wrap?.tabIndex).toBe(0);
    expect(wrap?.getAttribute('role')).toBe('region');
    expect(wrap?.getAttribute('aria-label')).toBe('Mesi degli affitti');
    // The title alone, without its legend.
    const heads = [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent);
    expect(heads).toEqual([
      'Inquilino',
      'Caparra',
      'ott',
      'nov',
      'dic',
      'gen',
      'feb',
      'mar',
      'apr',
      'mag',
      'giu',
      'lug',
      'ago',
      'set',
      'Incassato',
    ]);
    expect(outlet.querySelector('thead abbr')?.getAttribute('title')).toBe('ottobre 2026');
    const [one, two] = [...outlet.querySelectorAll('tbody tr')];
    expect(text(one?.querySelector('th'))).toBe('Inquilino Uno camera 1 · € 480,00 al mese');
    expect(text(two?.querySelector('th'))).toBe('Inquilino Due € 450,00 al mese');
    const labels = (row: Element | undefined) =>
      [...(row?.querySelectorAll('td.month') ?? [])]
        .slice(0, 3)
        .map((td) => td.querySelector('[role=img]')?.getAttribute('aria-label') ?? '');
    expect(labels(one)).toEqual(['Incassato', 'Non incassato', 'Non ancora dovuto']);
    expect(labels(two)).toEqual(['Da verificare', 'Parziale', '']);
    // The exact word on hover too.
    expect(one?.querySelector<HTMLElement>('.deposit [role=img]')?.title).toBe(
      one?.querySelector('.deposit [role=img]')?.getAttribute('aria-label'),
    );
    expect(one?.querySelector('.deposit [role=img]')?.getAttribute('aria-label')).toBe(
      'Caparra versata',
    );
    expect(text(one?.querySelector('.deposit'))).toBe('€ 500,00');
    // The sign alone: its word is in the legend (audit A25).
    expect(text(two?.querySelector('.deposit'))).toBe('');
    expect(two?.querySelector('.deposit [role=img]')?.getAttribute('aria-label')).toBe(
      'Caparra non impostata',
    );
    expect(text(one?.querySelector('td.num'))).toBe('€ 480,00');
  });

  it('closes the table with the totals; the legends are behind the «i» of the titles (R548)', () => {
    renderRent(outlet, { kind: 'ready', grid: grid() });
    const cells = [...outlet.querySelectorAll('tfoot tr > *')].map((n) => n.textContent);
    expect(cells.slice(0, 5)).toEqual(['Totale', '€ 500,00', '1/2', '0/2', '']);
    // Shown «1/2», spoken in words (R602 round 1).
    expect(outlet.querySelector('tfoot td[aria-label]')?.getAttribute('aria-label')).toBe(
      '1 su 2 incassati',
    );
    expect(cells.at(-1)).toBe('€ 680,00');
    // No legend in view under the table any more.
    expect(outlet.querySelector('.rent-legend, .rent-legend-groups')).toBeNull();
    const entries = (id: string) =>
      [...(document.getElementById(id)?.querySelectorAll('.legend-item') ?? [])].map((item) => [
        item.firstElementChild?.className,
        text(item),
      ]);
    expect(entries('rent-deposit-legend')).toEqual([
      ['sign sign-ok', 'Caparra versata, documenti a posto'],
      ['sign sign-ok-soft', 'Caparra versata'],
      ['sign sign-partial', 'Caparra diversa da quella attesa'],
      ['sign sign-late', 'Caparra non versata'],
      ['sign sign-todo', 'Caparra non impostata'],
    ]);
    expect(entries('rent-months-legend')).toEqual([
      ['sign sign-ok', 'Incassato'],
      ['sign sign-partial', 'Parziale'],
      ['sign sign-late', 'Non incassato'],
      ['sign sign-todo', 'Da verificare'],
      ['dash', '— Non ancora dovuto'],
    ]);
    // The «i» of «Caparra» in its header; the one of the months beside the title of the table,
    // which a month header of 34 px has no room for.
    const heads = [...outlet.querySelectorAll('thead th')];
    expect(heads[1]?.querySelector('#rent-deposit-legend')).not.toBeNull();
    expect(outlet.querySelectorAll('thead .info-button')).toHaveLength(1);
    const title = outlet.querySelector('.title-info');
    expect(title?.querySelector('h2')?.textContent).toBe('Gli inquilini sono in regola?');
    expect(title?.querySelector('#rent-months-legend')).not.toBeNull();
    expect(
      [...outlet.querySelectorAll('.info-button')].map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Legenda dei mesi', 'Legenda della caparra']);
    // The hover of any month title opens it.
    heads[7]?.dispatchEvent(new MouseEvent('mouseenter'));
    expect(title?.querySelector('.legend-host')?.classList.contains('legend-open')).toBe(true);
  });

  it('a click on a sign of the body opens the legend of its column (R548)', () => {
    renderRent(outlet, { kind: 'ready', grid: grid() });
    const info = (id: string) =>
      document.querySelector(`[aria-describedby="${id}"]`) as HTMLElement | null;
    const [one] = [...outlet.querySelectorAll('tbody tr')];
    one?.querySelectorAll<HTMLElement>('td.month [role=img]')[1]?.click();
    expect(document.activeElement).toBe(info('rent-months-legend'));
    expect(info('rent-months-legend')?.parentElement?.classList.contains('legend-open')).toBe(true);
    one?.querySelector<HTMLElement>('.deposit [role=img]')?.click();
    expect(document.activeElement).toBe(info('rent-deposit-legend'));
    // The signs keep their names.
    expect(one?.querySelector('.deposit [role=img]')?.getAttribute('aria-label')).toBe(
      'Caparra versata',
    );
  });

  it('a deposit paid with its documents in order has the full sign (R548)', () => {
    const g = grid();
    const [first] = g.rows;
    if (first !== undefined) first.deposit = { ...first.deposit, papers: true };
    renderRent(outlet, { kind: 'ready', grid: g });
    const sign = outlet.querySelector('tbody .deposit [role=img]');
    expect(sign?.className).toBe('sign sign-ok');
    expect(sign?.getAttribute('aria-label')).toBe('Caparra versata, documenti a posto');
  });

  it('offers the lease years of the contracts to choose, on the one shown (R549)', () => {
    const onYear = vi.fn();
    renderRent(outlet, {
      kind: 'ready',
      grid: grid(),
      years: ['2024-25', '2025-26', '2026-27', '2027-28', '2028-29'],
      onYear,
    });
    expect(outlet.querySelector('.period-chip')).toBeNull();
    const choice = outlet.querySelector<HTMLSelectElement>('.select-pill select');
    expect(choice?.getAttribute('aria-label')).toBe('Annualità');
    expect([...(choice?.options ?? [])].map((o) => o.text)).toEqual([
      'Annualità 2024-25',
      'Annualità 2025-26',
      'Annualità 2026-27',
      'Annualità 2027-28',
      'Annualità 2028-29',
    ]);
    expect(choice?.value).toBe('2026-27');
    if (choice === null) throw new Error('select');
    choice.value = '2025-26';
    choice.dispatchEvent(new Event('change'));
    expect(onYear).toHaveBeenCalledWith('2025-26');
  });

  it('names a lease year from January by its year, and keeps the chip with one year (R549)', () => {
    const january = months.map((m, i) => `2026-${String(i + 1).padStart(2, '0')}` as YearMonth);
    renderRent(outlet, {
      kind: 'ready',
      grid: { ...grid(), months: january },
      years: ['2025-26', '2026-27'],
      onYear: vi.fn(),
    });
    expect([...outlet.querySelectorAll('.select-pill option')].map((o) => o.textContent)).toEqual([
      'Annualità 2025',
      'Annualità 2026',
    ]);
    renderRent(outlet, { kind: 'ready', grid: grid(), years: ['2026-27'], onYear: vi.fn() });
    expect(text(outlet.querySelector('.period-chip'))).toBe('Annualità 2026-27');
  });

  it('expects a past year up to its last month (R549)', () => {
    const past = months.map(
      (m) => `${String(Number(m.slice(0, 4)) - 1)}${m.slice(4)}` as YearMonth,
    );
    renderRent(outlet, { kind: 'ready', grid: { ...grid(), label: '2025-26', months: past } });
    const figures = [...outlet.querySelectorAll('.rent-box .figure')].map(text);
    expect(figures[0]).toBe('Atteso fino a settembre € 1.860,00');
  });

  it('says so when the year has no tenant', () => {
    renderRent(outlet, { kind: 'ready', grid: { ...grid(), rows: [] } });
    expect(outlet.querySelector('table')).toBeNull();
    expect(text(outlet.querySelector('p.muted'))).toBe("Nessun inquilino nell'annualità 2026-27.");
    // An empty page has Robin, as the other pages (audit A23).
    expect(outlet.querySelector('.empty-state .robin-sleep')).not.toBeNull();
  });

  it('shows placeholders while loading, the error with Riprova, and a missing apartment', () => {
    renderRent(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    expect(outlet.querySelector('[role=status]')?.textContent).toBe('Caricamento dei dati…');

    const onRetry = vi.fn();
    renderRent(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.hasAttribute('aria-busy')).toBe(false);
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();

    renderRent(outlet, { kind: 'missing' });
    expect(text(outlet)).toBe('Questo appartamento non è nel gruppo.');
  });
});
