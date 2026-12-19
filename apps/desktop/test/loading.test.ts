import { describe, expect, it } from 'vitest';
import { loadingRobin } from '../src/loading';
import css from '../src/loading.css?raw';

// R573: the robin that reads a sheet while a page loads.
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
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.loading-robin svg \*[^}]*animation: none/);
  });
});
