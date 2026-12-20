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

const UNREAD = 'Robin non ha potuto leggere il PDF scelto.';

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
    'Tipo',
    Object.entries(CATEGORY_LABELS),
    'elettricita',
    { required: true },
  );
  const supplier = lineField('bolletta-fornitore', 'Fornitore', 'Scrivi il fornitore.');
  const number = lineField('bolletta-numero', 'Numero');
  const start = dateField('bolletta-dal', 'Inizio del periodo', '');
  const end = dateField('bolletta-al', 'Fine del periodo', '');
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
      if (inverted()) end.say(PERIOD_ORDER);
      else if (end.wrap.querySelector('.field-error')?.textContent === PERIOD_ORDER) end.read();
    });
  }
  const issue = dueField('bolletta-emissione', 'Data di emissione');
  const due = dueField('bolletta-scadenza', 'Scadenza');
  // Plan 87, addendum (user1, 8 Dec 2026): the fields the core already has; a credit note is
  // the amount below zero.
  const outOf = checkRow('bolletta-fuori-conguaglio', 'Fuori conguaglio');
  const notShared = checkRow('bolletta-non-condivisa', 'Non condivisa con gli inquilini');
  const credit = checkRow('bolletta-nota-credito', 'Nota di credito');
  const options = el('div', 'field');
  options.append(
    el('span', 'field-label', 'Opzioni'),
    outOf.row,
    notShared.row,
    credit.row,
    el(
      'p',
      'field-help',
      'Una nota di credito si scrive con l’importo positivo: Robin lo conta in meno.',
    ),
  );
  const fields = [
    category.wrap,
    supplier.wrap,
    number.wrap,
    start.wrap,
    end.wrap,
    amount.wrap,
    issue.wrap,
    due.wrap,
    options,
  ];

  let pdf: PickedPdf | undefined;
  const { pick } = actions;
  if (pick !== undefined) {
    const chosen = el('span', 'muted', 'Nessun PDF scelto.');
    chosen.setAttribute('aria-live', 'polite');
    const choose = el('button', 'btn btn-secondary', 'Scegli il PDF…');
    choose.type = 'button';
    choose.addEventListener('click', () => {
      void pick().then(
        (picked) => {
          if (picked === null) return;
          if (picked === undefined) {
            actions.toast(UNREAD);
            return;
          }
          pdf = picked;
          chosen.textContent = picked.name;
        },
        () => actions.toast(UNREAD),
      );
    });
    const wrap = el('div', 'field');
    wrap.append(
      el('span', 'field-label', 'PDF'),
      choose,
      chosen,
      el(
        'p',
        'field-help',
        'Robin ne mette una copia nella cartella Bollette dell’appartamento; il file scelto resta dov’è.',
      ),
    );
    fields.push(wrap);
  }

  return formPanel({
    title: 'Aggiungi bolletta',
    about: [
      'Una bolletta scritta a mano, con o senza PDF: conta nel conguaglio come una bolletta letta da Robin.',
    ],
    fields,
    submit: 'Aggiungi bolletta',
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
      .catch(() => actions.toast('Non è stato possibile salvare. Riprova tra poco.'));
  };
}

/** R547: the day proposed for a bill paid by hand: its due date, never after today. */
const proposedDay = (row: BillRow, today: ISODate): ISODate =>
  row.dueDate !== undefined && row.dueDate <= today ? row.dueDate : today;

/** R585: «Data» of several bills marked paid together; «alla scadenza» is `proposedDay`. */
const WHEN = [
  ['due', 'alla scadenza'],
  ['today', 'oggi'],
  ['other', 'altra data…'],
] as const;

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
  when.setAttribute('aria-label', 'Data del pagamento');
  for (const [value, label] of WHEN) {
    const option = el('option', '', label);
    option.value = value;
    when.append(option);
  }
  // «altra data…»: one day for all, never after today (read when the bar is drawn).
  // Its «not after today» is checked on the click: a page left open past midnight moves on.
  const other = dateField('bollette-pagate-data', 'Data del pagamento', '');
  other.wrap.classList.add('bills-other-date');
  other.wrap.hidden = true;
  // In the bar the menu says what the day is: the label is for screen readers.
  other.wrap.querySelector('label')?.classList.add('visually-hidden');
  when.addEventListener('change', () => {
    other.wrap.hidden = when.value !== 'other';
  });
  const run = el('button', 'btn btn-small btn-primary');
  run.type = 'button';
  const problem = el('p', 'field-error bills-selection-error');
  problem.setAttribute('role', 'alert');
  let running = false;
  const changed = (): void => {
    const n = chosen().length;
    count.textContent =
      n === 0
        ? 'Nessuna bolletta selezionata'
        : n === 1
          ? '1 bolletta selezionata'
          : `${String(n)} bollette selezionate`;
    run.textContent = n > 1 ? `Segna pagate le ${String(n)}` : 'Segna pagata';
    run.setAttribute(
      'aria-label',
      n > 1
        ? `Segna pagate le ${String(n)} bollette selezionate`
        : 'Segna pagata la bolletta selezionata',
    );
    run.disabled = running || n === 0;
  };
  run.addEventListener('click', () => {
    const rows = chosen();
    const day = today();
    let fixed = when.value === 'other' ? other.read() : when.value === 'today' ? day : undefined;
    if (fixed !== null && fixed !== undefined && fixed > day) {
      other.say('La data non può essere dopo oggi.');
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
          text: 'Non è stato possibile salvare. Riprova tra poco.',
        }));
        if (outcome.ok) undo.push(...(outcome.undo ?? []));
        else
          failed.push(
            rows.length === 1 ? outcome.text : `${billTitle(row)} non segnata: ${outcome.text}`,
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
      told(
        actions.toast,
        [
          done === 1
            ? 'Bolletta segnata pagata a mano. Si annulla da Cronologia.'
            : `${String(done)} bollette segnate pagate a mano. Si annulla da Cronologia.`,
          ...failed,
        ].join(' '),
        undo,
      );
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
    'Data del pagamento',
    screenDate(proposedDay(row, today)),
    today,
  );
  const note = lineField('bolletta-pagata-nota', 'Nota');
  return formPanel({
    title: `Segna pagata · ${billTitle(row)}`,
    about: ['Conta nel conguaglio finché non si abbina un addebito. Si annulla da Cronologia.'],
    fields: [on.wrap, note.wrap],
    submit: 'Segna pagata',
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
