/**
 * «Scadenze e pagamenti» (Figma 15, plans 43 and 44): the owner's payables of every apartment in
 * one list, with a filter by state and one by kind. A view over `payableRows`: it formats, the
 * state of each item is the core's. The items typed by hand are added, changed, marked paid and
 * repeated from here, each in the house panel («Segna un saldo», settlement.ts).
 */
import { formatEuro } from '@bollette/core';
import type { Cents, ISODate, PayableItemKind, PayableKind } from '@bollette/core';
import { legendHeader } from './apartments';
import { categoryTile, select, voci } from './bills';
import { dash, failure, placeholder } from './home';
import type { HomeState } from './home';
import { AGAIN, ownVoice } from './payables-data';
import type { PayableFields, PayableRow } from './payables-data';
import { parseAmount, parseDate, screenDate } from './review-model';
import type { ActionOutcome } from './settlement-data';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { day, el, list } from './view-util';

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
  paid: (id: string, on: ISODate) => Promise<ActionOutcome>;
  repeat: (
    id: string,
    next: { dueDate: ISODate; expected?: Cents; taxYear?: number },
  ) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  /** Reads the page again after a write. */
  reload: () => void;
}

type Ready = {
  kind: 'ready';
  rows: readonly PayableRow[];
  /** The apartments of the group, for the panel of an item. */
  apartments: readonly { id: string; name: string }[];
  today: ISODate;
  actions: PayableActions;
  view?: PayablesView;
  onView?: (view: PayablesView) => void;
  /** After a write: the keyboard goes back to the title of the page. */
  focusTitle?: boolean;
};
export type PayablesState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

/** The word of each kind, and its category (word and tile of bills.css), in the order of the menu. */
const KINDS: Record<PayableItemKind, [string, string, string]> = {
  imu: ['IMU', 'Imposte', 'taxes'],
  condominio: ['Condominio', 'Condominio', 'condominium'],
  tari: ['TARI', 'TARI', 'tari'],
  registro: ['Imposta di registro', 'Imposte', 'taxes'],
  bollo: ['Imposta di bollo', 'Imposte', 'taxes'],
  cedolare: ['Cedolare secca', 'Imposte', 'taxes'],
  f24: ['F24', 'Imposte', 'taxes'],
  altro: ['Altra voce', 'Altro', 'other'],
};
/** The kinds typed by hand, in the order of the panel. */
const HAND_KINDS: readonly PayableKind[] = ['registro', 'bollo', 'cedolare', 'f24', 'altro'];

/** The signs of the legend, in its order. One shape, one meaning (signs.ts). */
const SIGNS = {
  paid: ['ok', 'Pagata'],
  late: ['late', 'In ritardo'],
  different: ['partial', 'Importo diverso'],
  reconcile: ['partial', 'Da riconciliare'],
  due: ['todo', 'In scadenza'],
  amount: ['todo', 'Importo da inserire'],
  planned: ['soon', 'Programmata'],
} as const satisfies Record<string, Signed>;

/** «IMU · rata 2/2 2026», «TARI · avviso 1/3 2026», «Cedolare secca 2026»: as in «Bollette». */
export function payableTitle(row: PayableRow): string {
  const [word] = KINDS[row.kind];
  if (row.rate !== undefined) {
    const { index, count, label } = row.rate;
    return `${word} · ${row.kind === 'tari' ? 'avviso' : 'rata'} ${String(index)}/${String(count)} ${label}`;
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
    return row.paidOn === undefined ? 'pagata' : `pagata il ${day(row.paidOn)}`;
  }
  if (row.check === 'importo-diverso') return 'addebito di importo diverso';
  if (row.check === 'da-riconciliare') return "F24 diverso dall'atteso";
  if (row.check === 'importo-mancante') return "F24 trovato, manca l'importo atteso";
  // No statement can cover a day still to come: said only once the item is late.
  return row.check === 'periodo-senza-estratto' && row.state === 'in-ritardo'
    ? 'nessun estratto copre la scadenza'
    : '';
}

// --- The panels (plan 44); the fields and the panel are also those of «Saldo tra conti» --------

/** A field of a panel: its box, and what was typed (`null`: not valid, said under the field). */
export interface Field<T> {
  wrap: HTMLElement;
  read: () => T | null;
}

/** Label, control, help and error of a field, tied together for a screen reader. */
function fieldOf(
  id: string,
  label: string,
  control: HTMLInputElement | HTMLSelectElement,
  options: { required?: boolean; help?: string } = {},
): { wrap: HTMLElement; say: (error: string) => boolean } {
  control.id = id;
  control.classList.add('field-input');
  const wrap = el('div', 'field');
  const name = el('label', 'field-label', options.required === true ? `${label} *` : label);
  name.htmlFor = id;
  if (options.required === true) control.setAttribute('aria-required', 'true');
  const error = el('p', 'field-error');
  error.id = `${id}-errore`;
  error.setAttribute('role', 'alert');
  wrap.append(name, control);
  if (options.help !== undefined) {
    const help = el('p', 'field-help', options.help);
    help.id = `${id}-aiuto`;
    wrap.append(help);
  }
  control.setAttribute(
    'aria-describedby',
    options.help === undefined ? error.id : `${id}-aiuto ${error.id}`,
  );
  wrap.append(error);
  return {
    wrap,
    // Says what is wrong (nothing: all good) and tells whether the field is good.
    say: (text) => {
      error.textContent = text;
      if (text === '') control.removeAttribute('aria-invalid');
      else control.setAttribute('aria-invalid', 'true');
      return text === '';
    },
  };
}

function textInput(value: string, read: () => unknown): HTMLInputElement {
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
): Field<ISODate> {
  const read = (): ISODate | null => {
    const iso = parseDate(input.value);
    const late = iso !== undefined && notAfter !== undefined && iso > notAfter;
    return say(
      iso === undefined
        ? 'Scrivi una data come 24/11/2026.'
        : late
          ? 'La data non può essere dopo oggi.'
          : '',
    )
      ? (iso as ISODate)
      : null;
  };
  const input = textInput(value, read);
  input.placeholder = 'gg/mm/aaaa';
  const { wrap, say } = fieldOf(id, label, input, { required: true });
  return { wrap, read };
}

export function amountField(
  id: string,
  required: boolean,
  value?: Cents,
  /** Another label and help; `zero`: nothing is an amount too (an estimate, plan 50). */
  more: { label?: string; help?: string; zero?: boolean } = {},
): Field<Cents | undefined> {
  const read = (): Cents | undefined | null => {
    const text = input.value.trim();
    if (text === '' && !required) return say('') ? undefined : null;
    const cents = parseAmount(text);
    const bad = cents === undefined || (more.zero === true ? cents < 0 : cents <= 0);
    return say(
      !bad
        ? ''
        : more.zero === true
          ? 'Scrivi un importo, come 67,00; anche 0,00.'
          : 'Scrivi un importo maggiore di zero, come 67,00.',
    )
      ? (cents as Cents)
      : null;
  };
  const input = textInput(value === undefined ? '' : formatEuro(value).replace(/[€\s]/g, ''), read);
  input.inputMode = 'decimal';
  const { wrap, say } = fieldOf(id, more.label ?? 'Importo', input, {
    required,
    help: more.help ?? (required ? 'In euro, come 67,00.' : 'Facoltativo: puoi inserirlo dopo.'),
  });
  return { wrap, read };
}

/** A required line of text (a note). */
export function textField(id: string, label: string, help: string): Field<string> {
  const read = (): string | null => {
    const text = input.value.trim();
    return say(text === '' ? 'Scrivi una nota.' : '') ? text : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf(id, label, input, { required: true, help });
  return { wrap, read };
}

function yearField(id: string, value?: number): Field<number | undefined> {
  const read = (): number | undefined | null => {
    const text = input.value.trim();
    if (text === '') return say('') ? undefined : null;
    return say(/^\d{4}$/.test(text) ? '' : 'Scrivi un anno di quattro cifre, come 2026.')
      ? Number(text)
      : null;
  };
  const input = textInput(value === undefined ? '' : String(value), read);
  input.inputMode = 'numeric';
  const { wrap, say } = fieldOf(id, 'Anno di riferimento', input, {
    help: 'Facoltativo: l’anno a cui si riferisce, come 2026.',
  });
  return { wrap, read };
}

export function selectField(
  id: string,
  label: string,
  options: readonly (readonly [string, string])[],
  value: string,
  more: { required?: boolean; help?: string } = {},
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

/** The house panel: a title, «×», the fields, «Annulla» and the write. Esc closes it. */
export function formPanel(input: {
  title: string;
  intro: string;
  fields: readonly HTMLElement[];
  submit: string;
  /** The write, or `undefined` when a field stops it (the field has said why). */
  run: () => Promise<ActionOutcome> | undefined;
  actions: Pick<PayableActions, 'toast' | 'reload'>;
  onClose: () => void;
  /** No field is required: no line about «*». */
  allOptional?: boolean;
}): HTMLElement {
  const panel = el('section', 'card settle-panel payable-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'voce-titolo');
  const title = el('h2', '', input.title);
  title.id = 'voce-titolo';
  title.tabIndex = -1;
  const close = el('button', 'icon-button', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Chiudi');
  close.addEventListener('click', input.onClose);
  const top = el('div', 'settle-head');
  top.append(title, close);
  const cancel = el('button', 'btn btn-secondary', 'Annulla');
  cancel.type = 'button';
  cancel.addEventListener('click', input.onClose);
  const confirm = el('button', 'btn btn-primary', input.submit);
  confirm.type = 'submit';
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  const form = el('form', 'review-form');
  form.noValidate = true;
  // The line about «*» with a required field only (REGOLE «Campi»).
  form.append(...input.fields);
  if (input.allOptional !== true) form.append(el('p', 'field-help', '* Campo obbligatorio'));
  form.append(buttons);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const write = input.run();
    if (write === undefined) {
      form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
      return;
    }
    confirm.disabled = cancel.disabled = true;
    void write.then(
      (outcome) => {
        input.actions.toast(outcome.text);
        if (outcome.ok) input.actions.reload();
        else confirm.disabled = cancel.disabled = false;
      },
      () => {
        confirm.disabled = cancel.disabled = false;
        input.actions.toast(AGAIN);
      },
    );
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') input.onClose();
  });
  panel.append(top, el('p', 'field-help', input.intro), form);
  return panel;
}

/** A panel of an item; without a row, the one of a new item. */
type PanelOf = (state: Ready, row: PayableRow | undefined, onClose: () => void) => HTMLElement;
type Open = (panelOf: PanelOf, row: PayableRow | undefined, opener: HTMLElement) => void;

/** A new item is not paid: the list goes where it shows, whatever was filtered before. */
const showNew = (state: Ready, write: Promise<ActionOutcome>): Promise<ActionOutcome> =>
  write.then((outcome) => {
    if (outcome.ok) state.onView?.({ filter: 'todo', kind: '' });
    return outcome;
  });

/** Whose the item is, for the first line of its panel. */
const where = (row: PayableRow): string =>
  row.apartments.length === 0 ? 'Appartamento non più nel gruppo' : list(row.apartments);

/** «Aggiungi voce» and «Modifica»: every field, because a change sends them all. */
const itemPanel: PanelOf = (state, row, onClose) => {
  const { actions } = state;
  const now = row?.edit;
  const flat = selectField(
    'voce-appartamento',
    'Appartamento',
    state.apartments.map((a) => [a.id, a.name] as const),
    now?.apartmentId ?? state.apartments[0]?.id ?? '',
    { required: true },
  );
  const kind = selectField(
    'voce-tipo',
    'Tipo',
    HAND_KINDS.map((k) => [k, KINDS[k][0]] as const),
    now?.kind ?? 'registro',
    { required: true },
  );
  const due = dateField(
    'voce-scadenza',
    'Scadenza',
    row?.dueDate === undefined ? '' : screenDate(row.dueDate),
  );
  const amount = amountField('voce-importo', false, row?.expected);
  const year = yearField('voce-anno', row?.taxYear);
  const voice = selectField(
    'voce-tasse',
    'Voce nella tabella delle tasse',
    [
      ['', 'Nessuna'],
      ['cedolare', 'Cedolare secca'],
      ['registro', 'Imposta di registro'],
    ],
    now?.taxVoice ?? '',
    { help: 'Facoltativa: dove contarla in «Tasse e stime».' },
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
  const repeatLabel = el('label', '', 'Si ripete ogni anno');
  repeatLabel.htmlFor = repeat.id;
  const repeatRow = el('div', 'check-row');
  repeatRow.append(repeat, repeatLabel);
  const repeatHelp = el(
    'p',
    'field-help',
    'Robin non crea da solo la voce dell’anno dopo: la aggiungi tu con «Ripeti».',
  );
  repeatHelp.id = 'voce-ripete-aiuto';
  repeat.setAttribute('aria-describedby', repeatHelp.id);
  const repeatWrap = el('div', 'field');
  repeatWrap.append(repeatRow, repeatHelp);
  return formPanel({
    title: row === undefined ? 'Aggiungi voce' : `Modifica · ${payableTitle(row)}`,
    intro:
      'Una voce scritta a mano: registro, bollo, cedolare, F24 o altro. IMU, condominio e TARI arrivano dai loro documenti.',
    fields: [flat.wrap, kind.wrap, due.wrap, amount.wrap, year.wrap, voice.wrap, repeatWrap],
    submit: row === undefined ? 'Aggiungi voce' : 'Salva',
    run: () => {
      // Every field is read: each says what is wrong with it.
      const [dueDate, expected, taxYear] = [due.read(), amount.read(), year.read()];
      if (dueDate === null || expected === null || taxYear === null) return undefined;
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

const amountPanel: PanelOf = (state, row, onClose) => {
  if (row === undefined) throw new Error('no item');
  const amount = amountField('voce-importo', true, row.expected);
  return formPanel({
    title: `Inserisci importo · ${payableTitle(row)}`,
    intro: `${where(row)}. L’importo atteso, come lo leggi sul documento.`,
    fields: [amount.wrap],
    submit: 'Salva importo',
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
  const on = dateField('voce-data', 'Data del pagamento', screenDate(state.today), state.today);
  return formPanel({
    title: `Segna pagata · ${payableTitle(row)}`,
    intro: `${where(row)}. Va nel registro delle modifiche: si annulla da Notifiche.`,
    fields: [on.wrap],
    submit: 'Segna pagata',
    run: () => {
      const date = on.read();
      return date === null ? undefined : state.actions.paid(row.id, date);
    },
    actions: state.actions,
    onClose,
  });
};

const repeatPanel: PanelOf = (state, row, onClose) => {
  if (row === undefined) throw new Error('no item');
  // Empty: no date, amount or year is taken from the item before (the core computes none).
  const due = dateField('voce-scadenza', 'Scadenza', '');
  const amount = amountField('voce-importo', false);
  const year = yearField('voce-anno');
  return formPanel({
    title: `Ripeti · ${payableTitle(row)}`,
    intro: `${where(row)}. La voce dell’anno dopo: Robin non calcola data né importo, li scrivi tu.`,
    fields: [due.wrap, amount.wrap, year.wrap],
    submit: 'Ripeti',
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

/**
 * The «⋯» of a row: a button and its list. The list is placed when it opens (fixed, as the
 * legend: the box of the table scrolls and would cut it) and closes on Esc, on a choice, when
 * the focus leaves and when anything scrolls.
 */
function rowMenu(
  name: string,
  items: readonly (readonly [string, (opener: HTMLElement) => void])[],
): HTMLElement {
  const host = el('span', 'row-menu');
  const button = el('button', 'icon-button row-menu-button', '⋯');
  button.type = 'button';
  button.setAttribute('aria-label', `Azioni: ${name}`);
  // An icon alone: its name also for who points at it (REGOLE «Pulsante icona»).
  button.title = 'Azioni';
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  const menu = el('div', 'row-menu-list');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', `Azioni: ${name}`);
  menu.hidden = true;
  const close = (): void => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    window.removeEventListener('scroll', close, true);
    window.removeEventListener('resize', close);
    // Never left on an item that is no longer shown.
    if (menu.contains(document.activeElement)) button.focus();
  };
  const open = (last = false): void => {
    const at = button.getBoundingClientRect();
    menu.hidden = false;
    // Under the button; above it when the window ends first.
    const height = document.documentElement.clientHeight;
    const below = at.bottom + 4 + menu.offsetHeight <= height;
    menu.style.top = below ? `${String(at.bottom + 4)}px` : '';
    menu.style.bottom = below ? '' : `${String(height - at.top + 4)}px`;
    menu.style.right = `${String(document.documentElement.clientWidth - at.right)}px`;
    button.setAttribute('aria-expanded', 'true');
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    [...menu.querySelectorAll('button')].at(last ? -1 : 0)?.focus();
  };
  button.addEventListener('click', () => {
    if (menu.hidden) open();
    else close();
  });
  for (const [label, run] of items) {
    const item = el('button', 'row-menu-item', label);
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    // Reached with the arrows, as a menu is: Tab leaves it.
    item.tabIndex = -1;
    item.addEventListener('click', () => {
      close();
      run(button);
    });
    menu.append(item);
  }
  // WebKit does not focus a button on a click: without this a press on an item or on «⋯» would
  // take the focus out of the menu, which closes it before the click arrives (and «⋯» would
  // open it again).
  host.addEventListener('mousedown', (event) => event.preventDefault());
  host.addEventListener('keydown', (event) => {
    const down = event.key === 'ArrowDown';
    if (event.key === 'Escape') close();
    else if (down || event.key === 'ArrowUp') {
      event.preventDefault();
      if (menu.hidden) {
        open(!down);
        return;
      }
      const all = [...menu.querySelectorAll('button')];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      // From «⋯» itself: the first going down, the last going up.
      const next = at === -1 ? (down ? 0 : -1) : (at + (down ? 1 : all.length - 1)) % all.length;
      all.at(next)?.focus();
    }
  });
  host.addEventListener('focusout', (event) => {
    if (!host.contains(event.relatedTarget as Node | null)) close();
  });
  host.append(button, menu);
  return host;
}

// --- The list --------------------------------------------------------------------------------

function rowOf(row: PayableRow, open: Open): HTMLElement {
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
        row.apartments.length === 0 ? 'appartamento non più nel gruppo' : list(row.apartments),
        // No gender in the data: «a nome di», not «intestataria».
        row.taxpayers.length === 0 ? '' : `a nome di ${list(row.taxpayers)}`,
        row.shared ? 'avviso comune' : '',
      ]
        .filter((part) => part !== '')
        .join(' · '),
    ),
  );
  cell.append(categoryTile(category, tile), text);
  what.append(cell);
  const due = el('td', 'due');
  due.append(row.dueDate === undefined ? dash('Senza scadenza') : day(row.dueDate));
  const amount = el('td', 'num');
  // An amount that is not there shows «—», never a zero.
  amount.append(
    row.expected === undefined
      ? dash('Senza importo')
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
  const name = [title, where(row), row.dueDate === undefined ? '' : `scadenza ${day(row.dueDate)}`]
    .filter((part) => part !== '')
    .join(', ');
  const ask = (label: string, panelOf: PanelOf): HTMLElement => {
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
  const inCell: [string, PanelOf] | undefined = !unpaid
    ? undefined
    : row.expected === undefined && here
      ? ['Inserisci importo', amountPanel]
      : row.state === 'in-ritardo' || row.state === 'in-scadenza'
        ? ['Segna pagata', paidPanel]
        : undefined;
  if (inCell !== undefined) payment.append(ask(...inCell));
  else payment.append(said === '' ? dash('Nessun pagamento') : said);

  const more = el('td', 'more');
  if (row.edit !== undefined) {
    const items: [string, PanelOf][] = [];
    if (unpaid && inCell?.[1] !== paidPanel) items.push(['Segna pagata', paidPanel]);
    if (here) items.push(['Modifica', itemPanel]);
    if (row.edit.repeatable) items.push(['Ripeti', repeatPanel]);
    if (items.length > 0)
      more.append(
        rowMenu(
          name,
          items.map(
            ([label, panelOf]) =>
              [label, (opener: HTMLElement) => open(panelOf, row, opener)] as const,
          ),
        ),
      );
  }
  tr.append(what, due, amount, state, payment, more);
  return tr;
}

const FILTERS: readonly [PayablesView['filter'], string][] = [
  ['todo', 'Da fare'],
  ['paid', 'Pagate'],
  ['all', 'Tutte'],
];
function listOf(
  state: Ready,
  open: Open,
  kindSelect: (kind: string, onChange: (kind: string) => void) => void,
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
    body.replaceChildren(...rows.map((row) => rowOf(row, open)));
    shown.textContent = voci(rows.length);
    wrap.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    empty.textContent =
      filter === 'todo' && kind === ''
        ? 'Niente da fare: tutte le voci sono pagate.'
        : 'Nessuna voce con questi filtri.';
    for (const [value, chip] of chips) chip.setAttribute('aria-pressed', String(value === filter));
  };
  const choose = (): void => {
    state.onView?.({ filter, kind });
    draw();
  };

  const filters = el('div', 'payables-filters');
  const group = el('div', 'payables-states');
  group.setAttribute('role', 'group');
  const groupName = el('span', 'muted', 'Stato');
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
  filters.append(group, shown);
  kindSelect(kind, (value) => {
    kind = value;
    choose();
  });

  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const more = th('', 'more');
  more.append(el('span', 'visually-hidden', 'Azioni'));
  const head = el('tr');
  head.append(
    th('Voce'),
    th('Scadenza'),
    th('Importo', 'num'),
    legendHeader('Stato', 'payables-legend', legendOf(Object.values(SIGNS))),
    th('Pagamento', 'payment'),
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

/** Draws the page into `outlet`, replacing what was there. */
export function renderPayables(outlet: HTMLElement, state: PayablesState): void {
  outlet.classList.add('payables');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  const heading = el('h1', '', 'Scadenze e pagamenti');
  heading.tabIndex = -1;
  text.append(
    heading,
    el(
      'p',
      'muted',
      'Imposte, rate e altre voci dei proprietari, per tutti gli appartamenti. Una voce risulta pagata quando il suo addebito è abbinato nell’estratto conto, o quando è segnata pagata a mano.',
    ),
  );
  head.append(text);

  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(head, status, placeholder('placeholder-table'));
    return;
  }
  if (state.kind === 'error') {
    outlet.replaceChildren(head, failure(state));
    return;
  }
  const { rows } = state;
  // One panel at a time, above the table; closing it gives the keyboard back to what opened it.
  const slot = el('div', 'payables-slot');
  const open: Open = (panelOf, row, opener) => {
    const panel = panelOf(state, row, () => {
      slot.replaceChildren();
      // A row may be gone with a change of filter.
      (opener.isConnected ? opener : heading).focus();
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const tools = el('div', 'payables-tools');
  head.append(tools);
  const parts: HTMLElement[] = [];
  if (rows.length === 0) {
    parts.push(
      el(
        'p',
        'muted',
        'Nessuna voce. Le rate di IMU, condominio e TARI compaiono qui quando sono registrate.',
      ),
    );
  } else {
    // Only the kinds that are there, in the order of the menu.
    const kinds = (Object.keys(KINDS) as PayableItemKind[]).filter((k) =>
      rows.some((r) => r.kind === k),
    );
    parts.push(
      ...listOf(state, open, (kind, onChange) => {
        const pill = select(
          'Tipo',
          [['', 'Tutti i tipi'], ...kinds.map((k): [string, string] => [k, KINDS[k][0]])],
          onChange,
        );
        const node = pill.querySelector('select');
        if (node !== null) node.value = kind;
        tools.append(pill);
      }),
    );
    const note = el('p', 'page-note');
    const glyph = el('span', 'icon icon-info');
    glyph.setAttribute('aria-hidden', 'true');
    note.append(
      glyph,
      "Robin non compila l'F24: tiene traccia delle scadenze e cerca il pagamento negli estratti conto. Se non lo trova, la voce resta in ritardo qui e sulla Home.",
    );
    parts.push(note);
  }
  // An item belongs to an apartment: without one there is nothing to add.
  if (state.apartments.length > 0) {
    const add = el('button', 'btn btn-primary', 'Aggiungi voce');
    add.type = 'button';
    add.addEventListener('click', () => open(itemPanel, undefined, add));
    tools.append(add);
  }
  outlet.replaceChildren(head, slot, ...parts);
  if (state.focusTitle === true) heading.focus();
}
