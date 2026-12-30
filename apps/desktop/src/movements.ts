/**
 * «Da rivedere · Movimenti» (Figma 04): the movements Robin did not take by itself, one row each
 * with Robin's proposal and one action («Scegli i mesi», «Abbina»), a selection for «Escludi con
 * motivo», and under the table the effect of the confirmation of the transfer chosen: the months
 * it pays (R4) and the payer remembered. A transfer between two accounts of the group is confirmed
 * with its purpose in the same place (plan 47), and an outgoing is classified there (plan 48) or
 * registered as paid to a tenant (plan 54). Above the table, the rows an import set aside, each
 * with «Tieni» and «Escludi» (audit BANK-1). The
 * view formats; movements-data.ts reads and writes.
 */
import { TRANSFER_LEG_DAYS, formatEuro } from '@bollette/core';
import type {
  Cents,
  ExcludeReason,
  OutgoingKind,
  RentMonth,
  TransferPurpose,
  YearMonth,
} from '@bollette/core';
import type {
  ConfirmResult,
  MissingDocument,
  MovementRow,
  SetAsideRow,
  TenantPaymentChoice,
  TenantPaymentKind,
} from './movements-data';
import { settlementMessage } from './movements-data';
import { amountField, fieldOf, textInput } from './payables';
import type { ExcludedMovement } from './movements-data';
import type { SignKind } from './signs';
import { told } from './toast';
import type { Toast } from './toast';
import { infoTip, withInfo } from './info-tip';
import { day, el, monthName, readOnlyText, robinBox } from './view-util';
import { TEXT } from './movements.text';
import type { Refusal } from './movements.text';
import { TEXT as INFO } from './info-tip.text';
import { TEXT as REVIEW } from './review.text';
import { rowMenu } from './row-menu';
import { legendHeader } from './apartments';
import { legendOf } from './signs';

export interface MovementsInput {
  rows: readonly MovementRow[];
  /** Plan 80: the outgoings without their document (`missingDocument`), a notice with no action. */
  missing?: readonly MissingDocument[];
  /** R515 (review N2): the fee rows of bills of a closed period, held: a notice with no action. */
  held?: readonly MissingDocument[];
  /** Audit BANK-1: the rows an import set aside, each to keep or to exclude with `onDecide`. */
  setAside?: readonly SetAsideRow[];
  onDecide?: (row: SetAsideRow, decision: 'keep' | 'exclude') => Promise<ConfirmResult>;
  /** The months of a transfer for a tenant (R4, plan 33). */
  monthsFor: (
    row: MovementRow,
    tenantId: string,
  ) => Promise<{ months: RentMonth[]; proposed: YearMonth[] }>;
  /** Parts of the chosen months, from the core: the effect shown before confirming. */
  partsOf: (
    months: readonly RentMonth[],
    chosen: readonly YearMonth[],
    amount: Cents,
  ) => {
    parts: { forMonth: YearMonth; amount: Cents }[];
    leftover: Cents;
    /** Chosen months that take nothing. */
    ignored: YearMonth[];
  };
  onConfirmMonths: (
    row: MovementRow,
    input: { tenantId: string; chosen: readonly YearMonth[]; rememberPayer: boolean },
  ) => Promise<ConfirmResult>;
  onConfirmBill: (row: MovementRow) => Promise<ConfirmResult>;
  /** «Non è questa bolletta» (#39): the proposed bill is set aside; `text` is the toast or the reason. */
  onRejectBill: (
    row: MovementRow,
  ) => Promise<{ ok: boolean; text: string; undo?: readonly string[] }>;
  /** A transfer between two accounts, with the purpose the person chose (plan 47). */
  onConfirmTransfer: (
    row: MovementRow,
    input: {
      purpose: TransferPurpose;
      otherLegId?: string;
      rememberPair: boolean;
      asNew?: true;
    },
  ) => Promise<ConfirmResult>;
  /** An outgoing classified: what it is and of which apartment (plan 48). */
  onConfirmExpense: (
    row: MovementRow,
    input: { kind: OutgoingKind; apartmentId: string; rememberRule: boolean; f24: boolean },
  ) => Promise<ConfirmResult>;
  /** An outgoing paid to a tenant (plan 54). */
  onConfirmTenant: (row: MovementRow, input: TenantPaymentChoice) => Promise<ConfirmResult>;
  /** `wrote` gets the operations written, for «Annulla» in the message (R518). */
  onExclude: (ids: readonly string[], reason: ExcludeReason, wrote?: string[]) => Promise<string[]>;
  toast: Toast;
  /** Something was written: the list is read again. */
  onDone: () => void;
}

const INCOME_REASONS = TEXT.incomeReasons;
const MATCH_REASONS = TEXT.matchReasons;
const TRANSFER_REASONS = TEXT.transferReasons;
/** The purposes of a transfer, in the order of the choice, each with what it does to the balance. */
const PURPOSES = TEXT.purposes;
/** What is in sight, and the reason in the tip of the state (R543). */
const OUTGOING_REASONS = TEXT.outgoingReasons;
/** The kinds of an outgoing, in the order of the choice. */
export const OUTGOING_KINDS: Record<OutgoingKind, string> = TEXT.outgoingKinds;
/** What an outgoing to a tenant is, in the order of the choice, each with what it does. */
const TENANT_KINDS = TEXT.tenantKinds;
export const EXCLUDE_REASONS: Record<ExcludeReason, string> = TEXT.excludeReasons;

/** The words of a refusal of the core, by its code; one it does not know is said in general. */
const refusal = (reason: string): string =>
  Object.hasOwn(TEXT.refusals, reason) ? TEXT.refusals[reason as Refusal] : TEXT.notConfirmed;

function amountCell(amount: Cents): HTMLElement {
  return el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));
}

/**
 * The sign of a state, its word in the legend of the column (choice 19, R603); `label` names it
 * when it is not inside a button that does.
 */
function status(kind: Exclude<SignKind, 'dash'> = 'todo', label?: string): HTMLElement {
  const node = el('span', 'status status-todo');
  const mark = el('span', `sign sign-${kind}`);
  mark.setAttribute('aria-hidden', 'true');
  node.append(mark);
  if (label !== undefined) {
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', label);
  }
  return node;
}

/** The state of a row as the button of its reasons, shown on hover and on focus (R543). */
function statusWhy(
  label: string,
  id: string,
  reasons: readonly string[],
  kind: Exclude<SignKind, 'dash'> = 'todo',
): HTMLElement {
  return infoTip(label, id, reasons, 'below', status(kind));
}

/** A list of movements to read, its name in sight and what it means behind «i»; nothing to do. */
function noticeOf(
  label: string,
  id: string,
  text: string,
  items: readonly MissingDocument[],
): HTMLElement[] {
  if (items.length === 0) return [];
  const box = el('section', 'missing-note');
  box.setAttribute('aria-label', label);
  const list = el('ul', 'missing-documents');
  for (const m of items) {
    list.append(
      el(
        'li',
        '',
        `${day(m.date)} · ${m.apartmentName} · ${formatEuro(m.amount)} · ${m.description}`,
      ),
    );
  }
  box.append(withInfo(el('span', 'list-title', label), id, [text]), list);
  return [box];
}

/** «Documento mancante» (R-G19): what the core lists, only to read; nothing to do here. */
function missingNotice(missing: readonly MissingDocument[]): HTMLElement[] {
  return noticeOf(TEXT.missingLabel, 'mancanti-info', TEXT.missing(missing.length), missing);
}

/**
 * «Righe messe da parte» (audit BANK-1; user1, 30 Dec 2026): the rows an import held, each with
 * the stored movement it looks like, and «Tieni» or «Escludi». What they are and how a mistake
 * is repaired is behind the «i» of its title; that neither action has an «Annulla» stays in
 * sight, as every warning of the moment of acting (R542); a refusal is said on its row. Nothing,
 * title included, without rows.
 */
function setAsideList(input: MovementsInput): HTMLElement[] {
  const { setAside = [], onDecide } = input;
  if (setAside.length === 0 || onDecide === undefined) return [];
  const box = el('section', 'set-aside');
  box.setAttribute('aria-label', TEXT.setAsideLabel);
  const [, dateHead, movementHead, amountHead, , actionHead] = TEXT.head;
  const headRow = el('tr');
  for (const [label, cls] of [
    [dateHead, ''],
    [movementHead, ''],
    [amountHead, 'num'],
    [actionHead, 'visually-hidden-th'],
  ] as const) {
    const th = el('th', cls);
    th.scope = 'col';
    th.append(cls === 'visually-hidden-th' ? el('span', 'visually-hidden', label) : label);
    headRow.append(th);
  }
  const head = el('thead');
  head.append(headRow);
  const body = el('tbody');
  // Every decision rewrites the record of its statement: one at a time, the others wait.
  const buttons: HTMLButtonElement[] = [];
  const hold = (on: boolean): void => {
    for (const b of buttons) b.disabled = on;
  };
  for (const row of setAside) {
    const what = el('td');
    const like = row.reason === 'pending' ? TEXT.setAsidePending : TEXT.setAsideTwins(row.twins);
    // A refusal under the words of its row, where a sentence has room (the actions do not wrap).
    const problem = el('p', 'field-error');
    problem.setAttribute('role', 'alert');
    what.append(
      el('span', 'list-title', row.description),
      el('span', 'list-detail', TEXT.accountOf(row.apartmentName)),
      ...(like === '' ? [] : [el('span', 'list-detail', like)]),
      problem,
    );
    const action = el('td', 'action');
    for (const [decision, label, name, done] of [
      ['keep', TEXT.keep, TEXT.keepOf, TEXT.kept],
      ['exclude', TEXT.excludeRow, TEXT.excludeSetAsideOf, TEXT.setAsideExcluded],
    ] as const) {
      const button = el('button', 'btn-link row-action', label);
      button.type = 'button';
      button.setAttribute(
        'aria-label',
        name(day(row.date), formatEuro(row.amount), row.description),
      );
      button.addEventListener('click', () => {
        hold(true);
        problem.textContent = '';
        const again = (text: string): void => {
          hold(false);
          button.focus();
          problem.textContent = text;
        };
        onDecide(row, decision).then(
          (result) => {
            if (result.status !== 'done') {
              again(refusal(result.reason));
              return;
            }
            // No «Annulla» in the message: a decision has none («i»).
            input.toast(done);
            input.onDone();
          },
          (error: unknown) => again(readOnlyText(error) ?? TEXT.notSaved),
        );
      });
      buttons.push(button);
      action.append(button);
    }
    const amount = el('td', 'num');
    amount.append(amountCell(row.amount));
    const tr = el('tr');
    tr.append(el('td', 'date', day(row.date)), what, amount, action);
    body.append(tr);
  }
  const table = el('table', 'table movements-table');
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  box.append(
    withInfo(
      el('span', 'list-title', TEXT.setAsideLabel),
      'messe-da-parte-info',
      TEXT.setAsideInfo,
    ),
    el('p', 'muted', TEXT.setAsideUndo),
    wrap,
  );
  return [box];
}

export function renderMovements(outlet: HTMLElement, input: MovementsInput): void {
  const { rows } = input;
  const aside = setAsideList(input);
  const notice = [
    ...missingNotice(input.missing ?? []),
    ...noticeOf(TEXT.heldLabel, 'trattenute-info', TEXT.held, input.held ?? []),
    ...aside,
  ];
  const selected = new Set<string>();
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');

  if (rows.length === 0) {
    // Nothing to do: Robin sleeps, as in «Documenti» (R573); not over rows set aside to decide.
    outlet.replaceChildren(
      ...notice,
      ...(aside.length > 0
        ? []
        : [robinBox('sleep', el('h2', '', REVIEW.nothing), el('p', 'muted', TEXT.nothing))]),
    );
    return;
  }

  // The bar of the selection: «Escludi con motivo».
  // R606: it comes with the first tick and takes no room before (movements.css).
  const bar = el('div', 'selection-bar movements-selection');
  const count = el('span', 'selection-count', TEXT.selected(0));
  // The count for a screen reader, in a status that is there before the bar: a live region that
  // has just appeared is often not read, and the first tick would be the silent one.
  const said = el('p', 'visually-hidden selection-said');
  said.setAttribute('role', 'status');
  // A failed exclusion is said in the bar, beside its button: above a long table it is out of sight.
  const barProblem = el('p', 'field-error');
  barProblem.setAttribute('role', 'alert');
  const reason = el('select', 'field-input select-small');
  reason.setAttribute('aria-label', TEXT.reason);
  for (const [value, label] of Object.entries(EXCLUDE_REASONS)) {
    const option = el('option', '', label);
    option.value = value;
    reason.append(option);
  }
  const exclude = el('button', 'btn btn-small btn-secondary', TEXT.exclude);
  exclude.type = 'button';
  exclude.disabled = true;
  const refreshBar = (): void => {
    // One movement with an exclusion proposed: its reason, as the row says.
    const [only] = selected;
    const proposal =
      selected.size === 1 ? rows.find((r) => r.transactionId === only)?.proposal : undefined;
    if (proposal?.kind === 'exclude') reason.value = proposal.suggested;
    count.textContent = TEXT.selected(selected.size);
    said.textContent = selected.size === 0 ? '' : TEXT.selected(selected.size);
    exclude.disabled = excluding || selected.size === 0;
    // Choice 21 (R603): the bar only with a tick.
    bar.hidden = selected.size === 0;
  };
  // While an exclusion is on its way the boxes still answer: the button does not, and what comes
  // back is read against what was sent.
  let excluding = false;
  exclude.addEventListener('click', () => {
    const ids = [...selected];
    excluding = true;
    exclude.disabled = true;
    barProblem.textContent = '';
    const wrote: string[] = [];
    input.onExclude(ids, reason.value as ExcludeReason, wrote).then(
      (left) => {
        const done = ids.length - left.length;
        excluding = false;
        const failed = left.length === 0 ? [] : [TEXT.notExcluded(left.length)];
        // Nothing was excluded: an error in the page, not a message of something done, and the
        // selection stays.
        if (done === 0) {
          exclude.disabled = selected.size === 0;
          exclude.focus();
          barProblem.textContent = failed.join('');
          return;
        }
        // One message, as the page is drawn again: it says both what was done and what was not.
        told(input.toast, [TEXT.excluded(done), ...failed].join(' '), wrote);
        input.onDone();
      },
      (error: unknown) => {
        excluding = false;
        exclude.disabled = selected.size === 0;
        exclude.focus();
        barProblem.textContent = readOnlyText(error) ?? TEXT.excludeFailed;
      },
    );
  });
  bar.append(count, el('span', 'spacer'), reason, exclude, barProblem);
  bar.hidden = true;

  const effect = el('section', 'effect');

  const table = el('table', 'table movements-table');
  const head = el('thead');
  const headRow = el('tr');
  const [selectHead, dateHead, movementHead, amountHead, proposalHead, actionHead] = TEXT.head;
  for (const [label, cls] of [
    [selectHead, 'visually-hidden-th'],
    [dateHead, ''],
    [movementHead, ''],
    [amountHead, 'num'],
    [proposalHead, 'state'],
    [actionHead, 'visually-hidden-th'],
    // «⋯» in a column of its own, as in «Scadenze e pagamenti»: the links line up.
    [REVIEW.moreActions, 'visually-hidden-th more'],
  ] as const) {
    // Choice 19 (R603): the state is a sign; its words are in the legend of the column.
    if (cls === 'state') {
      headRow.append(
        legendHeader(
          label,
          'movements-legend',
          legendOf([
            ['todo', TEXT.toConfirm],
            ['todo', TEXT.toClassify],
            ['todo', TEXT.toExclude],
            ['partial', TEXT.differentAmount],
          ]),
        ),
      );
      continue;
    }
    const th = el('th', cls);
    th.scope = 'col';
    th.append(cls.startsWith('visually-hidden-th') ? el('span', 'visually-hidden', label) : label);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el('tbody');

  for (const row of rows) {
    const tr = el('tr');
    const check = el('input');
    check.type = 'checkbox';
    // The box inside a target of 32 px (REGOLE §6).
    const target = el('label', 'check-target');
    target.append(check);
    check.setAttribute('aria-label', TEXT.selectRow(day(row.date), formatEuro(row.amount)));
    check.addEventListener('change', () => {
      if (check.checked) selected.add(row.transactionId);
      else selected.delete(row.transactionId);
      const appears = bar.hidden;
      refreshBar();
      // The bar has just come over the bottom of the window: the row ticked goes above it if it
      // was under it (`scroll-padding-bottom`, movements.css); a row already clear does not move.
      if (appears && !bar.hidden) tr.scrollIntoView({ block: 'nearest' });
    });
    const what = el('td');
    what.append(
      el(
        'span',
        'list-title',
        [row.description, row.counterparty].filter((x) => x !== undefined && x !== '').join(' · '),
      ),
      el('span', 'list-detail', TEXT.accountOf(row.apartmentName)),
    );
    const proposal = el('td');
    const action = el('td', 'action');
    // The actions of the row: the first in the cell, the others in «⋯» (REGOLE «Tabelle»). Each
    // gets what opened it, to disable it and to give the keyboard back to it.
    const acts: (readonly [string, string, (opener: HTMLButtonElement) => void])[] = [];
    const p = row.proposal;
    const whyId = `perche-${row.transactionId}`;
    if (p.kind === 'income') {
      const who = p.noGuess ? '' : TEXT.either(p.tenants.map((t) => t.name));
      // Past two names the row says to choose; the names are in the tip (R543).
      const many = !p.noGuess && p.tenants.length > 2;
      proposal.append(
        statusWhy(TEXT.toConfirm, whyId, [...(many ? [who] : []), INCOME_REASONS[p.reason]]),
        el(
          'span',
          'list-detail',
          p.noGuess || p.tenants.length === 0 || many ? TEXT.tenantToChoose : who,
        ),
      );
      if (row.amount > 0 && p.tenants.length > 0) {
        acts.push([
          TEXT.chooseMonths,
          TEXT.chooseMonthsOf(day(row.date), formatEuro(row.amount)),
          (opener) => {
            // Open already on this transfer: what was chosen stays.
            // (After a failed reading of the months the click reads them again.)
            const shown = effect.querySelector<HTMLElement>('h2');
            const failed = effect.querySelector('.months-failed') !== null;
            // (The panel of «Classifica» on this row is another: it gives way.)
            const months = effect.querySelector('#spesa-tipo') === null;
            if (tr.classList.contains('current') && shown !== null && !failed && months) {
              shown.focus();
              return;
            }
            problem.textContent = '';
            void openMonths(row, effect, input, tr, opener);
          },
        ]);
      }
      const { refund } = p;
      if (refund !== undefined) {
        // A new IBAN may as well be a supplier giving money back (R-G19): both ways are offered.
        acts.push([
          TEXT.classify,
          TEXT.classifyOf(day(row.date), formatEuro(row.amount)),
          (opener) => {
            const shown = effect.querySelector<HTMLElement>('h2');
            if (
              tr.classList.contains('current') &&
              shown !== null &&
              effect.querySelector('#spesa-tipo') !== null
            ) {
              shown.focus();
              return;
            }
            problem.textContent = '';
            openExpense({ ...row, proposal: refund }, effect, input, tr, opener);
          },
        ]);
      }
    } else if (p.kind === 'match') {
      const diff = -row.amount - p.expected;
      proposal.append(
        // Other than expected: the same shape as in «Bollette» (signs.ts).
        p.reason === 'amount-differs' || (p.reason === 'undone' && diff !== 0)
          ? statusWhy(TEXT.differentAmount, whyId, [MATCH_REASONS[p.reason]], 'partial')
          : statusWhy(TEXT.toConfirm, whyId, [MATCH_REASONS[p.reason]]),
        // What matching does stays in sight, as the warnings of the moment of acting (R542).
        el(
          'span',
          'list-detail',
          TEXT.matchLine(
            p.what,
            formatEuro(p.expected),
            diff === 0
              ? undefined
              : `${diff > 0 ? '+' : '-'} ${formatEuro(Math.abs(diff) as Cents)}`,
            p.replacesClass === true,
          ),
        ),
      );
      // A write straight away: its opener waits, and has the keyboard back after a refusal.
      const write =
        (
          run: () => Promise<{ text?: string; done: boolean; undo?: readonly string[] }>,
          failed: string,
        ) =>
        (opener: HTMLButtonElement): void => {
          opener.disabled = true;
          problem.textContent = '';
          const again = (text: string): void => {
            opener.disabled = false;
            opener.focus();
            problem.textContent = text;
          };
          run().then(
            (result) => {
              if (!result.done) {
                again(result.text ?? '');
                return;
              }
              told(input.toast, result.text ?? '', result.undo);
              input.onDone();
            },
            (error: unknown) => again(readOnlyText(error) ?? failed),
          );
        };
      // An instalment of another amount is never confirmed (the core refuses): no action.
      if (!(p.itemType === 'instalment' && diff !== 0)) {
        acts.push([
          TEXT.match,
          TEXT.matchTo(p.what),
          write(
            () =>
              input
                .onConfirmBill(row)
                .then((result) =>
                  result.status === 'done'
                    ? { done: true, text: TEXT.matched(p.what), undo: result.undo }
                    : { done: false, text: refusal(result.reason) },
                ),
            TEXT.matchFailed,
          ),
        ]);
      }
      // «Non è questa bolletta» (#39): on every proposal, also when «Abbina» is not offered.
      acts.push([
        TEXT.notThisBill,
        TEXT.notThisBillOf(p.what),
        write(
          () =>
            input.onRejectBill(row).then((result) => ({
              done: result.ok,
              text: result.text,
              ...(result.undo === undefined ? {} : { undo: result.undo }),
            })),
          TEXT.notSaved,
        ),
      ]);
    } else if (p.kind === 'transfer') {
      proposal.append(
        statusWhy(TEXT.toConfirm, whyId, [TRANSFER_REASONS[p.reason]]),
        el('span', 'list-detail', TEXT.transferLine(p.from, p.to)),
      );
      // A short word, as «Abbina»: the row says it is a transfer, the full name is for a screen reader.
      acts.push([
        TEXT.confirm,
        TEXT.confirmTransferOf(day(row.date), formatEuro(row.amount)),
        (opener) => {
          // Open already on this transfer: what was chosen stays.
          const shown = effect.querySelector<HTMLElement>('h2');
          if (tr.classList.contains('current') && shown !== null) {
            shown.focus();
            return;
          }
          problem.textContent = '';
          openTransfer(row, effect, input, tr, opener);
        },
      ]);
    } else if (p.kind === 'outgoing') {
      proposal.append(
        statusWhy(TEXT.toClassify, whyId, [OUTGOING_REASONS[p.reason][1]]),
        el('span', 'list-detail', OUTGOING_REASONS[p.reason][0]),
      );
      acts.push([
        TEXT.classify,
        TEXT.classifyOf(day(row.date), formatEuro(row.amount)),
        (opener) => {
          // Open already on this movement: what was chosen stays.
          const shown = effect.querySelector<HTMLElement>('h2');
          if (tr.classList.contains('current') && shown !== null) {
            shown.focus();
            return;
          }
          problem.textContent = '';
          openExpense(row, effect, input, tr, opener);
        },
      ]);
    } else if (p.kind === 'exclude') {
      proposal.append(
        status('todo', TEXT.toExclude),
        el('span', 'list-detail', TEXT.staleRow(EXCLUDE_REASONS[p.suggested])),
      );
      // Choice 21 (R603): the row has its own way out, the same write as the bar.
      acts.push([
        TEXT.excludeRow,
        TEXT.excludeRowOf(day(row.date), formatEuro(row.amount)),
        (opener) => {
          problem.textContent = '';
          openExclude(row, effect, input, tr, opener);
        },
      ]);
    }
    const [first, ...rest] = acts;
    if (first !== undefined) {
      const [label, name, run] = first;
      const link = el('button', 'btn-link row-action', label);
      link.type = 'button';
      link.setAttribute('aria-label', name);
      link.addEventListener('click', () => run(link));
      action.append(link);
    }
    const more = el('td', 'more');
    if (rest.length > 0) {
      more.append(
        rowMenu(
          movementLine(row),
          rest.map(([label, , run]) => [label, (opener) => run(opener as HTMLButtonElement)]),
        ),
      );
    }
    const cells = [
      el('td'),
      el('td', 'date', day(row.date)),
      what,
      el('td', 'num'),
      proposal,
      action,
      more,
    ];
    cells[0]?.append(target);
    cells[3]?.append(amountCell(row.amount));
    tr.append(...cells);
    body.append(tr);
  }
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);

  // The bar after the table: showing it moves no row, and the keyboard finds it after the rows.
  outlet.replaceChildren(...notice, problem, said, wrap, bar, effect);
}

/**
 * The panel right under the row of the movement of `tr` (in a row of its own, hidden while empty): its title, the movement it is about (named
 * here and marked on its row), where a refusal is said, and how it closes (Esc too), giving the
 * keyboard back to what opened it. One panel at a time: the mark of another row goes.
 */
function openEffect(
  effect: HTMLElement,
  tr: HTMLElement,
  opener: HTMLElement,
  heading: string,
  what: string,
): {
  title: HTMLElement;
  about: HTMLElement;
  problem: HTMLElement;
  close: () => void;
  hold: (on: boolean) => void;
} {
  const title = el('h2', '', heading);
  title.tabIndex = -1;
  const about = el('p', 'muted', what);
  const unmark = (line: Element): void => {
    line.classList.remove('current');
    line.removeAttribute('aria-current');
  };
  for (const other of tr.parentElement?.querySelectorAll('tr.current') ?? []) unmark(other);
  tr.classList.add('current');
  tr.setAttribute('aria-current', 'true');
  // Under its row: a panel under the whole table was far from the movement it is about.
  let holder = effect.closest('tr');
  if (holder === null) {
    holder = el('tr', 'effect-row');
    const cell = el('td');
    cell.colSpan = tr.children.length;
    cell.append(effect);
    holder.append(cell);
  }
  if (tr.nextElementSibling !== holder) tr.after(holder);
  // While a confirmation is written (audit SCREENS-6): no Esc, as `formPanel` (audit M14), and
  // «Annulla» off too, so a refusal that comes back is still said in the panel.
  let held = false;
  const hold = (on: boolean): void => {
    held = on;
    for (const cancel of effect.querySelectorAll<HTMLButtonElement>(
      '.review-actions .btn-secondary',
    )) {
      cancel.disabled = on;
    }
  };
  const close = (): void => {
    if (held) return;
    effect.replaceChildren();
    effect.onkeydown = null;
    unmark(tr);
    opener.focus();
  };
  effect.onkeydown = (event) => {
    if (event.key === 'Escape') close();
  };
  // The refusals of the confirmation, beside its button.
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');
  return { title, about, problem, close, hold };
}

/** A required choice of a panel: its label with «*», tied to its list. */
function select(
  id: string,
  label: string,
  options: readonly (readonly [string, string])[],
  value: string,
): Choice {
  const node = el('select', 'field-input');
  node.id = id;
  node.setAttribute('aria-required', 'true');
  for (const [key, text] of options) {
    const option = el('option', '', text);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  const name = el('label', 'field-label', TEXT.required(label));
  name.htmlFor = id;
  // Choice 10 (R603): what is missing is said under the field, as in `formPanel`.
  const error = el('p', 'field-error');
  error.id = `${id}-errore`;
  error.setAttribute('role', 'alert');
  node.setAttribute('aria-describedby', error.id);
  const wrap = el('div', 'field');
  wrap.append(name, node, error);
  const say = (text: string): void => {
    error.textContent = text;
    if (text === '') node.removeAttribute('aria-invalid');
    else node.setAttribute('aria-invalid', 'true');
  };
  node.addEventListener('change', () => say(''));
  return { wrap, node, say };
}

/** A required choice of a panel: its box, its list, and what says under it what is missing. */
interface Choice {
  wrap: HTMLElement;
  node: HTMLSelectElement;
  say: (text: string) => void;
}

/**
 * Choice 10 (R603): the confirmation stays on; pressed with a choice left empty, each empty one
 * says so under it, the first gets the keyboard, and nothing is sent. `true`: something misses.
 */
function missingChoices(fields: readonly (readonly [Choice | undefined, boolean])[]): boolean {
  let first: Choice | undefined;
  for (const [field, missing] of fields) {
    field?.say(missing ? TEXT.missingChoice : '');
    if (missing && first === undefined) first = field;
  }
  first?.node.focus();
  return first !== undefined;
}

/**
 * Choice 23 (R603): «Spesa · Pagamento a inquilino», at the top of both panels of an outgoing;
 * the other choice swaps the panel. Its radios, to switch off while a confirmation is on its way.
 */
function outgoingWay(
  current: 'expense' | 'tenant',
  go: () => void,
): { node: HTMLElement; radios: HTMLInputElement[] } {
  const node = el('fieldset', 'segmented');
  node.append(el('legend', 'visually-hidden', TEXT.outgoingWay));
  const radios = (
    [
      ['expense', TEXT.isExpense],
      ['tenant', TEXT.toTenant],
    ] as const
  ).map(([value, words]) => {
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'uscita-modo';
    radio.value = value;
    radio.checked = value === current;
    if (value !== current) radio.addEventListener('change', go);
    const option = el('label');
    option.append(radio, el('span', '', words));
    node.append(option);
    return radio;
  });
  return { node, radios };
}

/** The panel as a form, as every other panel: Enter in a field confirms, when it can (REGOLE). */
function formOf(
  confirm: HTMLButtonElement,
  run: () => void,
  parts: readonly HTMLElement[],
): HTMLFormElement {
  const form = el('form', 'effect-form');
  form.noValidate = true;
  confirm.type = 'submit';
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!confirm.disabled) run();
  });
  form.append(...parts);
  return form;
}

/** A box to tick with its words, in one row. */
function checkRow(
  id: string,
  words: string,
  checked: boolean,
): { row: HTMLElement; node: HTMLInputElement } {
  const node = el('input');
  node.type = 'checkbox';
  node.id = id;
  node.checked = checked;
  const label = el('label', '', words);
  label.htmlFor = id;
  const row = el('div', 'check-row');
  row.append(node, label);
  return { row, node };
}

/** The day, amount and account of a movement, in one short line (R590, R592). */
const movementLine = (row: MovementRow): string =>
  TEXT.movementLine(day(row.date), formatEuro(row.amount), row.apartmentName);

/** Adds `id` to what describes `node`, after what is already there. */
function describedBy(node: HTMLElement, id: string): void {
  const before = (node.getAttribute('aria-describedby') ?? '').split(' ').filter((x) => x !== '');
  // The error of a choice (choice 10) stays last, as in `fieldOf`.
  const error = `${node.id}-errore`;
  const rest = before.filter((x) => x !== error);
  node.setAttribute(
    'aria-describedby',
    [...rest, id, ...(before.includes(error) ? [error] : [])].join(' '),
  );
}

/** The «i» of a field beside its label (R543, R592): what it means, out of sight. */
function fieldInfo(
  field: { wrap: HTMLElement; node: HTMLElement },
  name: string,
  id: string,
  paragraphs: readonly string[],
): void {
  const label = field.wrap.querySelector('label');
  if (label === null) return;
  const head = el('div', 'title-info');
  label.replaceWith(head);
  head.append(label, infoTip(INFO.about(name), id, paragraphs));
  describedBy(field.node, id);
}

/** The «i» of a box to tick, after its short words (R590, R592). */
function boxInfo(
  box: { row: HTMLElement; node: HTMLElement },
  name: string,
  id: string,
  paragraphs: readonly string[],
): void {
  box.row.append(infoTip(INFO.about(name), id, paragraphs));
  describedBy(box.node, id);
}

/** Each choice with what it does, for an «i»: «Label»: what it does. */
const meanings = (choices: readonly (readonly [label: string, effect: string])[]): string[] =>
  choices.map(([label, effect]) => TEXT.meaning(label, effect));

/**
 * An outgoing classified (plan 48): what it is, of which apartment, whether it is an F24, the
 * counterparty remembered. It only says what the expense is: no cost in the settlement, no payment.
 */
function openExpense(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
  /** Opened from the switch of the other panel: the keyboard stays on it. */
  fromSwitch = false,
): void {
  if (row.proposal.kind !== 'outgoing') return;
  const p = row.proposal;
  const { title, about, problem, close, hold } = openEffect(
    effect,
    tr,
    opener,
    TEXT.classifyTitle,
    movementLine(row),
  );
  // A refund coming in (R-G19): no F24, and the balance the other way round.
  const incoming = row.amount > 0;
  // Explanations behind an «i», data first (R590, user1).
  const heading = withInfo(title, 'spesa-info', [TEXT.expenseInfo(incoming)]);
  // No kind is Robin's to choose: the one the core suggests only comes first.
  const kinds = (Object.keys(OUTGOING_KINDS) as OutgoingKind[]).sort(
    (a, b) => Number(b === p.suggested) - Number(a === p.suggested),
  );
  const kind = select(
    'spesa-tipo',
    TEXT.type,
    [['', TEXT.chooseType], ...kinds.map((k) => [k, OUTGOING_KINDS[k]] as const)],
    '',
  );
  // Said by the bank profile, or by hand where the profile has no words for it. It comes
  // first: it takes the kind away, and the reason is said under it.
  const f24 = checkRow('spesa-f24', TEXT.isF24, p.f24);
  boxInfo(f24, TEXT.isF24, 'spesa-f24-aiuto', [TEXT.f24Info]);
  const taxBox = el('div', 'field');
  taxBox.append(f24.row);
  // The one of the account, when it is still in the group; else the person says which.
  const inGroup = p.apartments.some((a) => a.id === row.apartmentId);
  const flat = select(
    'spesa-appartamento',
    TEXT.apartment,
    [
      ...(inGroup ? [] : [['', TEXT.chooseApartment] as const]),
      ...p.apartments.map((a) => [a.id, a.name] as const),
    ],
    inGroup ? row.apartmentId : '',
  );
  const does = el('p', 'field-help');
  does.id = 'spesa-appartamento-effetto';
  does.setAttribute('aria-live', 'polite');
  describedBy(flat.node, does.id);
  flat.node.after(does);
  const remember = p.canRemember
    ? checkRow(
        'spesa-ricorda',
        TEXT.rememberCounterparty,
        // On for money coming in too (R517, user1: answer 14), and it can be unticked.
        true,
      )
    : undefined;
  remember?.row.append(
    infoTip(INFO.about(TEXT.rememberCounterparty), 'spesa-ricorda-aiuto', [
      // A rule may already be there (one cancelled, or several in conflict): a different one
      // is closed by the new one, which then starts on this movement.
      TEXT.rememberInfo(incoming, p.reason === 'rule-conflict' || p.reason === 'undone'),
    ]),
  );
  remember?.node.setAttribute('aria-describedby', 'spesa-ricorda-aiuto');
  const confirm = el('button', 'btn btn-primary', TEXT.classifyTitle);
  const parts: HTMLElement[] = [
    heading,
    about,
    ...(incoming ? [] : [taxBox]),
    kind.wrap,
    flat.wrap,
  ];
  const way = outgoingWay('expense', () => openTenantPayment(row, effect, input, tr, opener, true));
  if (p.tenants.length > 0) parts.splice(2, 0, way.node);
  if (p.toTenant) {
    // Only part of these are told (a payer known by its IBAN): the intro says it for the rest.
    const warning = el('p', 'giro-warning', TEXT.tenantWarning(p.tenants.length > 0));
    warning.id = 'spesa-avviso';
    warning.setAttribute('role', 'note');
    confirm.setAttribute('aria-describedby', warning.id);
    parts.push(warning);
  }
  if (remember !== undefined) parts.push(remember.row);

  // What the person chose before saying «F24», given back when they take it away.
  let chosen = '';
  // A confirmation on its way is not sent again, nor changed.
  let busy = false;
  const update = (): void => {
    const tax = f24.node.checked;
    // An F24 is always «Tasse» (the core refuses any other) and never leaves a rule.
    if (tax) kind.node.value = 'tasse';
    // A value Robin put there answers what was missing (round 1, m2).
    if (kind.node.value !== '') kind.say('');
    kind.node.disabled = busy || tax;
    f24.node.disabled = flat.node.disabled = busy;
    for (const radio of way.radios) radio.disabled = busy;
    if (remember !== undefined) {
      remember.row.hidden = tax;
      remember.node.disabled = busy;
    }
    const name = p.apartments.find((a) => a.id === flat.node.value)?.name ?? '';
    const own = flat.node.value === row.apartmentId;
    // Who is owed: the apartment of the account, when the group still has it.
    does.textContent =
      flat.node.value === '' ? '' : TEXT.expenseEffect(tax, own, incoming, name, row.apartmentName);
    confirm.disabled = busy;
    hold(busy);
  };
  kind.node.addEventListener('change', () => {
    chosen = kind.node.value;
    update();
  });
  f24.node.addEventListener('change', () => {
    if (!f24.node.checked) kind.node.value = chosen;
    update();
  });
  flat.node.addEventListener('change', update);
  const run = (): void => {
    if (
      missingChoices([
        [kind, kind.node.value === ''],
        [flat, flat.node.value === ''],
      ])
    )
      return;
    const tax = f24.node.checked;
    const choice = {
      kind: kind.node.value as OutgoingKind,
      apartmentId: flat.node.value,
      rememberRule: remember !== undefined && !tax && remember.node.checked,
      f24: tax,
    };
    busy = true;
    update();
    problem.textContent = '';
    const again = (text: string): void => {
      busy = false;
      update();
      confirm.focus();
      problem.textContent = text;
    };
    input.onConfirmExpense(row, choice).then(
      (result) => {
        if (result.status === 'done') {
          told(input.toast, TEXT.classified(result.remembered === true), result.undo);
          input.onDone();
        } else again(refusal(result.reason));
      },
      (error: unknown) => again(readOnlyText(error) ?? TEXT.confirmFailed),
    );
  };
  const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  parts.push(el('p', 'field-help', TEXT.requiredField), problem, buttons);
  effect.replaceChildren(formOf(confirm, run, parts));
  update();
  if (fromSwitch) way.radios[0]?.focus();
  else title.focus();
}

/** An outgoing paid to a tenant (plan 54): to whom, what it is, the month where it counts. */
function openTenantPayment(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
  /** Opened from the switch of the other panel: the keyboard stays on it. */
  fromSwitch = false,
): void {
  if (row.proposal.kind !== 'outgoing') return;
  const p = row.proposal;
  const { title, about, problem, close, hold } = openEffect(
    effect,
    tr,
    opener,
    TEXT.tenantTitle,
    movementLine(row),
  );
  // Data in sight, explanations behind an «i» (R592, user1).
  const heading = withInfo(title, 'pagamento-info', [TEXT.tenantInfo]);
  const way = outgoingWay('tenant', () => openExpense(row, effect, input, tr, opener, true));
  // Nobody and nothing is chosen for the person, even when there is one tenant only.
  const who = select(
    'pagamento-inquilino',
    TEXT.tenant,
    [['', TEXT.chooseTenant], ...p.tenants.map((t) => [t.id, t.name] as const)],
    '',
  );
  const kind = select('pagamento-tipo', TEXT.what, [], '');
  fieldInfo(kind, TEXT.what, 'pagamento-tipo-info', meanings(Object.values(TENANT_KINDS)));
  const month = select('pagamento-mese', TEXT.month, [], '');
  const confirm = el('button', 'btn btn-primary', TEXT.recordPayment);
  let busy = false;
  const fill = (
    node: HTMLSelectElement,
    first: string,
    options: readonly (readonly [string, string])[],
  ): void => {
    const before = node.value;
    node.replaceChildren(
      ...[['', first] as const, ...options].map(([key, text]) => {
        const option = el('option', '', text);
        option.value = key;
        return option;
      }),
    );
    // What was chosen stays while it is still a choice.
    node.value = options.some(([key]) => key === before) ? before : '';
  };
  const settles = (k: TenantPaymentKind | ''): boolean => k === 'conguaglio' || k === 'insieme';
  const deposit = amountField('pagamento-caparra', true, undefined, {
    label: TEXT.depositReturned,
  });
  const settlement = amountField('pagamento-conguaglio', true, undefined, {
    label: TEXT.settlementRefunded,
    help: TEXT.splitHelp(formatEuro(Math.abs(row.amount) as Cents)),
  });
  let over = false;
  const warning = el('p', 'giro-warning');
  warning.setAttribute('role', 'status');
  const why = textInput('', () => {
    if (why.value.trim() !== '') note.say('');
  });
  const note = fieldOf('pagamento-nota', TEXT.note, why, {
    required: true,
    help: TEXT.noteHelp,
  });
  const tenant = () => p.tenants.find((t) => t.id === who.node.value);
  const chosen = (): TenantPaymentKind | '' => kind.node.value as TenantPaymentKind | '';
  const update = (): void => {
    const credits = tenant()?.credits ?? [];
    const present = tenant()?.months ?? [];
    fill(
      kind.node,
      TEXT.chooseWhat,
      (Object.keys(TENANT_KINDS) as TenantPaymentKind[])
        // A refund of rent is the one of an open credit: without any the core refuses it. A
        // settlement needs a month of presence, or the payment would count nowhere.
        .filter((k) => k !== 'rimborso' || credits.length > 0)
        .filter((k) => !settles(k) || who.node.value === '' || present.length > 0)
        .map((k) => [k, TENANT_KINDS[k][0]] as const),
    );
    const now = chosen();
    const asked = settles(now) || now === 'rimborso';
    fill(
      month.node,
      TEXT.chooseMonth,
      now === 'rimborso'
        ? credits.map((c) => [c.month, `${monthName(c.month)} · ${formatEuro(c.amount)}`] as const)
        : present.map((m) => [m, monthName(m)] as const),
    );
    month.wrap.hidden = !asked;
    // A month no longer asked is no longer missing (round 1, m2).
    if (!asked) month.say('');
    for (const f of [deposit, settlement]) f.wrap.hidden = now !== 'insieme';
    const credit =
      now === 'rimborso' ? credits.find((c) => c.month === month.node.value)?.amount : undefined;
    over = credit !== undefined && Math.abs(row.amount) > credit;
    warning.textContent = over && credit !== undefined ? TEXT.overCredit(formatEuro(credit)) : '';
    warning.hidden = !over;
    note.wrap.hidden = !over;
    for (const node of [who.node, kind.node, month.node, ...way.radios, why]) node.disabled = busy;
    for (const f of [deposit, settlement]) {
      const field = f.wrap.querySelector('input');
      if (field !== null) field.disabled = busy;
    }
    confirm.disabled = busy;
    hold(busy);
  };
  // The month means another thing with another tenant or kind: chosen again.
  for (const node of [who.node, kind.node]) {
    node.addEventListener('change', () => {
      month.node.value = '';
      update();
    });
  }
  month.node.addEventListener('change', update);
  const run = (): void => {
    const now = chosen();
    const asked = settles(now) || now === 'rimborso';
    if (
      missingChoices([
        [who, who.node.value === ''],
        [kind, now === ''],
        [month, asked && month.node.value === ''],
      ]) ||
      now === ''
    )
      return;
    let split: TenantPaymentChoice['split'];
    if (now === 'insieme') {
      const caparra = deposit.read();
      const conguaglio = settlement.read();
      if (caparra == null || conguaglio == null) return;
      if (caparra + conguaglio !== Math.abs(row.amount)) {
        problem.textContent = TEXT.splitMismatch(formatEuro(Math.abs(row.amount) as Cents));
        deposit.wrap.querySelector('input')?.focus();
        return;
      }
      split = { caparra, conguaglio };
    }
    const text = why.value.trim();
    if (over && !note.say(text === '' ? TEXT.writeNote : '')) return;
    const choice: TenantPaymentChoice = {
      tenantId: who.node.value,
      kind: now,
      ...(split === undefined ? {} : { split }),
      ...(over ? { note: text } : {}),
      ...(asked ? { month: month.node.value as YearMonth } : {}),
    };
    busy = true;
    update();
    problem.textContent = '';
    const again = (text: string): void => {
      busy = false;
      update();
      confirm.focus();
      problem.textContent = text;
    };
    input.onConfirmTenant(row, choice).then(
      (result) => {
        if (result.status === 'done') {
          told(
            input.toast,
            TEXT.tenantPaid(
              result.settlement === undefined ? undefined : settlementMessage(result.settlement),
            ),
            result.undo,
          );
          input.onDone();
        } else again(refusal(result.reason));
      },
      (error: unknown) => again(readOnlyText(error) ?? TEXT.confirmFailed),
    );
  };
  const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  effect.replaceChildren(
    formOf(confirm, run, [
      heading,
      about,
      way.node,
      who.wrap,
      kind.wrap,
      deposit.wrap,
      settlement.wrap,
      month.wrap,
      warning,
      note.wrap,
      el('p', 'field-help', TEXT.requiredField),
      problem,
      buttons,
    ]),
  );
  update();
  if (fromSwitch) way.radios[1]?.focus();
  else title.focus();
}

/** A transfer between two accounts: its purpose, its other movement, the pair remembered. */
function openTransfer(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): void {
  if (row.proposal.kind !== 'transfer') return;
  const p = row.proposal;
  const { title, about, problem, close, hold } = openEffect(
    effect,
    tr,
    opener,
    TEXT.transferTitle,
    TEXT.transferAbout(day(row.date), formatEuro(row.amount), p.from, p.to),
  );
  // The purpose is the person's to say: only the one the pair already has is there.
  const purpose = select(
    'giro-scopo',
    TEXT.purpose,
    [
      ['', TEXT.choosePurpose],
      ...(Object.keys(PURPOSES) as TransferPurpose[]).map((k) => [k, PURPOSES[k][0]] as const),
    ],
    p.purpose ?? '',
  );
  const does = el('p', 'field-help');
  does.id = 'giro-scopo-effetto';
  does.setAttribute('aria-live', 'polite');
  describedBy(purpose.node, does.id);
  purpose.node.after(does);
  // Only what touches the balance is said in sight; what each purpose does, behind the «i» (R592).
  fieldInfo(
    purpose,
    TEXT.purpose,
    'giro-scopo-info',
    p.sameFlat ? [TEXT.sameFlat] : meanings(Object.values(PURPOSES)),
  );

  const parts: HTMLElement[] = [title, about, purpose.wrap];
  // Several movements may be its other side: the person says which. No «none of these»: one that
  // names this account by its IBAN would be tied by the core at the next run anyway (R-G18).
  const leg =
    p.legs.length < 2
      ? undefined
      : select(
          'giro-gamba',
          TEXT.otherLeg,
          [
            ['', TEXT.chooseMovement],
            ...p.legs.map((l) => [l.id, `${day(l.date)} · ${l.description}`] as const),
          ],
          '',
        );
  // Come late: the same money as the transfer already there, or another one; the person says.
  const late =
    p.reason !== 'late-leg' || p.completes === undefined
      ? undefined
      : select(
          'giro-tardivo',
          TEXT.thisMovement,
          [
            ['', TEXT.choose],
            ['completa', TEXT.completesOf(day(p.completes.date))],
            ['nuovo', TEXT.another],
          ],
          '',
        );
  if (late !== undefined) {
    fieldInfo(late, TEXT.thisMovement, 'giro-tardivo-aiuto', [TEXT.lateInfo]);
    parts.push(late.wrap);
  }
  const [only] = p.legs;
  if (leg !== undefined) {
    // The way out when none is the one: a movement used elsewhere is no longer proposed here.
    fieldInfo(leg, TEXT.otherLeg, 'giro-gamba-aiuto', [TEXT.legInfo]);
    parts.push(leg.wrap);
  } else if (late === undefined && p.completes === undefined && only === undefined) {
    // Only what is known: none was found; when the core ties one by itself is behind the «i».
    const missing = el('p', 'title-info');
    missing.append(
      el('span', 'list-detail', TEXT.noLeg),
      infoTip(TEXT.aboutOtherLeg, 'giro-altro-info', [TEXT.otherLegInfo(TRANSFER_LEG_DAYS)]),
    );
    parts.push(missing);
  } else if (late === undefined) {
    parts.push(
      el(
        'p',
        'list-detail',
        p.completes !== undefined ? TEXT.completes : TEXT.goesWith(day(only?.date ?? '')),
      ),
    );
  }
  const confirm = el('button', 'btn btn-primary', TEXT.transferTitle);
  if (p.manual.length > 0) {
    // The core does not tie a repayment typed by hand to its movement: said, never decided here.
    const warning = el('p', 'giro-warning', TEXT.manualWarning(p.manual.map(day)));
    warning.id = 'giro-avviso';
    warning.setAttribute('role', 'note');
    // Heard on the way to the button too, not only read.
    confirm.setAttribute('aria-describedby', warning.id);
    parts.push(warning);
  }
  const pair = checkRow('giro-ricorda', TEXT.rememberPair, true);
  boxInfo(pair, TEXT.rememberPair, 'giro-ricorda-aiuto', [TEXT.rememberPairInfo]);
  const { row: rememberRow, node: remember } = pair;

  // A confirmation on its way is not sent again, whatever is changed meanwhile.
  let busy = false;
  const update = (): void => {
    const chosen = purpose.node.value as TransferPurpose | '';
    does.textContent = chosen === 'saldo' && !p.sameFlat ? PURPOSES.saldo[1] : '';
    confirm.disabled = busy;
    hold(busy);
    // What is on its way is what the panel shows.
    purpose.node.disabled = busy;
    if (leg !== undefined) leg.node.disabled = busy;
    if (late !== undefined) late.node.disabled = busy;
  };
  purpose.node.addEventListener('change', update);
  leg?.node.addEventListener('change', update);
  late?.node.addEventListener('change', update);
  const run = (): void => {
    if (
      missingChoices([
        [purpose, purpose.node.value === ''],
        [leg, leg?.node.value === ''],
        [late, late?.node.value === ''],
      ])
    )
      return;
    const otherLegId = leg?.node.value;
    busy = true;
    update();
    problem.textContent = '';
    const again = (text: string): void => {
      busy = false;
      update();
      confirm.focus();
      problem.textContent = text;
    };
    input
      .onConfirmTransfer(row, {
        purpose: purpose.node.value as TransferPurpose,
        ...(otherLegId === undefined ? {} : { otherLegId }),
        rememberPair: remember.checked,
        ...(late?.node.value === 'nuovo' ? { asNew: true as const } : {}),
      })
      .then(
        (result) => {
          if (result.status === 'done') {
            told(input.toast, TEXT.transferConfirmed, result.undo);
            input.onDone();
          } else again(refusal(result.reason));
        },
        (error: unknown) => again(readOnlyText(error) ?? TEXT.confirmFailed),
      );
  };
  const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  parts.push(rememberRow, el('p', 'field-help', TEXT.requiredField), problem, buttons);
  effect.replaceChildren(formOf(confirm, run, parts));
  update();
  title.focus();
}

/**
 * Choice 21 (R603): «Escludi» of a row «Da escludere», under it: the reason, the one proposed
 * chosen, and the same write as the bar with that row alone ticked.
 */
function openExclude(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): void {
  if (row.proposal.kind !== 'exclude') return;
  const { title, about, problem, close, hold } = openEffect(
    effect,
    tr,
    opener,
    TEXT.excludeTitle,
    movementLine(row),
  );
  const reason = select(
    'escludi-motivo',
    TEXT.reason,
    Object.entries(EXCLUDE_REASONS),
    row.proposal.suggested,
  );
  const confirm = el('button', 'btn btn-primary', TEXT.excludeTitle);
  const run = (): void => {
    confirm.disabled = reason.node.disabled = true;
    hold(true);
    problem.textContent = '';
    const again = (text: string): void => {
      confirm.disabled = reason.node.disabled = false;
      hold(false);
      confirm.focus();
      problem.textContent = text;
    };
    const wrote: string[] = [];
    input.onExclude([row.transactionId], reason.node.value as ExcludeReason, wrote).then(
      (left) => {
        if (left.length > 0) {
          again(TEXT.notExcluded(left.length));
          return;
        }
        told(input.toast, TEXT.excluded(1), wrote);
        input.onDone();
      },
      (error: unknown) => again(readOnlyText(error) ?? TEXT.excludeFailed),
    );
  };
  const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  effect.replaceChildren(
    formOf(confirm, run, [
      title,
      about,
      reason.wrap,
      el('p', 'field-help', TEXT.requiredField),
      problem,
      buttons,
    ]),
  );
  title.focus();
}

/** The effect of confirming a transfer: tenant, months to choose, payer, «Conferma la proposta». */
async function openMonths(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): Promise<void> {
  if (row.proposal.kind !== 'income') return;
  const proposal = row.proposal;
  // A payer tied to no one: the person chooses the tenant first (R490).
  let tenantId = proposal.noGuess ? '' : (proposal.tenants[0]?.id ?? '');
  const { title, about, problem, close, hold } = openEffect(
    effect,
    tr,
    opener,
    TEXT.monthsTitle,
    TEXT.transferOf(day(row.date), formatEuro(row.amount)),
  );
  effect.replaceChildren(title, about, el('p', 'muted', TEXT.loadingMonths));
  title.focus();

  // The choice of the person survives a redraw (another tenant, months read again).
  let rememberPayer = !proposal.noGuess;
  // A required choice with its label in sight, as in the other panels.
  const tenantSelect = (): Choice => {
    const field = select(
      'mesi-inquilino',
      TEXT.tenant,
      [
        ...(tenantId === '' ? [['', TEXT.chooseTenant] as const] : []),
        ...proposal.tenants.map((t) => [t.id, t.name] as const),
      ],
      tenantId,
    );
    field.node.addEventListener('change', () => {
      tenantId = field.node.value;
      void draw();
    });
    return field;
  };
  let writing = false;
  const draw = async (): Promise<void> => {
    // A redraw after a change of tenant keeps the focus on the tenant list.
    const hadSelect = document.activeElement?.closest('.effect select') != null;
    if (tenantId === '') {
      const back = el('button', 'btn btn-secondary', TEXT.cancel);
      back.type = 'button';
      back.addEventListener('click', close);
      const buttons = el('div', 'review-actions');
      buttons.append(back);
      // Short in sight, the reason behind its «i» (R592).
      const why = el('p', 'title-info');
      why.append(
        el('span', 'list-detail', TEXT.unknownPayer),
        infoTip(TEXT.aboutPayer, 'pagante-da-scegliere', [TEXT.payerInfo]),
      );
      const tenant = tenantSelect();
      describedBy(tenant.node, 'pagante-da-scegliere');
      effect.replaceChildren(
        title,
        about,
        why,
        tenant.wrap,
        el('p', 'field-help', TEXT.requiredField),
        buttons,
      );
      title.focus();
      return;
    }
    const data = await input.monthsFor(row, tenantId).catch(() => undefined);
    // Closed, or open on another transfer, while the months were read: this one is not shown.
    // The title sits in its «i» row after the first draw: inside the panel is what counts.
    if (!effect.contains(title)) return;
    if (data === undefined) {
      const back = el('button', 'btn btn-secondary', TEXT.cancel);
      back.type = 'button';
      back.addEventListener('click', close);
      const failed = el('p', 'banner-error months-failed', TEXT.monthsFailed);
      failed.setAttribute('role', 'alert');
      effect.replaceChildren(title, about, failed, back);
      back.focus();
      return;
    }
    const chosen = new Set<YearMonth>(data.proposed);
    const tenantName = proposal.tenants.find((t) => t.id === tenantId)?.name ?? '';
    const summary = el('p', 'list-title');
    // Only the effect is announced when the months change, not the whole panel.
    summary.setAttribute('aria-live', 'polite');
    const heading = withInfo(title, 'mesi-info', [TEXT.monthsInfo]);
    const confirm = el('button', 'btn btn-primary', TEXT.confirmProposal);
    const update = (): void => {
      const { parts, leftover, ignored } = input.partsOf(data.months, [...chosen], row.amount);
      // A month after the amount is all taken would be confirmed with nothing in it: `ignored`.
      summary.textContent =
        parts.length === 0
          ? TEXT.chooseOneMonth(formatEuro(row.amount))
          : TEXT.monthsSummary(
              formatEuro(row.amount),
              parts.length,
              tenantName,
              leftover === 0 ? undefined : formatEuro(leftover),
              ignored.map(monthName),
            );
      confirm.disabled = leftover !== 0 || parts.length === 0 || ignored.length > 0;
    };
    const chips = el('div', 'chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', TEXT.monthsGroup);
    for (const m of data.months) {
      const open = m.due - m.paid > 0;
      const chip = el(
        'button',
        'chip-toggle',
        open ? monthName(m.month) : TEXT.alreadyPaid(monthName(m.month)),
      );
      chip.type = 'button';
      chip.disabled = !open;
      chip.setAttribute('aria-pressed', String(chosen.has(m.month)));
      chip.addEventListener('click', () => {
        if (chosen.has(m.month)) chosen.delete(m.month);
        else chosen.add(m.month);
        chip.setAttribute('aria-pressed', String(chosen.has(m.month)));
        update();
      });
      chips.append(chip);
    }
    const parts: HTMLElement[] = [heading, about];
    if (proposal.tenants.length > 1 || proposal.noGuess) parts.push(tenantSelect().wrap);
    const payer = checkRow('ricorda-pagante', TEXT.rememberPayerFor(tenantName), rememberPayer);
    boxInfo(payer, TEXT.rememberPayer, 'ricorda-pagante-aiuto', [TEXT.rememberPayerInfo]);
    const { row: rememberRow, node: remember } = payer;
    remember.addEventListener('change', () => {
      rememberPayer = remember.checked;
    });
    const run = (): void => {
      confirm.disabled = true;
      writing = true;
      hold(true);
      problem.textContent = '';
      input
        .onConfirmMonths(row, {
          tenantId,
          chosen: [...chosen],
          rememberPayer: proposal.newPayer && remember.checked,
        })
        .then(
          (result) => {
            if (result.status === 'done') {
              const { warnings } = result;
              told(
                input.toast,
                TEXT.transferRecorded(
                  tenantName,
                  warnings === undefined || warnings.length === 0
                    ? undefined
                    : {
                        months: warnings.map((w) => monthName(w.month)),
                        paid: warnings.some((w) => w.code === 'month-already-paid'),
                      },
                ),
                result.undo,
              );
              input.onDone();
            } else {
              writing = false;
              hold(false);
              problem.textContent = refusal(result.reason);
              // A month paid since the panel was drawn: the months are read again.
              if (result.reason === 'leftover') void draw();
              else {
                confirm.disabled = false;
                confirm.focus();
              }
            }
          },
          (error: unknown) => {
            writing = false;
            hold(false);
            confirm.disabled = false;
            confirm.focus();
            problem.textContent = readOnlyText(error) ?? TEXT.confirmFailed;
          },
        );
    };
    parts.push(summary, chips);
    if (proposal.newPayer) parts.push(rememberRow);
    const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    const buttons = el('div', 'review-actions');
    buttons.append(cancel, confirm);
    parts.push(problem, buttons);
    effect.replaceChildren(formOf(confirm, run, parts));
    update();
    // Drawn again while a write is out (the tenant changed): the new «Annulla» is held too, and
    // the new confirm is off, or a second write would start for the other tenant.
    if (writing) {
      hold(true);
      confirm.disabled = true;
    }
    const select = effect.querySelector('select');
    if (hadSelect && select !== null) select.focus();
    else title.focus();
  };
  await draw();
}

/**
 * An excluded movement opened from Cerca (R518, answer 30, review I4): its day, amount, who or
 * what and the reason; «Riporta in Da rivedere» takes the exclusion back, as Cronologia does.
 */
export function excludedCard(
  view: ExcludedMovement,
  bringBack: ((operationId: string) => void) | undefined,
): HTMLElement {
  const card = el('section', 'card excluded-movement');
  card.setAttribute('aria-labelledby', 'movimento-escluso');
  const title = el('h2', '', TEXT.excludedTitle);
  title.id = 'movimento-escluso';
  card.append(
    title,
    el(
      'p',
      '',
      [
        day(view.date),
        ...(view.apartment === undefined ? [] : [view.apartment]),
        formatEuro(view.amount),
        view.title,
      ].join(' · '),
    ),
    el('p', 'muted', TEXT.excludedLine(EXCLUDE_REASONS[view.reason])),
  );
  const { operationId } = view;
  if (operationId !== undefined && bringBack !== undefined) {
    const back = el('button', 'btn btn-secondary', TEXT.sendBack);
    back.type = 'button';
    back.addEventListener('click', () => {
      back.disabled = true;
      bringBack(operationId);
    });
    card.append(back);
  }
  return card;
}
