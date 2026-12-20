import { describe, expect, it, vi } from 'vitest';
import type { ApartmentDashboard, Cents } from '@bollette/core';
import { longDate, renderHome } from '../../src/home';
import type { HomeInput } from '../../src/home';
import { homeModel } from '../../src/home-model';

const apartments = [
  { id: 'a1', name: 'Flat One' },
  { id: 'a2', name: 'Flat Two' },
];
const board = (apartmentId: string, counts: Record<string, number>): ApartmentDashboard => ({
  apartmentId,
  counts,
  consumptionThresholds: true,
});

describe('the model of the Home in English', () => {
  it('rows, details singular and plural, card labels, hover lines and the rents', () => {
    const home = homeModel({
      apartments,
      dashboard: {
        apartments: [
          board('a1', {
            'documento-da-rivedere': 2,
            'movimento-senza-uso': 1,
            'scadenza:in-ritardo': 1,
            'conguaglio:da-saldare': 2,
            'conguaglio:supplementare': 1,
          }),
          board('a2', { 'caparra:mancante': 1, 'consumi:rosso': 3, 'sconosciuto:nuovo': 1 }),
        ],
        settlements: [{ apartmentId: 'a1', periodLabel: '2025-26', closed: true, step: 'inviato' }],
      },
      rents: { n: 3, of: 4 },
      cash: { a1: 1000 as Cents },
    });
    expect(home.rows.map((r) => [r.title, r.detail, r.action])).toEqual([
      ['Due dates for Flat One', '1 late', 'Open due dates'],
      ['3 items to review: 2 documents and 1 transaction', '', 'Review'],
      [
        'Settlement 2025-26 for Flat One',
        '2 tenants not paid in full · supplementary settlement to do',
        'Open the settlement',
      ],
      ['Tenants and contracts for Flat Two', '1 deposit missing', 'Open tenants'],
      ['Consumption for Flat Two', '3 consumption figures well above average', 'Open bills'],
      ['To check in Flat Two', '1 to check', 'Open the apartment'],
    ]);
    expect(home.cards.map((c) => c.label)).toEqual(['Late · 3 things to do', '3 things to do']);
    expect(home.cards[0]?.todo).toEqual([
      'Due dates: 1 late',
      'Settlement 2025-26: 2 tenants not paid in full · supplementary settlement to do',
      'To review: 2 documents and 1 transaction',
    ]);
    expect(home.cards[1]?.todo?.at(-1)).toBe('To check: 1 to check');
    expect(home.rents?.text).toBe('Rents: 3 of 4 up to date');
    const one = homeModel({
      apartments,
      dashboard: { apartments: [board('a1', { 'documento-da-rivedere': 1 })], settlements: [] },
    });
    expect(one.rows[0]?.title).toBe('1 item to review: 1 document');
    expect(one.cards.map((c) => c.label)).toEqual(['1 thing to do', 'All in order']);
  });
});

describe('the Home in English', () => {
  const render = (state: HomeInput['state'], over: Partial<HomeInput> = {}) => {
    const outlet = document.createElement('div');
    renderHome(outlet, { today: '2026-11-24', hour: 15, userName: 'user1', state, ...over });
    return outlet;
  };
  const ready = (rows: number, late: number) =>
    render({
      kind: 'ready',
      model: {
        rows: Array.from({ length: rows }, (_, i) => ({
          level: i < late ? ('late' as const) : ('todo' as const),
          icon: 'deadlines' as const,
          title: `Due dates for Flat ${String(i)}`,
          detail: '1 late',
          action: 'Open due dates',
          href: '#/scadenze',
        })),
        cards: [
          {
            apartmentId: 'a1',
            name: 'Flat One',
            level: 'ok',
            label: 'All in order',
            href: '#/appartamenti/a1/affitti',
          },
        ],
        reviewCount: 2,
      },
    });

  it('date, greeting, summary singular and plural, sections and buttons', () => {
    expect(longDate('2026-11-24')).toMatch(/^Tuesday,? 24 November 2026$/);
    const outlet = ready(5, 2);
    expect(outlet.querySelector('h1')?.textContent).toBe('Good afternoon, user1.');
    expect(outlet.querySelector('.page-head .muted')?.textContent).toBe(
      'Five things to do. Two are late.',
    );
    expect(outlet.querySelector('.page-head .btn')?.textContent).toBe('Review (2)');
    expect(outlet.querySelector('.home-todo h2')?.textContent).toBe('To do');
    expect(outlet.querySelector('.home-todo > p.muted')?.textContent).toBe(
      'There is one more thing to do: you will find it in «To review», in «Due dates and payments» and in the cards of the apartments.',
    );
    expect(outlet.querySelector('.card-cash')?.textContent).toBe('Cash balance —');
    expect(ready(1, 1).querySelector('.page-head .muted')?.textContent).toBe(
      'One thing to do. It is late.',
    );
    expect(ready(3, 1).querySelector('.page-head .muted')?.textContent).toBe(
      'Three things to do. One is late.',
    );
    expect(
      ready(6, 0)
        .querySelector('.home-todo > p.muted')
        ?.textContent?.startsWith('There are 2 more things to do:'),
    ).toBe(true);
    expect(ready(0, 0).querySelector('.page-head .muted')?.textContent).toBe(
      'Nothing to do: all in order.',
    );
  });

  it('the error of a folder and the first bills', () => {
    const outlet = render({
      kind: 'error',
      reason: 'unreachable',
      onRetry: vi.fn(),
      onOtherFolder: vi.fn(),
      onMovedFolder: vi.fn(),
    });
    expect(outlet.querySelector('h2')?.textContent).toBe('Robin cannot find its folder');
    expect([...outlet.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Find the moved folder',
      'Choose another folder',
      'Try again',
    ]);
    const first = render(
      { kind: 'ready', model: { rows: [], cards: [], reviewCount: 0 } },
      {
        firstBills: [
          { name: 'Flat One', import: vi.fn() },
          { name: 'Flat Two', import: vi.fn() },
        ],
      },
    );
    expect(first.querySelector('.home-first-bills h2')?.textContent).toBe("This year's bills");
    expect(
      [...first.querySelectorAll('.home-first-bills button')].map((b) => b.textContent),
    ).toEqual(['Import for Flat One', 'Import for Flat Two']);
    expect(first.querySelector('.home-apartments p')?.textContent).toBe(
      'There are no apartments yet. Go to apartments',
    );
  });
});
