/**
 * The message that appears after an action (Figma component «Avviso», REGOLE §4 and §7): dark at
 * the bottom with the happy robin, gone by itself after 5 seconds. It never takes the focus; the
 * region it lives in is announced politely to screen readers. After an operation it may offer
 * «Annulla» for it (R518, answer 26): the button goes with the message, and the 5 seconds wait
 * while the pointer or the keyboard is on it.
 */
import { el } from './view-util';

export const TOAST_MS = 5000;

/** Calls `done` after `ms` milliseconds; the returned function cancels it. */
export type Timer = (ms: number, done: () => void) => () => void;

/** What the screens call after a write: `undo`, the operations it wrote, oldest first. */
export type Toast = (text: string, undo?: readonly string[]) => void;

/** Says `text`, with the operations to undo only when there are some. */
export const told = (toast: Toast, text: string, undo?: readonly string[]): void => {
  if (undo === undefined || undo.length === 0) toast(text);
  else toast(text, undo);
};

/** A button in the message: it closes the message and runs. */
export interface ToastAction {
  label: string;
  /** For screen readers: what the button does. */
  ariaLabel?: string;
  run: () => void;
}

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
): (text: string, action?: ToastAction) => void {
  host.classList.add('toast-region');
  host.setAttribute('aria-live', 'polite');
  host.setAttribute('role', 'status');
  let cancel = (): void => undefined;
  return (text, action) => {
    cancel();
    const toast = el('div', 'toast');
    const robin = el('span', 'robin-ok');
    robin.setAttribute('aria-hidden', 'true');
    toast.append(robin, el('span', '', text));
    const clear = (): void => {
      if (host.firstChild === toast) host.replaceChildren();
    };
    const start = (): void => {
      cancel();
      cancel = timer(TOAST_MS, clear);
    };
    if (action !== undefined) {
      const run = el('button', 'btn btn-small toast-action', action.label);
      run.type = 'button';
      if (action.ariaLabel !== undefined) run.setAttribute('aria-label', action.ariaLabel);
      run.addEventListener('click', () => {
        cancel();
        clear();
        action.run();
      });
      toast.append(run);
      // The time to read and reach the button (WCAG 2.2.1): it waits while one is on it.
      let held = 0;
      const hold = (): void => {
        held += 1;
        cancel();
      };
      const release = (): void => {
        held = Math.max(0, held - 1);
        if (held === 0) start();
      };
      toast.addEventListener('mouseenter', hold);
      toast.addEventListener('mouseleave', release);
      toast.addEventListener('focusin', hold);
      toast.addEventListener('focusout', release);
    }
    host.replaceChildren(toast);
    start();
  };
}
