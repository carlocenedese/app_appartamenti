import { describe, expect, it, vi } from 'vitest';
import type { Supply } from '@bollette/core';
import { renderSupplies } from '../../src/supplies-view';
import { renderSupplyLink } from '../../src/supply-link-view';

const apartments = [
  { id: 'a1', name: 'Flat One' },
  { id: 'a2', name: 'Flat Two' },
];
const supply = {
  id: 's1',
  v: 1,
  rev: 1,
  label: 'IT001E00000000',
  apartments: [
    { apartmentId: 'a1', weight: 6667 },
    { apartmentId: 'a2', weight: 3333 },
  ],
} as Supply;
const buttons = (root: HTMLElement) =>
  [...root.querySelectorAll('button')].map((b) => b.textContent);

describe('«Utenze» in English', () => {
  it('title, empty list, buttons and the question before removing', () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    const input = {
      supplies: [] as Supply[],
      apartments,
      notes: [],
      onUpdate: vi.fn(() => Promise.resolve()),
      onRemove: vi.fn(() => Promise.resolve()),
      onAddNote: vi.fn(() => Promise.resolve()),
    };
    renderSupplies(root, input);
    expect(root.querySelector('h2')?.textContent).toBe('Utilities');
    expect(root.querySelector('p')?.textContent).toBe(
      'No utility linked. They are linked from the bill to review.',
    );
    renderSupplies(root, { ...input, supplies: [supply] });
    expect(buttons(root)).toEqual(['Edit', 'Remove', 'Add note']);
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Remove')?.click();
    expect(root.querySelector('.confirm-box p')?.textContent).toBe(
      'Remove the utility IT001E00000000?',
    );
    expect(buttons(root)).toContain('Yes, remove');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Add note')?.click();
    expect(root.querySelector('textarea')?.getAttribute('aria-label')).toBe('Note');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Save note')?.click();
    expect(root.querySelector('.error')?.textContent).toBe('Write the note before saving it.');
  });
});

describe('«A chi appartiene l’utenza?» in English', () => {
  it('title, rows, origin and total; the problem of the core stays Italian', () => {
    const root = document.createElement('div');
    renderSupplyLink(root, {
      label: 'IT001E00000000',
      suggested: [
        { apartmentId: 'a1', origin: 'catasto' },
        { apartmentId: 'a2', origin: 'indirizzo' },
      ],
      apartments,
      onConfirm: vi.fn(() => Promise.resolve()),
    });
    expect(root.querySelector('h2')?.textContent).toBe('Who does the utility belong to?');
    expect([...root.querySelectorAll('.chip')].map((c) => c.textContent)).toEqual([
      'from land registry data',
      'from the address',
    ]);
    expect(root.querySelector('select')?.getAttribute('aria-label')).toBe('Apartment 1');
    expect(root.querySelector('input.percent')?.getAttribute('aria-label')).toBe('Percentage 1');
    expect(root.querySelector('.total')?.textContent).toBe('Total: 0,00%');
    expect(root.querySelector('.problem')?.getAttribute('lang')).toBe('it');
    expect(buttons(root)).toEqual([
      'Remove row',
      'Remove row',
      '+ Add apartment',
      'Link and continue',
    ]);
    expect(root.querySelector('.note span')?.textContent).toBe('Note (optional)');
  });
});
