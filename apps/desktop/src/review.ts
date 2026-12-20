/**
 * «Da rivedere · Documenti» (Figma 03): one document at a time, the PDF on the left with the field
 * in focus highlighted, on the right what was read (to check first, then what was read with
 * certainty), why it waits in one line, and one bar with «Conferma», «Salta» and «⋯» (R569).
 * The view formats and collects; reading, saving and moving are in review-data.ts.
 */
import type { BillCorrections } from '@bollette/core';
import type { PdfRenderer } from './pdf-view';
import type { ConfirmResult, ReviewDoc, TrustedResult } from './review-data';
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
import { told } from './toast';
import type { Toast } from './toast';
import { el, robinBox } from './view-util';
import { infoTip, withInfo } from './info-tip';
import { rowMenu } from './row-menu';

export interface ReviewInput {
  docs: readonly ReviewDoc[];
  /** Which document is shown, from 0. */
  index: number;
  apartments: readonly { id: string; name: string }[];
  pdf: PdfRenderer;
  /** Shows another document (the caller draws again). */
  onShow: (index: number) => void;
  /**
   * After an action of the person (a confirmation, «Salta», «Non è una bolletta», «Precedente»,
   * «Successivo»: the button pressed is gone): the keyboard continues from the document now
   * shown. Not on the first opening of the page.
   */
  focusOnDraw?: boolean;
  onConfirm: (
    doc: ReviewDoc,
    input: { apartmentId: string; corrections: BillCorrections },
  ) => Promise<ConfirmResult>;
  onDismiss: (doc: ReviewDoc) => Promise<boolean>;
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

/** From two items on (one has its own sentence). */
const COUNT = [
  'Due voci aspettano',
  'Tre voci aspettano',
  'Quattro voci aspettano',
  'Cinque voci aspettano',
];

/**
 * The chip beside the title (R573): how many wait, in the look of the counter of the sidebar (shell.css). Its
 * sentence shows on hover and is what a screen reader reads (a `title` is not read from the
 * keyboard); the digits alone are hidden from it.
 */
function countChip(count: number, sentence: string): HTMLElement {
  const chip = el('span', 'review-count');
  chip.title = sentence;
  const digits = el('span', '', String(count));
  digits.setAttribute('aria-hidden', 'true');
  chip.append(digits, el('span', 'visually-hidden', sentence));
  return chip;
}

const RESCAN = 'Controlla Da_smistare';
const RESCAN_EMPTY = 'Da_smistare è vuota';

/**
 * R583: off (`aria-disabled`, still reachable by the keyboard), saying why in its tooltip and its
 * description, while the folder is read-only or no Da_smistare holds a PDF; the shell checks the
 * second again when Robin comes back in front.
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

function heading(count: number, rescan?: ReviewInput['rescan'], writable = true): HTMLElement {
  // The height of the head of «Movimenti» too (review-head): the tabs do not move (R542).
  const head = el('header', 'page-head review-head');
  const text = el('div', 'page-head-text');
  const title = el('div', 'title-info');
  title.append(el('h1', '', 'Da rivedere'));
  if (rescan !== undefined) title.append(rescanButton(rescan, writable));
  // Nothing waits: no chip, the card under the tabs says it.
  if (count > 0) {
    title.append(
      countChip(
        count,
        count === 1
          ? 'Una voce aspetta la tua conferma: finché non la confermi, non entra nei dati.'
          : `${COUNT[count - 2] ?? `${String(count)} voci aspettano`} la tua conferma: finché non confermi, non entrano nei dati.`,
      ),
    );
  }
  text.append(title);
  head.append(text);
  return head;
}

/**
 * The head of «Da rivedere · Movimenti»: its title with the «i» of the page (R542), as high as the
 * head of «Documenti», so the tabs under them do not move. The chip of what waits comes with
 * `setMovementsCount`, when the list is read.
 */
export function movementsHead(title: HTMLElement): HTMLElement {
  const head = el('header', 'page-head review-head');
  const text = el('div', 'page-head-text');
  // The fixed note is in the «i» (R543).
  text.append(
    withInfo(title, 'movimenti-info', [
      'Robin ignora le categorie della banca («Affitti incassati», «Bonifici ricevuti») e usa solo la classificazione che confermi.',
    ]),
  );
  head.append(text);
  return head;
}

/** The chip of a head of «Movimenti» (R573): the movements waiting in the list; none, no chip. */
export function setMovementsCount(head: HTMLElement, count: number): void {
  head.querySelector('.review-count')?.remove();
  if (count === 0) return;
  head
    .querySelector('.title-info')
    ?.append(
      countChip(
        count,
        count === 1
          ? 'Un movimento aspetta la tua conferma: finché non lo confermi, non entra nei dati.'
          : `${String(count)} movimenti aspettano la tua conferma: finché non li confermi, non entrano nei dati.`,
      ),
    );
}

function empty(): HTMLElement {
  // Nothing to do: Robin sleeps (user1, 18 December 2026).
  return robinBox(
    'sleep',
    el('h2', '', 'Niente da rivedere'),
    el(
      'p',
      'muted',
      'Le bollette nuove arrivano dalla cartella Da_smistare di ogni appartamento: Robin le legge quando si apre.',
    ),
  );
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
  node.setAttribute('aria-label', sure ? 'letto con sicurezza' : 'da controllare');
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

/** R568: the message after «Registra quelle dei fornitori fidati». */
function trustedText(r: TrustedResult): string {
  const done =
    r.registered === 0
      ? 'Nessuna bolletta registrata'
      : r.registered === 1
        ? 'Registrata una bolletta'
        : `Registrate ${String(r.registered)} bollette`;
  const stayed =
    r.stayed === 0
      ? ''
      : r.stayed === 1
        ? '; una è rimasta da rivedere'
        : `; ${String(r.stayed)} sono rimaste da rivedere`;
  const same =
    r.samePeriod === 0
      ? ''
      : ` Attenzione: per ${r.samePeriod === 1 ? 'una' : String(r.samePeriod)} c’è già una bolletta dello stesso tipo e dello stesso periodo: controlla in Bollette.`;
  const left =
    r.notMoved === 0
      ? ''
      : r.notMoved === 1
        ? ' Il PDF di una è rimasto in Da_smistare.'
        : ` I PDF di ${String(r.notMoved)} sono rimasti in Da_smistare.`;
  return `${done}${stayed}.${left}${same}`;
}

/**
 * R568 review: a batch of «Registra le N» is running. Kept for the page, not on a button: a redraw
 * meanwhile (an arrow, «Salta», a load) must not offer it, or «Conferma», again.
 */
let batch = false;
/** The latest drawing, to give «Registra» back when a batch fails. */
let drawn: { outlet: HTMLElement; input: ReviewInput } | undefined;

/** R568: the button over the list, when some document would be registered by Robin itself. */
function trustedBar(input: ReviewInput): HTMLElement | undefined {
  const { onRegisterTrusted } = input;
  const n = input.docs.filter((d) => d.trusted === true).length;
  if (onRegisterTrusted === undefined || n === 0) return undefined;
  const text =
    n === 1
      ? '1 bolletta è di un fornitore fidato e letta senza dubbi'
      : `${String(n)} bollette sono di fornitori fidati e lette senza dubbi`;
  // A white card row at the top of the list, with the happy Robin (user1, 18 December 2026).
  const bar = el('div', 'card review-trusted');
  const robin = el('span', 'robin-ok');
  robin.setAttribute('aria-hidden', 'true');
  const run = el('button', 'btn btn-primary', n === 1 ? 'Registra' : `Registra le ${String(n)}`);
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
        told(input.toast, trustedText(result), result.undo);
        input.onDone();
      },
      () => {
        batch = false;
        input.toast('Non è stato possibile registrarle. Riprova tra poco.');
        // The page as it is now, its buttons on again, and the keyboard back on «Registra».
        if (drawn !== undefined) {
          renderReview(drawn.outlet, { ...drawn.input, focusOnDraw: false });
          drawn.outlet.querySelector<HTMLButtonElement>('.review-trusted .btn-primary')?.focus();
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
    infoTip('Informazioni sulle bollette dei fornitori fidati', 'fidati-info', [
      'Robin le avrebbe registrate da solo, ma erano già qui prima che il fornitore diventasse fidato. Le altre restano qui con il loro motivo.',
      'Ognuna si annulla da Cronologia.',
    ]),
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

/**
 * R569: the actions of a document in one bar: `confirm` (the only primary button), «Salta», and
 * «⋯» with «Non è una bolletta» and, inside the app, «Apri il PDF». `busy` switches them off
 * while one works.
 */
function actionBar(
  input: ReviewInput,
  doc: ReviewDoc,
  index: number,
  problem: HTMLElement,
  confirm?: HTMLButtonElement,
): { bar: HTMLElement; busy: (on: boolean) => void } {
  const { docs } = input;
  const bar = el('div', 'review-actions review-bar');
  const skip = el('button', 'btn-link', 'Salta');
  skip.type = 'button';
  skip.addEventListener('click', () => input.onShow((index + 1) % docs.length));
  const { onOpenPdf } = input;
  const { path } = doc;
  const menu = rowMenu('Altre azioni', [
    ['Non è una bolletta', () => dismiss()],
    ...(onOpenPdf === undefined || path === undefined
      ? []
      : [['Apri il PDF', () => onOpenPdf(path)] as const]),
  ]);
  const more = menu.querySelector('button') as HTMLButtonElement;
  // One name for the button and its menu.
  for (const node of [more, menu.querySelector('[role="menu"]')]) {
    node?.setAttribute('aria-label', 'Altre azioni');
  }
  more.title = 'Altre azioni';
  const busy = (on: boolean): void => {
    if (confirm !== undefined) confirm.disabled = on;
    more.disabled = on;
    // Alone in the list there is nothing to skip to.
    skip.disabled = on || docs.length === 1;
  };
  const failed = (text: string): void => {
    busy(false);
    more.focus();
    problem.textContent = text;
  };
  function dismiss(): void {
    busy(true);
    problem.textContent = '';
    input.onDismiss(doc).then(
      (done) => {
        if (!done) {
          failed('Non è stato possibile metterlo da parte: la cartella va controllata.');
          return;
        }
        input.toast('Documento messo da parte: non è una bolletta.');
        input.onDone();
      },
      () => failed('Non è stato possibile metterlo da parte. Riprova tra poco.'),
    );
  }
  // R568 review: off while a batch of «Registra le N» runs.
  busy(batch);
  bar.append(...(confirm === undefined ? [] : [confirm]), skip, el('span', 'spacer'), menu);
  return { bar, busy };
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
    const head = heading(0, input.rescan, input.writable !== false);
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
  const position = el('p', 'review-position', `${String(index + 1)} di ${String(docs.length)}`);
  const what = el(
    'p',
    'muted',
    [
      doc.reading !== undefined && isTari(doc.reading)
        ? 'Avviso TARI'
        : doc.reading?.category === null || doc.reading === undefined
          ? 'Documento'
          : `Bolletta ${(CATEGORY_LABELS[doc.reading.category] ?? '').toLowerCase()}`,
      doc.apartmentName,
    ]
      .filter((p) => p !== '')
      .join(' · '),
  );
  const step = (glyph: string, label: string, to: number): HTMLButtonElement => {
    // The round arrows of «Nuovo appartamento» (apartment-new.ts).
    const b = el('button', 'btn btn-outline btn-step', glyph);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.disabled = to < 0 || to >= docs.length;
    b.addEventListener('click', () => input.onShow(to));
    return b;
  };
  nav.append(
    step('‹', 'Precedente', index - 1),
    position,
    step('›', 'Successivo', index + 1),
    what,
  );

  const body = el('div', 'review-body');
  const left = el('section', 'review-pdf');
  left.setAttribute('aria-label', 'Il documento');
  // The form card (R569): its actions in one bar along its bottom.
  const right = el('section', 'card review-fields');

  if (doc.problem !== undefined || doc.reading === undefined) {
    left.append(el('p', 'muted', doc.fileName ?? ''));
    right.append(
      el(
        'p',
        'banner-error',
        doc.problem === 'not-found'
          ? 'Non trovo il PDF di questo documento in Da_smistare: forse è stato spostato o rinominato a mano.'
          : 'Robin non riesce a leggere questo PDF. Riprova più tardi, oppure segnalo come «non è una bolletta».',
      ),
    );
  } else {
    const reading = doc.reading;
    const fields = reviewFields(reading);
    const count = reading.pages === 1 ? '1 pagina' : `${String(reading.pages)} pagine`;
    const file = el('p', 'small muted', `${doc.fileName ?? ''} · ${count}`);
    const { onOpenPdf } = input;
    const { path } = doc;
    // R584: inside the app the name opens the PDF with the system app (plan 79).
    if (onOpenPdf !== undefined && path !== undefined && doc.fileName !== undefined) {
      const name = el('button', 'btn-link', doc.fileName);
      name.type = 'button';
      name.title = 'Apri con il lettore del computer';
      name.addEventListener('click', () => onOpenPdf(path));
      file.replaceChildren(name, ` · ${count}`);
    }
    const page = el('div', 'pdf-page');
    page.textContent = 'Carico il documento…';
    // Pages and zoom: the person can look at the whole bill, not only the field in focus.
    const tools = el('div', 'pdf-tools');
    tools.setAttribute('role', 'toolbar');
    tools.setAttribute('aria-label', 'Pagine e zoom');
    const tool = (text: string, label: string, onClick: () => void): HTMLButtonElement => {
      const b = el('button', 'btn btn-small btn-outline', text);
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
    const back = tool('‹', 'Pagina precedente', () => byHand({ page: view.page - 1 }));
    const next = tool('›', 'Pagina successiva', () => byHand({ page: view.page + 1 }));
    const less = tool('−', 'Riduci', () => byHand(view, zoom - 1));
    const more = tool('+', 'Ingrandisci', () => byHand(view, zoom + 1));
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
      pageText.textContent = `Pagina ${String(view.page)} di ${String(pages)}`;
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
            page.textContent =
              "L'anteprima non si può mostrare: i campi qui accanto restano da controllare.";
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

    // Why it waits: the reasons of the core, at most two lines, then the checks that warn. A
    // reason of a document with nothing to register already holds its failed checks.
    const warnings = [
      ...doc.reasons,
      ...doc.checks
        .filter((c) => c.severity !== 'ok' && !doc.reasons.some((r) => r.includes(c.message)))
        .map((c) => c.message),
    ];
    const { shown: said, more: unsaid } = bannerLines([...new Set(warnings)]);
    if (said.length > 0) {
      // R569: a compact line in the tone of a warning, no title and no bird.
      const box = el('section', 'banner banner-attention review-warning');
      box.setAttribute('aria-label', 'Da controllare prima di confermare');
      const text = el('div', 'banner-text');
      for (const line of said) text.append(el('p', 'banner-detail', line));
      // Past three reasons, the others behind a disclosure (R543).
      if (unsaid.length > 0) {
        const others = el('div');
        others.id = 'review-reasons';
        others.hidden = true;
        for (const line of unsaid) others.append(el('p', 'banner-detail', line));
        const open = el('button', 'btn-link', 'Perché va confermata');
        open.type = 'button';
        open.setAttribute('aria-expanded', 'false');
        open.setAttribute('aria-controls', others.id);
        open.addEventListener('click', () => {
          others.hidden = !others.hidden;
          open.setAttribute('aria-expanded', String(!others.hidden));
        });
        text.append(open, others);
      }
      box.append(text);
      right.append(box);
    }

    const form = el('form', 'review-form');
    form.noValidate = true;
    const tari = isTari(reading);
    if (tari) {
      form.append(
        el(
          'p',
          'field-help',
          "I dati letti di un avviso TARI non si cambiano: scegli solo l'appartamento.",
        ),
      );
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
          field.label + (field.required && !tari ? ' *' : ''),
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
          error.textContent = found?.message ?? '';
          markInvalid(control, found !== undefined);
          // The order of the two dates is said under the end, whichever of the two was left.
          const end = inputs.get('periodEnd');
          const endError = errors.get('periodEnd');
          if (field.name === 'periodStart' && end !== undefined && endError !== undefined) {
            const order = all.some((e) => e.message === PERIOD_ORDER);
            if (order || endError.textContent === PERIOD_ORDER) {
              endError.textContent = order ? PERIOD_ORDER : '';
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
      'Da controllare',
      fields.filter((f) => f.confidence !== 'high'),
    );
    group(
      'Letti con sicurezza',
      fields.filter((f) => f.confidence === 'high'),
    );

    // The apartment: the one of the Da_smistare it came from, which the person can change.
    const apartment = el('div', 'field');
    const apartmentLabel = el('label', 'field-label', 'Appartamento *');
    apartmentLabel.htmlFor = 'campo-appartamento';
    const apartmentSelect = el('select', 'field-input');
    apartmentSelect.id = 'campo-appartamento';
    for (const a of input.apartments) addOption(apartmentSelect, a.name, a.id);
    apartmentSelect.value = doc.apartmentId;
    keep('apartment', apartmentSelect);
    apartment.append(
      apartmentLabel,
      apartmentSelect,
      el('p', 'field-help', 'Quello della cartella Da_smistare in cui era il PDF.'),
    );
    form.append(apartment, el('p', 'field-help', '* Campo obbligatorio'));
    right.append(form);

    const problem = el('p', 'banner-error');
    problem.setAttribute('role', 'alert');
    const confirm = el('button', 'btn btn-primary', 'Conferma');
    // The whole name for who does not see the document beside it.
    confirm.setAttribute('aria-label', tari ? "Conferma l'avviso" : 'Conferma la bolletta');
    confirm.type = 'submit';
    confirm.setAttribute('form', 'review-form');
    form.id = 'review-form';
    const actions = actionBar(input, doc, index, problem, confirm);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const typed: Partial<Record<FieldName, string>> = {};
      for (const [name, control] of inputs) typed[name] = control.value;
      // A TARI notice is confirmed as read: nothing to check or correct here.
      const { corrections, errors: found } = tari
        ? { corrections: {}, errors: [] }
        : correctionsFrom(fields, typed);
      for (const [name, node] of errors)
        node.textContent = found.find((e) => e.name === name)?.message ?? '';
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
      actions.busy(true);
      problem.textContent = '';
      input.onConfirm(doc, { apartmentId: apartmentSelect.value, corrections }).then(
        (result) => {
          if (result.status === 'saved') {
            drafts.delete(doc.pendingId);
            const saved = tari ? 'Avviso TARI salvato' : 'Bolletta salvata';
            // A TARI notice makes no bill, so its PDF is never moved (review-data): nothing to say.
            const done =
              result.moved || tari
                ? `${saved} in ${result.apartmentName}.`
                : `${saved} in ${result.apartmentName}; il PDF è rimasto in Da_smistare.`;
            // Plan 87: a bill of the same type and period, said and never a block.
            told(
              input.toast,
              result.warning === undefined ? done : `${done} ${result.warning}`,
              result.undo,
            );
            input.onDone();
            return;
          }
          actions.busy(false);
          confirm.focus();
          problem.textContent =
            result.status === 'rejected'
              ? result.reason
              : result.status === 'duplicate'
                ? tari
                  ? 'Questo avviso TARI è già registrato.'
                  : 'Questa bolletta è già registrata.'
                : result.status === 'possible-duplicate'
                  ? 'Forse questa bolletta è già registrata: controlla le bollette di questo appartamento.'
                  : 'Non è stato possibile salvare: la cartella va controllata.';
        },
        () => {
          actions.busy(false);
          confirm.focus();
          problem.textContent = 'Non è stato possibile salvare. Riprova tra poco.';
        },
      );
    });
    right.append(problem, actions.bar);
  }
  if (doc.problem !== undefined || doc.reading === undefined) {
    const problem = el('p', 'banner-error');
    problem.setAttribute('role', 'alert');
    right.append(problem, actionBar(input, doc, index, problem).bar);
  }
  body.append(left, right);
  // After a confirmation, a «Salta» or a «Non è una bolletta» the old buttons are gone: the
  // keyboard continues from the position of the document now shown.
  const bar = trustedBar(input);
  outlet.replaceChildren(
    heading(docs.length, input.rescan, input.writable !== false),
    ...(bar === undefined ? [] : [bar]),
    nav,
    body,
  );
  position.tabIndex = -1;
  if (input.focusOnDraw === true && outlet.isConnected) position.focus();
}
