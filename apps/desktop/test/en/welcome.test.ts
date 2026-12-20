import { describe, expect, it, vi } from 'vitest';
import { renderWelcome } from '../../src/welcome';

describe('the welcome in English', () => {
  it('the first and the last page', () => {
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    renderWelcome(root, { start: vi.fn(), open: vi.fn() });
    expect(root.querySelector('h2')?.textContent).toBe('It reads the bills, 1 of 5');
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Skip',
      'Next',
    ]);
    renderWelcome(root, { start: vi.fn(), open: vi.fn() }, 2);
    expect(root.querySelector('h2 .visually-hidden')?.textContent).toBe(', 2 of 5');
    renderWelcome(root, { start: vi.fn(), open: vi.fn() }, 5);
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Start from scratch',
      'Open a Robin folder',
      'Back',
    ]);
  });
});
