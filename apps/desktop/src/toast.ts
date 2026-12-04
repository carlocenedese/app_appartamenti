/**
 * The message that appears after an action (Figma component «Avviso», REGOLE §4 and §7): dark at
 * the bottom with the happy robin, gone by itself after 5 seconds. It never takes the focus; the
 * region it lives in is announced politely to screen readers.
 */
import { el } from './view-util';

export const TOAST_MS = 5000;

/** Calls `done` after `ms` milliseconds; the returned function cancels it. */
export type Timer = (ms: number, done: () => void) => () => void;

const browserTimer: Timer = (ms, done) => {
  const handle = setTimeout(done, ms);
  return () => clearTimeout(handle);
};

/**
 * Makes `host` the region of the messages and returns the function that shows one. A new message
 * replaces the one on screen and starts its 5 seconds again.
 */
export function createToaster(
  host: HTMLElement,
  timer: Timer = browserTimer,
): (text: string) => void {
  host.classList.add('toast-region');
  host.setAttribute('aria-live', 'polite');
  host.setAttribute('role', 'status');
  let cancel = (): void => undefined;
  return (text) => {
    cancel();
    const toast = el('div', 'toast');
    const robin = el('span', 'robin-ok');
    robin.setAttribute('aria-hidden', 'true');
    toast.append(robin, el('span', '', text));
    host.replaceChildren(toast);
    cancel = timer(TOAST_MS, () => host.replaceChildren());
  };
}
