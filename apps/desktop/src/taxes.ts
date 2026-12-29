/**
 * «Tasse e stime» (Figma 17, plan 49): for one taxpayer and one year, the five voci with estimate,
 * paid, still expected, difference and state. A view over `taxesView`: it formats, the state and
 * the difference are the core's. The «Totale» row (#51) sums what the core gives (`totals`). The writes (plan 50): the
 * estimate of a voce, the copy of the year before, the confirmation of a discrepancy, the file for
 * the commercialista; each is one action of the frame, said by a toast. Under the table (plan 53)
 * the «Tasse» debits of the year, each assigned to cedolare or registro in parts.
 */
import { told } from './toast';
import type { Toast } from './toast';
import { formatEuro } from '@bollette/core';
import type { Cents, TaxColumnTotal, TaxReason, TaxRowState, TaxVoice } from '@bollette/core';
import { legendHeader } from './apartments';
import { select } from './bills';
import { dash, failure, placeholder } from './home';
import type { HomeState } from './home';
import {
  amountField,
  fieldOf,
  formPanel,
  selectField,
  textField,
  textInput,
  yearField,
} from './payables';
import { screenDate } from './review-model';
import type { ActionOutcome } from './settlement-data';
import { rowMenu } from './row-menu';
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import type {
  EstimateChange,
  TaxDebit,
  TaxLine,
  TaxPart,
  TaxShare,
  TaxpayerView,
} from './taxes-data';
import type { CopyOutcome } from './taxes-data';
import { infoTip, withInfo } from './info-tip';
import { el, list, readOnlyText } from './view-util';
import { TEXT } from './taxes.text';
import { TEXT as INFO } from './info-tip.text';

/** The writes of the page: the frame knows the year shown and the day. */
export interface TaxActions {
  estimate: (voce: TaxVoice, changes: readonly EstimateChange[]) => Promise<ActionOutcome>;
  /** `replace`: the copies take the place of the estimates there (R518), after a «yes». */
  copy: (apartments: TaxpayerView['apartments'], replace?: boolean) => Promise<CopyOutcome>;
  /** `change`: «Cambia la nota» of a confirmed difference (the same write). */
  confirm: (
    apartmentId: string,
    voce: TaxVoice,
    note: string,
    change?: boolean,
  ) => Promise<ActionOutcome>;
  /** The parts of a «Tasse» debit, in place of the ones before. */
  /** `other`: it pays something else, and why; then no parts. */
  assign: (
    debit: TaxDebit,
    parts: readonly TaxPart[],
    more: { other?: string; shares?: readonly TaxShare[] },
  ) => Promise<ActionOutcome>;
  /** «Togli» (plan 63): the debit is to assign again. */
  unassign: (debit: TaxDebit) => Promise<ActionOutcome>;
  /** «Cambia appartamento» (#63): what changes, read before the write; absent: no button. */
  reassign?: {
    preview: (
      debit: TaxDebit,
      apartmentId: string,
    ) => Promise<{ ok: true; lines: readonly string[] } | { ok: false; text: string }>;
    run: (debit: TaxDebit, apartmentId: string) => Promise<ActionOutcome>;
  };
  exportFile: () => Promise<ActionOutcome>;
  toast: Toast;
  /** Reads the page again after a write. */
  reload: () => void;
}

const AGAIN = TEXT.again;

type Ready = {
  kind: 'ready';
  actions: TaxActions;
  /** After a write: the keyboard goes back to the title of the page. */
  focusTitle?: boolean;
  year: string;
  thisYear: string;
  years: readonly string[];
  tables: readonly TaxpayerView[];
  /** The taxpayer shown; the first when absent or no longer there. */
  taxpayer?: string;
  /** Another year: the frame reads the tables again. */
  onYear: (year: string) => void;
  /** Kept by the frame over a redraw. */
  onTaxpayer?: (taxpayer: string) => void;
  /** After a change of year: the keyboard goes back to the choice of the year. */
  focusYear?: boolean;
};
export type TaxesState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

const VOCI: Record<TaxVoice, string> = TEXT.voci;

/** One shape, one meaning (signs.ts): other than expected is the half circle, not the triangle. */
const STATES = {
  'in-linea': ['ok', TEXT.states['in-linea']],
  discrepanza: ['partial', TEXT.states.discrepanza],
  confermata: ['ok-soft', TEXT.states.confermata],
  'da-verificare': ['todo', TEXT.states['da-verificare']],
} as const satisfies Record<TaxRowState, Signed>;

/** Why the core cannot compare a voce, in words: one for each of its reasons. */
const REASONS: Record<TaxReason, string> = TEXT.reasons;

/** A difference with its sign: «+ € 67,00», «- € 63,00», «€ 0,00». */
export const signed = (amount: Cents): string => `${amount > 0 ? '+ ' : ''}${formatEuro(amount)}`;

/** By the state sign of a voce, on hover and on focus (R543): why it is to verify. */
export function stateReasons(row: TaxLine): string[] {
  return row.reasons.map((r) => REASONS[r]);
}

/** Under the name of a voce: what the core gives with an amount, and the note (R543). */
export function lineDetail(row: TaxLine): string[] {
  const lines: string[] = [];
  if (row.annualDifference !== undefined) {
    lines.push(TEXT.annual(signed(row.annualDifference)));
  }
  if (row.note !== undefined) lines.push(TEXT.note(row.note));
  if (row.proposals.length > 0) {
    lines.push(TEXT.proposed(row.proposals.map((p) => `${p.apartment} ${formatEuro(p.amount)}`)));
  }
  return lines;
}

const unsigned = (value: Cents): string => formatEuro(Math.abs(value) as Cents);

/**
 * What a discrepancy says above the table (R518, answer 22 of user1): the figures of the core side
 * by side, what was estimated against what was paid (and what is still expected), then the
 * difference, for the comparisons the core says are above the threshold (plan 84, #53); then it
 * asks whether it is fine. No cause is guessed from the movements.
 */
export function discrepancyText(row: TaxLine): string {
  const parts: string[] = [];
  const causes = row.causes ?? [];
  if (causes.includes('estimate') && row.difference !== undefined) {
    const figures = TEXT.figures(
      row.estimate === undefined ? undefined : formatEuro(row.estimate),
      row.paid === undefined ? undefined : formatEuro(row.paid),
      row.expected === undefined || row.expected === 0 ? undefined : formatEuro(row.expected),
    );
    parts.push(TEXT.ofEstimate(figures, unsigned(row.difference), row.difference > 0));
  }
  if (causes.includes('annual-total') && row.annualDifference !== undefined) {
    parts.push(TEXT.ofAnnual(unsigned(row.annualDifference), row.annualDifference > 0));
  }
  const said = parts.length === 0 ? TEXT.unexpected : parts.join('; ');
  return TEXT.discrepancy(VOCI[row.voce], said);
}

const amount = (value: Cents | undefined): HTMLElement =>
  value === undefined ? dash(TEXT.notAvailable) : el('span', 'amount', formatEuro(value));

/**
 * A write with no panel: the button waits, the toast says, a write of data reads the page again
 * (`reload`; the file for the commercialista is no data, and an open panel stays).
 */
function act(
  button: HTMLButtonElement,
  actions: TaxActions,
  run: () => Promise<ActionOutcome>,
  reload = true,
) {
  button.addEventListener('click', () => {
    button.disabled = true;
    void run().then(
      (outcome) => {
        told(actions.toast, outcome.text, outcome.ok ? outcome.undo : undefined);
        if (outcome.ok && reload) actions.reload();
        button.disabled = false;
      },
      (error: unknown) => {
        actions.toast(readOnlyText(error) ?? AGAIN);
        button.disabled = false;
      },
    );
  });
}

/** «Stima»: one field for each apartment of the taxpayer; only what changes is written. */
function estimatePanel(
  state: Ready,
  view: TaxpayerView,
  row: TaxLine,
  onClose: () => void,
): HTMLElement {
  const fields = view.apartments.map((flat, index) => {
    const has = row.estimates[flat.id];
    const proposal = row.proposals.find((p) => p.apartmentId === flat.id);
    return {
      flat,
      has,
      field: amountField(`stima-${String(index)}`, false, has, {
        label: flat.name,
        zero: true,
        help: [
          has === undefined ? TEXT.emptyNone : TEXT.emptyRemoves,
          proposal === undefined ? '' : TEXT.proposal(formatEuro(proposal.amount)),
        ]
          .filter((text) => text !== '')
          .join(' '),
      }),
    };
  });
  return formPanel({
    allOptional: true,
    title: TEXT.estimateTitle(VOCI[row.voce], state.year),
    about: [TEXT.estimateAbout],
    fields: fields.map((f) => f.field.wrap),
    submit: TEXT.save,
    run: () => {
      // Every field is read: each says what is wrong with it.
      const read = fields.map((f) => f.field.read());
      if (read.some((value) => value === null)) return undefined;
      return state.actions.estimate(
        row.voce,
        fields.flatMap((f, index) => {
          const amount = read[index];
          return amount === null || amount === f.has
            ? []
            : [
                {
                  apartmentId: f.flat.id,
                  apartment: f.flat.name,
                  ...(amount === undefined ? {} : { amount }),
                },
              ];
        }),
      );
    },
    actions: state.actions,
    onClose,
  });
}

/**
 * «Conferma la differenza»: a note, required; the core keeps the difference of today with it. On a
 * confirmed row, «Cambia la nota» (plan 84, #55): the same write, from the note there is.
 */
function confirmPanel(
  state: Ready,
  view: TaxpayerView,
  row: TaxLine,
  onClose: () => void,
): HTMLElement {
  const change = row.state === 'confermata';
  const note = textField('conferma-nota', TEXT.noteLabel, TEXT.noteHelp, row.note);
  return formPanel({
    title: TEXT.confirmTitle(change, VOCI[row.voce], state.year),
    // What confirming does stays in sight (R542).
    ...(change
      ? {}
      : {
          intro: TEXT.confirmIntro,
        }),
    about: [TEXT.confirmAbout(change)],
    fields: [note.wrap],
    submit: TEXT.confirmSubmit(change),
    run: () => {
      const text = note.read();
      const flat = view.apartments[0];
      if (text === null || flat === undefined) return undefined;
      return change
        ? state.actions.confirm(flat.id, row.voce, text, true)
        : state.actions.confirm(flat.id, row.voce, text);
    },
    actions: state.actions,
    onClose,
  });
}

/** The voci a «Tasse» debit can be assigned to (the core takes no other). */
const PART_VOCI = ['cedolare', 'registro'] as const;

const toAssign = (d: TaxDebit): boolean => d.parts.length === 0 && d.other === undefined && !d.imu;

/** What a debit is assigned to, as its row says it. */
export function assignedText(debit: TaxDebit): string {
  const parts = debit.parts.map((p) => `${VOCI[p.voce]} ${p.year} ${formatEuro(p.amount)}`);
  const all = [
    ...(debit.imu ? [TEXT.imuRate] : []),
    ...parts,
    ...(debit.other === undefined ? [] : [TEXT.otherPart(debit.other)]),
  ];
  if (all.length === 0) return TEXT.toAssign;
  return `${all.join(', ')}${debit.stale ? TEXT.noLongerValid : ''}`;
}

/** «Assegna»: the parts of a «Tasse» debit, each a voce, a year and an amount. */
function assignPanel(
  state: Ready,
  view: TaxpayerView,
  debit: TaxDebit,
  onClose: () => void,
): HTMLElement {
  const whole = formatEuro(debit.amount);
  let parts: {
    voce: ReturnType<typeof selectField>;
    year: ReturnType<typeof yearField>;
    amount: ReturnType<typeof amountField>;
  }[] = [];
  const lines = el('div', 'tax-parts');
  const partOf = (now?: TaxPart): void => {
    const n = String(parts.length + 1);
    const voce = selectField(
      `parte-${n}-voce`,
      TEXT.part(n, 'voce'),
      [['', TEXT.chooseVoce], ...PART_VOCI.map((v) => [v, VOCI[v]] as const)],
      now?.voce ?? '',
      { required: true },
    );
    const year = yearField(`parte-${n}-anno`, now === undefined ? undefined : Number(now.year), {
      label: TEXT.part(n, 'year'),
      help: TEXT.yearHelp,
      required: true,
    });
    const field = amountField(`parte-${n}-importo`, true, now?.amount, {
      label: TEXT.part(n, 'amount'),
    });
    const line = el('div', 'tax-part');
    line.append(voce.wrap, year.wrap, field.wrap);
    lines.append(line);
    parts.push({ voce, year, amount: field });
  };
  // No amount is proposed (R453, 19).
  if (debit.parts.length === 0) partOf();
  else for (const part of debit.parts) partOf(part);
  const count = el('p', 'field-help');
  count.setAttribute('aria-live', 'polite');
  const add = el('button', 'btn btn-small btn-secondary', TEXT.addPart);
  add.type = 'button';
  const remove = el('button', 'btn btn-small btn-secondary', TEXT.removePart);
  remove.type = 'button';
  const told = (): void => {
    remove.disabled = parts.length < 2;
    count.textContent = TEXT.parts(parts.length);
  };
  add.addEventListener('click', () => {
    partOf();
    told();
  });
  remove.addEventListener('click', () => {
    const onButton = document.activeElement === remove;
    parts = parts.slice(0, -1);
    lines.lastElementChild?.remove();
    told();
    // The focus was in the part taken away, or on the button that has turned itself off: it
    // goes to the button that stays. A focus in a part that stays is left there.
    if ((remove.disabled && onButton) || !body.contains(document.activeElement)) add.focus();
  });
  told();
  const buttons = el('div', 'imu-count');
  buttons.append(add, remove);
  const body = el('div', 'tax-parts-body');
  body.append(lines, count, buttons);
  // Whose the non-IMU part of an F24 is: never proposed.
  const flats = !debit.imu
    ? []
    : view.apartments.map((a, i) => ({
        id: a.id,
        field: amountField(
          `quota-${String(i + 1)}`,
          false,
          debit.shares.find((s) => s.apartmentId === a.id)?.amount,
          { label: TEXT.nonImuOf(a.name) },
        ),
      }));
  const wrong = el('p', 'field-error');
  wrong.setAttribute('role', 'alert');
  if (debit.imu) {
    body.append(el('p', 'field-help', TEXT.sharesHelp), ...flats.map((f) => f.field.wrap), wrong);
  }
  const what = selectField(
    'uscita-paga',
    TEXT.pays,
    [
      ['tassa', TEXT.taxOption],
      ['altro', TEXT.other],
    ],
    debit.other === undefined ? 'tassa' : 'altro',
  );
  const why = textInput(debit.other ?? '', () => {
    if (why.value.trim() !== '') reason.say('');
  });
  const reason = fieldOf('uscita-motivo', TEXT.paysShort, why, {
    required: true,
    help: TEXT.paysHelp,
  });
  const show = (): void => {
    const isOther = what.node.value === 'altro';
    body.hidden = isOther;
    reason.wrap.hidden = !isOther;
  };
  what.node.addEventListener('change', show);
  show();
  return formPanel({
    title: TEXT.assignTitle(debit.imu, screenDate(debit.date), whole),
    // In sight what the write takes and replaces, and the warning on the IMU (R542); how a part
    // is counted in the «i» (audit H7).
    intro: [
      TEXT.assignIntro(debit.imu, whole),
      !debit.f24 ? '' : TEXT.imuFirst(debit.parts.length > 0),
      debit.parts.length === 0 && debit.other === undefined ? '' : TEXT.replaces,
    ]
      .filter((text) => text !== '')
      .join(' '),
    about: [TEXT.counted],
    // An F24 on an IMU rate does pay a tax.
    fields: debit.imu ? [body] : [what.wrap, body, reason.wrap],
    ...(debit.parts.length === 0 && debit.other === undefined
      ? {}
      : {
          remove: { label: TEXT.unassign, run: () => state.actions.unassign(debit) },
        }),
    submit: TEXT.save,
    run: () => {
      if (!debit.imu && what.node.value === 'altro') {
        const text = why.value.trim();
        return reason.say(text === '' ? TEXT.writePays : '')
          ? state.actions.assign(debit, [], { other: text })
          : undefined;
      }
      // Every field is read: each says what is wrong with it.
      const read = parts.map((p) => ({
        voce: p.voce.say(p.voce.node.value === '' ? TEXT.chooseVoceError : '')
          ? (p.voce.node.value as TaxPart['voce'])
          : null,
        year: p.year.read(),
        amount: p.amount.read(),
      }));
      const good = read.flatMap((r) =>
        r.voce === null || r.year === null || r.year === undefined || !r.amount
          ? []
          : [{ voce: r.voce, year: String(r.year).padStart(4, '0'), amount: r.amount }],
      );
      const typed = flats.map((f) => ({ apartmentId: f.id, amount: f.field.read() }));
      if (good.length < read.length || typed.some((t) => t.amount === null)) return;
      const shares = typed.flatMap((t) =>
        t.amount ? [{ apartmentId: t.apartmentId, amount: t.amount }] : [],
      );
      const total = (list: readonly { amount: Cents }[]) =>
        list.reduce((sum, x) => sum + x.amount, 0);
      wrong.textContent =
        shares.length > 0 && total(shares) !== total(good)
          ? TEXT.sharesSum(formatEuro(total(good) as Cents))
          : '';
      if (wrong.textContent !== '') {
        flats[0]?.field.wrap.querySelector('input')?.focus();
        return;
      }
      return state.actions.assign(debit, good, flats.length === 0 ? {} : { shares });
    },
    actions: state.actions,
    onClose,
  });
}

/** «Cambia appartamento» (#63): the apartment of a confirmed F24, and what the change does first. */
function reassignPanel(
  state: Ready,
  debit: TaxDebit,
  reassign: NonNullable<TaxActions['reassign']>,
  onClose: () => void,
): HTMLElement {
  const others = new Map(
    state.tables.flatMap((t) => t.apartments.map((a) => [a.id, a.name] as const)),
  );
  others.delete(debit.apartmentId);
  const choice = selectField(
    'f24-appartamento',
    TEXT.apartment,
    [['', TEXT.chooseApartment], ...others],
    '',
    { required: true },
  );
  const changes = el('div', 'f24-changes');
  changes.setAttribute('aria-live', 'polite');
  let asked = 0;
  choice.node.addEventListener('change', () => {
    const turn = ++asked;
    const id = choice.node.value;
    choice.say('');
    changes.replaceChildren();
    if (id === '') return;
    void reassign.preview(debit, id).then((said) => {
      // Only the last choice is shown.
      if (turn === asked) changes.textContent = said.ok ? said.lines.join(' ') : said.text;
    });
  });
  const heading = el('h3', '', TEXT.whatChanges);
  return formPanel({
    title: TEXT.reassignTitle(screenDate(debit.date), formatEuro(debit.amount)),
    // Where the F24 goes stays in sight (R542).
    intro: TEXT.reassignIntro,
    about: [TEXT.reassignAbout],
    fields: [choice.wrap, heading, changes],
    submit: TEXT.change,
    run: () =>
      choice.say(choice.node.value === '' ? TEXT.chooseApartmentError : '')
        ? reassign.run(debit, choice.node.value)
        : undefined,
    actions: state.actions,
    onClose,
  });
}

/** «Uscite «Tasse» dell'anno»: the debits of the taxpayer and what each is assigned to. */
function debitsOf(state: Ready, view: TaxpayerView, open: Open): HTMLElement {
  const section = el('section', 'taxes-debits');
  const title = TEXT.debitsTitle(state.year);
  // What the list is, in the «i» (audit M2); only a debit with no rate and no parts keeps the
  // voci «da verificare», said in sight while there is one (R542).
  section.append(withInfo(el('h2', '', title), 'uscite-tasse-info', [TEXT.debitsAbout]));
  if (view.debits.some((d) => toAssign(d))) section.append(el('p', 'muted', TEXT.debitsToAssign));
  const table = el('table', 'table taxes-debits-table');
  table.append(el('caption', 'visually-hidden', `${title}, ${view.taxpayer}`));
  const head = el('thead');
  const headRow = el('tr');
  const [day, movement, sum, to] = TEXT.debitsColumns;
  for (const [label, cls] of [
    [day, ''],
    [movement, ''],
    [sum, 'num'],
    [to, ''],
  ] as const) {
    const th = el('th', cls, label);
    th.scope = 'col';
    headRow.append(th);
  }
  const actionHead = el('th');
  actionHead.append(el('span', 'visually-hidden', TEXT.action));
  actionHead.scope = 'col';
  headRow.append(actionHead);
  head.append(headRow);
  const body = el('tbody');
  for (const debit of view.debits) {
    const tr = el('tr');
    const what = el('td', 'voce');
    what.append(
      el('span', 'list-title-plain', debit.description === '' ? TEXT.debit : debit.description),
      el('span', 'list-detail', debit.apartment),
    );
    const money = el('td', 'num');
    money.append(amount(debit.amount));
    const assigned = el('td', '', assignedText(debit));
    if (toAssign(debit)) assigned.classList.add('muted');
    const action = el('td', 'action');
    if (debit.gone) {
      // No longer «Tasse», or no longer a booked debit: the core takes no parts for it.
      action.append(el('span', 'muted', TEXT.cannotAssign));
    } else {
      // An F24 on its IMU rate is assigned already: a part of it may go to another voce.
      const label =
        TEXT.debitAction[
          debit.parts.length > 0 || debit.other !== undefined
            ? 'change'
            : debit.imu
              ? 'split'
              : 'assign'
        ];
      const button = el('button', 'btn-link row-action', label);
      button.type = 'button';
      button.setAttribute(
        'aria-label',
        [
          TEXT.debitOf(label, screenDate(debit.date)),
          formatEuro(debit.amount),
          debit.description,
          debit.apartment,
        ]
          .filter((text) => text !== '')
          .join(', '),
      );
      button.addEventListener('click', () =>
        open((onClose) => assignPanel(state, view, debit, onClose), button),
      );
      const { reassign } = state.actions;
      if (
        reassign !== undefined &&
        debit.f24 &&
        !debit.imu &&
        debit.parts.length === 0 &&
        debit.other === undefined
      ) {
        // Two actions on a row: the «⋯» of Scadenze and Condominio (audit M5).
        const name = [screenDate(debit.date), formatEuro(debit.amount), debit.description]
          .filter((text) => text !== '')
          .join(', ');
        action.append(
          rowMenu(name, [
            [
              label,
              (opener) => open((onClose) => assignPanel(state, view, debit, onClose), opener),
            ],
            [
              TEXT.changeApartment,
              (opener) => open((onClose) => reassignPanel(state, debit, reassign, onClose), opener),
            ],
          ]),
        );
      } else action.append(button);
    }
    tr.append(el('td', '', screenDate(debit.date)), what, money, assigned, action);
    body.append(tr);
  }
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  section.append(wrap);
  return section;
}

/** Opens a panel of a row under the table; closing it gives the keyboard back to its button. */
type Open = (panelOf: (onClose: () => void) => HTMLElement, opener: HTMLElement) => void;

/** #52: «stimata dal condominio» is not here: that estimate does not exist yet. */

function rowOf(
  row: TaxLine,
  year: string,
  onEstimate: (opener: HTMLElement) => void,
  onNote: (opener: HTMLElement) => void,
): HTMLElement {
  const tr = el('tr');
  const what = el('th', 'voce');
  what.scope = 'row';
  what.append(el('span', 'list-title-plain', VOCI[row.voce]));
  for (const line of lineDetail(row)) what.append(el('span', 'list-detail', line));
  const estimate = el('td', 'num');
  estimate.append(
    // Undefined only with `missing-estimate`.
    row.estimate === undefined ? el('span', 'muted', TEXT.toEnter) : amount(row.estimate),
  );
  if (row.estimate !== undefined && row.source !== undefined) {
    estimate.append(el('span', 'list-detail', TEXT.source(row.source, year)));
  }
  const paid = el('td', 'num');
  paid.append(amount(row.paid));
  const expected = el('td', 'num');
  expected.append(amount(row.expected));
  const difference = el('td', 'num');
  difference.append(
    row.difference === undefined
      ? dash(TEXT.noDifference)
      : el('span', row.difference < 0 ? 'amount negative' : 'amount', signed(row.difference)),
  );
  const state = el('td', 'state');
  const why = stateReasons(row);
  if (why.length === 0) state.append(signOf(STATES[row.state]));
  else {
    // The sign is the button: named by the state, described by why (R543).
    const [kind, word] = STATES[row.state];
    state.append(
      infoTip(word, `taxes-why-${row.voce}`, why, 'left', el('span', `sign sign-${kind}`)),
    );
  }
  // Choice 8 (R604): a discrepancy is acted on from its notice; the row keeps its actions in
  // its «⋯», «Cambia la nota» too (no longer under the name). A «⋯» with only «Stima» too, so
  // every row looks the same.
  const action = el('td', 'action');
  // The pencil only on «Stima», the value that is edited; the note is read by its words.
  const items: [string, (opener: HTMLElement) => void, 'edit'?][] = [
    [TEXT.estimate, onEstimate, 'edit'],
  ];
  if (row.state === 'confermata' && row.note !== undefined) {
    items.push([TEXT.changeNote, onNote]);
  }
  action.append(rowMenu(VOCI[row.voce], items));
  tr.append(what, estimate, paid, expected, difference, state, action);
  return tr;
}

/** A cell of the «Totale» row: the sum (or «—» with no amount at all) and how many are missing. */
function totalCell(total: TaxColumnTotal, rows: number, isDifference = false): HTMLElement {
  const td = el('td', 'num');
  td.append(
    rows > 0 && total.missing === rows
      ? dash(TEXT.noAmount)
      : el(
          'span',
          isDifference && total.amount < 0 ? 'amount negative' : 'amount',
          isDifference ? signed(total.amount) : formatEuro(total.amount),
        ),
  );
  if (total.missing > 0) {
    td.append(el('span', 'muted total-missing', TEXT.missing(total.missing)));
  }
  return td;
}

function tableOf(state: Ready, view: TaxpayerView, open: Open): HTMLElement {
  const year = state.year;
  const table = el('table', 'table taxes-table');
  table.append(el('caption', 'visually-hidden', TEXT.caption(view.taxpayer, year)));
  const head = el('thead');
  const headRow = el('tr');
  for (const [key, cls] of [
    ['voce', ''],
    ['estimate', 'num'],
    ['paid', 'num'],
    ['expected', 'num'],
    ['difference', 'num'],
  ] as const) {
    const th = el('th', cls, TEXT.columns[key]);
    th.scope = 'col';
    // How the difference is made (R542): in the «i» of its column.
    if (key === 'difference') {
      th.append(
        infoTip(
          INFO.about(TEXT.columns.difference),
          'taxes-difference-info',
          [TEXT.differenceInfo],
          'left',
        ),
      );
    }
    headRow.append(th);
  }
  headRow.append(legendHeader(TEXT.status, 'taxes-legend', legendOf(Object.values(STATES))));
  const actionHead = el('th');
  actionHead.append(el('span', 'visually-hidden', TEXT.action));
  actionHead.scope = 'col';
  headRow.append(actionHead);
  head.append(headRow);
  const body = el('tbody');
  body.append(
    ...view.rows.map((row) =>
      rowOf(
        row,
        String(Number(year) - 1),
        (opener) => open((onClose) => estimatePanel(state, view, row, onClose), opener),
        (opener) => open((onClose) => confirmPanel(state, view, row, onClose), opener),
      ),
    ),
  );
  table.append(head, body);
  const totals = view.totals;
  if (totals !== undefined) {
    const foot = el('tfoot');
    const row = el('tr');
    const label = el('th', 'voce', TEXT.total);
    label.scope = 'row';
    const n = view.rows.length;
    row.append(
      label,
      totalCell(totals.estimate, n),
      totalCell(totals.paid, n),
      totalCell(totals.expected, n),
      totalCell(totals.difference, n, true),
      el('td'),
      el('td'),
    );
    foot.append(row);
    table.append(foot);
  }
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return wrap;
}

/** Draws the page into `outlet`, replacing what was there. */
export function renderTaxes(outlet: HTMLElement, state: TaxesState): void {
  outlet.classList.add('taxes');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  const heading = el('h1', '', TEXT.title);
  heading.tabIndex = -1;
  text.append(withInfo(heading, 'tasse-info', [TEXT.info]));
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
  const year = select(
    TEXT.year,
    state.years.map((y): [string, string] => [y, y]),
    state.onYear,
  );
  const yearNode = year.querySelector('select');
  if (yearNode !== null) yearNode.value = state.year;
  // The only primary action of the page (Figma 17): the data of apartments and contracts.
  const exportFile = el('button', 'btn btn-primary', TEXT.exportFile);
  exportFile.type = 'button';
  act(exportFile, state.actions, state.actions.exportFile, false);
  const tools = el('div', 'taxes-tools');
  tools.append(year, exportFile);
  head.append(tools);

  if (state.tables.length === 0) {
    outlet.replaceChildren(head, el('p', 'muted', TEXT.noApartments));
    if (state.focusYear === true) yearNode?.focus();
    return;
  }

  // One taxpayer at a time; the choice redraws what is under it, nothing is read again.
  const who = el('div', 'taxes-who');
  const flats = el('span', 'muted');
  flats.setAttribute('aria-live', 'polite');
  const body = el('div', 'taxes-body');
  const show = (view: TaxpayerView): void => {
    const names = list(view.apartments.map((a) => a.name));
    flats.textContent = names;
    const parts: HTMLElement[] = [];
    // A panel opens where its button is (audit M4): a warning's above the table, a row's under it,
    // a debit's under the list of the debits; another taxpayer closes it.
    const noticeSlot = el('div', 'payables-slot');
    const slot = el('div', 'payables-slot');
    const debitSlot = el('div', 'payables-slot');
    const openIn =
      (target: HTMLElement): Open =>
      (panelOf, opener) => {
        // One panel at a time: they share the id of their title.
        for (const other of [noticeSlot, slot, debitSlot]) other.replaceChildren();
        const panel = panelOf(() => {
          target.replaceChildren();
          opener.focus();
        });
        target.replaceChildren(panel);
        panel.querySelector<HTMLElement>('h2')?.focus();
      };
    const open = openIn(slot);
    const openNotice = openIn(noticeSlot);
    const notice = (text: string, button?: HTMLButtonElement): HTMLElement => {
      const box = el('div', 'taxes-notice');
      box.append(el('p', '', text));
      if (button !== undefined) box.append(button);
      return box;
    };
    const before = String(Number(state.year) - 1);
    // «Copia»: over estimates already there it asks first, naming the apartments (R518).
    const copyButton = (className: string): HTMLButtonElement => {
      const copy = el('button', className, TEXT.copy(before));
      copy.type = 'button';
      copy.addEventListener('click', () => {
        copy.disabled = true;
        void state.actions.copy(view.apartments).then(
          (outcome) => {
            copy.disabled = false;
            if (outcome.replaces === undefined) {
              told(state.actions.toast, outcome.text, outcome.ok ? outcome.undo : undefined);
              if (outcome.ok) state.actions.reload();
              return;
            }
            const replaces = outcome.replaces;
            openNotice(
              (onClose) =>
                formPanel({
                  title: TEXT.copy(before),
                  intro: TEXT.copyIntro(replaces, state.year, before),
                  fields: [],
                  allOptional: true,
                  submit: TEXT.copyReplace,
                  run: () => state.actions.copy(view.apartments, true),
                  actions: state.actions,
                  onClose,
                }),
              copy,
            );
          },
          (error: unknown) => {
            copy.disabled = false;
            state.actions.toast(readOnlyText(error) ?? AGAIN);
          },
        );
      });
      return copy;
    };
    // The warning of the core is about the year of today only.
    const warned = view.noEstimates && state.year === state.thisYear;
    if (warned) {
      parts.push(
        notice(
          TEXT.noEstimates(state.thisYear, names),
          view.canCopy ? copyButton('btn btn-small btn-tone btn-tone-attention') : undefined,
        ),
      );
    } else if (view.copyFrom) {
      const line = el('p', 'taxes-copy');
      line.append(copyButton('btn btn-small btn-secondary'));
      parts.push(line);
    }
    for (const row of view.rows.filter((r) => r.state === 'discrepanza')) {
      // «Va bene così» is the confirmation with its note; «Cambia» opens what to correct.
      const fine = el('button', 'btn btn-small btn-tone btn-tone-attention', TEXT.fine);
      fine.type = 'button';
      fine.setAttribute('aria-label', TEXT.fineOf(VOCI[row.voce]));
      fine.addEventListener('click', () =>
        openNotice((onClose) => confirmPanel(state, view, row, onClose), fine),
      );
      const box = notice(discrepancyText(row), fine);
      const causes = row.causes ?? [];
      if (causes.length === 0 || causes.includes('estimate')) {
        const change = el('button', 'btn btn-small btn-secondary', TEXT.changeEstimate);
        change.type = 'button';
        change.setAttribute('aria-label', TEXT.changeEstimateOf(VOCI[row.voce]));
        change.addEventListener('click', () =>
          openNotice((onClose) => estimatePanel(state, view, row, onClose), change),
        );
        box.append(change);
      }
      if (causes.includes('annual-total')) {
        // The annual total of the IMU is written in «Scadenze e pagamenti» (plan 51).
        const imu = el('a', 'btn btn-small btn-secondary', TEXT.changeImu);
        imu.href = routeHash({ page: 'scadenze' });
        box.append(imu);
      }
      parts.push(box);
    }
    const openDebit = openIn(debitSlot);
    body.replaceChildren(
      ...parts,
      noticeSlot,
      tableOf(state, view, open),
      slot,
      ...(view.debits.length === 0 ? [] : [debitsOf(state, view, openDebit), debitSlot]),
    );
  };
  const first =
    state.tables.find((t) => t.taxpayer === state.taxpayer) ?? (state.tables[0] as TaxpayerView);
  const label = el('span', 'taxes-who-label', TEXT.taxpayer);
  who.append(label);
  if (state.tables.length === 1) who.append(el('strong', '', first.taxpayer));
  else {
    // The legend of the group says it already.
    label.setAttribute('aria-hidden', 'true');
    const group = el('fieldset', 'segmented');
    group.append(el('legend', 'visually-hidden', TEXT.taxpayer));
    for (const view of state.tables) {
      const option = el('label');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'taxes-taxpayer';
      radio.value = view.taxpayer;
      radio.checked = view === first;
      radio.addEventListener('change', () => {
        state.onTaxpayer?.(view.taxpayer);
        show(view);
      });
      option.append(radio, el('span', '', view.taxpayer));
      group.append(option);
    }
    who.append(group);
  }
  who.append(flats);
  show(first);

  outlet.replaceChildren(head, who, body);
  if (state.focusYear === true) yearNode?.focus();
  else if (state.focusTitle === true) heading.focus();
}
