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
    expect(outlet.textContent).toContain('0 su 2 in regola');
    const figures = [...outlet.querySelectorAll('.rent-box .figure')].map(text);
    expect(figures).toEqual([
      'Incassato da ottobre € 680,00',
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
    const heads = [...outlet.querySelectorAll('thead th')].map((th) => th.textContent);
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
    // The exact word on hover too: the legend says only «versata» under «Caparra:».
    expect(one?.querySelector<HTMLElement>('.deposit [role=img]')?.title).toBe(
      one?.querySelector('.deposit [role=img]')?.getAttribute('aria-label'),
    );
    expect(one?.querySelector('.deposit [role=img]')?.getAttribute('aria-label')).toBe(
      'Caparra versata',
    );
    expect(text(one?.querySelector('.deposit'))).toBe('€ 500,00');
    expect(text(two?.querySelector('.deposit'))).toBe('Non impostata');
    expect(text(one?.querySelector('td.num'))).toBe('€ 480,00');
  });

  it('closes the table with the totals and shows the legend', () => {
    renderRent(outlet, { kind: 'ready', grid: grid() });
    const cells = [...outlet.querySelectorAll('tfoot tr > *')].map((n) => n.textContent);
    expect(cells.slice(0, 5)).toEqual(['Totale', '€ 500,00', '1/2', '0/2', '']);
    expect(cells.at(-1)).toBe('€ 680,00');
    // Two labelled groups, each state with its own sign beside its own word (16 Dec 2026).
    // The whole is named «Legenda», as before.
    const legendBox = outlet.querySelector('.rent-legend-groups');
    expect(legendBox?.getAttribute('role')).toBe('group');
    expect(legendBox?.getAttribute('aria-label')).toBe('Legenda');
    const groups = [...outlet.querySelectorAll('.rent-legend-group')].map((g) => {
      const list = g.querySelector('ul.rent-legend');
      const label = g.querySelector('.rent-legend-label');
      // Each list named without the colon, which a reader would say aloud.
      expect(list?.getAttribute('aria-label')).toBe(text(label).replace(/:$/, ''));
      return [
        text(label),
        [...(list?.querySelectorAll('li') ?? [])].map((li) => [
          li.firstElementChild?.className,
          text(li),
        ]),
      ];
    });
    expect(groups).toEqual([
      [
        'Mesi:',
        [
          ['sign sign-ok', 'Incassato'],
          ['sign sign-partial', 'Parziale'],
          ['sign sign-late', 'Non incassato'],
          ['sign sign-todo', 'Da verificare'],
          ['dash', '— Non ancora dovuto'],
        ],
      ],
      [
        'Caparra:',
        [
          ['sign sign-ok-soft', 'versata'],
          ['sign sign-partial', 'diversa da quella attesa'],
          ['sign sign-late', 'non versata'],
          ['sign sign-todo', 'non impostata'],
        ],
      ],
    ]);
  });

  it('says so when the year has no tenant', () => {
    renderRent(outlet, { kind: 'ready', grid: { ...grid(), rows: [] } });
    expect(outlet.querySelector('table')).toBeNull();
    expect(text(outlet.querySelector('p.muted'))).toBe("Nessun inquilino nell'annualità 2026-27.");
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
