/**
 * Review I3, M2 and M3: the line of a closed period, linked to its «Conguaglio» (where «Riapri il
 * conguaglio» is), and the buttons it turns off: `aria-disabled` and no action, so a screen
 * reader still reaches them and hears the line.
 */
import { el } from './view-util';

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
  const [before, link] = shown
    ? ['Periodo chiuso: per cambiarlo riaprilo dal ', 'Conguaglio']
    : [
        `Il conguaglio ${label}${of === undefined ? '' : ` di ${of.name}`} è chiuso: per cambiare quello che contava riaprilo dal `,
        `Conguaglio ${label}`,
      ];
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

/**
 * `node` turned off by the closed period `label`: a copy without its actions (a clone keeps no
 * listener), `aria-disabled`, described by the line of the period.
 */
export function lockedButton<T extends HTMLElement>(
  node: T,
  label: string,
  apartmentId?: string,
): T {
  const off = node.cloneNode(true) as T;
  off.setAttribute('aria-disabled', 'true');
  off.setAttribute('aria-describedby', lockId(label, apartmentId));
  off.classList.add('is-locked');
  return off;
}
