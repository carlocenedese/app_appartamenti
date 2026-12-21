import { describe, expect, it } from 'vitest';
import { renderShell } from '../../src/shell';
import type { Route, ShellInput } from '../../src/shell';

const draw = (route: Route, over: Partial<ShellInput> = {}) => {
  const root = document.createElement('div');
  renderShell(root, {
    route,
    apartments: [
      { id: 'a1', name: 'Flat One' },
      { id: 'a2', name: 'Flat Two' },
    ],
    onApartment: () => undefined,
    ...over,
  });
  return root;
};

describe('the frame in English', () => {
  it('side bar, top bar and the counts, singular and plural', () => {
    const root = draw({ page: 'home' }, { reviewCount: 1 });
    expect([...root.querySelectorAll('.nav-label')].map((n) => n.textContent)).toEqual([
      'Home',
      'To review',
      'Apartments',
      'History',
      'Due dates and payments',
      'Balance between accounts',
      'Taxes and estimates',
      'Guide',
    ]);
    expect(root.querySelector('.nav-group')?.textContent).toBe('Bank and taxes');
    expect(root.querySelector('.brand-note')?.getAttribute('aria-label')).toBe('2 apartments');
    expect(
      root.querySelector('.nav-item .counter')?.parentElement?.getAttribute('aria-label'),
    ).toBe('To review, 1 item');
    expect(draw({ page: 'home' }, { reviewCount: 3 }).textContent).toContain('To review');
    expect(
      draw({ page: 'home' }, { reviewCount: 3 })
        .querySelector('.nav-item .counter')
        ?.parentElement?.getAttribute('aria-label'),
    ).toBe('To review, 3 items');
    expect(root.querySelector('.skip')?.textContent).toBe('Skip to content');
    expect(root.querySelector('.brand-link')?.getAttribute('aria-label')).toBe(
      'Robin · 2 apartments',
    );
    // The apartment select only on the pages of an apartment (m-A28).
    expect(root.querySelector('.topbar select')).toBeNull();
    expect(
      draw({ page: 'appartamento', apartmentId: 'a1', tab: 'affitti' }).querySelector(
        '.topbar select option',
      )?.textContent,
    ).toBe('All apartments');
  });

  it('the head of an apartment and its tabs', () => {
    const root = draw(
      { page: 'appartamento', apartmentId: 'a1', tab: 'affitti' },
      { onEdit: () => undefined },
    );
    expect(root.querySelector('h1')?.textContent).toBe('Flat One');
    expect([...root.querySelectorAll('[role="tab"], .tabs a')].map((t) => t.textContent)).toEqual(
      expect.arrayContaining(['Rents and payments', 'Bills', 'Settlement', 'Past periods']),
    );
    expect(root.querySelector('.apartment-head .icon-action')?.getAttribute('aria-label')).toBe(
      'Edit Flat One',
    );
  });
});
