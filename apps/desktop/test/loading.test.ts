import { afterEach, describe, expect, it, vi } from 'vitest';
import { afterRobin, loadingRobin, robinSettled } from '../src/loading';
import css from '../src/loading.css?raw';

// R577: two balls turn around the body of the robin; when the page is ready they become the robin.
describe('loadingRobin', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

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
    expect(css).toContain('var(--neutri-superficie)');
  });

  it('turns the white ball that is the eye, and an orange ball that ends as the beak', () => {
    const node = loadingRobin('Carico il registro…');
    const eye = node.querySelector('.orbit-white circle');
    // The eye of the logo, to the hundredth: at the end nothing has to change shape.
    expect([eye?.getAttribute('cx'), eye?.getAttribute('cy'), eye?.getAttribute('r')]).toEqual([
      '21.76',
      '13.12',
      '1.408',
    ]);
    const morph = node.querySelector('.orbit-accent path animate');
    const [ball, beak] = (morph?.getAttribute('values') ?? '').split(';');
    expect(ball).toBe(node.querySelector('.orbit-accent path')?.getAttribute('d'));
    // The beak of the logo, corner by corner.
    for (const corner of ['24.64 12.8', '29.76 14.72', '24.96 16.64'])
      expect(beak).toContain(corner);
  });

  it('waits before it appears and is the whole robin, still, with reduced motion', () => {
    expect(css).toMatch(/\.loading-robin \{[^}]*animation: [^;]* 0\.3s both/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.loading-robin \.orbit[^{]*\{[^}]*animation: none/);
    for (const part of ['tail', 'legs', 'branch', 'breast', 'belly', 'pupil']) {
      expect(reduced).toMatch(new RegExp(`\\.loading-robin \\.${part}[,\\s][^}]*transform: none`));
    }
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const still = loadingRobin('Carico i documenti…');
    expect(still.querySelector('.orbit-accent path')?.getAttribute('d')).toContain('29.76 14.72');
    expect(still.querySelector('animate')).toBeNull();
  });
});

describe('robinSettled', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  /** A robin on the page, seen as `opacity` and with its balls a quarter turn away. */
  const shown = (opacity: string): HTMLElement => {
    const node = loadingRobin('Carico i documenti…');
    document.body.append(node);
    const real = window.getComputedStyle.bind(window);
    vi.stubGlobal('getComputedStyle', (element: Element) =>
      element === node
        ? { opacity }
        : element.classList.contains('orbit')
          ? { transform: 'matrix(0, 1, -1, 0, 0, 0)' }
          : real(element),
    );
    return node;
  };

  it('does not wait for a robin not seen yet, or with reduced motion', () => {
    // No style at all: a robin that is not on the page any more.
    expect(robinSettled(loadingRobin('Carico i documenti…'))).toBeUndefined();
    // A quick load: the robin has only begun to appear.
    expect(robinSettled(shown('0.3'))).toBeUndefined();
    const seen = shown('1');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(robinSettled(seen)).toBeUndefined();
    expect(seen.classList.contains('ready')).toBe(false);
  });

  it('brings the balls to their place, makes the robin, then lets the page draw', async () => {
    vi.useFakeTimers();
    const node = shown('1');
    const settled = robinSettled(node);
    expect(settled).toBeInstanceOf(Promise);
    const orbit = node.querySelector<SVGElement>('.orbit-accent');
    // From a quarter turn, the short way back to the place of the beak.
    expect(orbit?.style.transform).toBe('rotate(0deg)');
    expect(orbit?.style.animation).toContain('none');
    expect(node.classList.contains('ready')).toBe(false);
    // A second reading that ends meanwhile joins the same ending: the bird is not made twice.
    expect(robinSettled(node)).toBe(settled);
    let drawn = false;
    void settled?.then(() => (drawn = true));
    await vi.advanceTimersByTimeAsync(300);
    expect(node.classList.contains('ready')).toBe(true);
    expect(drawn).toBe(false);
    await vi.advanceTimersByTimeAsync(650);
    expect(drawn).toBe(true);
  });
});

describe('afterRobin', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('gives what was read at once when there is nothing to end', async () => {
    await expect(afterRobin(loadingRobin('Carico la guida…'), Promise.resolve(7))).resolves.toBe(7);
  });

  it('gives what was read after the ending of its own robin, and an error at once', async () => {
    vi.useFakeTimers();
    const node = loadingRobin('Carico i documenti…');
    document.body.append(node);
    vi.stubGlobal('getComputedStyle', () => ({ opacity: '1', transform: 'none' }));
    let read: number | undefined;
    void afterRobin(node, Promise.resolve(7)).then((value) => (read = value));
    await vi.advanceTimersByTimeAsync(900);
    expect(read).toBeUndefined();
    await vi.advanceTimersByTimeAsync(100);
    expect(read).toBe(7);
    const failed = afterRobin(loadingRobin('Carico i documenti…'), Promise.reject(new Error('no')));
    await expect(failed).rejects.toThrow('no');
  });
});
