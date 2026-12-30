/**
 * «Da rivedere · Documenti» (Figma 03): one document at a time, the PDF on the left with the field
 * in focus highlighted, on the right what was read (to check first, then what was read with
 * certainty), why it waits in one line, and one bar with «⋯» and «Conferma» (R569, R603).
 * The view formats and collects; reading, saving and moving are in review-data.ts.
 */
import { foldText, formatEuro } from '@bollette/core';
import type { BillCorrections, Cents } from '@bollette/core';
import type { Warning } from './inbox';
import type { PdfRenderer } from './pdf-view';
import type { ConfirmResult, ReviewDoc, SupplyLink, TrustedResult } from './review-data';
import {
  bannerLines,
  CATEGORY_LABELS,
  correctionsFrom,
  isTari,
  PERIOD_ORDER,
  reviewFields,
} from './review-model';
import type { FieldName, ReviewField } from './review-model';
import importIcon from './assets/inbox-import.svg?raw';
import { TEXT as READ_ONLY_TEXT } from './first-run.text';
import { TEXT as MODEL_TEXT } from './review-model.text';
import { TEXT } from './review.text';
import { TEXT as SHELL } from './shell-demo.text';
import { told } from './toast';
import type { Toast } from './toast';
import { el, italian, readOnlyText, robinBox } from './view-util';
import { infoTip, withInfo } from './info-tip';
import { TEXT as INFO } from './info-tip.text';
import { TEXT as INBOX } from './inbox.text';
import { rowMenu } from './row-menu';
import { iconAction, tipAction } from './icon-action';
import { routeHash } from './shell';
import { TEXT as FIELDS } from './payables.text';
import { TEXT as SETTINGS } from './settings.text';

/** The error under a field; the order of the period is also marked, read back instead of the text. */
function sayError(node: HTMLElement, message: string | undefined): void {
  node.textContent = message ?? '';
  if (message === PERIOD_ORDER) node.dataset.error = 'period-order';
  else delete node.dataset.error;
}

export interface ReviewInput {
  docs: readonly ReviewDoc[];
  /** Which document is shown, from 0. */
  index: number;
  apartments: readonly { id: string; name: string }[];
  pdf: PdfRenderer;
  /** Shows another document (the caller draws again). */
  onShow: (index: number) => void;
  /**
   * After an action of the person (a confirmation, «Non è una bolletta», «Precedente»,
   * «Successivo»: the button pressed is gone): the keyboard continues from the document now
   * shown. Not on the first opening of the page.
   */
  focusOnDraw?: boolean;
  onConfirm: (
    doc: ReviewDoc,
    input: { apartmentId: string; corrections: BillCorrections; links?: readonly SupplyLink[] },
  ) => Promise<ConfirmResult>;
  /** `wrote` gets the operation written, for «Annulla» in the message (choice 24, R603). */
  onDismiss: (doc: ReviewDoc, wrote?: string[]) => Promise<boolean>;
  /**
   * Choice 3 (R603): a warning of a confirmation or of «Registra le N» goes to the strip of the
   * page; absent, it stays in the message.
   */
  /** Puts the lines in the strip; returns the words that point to it, for the message. */
  onWarn?: (lines: readonly string[]) => string;
  /** R568: registers the documents marked `trusted`; absent, no button. */
  onRegisterTrusted?: (docs: readonly ReviewDoc[]) => Promise<TrustedResult>;
  /** R569: opens a PDF of the group with the system app (plan 79); absent, no «Apri il PDF». */
  onOpenPdf?: (path: string) => void;
  /** R565: `false` while the folder is read-only (no button that writes). */
  writable?: boolean;
  /**
   * R583: «Controlla Da_smistare» beside the title reads every Da_smistare again; absent, no
   * button. `busy`: a reading is under way; `empty`: no PDF in any Da_smistare, `undefined` until known.
   */
  rescan?: { run: () => Promise<void>; busy: boolean; empty: boolean | undefined };
  toast: Toast;
  /** Called after a document was confirmed or set aside: the list changes. */
  onDone: () => void;
}

/** The two lists of «Da rivedere», by the name of their tab. */
export type ReviewTab = 'documenti' | 'movimenti';
const TABS: readonly (readonly [ReviewTab, string, string, (count: number) => string])[] = [
  ['documenti', SHELL.documents, '#/da-rivedere', TEXT.waiting],
  ['movimenti', SHELL.movements, '#/movimenti', TEXT.movementsWaiting],
];

/**
 * R606 (F; owner, 21 Dec 2026): how many wait in the list of a tab, as a chip right of its word,
 * in the look of the counter of the sidebar (shell.css); none waiting, no chip. The chip is not
 * read: the name of the tab says the count in words; its sentence (R573) shows on hover. The tab
 * itself stays, so the keyboard does too.
 */
export function setTabCount(nav: HTMLElement, id: ReviewTab, count: number): void {
  const tab = nav.querySelector<HTMLElement>(`a[data-tab="${id}"]`);
  const entry = TABS.find(([tabId]) => tabId === id);
  if (tab === null || entry === undefined) return;
  tab.querySelector('.review-count')?.remove();
  if (count === 0) {
    tab.removeAttribute('aria-label');
    return;
  }
  const chip = el('span', 'review-count', String(count));
  chip.setAttribute('aria-hidden', 'true');
  chip.title = entry[3](count);
  tab.append(chip);
  tab.setAttribute('aria-label', TEXT.tabWaiting(entry[1], count));
}

/** The two tabs of «Da rivedere» (Figma 03, 04), each with the count of what waits in it. */
export function reviewTabs(
  current: ReviewTab,
  counts: Readonly<Record<ReviewTab, number>>,
): HTMLElement {
  const nav = el('nav', 'tabs');
  nav.setAttribute('aria-label', TEXT.title);
  for (const [id, word, hash] of TABS) {
    const a = el('a');
    a.href = hash;
    a.dataset.tab = id;
    a.append(el('span', '', word));
    if (id === current) a.setAttribute('aria-current', 'page');
    nav.append(a);
    setTabCount(nav, id, counts[id]);
  }
  return nav;
}

const RESCAN = TEXT.rescan;
const RESCAN_EMPTY = TEXT.rescanEmpty;

/**
 * R583: off (`aria-disabled`, still reachable by the keyboard), saying why in its tooltip and its
 * description, while the folder is read-only or no Da_smistare holds something to read or list
 * (R610); the shell checks the second again when Robin comes back in front.
 */
export function setRescanEmpty(root: ParentNode, empty: boolean | undefined): void {
  const button = root.querySelector<HTMLButtonElement>('.rescan-button');
  const tip = button?.parentElement?.querySelector('[role="tooltip"]');
  const text = tip?.querySelector('.legend-paragraph');
  if (button == null || tip == null || text == null) return;
  const why =
    button.dataset.readOnly === 'true'
      ? READ_ONLY_TEXT.readOnlyTitle
      : empty === true
        ? RESCAN_EMPTY
        : undefined;
  text.textContent = why ?? RESCAN;
  // Not known yet (the first listing has not answered): off, with nothing to say.
  if (why === undefined && empty !== undefined) button.removeAttribute('aria-disabled');
  else button.setAttribute('aria-disabled', 'true');
  // On: the tooltip says the name again, not read out twice.
  if (why === undefined) button.removeAttribute('aria-describedby');
  else button.setAttribute('aria-describedby', tip.id);
}

/** R583: busy (the arrow drops in a loop) while Robin reads Da_smistare. */
export function setRescanBusy(root: ParentNode, on: boolean): void {
  const button = root.querySelector('.rescan-button');
  if (on) button?.setAttribute('aria-busy', 'true');
  else button?.removeAttribute('aria-busy');
}

/**
 * R583: the round icon «Controlla Da_smistare», with its tooltip on hover and on focus (`infoTip`
 * with the icon in place of the «i»); its arrow drops into the tray (review.css).
 */
function rescanButton(rescan: NonNullable<ReviewInput['rescan']>, writable: boolean): HTMLElement {
  const icon = el('span', 'rescan-icon');
  icon.innerHTML = importIcon;
  const host = infoTip(RESCAN, 'controlla-da-smistare', [RESCAN], 'below', icon);
  const button = host.querySelector('button') as HTMLButtonElement;
  button.className = 'icon-button rescan-button';
  if (!writable) button.dataset.readOnly = 'true';
  setRescanBusy(host, rescan.busy);
  button.addEventListener('click', () => {
    const off = (name: string): boolean => button.getAttribute(name) === 'true';
    if (off('aria-disabled') || off('aria-busy')) return;
    setRescanBusy(host, true);
    void rescan.run().finally(() => {
      setRescanBusy(host, false);
    });
  });
  setRescanEmpty(host, rescan.empty);
  return host;
}

function heading(rescan?: ReviewInput['rescan'], writable = true): HTMLElement {
  // The height of the head of «Movimenti» too (review-head): the tabs do not move (R542).
  const head = el('header', 'page-head review-head');
  const text = el('div', 'page-head-text');
  const title = el('div', 'title-info');
  title.append(el('h1', '', TEXT.title));
  if (rescan !== undefined) title.append(rescanButton(rescan, writable));
  text.append(title);
  head.append(text);
  return head;
}

/**
 * The head of «Da rivedere · Movimenti»: its title with the «i» of the page (R542), as high as the
 * head of «Documenti», so the tabs under them do not move. What waits is on the tabs (`reviewTabs`).
 */
export function movementsHead(title: HTMLElement): HTMLElement {
  const head = el('header', 'page-head review-head');
  const text = el('div', 'page-head-text');
  // The fixed note is in the «i» (R543).
  text.append(withInfo(title, 'movimenti-info', [TEXT.movementsInfo]));
  head.append(text);
  return head;
}

/**
 * Choice 3 (R603): the warnings of a reading of Da_smistare, an import or a confirmation, at the
 * top of «Da rivedere» (both tabs) until closed; the shell keeps them for the session only. The
 * many files of a line are behind a native disclosure (R610).
 */
export function warningStrip(lines: readonly Warning[], onClose: () => void): HTMLElement {
  const strip = el('section', 'banner banner-attention review-strip');
  strip.setAttribute('aria-label', TEXT.warnings);
  const text = el('div', 'banner-text');
  for (const line of lines) {
    if (typeof line === 'string') {
      text.append(el('p', 'banner-detail', line));
      continue;
    }
    const files = el('details', 'banner-files');
    const names = el('ul');
    for (const file of line.files) names.append(el('li', '', file));
    files.append(el('summary', '', TEXT.showFiles), names);
    text.append(el('p', 'banner-detail', line.text), files);
  }
  strip.append(text, iconAction('close', TEXT.closeWarnings, onClose));
  return strip;
}

function empty(): HTMLElement {
  // Nothing to do: Robin sleeps (user1, 18 December 2026).
  return robinBox('sleep', el('h2', '', TEXT.nothing), el('p', 'muted', TEXT.nothingHelp));
}

/** An option of a select (happy-dom, the test DOM, has no `Option` constructor). */
function addOption(select: HTMLSelectElement, label: string, value: string): void {
  const option = el('option', '', label);
  option.value = value;
  select.append(option);
}

function categoryInput(field: ReviewField): HTMLSelectElement {
  const select = el('select', 'field-input');
  addOption(select, '', '');
  for (const [value, label] of Object.entries(CATEGORY_LABELS)) addOption(select, label, value);
  select.value = field.text;
  return select;
}

function sign(field: ReviewField, id: string): HTMLElement {
  const sure = field.confidence === 'high';
  const node = el('span', `sign ${sure ? 'sign-ok' : 'sign-todo'}`);
  node.id = id;
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', sure ? TEXT.sure : TEXT.toCheck);
  return node;
}

/**
 * A field in error, or no longer: its check «letto con sicurezza» is hidden then (review.css), and
 * not read out either, so only the error describes it.
 */
function markInvalid(control: HTMLElement, invalid: boolean): void {
  if (invalid) control.setAttribute('aria-invalid', 'true');
  else control.removeAttribute('aria-invalid');
  // Only the green check gives way; «da controllare» still says something true.
  const hidden = invalid && control.nextElementSibling?.classList.contains('sign-ok') === true;
  control.setAttribute(
    'aria-describedby',
    hidden ? `${control.id}-errore` : `${control.id}-segno ${control.id}-errore`,
  );
}

/**
 * R568 review: a batch of «Registra le N» is running. Kept for the page, not on a button: a redraw
 * meanwhile (an arrow, a load) must not offer it, or «Conferma», again.
 */
let batch = false;
/** The latest drawing, to give «Registra» back when a batch fails. */
let drawn: { outlet: HTMLElement; input: ReviewInput } | undefined;

/** R611: the choice «Non è in Robin» of a utility; no apartment has this id. */
const OUTSIDE = 'fuori';

/** R568: the button over the list, when some document would be registered by Robin itself. */
function trustedBar(input: ReviewInput): HTMLElement | undefined {
  const { onRegisterTrusted } = input;
  const n = input.docs.filter((d) => d.trusted === true).length;
  if (onRegisterTrusted === undefined || n === 0) return undefined;
  const text = TEXT.trustedLine(n);
  // A white card row at the top of the list, with the happy Robin (user1, 18 December 2026).
  const bar = el('div', 'card review-trusted');
  const robin = el('span', 'robin-ok');
  robin.setAttribute('aria-hidden', 'true');
  // Secondary: «Conferma» is the one primary of the screen.
  const run = el('button', 'btn btn-secondary', TEXT.register(n));
  run.type = 'button';
  run.disabled = batch || input.writable === false;
  run.addEventListener('click', () => {
    if (batch) return;
    batch = true;
    run.disabled = true;
    // The bar drawn now goes off too; a redraw keeps it off (`busy(batch)`).
    for (const b of drawn?.outlet.querySelectorAll('.review-bar button') ?? []) {
      (b as HTMLButtonElement).disabled = true;
    }
    onRegisterTrusted(input.docs).then(
      (result) => {
        batch = false;
        const same = result.samePeriod === 0 ? [] : [TEXT.trustedSame(result.samePeriod)];
        const { emptyFiles = [], busy = 0 } = result;
        const done = [
          TEXT.trusted(result),
          ...(emptyFiles.length === 0 ? [] : [INBOX.emptyFiles(emptyFiles)]),
          ...(busy === 0 ? [] : [INBOX.busy(busy, result.notMoved)]),
        ].join(' ');
        const { onWarn } = input;
        if (onWarn === undefined) told(input.toast, [done, ...same].join(' '), result.undo);
        else told(input.toast, [done, onWarn(same)].join(' ').trim(), result.undo);
        input.onDone();
      },
      () => {
        batch = false;
        input.toast(TEXT.registerFailed);
        // The page as it is now, its buttons on again, and the keyboard back on «Registra».
        if (drawn !== undefined) {
          renderReview(drawn.outlet, { ...drawn.input, focusOnDraw: false });
          drawn.outlet.querySelector<HTMLButtonElement>('.review-trusted .btn-secondary')?.focus();
        }
      },
    );
  });
  const said = el('p', '', text);
  said.id = 'fidati-testo';
  // The button reads with its sentence: «Registra le 3» alone says not what.
  run.setAttribute('aria-describedby', said.id);
  bar.append(
    robin,
    said,
    infoTip(TEXT.trustedInfo, 'fidati-info', [...TEXT.trustedAbout]),
    el('span', 'spacer'),
    run,
  );
  return bar;
}

/** R569: the order the fields are shown in, each pair together. */
const SHOWN: readonly FieldName[] = [
  'category',
  'supplier',
  'number',
  'issueDate',
  'periodStart',
  'periodEnd',
  'amount',
  'dueDate',
];
const PAIRS: Partial<Record<FieldName, FieldName>> = {
  number: 'issueDate',
  issueDate: 'number',
  periodStart: 'periodEnd',
  periodEnd: 'periodStart',
  amount: 'dueDate',
  dueDate: 'amount',
};

/** A document read, whose name opens its PDF (R584). */
const named = (doc: ReviewDoc): boolean =>
  doc.problem === undefined && doc.reading !== undefined && doc.fileName !== undefined;

/**
 * R569: the actions of a document in one bar: «⋯» and, at the right, `confirm` (the only primary
 * button; choices 12 and 22, R603: no «Salta», «›» goes round). «⋯» has «Non è una bolletta» and, inside the app, «Apri il PDF» when the name does not open it. `busy` switches them off
 * while one works.
 */
function actionBar(
  input: ReviewInput,
  doc: ReviewDoc,
  problem: HTMLElement,
  confirm?: HTMLButtonElement,
): { bar: HTMLElement; busy: (on: boolean) => void } {
  const bar = el('div', 'review-actions review-bar');
  const { onOpenPdf } = input;
  const { path } = doc;
  const menu = rowMenu(TEXT.moreActions, [
    [TEXT.notABill, () => dismiss()],
    // A document read has its name to open it (R584): not offered twice.
    ...(onOpenPdf === undefined || path === undefined || named(doc)
      ? []
      : [[TEXT.openPdf, () => onOpenPdf(path), 'pdf'] as const]),
  ]);
  const more = menu.querySelector('button') as HTMLButtonElement;
  // One name for the button and its menu.
  for (const node of [more, menu.querySelector('[role="menu"]')]) {
    node?.setAttribute('aria-label', TEXT.moreActions);
  }
  const busy = (on: boolean): void => {
    if (confirm !== undefined) confirm.disabled = on;
    more.disabled = on;
  };
  const failed = (text: string): void => {
    busy(false);
    more.focus();
    problem.textContent = text;
  };
  function dismiss(): void {
    busy(true);
    problem.textContent = '';
    const wrote: string[] = [];
    input.onDismiss(doc, wrote).then(
      (done) => {
        if (!done) {
          failed(TEXT.dismissCheck);
          return;
        }
        // Choice 24 (R603): undone from the message as from Cronologia.
        told(input.toast, TEXT.dismissed, wrote);
        input.onDone();
      },
      (error: unknown) => failed(readOnlyText(error) ?? TEXT.dismissFailed),
    );
  }
  // R568 review: off while a batch of «Registra le N» runs.
  busy(batch);
  bar.append(menu, el('span', 'spacer'), ...(confirm === undefined ? [] : [confirm]));
  return { bar, busy };
}

/** A line of why a document waits; the consumption alarm ends with its thresholds (C-L10, R603). */
function reasonLine(line: string, alarm: string | undefined): HTMLElement {
  const p = el('p', 'banner-detail', line);
  if (line === alarm) {
    const link = el('a', '', SETTINGS.thresholds);
    link.href = routeHash({ page: 'impostazioni' });
    p.append(' ', link);
  }
  return p;
}

/** What was typed in a document not yet confirmed: it is there again when the document comes back. */
const drafts = new Map<string, Map<string, string>>();

/**
 * R584: the page and zoom the person chose with the tools of the preview. While they are on the
 * document, the focus of a field turns no page and changes no zoom, and a redraw of the same
 * document starts there; another document starts again from its own page.
 */
let held: { id: string; page: number; zoom: number } | undefined;

export function renderReview(outlet: HTMLElement, input: ReviewInput): void {
  drawn = { outlet, input };
  const { docs } = input;
  // What was typed in a document that is gone goes with it.
  for (const id of drafts.keys()) {
    if (!docs.some((d) => d.pendingId === id)) drafts.delete(id);
  }
  outlet.classList.add('review');
  if (docs.length === 0) {
    held = undefined;
    const head = heading(input.rescan, input.writable !== false);
    outlet.replaceChildren(head, empty());
    const title = head.querySelector('h1');
    if (input.focusOnDraw === true && title !== null) {
      title.tabIndex = -1;
      title.focus();
    }
    return;
  }
  const index = Math.min(Math.max(input.index, 0), docs.length - 1);
  const doc = docs[index] as ReviewDoc;
  if (held !== undefined && doc.pendingId !== held.id) held = undefined;

  // «‹ 1 di 3 ›» (R569): round arrows on each side of where it is, then what it is.
  const nav = el('div', 'review-nav');
  const position = el('p', 'review-position', TEXT.position(index + 1, docs.length));
  const what = el(
    'p',
    'muted',
    [
      doc.reading !== undefined && isTari(doc.reading)
        ? TEXT.tari
        : doc.reading?.category === null || doc.reading === undefined
          ? TEXT.document
          : TEXT.billOf(CATEGORY_LABELS[doc.reading.category] ?? ''),
      doc.apartmentName,
    ]
      .filter((p) => p !== '')
      .join(' · '),
  );
  const step = (glyph: string, label: string, to: number, off: boolean): HTMLElement => {
    // Round arrows between documents: the only outlined buttons (R601); their word in the house
    // tooltip, not `title` (R603 round 1, m6).
    const host = tipAction(
      el('span', '', glyph),
      label,
      label,
      () => input.onShow(to),
      'btn btn-outline btn-step',
    );
    const b = host.querySelector('button');
    if (b !== null) b.disabled = off;
    return host;
  };
  // Choice 22 (R603): «›» goes from the last back to the first; alone there is nowhere to go.
  nav.append(
    step('‹', TEXT.previous, index - 1, index === 0),
    position,
    step('›', TEXT.next, (index + 1) % docs.length, docs.length === 1),
    what,
  );

  const body = el('div', 'review-body');
  const left = el('section', 'review-pdf');
  left.setAttribute('aria-label', TEXT.theDocument);
  // The form card (R569): its actions in one bar along its bottom.
  const right = el('section', 'card review-fields');

  if (doc.problem !== undefined || doc.reading === undefined) {
    left.append(el('p', 'muted', doc.fileName ?? ''));
    right.append(
      el('p', 'banner-error', doc.problem === 'not-found' ? TEXT.notFound : TEXT.unreadable),
    );
  } else {
    const reading = doc.reading;
    const fields = reviewFields(reading);
    const count = TEXT.pages(reading.pages);
    const file = el('p', 'small muted', `${doc.fileName ?? ''} · ${count}`);
    const { onOpenPdf } = input;
    const { path } = doc;
    // R584: inside the app the name opens the PDF with the system app (plan 79).
    if (onOpenPdf !== undefined && path !== undefined && named(doc)) {
      // What it does in the house tooltip, read after the name (R603 round 1, m6).
      const name = tipAction(
        el('span', '', doc.fileName),
        doc.fileName ?? '',
        TEXT.openWith,
        () => onOpenPdf(path),
        'btn-link',
        true,
      );
      file.replaceChildren(name, ` · ${count}`);
    }
    const page = el('div', 'pdf-page');
    page.textContent = TEXT.loading;
    // Pages and zoom: the person can look at the whole bill, not only the field in focus.
    const tools = el('div', 'pdf-tools');
    tools.setAttribute('role', 'toolbar');
    tools.setAttribute('aria-label', TEXT.pagesAndZoom);
    const tool = (text: string, label: string, onClick: () => void): HTMLButtonElement => {
      const b = el('button', 'btn btn-small btn-secondary', text);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.addEventListener('click', onClick);
      return b;
    };
    const ZOOMS = [1, 1.5, 2, 3];
    const mine = held?.id === doc.pendingId ? held : undefined;
    let zoom = mine?.zoom ?? 0;
    let view: { page: number; box?: [number, number, number, number] } = {
      page: mine?.page ?? reading.pageRange?.[0] ?? 1,
    };
    const pageText = el('span', 'small');
    const zoomText = el('span', 'small');
    pageText.setAttribute('aria-live', 'polite');
    zoomText.setAttribute('aria-live', 'polite');
    const pages = Math.max(1, reading.pages);
    const byHand = (to: typeof view, level = zoom): void => {
      held = { id: doc.pendingId, page: to.page, zoom: level };
      draw(to, level, true);
    };
    const back = tool('‹', TEXT.previousPage, () => byHand({ page: view.page - 1 }));
    const next = tool('›', TEXT.nextPage, () => byHand({ page: view.page + 1 }));
    const less = tool('−', TEXT.zoomOut, () => byHand(view, zoom - 1));
    const more = tool('+', TEXT.zoomIn, () => byHand(view, zoom + 1));
    tools.append(back, pageText, next, el('span', 'spacer'), less, zoomText, more);
    left.append(file, tools, page);
    let shown = '';
    // A slower render of a field left behind must not cover the one in focus.
    let renders = 0;
    function draw(to: typeof view, level = zoom, hand = false): void {
      const key = `${String(to.page)}:${to.box?.join(',') ?? ''}:${String(level)}`;
      if (key === shown || doc.bytes === undefined) return;
      shown = key;
      const turned = to.page !== view.page;
      view = to;
      zoom = level;
      pageText.textContent = TEXT.page(view.page, pages);
      zoomText.textContent = `${String((ZOOMS[zoom] ?? 1) * 100)}%`;
      // A button about to be disabled under the keyboard hands the focus to its pair.
      const set = (b: HTMLButtonElement, off: boolean, pair: HTMLButtonElement): void => {
        if (off && document.activeElement === b) pair.focus();
        b.disabled = off;
      };
      set(back, view.page <= 1, next);
      set(next, view.page >= pages, back);
      set(less, zoom === 0, more);
      set(more, zoom === ZOOMS.length - 1, less);
      const turn = (renders += 1);
      const target = el('div');
      input.pdf.render(target, doc.bytes, view.page, view.box, ZOOMS[zoom] ?? 1).then(
        () => {
          if (turn !== renders) return;
          page.replaceChildren(...target.childNodes);
          if (turned) page.scrollTop = 0;
          // The box of the field in focus may be out of sight: only the page scrolls to it, never
          // the window (its offsets are from the frame, at the top left of the page). Not after a
          // turn or a zoom by hand (R584).
          const mark = page.querySelector<HTMLElement>('.pdf-highlight');
          if (mark !== null && !hand) {
            const { offsetTop: y, offsetLeft: x, offsetHeight: h, offsetWidth: w } = mark;
            if (y < page.scrollTop || y + h > page.scrollTop + page.clientHeight)
              page.scrollTop = Math.max(0, y - page.clientHeight / 3);
            if (x < page.scrollLeft || x + w > page.scrollLeft + page.clientWidth)
              page.scrollLeft = Math.max(0, x - page.clientWidth / 3);
          }
        },
        () => {
          if (turn === renders) {
            page.textContent = TEXT.noPreview;
          }
        },
      );
    }
    const showPdf = (field?: ReviewField): void => {
      const { source } = field ?? {};
      // R584: on a page chosen by hand, the box only if the field is on it.
      if (held !== undefined) {
        draw(
          source?.page === view.page ? { page: view.page, box: source.box } : { page: view.page },
        );
        return;
      }
      draw(
        source === undefined
          ? { page: reading.pageRange?.[0] ?? 1 }
          : { page: source.page, box: source.box },
      );
    };
    showPdf(fields.find((f) => f.confidence !== 'high') ?? fields[0]);

    // Why it waits: the reasons of the core, then the checks that warn.
    const { shown: said, more: unsaid } = bannerLines(doc.reasons, doc.checks, doc.consumption);
    // C-L10 (R603): the line of the consumption alarm, to end with its thresholds.
    const alarmCheck = doc.checks.find(
      (c) => c.code === 'consumption-alarm' && c.severity !== 'ok',
    );
    const alarm =
      alarmCheck === undefined
        ? undefined
        : MODEL_TEXT.reason(
            { kind: 'check', check: alarmCheck, message: alarmCheck.message },
            doc.consumption,
          );
    if (said.length > 0) {
      // R569: a compact line in the tone of a warning, no title and no bird.
      const box = el('section', 'banner banner-attention review-warning');
      box.setAttribute('aria-label', TEXT.beforeConfirming);
      const text = el('div', 'banner-text');
      for (const line of said) text.append(reasonLine(line, alarm));
      // Past three reasons, the others behind a native disclosure with the same label (R543 C;
      // choice 29, R603).
      if (unsaid.length > 0) {
        const others = el('details', 'review-reasons');
        others.append(el('summary', '', TEXT.why));
        for (const line of unsaid) others.append(reasonLine(line, alarm));
        text.append(others);
      }
      box.append(text);
      right.append(box);
    }

    const form = el('form', 'review-form');
    form.noValidate = true;
    const tari = isTari(reading);
    if (tari) {
      form.append(el('p', 'field-help', TEXT.tariFixed));
    }
    const inputs = new Map<FieldName, HTMLInputElement | HTMLSelectElement>();
    const errors = new Map<FieldName, HTMLElement>();
    const draft = drafts.get(doc.pendingId) ?? new Map<string, string>();
    drafts.set(doc.pendingId, draft);
    const keep = (name: string, control: HTMLInputElement | HTMLSelectElement): void => {
      const typed = draft.get(name);
      if (typed !== undefined) control.value = typed;
      control.addEventListener('input', () => draft.set(name, control.value));
    };
    const group = (title: string, list: ReviewField[]): void => {
      if (list.length === 0) return;
      form.append(el('p', 'overline', title));
      // R569: two columns, each field beside its pair; one without its pair in the group, and
      // the type and the supplier, take the whole row.
      const grid = el('div', 'review-grid');
      form.append(grid);
      const names = list.map((f) => f.name);
      const sorted = [...list].sort((a, b) => SHOWN.indexOf(a.name) - SHOWN.indexOf(b.name));
      for (const field of sorted) {
        const id = `campo-${field.name}`;
        const pair = PAIRS[field.name];
        const wrap = el(
          'div',
          pair === undefined || !names.includes(pair) ? 'field field-wide' : 'field',
        );
        // Shown, not filled in: no mark of a required field on a TARI notice.
        const label = el(
          'label',
          'field-label',
          field.required && !tari ? FIELDS.required(field.label) : field.label,
        );
        label.htmlFor = id;
        const control =
          field.name === 'category' ? categoryInput(field) : el('input', 'field-input');
        // A TARI notice is confirmed as read (R418): its fields are shown, not changed.
        if (tari) control.setAttribute('disabled', '');
        if (control instanceof HTMLInputElement) {
          control.type = 'text';
          control.value = field.text;
          if (field.name === 'amount') control.inputMode = 'decimal';
        }
        control.id = id;
        keep(field.name, control);
        if (field.required) control.setAttribute('aria-required', 'true');
        const error = el('p', 'field-error');
        error.id = `${id}-errore`;
        // The field is read with how sure Robin is and with its error.
        control.setAttribute('aria-describedby', `${id}-segno ${error.id}`);
        control.addEventListener('focus', () => showPdf(field));
        // The check of a field starts when the person leaves it (REGOLE §7).
        // With the other fields as they are now: the end of a period is read against its start.
        control.addEventListener('blur', () => {
          const typed: Partial<Record<FieldName, string>> = {};
          for (const [name, other] of inputs) typed[name] = other.value;
          const all = correctionsFrom(fields, typed).errors;
          // Its own check first: the whole one stops at the simple errors of the other fields.
          const found =
            correctionsFrom([field], { [field.name]: control.value }).errors[0] ??
            all.find((e) => e.name === field.name);
          sayError(error, found?.message);
          markInvalid(control, found !== undefined);
          // The order of the two dates is said under the end, whichever of the two was left.
          const end = inputs.get('periodEnd');
          const endError = errors.get('periodEnd');
          if (field.name === 'periodStart' && end !== undefined && endError !== undefined) {
            const order = all.some((e) => e.message === PERIOD_ORDER);
            // The mark, not the text on screen, says the error under the end is the order.
            if (order || endError.dataset.error === 'period-order') {
              sayError(endError, order ? PERIOD_ORDER : undefined);
              markInvalid(end, order);
            }
          }
        });
        const row = el('div', 'field-row');
        row.append(control, sign(field, `${id}-segno`));
        wrap.append(label, row);
        // Not on a TARI notice: its fields cannot be filled in.
        if (field.help !== undefined && !tari) wrap.append(el('p', 'field-help', field.help));
        wrap.append(error);
        grid.append(wrap);
        inputs.set(field.name, control);
        errors.set(field.name, error);
      }
    };
    group(
      TEXT.checkFirst,
      fields.filter((f) => f.confidence !== 'high'),
    );
    group(
      TEXT.readSure,
      fields.filter((f) => f.confidence === 'high'),
    );

    // The apartment: the one of the Da_smistare it came from, which the person can change.
    const apartment = el('div', 'field');
    const apartmentLabel = el('div', 'title-info');
    const apartmentName = el('label', 'field-label', FIELDS.required(TEXT.apartment));
    apartmentName.htmlFor = 'campo-appartamento';
    // What the choice starts on, in its «i» (R543).
    apartmentLabel.append(
      apartmentName,
      infoTip(INFO.about(TEXT.apartment), 'campo-appartamento-info', [TEXT.apartmentHelp]),
    );
    const apartmentSelect = el('select', 'field-input');
    apartmentSelect.id = 'campo-appartamento';
    apartmentSelect.setAttribute('aria-describedby', 'campo-appartamento-info');
    for (const a of input.apartments) addOption(apartmentSelect, a.name, a.id);
    apartmentSelect.value = doc.apartmentId;
    keep('apartment', apartmentSelect);
    apartment.append(apartmentLabel, apartmentSelect);
    form.append(apartment);

    // R611: the utilities of a shared TARI notice without an apartment. Once chosen, Robin knows
    // them on the next notices; one said not in Robin is asked again, already answered, since its
    // apartment may have been added.
    const unknown = new Map(
      doc.checks.flatMap((c) =>
        c.about?.what === 'unknown-part' || c.about?.what === 'outside-part'
          ? [[foldText(c.about.label), c.about.label] as const]
          : [],
      ),
    );
    const labels = new Set(reading.parts.map((p) => foldText(p.label)));
    const links = [...unknown].map(([key, label], i) => {
      const id = `campo-utenza-${String(i)}`;
      // A label read twice is one utility, with both amounts.
      const amount = reading.parts
        .filter((p) => foldText(p.label) === key)
        .reduce((sum, p) => sum + p.amount, 0) as Cents;
      const wrap = el('div', 'field');
      const name = el(
        'label',
        'field-label',
        FIELDS.required(TEXT.utility(label, formatEuro(amount))),
      );
      name.htmlFor = id;
      const select = el('select', 'field-input');
      select.id = id;
      select.setAttribute('aria-required', 'true');
      addOption(select, TEXT.choose, '');
      for (const a of input.apartments) addOption(select, a.name, a.id);
      addOption(select, TEXT.notInRobin, OUTSIDE);
      if (doc.checks.some((c) => c.about?.what === 'outside-part' && c.about.label === label)) {
        select.value = OUTSIDE;
      }
      keep(`utility-${label}`, select);
      const error = el('p', 'field-error');
      error.id = `${id}-errore`;
      select.setAttribute('aria-describedby', error.id);
      select.addEventListener('change', () => {
        sayError(error, undefined);
        markInvalid(select, false);
      });
      wrap.append(name, select, error);
      return { label, select, error, wrap };
    });
    if (links.length > 0) {
      const group = el('div', 'review-form');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-labelledby', 'campo-utenze');
      const title = el('p', 'overline', TEXT.utilities);
      title.id = 'campo-utenze';
      // R614: the ones Robin knows already, each on a line with no choice, so the whole split shows.
      const known = (doc.linked ?? []).flatMap(({ label, apartments }) => {
        const key = foldText(label);
        const parts = reading.parts.filter((p) => foldText(p.label) === key);
        if (unknown.has(key) || parts.length === 0) return [];
        const amount = parts.reduce((sum, p) => sum + p.amount, 0) as Cents;
        const text = `${TEXT.utility(label, formatEuro(amount))} · ${apartments.join(', ')}`;
        return [el('p', 'field-label utility-known', text)];
      });
      group.append(
        title,
        el('p', 'field-help', TEXT.utilitiesHelp),
        ...known,
        ...links.map((l) => l.wrap),
      );
      form.append(group);
    }
    form.append(el('p', 'field-help', TEXT.required));
    right.append(form);

    const problem = el('p', 'banner-error');
    problem.setAttribute('role', 'alert');
    const confirm = el('button', 'btn btn-primary', TEXT.confirm);
    // The whole name for who does not see the document beside it.
    confirm.setAttribute('aria-label', tari ? TEXT.confirmTari : TEXT.confirmBill);
    confirm.type = 'submit';
    confirm.setAttribute('form', 'review-form');
    form.id = 'review-form';
    const actions = actionBar(input, doc, problem, confirm);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      problem.textContent = '';
      const typed: Partial<Record<FieldName, string>> = {};
      for (const [name, control] of inputs) typed[name] = control.value;
      // A TARI notice is confirmed as read: nothing to check or correct here.
      const { corrections, errors: found } = tari
        ? { corrections: {}, errors: [] }
        : correctionsFrom(fields, typed);
      for (const [name, node] of errors)
        sayError(node, found.find((e) => e.name === name)?.message);
      for (const [name, control] of inputs) {
        markInvalid(
          control,
          found.some((e) => e.name === name),
        );
      }
      if (found.length > 0) {
        // The first one on the screen, not the first the model checks.
        [...inputs].find(([name]) => found.some((e) => e.name === name))?.[1].focus();
        return;
      }
      // One apartment for each utility: the same twice is a slip of the list. Every utility out of
      // Robin leaves nothing to register.
      const none = links.length === labels.size && links.every((l) => l.select.value === OUTSIDE);
      const wrong = links.filter(({ select, error }, i) => {
        const { value } = select;
        const taken = value !== OUTSIDE && links.slice(0, i).some((l) => l.select.value === value);
        const said =
          value === ''
            ? TEXT.chooseApartment
            : taken
              ? TEXT.apartmentTaken
              : none && i === 0
                ? TEXT.oneInRobin
                : undefined;
        sayError(error, said);
        markInvalid(select, said !== undefined);
        return said !== undefined;
      });
      if (wrong[0] !== undefined) {
        wrong[0].select.focus();
        return;
      }
      actions.busy(true);
      const choice = {
        apartmentId: apartmentSelect.value,
        corrections,
        ...(links.length === 0
          ? {}
          : {
              links: links.map(({ label, select }) => ({
                label,
                ...(select.value === OUTSIDE ? {} : { apartmentId: select.value }),
              })),
            }),
      };
      input.onConfirm(doc, choice).then(
        (result) => {
          if (result.status === 'saved') {
            drafts.delete(doc.pendingId);
            const saved = TEXT.saved(tari, result.apartmentName, result.moved);
            const done = result.note === undefined ? saved : `${saved} ${result.note}`;
            // Plan 87: a bill of the same type and period, said and never a block; in the strip
            // of the page when there is one (choice 3, R603).
            const { onWarn } = input;
            const warning = result.warning === undefined ? [] : [result.warning];
            if (onWarn === undefined) told(input.toast, [done, ...warning].join(' '), result.undo);
            else told(input.toast, [done, onWarn(warning)].join(' ').trim(), result.undo);
            input.onDone();
            return;
          }
          actions.busy(false);
          confirm.focus();
          problem.textContent =
            result.status === 'rejected'
              ? MODEL_TEXT.rejected(result)
              : result.status === 'duplicate'
                ? TEXT.already(tari)
                : result.status === 'possible-duplicate'
                  ? TEXT.maybeAlready
                  : result.status === 'apartment-taken'
                    ? TEXT.apartmentTaken
                    : result.status === 'stale'
                      ? TEXT.linksChanged
                      : TEXT.saveCheck;
          // A rejection without a code (the demo) keeps the core's Italian sentence.
          problem.removeAttribute('lang');
          if (result.status === 'rejected' && result.code === undefined) italian(problem);
        },
        (error: unknown) => {
          actions.busy(false);
          confirm.focus();
          problem.textContent = readOnlyText(error) ?? TEXT.saveFailed;
        },
      );
    });
    right.append(problem, actions.bar);
  }
  if (doc.problem !== undefined || doc.reading === undefined) {
    const problem = el('p', 'banner-error');
    problem.setAttribute('role', 'alert');
    right.append(problem, actionBar(input, doc, problem).bar);
  }
  body.append(left, right);
  // After a confirmation or a «Non è una bolletta» the old buttons are gone: the
  // keyboard continues from the position of the document now shown.
  const bar = trustedBar(input);
  outlet.replaceChildren(
    heading(input.rescan, input.writable !== false),
    ...(bar === undefined ? [] : [bar]),
    nav,
    body,
  );
  position.tabIndex = -1;
  if (input.focusOnDraw === true && outlet.isConnected) position.focus();
}
