/**
 * «Da rivedere · Documenti» (Figma 03): one document at a time, the PDF on the left with the field
 * in focus highlighted, on the right what was read (to check first, then what was read with
 * certainty), why it waits, and «Non è una bolletta», «Salta per ora», «Conferma la bolletta».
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
import { told } from './toast';
import type { Toast } from './toast';
import { el } from './view-util';
import { infoTip, withInfo } from './info-tip';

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
  /** R565: `false` while the folder is read-only (no button that writes). */
  writable?: boolean;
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

function heading(count: number): HTMLElement {
  // The height of the head of «Movimenti» too (review-head): the tabs do not move (R542).
  const head = el('header', 'page-head review-head');
  const text = el('div', 'page-head-text');
  text.append(el('h1', '', 'Da rivedere'));
  text.append(
    el(
      'p',
      'muted',
      count === 0
        ? 'Niente da rivedere.'
        : count === 1
          ? 'Una voce aspetta la tua conferma: finché non la confermi, non entra nei dati.'
          : `${COUNT[count - 2] ?? `${String(count)} voci aspettano`} la tua conferma: finché non confermi, non entrano nei dati.`,
    ),
  );
  head.append(text);
  return head;
}

/**
 * The head of «Da rivedere · Movimenti»: its title with the «i» of the page (R542), as high as the
 * head of «Documenti», which keeps a line with its count, so the tabs under them do not move.
 */
export function movementsHead(title: HTMLElement): HTMLElement {
  const head = el('header', 'page-head review-head');
  const text = el('div', 'page-head-text');
  // What waits stays in sight, as in «Documenti»; the fixed note is in the «i» (R543).
  text.append(
    withInfo(title, 'movimenti-info', [
      'Robin ignora le categorie della banca («Affitti incassati», «Bonifici ricevuti») e usa solo la classificazione che confermi.',
    ]),
    el(
      'p',
      'muted',
      'I movimenti che aspettano la tua conferma: finché non li confermi, non entrano nei dati.',
    ),
  );
  head.append(text);
  return head;
}

function empty(): HTMLElement {
  const box = el('section', 'card empty-state');
  const robin = el('span', 'symbol symbol-large');
  robin.setAttribute('aria-hidden', 'true');
  box.append(
    robin,
    el('h2', '', 'Niente da rivedere'),
    el(
      'p',
      'muted',
      'Le bollette nuove arrivano dalla cartella Da_smistare di ogni appartamento: Robin le legge quando si apre.',
    ),
  );
  return box;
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
  const left =
    r.notMoved === 0
      ? ''
      : r.notMoved === 1
        ? ' Il PDF di una è rimasto in Da_smistare.'
        : ` I PDF di ${String(r.notMoved)} sono rimasti in Da_smistare.`;
  return `${done}${stayed}.${left}`;
}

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
  run.disabled = input.writable === false;
  run.addEventListener('click', () => {
    run.disabled = true;
    onRegisterTrusted(input.docs).then(
      (result) => {
        told(input.toast, trustedText(result), result.undo);
        input.onDone();
      },
      () => {
        run.disabled = false;
        input.toast('Non è stato possibile registrarle. Riprova tra poco.');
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

/** What was typed in a document not yet confirmed: it is there again when the document comes back. */
const drafts = new Map<string, Map<string, string>>();

export function renderReview(outlet: HTMLElement, input: ReviewInput): void {
  const { docs } = input;
  // What was typed in a document that is gone goes with it.
  for (const id of drafts.keys()) {
    if (!docs.some((d) => d.pendingId === id)) drafts.delete(id);
  }
  outlet.classList.add('review');
  if (docs.length === 0) {
    const head = heading(0);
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

  // «Documento 1 di 3» with «Precedente» and «Successivo».
  const nav = el('div', 'review-nav');
  const position = el(
    'p',
    'review-position',
    `Documento ${String(index + 1)} di ${String(docs.length)}`,
  );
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
  const step = (label: string, to: number): HTMLButtonElement => {
    const b = el('button', 'btn btn-small btn-outline', label);
    b.type = 'button';
    b.disabled = to < 0 || to >= docs.length;
    b.addEventListener('click', () => input.onShow(to));
    return b;
  };
  nav.append(
    position,
    what,
    el('span', 'spacer'),
    step('Precedente', index - 1),
    step('Successivo', index + 1),
  );

  const body = el('div', 'review-body');
  const left = el('section', 'review-pdf');
  left.setAttribute('aria-label', 'Il documento');
  const right = el('section', 'review-fields');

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
    const file = el(
      'p',
      'small muted',
      `${doc.fileName ?? ''} · ${reading.pages === 1 ? '1 pagina' : `${String(reading.pages)} pagine`}`,
    );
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
    let zoom = 0;
    let view: { page: number; box?: [number, number, number, number] } = {
      page: reading.pageRange?.[0] ?? 1,
    };
    const pageText = el('span', 'small');
    const zoomText = el('span', 'small');
    pageText.setAttribute('aria-live', 'polite');
    zoomText.setAttribute('aria-live', 'polite');
    const pages = Math.max(1, reading.pages);
    const back = tool('‹', 'Pagina precedente', () => draw({ page: view.page - 1 }));
    const next = tool('›', 'Pagina successiva', () => draw({ page: view.page + 1 }));
    const less = tool('−', 'Riduci', () => draw(view, zoom - 1));
    const more = tool('+', 'Ingrandisci', () => draw(view, zoom + 1));
    tools.append(back, pageText, next, el('span', 'spacer'), less, zoomText, more);
    left.append(file, tools, page);
    let shown = '';
    // A slower render of a field left behind must not cover the one in focus.
    let renders = 0;
    function draw(to: typeof view, level = zoom): void {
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
          // the window (its offsets are from the frame, at the top left of the page).
          const mark = page.querySelector<HTMLElement>('.pdf-highlight');
          if (mark !== null) {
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
    const showPdf = (field?: ReviewField): void =>
      draw(
        field?.source === undefined
          ? { page: reading.pageRange?.[0] ?? 1 }
          : { page: field.source.page, box: field.source.box },
      );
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
      const box = el('section', 'banner banner-attention');
      const robin = el('span', 'robin-attention');
      robin.setAttribute('aria-hidden', 'true');
      const text = el('div', 'banner-text');
      text.append(el('p', 'banner-title', 'Da controllare prima di confermare'));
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
      box.append(robin, text);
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
      for (const field of list) {
        const id = `campo-${field.name}`;
        const wrap = el('div', 'field');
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
        form.append(wrap);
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
    const actions = el('div', 'review-actions');
    const dismiss = el('button', 'btn btn-outline', 'Non è una bolletta');
    dismiss.type = 'button';
    const skip = el('button', 'btn btn-outline', 'Salta per ora');
    skip.type = 'button';
    const confirm = el(
      'button',
      'btn btn-primary',
      tari ? "Conferma l'avviso" : 'Conferma la bolletta',
    );
    confirm.type = 'submit';
    confirm.setAttribute('form', 'review-form');
    form.id = 'review-form';
    // Alone in the list there is nothing to skip to.
    const busy = (on: boolean): void => {
      for (const b of [dismiss, confirm]) b.disabled = on;
      skip.disabled = on || docs.length === 1;
    };
    busy(false);
    skip.addEventListener('click', () => input.onShow((index + 1) % docs.length));
    dismiss.addEventListener('click', () => {
      busy(true);
      problem.textContent = '';
      input.onDismiss(doc).then(
        (done) => {
          if (done) {
            input.toast('Documento messo da parte: non è una bolletta.');
            input.onDone();
          } else {
            busy(false);
            dismiss.focus();
            problem.textContent =
              'Non è stato possibile metterlo da parte: la cartella va controllata.';
          }
        },
        () => {
          busy(false);
          dismiss.focus();
          problem.textContent = 'Non è stato possibile metterlo da parte. Riprova tra poco.';
        },
      );
    });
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
      busy(true);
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
          busy(false);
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
          busy(false);
          confirm.focus();
          problem.textContent = 'Non è stato possibile salvare. Riprova tra poco.';
        },
      );
    });
    actions.append(dismiss, skip, el('span', 'spacer'), confirm);
    right.append(problem, actions);
  }
  if (doc.problem !== undefined || doc.reading === undefined) {
    const problem = el('p', 'banner-error');
    problem.setAttribute('role', 'alert');
    const actions = el('div', 'review-actions');
    const dismiss = el('button', 'btn btn-outline', 'Non è una bolletta');
    dismiss.type = 'button';
    const skip = el('button', 'btn btn-outline', 'Salta per ora');
    skip.type = 'button';
    const busy = (on: boolean): void => {
      dismiss.disabled = on;
      skip.disabled = on || docs.length === 1;
    };
    busy(false);
    dismiss.addEventListener('click', () => {
      busy(true);
      input.onDismiss(doc).then(
        (done) => {
          if (done) {
            input.toast('Documento messo da parte: non è una bolletta.');
            input.onDone();
          } else {
            busy(false);
            dismiss.focus();
            problem.textContent =
              'Non è stato possibile metterlo da parte: la cartella va controllata.';
          }
        },
        () => {
          busy(false);
          dismiss.focus();
          problem.textContent = 'Non è stato possibile metterlo da parte. Riprova tra poco.';
        },
      );
    });
    skip.addEventListener('click', () => input.onShow((index + 1) % docs.length));
    actions.append(dismiss, skip);
    right.append(problem, actions);
  }
  body.append(left, right);
  // After a confirmation, a «Salta» or a «Non è una bolletta» the old buttons are gone: the
  // keyboard continues from the position of the document now shown.
  const bar = trustedBar(input);
  outlet.replaceChildren(heading(docs.length), ...(bar === undefined ? [] : [bar]), nav, body);
  position.tabIndex = -1;
  if (input.focusOnDraw === true && outlet.isConnected) position.focus();
}
