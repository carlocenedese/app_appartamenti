/**
 * The panel of «Aggiungi bolletta» and the action «Collega il PDF» in «Bollette» (plan 87, choice
 * 1 of user1, 8 December 2026), with the house fields of «Scadenze e pagamenti». The PDF is
 * picked only inside the app; writing is in bill-add-data.ts.
 */
import { told } from './toast';
import type { Toast } from './toast';
import type { BillsAdd } from './bills';
import type { ManualBill, PickedPdf } from './bill-add-data';
import type { BillRow } from './bills-data';
import {
  amountField,
  dateField,
  dueField,
  fieldOf,
  formPanel,
  selectField,
  textInput,
} from './payables';
import { CATEGORY_LABELS, PERIOD_ORDER, parseDate, screenDate } from './review-model';
import { billTitle } from './bills';
import type { ISODate } from '@bollette/core';
import type { ActionOutcome } from './settlement-data';
import { el } from './view-util';
import { infoTip } from './info-tip';
import { TEXT as INFO } from './info-tip.text';
import { TEXT } from './bill-add.text';
import type { When } from './bill-add.text';

export interface BillAddActions {
  add: (fields: ManualBill, pdf?: PickedPdf) => Promise<ActionOutcome>;
  link: (billId: string, pdf: PickedPdf) => Promise<ActionOutcome>;
  /** R547: «Segna pagata» by hand, with `today` (the date cannot be after it). */
  paid?: (billId: string, mark: { date: ISODate; note?: string }) => Promise<ActionOutcome>;
  /** Read when the panel opens: a page left open past midnight keeps the right day. */
  today?: () => ISODate;
  /** The system dialog: `null` when nothing was picked, `undefined` when it cannot be read. */
  pick?: () => Promise<PickedPdf | null | undefined>;
  toast: Toast;
  reload: () => void;
}

const UNREAD = TEXT.unreadPdf;

/** A line of text; with `missing`, the error of a line left empty (then it is required). */
function lineField(id: string, label: string, missing?: string, help?: string) {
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

/** A box to tick, with its label beside it. */
function checkRow(id: string, label: string) {
  const box = el('input');
  box.type = 'checkbox';
  box.id = id;
  const text = el('label', '', label);
  text.htmlFor = id;
  const row = el('div', 'check-row');
  row.append(box, text);
  return { row, box };
}

function panelOf(actions: BillAddActions, onClose: () => void): HTMLElement {
  const category = selectField(
    'bolletta-tipo',
    TEXT.type,
    Object.entries(CATEGORY_LABELS),
    'elettricita',
    { required: true },
  );
  const supplier = lineField('bolletta-fornitore', TEXT.supplier, TEXT.writeSupplier);
  const number = lineField('bolletta-numero', TEXT.number);
  const start = dateField('bolletta-dal', TEXT.start, '');
  const end = dateField('bolletta-al', TEXT.end, '');
  const amount = amountField('bolletta-importo', true);
  // The order of the period, read without saying anything under the dates.
  const dayOf = (field: { wrap: HTMLElement }) =>
    parseDate(field.wrap.querySelector('input')?.value ?? '');
  const inverted = (): boolean => {
    const [from, to] = [dayOf(start), dayOf(end)];
    return from !== undefined && to !== undefined && to < from;
  };
  // Leaving either date says the order again, after the check of the field itself.
  for (const field of [start, end]) {
    field.wrap.querySelector('input')?.addEventListener('blur', () => {
      // The mark, not the text on screen, says the error under the end is the order.
      if (inverted()) {
        end.say(PERIOD_ORDER);
        end.wrap.dataset.error = 'period-order';
      } else if (end.wrap.dataset.error === 'period-order') {
        delete end.wrap.dataset.error;
        end.read();
      }
    });
  }
  const issue = dueField('bolletta-emissione', TEXT.issue);
  const due = dueField('bolletta-scadenza', TEXT.due);
  // Plan 87, addendum (user1, 8 Dec 2026): the fields the core already has; a credit note is
  // the amount below zero.
  const outOf = checkRow('bolletta-fuori-conguaglio', TEXT.outside);
  const notShared = checkRow('bolletta-non-condivisa', TEXT.notShared);
  const credit = checkRow('bolletta-nota-credito', TEXT.creditNote);
  // How a credit note is written, in the «i» after its words (R543).
  credit.row.append(
    infoTip(INFO.about(TEXT.creditNote), 'bolletta-nota-credito-aiuto', [TEXT.creditHelp]),
  );
  credit.box.setAttribute('aria-describedby', 'bolletta-nota-credito-aiuto');
  // Choice 34 (R603): the fields in groups under a head, as in «Da rivedere»; the order of the
  // keyboard, the checks and what is saved do not change.
  const group = (id: string, head: string, cls: string, ...parts: HTMLElement[]): HTMLElement => {
    const box = el('div', 'bill-add-group');
    box.setAttribute('role', 'group');
    const title = el('p', 'overline', head);
    title.id = id;
    box.setAttribute('aria-labelledby', id);
    const grid = el('div', cls);
    grid.append(...parts);
    box.append(title, grid);
    return box;
  };
  const fields = [
    category.wrap,
    supplier.wrap,
    number.wrap,
    group('bolletta-gruppo-periodo', TEXT.groupPeriod, 'review-grid', start.wrap, end.wrap),
    group('bolletta-gruppo-importo', TEXT.groupAmount, 'field', amount.wrap),
    group('bolletta-gruppo-date', TEXT.groupDates, 'review-grid', issue.wrap, due.wrap),
    group('bolletta-gruppo-opzioni', TEXT.options, 'field', outOf.row, notShared.row, credit.row),
  ];

  let pdf: PickedPdf | undefined;
  const { pick } = actions;
  if (pick !== undefined) {
    const chosen = el('span', 'muted', TEXT.noPdf);
    chosen.setAttribute('aria-live', 'polite');
    const choose = el('button', 'btn btn-secondary', TEXT.choosePdf);
    choose.type = 'button';
    // A PDF Robin cannot read is said under its field, as any other error of the panel.
    const error = el('p', 'field-error');
    error.id = 'bolletta-pdf-errore';
    error.setAttribute('role', 'alert');
    choose.setAttribute('aria-describedby', `bolletta-pdf-info ${error.id}`);
    choose.addEventListener('click', () => {
      void pick().then(
        (picked) => {
          if (picked === null) return;
          if (picked === undefined) {
            error.textContent = UNREAD;
            return;
          }
          error.textContent = '';
          pdf = picked;
          chosen.textContent = picked.name;
        },
        () => {
          error.textContent = UNREAD;
        },
      );
    });
    const head = el('div', 'title-info');
    head.append(
      el('span', 'field-label', TEXT.pdf),
      infoTip(INFO.about(TEXT.pdf), 'bolletta-pdf-info', [TEXT.pdfHelp]),
    );
    const wrap = el('div', 'field');
    wrap.append(head, choose, chosen, error);
    fields.push(wrap);
  }

  return formPanel({
    title: TEXT.add,
    about: [TEXT.addAbout],
    fields,
    submit: TEXT.add,
    run: () => {
      // Every field is read: each says what is wrong with it.
      const values = [
        supplier.read(),
        number.read(),
        start.read(),
        end.read(),
        amount.read(),
        issue.read(),
        due.read(),
      ] as const;
      const [who, no, from, to, euro, issued, dueDate] = values;
      // The end before the start: said under the end, with the other fields.
      const order = inverted() && !end.say(PERIOD_ORDER);
      if (order) end.wrap.dataset.error = 'period-order';
      if (order || values.some((v) => v === null) || who == null || from == null || to == null) {
        return undefined;
      }
      if (euro == null) return undefined;
      const bill: ManualBill = {
        category: category.node.value as ManualBill['category'],
        supplier: who,
        ...(no == null ? {} : { number: no }),
        ...(issued == null ? {} : { issueDate: issued }),
        ...(dueDate == null ? {} : { dueDate }),
        periodStart: from,
        periodEnd: to,
        amount: (credit.box.checked ? -euro : euro) as ManualBill['amount'],
        ...(outOf.box.checked ? { includedInConguaglio: false } : {}),
        ...(notShared.box.checked ? { sharedWithTenants: false } : {}),
      };
      return actions.add(bill, pdf);
    },
    actions,
    onClose,
  });
}

/**
 * «Collega il PDF» of a bill (plan 87; plan 88 in Storico too): the system dialog, then the
 * link, its outcome in the toast.
 */
export function pickAndLink(
  actions: Pick<BillAddActions, 'link' | 'toast' | 'reload'>,
  pick: NonNullable<BillAddActions['pick']>,
): (row: Pick<BillRow, 'id'>) => void {
  return (row) => {
    void pick()
      .then(async (picked) => {
        if (picked === null) return;
        if (picked === undefined) {
          actions.toast(UNREAD);
          return;
        }
        const outcome = await actions.link(row.id, picked);
        told(actions.toast, outcome.text, outcome.ok ? outcome.undo : undefined);
        if (outcome.ok) actions.reload();
      })
      .catch(() => actions.toast(TEXT.notSaved));
  };
}

/** R547: the day proposed for a bill paid by hand: its due date, never after today. */
const proposedDay = (row: BillRow, today: ISODate): ISODate =>
  row.dueDate !== undefined && row.dueDate <= today ? row.dueDate : today;

/** R585: «Data» of several bills marked paid together; «alla scadenza» is `proposedDay`. */
const WHEN: readonly When[] = ['due', 'today', 'other'];

/**
 * R585: the bar of the bills ticked in «Bollette»: their number, «Data» and «Segna pagate le N».
 * Each bill goes through `paid`, as «Segna pagata» (one operation each); one message for all,
 * with every operation to undo.
 */
function paidBar(
  actions: BillAddActions,
  paid: NonNullable<BillAddActions['paid']>,
  today: () => ISODate,
  chosen: () => readonly BillRow[],
): { bar: HTMLElement; changed: () => void } {
  const bar = el('div', 'selection-bar bills-selection');
  const count = el('span', 'selection-count');
  count.setAttribute('aria-live', 'polite');
  const when = el('select', 'field-input select-small');
  when.setAttribute('aria-label', TEXT.payDate);
  for (const value of WHEN) {
    const option = el('option', '', TEXT.when[value]);
    option.value = value;
    when.append(option);
  }
  // «altra data…»: one day for all, never after today (read when the bar is drawn).
  // Its «not after today» is checked on the click: a page left open past midnight moves on.
  const other = dateField('bollette-pagate-data', TEXT.payDate, '');
  other.wrap.classList.add('bills-other-date');
  other.wrap.hidden = true;
  // In the bar the menu says what the day is: the label is for screen readers.
  other.wrap.querySelector('label')?.classList.add('visually-hidden');
  when.addEventListener('change', () => {
    other.wrap.hidden = when.value !== 'other';
  });
  const run = el('button', 'btn btn-small btn-secondary');
  run.type = 'button';
  const problem = el('p', 'field-error bills-selection-error');
  problem.setAttribute('role', 'alert');
  let running = false;
  const changed = (): void => {
    const n = chosen().length;
    count.textContent = TEXT.selected(n);
    run.textContent = TEXT.markMany(n);
    run.setAttribute('aria-label', TEXT.markManyLabel(n));
    run.disabled = running || n === 0;
  };
  run.addEventListener('click', () => {
    const rows = chosen();
    const day = today();
    let fixed = when.value === 'other' ? other.read() : when.value === 'today' ? day : undefined;
    if (fixed !== null && fixed !== undefined && fixed > day) {
      other.say(TEXT.notAfterToday);
      fixed = null;
    }
    if (fixed === null) other.wrap.querySelector('input')?.focus();
    if (rows.length === 0 || fixed === null) return;
    running = true;
    changed();
    problem.textContent = '';
    void (async () => {
      const undo: string[] = [];
      const failed: string[] = [];
      for (const row of rows) {
        // One after the other: each write reads the journal the one before left.
        const outcome = await paid(row.id, { date: fixed ?? proposedDay(row, day) }).catch(() => ({
          ok: false as const,
          text: TEXT.notSaved,
        }));
        if (outcome.ok) undo.push(...(outcome.undo ?? []));
        else
          failed.push(
            rows.length === 1 ? outcome.text : TEXT.notMarked(billTitle(row), outcome.text),
          );
      }
      running = false;
      const done = rows.length - failed.length;
      if (done === 0) {
        changed();
        problem.textContent = failed.join(' ');
        run.focus();
        return;
      }
      told(actions.toast, [TEXT.marked(done), ...failed].join(' '), undo);
      actions.reload();
    })();
  });
  bar.append(count, el('span', 'spacer'), when, other.wrap, run, problem);
  changed();
  return { bar, changed };
}

/** R547: «Segna pagata» of a bill: the day (the due date, never after today) and a note. */
function paidPanel(
  actions: BillAddActions,
  paid: NonNullable<BillAddActions['paid']>,
  today: ISODate,
  row: BillRow,
  onClose: () => void,
): HTMLElement {
  const on = dateField(
    'bolletta-pagata-data',
    TEXT.payDate,
    screenDate(proposedDay(row, today)),
    today,
  );
  const note = lineField('bolletta-pagata-nota', TEXT.note);
  return formPanel({
    title: TEXT.markTitle(billTitle(row)),
    about: [TEXT.markAbout],
    fields: [on.wrap, note.wrap],
    submit: TEXT.mark,
    run: () => {
      const [date, text] = [on.read(), note.read()];
      if (date === null || text === null) return undefined;
      return paid(row.id, { date, ...(text === undefined ? {} : { note: text }) });
    },
    actions,
    onClose,
  });
}

/**
 * What «Bollette» needs: the panel, «Collega il PDF» when a PDF can be picked, and «Segna pagata»
 * when the action is given (R547).
 */
export function billsAdd(actions: BillAddActions): BillsAdd {
  const { pick, paid, today } = actions;
  return {
    panel: (onClose) => panelOf(actions, onClose),
    ...(pick === undefined ? {} : { link: pickAndLink(actions, pick) }),
    ...(paid === undefined || today === undefined
      ? {}
      : {
          paid: (row, onClose) => paidPanel(actions, paid, today(), row, onClose),
          paidMany: (chosen) => paidBar(actions, paid, today, chosen),
        }),
  };
}
