/**
 * Review I3, M2 and M3: the line of a closed period, linked to its «Conguaglio» (where «Riapri il
 * conguaglio» is), and the buttons it turns off: `aria-disabled` and no action, so a screen
 * reader still reaches them and hears the line.
 */
import { infoTip } from './info-tip';
import { el } from './view-util';
import { TEXT } from './closed-note.text';

/**
 * The id of the line of the closed period `label`, for `aria-describedby`; `apartmentId` on a
 * page of several apartments (Cronologia), where two may share a label.
 */
export const lockId = (label: string, apartmentId?: string): string =>
  `periodo-chiuso-${apartmentId === undefined ? '' : `${apartmentId}-`}${label}`;

/**
 * The line of the closed period `label`. `shown`: it is the period on screen («Periodo
 * chiuso …»); `href`: the address of its «Conguaglio», absent with the invented data; `of`: its
 * apartment, on a page of several.
 */
export function closedNote(
  label: string,
  className: string,
  href?: (label: string) => string,
  shown = false,
  of?: { id: string; name: string },
): HTMLElement {
  const p = el('p', `page-note closed-note ${className}`);
  p.id = lockId(label, of?.id);
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  const [before, link] = shown ? TEXT.shown : TEXT.closed(label, of?.name);
  p.append(glyph, before);
  if (href === undefined) p.append(`${link}.`);
  else {
    const a = el('a', 'link', link);
    a.href = href(label);
    p.append(a, '.');
  }
  return p;
}

/** The lines of the closed periods `labels`, once each, in order. */
export function closedNotes(
  labels: readonly (string | undefined)[],
  className: string,
  href?: (label: string) => string,
): HTMLElement[] {
  return [...new Set(labels.filter((l) => l !== undefined))].map((l) =>
    closedNote(l, className, href),
  );
}

/** The lock of a control turned off by a closed period, hidden from screen readers (B-41). */
function lockGlyph(): HTMLElement {
  const glyph = el('span', 'icon icon-lock');
  glyph.setAttribute('aria-hidden', 'true');
  return glyph;
}

/** Why the closed period `label` turns a control off: its line as one sentence. */
export const closedReason = (label: string, apartment?: string): string =>
  `${TEXT.closed(label, apartment).join('')}.`;

/**
 * A state sign that a closed period locks (B-41, R603): the sign with the lock, named `name`, its
 * reason in the house tooltip on hover and on focus; `aria-disabled`, no action.
 */
export function lockedSign(
  sign: HTMLElement,
  name: string,
  label: string,
  id: string,
): HTMLElement {
  sign.removeAttribute('title');
  const host = infoTip(name, id, [closedReason(label)], 'left', sign);
  const button = host.querySelector('button');
  button?.append(lockGlyph());
  button?.setAttribute('aria-disabled', 'true');
  button?.classList.add('is-locked');
  return host;
}

/**
 * `node` turned off by the closed period `label`: a copy without its actions (a clone keeps no
 * listener), `aria-disabled`, described by the line of the period; a button shows the lock.
 */
export function lockedButton<T extends HTMLElement>(
  node: T,
  label: string,
  apartmentId?: string,
): T {
  return lockInPlace(node.cloneNode(true) as T, label, apartmentId);
}

/** `node` itself turned off as `lockedButton` does, for a node whose actions do nothing already. */
export function lockInPlace<T extends HTMLElement>(
  node: T,
  label: string,
  apartmentId?: string,
): T {
  node.setAttribute('aria-disabled', 'true');
  node.setAttribute('aria-describedby', lockId(label, apartmentId));
  node.classList.add('is-locked');
  if (node instanceof HTMLButtonElement) node.append(lockGlyph());
  return node;
}
