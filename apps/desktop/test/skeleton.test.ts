import { describe, expect, it } from 'vitest';
import { skeleton } from '../src/skeleton';

// R606: a page that reads shows grey shapes of what will arrive, never an animation.
describe('skeleton', () => {
  const classes = (nodes: readonly HTMLElement[]) => nodes.map((n) => n.className);

  it('says the loading sentence to screen readers only, and hides the shapes from them', () => {
    for (const shape of ['table', 'document', 'list', 'text'] as const) {
      const [status, ...shapes] = skeleton(shape, 'Carico i documenti…');
      expect([status?.getAttribute('role'), status?.className, status?.textContent]).toEqual([
        'status',
        'visually-hidden',
        'Carico i documenti…',
      ]);
      expect(shapes).toHaveLength(1);
      const [box] = shapes;
      const grey = box?.classList.contains('placeholder')
        ? [box]
        : [...(box?.querySelectorAll('.placeholder') ?? [])];
      expect(grey.length).toBeGreaterThan(0);
      expect(grey.every((g) => g.getAttribute('aria-hidden') === 'true')).toBe(true);
      // Nothing moves: no drawing, no animation to wait for.
      expect(box?.querySelector('svg, animate')).toBeNull();
    }
  });

  it('has the shape of its page: a table, the preview beside the fields, a list, lines of text', () => {
    expect(classes(skeleton('table', 'x').slice(1))).toEqual(['placeholder placeholder-table']);
    const [, doc] = skeleton('document', 'x');
    expect(doc?.className).toBe('review-body');
    expect(classes([...(doc?.children ?? [])] as HTMLElement[])).toEqual([
      'placeholder placeholder-table',
      'placeholder placeholder-table',
    ]);
    const [, list] = skeleton('list', 'x');
    expect(list?.className).toBe('list');
    expect(list?.querySelectorAll('.placeholder-row')).toHaveLength(5);
    const [, text] = skeleton('text', 'x');
    expect(text?.className).toBe('placeholder-text');
    expect(text?.firstElementChild?.className).toBe('placeholder placeholder-title');
    expect(text?.querySelectorAll('.placeholder-line')).toHaveLength(6);
  });
});
