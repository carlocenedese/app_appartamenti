/**
 * «Scadenze e pagamenti» (Figma 15, plans 43 and 44): the owner's payables of every apartment in
 * one list, with a filter by state and one by kind. A view over `payableRows`: it formats, the
 * state of each item is the core's. The items typed by hand are added, changed, marked paid and
 * repeated from here, each in the house panel («Segna un saldo», settlement.ts).
 */
import { told } from './toast';
import type { Toast } from './toast';
import { formatEuro } from '@bollette/core';
import type { Cents, ISODate, PayableItemKind, PayableKind } from '@bollette/core';
import { legendHeader } from './apartments';
import { categoryTile, select, voci } from './bills';
import { dash, failure, placeholder } from './home';
import type { HomeState } from './home';
import { AGAIN, ownVoice } from './payables-data';
import type {
  F24View,
  ImuYearFields,
  ImuYearView,
  PayableFields,
  PayableRow,
} from './payables-data';
import { parseAmount, parseDate, screenDate } from './review-model';
import type { ActionOutcome } from './settlement-data';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { infoTip, withInfo } from './info-tip';
import { day, el, list, readOnlyText, robinBox, th } from './view-util';
import { rowMenu } from './row-menu';
import { iconAction } from './icon-action';
import type { IconKind } from './icon-action';
import { TEXT } from './payables.text';
import { TEXT as INFO } from './info-tip.text';

/** The filters, kept by the frame over a redraw: a write reads the page again. */
export interface PayablesView {
  filter: 'todo' | 'paid' | 'all';
  /** A kind, or nothing for all of them. */
  kind: string;
}

/** The writes, each with its answer in words for the screen. */
export interface PayableActions {
  add: (fields: PayableFields) => Promise<ActionOutcome>;
  edit: (id: string, fields: PayableFields) => Promise<ActionOutcome>;
  amount: (id: string, expected: Cents) => Promise<ActionOutcome>;
  /** `note`: what the person wrote, if anything (R607). */
  paid: (id: string, on: ISODate, note?: string) => Promise<ActionOutcome>;
  repeat: (
    id: string,
    next: { dueDate: ISODate; expected?: Cents; taxYear?: number },
  ) => Promise<ActionOutcome>;
  /** «IMU dell'anno» (plan 51). */
  imu: (fields: ImuYearFields) => Promise<ActionOutcome>;
  /** #56: what saving would move in a rate with its F24 and in the balance; absent: nothing is said first. */
  imuEffects?: (fields: ImuYearFields) => Promise<string[]>;
  /** «Togli» (plan 63): an item typed by hand, or the IMU of an apartment and year. */
  remove: (kind: 'payable' | 'imuYear', id: string) => Promise<ActionOutcome>;
  /** «Assegna F24» on an IMU rate (plan 52). */
  f24: (input: {
    transactionId: string;
    group: string;
    year: string;
    index: number;
    /** #58: learn the group for the next F24s of the account. */
    remember: boolean;
  }) => Promise<ActionOutcome>;
  toast: Toast;
  /** Reads the page again after a write. */
  reload: () => void;
}

type Ready = {
  kind: 'ready';
  rows: readonly PayableRow[];
  /** The apartments of the group, for the panel of an item. */
  apartments: readonly { id: string; name: string }[];
  /** The IMU typed so far, for its panel. */
  imuYears: readonly ImuYearView[];
  /** The F24s that wait for an IMU rate. */
  f24s: readonly F24View[];
  today: ISODate;
  actions: PayableActions;
  view?: PayablesView;
  onView?: (view: PayablesView) => void;
  /** After a write: the keyboard goes back to the title of the page. */
  focusTitle?: boolean;
};
export type PayablesState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

/** The word of each kind, and its category (word and tile of bills.css), in the order of the menu. */
const TILES: Record<PayableItemKind, string> = {
  imu: 'taxes',
  condominio: 'condominium',
  tari: 'tari',
  registro: 'taxes',
  bollo: 'taxes',
  cedolare: 'taxes',
  f24: 'taxes',
  altro: 'other',
};
const KINDS = Object.fromEntries(
  (Object.keys(TILES) as PayableItemKind[]).map((k) => [k, [...TEXT.kinds[k], TILES[k]]] as const),
) as Record<PayableItemKind, readonly [string, string, string]>;
/** The kinds typed by hand, in the order of the panel. */
const HAND_KINDS: readonly PayableKind[] = ['registro', 'bollo', 'cedolare', 'f24', 'altro'];

/** The signs of the legend, in its order. One shape, one meaning (signs.ts). */
const SIGNS = {
  paid: ['ok', TEXT.signs.paid],
  late: ['late', TEXT.signs.late],
  different: ['partial', TEXT.signs.different],
  reconcile: ['partial', TEXT.signs.reconcile],
  due: ['todo', TEXT.signs.due],
  amount: ['todo', TEXT.signs.amount],
  planned: ['soon', TEXT.signs.planned],
} as const satisfies Record<string, Signed>;

/** «IMU · rata 2/2 2026», «TARI · avviso 1/3 2026», «Cedolare secca 2026»: as in «Bollette». */
export function payableTitle(row: PayableRow): string {
  const [word] = KINDS[row.kind];
  if (row.rate !== undefined) {
    const { index, count, label } = row.rate;
    return TEXT.rateTitle(word, row.kind === 'tari', index, count, label);
  }
  return row.taxYear === undefined ? word : `${word} ${String(row.taxYear)}`;
}

/**
 * The sign of an item. Late wins, as on the Home (R415); then a debit that differs from what was
 * expected (the half circle wins over the triangle, REGOLE «Stati»); then what is up to the
 * person, with the word of the Home first; then what only waits.
 */
export function payableSign(row: PayableRow): Signed {
  if (row.state === 'pagata') return SIGNS.paid;
  if (row.state === 'in-ritardo') return SIGNS.late;
  if (row.check === 'importo-diverso') return SIGNS.different;
  if (row.check === 'da-riconciliare') return SIGNS.reconcile;
  if (row.state === 'in-scadenza') return SIGNS.due;
  // Only where an amount is typed: an IMU year known by its total has no amount for each rate.
  // (Nor one of an apartment out of the group: the core would not save it.)
  const toType =
    row.source === 'payable' && row.expected === undefined && row.apartments.length > 0;
  return row.check === 'importo-mancante' || toType ? SIGNS.amount : SIGNS.planned;
}

/** How it was paid, or what does not check; empty when there is nothing to say. */
export function paymentText(row: PayableRow): string {
  if (row.state === 'pagata') {
    return row.paidOn === undefined ? TEXT.paid : TEXT.paidOn(day(row.paidOn));
  }
  if (row.check === 'importo-diverso') return TEXT.differentDebit;
  if (row.check === 'da-riconciliare') return TEXT.f24Differs;
  if (row.check === 'importo-mancante') return TEXT.f24NoAmount;
  // No statement can cover a day still to come: said only once the item is late.
  return row.check === 'periodo-senza-estratto' && row.state === 'in-ritardo'
    ? TEXT.noStatement
    : '';
}

// --- The panels (plan 44); the fields and the panel are also those of «Saldo tra conti» --------

/** A field of a panel: its box, and what was typed (`null`: not valid, said under the field). */
export interface Field<T> {
  wrap: HTMLElement;
  read: () => T | null;
}

/** Label, control, help and error of a field, tied together for a screen reader. */
export function fieldOf(
  id: string,
  label: string,
  control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  /** `info`: what the field means beyond its hint, in an «i» beside the label (R543). */
  options: { required?: boolean; help?: string; info?: string } = {},
): { wrap: HTMLElement; say: (error: string) => boolean } {
  control.id = id;
  control.classList.add('field-input');
  const wrap = el('div', 'field');
  const name = el('label', 'field-label', options.required === true ? TEXT.required(label) : label);
  name.htmlFor = id;
  if (options.required === true) control.setAttribute('aria-required', 'true');
  const error = el('p', 'field-error');
  error.id = `${id}-errore`;
  error.setAttribute('role', 'alert');
  if (options.info === undefined) wrap.append(name, control);
  else {
    const head = el('div', 'title-info');
    head.append(name, infoTip(INFO.about(label), `${id}-info`, [options.info]));
    wrap.append(head, control);
  }
  if (options.help !== undefined) {
    const help = el('p', 'field-help', options.help);
    help.id = `${id}-aiuto`;
    wrap.append(help);
  }
  // The «i» describes the field too, as the help does.
  control.setAttribute(
    'aria-describedby',
    [
      ...(options.help === undefined ? [] : [`${id}-aiuto`]),
      ...(options.info === undefined ? [] : [`${id}-info`]),
      error.id,
    ].join(' '),
  );
  wrap.append(error);
  return {
    wrap,
    // Says what is wrong (nothing: all good) and tells whether the field is good.
    say: (text) => {
      error.textContent = text;
      // Once said, the line keeps its place when it empties (review.css): the buttons below do
      // not move under the click that follows the correction.
      if (text !== '') error.classList.add('field-error-said');
      if (text === '') control.removeAttribute('aria-invalid');
      else control.setAttribute('aria-invalid', 'true');
      return text === '';
    },
  };
}

export function textInput(value: string, read: () => unknown): HTMLInputElement {
  const input = el('input');
  input.type = 'text';
  input.value = value;
  // Checked when left, once something was typed (or to take back what was said of it): an
  // empty field is said at the save.
  input.addEventListener('blur', () => {
    if (input.value.trim() !== '' || input.hasAttribute('aria-invalid')) read();
  });
  return input;
}

/** A day, always required here; `notAfter`: a payment cannot be of a day still to come. */
export function dateField(
  id: string,
  label: string,
  value: string,
  notAfter?: ISODate,
): Field<ISODate> & { say: (error: string) => boolean } {
  const read = (): ISODate | null => {
    const iso = parseDate(input.value);
    const late = iso !== undefined && notAfter !== undefined && iso > notAfter;
    return say(iso === undefined ? TEXT.dateHint : late ? TEXT.dateNotAfter : '')
      ? (iso as ISODate)
      : null;
  };
  const input = textInput(value, read);
  input.placeholder = TEXT.datePlaceholder;
  const { wrap, say } = fieldOf(id, label, input, { required: true });
  return { wrap, read, say };
}

/** R547: the day proposed for what is paid by hand: its due date, never after today. */
export const proposedDay = (dueDate: ISODate | undefined, today: ISODate): ISODate =>
  dueDate !== undefined && dueDate <= today ? dueDate : today;

/**
 * «Data del pagamento» of «Segna pagata», one for «Bollette» and «Scadenze e pagamenti» (R605):
 * the same word, the same day proposed, never after today.
 */
export const paidDateField = (id: string, dueDate: ISODate | undefined, today: ISODate) =>
  dateField(id, TEXT.paymentDate, screenDate(proposedDay(dueDate, today)), today);

/** A line of text; with `missing`, the error of a line left empty (then it is required). */
export function lineField(id: string, label: string, missing?: string, help?: string) {
  const required = missing !== undefined;
  const read = (): string | undefined | null => {
    const text = input.value.trim();
    if (text === '') return say(missing ?? '') ? undefined : null;
    return say('') ? text : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf(id, label, input, {
    required,
    ...(help === undefined ? {} : { help }),
  });
  return { wrap, read };
}

/**
 * «Nota» of «Segna pagata», one for «Bollette» and «Scadenze e pagamenti» (R607): optional, kept
 * with the payment.
 */
export const paidNoteField = (id: string) => lineField(id, TEXT.note);

export function amountField(
  id: string,
  required: boolean,
  value?: Cents,
  /** Another label and help; `zero`: nothing is an amount too (plan 50); `below`: it is less. */
  more: { label?: string; help?: string; info?: string; zero?: boolean; below?: Cents } = {},
): Field<Cents | undefined> {
  const read = (): Cents | undefined | null => {
    const text = input.value.trim();
    if (text === '' && !required) return say('') ? undefined : null;
    const cents = parseAmount(text);
    const bad = cents === undefined || (more.zero === true ? cents < 0 : cents <= 0);
    const over = cents !== undefined && more.below !== undefined && cents >= more.below;
    // Not an amount: what is wrong with it, when it is only how it is written (the dot stays refused).
    const bare = text.replace(/€|\s/g, '');
    const form =
      cents !== undefined
        ? undefined
        : /^-?\d+\.\d{1,2}$/.test(bare)
          ? TEXT.amountComma
          : /,\d{3,}$/.test(bare)
            ? TEXT.amountDigits
            : undefined;
    return say(
      over && !bad && more.below !== undefined
        ? TEXT.amountBelow(formatEuro(more.below))
        : !bad
          ? ''
          : (form ?? (more.zero === true ? TEXT.amountZero : TEXT.amountPositive)),
    )
      ? (cents as Cents)
      : null;
  };
  const input = textInput(value === undefined ? '' : formatEuro(value).replace(/[€\s]/g, ''), read);
  input.inputMode = 'decimal';
  // How an amount is written is shown in the field, not said under it (R543).
  input.placeholder = '0,00';
  const { wrap, say } = fieldOf(id, more.label ?? TEXT.amount, input, {
    required,
    ...(more.help === undefined ? {} : { help: more.help }),
    ...(more.info === undefined ? {} : { info: more.info }),
  });
  return { wrap, read };
}

/** A required line of text (a note). */
export function textField(id: string, label: string, help: string, value = ''): Field<string> {
  const read = (): string | null => {
    const text = input.value.trim();
    return say(text === '' ? TEXT.writeNote : '') ? text : null;
  };
  const input = textInput(value, read);
  const { wrap, say } = fieldOf(id, label, input, { required: true, help });
  return { wrap, read };
}

/** A reference year, 1900-2099 (an old contract has its legal rates): «0026» or «0000» is a typo. */
const YEAR = /^(19|20)\d{2}$/;

export function yearField(
  id: string,
  value?: number,
  more: { label?: string; help?: string; required?: boolean } = {},
): Field<number | undefined> {
  const read = (): number | undefined | null => {
    const text = input.value.trim();
    if (text === '') {
      return say(more.required === true ? TEXT.writeYear : '') ? undefined : null;
    }
    return say(YEAR.test(text) ? '' : TEXT.yearDigits) ? Number(text) : null;
  };
  const input = textInput(value === undefined ? '' : String(value), read);
  input.inputMode = 'numeric';
  input.placeholder = '2026';
  const { wrap, say } = fieldOf(id, more.label ?? TEXT.referenceYear, input, {
    ...(more.help === undefined ? {} : { help: more.help }),
    ...(more.required === true ? { required: true } : {}),
  });
  return { wrap, read };
}

export function selectField(
  id: string,
  label: string,
  options: readonly (readonly [string, string])[],
  value: string,
  more: { required?: boolean; help?: string; info?: string } = {},
): { wrap: HTMLElement; node: HTMLSelectElement; say: (error: string) => boolean } {
  const node = el('select');
  for (const [key, text] of options) {
    const option = el('option', '', text);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  return { ...fieldOf(id, label, node, more), node };
}

/**
 * The house panel, inside the page: a title, the fields, «Annulla» and the write at the right
 * (choices 9 and 12, R601). No «×»: that is for a window over the page (the search dialog).
 * Esc closes it.
 */
export function formPanel(input: {
  title: string;
  /** Shown under the title: what the panel acts on, or a warning for the moment of acting. */
  intro?: string;
  /** How it works, in the «i» beside the title (R542). */
  about?: readonly string[];
  fields: readonly HTMLElement[];
  submit: string;
  /** The write, or `undefined` when a field stops it (the field has said why). */
  run: () => Promise<ActionOutcome | undefined> | undefined;
  actions: Pick<PayableActions, 'toast' | 'reload'>;
  onClose: () => void;
  /** No field is required: no line about «*». */
  allOptional?: boolean;
  /** «Togli» (plan 63): takes away what the panel shows. */
  remove?: { label: string; run: () => Promise<ActionOutcome> | undefined };
  /** Prefix of the ids of title and «i» (default `voce`): two panels can be open at once. */
  id?: string;
}): HTMLElement {
  const id = input.id ?? 'voce';
  const panel = el('section', 'card settle-panel payable-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', `${id}-titolo`);
  const title = el('h2', '', input.title);
  title.id = `${id}-titolo`;
  title.tabIndex = -1;
  const top = el('div', 'settle-head');
  top.append(input.about === undefined ? title : withInfo(title, `${id}-info`, input.about));
  const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', input.onClose);
  const confirm = el('button', 'btn btn-primary', input.submit);
  confirm.type = 'submit';
  const buttons = el('div', 'review-actions');
  const all = [cancel, confirm];
  const { remove } = input;
  if (remove !== undefined) {
    const take = el('button', 'btn btn-danger form-remove', remove.label);
    take.type = 'button';
    take.addEventListener('click', () => attempt(remove.run()));
    all.unshift(take);
  }
  buttons.append(...all);
  // «Annulla» stays on: a panel waiting on a read (Moduli «Continua») can still be left (R600).
  const busy = (on: boolean): void => {
    for (const button of all) if (button !== cancel) button.disabled = on;
  };
  const carry = (write: Promise<ActionOutcome | undefined>): void => {
    busy(true);
    void write.then(
      (outcome) => {
        // Nothing written, nothing to say: the panel said what it had to.
        if (outcome === undefined) {
          busy(false);
          return;
        }
        told(input.actions.toast, outcome.text, outcome.ok ? outcome.undo : undefined);
        if (outcome.ok) input.actions.reload();
        else busy(false);
      },
      (error: unknown) => {
        busy(false);
        input.actions.toast(readOnlyText(error) ?? AGAIN);
      },
    );
  };
  // A field stops it: the focus goes there.
  const attempt = (write: Promise<ActionOutcome | undefined> | undefined): void => {
    if (write !== undefined) carry(write);
    else {
      [...form.querySelectorAll<HTMLElement>('[aria-invalid]')]
        .find((field) => field.closest('[hidden]') === null)
        ?.focus();
    }
  };
  const form = el('form', 'review-form');
  form.noValidate = true;
  // The line about «*» with a required field only (REGOLE «Campi»).
  form.append(...input.fields);
  if (input.allOptional !== true) form.append(el('p', 'field-help', TEXT.requiredField));
  form.append(buttons);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    attempt(input.run());
  });
  // Not while the write runs (audit M14): the outcome still has to come back to the panel.
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !confirm.disabled) input.onClose();
  });
  const intro: HTMLElement[] = [];
  if (input.intro) {
    // The intro describes the dialog for a screen reader.
    const text = el('p', 'field-help', input.intro);
    text.id = `${id}-testo`;
    panel.setAttribute('aria-describedby', text.id);
    intro.push(text);
  }
  panel.append(top, ...intro, form);
  return panel;
}

/** A panel of an item; without a row, the one of a new item. */
type PanelOf = (
  state: Ready,
  row: PayableRow | undefined,
  onClose: () => void,
  adding?: Adding,
) => HTMLElement;
/**
 * «Aggiungi voce» (R573): the type chosen, the apartment chosen so far, and `onKind`, which shows
 * the fields of another type (the IMU of a year and an item typed by hand are two forms).
 */
interface Adding {
  kind: AddKind;
  apartmentId?: string;
  onKind: (kind: AddKind, apartmentId: string) => void;
}
type AddKind = PayableKind | 'imu';
/** The types of «Aggiungi voce», in the order of the menu. */
const ADD_KINDS: readonly AddKind[] = ['imu', ...HAND_KINDS];
type Open = (panelOf: PanelOf, row: PayableRow | undefined, opener: HTMLElement) => void;

/** A new item is not paid: the list goes where it shows, whatever was filtered before. */
const showNew = (state: Ready, write: Promise<ActionOutcome>): Promise<ActionOutcome> =>
  write.then((outcome) => {
    if (outcome.ok) state.onView?.({ filter: 'todo', kind: '' });
    return outcome;
  });

/** Whose the item is, for the first line of its panel. */
const where = (row: PayableRow): string =>
  row.apartments.length === 0 ? TEXT.notInGroup : list(row.apartments);

/** «Aggiungi voce» and «Modifica»: every field, because a change sends them all. */
const itemPanel: PanelOf = (state, row, onClose, adding) => {
  const { actions } = state;
  const now = row?.edit;
  const flat = selectField(
    'voce-appartamento',
    TEXT.apartment,
    state.apartments.map((a) => [a.id, a.name] as const),
    now?.apartmentId ?? adding?.apartmentId ?? state.apartments[0]?.id ?? '',
    { required: true },
  );
  const kind = selectField(
    'voce-tipo',
    TEXT.type,
    (adding === undefined ? HAND_KINDS : ADD_KINDS).map((k) => [k, KINDS[k][0]] as const),
    now?.kind ?? (adding === undefined || adding.kind === 'imu' ? 'registro' : adding.kind),
    { required: true },
  );
  // «IMU» is another form: nothing of this one is sent with it.
  kind.node.addEventListener('change', () => {
    if (kind.node.value === 'imu') adding?.onKind('imu', flat.node.value);
  });
  const due = dateField(
    'voce-scadenza',
    TEXT.dueDate,
    row?.dueDate === undefined ? '' : screenDate(row.dueDate),
  );
  const amount = amountField('voce-importo', false, row?.expected);
  const year = yearField('voce-anno', row?.taxYear);
  const voice = selectField(
    'voce-tasse',
    TEXT.taxVoice,
    [
      ['', TEXT.noVoice],
      ['cedolare', TEXT.cedolare],
      ['registro', TEXT.registro],
    ],
    now?.taxVoice ?? '',
    { info: TEXT.taxVoiceHelp },
  );
  const showVoice = (): void => {
    voice.wrap.hidden = ownVoice(kind.node.value);
  };
  kind.node.addEventListener('change', showVoice);
  showVoice();
  const repeat = el('input');
  repeat.type = 'checkbox';
  repeat.id = 'voce-ripete';
  repeat.checked = now?.repeatYearly === true;
  const repeatLabel = el('label', '', TEXT.repeats);
  repeatLabel.htmlFor = repeat.id;
  const repeatRow = el('div', 'check-row');
  // How it works, in the «i» after its words (R543).
  repeatRow.append(
    repeat,
    repeatLabel,
    infoTip(INFO.about(TEXT.repeats), 'voce-ripete-aiuto', [TEXT.repeatsHelp]),
  );
  repeat.setAttribute('aria-describedby', 'voce-ripete-aiuto');
  const repeatWrap = el('div', 'field');
  repeatWrap.append(repeatRow);
  return formPanel({
    title: row === undefined ? TEXT.addItem : TEXT.editOf(payableTitle(row)),
    about: [TEXT.itemAbout],
    fields: [kind.wrap, flat.wrap, due.wrap, amount.wrap, year.wrap, voice.wrap, repeatWrap],
    // The core takes away no item that is paid.
    ...(row === undefined || row.paidOn !== undefined
      ? {}
      : { remove: { label: TEXT.removeItem, run: () => actions.remove('payable', row.id) } }),
    submit: row === undefined ? TEXT.addItem : TEXT.save,
    run: () => {
      // Every field is read: each says what is wrong with it.
      const [dueDate, expected, taxYear] = [due.read(), amount.read(), year.read()];
      if (dueDate === null || expected === null || taxYear === null) return undefined;
      // The IMU has its own form and its own write: never sent as an item typed by hand.
      if (kind.node.value === 'imu') return undefined;
      const fields: PayableFields = {
        apartmentId: flat.node.value,
        kind: kind.node.value as PayableKind,
        dueDate,
        ...(expected === undefined ? {} : { expected }),
        ...(taxYear === undefined ? {} : { taxYear }),
        ...(voice.node.value === '' || ownVoice(kind.node.value)
          ? {}
          : { taxVoice: voice.node.value as 'cedolare' | 'registro' }),
        repeatYearly: repeat.checked,
      };
      return row === undefined ? showNew(state, actions.add(fields)) : actions.edit(row.id, fields);
    },
    actions,
    onClose,
  });
};

/** A day that may be left empty. */
export function dueField(id: string, label: string, value?: ISODate): Field<ISODate | undefined> {
  const read = (): ISODate | undefined | null => {
    if (input.value.trim() === '') return say('') ? undefined : null;
    const iso = parseDate(input.value);
    return say(iso === undefined ? TEXT.dateHint : '') ? (iso as ISODate) : null;
  };
  const input = textInput(value === undefined ? '' : screenDate(value), read);
  input.placeholder = TEXT.datePlaceholder;
  const { wrap, say } = fieldOf(id, label, input);
  return { wrap, read };
}

/** The F24s a rate may take: from an account of one of its apartments. */
const f24sOf = (f24s: readonly F24View[], row: PayableRow): F24View[] =>
  f24s.filter((f) => row.imu?.apartmentIds.includes(f.apartmentId) === true);

/**
 * «Assegna F24» (plan 52): the movement that paid an IMU rate, chosen by the person. None is
 * picked by its amount or its day: the state of the rate afterwards is the core's.
 */
const f24Panel: PanelOf = (state, row, onClose) => {
  const nameOf = new Map(state.apartments.map((a) => [a.id, a.name]));
  const list_ = row === undefined ? [] : f24sOf(state.f24s, row);
  // #58: the F24s a learnt rule sends to this rate; one only is chosen for the person.
  const known = list_.filter(
    (f) =>
      row?.imu !== undefined &&
      f.suggested?.f24Group === row.imu.group &&
      (f.suggested.rateIndex === undefined || f.suggested.rateIndex === row.imu.index),
  );
  const choice = selectField(
    'f24-movimento',
    'F24',
    [
      // Several: none is picked for the person, not even the newest.
      ...(list_.length > 1 ? [['', TEXT.chooseF24] as const] : []),
      ...list_.map(
        (f) =>
          [
            f.transactionId,
            [
              screenDate(f.date),
              formatEuro(f.amount),
              f.description.trim(),
              TEXT.fromAccountOf(nameOf.get(f.apartmentId) ?? TEXT.aGoneApartment),
              known.includes(f) ? TEXT.recognised : '',
            ]
              .filter((part) => part !== '')
              .join(' · '),
          ] as const,
      ),
    ],
    list_.length === 1
      ? (list_[0]?.transactionId ?? '')
      : known.length === 1
        ? (known[0]?.transactionId ?? '')
        : '',
    {
      required: true,
      info: TEXT.f24Help,
    },
  );
  choice.node.addEventListener('change', () => choice.say(''));
  const remember = el('input');
  remember.type = 'checkbox';
  remember.id = 'f24-ricorda';
  remember.checked = true;
  const rememberLabel = el('label', '', TEXT.rememberGroup);
  rememberLabel.htmlFor = remember.id;
  const rememberRow = el('div', 'check-row');
  // A short label, the rest in its «i» (R543).
  rememberRow.append(
    remember,
    rememberLabel,
    infoTip(INFO.about(TEXT.rememberGroup), 'f24-ricorda-aiuto', [TEXT.rememberGroupInfo]),
  );
  remember.setAttribute('aria-describedby', 'f24-ricorda-aiuto');
  return formPanel({
    title: TEXT.assignOf(row === undefined ? '' : payableTitle(row)),
    // The outcome of the write stays in sight (R542).
    intro: TEXT.assignIntro(row === undefined ? undefined : where(row)),
    fields: [choice.wrap, rememberRow],
    submit: TEXT.assign,
    run: () =>
      row?.imu === undefined || !choice.say(choice.node.value === '' ? TEXT.pickF24 : '')
        ? undefined
        : state.actions.f24({
            transactionId: choice.node.value,
            group: row.imu.group,
            year: row.imu.year,
            index: row.imu.index,
            remember: remember.checked,
          }),
    actions: state.actions,
    onClose,
  });
};

/**
 * «IMU dell'anno» (plan 51): the rates of one apartment and one year, as the person reads them
 * on the F24. Nothing is computed: no total split into rates, no due date proposed. The group of
 * the F24 is an id of the records: the screen shows the apartments in it, never its name.
 */
const imuPanel: PanelOf = (state, row, onClose, adding) => {
  const nameOf = new Map(state.apartments.map((a) => [a.id, a.name]));
  const flat = selectField(
    'imu-appartamento',
    TEXT.apartment,
    state.apartments.map((a) => [a.id, a.name] as const),
    row?.imu?.apartmentIds.find((id) => nameOf.has(id)) ??
      adding?.apartmentId ??
      state.apartments[0]?.id ??
      '',
    { required: true },
  );
  // From «Aggiungi voce» (R573): the type, which leads back to the fields of the other types.
  const kind = selectField(
    'voce-tipo',
    TEXT.type,
    ADD_KINDS.map((k) => [k, KINDS[k][0]] as const),
    'imu',
    { required: true },
  );
  kind.node.addEventListener('change', () => {
    adding?.onKind(kind.node.value as AddKind, flat.node.value);
  });
  const readYear = (): string | null => {
    const text = yearInput.value.trim();
    return sayYear(YEAR.test(text) ? '' : TEXT.yearDigits) ? text : null;
  };
  const yearInput = textInput(row?.imu?.year ?? state.today.slice(0, 4), readYear);
  yearInput.inputMode = 'numeric';
  const { wrap: yearWrap, say: sayYear } = fieldOf('imu-anno', TEXT.year, yearInput, {
    required: true,
  });

  // Under apartment and year: what the IMU of that pair holds now, or an empty one.
  const body = el('div', 'imu-body');
  // One select for every refill: a rebuilt node would lose the focus that is moving to it.
  const group = selectField('imu-gruppo', TEXT.paidWith, [], '', { info: TEXT.paidWithHelp });
  let total: Field<Cents | undefined>;
  let rates: { amount: Field<Cents | undefined>; due: Field<ISODate | undefined> }[] = [];
  const rateList = el('div', 'imu-rates');
  const rateOf = (index: number, now?: ImuYearView['rates'][number]) => {
    const n = String(index + 1);
    const amount = amountField(`imu-rata-${n}-importo`, false, now?.expected, {
      label: TEXT.rateAmount(n),
    });
    const due = dueField(`imu-rata-${n}-scadenza`, TEXT.rateDue(n), now?.dueDate);
    const line = el('div', 'imu-rate');
    line.append(amount.wrap, due.wrap);
    rateList.append(line);
    rates.push({ amount, due });
  };
  // Built once: the live line stays in the page, so who listens is told when the rates change.
  const count = el('p', 'field-help');
  count.setAttribute('aria-live', 'polite');
  const totalSlot = el('div');
  const add = el('button', 'btn btn-small btn-secondary', TEXT.addRate);
  add.type = 'button';
  const remove = el('button', 'btn btn-small btn-secondary', TEXT.removeRate);
  remove.type = 'button';
  const buttons = el('div', 'imu-count');
  buttons.append(add, remove);
  body.append(group.wrap, rateList, count, buttons, totalSlot);
  // The other apartments with the IMU of the year shown, by the group of their F24.
  let others = new Map<string, ImuYearView[]>();
  // One F24 pays the same rate of every apartment of its group: as many rates as theirs.
  const lock = (): void => {
    const theirs = others.get(group.node.value)?.[0]?.rates.length;
    if (theirs !== undefined) {
      while (rates.length > theirs) {
        rates.pop();
        rateList.lastElementChild?.remove();
      }
      while (rates.length < theirs) rateOf(rates.length);
    }
    buttons.hidden = theirs !== undefined;
    remove.disabled = rates.length < 2;
    count.textContent = TEXT.rates(theirs ?? rates.length, theirs !== undefined);
  };
  group.node.addEventListener('change', lock);
  add.addEventListener('click', () => {
    rateOf(rates.length);
    lock();
  });
  remove.addEventListener('click', () => {
    const focused = document.activeElement === remove;
    rates.pop();
    rateList.lastElementChild?.remove();
    lock();
    // The button turns itself off at one rate: the focus goes to the one that stays.
    if (remove.disabled && focused) add.focus();
  });
  // #56: what a save would move in a rate with its F24; the fields it was said for.
  const effects = el('ul', 'imu-effects');
  effects.setAttribute('aria-live', 'polite');
  effects.hidden = true;
  let warned: string | undefined;
  // The record whose rates and total the fields show; `null` before the first fill.
  let shown: ImuYearView | undefined | null = null;
  let take: HTMLButtonElement | null = null;
  const fill = (): void => {
    const year = yearInput.value.trim();
    if (take !== null) take.hidden = true;
    // A year half typed shows nothing new: what is in the fields stays («Salva» is stopped).
    if (shown !== null && !/^\d{4}$/.test(year)) return;
    const mine = state.imuYears.filter((y) => y.apartmentId === flat.node.value);
    const record = mine.find((y) => y.year === year);
    others = new Map();
    for (const y of state.imuYears) {
      if (y.year !== year || y.apartmentId === flat.node.value) continue;
      others.set(y.group, [...(others.get(y.group) ?? []), y]);
    }
    // The group the apartment has: of that year, else of its latest year before, else its own.
    const own =
      record?.group ??
      mine.filter((y) => y.year < year).sort((a, b) => (a.year < b.year ? 1 : -1))[0]?.group ??
      flat.node.value;
    const label = (key: string): string => {
      // An apartment that left the list is still in the F24; several of them are said once.
      const names = (others.get(key) ?? []).map((y) => nameOf.get(y.apartmentId));
      const known = names.flatMap((name) => name ?? []);
      const gone = names.length - known.length;
      const with_ = [...known, ...(gone === 0 ? [] : [TEXT.gone(gone)])];
      return with_.length === 0 ? TEXT.ownF24 : TEXT.sameF24(list(with_));
    };
    // The way out of a shared F24: a group of its own, unless another apartment holds that name.
    const alone = others.has(own) && !others.has(flat.node.value) ? [flat.node.value] : [];
    const keys = [own, ...alone, ...[...others.keys()].filter((key) => key !== own)];
    // The choice made stays while the fields show the same IMU and it is still a choice.
    const chosen =
      shown !== null && record === shown && keys.includes(group.node.value)
        ? group.node.value
        : own;
    group.node.replaceChildren(
      ...keys.map((key) => {
        const option = el('option', '', label(key));
        option.value = key;
        return option;
      }),
    );
    group.node.value = chosen;
    // What was typed for a pair without an IMU stays when the pair changes to another without:
    // a year corrected before «Salva» must not save empty rates unseen. Only a group with
    // another number of rates changes them (`lock`), and the line of the rates says so.
    if (shown === null || record !== shown) {
      total = amountField('imu-totale', false, record?.annualTotal, {
        label: TEXT.yearTotal,
        help: TEXT.yearTotalHelp,
        info: TEXT.yearTotalInfo,
      });
      totalSlot.replaceChildren(total.wrap);
      rates = [];
      rateList.replaceChildren();
      (record?.rates ?? [{}]).forEach((rate, index) => rateOf(index, rate));
      shown = record;
    }
    // Only an IMU that is there, and shown, can be taken away.
    if (take !== null) take.hidden = record === undefined;
    lock();
  };
  flat.node.addEventListener('change', fill);
  yearInput.addEventListener('change', fill);

  const panel = formPanel({
    title: adding === undefined ? TEXT.imuOfYear : TEXT.addItem,
    // What it overwrites and what cannot be undone stay in sight (R542).
    intro: TEXT.imuIntro,
    // The second: the limit of the undo (R543).
    about: TEXT.imuAbout,
    fields: [...(adding === undefined ? [] : [kind.wrap]), flat.wrap, yearWrap, body, effects],
    remove: {
      label: TEXT.removeImu,
      run: () =>
        shown == null ||
        shown.apartmentId !== flat.node.value ||
        shown.year !== yearInput.value.trim()
          ? Promise.resolve({ ok: false, text: TEXT.noImuYet })
          : state.actions.remove('imuYear', shown.id),
    },
    submit: TEXT.save,
    run: () => {
      // Every field is read: each says what is wrong with it.
      const year = readYear();
      const read = rates.map((r) => ({ expected: r.amount.read(), dueDate: r.due.read() }));
      const annualTotal = total.read();
      if (
        year === null ||
        annualTotal === null ||
        read.some((r) => r.expected === null || r.dueDate === null)
      ) {
        return undefined;
      }
      const isNew = !state.imuYears.some(
        (y) => y.apartmentId === flat.node.value && y.year === year,
      );
      const fields: ImuYearFields = {
        apartmentId: flat.node.value,
        apartment: nameOf.get(flat.node.value) ?? '',
        year,
        group: group.node.value,
        ...(annualTotal === undefined ? {} : { annualTotal }),
        rates: read.map((r) => ({
          ...(r.expected === undefined || r.expected === null ? {} : { expected: r.expected }),
          ...(r.dueDate === undefined || r.dueDate === null ? {} : { dueDate: r.dueDate }),
        })),
      };
      const send = (): Promise<ActionOutcome> => {
        const write = state.actions.imu(fields);
        // New rates are not paid: the list goes where they show.
        return isNew ? showNew(state, write) : write;
      };
      const { imuEffects } = state.actions;
      const key = JSON.stringify(fields);
      if (imuEffects === undefined || warned === key) return send();
      // #56: a rate with its F24 that this save moves is said first; the second press writes.
      return imuEffects(fields).then((lines) => {
        effects.replaceChildren(...lines.map((line) => el('li', '', line)));
        effects.hidden = lines.length === 0;
        const submitButton = panel.querySelector<HTMLButtonElement>('button[type="submit"]');
        if (submitButton !== null) {
          submitButton.textContent = lines.length === 0 ? TEXT.save : TEXT.saveAnyway;
        }
        if (lines.length === 0) return send();
        warned = key;
        return undefined;
      });
    },
    actions: state.actions,
    onClose,
  });
  // An edit after the warning takes it back: the next press asks again.
  panel.addEventListener('input', () => {
    if (warned === undefined) return;
    warned = undefined;
    effects.hidden = true;
    const submitButton = panel.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submitButton !== null) submitButton.textContent = TEXT.save;
  });
  take = panel.querySelector('.form-remove');
  fill();
  return panel;
};

/**
 * «Aggiungi voce» (R573): one button for every type. The type chosen shows its own form in place
 * of the other, with the apartment chosen so far; the keyboard stays on the type.
 */
const addPanel: PanelOf = (state, _row, onClose) => {
  const show = (kind: AddKind, apartmentId?: string): HTMLElement => {
    const panel = (kind === 'imu' ? imuPanel : itemPanel)(state, undefined, onClose, {
      kind,
      ...(apartmentId === undefined ? {} : { apartmentId }),
      onKind: (next, flat) => {
        const other = show(next, flat);
        panel.replaceWith(other);
        other.querySelector<HTMLElement>('#voce-tipo')?.focus();
      },
    });
    return panel;
  };
  return show('registro');
};

const amountPanel: PanelOf = (state, row, onClose) => {
  if (row === undefined) throw new Error('no item');
  const amount = amountField('voce-importo', true, row.expected);
  return formPanel({
    title: TEXT.amountOf(payableTitle(row)),
    intro: `${where(row)}.`,
    about: [TEXT.amountAbout],
    fields: [amount.wrap],
    submit: TEXT.saveAmount,
    run: () => {
      const expected = amount.read();
      return expected === null || expected === undefined
        ? undefined
        : state.actions.amount(row.id, expected);
    },
    actions: state.actions,
    onClose,
  });
};

const paidPanel: PanelOf = (state, row, onClose) => {
  if (row === undefined) throw new Error('no item');
  const on = paidDateField('voce-data', row.dueDate, state.today);
  const note = paidNoteField('voce-nota');
  return formPanel({
    title: TEXT.markPaidOf(payableTitle(row)),
    intro: `${where(row)}.`,
    fields: [on.wrap, note.wrap],
    submit: TEXT.markPaid,
    run: () => {
      const [date, text] = [on.read(), note.read()];
      if (date === null || text === null) return undefined;
      return text === undefined
        ? state.actions.paid(row.id, date)
        : state.actions.paid(row.id, date, text);
    },
    actions: state.actions,
    onClose,
  });
};

const repeatPanel: PanelOf = (state, row, onClose) => {
  if (row === undefined) throw new Error('no item');
  // Empty: no date, amount or year is taken from the item before (the core computes none).
  const due = dateField('voce-scadenza', TEXT.dueDate, '');
  const amount = amountField('voce-importo', false);
  const year = yearField('voce-anno');
  return formPanel({
    title: TEXT.repeatOf(payableTitle(row)),
    intro: `${where(row)}.`,
    about: [TEXT.repeatAbout],
    fields: [due.wrap, amount.wrap, year.wrap],
    submit: TEXT.repeat,
    run: () => {
      const [dueDate, expected, taxYear] = [due.read(), amount.read(), year.read()];
      if (dueDate === null || expected === null || taxYear === null) return undefined;
      return showNew(
        state,
        state.actions.repeat(row.id, {
          dueDate,
          ...(expected === undefined ? {} : { expected }),
          ...(taxYear === undefined ? {} : { taxYear }),
        }),
      );
    },
    actions: state.actions,
    onClose,
  });
};

// --- The list --------------------------------------------------------------------------------

function rowOf(row: PayableRow, open: Open, f24s: readonly F24View[]): HTMLElement {
  const tr = el('tr');
  const what = el('td');
  const cell = el('span', 'bill-cell');
  const text = el('span', 'bill-text');
  const [, category, tile] = KINDS[row.kind];
  const title = payableTitle(row);
  text.append(
    el('span', 'list-title-plain', title),
    el(
      'span',
      'list-detail',
      [
        // The item of an apartment taken out of the group still says whose it was not.
        row.apartments.length === 0 ? TEXT.goneApartment : list(row.apartments),
        // No gender in the data: «a nome di», not «intestataria».
        row.taxpayers.length === 0 ? '' : TEXT.inNameOf(list(row.taxpayers)),
        row.shared ? TEXT.sharedNotice : '',
      ]
        .filter((part) => part !== '')
        .join(' · '),
    ),
  );
  // R607: the note of the payment under the name, as a bill paid by hand («Bollette»).
  if (row.paidNote !== undefined) {
    text.append(el('span', 'list-detail bill-hand-note', row.paidNote));
  }
  cell.append(categoryTile(category, tile), text);
  what.append(cell);
  const due = el('td', 'due');
  due.append(row.dueDate === undefined ? dash(TEXT.noDueDate) : day(row.dueDate));
  const amount = el('td', 'num');
  // An amount that is not there shows «—», never a zero.
  amount.append(
    row.expected === undefined
      ? dash(TEXT.noAmount)
      : el('span', 'amount', formatEuro(row.expected).replace(/ /g, ' ')),
  );
  const state = el('td', 'state');
  state.append(signOf(payableSign(row)));

  // Only an item typed by hand is written (plan 44): the others come from their own records.
  const unpaid = row.edit !== undefined && row.state !== 'pagata';
  // The core saves an item only in an apartment of the group: one left without is still paid
  // and repeated, not changed.
  const here = row.apartments.length > 0;
  // Two items of the same kind and year differ by their apartment, or by their day.
  const name = [title, where(row), row.dueDate === undefined ? '' : TEXT.due(day(row.dueDate))]
    .filter((part) => part !== '')
    .join(', ');
  const ask = (label: string, panelOf: PanelOf, icon?: IconKind): HTMLElement => {
    if (icon !== undefined) {
      // An action with a clear icon (R601; «Segna pagata» is the € of «Bollette», R605).
      const host = iconAction(icon, `${label}: ${name}`, () => {
        const opener = host.querySelector('button');
        if (opener !== null) open(panelOf, row, opener);
      });
      return host;
    }
    const button = el('button', 'btn-link row-action', label);
    button.type = 'button';
    button.setAttribute('aria-label', `${label}: ${name}`);
    button.addEventListener('click', () => open(panelOf, row, button));
    return button;
  };
  const payment = el('td', 'payment');
  const said = paymentText(row);
  // In the cell the one action the sign asks for; the others in the menu, none twice (REGOLE
  // «Tabelle»).
  const inCell: MenuItem | undefined = !unpaid
    ? undefined
    : row.expected === undefined && here
      ? [TEXT.enterAmount, amountPanel]
      : row.state === 'in-ritardo' || row.state === 'in-scadenza'
        ? [TEXT.markPaid, paidPanel, 'markPaid']
        : undefined;
  if (inCell !== undefined) payment.append(ask(...inCell));
  else payment.append(said === '' ? dash(TEXT.noPayment) : said);

  const more = el('td', 'more');
  if (row.edit !== undefined) {
    const items: MenuItem[] = [];
    if (unpaid && inCell?.[1] !== paidPanel) items.push([TEXT.markPaid, paidPanel, 'markPaid']);
    // «Modifica» with its pencil, as everywhere (owner rule, R601, R603).
    if (here) items.push([TEXT.edit, itemPanel, 'edit']);
    if (row.edit.repeatable) items.push([TEXT.repeat, repeatPanel]);
    if (items.length > 0) more.append(rowMenu(name, items.map(menuItem(open, row))));
  } else if (row.imu !== undefined && here) {
    const items: MenuItem[] = [];
    // Those two checks are of a rate that has its F24, with an amount that does not prove it paid.
    const taken =
      row.state === 'pagata' || row.check === 'da-riconciliare' || row.check === 'importo-mancante';
    if (!taken && f24sOf(f24s, row).length > 0) {
      items.push([TEXT.assignF24, f24Panel]);
    }
    // Also on a paid rate: a wrong expected amount is corrected here.
    items.push([TEXT.editImu, imuPanel, 'edit']);
    more.append(rowMenu(name, items.map(menuItem(open, row))));
  }
  tr.append(what, due, amount, state, payment, more);
  return tr;
}

/** An item of the «⋯» of a row: its words, its panel, and the icon of its action if any. */
type MenuItem = readonly [string, PanelOf, IconKind?];
const menuItem =
  (open: Open, row: PayableRow) =>
  ([label, panelOf, icon]: MenuItem) => {
    const run = (opener: HTMLElement): void => open(panelOf, row, opener);
    return icon === undefined ? ([label, run] as const) : ([label, run, icon] as const);
  };

const FILTERS: readonly [PayablesView['filter'], string][] = [
  ['todo', TEXT.filters.todo],
  ['paid', TEXT.filters.paid],
  ['all', TEXT.filters.all],
];
function listOf(
  state: Ready,
  open: Open,
  kindSelect: (kind: string, onChange: (kind: string) => void) => HTMLElement,
) {
  const all = state.rows;
  let { filter, kind } = state.view ?? { filter: 'todo', kind: '' };
  // A kind kept from before that a write took away: forgotten, not waiting to come back.
  if (kind !== '' && !all.some((r) => r.kind === kind)) {
    kind = '';
    state.onView?.({ filter, kind });
  }
  const body = el('tbody');
  const shown = el('span', 'muted', '');
  shown.setAttribute('aria-live', 'polite');
  const empty = el('p', 'muted');
  const wrap = el('div', 'table-wrap');
  const chips = new Map<PayablesView['filter'], HTMLButtonElement>();
  const draw = (): void => {
    const rows = all.filter(
      (r) =>
        (kind === '' || r.kind === kind) &&
        (filter === 'all' || (filter === 'paid') === (r.state === 'pagata')),
    );
    // What was paid, the latest first; the rest in the order of the core (by due date).
    if (filter === 'paid') {
      rows.sort((a, b) => (b.paidOn ?? '').localeCompare(a.paidOn ?? ''));
    }
    body.replaceChildren(...rows.map((row) => rowOf(row, open, state.f24s)));
    shown.textContent = voci(rows.length);
    wrap.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    empty.textContent = filter === 'todo' && kind === '' ? TEXT.nothingToDo : TEXT.noneFiltered;
    for (const [value, chip] of chips) chip.setAttribute('aria-pressed', String(value === filter));
  };
  const choose = (): void => {
    state.onView?.({ filter, kind });
    draw();
  };

  const filters = el('div', 'payables-filters');
  const group = el('div', 'payables-states');
  group.setAttribute('role', 'group');
  const groupName = el('span', 'muted', TEXT.state);
  groupName.id = 'payables-stato';
  group.setAttribute('aria-labelledby', groupName.id);
  group.append(groupName);
  for (const [value, label] of FILTERS) {
    const chip = el('button', 'chip-toggle', label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      filter = value;
      choose();
    });
    chips.set(value, chip);
    group.append(chip);
  }
  // The two filters of the list together, with the list (as in «Bollette»).
  filters.append(
    group,
    kindSelect(kind, (value) => {
      kind = value;
      choose();
    }),
    shown,
  );

  const more = th('', 'more');
  more.append(el('span', 'visually-hidden', TEXT.actions));
  const head = el('tr');
  head.append(
    th(TEXT.item),
    th(TEXT.dueDate),
    th(TEXT.amount, 'num'),
    legendHeader(TEXT.state, 'payables-legend', legendOf(Object.values(SIGNS))),
    th(TEXT.payment, 'payment'),
    more,
  );
  const thead = el('thead');
  thead.append(head);
  const table = el('table', 'table payables-table');
  table.append(thead, body);
  wrap.append(table);
  draw();
  return [filters, wrap, empty];
}

/** Takes away the panel under a row in `scope` and the mark of its row (choice 11, R603). */
export function closeUnderRow(scope: ParentNode): void {
  for (const old of scope.querySelectorAll('tr.effect-row')) old.remove();
  for (const line of scope.querySelectorAll('tr.current')) {
    line.classList.remove('current');
    line.removeAttribute('aria-current');
  }
}

/**
 * Choice 11 (R603): the panel of a row in a row of its own right under the row of `opener`, as in
 * «Movimenti», which is marked as the current one; one at a time in its table. Outside a table row
 * it goes nowhere: the caller decides.
 */
export function underRow(opener: HTMLElement, panel: HTMLElement): boolean {
  const tr = opener.closest('tr');
  const body = tr?.parentElement;
  if (tr == null || body == null) return false;
  closeUnderRow(body);
  tr.classList.add('current');
  tr.setAttribute('aria-current', 'true');
  const holder = el('tr', 'effect-row');
  const cell = el('td');
  cell.colSpan = tr.children.length;
  cell.append(panel);
  holder.append(cell);
  tr.after(holder);
  return true;
}

/** Draws the page into `outlet`, replacing what was there. */
export function renderPayables(outlet: HTMLElement, state: PayablesState): void {
  outlet.classList.add('payables');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  const heading = el('h1', '', TEXT.title);
  heading.tabIndex = -1;
  text.append(withInfo(heading, 'scadenze-info', TEXT.info));
  head.append(text);

  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', TEXT.loading);
    status.setAttribute('role', 'status');
    outlet.replaceChildren(head, status, placeholder('placeholder-table'));
    return;
  }
  if (state.kind === 'error') {
    outlet.replaceChildren(head, failure(state));
    return;
  }
  const { rows } = state;
  // One panel at a time: «Aggiungi voce» above the table, the panel of a row right under it
  // (choice 11, R603); closing it gives the keyboard back to what opened it.
  const slot = el('div', 'payables-slot');
  const open: Open = (panelOf, row, opener) => {
    const shut = (): void => {
      slot.replaceChildren();
      closeUnderRow(outlet);
    };
    shut();
    const panel = panelOf(state, row, () => {
      shut();
      // A row may be gone with a change of filter.
      (opener.isConnected ? opener : heading).focus();
    });
    if (row === undefined || !underRow(opener, panel)) slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const tools = el('div', 'payables-tools');
  head.append(tools);
  const parts: HTMLElement[] = [];
  if (rows.length === 0) {
    // Choice 25 (R603): a page with nothing is Robin asleep, as «Da rivedere».
    parts.push(robinBox('sleep', el('p', 'muted', TEXT.none(state.apartments.length > 0))));
  } else {
    // Only the kinds that are there, in the order of the menu.
    const kinds = (Object.keys(KINDS) as PayableItemKind[]).filter((k) =>
      rows.some((r) => r.kind === k),
    );
    parts.push(
      ...listOf(state, open, (kind, onChange) => {
        const pill = select(
          TEXT.type,
          [['', TEXT.allTypes], ...kinds.map((k): [string, string] => [k, KINDS[k][0]])],
          onChange,
        );
        const node = pill.querySelector('select');
        if (node !== null) node.value = kind;
        return pill;
      }),
    );
  }
  // An item belongs to an apartment: without one there is nothing to add.
  if (state.apartments.length > 0) {
    const add = el('button', 'btn btn-primary', TEXT.addItem);
    add.type = 'button';
    add.addEventListener('click', () => open(addPanel, undefined, add));
    tools.append(add);
  }
  outlet.replaceChildren(head, slot, ...parts);
  if (state.focusTitle === true) heading.focus();
}
