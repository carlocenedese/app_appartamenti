/**
 * R577: what a page shows while it reads: the bird of the logo that reads a sheet, and the text.
 * The drawing is decorative; the text is the status for screen readers.
 */
import drawing from './assets/robin-reading.svg?raw';
import { el } from './view-util';

export function loadingRobin(text: string): HTMLElement {
  const node = el('div', 'loading-robin');
  node.innerHTML = drawing;
  const status = el('p', 'muted', text);
  status.setAttribute('role', 'status');
  node.append(status);
  return node;
}
