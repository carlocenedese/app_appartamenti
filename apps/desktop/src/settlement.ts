/**
 * «Conguaglio» of an apartment (Figma 08 and P4a, plan 39): the period with its steps, the box,
 * a row for each tenant that opens on its months and shares, the bills by kind, the message to
 * the tenants and the panel «Segna un saldo». A view over `settlementView`: it formats and calls
 * back, it computes nothing.
 */
import { formatEuro } from '@bollette/core';
import { periodName } from './period-title';
import type { Cents, ISODate } from '@bollette/core';
import { legendHeader } from './apartments';
import { CATEGORIES, categoryIcon, figure, select } from './bills';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { fieldOf, textInput } from './payables';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { parseAmount, parseDate, screenDate } from './review-model';
import { routeHash } from './shell';
import { namesList, tenantMessage } from './settlement-data';
import type {
  ActionOutcome,
  CloseLine,
  CloseOutcome,
  PeriodChoice,
  SettlementView,
  TenantRow,
  TenantState,
} from './settlement-data';
import { tabInfo } from './info-tip';
import { day, el, italian } from './view-util';
import { TEXT } from './settlement.text';

export interface SettlementActions {
  /** Shows another period of the apartment. */
  period: (label: string) => void;
  exportExcel: () => Promise<ActionOutcome>;
  markSent: () => Promise<ActionOutcome>;
  /** #29: `amount` (cents) only for a part; absent, all that is left. */
  markSettled: (row: TenantRow, on: ISODate, amount?: Cents) => Promise<ActionOutcome>;
  /** «Chiudi il conguaglio» (plan 83): a refusal brings the lines of what is missing. */
  close: () => Promise<CloseOutcome>;
  /** «Riapri il conguaglio» (plan 88), with the reason typed. */
  reopen: (reason: string) => Promise<ActionOutcome>;
  copy: (text: string) => Promise<ActionOutcome>;
  saveMessage: (text: string) => Promise<ActionOutcome>;
  /** The words of an outcome, in the toast. */
  toast: (text: string, undo?: readonly string[]) => void;
  /** After an action that changed the data: read them again. */
  reload: () => void;
}

export type SettlementState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' | 'no-period' | 'not-computable' }
  /** A period that cannot be shown, with the others still to choose from. */
  | {
      kind: 'period-refused';
      reason: 'ambiguous' | 'not-computable';
      label: string;
      periods: PeriodChoice[];
      onPeriod: (label: string) => void;
      focusPeriod?: boolean;
    }
  | {
      kind: 'ready';
      view: SettlementView;
      periods: PeriodChoice[];
      apartmentId: string;
      apartmentName: string;
      today: ISODate;
      actions: SettlementActions;
      /** Drawn after a change of period: the focus goes back to the period. */
      focusPeriod?: boolean;
      /** The period «Bollette» shows: the links to it are there only on that one. */
      billsPeriod?: string;
    };

/** The sign and the word of each state, in the order of the legend. */
export const STATES: Record<TenantState, Signed> = {
  saldato: ['ok', TEXT.states.saldato],
  parziale: ['partial', TEXT.states.parziale],
  'da-pagare': ['todo', TEXT.states['da-pagare']],
  // A sign each (signs.ts): in order with more than due; awaited, with the deposit.
  'versato-in-piu': ['ok-soft', TEXT.states['versato-in-piu']],
  'da-restituire': ['refund', TEXT.states['da-restituire']],
  deposit: ['soon', TEXT.states.deposit],
};

const money = (amount: Cents, className = 'amount'): HTMLElement =>
  el('span', amount < 0 ? `${className} negative` : className, formatEuro(amount));

export { periodName };

/**
 * Runs an action once: its button stays off until the outcome, which goes to the toast; an
 * action that `changes` the data reads them again when it succeeds.
 */
function act(
  node: HTMLButtonElement,
  actions: SettlementActions,
  run: () => Promise<ActionOutcome>,
  changes = false,
): void {
  node.addEventListener('click', () => {
    node.disabled = true;
    void run().then(
      (outcome) => {
        actions.toast(outcome.text);
        // Off until the data are read again: no second click in between.
        if (outcome.ok && changes) actions.reload();
        else node.disabled = false;
      },
      () => {
        node.disabled = false;
        actions.toast(TEXT.failed);
      },
    );
  });
}

function btn(label: string, className: string): HTMLButtonElement {
  const node = el('button', `btn ${className}`, label);
  node.type = 'button';
  return node;
}

type Ready = Extract<SettlementState, { kind: 'ready' }>;

/** Where a line of a refused closing is fixed: the page if it exists (R431, 9 for «Bollette»). */
function closeHref(state: Ready, line: CloseLine): string | undefined {
  const { target } = line;
  const at = { page: 'appartamento', apartmentId: state.apartmentId } as const;
  if (target === undefined) return undefined;
  if ('page' in target) return routeHash({ page: target.page });
  if ('tenantId' in target) return routeHash({ ...at, tab: 'inquilini', tenant: target.tenantId });
  if (target.tab === 'bollette' && state.billsPeriod !== state.view.label) return undefined;
  return routeHash({ ...at, tab: target.tab });
}

/**
 * «Chiudi il conguaglio» on a period over (plan 83): a confirmation first, because the closing
 * fixes the amounts until «Riapri il conguaglio» (plan 88); closed, the data are read again;
 * refused, the list of what is missing below, each line a link where it can be fixed.
 */
function closeButton(state: Ready, note: HTMLElement): HTMLElement {
  const { actions } = state;
  const wrap = el('div', 'settlement-close');
  const close = btn(TEXT.close, 'btn-small btn-outline');
  const slot = el('div', 'settlement-close-slot');
  const why = el('div', 'settlement-refusal');
  why.hidden = true;
  why.tabIndex = -1;
  const refused = (outcome: CloseOutcome): void => {
    close.disabled = false;
    if (outcome.lines === undefined) {
      actions.toast(outcome.text);
      close.focus();
      return;
    }
    const list = el('ul', 'settlement-refusal-list');
    for (const line of outcome.lines) {
      const li = el('li');
      const href = closeHref(state, line);
      if (href === undefined) li.textContent = line.text;
      else {
        const link = el('a', 'link', line.text);
        link.href = href;
        li.append(link);
      }
      list.append(li);
    }
    why.replaceChildren(el('p', 'settlement-refusal-title', outcome.text), list);
    why.hidden = false;
    why.focus();
  };
  const run = (): void => {
    void actions.close().then(
      (outcome) => {
        slot.replaceChildren();
        if (outcome.ok) {
          actions.toast(outcome.text);
          actions.reload();
        } else refused(outcome);
      },
      () => {
        slot.replaceChildren();
        close.disabled = false;
        close.focus();
        actions.toast(TEXT.failed);
      },
    );
  };
  close.addEventListener('click', () => {
    const shown = slot.querySelector<HTMLElement>('.close-panel h2');
    if (shown !== null) {
      shown.focus();
      return;
    }
    const panel = closePanel(state, run, () => {
      slot.replaceChildren();
      close.disabled = false;
      close.focus();
    });
    close.disabled = true;
    why.hidden = true;
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  });
  wrap.append(note, close, slot, why);
  return wrap;
}

/**
 * The confirmation of «Chiudi il conguaglio»: what the closing does (R5, R344) and that
 * «Riapri il conguaglio» undoes it (plan 88).
 */
function closePanel(state: Ready, onConfirm: () => void, onCancel: () => void): HTMLElement {
  const { view } = state;
  const shown = state.periods.find((p) => p.label === view.label);
  const periodLabel = shown === undefined ? TEXT.periodOf(view.label) : periodName(shown);
  const panel = el('section', 'card settle-panel close-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'chiusura-titolo');
  panel.setAttribute('aria-describedby', 'chiusura-testo');
  const title = el('h2', '', TEXT.closeTitle(periodLabel));
  title.id = 'chiusura-titolo';
  title.tabIndex = -1;
  const text = el('div', 'close-panel-text');
  text.id = 'chiusura-testo';
  text.append(el('p', '', TEXT.closeText), el('p', 'close-panel-warning', TEXT.closeWarning));
  const cancel = btn(TEXT.cancel, 'btn-secondary');
  cancel.addEventListener('click', onCancel);
  const confirm = btn(TEXT.close, 'btn-primary');
  confirm.addEventListener('click', () => {
    confirm.disabled = cancel.disabled = true;
    onConfirm();
  });
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  panel.append(title, text, buttons);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !cancel.disabled) onCancel();
  });
  return panel;
}

/**
 * «Riapri il conguaglio» on a closed period (plan 88, answers 1 and 7 of user1): a panel with the
 * reason, required (R5); reopened, the data are read again.
 */
function reopenButton(state: Ready): HTMLElement {
  const wrap = el('div', 'settlement-close');
  const note = el('p', 'page-note settlement-closed-note', TEXT.closedNote);
  const open = btn(TEXT.reopen, 'btn-small btn-outline');
  const slot = el('div', 'settlement-close-slot');
  const cancel = (): void => {
    slot.replaceChildren();
    open.disabled = false;
    open.focus();
  };
  open.addEventListener('click', () => {
    const panel = reopenPanel(state, cancel);
    open.disabled = true;
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  });
  wrap.append(note, open, slot);
  return wrap;
}

/** The panel of «Riapri il conguaglio»: what reopening does (R5) and the reason. */
function reopenPanel(state: Ready, onCancel: () => void): HTMLElement {
  const { view, actions } = state;
  const shown = state.periods.find((p) => p.label === view.label);
  const periodLabel = shown === undefined ? TEXT.periodOf(view.label) : periodName(shown);
  const closedOn = 'closedOn' in view.step ? view.step.closedOn : undefined;
  const panel = el('section', 'card settle-panel reopen-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'riapertura-titolo');
  const title = el('h2', '', TEXT.reopenTitle(periodLabel));
  title.id = 'riapertura-titolo';
  title.tabIndex = -1;
  const form = el('form', 'review-form');
  form.noValidate = true;
  const read = (): string | undefined => {
    const text = reason.value.trim();
    return say(text === '' ? TEXT.reopenReason : '') ? text : undefined;
  };
  const reason = textInput('', read);
  const { wrap, say } = fieldOf('riapertura-motivo', TEXT.reason, reason, {
    required: true,
    help: TEXT.reopenHelp,
  });
  const cancel = btn(TEXT.cancel, 'btn-secondary');
  cancel.addEventListener('click', onCancel);
  const confirm = el('button', 'btn btn-primary', TEXT.reopen);
  confirm.type = 'submit';
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  // Review M4: a refusal stays in the panel, not only in the toast.
  const problem = el('p', 'banner-error reopen-problem');
  problem.hidden = true;
  problem.setAttribute('role', 'alert');
  const refused = (text: string): void => {
    problem.textContent = text;
    problem.hidden = false;
    confirm.disabled = cancel.disabled = false;
    confirm.focus();
  };
  form.append(wrap, problem, buttons);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = read();
    if (text === undefined) {
      reason.focus();
      return;
    }
    confirm.disabled = cancel.disabled = true;
    void actions.reopen(text).then(
      (outcome) => {
        actions.toast(outcome.text);
        if (outcome.ok) actions.reload();
        else refused(outcome.text);
      },
      () => {
        actions.toast(TEXT.failed);
        refused(TEXT.failed);
      },
    );
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !cancel.disabled) onCancel();
  });
  panel.append(
    title,
    el(
      'p',
      'close-panel-text',
      TEXT.reopenText(closedOn === undefined ? undefined : day(closedOn)),
    ),
    form,
  );
  return panel;
}

function steps(state: Ready): HTMLElement {
  const { view } = state;
  const { step } = view;
  if (step.state === 'provisional') {
    const note = el('p', 'page-note settlement-provisional');
    const glyph = el('span', 'icon icon-info');
    glyph.setAttribute('aria-hidden', 'true');
    note.append(
      glyph,
      step.reopenedOn === undefined
        ? TEXT.provisional(view.pending)
        : TEXT.reopened(day(step.reopenedOn), view.pending),
    );
    // Only a period over can close: a running one waits for its months.
    return view.to < state.today.slice(0, 7) ? closeButton(state, note) : note;
  }
  const list = el('ol', 'steps');
  list.setAttribute('aria-label', TEXT.steps);
  const item = (done: boolean, n: number, text: string): HTMLElement => {
    const li = el('li', done ? 'step step-done' : 'step');
    const dot = el('span', 'step-dot', done ? '' : String(n));
    dot.setAttribute('aria-hidden', 'true');
    li.append(dot, el('span', 'step-text', text));
    if (done) li.append(el('span', 'visually-hidden', TEXT.done));
    return li;
  };
  const sent = item(
    step.sentOn !== undefined,
    2,
    step.sentOn === undefined ? TEXT.toSend : TEXT.sentOn(day(step.sentOn)),
  );
  if (step.sentOn === undefined) {
    const send = btn(TEXT.markSent, 'btn-small btn-outline');
    act(send, state.actions, state.actions.markSent, true);
    sent.append(send);
  }
  list.append(
    item(true, 1, TEXT.closedOn(day(step.closedOn))),
    sent,
    item(step.state === 'settled', 3, TEXT.paidInFull(step.settled, view.rows.length)),
  );
  const wrap = el('div');
  wrap.append(list, reopenButton(state));
  return wrap;
}

function box(view: SettlementView, annual: boolean): HTMLElement {
  const section = el('section', 'rent-box settlement-box');
  section.setAttribute('aria-label', TEXT.summary);
  const first = el('div', 'settlement-figures');
  first.append(
    figure(TEXT.costs(annual), formatEuro(view.costs), TEXT.found(view.items)),
    figure(TEXT.forfait, formatEuro(view.forfait), TEXT.forfaitNote),
    figure(TEXT.difference, formatEuro(view.difference), TEXT.differenceNote),
  );
  const second = el('div', 'settlement-figures');
  const { toReceive, toReturn } = view;
  // First names only when no two tenants of the period share one, across both figures.
  const among = view.rows.map((r) => r.name);
  second.append(
    figure(
      TEXT.toReceive,
      formatEuro(toReceive.amount),
      toReceive.names.length === 0 ? TEXT.nobody : TEXT.from(namesList(toReceive.names, { among })),
    ),
    figure(
      TEXT.toReturn,
      formatEuro(toReturn.amount),
      toReturn.names.length === 0
        ? TEXT.nobody
        : toReturn.deposit.length === toReturn.names.length
          ? TEXT.backTo(namesList(toReturn.names, { among }), true)
          : TEXT.backTo(
              namesList(toReturn.names, {
                among,
                note: (n) => (toReturn.deposit.includes(n) ? TEXT.withDeposit : ''),
              }),
              false,
            ),
    ),
  );
  section.append(first, second);
  return section;
}

function tenantsTable(view: SettlementView, bills: string | undefined): HTMLElement[] {
  const months = view.rows.reduce((t, r) => t + r.months, 0);
  const head = el('div', 'section-head');
  const title = el('h2', '', TEXT.tenants);
  title.id = 'conguaglio-inquilini';
  head.append(title, el('span', 'muted', TEXT.presence(view.rows.length, months)));
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const headRow = el('tr');
  const open = el('th');
  open.scope = 'col';
  open.append(el('span', 'visually-hidden', TEXT.details));
  headRow.append(
    th(TEXT.tenant),
    th(TEXT.due, 'num'),
    th(TEXT.paid, 'num'),
    th(TEXT.remaining, 'num'),
    legendHeader(TEXT.status, 'settlement-legend', legendOf(Object.values(STATES))),
    open,
  );
  const thead = el('thead');
  thead.append(headRow);
  const body = el('tbody');
  for (const row of view.rows) {
    const tr = el('tr');
    const who = el('th');
    who.scope = 'row';
    who.append(el('span', 'list-title-plain', row.name));
    if (row.state === 'deposit') {
      who.append(el('span', 'list-detail', TEXT.states.deposit));
    }
    const cell = (node: HTMLElement | string): HTMLElement => {
      const td = el('td', 'num');
      td.append(node);
      return td;
    };
    const state = el('td', 'state');
    const sign = signOf(STATES[row.state]);
    state.append(sign);
    const toggle = el('td', 'action');
    const more = el('button', 'icon-button');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', TEXT.detailsOf(row.name));
    const chevron = el('span', 'icon icon-chevron-down');
    chevron.setAttribute('aria-hidden', 'true');
    more.append(chevron);
    toggle.append(more);
    tr.append(
      who,
      cell(money(row.due)),
      cell(row.paid === undefined ? '—' : money(row.paid)),
      cell(money(row.remaining, 'amount strong')),
      state,
      toggle,
    );
    const detail = el('tr', 'settlement-detail');
    detail.id = `dettaglio-${row.tenantId}`;
    more.setAttribute('aria-controls', detail.id);
    detail.hidden = true;
    const td = el('td');
    td.colSpan = 6;
    const facts = el('p', 'settlement-facts');
    facts.append(
      el('span', '', TEXT.months(row.months)),
      el('span', '', TEXT.costsShare(formatEuro(row.costs))),
      el('span', '', TEXT.forfaitOf(formatEuro(row.forfait))),
    );
    td.append(facts);
    // «Bollette» has no filter by tenant: the link says what it opens.
    if (bills !== undefined) {
      const link = el('a', 'link', TEXT.seeBills);
      link.href = bills;
      td.append(link);
    }
    detail.append(td);
    // The whole row opens it (REGOLE: what can be clicked is the whole row); the button for the
    // keyboard.
    tr.classList.add('clickable');
    tr.addEventListener('click', () => {
      // Selecting an amount to copy it is not a click on the row.
      if (getSelection()?.toString()) return;
      detail.hidden = !detail.hidden;
      more.setAttribute('aria-expanded', String(!detail.hidden));
      tr.classList.toggle('open', !detail.hidden);
    });
    body.append(tr, detail);
  }
  const total = el('tr');
  const label = el('th', '', TEXT.total);
  label.scope = 'row';
  const paid = view.rows.reduce((t, r) => t + (r.paid ?? 0), 0) as Cents;
  const sumCell = (node: HTMLElement | string, className = 'num strong'): HTMLElement => {
    const td = el('td', className);
    td.append(node);
    return td;
  };
  total.append(
    label,
    sumCell(money(view.difference)),
    sumCell(view.rows.some((r) => r.paid !== undefined) ? money(paid) : '—'),
    // The rule of 26 November: the total of what is left nets nothing out.
    sumCell('—'),
    el('td'),
    el('td'),
  );
  const tfoot = el('tfoot');
  tfoot.append(total);
  const table = el('table', 'table settlement-table');
  table.setAttribute('aria-labelledby', title.id);
  table.append(thead, body, tfoot);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return [head, wrap];
}

function categories(view: SettlementView, bills: string | undefined): HTMLElement[] {
  if (view.categories.length === 0) return [];
  const list = el('ul', 'category-list');
  for (const c of view.categories) {
    const li = el('li');
    const a = el(bills === undefined ? 'div' : 'a', 'category-row');
    if (a instanceof HTMLAnchorElement && bills !== undefined) a.href = bills;
    const text = el('span', 'bill-text');
    const unit =
      c.category === 'tari'
        ? TEXT.notices(c.count)
        : c.category === 'condominio'
          ? TEXT.rates(c.count)
          : TEXT.bills(c.count);
    text.append(
      el('span', 'list-title-plain', CATEGORIES[c.category][0]),
      el('span', 'list-detail', unit),
    );
    a.append(categoryIcon(c.category), text, money(c.amount, 'amount strong'));
    if (bills !== undefined) {
      const chevron = el('span', 'icon icon-chevron-right');
      chevron.setAttribute('aria-hidden', 'true');
      a.append(chevron);
    }
    li.append(a);
    list.append(li);
  }
  return [el('h2', '', TEXT.byType), list];
}

function message(
  view: SettlementView,
  apartmentName: string,
  actions: SettlementActions,
): HTMLElement[] {
  const text = tenantMessage(view, apartmentName);
  const card = el('section', 'card message-card');
  card.setAttribute('aria-label', TEXT.message);
  const copy = btn(TEXT.copy, 'btn-small btn-secondary');
  act(copy, actions, () => actions.copy(text));
  const save = btn(TEXT.saveTxt, 'btn-small btn-link');
  act(save, actions, () => actions.saveMessage(text));
  const row = el('div', 'message-actions');
  row.append(copy, save);
  // The tenants read it: Italian in every language (glossary).
  card.append(italian(el('p', 'message-text', text)), row);
  return [el('h2', '', TEXT.message), card];
}

/** What is left to mark of a tenant: the main and the supplementary left, signed. */
const leftOf = (r: TenantRow): number => (r.settle?.main ?? 0) + (r.settle?.supplementary ?? 0);

/** The panel «Segna un saldo» (P4a): whom, which day, and the word of the owner. */
function settlePanel(
  state: Extract<SettlementState, { kind: 'ready' }>,
  onClose: () => void,
): HTMLElement {
  const { view, actions, apartmentName, today } = state;
  const shown = state.periods.find((p) => p.label === view.label);
  const periodLabel = shown === undefined ? TEXT.periodOf(view.label) : periodName(shown);
  const open = view.rows.filter((r) => r.settle !== undefined);
  const panel = el('section', 'card settle-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'saldo-titolo');
  const title = el('h2', '', TEXT.settleTitle(periodLabel));
  title.id = 'saldo-titolo';
  title.tabIndex = -1;
  const close = el('button', 'icon-button');
  close.type = 'button';
  close.setAttribute('aria-label', TEXT.closePanel);
  close.textContent = '×';
  close.addEventListener('click', onClose);
  const top = el('div', 'settle-head');
  top.append(title, close);
  const form = el('form', 'review-form');
  form.noValidate = true;
  const field = (label: string, control: HTMLElement, help?: string): HTMLElement => {
    const wrap = el('div', 'field');
    const l = el('label', 'field-label', label);
    l.htmlFor = control.id;
    wrap.append(l, control);
    if (help !== undefined) wrap.append(el('p', 'field-help', help));
    return wrap;
  };
  const who = el('select', 'field-input');
  who.id = 'saldo-inquilino';
  for (const r of open) {
    const left = leftOf(r);
    const marked =
      (r.settle?.marked ?? 0) !== 0
        ? formatEuro(Math.abs(r.settle?.marked ?? 0) as Cents)
        : undefined;
    // The mark closes what the closing holds, which does not count the settlement payments: with
    // a payment, both amounts (testing of 2 December).
    const paid = (r.paid ?? 0) > 0 ? formatEuro(r.paid as Cents) : undefined;
    const option = el(
      'option',
      '',
      TEXT.option(
        r.name,
        left < 0 ? 'refund' : paid === undefined ? 'due' : 'settlement',
        formatEuro(Math.abs(left) as Cents),
        paid,
        marked,
      ),
    );
    option.value = r.tenantId;
    who.append(option);
  }
  const sum = el('input', 'field-input');
  sum.id = 'saldo-importo';
  sum.type = 'text';
  sum.inputMode = 'decimal';
  sum.setAttribute('aria-required', 'true');
  const sumError = el('p', 'field-error');
  sumError.id = 'saldo-importo-errore';
  sumError.setAttribute('role', 'alert');
  sum.setAttribute('aria-describedby', sumError.id);
  const rest = el('p', 'field-help settle-left');
  /** What is left of the chosen tenant, as the whole: the amount starts there. */
  const whole = (): Cents | undefined => {
    const r = open.find((x) => x.tenantId === who.value);
    return r === undefined ? undefined : (Math.abs(leftOf(r)) as Cents);
  };
  const showLeft = (): void => {
    const all = whole();
    sum.value = all === undefined ? '' : formatEuro(all);
    rest.textContent = all === undefined ? '' : TEXT.leftToMark(formatEuro(all));
    sumError.textContent = '';
    sum.removeAttribute('aria-invalid');
  };
  who.addEventListener('change', showLeft);
  showLeft();
  const date = el('input', 'field-input');
  date.id = 'saldo-data';
  date.type = 'text';
  date.value = screenDate(today);
  const error = el('p', 'field-error');
  error.id = 'saldo-data-errore';
  error.setAttribute('role', 'alert');
  date.setAttribute('aria-describedby', error.id);
  const check = (): ISODate | undefined => {
    const read = parseDate(date.value);
    const iso = read !== undefined && read <= today ? read : undefined;
    error.textContent =
      read === undefined ? TEXT.dateFormat : iso === undefined ? TEXT.dateAfterToday : '';
    if (iso === undefined) date.setAttribute('aria-invalid', 'true');
    else date.removeAttribute('aria-invalid');
    return iso as ISODate | undefined;
  };
  date.addEventListener('blur', () => void check());
  const dateField = field(TEXT.date, date, TEXT.dateHelp);
  dateField.append(error);
  const cancel = btn(TEXT.cancel, 'btn-secondary');
  cancel.addEventListener('click', onClose);
  const confirm = el('button', 'btn btn-primary', TEXT.markSettled);
  confirm.type = 'submit';
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  const sumField = field(TEXT.amount, sum);
  sumField.append(sumError, rest);
  form.append(field(TEXT.tenant, who), sumField, dateField, buttons);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const on = check();
    const asked = parseAmount(sum.value);
    // The parts cancel out (#28): nothing to type, the mark is sent without an amount.
    const bad = whole() !== 0 && (asked === undefined || asked <= 0);
    sumError.textContent = bad ? TEXT.amountZero : '';
    if (bad) sum.setAttribute('aria-invalid', 'true');
    else sum.removeAttribute('aria-invalid');
    if (on === undefined || bad) {
      (on === undefined ? date : sum).focus();
      return;
    }
    const row = open.find((r) => r.tenantId === who.value);
    if (row === undefined) return;
    confirm.disabled = cancel.disabled = true;
    // The whole is sent as before (nothing to split); only a part carries its amount.
    const run =
      asked === whole() || asked === undefined
        ? actions.markSettled(row, on)
        : actions.markSettled(row, on, asked as Cents);
    void run.then(
      (outcome) => {
        if (outcome.ok && outcome.undo !== undefined) actions.toast(outcome.text, outcome.undo);
        else actions.toast(outcome.text);
        if (outcome.ok) actions.reload();
        else confirm.disabled = cancel.disabled = false;
      },
      () => {
        confirm.disabled = cancel.disabled = false;
        actions.toast(TEXT.notSaved);
      },
    );
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') onClose();
  });
  panel.append(top, el('p', 'field-help', TEXT.settleNote(apartmentName)), form);
  return panel;
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderSettlement(outlet: HTMLElement, state: SettlementState): void {
  outlet.classList.add('settlement');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');
  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', TEXT.loading);
    status.setAttribute('role', 'status');
    outlet.replaceChildren(
      status,
      placeholder('placeholder-card'),
      placeholder('placeholder-table'),
    );
    return;
  }
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
    return;
  }
  if (state.kind === 'period-refused') {
    const bar = el('div', 'settlement-bar');
    const choice = select(
      TEXT.period,
      state.periods.map((p): [string, string] => [p.label, periodName(p)]),
      state.onPeriod,
    );
    const chosen = choice.querySelector('select');
    if (chosen !== null) chosen.value = state.label;
    bar.append(choice);
    outlet.replaceChildren(
      bar,
      el(
        'p',
        'muted',
        state.reason === 'ambiguous'
          ? TEXT.ambiguous(state.label)
          : TEXT.notComputable(state.label),
      ),
    );
    if (state.focusPeriod === true) chosen?.focus();
    return;
  }
  if (state.kind !== 'ready') {
    outlet.replaceChildren(el('p', 'muted', TEXT.nothing[state.kind]));
    return;
  }
  const { view, periods, actions, apartmentId, apartmentName } = state;
  const current = periods.find((p) => p.label === view.label);
  const annual = (current?.settlement ?? 'annuale') === 'annuale';
  const bills =
    state.billsPeriod === view.label
      ? routeHash({ page: 'appartamento', apartmentId, tab: 'bollette' })
      : undefined;

  const bar = el('div', 'settlement-bar');
  const choice = select(
    TEXT.period,
    periods.map((p): [string, string] => [p.label, periodName(p)]),
    (label) => actions.period(label),
  );
  const chosen = choice.querySelector('select');
  if (chosen !== null) chosen.value = view.label;
  const excel = btn(TEXT.exportExcel, 'btn-outline');
  act(excel, actions, actions.exportExcel);
  // The «i» of the tab before the period (R542).
  bar.append(
    tabInfo(TEXT.tab, 'settlement-info', [TEXT.info]),
    choice,
    el('span', 'spacer'),
    excel,
  );
  const slot = el('div');
  if (view.rows.some((r) => r.settle !== undefined)) {
    const settle = btn(TEXT.settle, 'btn-primary');
    settle.addEventListener('click', () => {
      // Open already: keep what was chosen.
      const shown = slot.querySelector<HTMLElement>('.settle-panel h2');
      if (shown !== null) {
        shown.focus();
        return;
      }
      const panel = settlePanel(state, () => {
        slot.replaceChildren();
        settle.focus();
      });
      slot.replaceChildren(panel);
      panel.querySelector<HTMLElement>('h2')?.focus();
    });
    bar.append(settle);
  }

  const parts: HTMLElement[] = [bar, slot, steps(state), box(view, annual)];
  if (view.unassigned !== 0) {
    parts.push(el('p', 'page-note', TEXT.unassigned(formatEuro(view.unassigned))));
  }
  if (view.rows.length === 0) {
    parts.push(
      el('p', 'muted', TEXT.noTenant(current === undefined ? view.label : periodName(current))),
    );
  } else {
    parts.push(...tenantsTable(view, bills));
  }
  parts.push(...categories(view, bills));
  if (view.rows.length > 0) parts.push(...message(view, apartmentName, actions));
  outlet.replaceChildren(...parts);
  if (state.focusPeriod === true) chosen?.focus();
}
