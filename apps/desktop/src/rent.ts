/**
 * «Affitti e pagamenti» of an apartment (Figma 06, plan 36): the box with the amounts up to
 * today, then «Gli inquilini sono in regola?» with a month for each column. The legends are in
 * the «i» of «Caparra» and of the title of the table (the months), opened by the hover of their
 * column titles and by a click on a sign too (R548).
 * A view over `rentGrid`: it formats, it computes nothing.
 * Left out until the core has them: reminder, the transfer to check (plan 36).
 */
import { addMonths, formatEuro } from '@bollette/core';
import type { Cents, DepositStatus, YearMonth } from '@bollette/core';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { legendItems } from './apartments';
import { infoTip } from './info-tip';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import type { MonthState, RentGrid } from './rent-data';
import { registerButton } from './payment-panel';
import { shownLabel } from './period-title';
import { select } from './bills';
import type { PaymentsInput } from './payment-panel';
import { el, monthName, monthOnly, robinBox, th } from './view-util';
import { TEXT } from './rent.text';

export type RentState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' }
  /** `payments`: absent with the fixed invented data. */
  /**
   * `years` and `onYear` (R549): the lease years of the contracts to choose from, oldest first;
   * without them, or with one only, the year is a chip.
   */
  | {
      kind: 'ready';
      grid: RentGrid;
      payments?: PaymentsInput;
      years?: string[];
      onYear?: (label: string) => void;
    };

/** The sign and the word of each state; `not-due` is a dash, `absent` nothing. */
export const MONTH_SIGNS: Partial<Record<MonthState, Signed>> = {
  paid: ['ok', TEXT.months.paid],
  partial: ['partial', TEXT.months.partial],
  unpaid: ['late', TEXT.months.unpaid],
  unchecked: ['todo', TEXT.months.unchecked],
};
export const NOT_DUE = TEXT.notDue;

/** R548: paid, and the deposit form and its signed copy there (`depositPapers`). */
export const DEPOSIT_PAPERS: Signed = ['ok', TEXT.depositPapers];

export const DEPOSIT_SIGNS: Record<DepositStatus, Signed> = {
  versata: ['ok-soft', TEXT.deposits.versata],
  diversa: ['partial', TEXT.deposits.diversa],
  mancante: ['late', TEXT.deposits.mancante],
  // To set: up to the person, as the Home counts it (R415).
  'non-impostata': ['todo', TEXT.deposits['non-impostata']],
};

/**
 * The deposit of a row, drawn the same in «Affitti» and in «Inquilini» (VISUAL-11): the sign of
 * its state, then the amount. The word of the state is on the sign and in the legend of the
 * column, never beside it.
 */
export function depositMark(status: DepositStatus, amount?: Cents, papers = false): HTMLElement {
  const node = el('span', 'deposit-mark');
  node.append(signOf(status === 'versata' && papers ? DEPOSIT_PAPERS : DEPOSIT_SIGNS[status]));
  if (amount !== undefined) node.append(formatEuro(amount));
  return node;
}

function figure(label: string, value: string, late = false): HTMLElement {
  const box = el('div', 'figure');
  box.append(
    el('span', 'figure-label', label),
    el('span', late ? 'figure-value late' : 'figure-value', value),
  );
  return box;
}

function box(grid: RentGrid): HTMLElement {
  const last = grid.months.at(-1) ?? grid.current;
  const upTo = grid.current < last ? grid.current : last;
  const section = el('section', 'rent-box');
  section.setAttribute('aria-label', TEXT.summary);
  // What came in is the table's total (audit A5): not repeated here.
  section.append(
    // A past year is expected whole, to its last month (R549).
    figure(TEXT.expectedUpTo(monthOnly(upTo)), formatEuro(grid.expected)),
    figure(TEXT.toReceive, formatEuro(grid.toReceive), grid.toReceive > 0),
    figure(TEXT.depositsCount, `${String(grid.deposits.versate)}/${String(grid.deposits.of)}`),
  );
  return section;
}

function monthHead(month: YearMonth): HTMLElement {
  const th = el('th', 'month');
  th.scope = 'col';
  const abbr = el('abbr', '', monthOnly(month).slice(0, 3));
  abbr.title = monthName(month);
  th.append(abbr);
  return th;
}

/** The «i» of a legend, opened by the hover of `titles` too (R548); `lead`, a sentence first. */
const legendTip = (
  label: string,
  id: string,
  states: readonly Signed[],
  side: 'left' | 'below',
  titles: readonly HTMLElement[],
  lead: readonly string[] = [],
) => infoTip(label, id, [...lead, ...legendItems(legendOf(states))], side, undefined, titles);

/** The grid, and the «i» of the legend of its months, for the title above it. */
function table(grid: RentGrid): { node: HTMLElement; monthsLegend: HTMLElement } {
  const head = el('tr');
  // R548 (user1, 16 Dec 2026): the legends on the titles, not in view under the table. The «i»
  // of the months goes beside the title of the table: in a month header of 34 px it does not fit,
  // and twelve would crowd the row; the hover of any month title opens it.
  const deposits = th(TEXT.deposit);
  deposits.append(
    legendTip(
      TEXT.depositLegend,
      'rent-deposit-legend',
      [DEPOSIT_PAPERS, ...Object.values(DEPOSIT_SIGNS)],
      'left',
      [deposits],
    ),
  );
  const monthHeads = grid.months.map(monthHead);
  const monthsLegend = legendTip(
    TEXT.monthsLegend,
    'rent-months-legend',
    [...Object.values(MONTH_SIGNS), ['dash', NOT_DUE]],
    'below',
    monthHeads,
    // What «in regola» means, beside the title that asks it (choice 15).
    [TEXT.regularHint],
  );
  head.append(th(TEXT.tenant), deposits, ...monthHeads, th(TEXT.received, 'num'));
  const infoOf = (node: HTMLElement) =>
    node.querySelector<HTMLElement>('.info-button') ?? undefined;
  const depositInfo = infoOf(deposits);
  const monthsInfo = infoOf(monthsLegend);

  const body = el('tbody');
  for (const row of grid.rows) {
    const tr = el('tr');
    const who = el('th');
    who.scope = 'row';
    const detail = TEXT.perMonth(formatEuro(row.monthly));
    who.append(
      el('span', 'list-title-plain', row.name),
      el('span', 'list-detail', row.room === undefined ? detail : `${row.room} · ${detail}`),
    );
    const deposit = el('td', 'deposit');
    // The word of the sign is in the legend of the column (audit A25).
    deposit.append(
      depositMark(row.deposit.status, row.deposit.amount, row.deposit.papers === true),
    );
    tr.append(who, deposit);
    for (const state of row.months) {
      const td = el('td', 'month');
      const known = MONTH_SIGNS[state];
      if (known !== undefined) td.append(signOf(known));
      else if (state === 'not-due') td.append(signOf(['dash', NOT_DUE]));
      tr.append(td);
    }
    tr.append(el('td', 'num strong', formatEuro(row.collected)));
    body.append(tr);
  }
  // R548: a click on a cell of the deposit or of a month opens the legend of its column, by the
  // focus of its «i» (the keyboard reaches it there). The cells have no other action.
  body.addEventListener('click', (event) => {
    const cell = event.target instanceof Element ? event.target.closest('td') : null;
    const info = cell?.classList.contains('deposit')
      ? depositInfo
      : cell?.classList.contains('month')
        ? monthsInfo
        : undefined;
    info?.focus({ preventScroll: true });
  });

  const total = el('tr', 'total');
  const name = el('th', '', TEXT.total);
  name.scope = 'row';
  total.append(name, el('td', 'strong', formatEuro(grid.deposits.paid)));
  for (const count of grid.monthCounts) {
    const td = el('td', 'month strong');
    if (count !== null) {
      td.textContent = `${String(count.paid)}/${String(count.present)}`;
      td.setAttribute('aria-label', TEXT.receivedOf(count.paid, count.present));
    }
    total.append(td);
  }
  total.append(el('td', 'num strong', formatEuro(grid.collected)));

  const thead = el('thead');
  thead.append(head);
  const tfoot = el('tfoot');
  tfoot.append(total);
  const t = el('table', 'table rent-table');
  t.append(thead, body, tfoot);
  const wrap = el('div', 'table-wrap rent-wrap');
  // At 1024 the grid scrolls in its box: reachable by keyboard also where the browser does not
  // make a scrolling box focusable by itself (WebKit).
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', TEXT.rentMonths);
  wrap.append(t);
  return { node: wrap, monthsLegend };
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderRent(outlet: HTMLElement, state: RentState): void {
  outlet.classList.add('rent');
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
  if (state.kind === 'missing') {
    outlet.replaceChildren(el('p', 'muted', TEXT.notInGroup));
    return;
  }
  const { grid } = state;
  const label = shownLabel(grid.label, grid.months[0] ?? '', grid.months.at(-1) ?? '');
  const { years = [], onYear } = state;
  let period: HTMLElement = el('p', 'period-chip', TEXT.leaseYearOf(label));
  if (years.length > 1 && onYear !== undefined) {
    // Each year shown as the chip would show it, from the first month of the lease year.
    const month = (grid.months[0] ?? grid.current).slice(4);
    period = select(
      TEXT.leaseYear,
      years.map((y): [string, string] => {
        const from = `${y.slice(0, 4)}${month}` as YearMonth;
        return [y, TEXT.leaseYearOf(shownLabel(y, from, addMonths(from, 11)))];
      }),
      onYear,
    );
    const chosen = period.querySelector('select');
    if (chosen !== null) chosen.value = grid.label;
  }
  const title = el('h2', '', TEXT.upToDate);
  if (grid.rows.length === 0) {
    outlet.replaceChildren(
      period,
      title,
      robinBox('sleep', el('p', 'muted', TEXT.noTenants(label))),
    );
    return;
  }
  const way = state.payments === undefined ? undefined : registerButton(state.payments);
  // The tab's main action in its top row, beside the year (audit A8).
  const bar = el('div', 'settlement-bar');
  bar.append(period, ...(way === undefined ? [] : [way.open]));
  const { node, monthsLegend } = table(grid);
  const heading = el('div', 'title-info');
  heading.append(title, monthsLegend);
  outlet.replaceChildren(
    bar,
    ...(way === undefined ? [] : [way.slot]),
    box(grid),
    heading,
    ...(grid.regular.of === 0
      ? []
      : [el('p', 'muted', TEXT.regular(grid.regular.n, grid.regular.of))]),
    node,
  );
}
