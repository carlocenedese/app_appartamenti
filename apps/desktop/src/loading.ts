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

/**
 * The page under `root` is ready: the robin that waits there ends as the whole bird, and the
 * promise says when the page may be drawn. Nothing to wait (`undefined`) without a robin, with one
 * not seen yet (a quick load) or with reduced motion.
 */
export function robinSettled(root: ParentNode): Promise<void> | undefined {
  const node = root.querySelector<HTMLElement>('.loading-robin');
  if (node === null || reducedMotion()) return undefined;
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
  return new Promise((resolve) => {
    setTimeout(() => {
      node.classList.add('ready');
      node.querySelector<SVGAnimationElement>('animate')?.beginElement();
      setTimeout(resolve, BIRD_MS);
    }, LANDING_MS);
  });
}

/** `reading`, and then the end of the robin under `root` (loading.ts): for a `then` of a page. */
export function afterRobin<T>(root: ParentNode, reading: Promise<T>): Promise<T> {
  return reading.then((value) => robinSettled(root)?.then(() => value) ?? value);
}
