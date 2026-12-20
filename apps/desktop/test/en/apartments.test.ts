import { describe, expect, it, vi } from 'vitest';
import type { YearMonth } from '@bollette/core';
import { periodCell, periodText, renderApartments, subtitle } from '../../src/apartments';
import type { ApartmentsInput } from '../../src/apartments';
import type { ApartmentFacts } from '../../src/home-data';

const ym = (month: string) => month as YearMonth;
const facts = (over: Partial<ApartmentFacts> = {}): ApartmentFacts => ({
  id: 'a1',
  locatore: 'user1',
  posti: 5,
  tenants: 4,
  contractTypes: ['1+1', '1+1'],
  periods: [{ label: '2026-27', settlement: 'annuale', from: ym('2026-10'), to: ym('2027-09') }],
  ...over,
});

const render = (over: Partial<ApartmentsInput> = {}) => {
  const outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  renderApartments(outlet, {
    state: {
      kind: 'ready',
      model: {
        rows: [],
        reviewCount: 0,
        cards: [
          {
            apartmentId: 'a1',
            name: 'Flat One',
            level: 'todo',
            label: '2 things to do',
            href: '#/appartamenti/a1/affitti',
          },
        ],
      },
    },
    facts: [facts()],
    view: 'card',
    onView: () => undefined,
    ...over,
  });
  return outlet;
};
const texts = (root: HTMLElement, selector: string) =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent);

describe('«Appartamenti» in English', () => {
  it('the words of an apartment, singular and plural', () => {
    expect(subtitle(facts())).toBe('5 beds · contracts 1+1');
    expect(subtitle(facts({ posti: 1, contractTypes: ['3+2'] }))).toBe('1 bed · contract 3+2');
    expect(subtitle(facts({ contractTypes: ['1+1', '4+4', 'altro'] }))).toBe(
      '5 beds · contracts 1+1, 4+4 and of another type',
    );
    expect(periodText([])).toBe('No current period');
    expect(periodText(facts().periods)).toBe('2026-27 · October – September');
    expect(periodCell(facts().periods)).toEqual([
      ['Lease year 2026-27', '1 October – 30 September'],
    ]);
    expect(
      periodCell([
        {
          label: '2024-29',
          settlement: 'intero-contratto',
          from: ym('2024-04'),
          to: ym('2029-03'),
        },
      ]),
    ).toEqual([['Contract 2024-29', 'April 2024 – March 2029']]);
  });

  it('title, button, cards and table', () => {
    const add = {
      choices: vi.fn(() => Promise.resolve({ banks: [], people: [] })),
      create: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
    };
    const outlet = render({ add });
    expect(outlet.querySelector('h1')?.textContent).toContain('Apartments');
    expect(texts(outlet, '.page-head .btn-primary')).toEqual(['Add apartment']);
    expect(texts(outlet, '.segmented span')).toEqual(['Cards', 'Table']);
    expect(texts(outlet, '.apartment-facts dt')).toEqual([
      'Current period',
      'Tenants',
      'Landlord',
      'Cash balance',
    ]);
    const table = render({ view: 'tabella' });
    expect(texts(table, 'thead th').map((t) => t?.trim())).toEqual([
      'Apartment',
      'Current period',
      'Tenants',
      'Landlord',
      'Cash balance',
      expect.stringMatching(/^Status/),
      'Open',
    ]);
    expect(texts(table, '.legend-item')).toEqual(['Up to date', 'To do', 'Late']);
    const empty = render({
      state: { kind: 'ready', model: { rows: [], reviewCount: 0, cards: [] } },
    });
    expect(texts(empty, 'p.muted')).toEqual(['There are no apartments in the group yet.']);
  });

  it('a folder that cannot be read when adding', async () => {
    const toast = vi.fn();
    const outlet = render({
      add: {
        choices: vi.fn(() => Promise.reject(new Error('x'))),
        create: vi.fn(),
        toast,
        reload: vi.fn(),
      },
    });
    outlet.querySelector<HTMLButtonElement>('.page-head .btn-primary')?.click();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith('The folder could not be read. Try again in a moment.'),
    );
  });
});
