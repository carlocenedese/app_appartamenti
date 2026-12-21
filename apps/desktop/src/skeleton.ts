/**
 * R606 (owner, 21 Dec 2026: «sagome grigie»): what a page shows while it reads, the grey shapes of
 * what will arrive, as «Bollette» and «Scadenze e pagamenti» (`placeholder`, home.css). Still, so
 * nothing to do for reduced motion; the sentence is the status for screen readers only.
 */
import { placeholder } from './home';
import { el } from './view-util';

/** A table; the preview beside the fields of a document; a list of rows; lines of text. */
export type SkeletonShape = 'table' | 'document' | 'list' | 'text';

const LIST_ROWS = 5;
const TEXT_LINES = 6;

const SHAPES: Readonly<Record<SkeletonShape, () => HTMLElement>> = {
  table: () => placeholder('placeholder-table'),
  document: () => {
    const body = el('div', 'review-body');
    body.append(placeholder('placeholder-table'), placeholder('placeholder-table'));
    return body;
  },
  list: () => {
    const rows = el('div', 'list');
    for (let i = 0; i < LIST_ROWS; i += 1) rows.append(placeholder('placeholder-row'));
    return rows;
  },
  text: () => {
    const lines = el('div', 'placeholder-text');
    lines.append(placeholder('placeholder-title'));
    for (let i = 0; i < TEXT_LINES; i += 1) lines.append(placeholder('placeholder-line'));
    return lines;
  },
};

/** The status with `text` and the shape, to put where the page will be. */
export function skeleton(shape: SkeletonShape, text: string): HTMLElement[] {
  const status = el('p', 'visually-hidden', text);
  status.setAttribute('role', 'status');
  return [status, SHAPES[shape]()];
}
