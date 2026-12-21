import { describe, expect, it, vi } from 'vitest';
import { SETUP_DONE, setupStepView, setupStrip } from '../../src/setup-steps';

describe('the strip of the first steps in English', () => {
  it('a step and the end', () => {
    const facts = { apartments: 0, tenants: 0, movements: 0, bills: 0 };
    expect(setupStepView(2, facts)).toEqual({
      title: 'STEP 2 OF 5 · APARTMENT',
      text: 'Add the first apartment: in Apartments, «Add apartment». Without an apartment the other steps are skipped.',
      action: { label: 'Go to Apartments', hash: '#/appartamenti' },
    });
    expect(setupStepView(3, { ...facts, apartments: 1 })).toMatchObject({
      title: 'STEP 3 OF 5 · TENANTS',
    });
    expect(SETUP_DONE.title).toBe('FIRST STEPS DONE');
    const strip = setupStrip({ later: vi.fn(), summary: vi.fn(), close: vi.fn() });
    expect(strip.box.getAttribute('aria-label')).toBe('First steps');
    expect([...strip.box.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Import the bills',
      "I'll do it later",
      'See the summary',
      'Close',
    ]);
  });
});
