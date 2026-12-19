/**
 * R577: what a page shows while it reads. Around the body of the bird of the logo turn an orange
 * ball and, inside it, a white one; when the page is ready they stop where the beak and the eye
 * are, the ball becomes the beak and the rest of the bird comes out (`robinSettled`). The drawing
 * is decorative; the text is the status for screen readers.
 */
import drawing from './assets/robin-loading.svg?raw';
import { el } from './view-util';

/** The balls reach their place, then the bird comes out and is seen for a moment (loading.css). */
const LANDING_MS = 300;
const BIRD_MS = 650;

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function loadingRobin(text: string): HTMLElement {
  const node = el('div', 'loading-robin');
  node.innerHTML = drawing;
  if (reducedMotion()) {
    // The whole bird, still: the ball is drawn as the beak it would become.
    const morph = node.querySelector('animate');
    const beak = morph?.getAttribute('values')?.split(';')[1];
    if (beak !== undefined) morph?.parentElement?.setAttribute('d', beak);
    morph?.remove();
  }
  const status = el('p', 'muted', text);
  status.setAttribute('role', 'status');
  node.append(status);
  return node;
}

/** The turn of an orbit now, in degrees between -180 and 180, from its computed matrix. */
function turnOf(orbit: Element): number {
  const [a = 1, b = 0] = (/matrix\(([^)]*)\)/.exec(getComputedStyle(orbit).transform)?.[1] ?? '')
    .split(',')
    .map(Number);
  return (Math.atan2(b, a) * 180) / Math.PI;
}

/** The endings under way: a second reading that ends on the same robin waits for the first. */
const endings = new WeakMap<HTMLElement, Promise<void>>();

/**
 * The page of `node` (a `loadingRobin`) is ready: it ends as the whole bird, and the promise says
 * when the page may be drawn. Nothing to wait (`undefined`) with a robin not seen yet (a quick
 * load), one no longer on the page, or with reduced motion.
 */
export function robinSettled(node: HTMLElement): Promise<void> | undefined {
  const under = endings.get(node);
  if (under !== undefined) return under;
  if (reducedMotion()) return undefined;
  if (!(Number(getComputedStyle(node).opacity) > 0.5)) return undefined;
  const orbits = [...node.querySelectorAll<SVGElement>('.orbit')];
  // Each ball stops turning where it is, then goes to its place by the short way.
  for (const orbit of orbits) {
    const turn = turnOf(orbit);
    orbit.style.transition = 'none';
    orbit.style.animation = 'none';
    orbit.style.transform = `rotate(${String(turn)}deg)`;
  }
  void node.getBoundingClientRect();
  for (const orbit of orbits) {
    orbit.style.transition = '';
    orbit.style.transform = 'rotate(0deg)';
  }
  const ending = new Promise<void>((resolve) => {
    setTimeout(() => {
      node.classList.add('ready');
      // Not every engine of the tests has the animations of SVG.
      (node.querySelector('animate') as Partial<SVGAnimationElement> | null)?.beginElement?.();
      setTimeout(resolve, BIRD_MS);
    }, LANDING_MS);
  });
  endings.set(node, ending);
  return ending;
}

/** `reading`, and then the ending of `robin`, the one shown for it: for a `then` of a page. */
export function afterRobin<T>(robin: HTMLElement, reading: Promise<T>): Promise<T> {
  return reading.then((value) => robinSettled(robin)?.then(() => value) ?? value);
}
