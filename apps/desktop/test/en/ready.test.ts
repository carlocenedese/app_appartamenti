import { describe, expect, it, vi } from 'vitest';
import { renderReady } from '../../src/ready';

describe('«Robin è pronto» in English', () => {
  const draw = (apartments: number, tenants: number, historyFrom?: string) => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    renderReady(root, {
      summary: { apartments, tenants, ...(historyFrom === undefined ? {} : { historyFrom }) },
      todo: [],
      onHome: vi.fn(),
      onOpen: vi.fn(),
    });
    return root;
  };

  it('title, button and the line of what was found, singular and plural', () => {
    const root = draw(3, 1, '2023-24');
    expect(root.querySelector('h2')?.textContent).toBe('Robin is ready');
    expect(root.querySelector('.first-run-subtitle')?.textContent).toBe(
      'This is what it found in the folder',
    );
    expect(root.querySelector('.ready-list li')?.textContent).toBe(
      '3 apartments, 1 tenant, past periods from 2023-24',
    );
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Go to Home']);
    expect(draw(1, 2).querySelector('.ready-list li')?.textContent).toBe('1 apartment, 2 tenants');
  });
});
