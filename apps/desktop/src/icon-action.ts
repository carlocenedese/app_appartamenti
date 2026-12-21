/** An action shown as a familiar icon, explained by the house tooltip (owner rule, 21 Dec 2026; R601). */
import { infoTip } from './info-tip';
import { el } from './view-util';
import { TEXT } from './icon-action.text';

/** The actions that have a clear icon: the same icon for the same action everywhere. */
export const ICON_KINDS = [
  'edit',
  'remove',
  'pdf',
  'folder',
  'undo',
  'markPaid',
  'markSettled',
  'download',
  'add',
  'close',
  'more',
] as const;
export type IconKind = (typeof ICON_KINDS)[number];

/** The icon of each kind: a mask of `assets` (shell.css), or the sign the app already writes. */
const GLYPHS: Readonly<Record<IconKind, string>> = {
  edit: 'icon-pencil',
  remove: 'icon-trash',
  pdf: 'icon-file-pdf',
  folder: 'icon-folder',
  undo: 'icon-undo',
  markPaid: 'icon-euro',
  // A settlement (R604): the € of «paid», with its own word.
  markSettled: 'icon-euro',
  download: 'icon-download',
  add: 'icon-plus',
  close: '×',
  more: '⋯',
};

/** The icon of `kind`, hidden from screen readers: for a button, or an item of `rowMenu`. */
export function iconGlyph(kind: IconKind): HTMLElement {
  const glyph = GLYPHS[kind];
  const node = glyph.startsWith('icon-')
    ? el('span', `icon ${glyph}`)
    : el('span', 'icon-glyph', glyph);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

let made = 0;

/**
 * A button of one icon. `label` is its whole name for a screen reader («Modifica: tasso del
 * 2026»); the tooltip, the fixed word of `kind`, shows on hover and on keyboard focus (`infoTip`,
 * never `title`). Returns the host to place; the button is its `button` child. Two or more side
 * by side go in `iconActions`. Only in an action cell or a row of actions: its 32 px target would
 * make a line of prose taller.
 */
export function iconAction(kind: IconKind, label: string, onClick: () => void): HTMLElement {
  made += 1;
  const host = infoTip(
    label,
    `icon-action-${String(made)}`,
    [TEXT[kind]],
    'below',
    iconGlyph(kind),
    [],
    true,
  );
  host.classList.add('icon-action-host');
  const button = host.querySelector('button');
  if (button !== null) {
    button.className = 'icon-action';
    // The tooltip repeats the start of the name: not read twice.
    button.removeAttribute('aria-describedby');
    button.addEventListener('click', onClick);
  }
  return host;
}

/** Icon actions side by side, 8 px apart. */
export function iconActions(...actions: readonly HTMLElement[]): HTMLElement {
  const group = el('span', 'icon-actions');
  group.append(...actions);
  return group;
}
