/**
 * R566: the image of a person, an apartment or a maintenance supplier, and the panel that changes
 * it. The bird is the one of the logo, drawn in the colour of its tokens (`--avatar-<colour>-…`);
 * a photo is a small JPEG made here from the file chosen, never the file itself.
 */
import { AVATAR_COLORS, AVATAR_PHOTO_MAX, avatarKey, defaultLook } from '@bollette/core';
import type { AvatarLook, AvatarTarget } from '@bollette/core';
import bird from './assets/robin-avatar.svg?raw';
import type { ActionOutcome } from './settlement-data';
import { el } from './view-util';

export const PHOTO_REFUSED = 'Questa immagine non si può usare: prova con un’altra.';

/** The looks read from the folder, by `avatarKey`; a target without one has `defaultLook`. */
export type Looks = ReadonlyMap<string, AvatarLook>;
export const lookOf = (looks: Looks | undefined, target: AvatarTarget): AvatarLook =>
  looks?.get(avatarKey(target)) ?? defaultLook(target);

/** What draws an avatar on a page: editable where the caller allows it (`editable`). */
export type AvatarOf = (
  target: AvatarTarget,
  name: string,
  options?: { className?: string; editable?: boolean },
) => HTMLElement;

/** Robin's own rows (Cronologia): the bird of the logo. */
export const ROBIN_LOOK: AvatarLook = { kind: 'robin', color: 'indaco' };

const initialOf = (name: string): string => ([...name.trim()][0] ?? '').toLocaleUpperCase('it');

/** Draws `look` into `node`, keeping the classes that are not of the avatar (`avatar-…`). */
function paint(node: HTMLElement, look: AvatarLook, name: string): void {
  for (const c of [...node.classList]) if (c.startsWith('avatar-')) node.classList.remove(c);
  node.classList.add('avatar');
  node.replaceChildren();
  if (look.kind === 'initial') {
    node.textContent = initialOf(name);
  } else if (look.kind === 'robin') {
    node.classList.add('avatar-robin', `avatar-${look.color}`);
    node.innerHTML = bird;
  } else {
    node.classList.add('avatar-photo');
    const img = el('img');
    img.src = look.dataUrl;
    img.alt = '';
    node.append(img);
  }
}

/** An avatar beside its name: decorative, hidden from screen readers. */
export function avatarNode(
  target: AvatarTarget,
  look: AvatarLook,
  name: string,
  className = '',
): HTMLElement {
  const node = el('span', className);
  node.setAttribute('aria-hidden', 'true');
  node.dataset.avatar = avatarKey(target);
  node.dataset.avatarName = name;
  paint(node, look, name);
  return node;
}

/** After a change, every avatar of `target` on the screen shows `look`. */
export function refreshAvatars(root: ParentNode, target: AvatarTarget, look: AvatarLook): void {
  for (const node of root.querySelectorAll<HTMLElement>(
    `[data-avatar="${CSS.escape(avatarKey(target))}"]`,
  )) {
    paint(node, look, node.dataset.avatarName ?? '');
  }
}

// --- The photo ---------------------------------------------------------------------------------

export interface Decoded {
  width: number;
  height: number;
  close?: () => void;
}
/** Decoding and drawing, apart so the tests can do without a canvas. */
export interface PhotoTools {
  decode: (file: Blob) => Promise<Decoded>;
  /** The centred square of `image` at `size`×`size`, as a JPEG data URL of `quality`. */
  encode: (image: Decoded, size: number, quality: number) => string;
}

export const canvasTools: PhotoTools = {
  decode: (file) => createImageBitmap(file),
  encode: (image, size, quality) => {
    const canvas = el('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (context === null) return '';
    const side = Math.min(image.width, image.height);
    // A JPEG has no transparency: what was transparent comes out white, not black.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(
      image as unknown as CanvasImageSource,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    return canvas.toDataURL('image/jpeg', quality);
  },
};

const TRIES = [
  [256, 0.85],
  [256, 0.7],
  [192, 0.7],
  [160, 0.6],
] as const;
/** A file larger than this is refused before it is decoded (a photo of a phone is far smaller). */
const LARGEST_FILE = 20 * 1024 * 1024;

/** The photo of `file` as the folder keeps it, or `undefined` when it cannot be one. */
export async function photoDataUrl(
  file: Blob,
  tools: PhotoTools = canvasTools,
): Promise<string | undefined> {
  if (file.size > LARGEST_FILE) return undefined;
  let image: Decoded;
  try {
    image = await tools.decode(file);
  } catch {
    return undefined;
  }
  try {
    for (const [size, quality] of TRIES) {
      const url = tools.encode(image, size, quality);
      if (url.startsWith('data:image/jpeg;base64,') && url.length <= AVATAR_PHOTO_MAX) return url;
    }
    return undefined;
  } finally {
    image.close?.();
  }
}

// --- The panel ---------------------------------------------------------------------------------

export interface PickerIo {
  save: (look: AvatarLook) => Promise<ActionOutcome>;
  /** Back to `defaultLook`. */
  remove: () => Promise<ActionOutcome>;
  /** `undo`: the operations «Annulla» in the message takes back. */
  toast: (text: string, undo?: readonly string[]) => void;
  /** The look saved, for the next drawing of the pages. */
  remember: (look: AvatarLook) => void;
  /** The look of now, read when the panel opens: another panel of the target may have changed it. */
  current?: () => AvatarLook;
  photo?: PhotoTools;
}

/** The colours as the panel says them. */
const COLOR_NAMES: Record<(typeof AVATAR_COLORS)[number], string> = {
  indaco: 'Indaco',
  pettirosso: 'Pettirosso',
  salvia: 'Salvia',
  cielo: 'Cielo',
  prugna: 'Prugna',
  senape: 'Senape',
  ciliegia: 'Ciliegia',
  ardesia: 'Ardesia',
  laguna: 'Laguna',
};

const same = (a: AvatarLook, b: AvatarLook): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * The avatar as a button that opens its panel (as «Filtra» of Cronologia: Esc, a press outside
 * and Tab out of it close it): the nine birds, «Iniziale» for a person, «Carica foto» and, with a
 * photo, «Togli la foto». A choice saves at once and closes.
 */
export function avatarPicker(
  target: AvatarTarget,
  start: AvatarLook,
  name: string,
  className: string,
  io: PickerIo,
): HTMLElement {
  let look = start;
  const host = el('span', 'avatar-menu');
  const open = el('button', 'avatar-button');
  open.type = 'button';
  open.setAttribute('aria-label', `Cambia l’immagine di ${name}`);
  open.setAttribute('aria-haspopup', 'dialog');
  open.setAttribute('aria-expanded', 'false');
  open.append(avatarNode(target, look, name, className));
  const panel = el('div', 'avatar-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', `Immagine di ${name}`);
  panel.tabIndex = -1;
  panel.hidden = true;

  const outside = (event: Event): void => {
    if (!host.isConnected) document.removeEventListener('mousedown', outside, true);
    else if (!host.contains(event.target as Node | null)) hide(false);
  };
  const hide = (focus: boolean): void => {
    panel.hidden = true;
    open.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', outside, true);
    if (focus) open.focus();
  };
  const buttons = (): HTMLButtonElement[] => [...panel.querySelectorAll('button')];
  // While a write runs its buttons are off, and the focus falls out of the panel: it stays open.
  let writing = false;
  const write = (run: () => Promise<ActionOutcome>, next: AvatarLook): void => {
    writing = true;
    for (const b of buttons()) b.disabled = true;
    const done = (outcome: ActionOutcome): void => {
      writing = false;
      io.toast(outcome.text, outcome.ok ? outcome.undo : undefined);
      if (outcome.ok) {
        look = next;
        io.remember(next);
        refreshAvatars(document, target, next);
        hide(true);
      } else {
        for (const b of buttons()) b.disabled = false;
        // Back to the panel, unless the person has gone elsewhere meanwhile.
        const now = document.activeElement;
        if (now === null || now === document.body || panel.contains(now)) panel.focus();
      }
    };
    void run().then(done, () =>
      done({ ok: false, text: 'Non è stato possibile salvare. Riprova tra poco.' }),
    );
  };
  const choose = (next: AvatarLook): void => {
    if (same(next, look)) hide(true);
    else write(() => io.save(next), next);
  };
  const option = (label: string, pressed: boolean, content: Node, className: string) => {
    const b = el('button', className);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(pressed));
    b.append(content);
    if (label !== '') b.setAttribute('aria-label', label);
    return b;
  };

  const draw = (): void => {
    const title = el('p', 'avatar-title', `Immagine di ${name}`);
    const grid = el('div', 'avatar-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Colore del pettirosso');
    for (const color of AVATAR_COLORS) {
      const next: AvatarLook = { kind: 'robin', color };
      const b = option(
        COLOR_NAMES[color],
        same(next, look),
        avatarNode(target, next, name),
        'avatar-choice',
      );
      b.addEventListener('click', () => choose(next));
      grid.append(b);
    }
    const more = el('div', 'avatar-more');
    if (target.kind === 'user') {
      const b = option(
        '',
        look.kind === 'initial',
        document.createTextNode('Iniziale'),
        'btn btn-small btn-secondary',
      );
      b.addEventListener('click', () => choose({ kind: 'initial' }));
      more.append(b);
    }
    const input = el('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp';
    input.hidden = true;
    const upload = el('button', 'btn btn-small btn-secondary', 'Carica foto');
    upload.type = 'button';
    upload.addEventListener('click', () => input.click());
    more.append(upload, input);
    if (look.kind === 'photo') {
      const off = el('button', 'btn btn-small btn-secondary', 'Togli la foto');
      off.type = 'button';
      off.addEventListener('click', () => write(io.remove, defaultLook(target)));
      more.append(off);
    }
    const error = el('p', 'field-error');
    error.setAttribute('role', 'alert');
    const preview = el('div', 'avatar-preview');
    preview.hidden = true;
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (file === undefined) return;
      error.textContent = '';
      void photoDataUrl(file, io.photo).then((dataUrl) => {
        if (dataUrl === undefined) {
          reveal();
          error.textContent = PHOTO_REFUSED;
          return;
        }
        const next: AvatarLook = { kind: 'photo', dataUrl };
        const use = el('button', 'btn btn-small btn-primary', 'Usa questa foto');
        use.type = 'button';
        use.addEventListener('click', () => write(() => io.save(next), next));
        const cancel = el('button', 'btn btn-small btn-secondary', 'Annulla');
        cancel.type = 'button';
        cancel.addEventListener('click', () => {
          preview.hidden = true;
          preview.replaceChildren();
          upload.focus();
        });
        const actions = el('div', 'avatar-preview-actions');
        actions.append(use, cancel);
        preview.replaceChildren(avatarNode(target, next, name, 'photo-preview'), actions);
        preview.hidden = false;
        // The system dialog of the file may have closed the panel, as a focus leaving it.
        reveal();
        use.focus();
      });
    });
    panel.replaceChildren(title, grid, more, error, preview);
  };

  const reveal = (): void => {
    panel.hidden = false;
    open.setAttribute('aria-expanded', 'true');
    document.addEventListener('mousedown', outside, true);
  };
  const show = (): void => {
    look = io.current?.() ?? look;
    draw();
    reveal();
    (
      panel.querySelector<HTMLElement>('[aria-pressed="true"]') ??
      panel.querySelector<HTMLElement>('button')
    )?.focus();
  };
  // WebKit does not focus a pressed button (see «Filtra»).
  open.addEventListener('mousedown', (event) => event.preventDefault());
  open.addEventListener('click', () => {
    if (panel.hidden) show();
    else hide(true);
  });
  host.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation();
      hide(true);
    }
  });
  host.addEventListener('focusout', (event) => {
    // Not when the window itself loses the focus (the system dialog of «Carica foto»), nor while
    // a write has the buttons off.
    if (
      !panel.hidden &&
      !writing &&
      document.hasFocus() &&
      !host.contains(event.relatedTarget as Node | null)
    )
      hide(false);
  });

  host.append(open, panel);
  return host;
}

/** The writes of the panels, while the folder can be written. */
export interface AvatarWrites {
  save: (target: AvatarTarget, look: AvatarLook) => Promise<ActionOutcome>;
  remove: (target: AvatarTarget) => Promise<ActionOutcome>;
  toast: PickerIo['toast'];
}

/**
 * The `AvatarOf` of the pages: the looks read last (`looks`), and a panel where the caller asks
 * for one (`editable`) and `writes` gives the writes; otherwise the image alone (read-only folder,
 * invented data).
 */
export const makeAvatarOf =
  (
    looks: () => Map<string, AvatarLook> | undefined,
    writes: () => AvatarWrites | undefined,
  ): AvatarOf =>
  (target, name, options = {}) => {
    const look = lookOf(looks(), target);
    const w = options.editable === true ? writes() : undefined;
    if (w === undefined) return avatarNode(target, look, name, options.className);
    return avatarPicker(target, look, name, options.className ?? '', {
      save: (next) => w.save(target, next),
      remove: () => w.remove(target),
      toast: w.toast,
      remember: (next) => looks()?.set(avatarKey(target), next),
      current: () => lookOf(looks(), target),
    });
  };
