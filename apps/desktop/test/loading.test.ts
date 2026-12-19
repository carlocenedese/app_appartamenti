import { describe, expect, it } from 'vitest';
import { loadingRobin } from '../src/loading';
import css from '../src/loading.css?raw';

// R577: the robin that reads a sheet while a page loads.
describe('loadingRobin', () => {
  it('keeps the text for screen readers and hides the drawing from them', () => {
    const node = loadingRobin('Carico i documenti…');
    const status = node.querySelector('[role="status"]');
    expect(status?.textContent).toBe('Carico i documenti…');
    const drawing = node.querySelector('svg');
    expect(drawing?.getAttribute('aria-hidden')).toBe('true');
    expect(drawing?.getAttribute('focusable')).toBe('false');
  });

  it('takes its colours from the tokens, in both themes', () => {
    const node = loadingRobin('Carico la guida…');
    expect(node.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}/i);
    expect(css).toContain('var(--simbolo-inchiostro)');
    expect(css).toContain('var(--simbolo-accento)');
  });

  it('waits before it appears and stands still with reduced motion', () => {
    expect(css).toMatch(/\.loading-robin \{[^}]*animation: [^;]* 0\.3s both/);
    const cut = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const reduced = /\{([^{}]*)\{\s*animation: none/.exec(css.slice(cut))?.[1] ?? '';
    // Every part that moves is named there: a weaker selector would lose to the rule that moves it.
    const moving = [...css.slice(0, cut).matchAll(/(\.loading-robin \.[\w-]+) \{[^}]*animation:/g)];
    expect(moving.length).toBeGreaterThan(4);
    for (const [, selector] of moving) expect(reduced).toContain(selector);
  });
});
