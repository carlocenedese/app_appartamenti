/**
 * «Storico» of an apartment (Figma 12, plan 58): one row for each settlement period started, newest
 * first, with the same figures of its page «Conguaglio». It formats, it computes nothing.
 */
import { CATEGORY_ORDER, formatEuro, pastCostCategory } from '@bollette/core';
import type { Cents, CostCategory } from '@bollette/core';
import { legendHeader } from './apartments';
import {
  CATEGORIES,
  billTitle,
  categoryIcon,
  crossingText,
  debitText,
  select,
  voci,
} from './bills';
import type { BillRow, BillsData, OutOfPeriodBill } from './bills-data';
import type { PastRow } from './past-import-data';
import type { FiledDocument } from './open-file';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { periodName } from './settlement';
import type { PeriodChoice, SettlementData, SettlementView } from './settlement-data';
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { iconAction, tipAction } from './icon-action';
import { tabInfo, withInfo } from './info-tip';
import { button, day, el, italian, monthName, monthRange, th } from './view-util';
import { TEXT } from './history.text';

/** `view` absent: the core cannot compute that period now. */
export interface HistoryRow {
  period: PeriodChoice;
  /** Its last month is past. */
  over: boolean;
  view?: SettlementView;
}

export type HistoryData =
  | { status: 'loaded'; rows: HistoryRow[] }
  | { status: Exclude<SettlementData['status'], 'loaded' | 'period-refused'> };

/** Reads every period started by `today`, newest first, as «Conguaglio» reads one. */
export async function loadHistory(
  read: (label?: string) => Promise<SettlementData>,
  today: string,
): Promise<HistoryData> {
  const first = await read();
  if (first.status !== 'loaded' && first.status !== 'period-refused') {
    return { status: first.status };
  }
  const month = today.slice(0, 7);
  const rows: HistoryRow[] = [];
  for (const period of [...first.periods].reverse()) {
    if (period.from > month) continue;
    const over = period.to < month;
    const data = await read(period.label);
    if (data.status === 'loaded') rows.push({ period, over, view: data.view });
    else if (data.status === 'period-refused' || data.status === 'not-computable') {
      rows.push({ period, over });
    } else return { status: data.status };
  }
  return { status: 'loaded', rows };
}

export type HistoryState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  /** No settlement can be read: the contracts or the tenants are to look at. */
  | ({ kind: 'not-computable' } & PastPart)
  | { kind: 'missing' }
  /** `outOfPeriods`: the bills outside every settlement period (plan 87, addendum). */
  | ({
      kind: 'ready';
      apartmentId: string;
      rows: readonly HistoryRow[];
      outOfPeriods?: readonly OutOfPeriodBill[];
      /** Plan 88: the PDF and «Collega il PDF» of a bill opened; absent outside the app. */
      openDocument?: (document: FiledDocument) => void;
      link?: (bill: Pick<BillRow, 'id'>) => void;
      /** Plan 96: the list of a period as Bollette reads it, read when its row is opened. */
      bills?: (label: string) => Promise<BillsData>;
    } & PastPart);

type Actions = Pick<Extract<HistoryState, { kind: 'ready' }>, 'openDocument' | 'link'>;

/** Plan 95: what Storico shows of the annualità imported from the owners' old Excel. */
interface PastPart {
  /** Oldest first. */
  past?: readonly PastRow[];
  /** «Importa annualità conclusa», inside the app only; the panel goes in `slot`. */
  importPast?: (slot: HTMLElement, opener: HTMLButtonElement) => void;
}

const SIGNS = {
  settled: ['ok', TEXT.states.settled],
  supplementary: ['partial', TEXT.states.supplementary],
  sent: ['partial', TEXT.states.sent],
  closed: ['todo', TEXT.states.closed],
  toClose: ['todo', TEXT.states.toClose],
  toCloseAgain: ['todo', TEXT.states.toCloseAgain],
  provisional: ['soon', TEXT.states.provisional],
  unknown: ['dash', TEXT.states.unknown],
} as const satisfies Record<string, Signed>;

function situation({ view, over }: HistoryRow): Signed {
  if (view === undefined) return SIGNS.unknown;
  const { step } = view;
  if (step.state === 'provisional') {
    if (step.reopenedOn !== undefined) return SIGNS.toCloseAgain;
    return over ? SIGNS.toClose : SIGNS.provisional;
  }
  // Every main settlement is marked, and a late bill left something more.
  if (step.state === 'settled' && view.rows.some((r) => r.settle !== undefined)) {
    return SIGNS.supplementary;
  }
  return SIGNS[step.state];
}

/** What the sign does not say: the days and how many have settled. */
function detail(view: SettlementView): string | undefined {
  const { step } = view;
  if (step.state === 'provisional') {
    return step.reopenedOn === undefined ? undefined : TEXT.reopenedOn(day(step.reopenedOn));
  }
  return step.sentOn === undefined
    ? TEXT.closedOn(day(step.closedOn), step.settled, view.rows.length)
    : TEXT.sentOn(day(step.sentOn), step.settled, view.rows.length);
}

const money = (amount: Cents): HTMLElement =>
  el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));

let opened = 0;
const nextId = (prefix: string): string => `${prefix}-${String((opened += 1))}`;

/** Choice 29 (R604): the chevron of what opens, turned while open (by `aria-expanded`). */
function chevron(): HTMLElement {
  const icon = el('span', 'icon icon-chevron-down');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

/**
 * Choice 29: the whole row opens what `button` opens, as in «Conguaglio»; `button` stays the one
 * the keyboard reaches. A click on another control of the row, on the box it opened, or a
 * selection is not one.
 */
function wholeRowOpens(tr: HTMLElement, button: HTMLButtonElement): void {
  tr.classList.add('clickable');
  tr.addEventListener('click', (event) => {
    if (
      event.target instanceof Element &&
      event.target.closest('button, a, .history-bill-actions') !== null
    )
      return;
    if (getSelection()?.toString()) return;
    button.click();
  });
}

/**
 * Plan 96: «Bollette (n)», a button of its own (never the row link): it opens under `tr` a row
 * that `fill` fills the first time, and closes it again.
 */
function billsToggle(
  tr: HTMLElement,
  n: number,
  columns: number,
  fill: (cell: HTMLElement) => void,
  /** A row that is no link: the whole of it opens the bills (choice 29). */
  wholeRow = false,
): HTMLButtonElement {
  const toggle = el('button', 'btn-link history-bills-toggle', TEXT.bills(n));
  toggle.type = 'button';
  toggle.append(chevron());
  if (wholeRow) wholeRowOpens(tr, toggle);
  toggle.setAttribute('aria-expanded', 'false');
  let row: HTMLElement | undefined;
  toggle.addEventListener('click', () => {
    if (row === undefined) {
      row = el('tr', 'history-bills-row');
      row.id = nextId('bollette');
      const cell = el('td');
      cell.colSpan = columns;
      row.append(cell);
      tr.after(row);
      toggle.setAttribute('aria-controls', row.id);
      fill(cell);
    } else row.hidden = !row.hidden;
    toggle.setAttribute('aria-expanded', String(!row.hidden));
  });
  return toggle;
}

const headCells = (...labels: [string, string?][]): HTMLElement => {
  const head = el('tr');
  for (const [label, className = ''] of labels) {
    const cell = el('th', className, label);
    cell.scope = 'col';
    head.append(cell);
  }
  const thead = el('thead');
  thead.append(head);
  return thead;
};

/**
 * The two actions of a bill as the icons of «Bollette», with the house tooltip and their whole
 * name for a screen reader (owner rule of 21 Dec 2026, audit SCREENS-5): `open` its PDF, `pick`
 * one to link. Absent: not offered.
 */
function billActions(title: string, open?: () => void, pick?: () => void): HTMLElement[] {
  const actions: HTMLElement[] = [];
  if (open !== undefined) actions.push(iconAction('pdf', TEXT.documentOf(title), open));
  if (pick !== undefined) {
    const glyph = el('span', 'icon icon-file-plus');
    actions.push(tipAction(glyph, TEXT.linkOf(title), TEXT.link, pick));
  }
  return actions;
}

/** A bill of a period: its title opens the icons of its PDF and of «Collega il PDF», if any. */
function billTitleCell(
  row: BillRow,
  { openDocument, link }: Actions,
  closed: boolean,
): HTMLElement {
  const title = billTitle(row);
  const { document } = row;
  const buttons = billActions(
    title,
    document === undefined || openDocument === undefined ? undefined : () => openDocument(document),
    // A closed or sent period, and a bill a closing counted, stay read only: only what opens.
    row.linkable === true && !closed && row.locked === undefined && link !== undefined
      ? () => link(row)
      : undefined,
  );
  const text = el('span', 'bill-text');
  if (buttons.length === 0) text.append(el('span', 'list-title-plain', title));
  else {
    const open = el('button', 'btn-link history-bill-open', title);
    open.type = 'button';
    open.append(chevron());
    open.setAttribute('aria-expanded', 'false');
    const box = el('div', 'history-bill-actions');
    box.id = nextId('bolletta');
    box.hidden = true;
    box.append(...buttons);
    open.setAttribute('aria-controls', box.id);
    open.addEventListener('click', () => {
      box.hidden = !box.hidden;
      open.setAttribute('aria-expanded', String(!box.hidden));
    });
    text.append(open, box);
  }
  const crossing = crossingText(row);
  if (crossing !== undefined) text.append(el('span', 'list-detail bill-crossing', crossing));
  const cell = el('span', 'bill-cell');
  cell.append(categoryIcon(row.category), text);
  const td = el('td');
  td.append(cell);
  return td;
}

/** Plan 96: the bills of a Robin period, as Bollette lists them; it computes nothing. */
function periodBills(
  cell: HTMLElement,
  label: string,
  load: (label: string) => Promise<BillsData>,
  actions: Actions,
): void {
  const status = el('p', 'visually-hidden', TEXT.loadingBills);
  status.setAttribute('role', 'status');
  cell.replaceChildren(status);
  const unread = (): void => {
    const retry = button(TEXT.retry, () => {
      // The button goes away: focus to the row's «Bollette (n)», else to the cell itself.
      const toggle = cell
        .closest('tr')
        ?.previousElementSibling?.querySelector<HTMLElement>('.history-bills-toggle');
      if (toggle === null || toggle === undefined) {
        cell.tabIndex = -1;
        cell.focus();
      } else toggle.focus();
      periodBills(cell, label, load, actions);
    });
    retry.className = 'btn btn-small btn-secondary';
    cell.replaceChildren(el('p', 'muted', TEXT.billsUnread), retry);
  };
  load(label).then((data) => {
    // The invented bills of the browser are those of the period in course only.
    if (data.status !== 'loaded' || data.list.label !== label) {
      unread();
      return;
    }
    const { rows } = data.list;
    if (rows.length === 0) {
      cell.replaceChildren(el('p', 'muted', TEXT.noBills));
      return;
    }
    const body = el('tbody');
    for (const row of rows) {
      const tr = el('tr');
      const amount = el('td', 'num');
      amount.append(money(row.amount));
      tr.append(
        el('td', 'debit', debitText(row) || '—'),
        billTitleCell(row, actions, data.list.closed === true),
        el('td', '', monthRange(row.from, row.to)),
        amount,
      );
      const opens = tr.querySelector<HTMLButtonElement>('.history-bill-open');
      if (opens !== null) wholeRowOpens(tr, opens);
      body.append(tr);
    }
    const node = el('table', 'table history-bills');
    node.append(
      el('caption', 'visually-hidden', TEXT.billsOfPeriod(label)),
      headCells([TEXT.date], [TEXT.bill], [TEXT.months], [TEXT.amount, 'num']),
      body,
    );
    cell.replaceChildren(node);
  }, unread);
}

/** Plan 96: the rows of an imported annualità, under the names of its file, with nothing to do. */
function pastBills(p: PastRow): HTMLElement {
  const lacking = (): HTMLElement => el('span', 'past-missing', TEXT.notInFile);
  const amount = (value: Cents | undefined): HTMLElement => {
    const td = el('td', 'num');
    td.append(value === undefined ? lacking() : money(value));
    return td;
  };
  const body = el('tbody');
  for (const b of p.bills) {
    const kind = el('td');
    if (b.type === undefined) kind.append(lacking());
    else {
      const cell = el('span', 'bill-cell');
      if (b.category !== undefined) cell.append(categoryIcon(pastCostCategory(b.category)));
      cell.append(italian(el('span', 'list-title-plain', b.type)));
      kind.append(cell);
    }
    const months = el('td');
    months.append(
      b.from !== undefined && b.to !== undefined
        ? monthRange(b.from, b.to)
        : b.periodText === undefined
          ? lacking()
          : italian(el('span', '', b.periodText)),
    );
    const tr = el('tr');
    tr.append(kind, months, amount(b.amount), amount(b.finalAmount));
    body.append(tr);
  }
  const node = el('table', 'table history-bills');
  node.append(
    el('caption', 'visually-hidden', TEXT.billsOfYear(p.label)),
    headCells([TEXT.type], [TEXT.months], [TEXT.amount, 'num'], [TEXT.finalAmount, 'num']),
    body,
  );
  return node;
}

function table(
  apartmentId: string,
  rows: readonly HistoryRow[],
  load: ((label: string) => Promise<BillsData>) | undefined,
  actions: Actions,
): HTMLElement {
  const headRow = el('tr');
  headRow.append(
    th(TEXT.period),
    legendHeader(TEXT.status, 'history-legend', legendOf(Object.values(SIGNS))),
    th(TEXT.tenants, 'num'),
    th(TEXT.received, 'num'),
    th(TEXT.costs, 'num'),
    th(TEXT.forfait, 'num'),
    th(TEXT.settlement, 'num'),
    th(TEXT.cedolare, 'num'),
  );
  const thead = el('thead');
  thead.append(headRow);
  const body = el('tbody');
  for (const row of rows) {
    const { period, view } = row;
    const sign = situation(row);
    const tr = el('tr');
    const which = el('th');
    which.scope = 'row';
    const link = el('a', 'row-link', periodName(period));
    link.href = routeHash({
      page: 'appartamento',
      apartmentId,
      tab: 'conguaglio',
      period: period.label,
    });
    which.append(
      link,
      el('span', 'list-detail', TEXT.fromTo(monthName(period.from), monthName(period.to))),
    );
    const more = view === undefined ? undefined : detail(view);
    if (more !== undefined) which.append(el('span', 'list-detail', more));
    if (view !== undefined && load !== undefined) {
      which.append(
        billsToggle(tr, view.bills, 8, (cell) => periodBills(cell, period.label, load, actions)),
      );
    }
    const state = el('td', 'state');
    state.append(signOf(sign));
    const num = (node: HTMLElement | string): HTMLElement => {
      const td = el('td', 'num');
      td.append(node);
      return td;
    };
    tr.append(
      which,
      state,
      num(view === undefined ? '—' : String(view.rows.length)),
      num(view?.rentsCollected === undefined ? '—' : money(view.rentsCollected)),
      num(view === undefined ? '—' : money(view.costs)),
      num(view === undefined ? '—' : money(view.forfait)),
      num(view === undefined ? '—' : money(view.difference)),
      // No estimate of a year still running.
      num(row.over && view?.cedolare !== undefined ? money(view.cedolare) : '—'),
    );
    body.append(tr);
  }
  const node = el('table', 'table apartments-table history-table');
  const caption = el('caption', 'visually-hidden', TEXT.periods);
  node.append(caption, thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(node);
  return wrap;
}

/**
 * Plan 88 (answer 3 of user1, 9 Dec 2026): a bill of the list opens (click, Enter) on its details,
 * with the actions of its PDF inside, never on the row itself; icons since 30 Dec 2026.
 */
function outsideRow(b: OutOfPeriodBill, actions: Actions): HTMLElement {
  // A bill without a supplier is named by its kind, as Bollette names it.
  const supplier = b.supplier ?? CATEGORIES[b.category][0];
  const title = b.number === undefined ? supplier : TEXT.numbered(supplier, b.number);
  const li = el('li');
  const row = el(
    'button',
    'out-of-period-row',
    `${title} · ${monthRange(b.from, b.to)} · ${formatEuro(b.amount)}`,
  );
  row.type = 'button';
  row.setAttribute('aria-expanded', 'false');
  row.append(chevron());
  const detail = el('div', 'out-of-period-detail');
  detail.id = `fuori-${b.id}`;
  detail.hidden = true;
  row.setAttribute('aria-controls', detail.id);
  const facts = el('p', 'settlement-facts');
  facts.append(el('span', '', CATEGORIES[b.category][0]));
  if (b.issueDate !== undefined) facts.append(el('span', '', TEXT.issuedOn(day(b.issueDate))));
  if (b.dueDate !== undefined) facts.append(el('span', '', TEXT.due(day(b.dueDate))));
  detail.append(facts);
  const buttons = el('div', 'out-of-period-actions');
  const { openDocument, link } = actions;
  const { document } = b;
  buttons.append(
    ...billActions(
      title,
      document === undefined || openDocument === undefined
        ? undefined
        : () => openDocument(document),
      b.linkable === true && link !== undefined ? () => link(b) : undefined,
    ),
  );
  if (buttons.childElementCount > 0) detail.append(buttons);
  row.addEventListener('click', () => {
    detail.hidden = !detail.hidden;
    row.setAttribute('aria-expanded', String(!detail.hidden));
  });
  li.append(row, detail);
  return li;
}

/** The bills no settlement period holds, with a warning; nothing when there are none. */
function outside(bills: readonly OutOfPeriodBill[] = [], actions: Actions = {}): HTMLElement[] {
  if (bills.length === 0) return [];
  const section = el('section', 'out-of-periods');
  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(glyph, TEXT.outsideNote);
  const list = el('ul', 'out-of-periods-list');
  for (const b of bills) list.append(outsideRow(b, actions));
  section.append(el('h2', '', TEXT.outsideTitle), note, list);
  return [section];
}

/**
 * Plan 95: the annualità imported from the old Excel, read only, with the sums of what the file
 * had under its own column names (they are not Robin's figures) and what it lacks.
 */
function pastSection(past: readonly PastRow[] = []): HTMLElement[] {
  if (past.length === 0) return [];
  const head = el('tr');
  head.append(
    th(TEXT.year),
    th(TEXT.billsColumn, 'num'),
    th(TEXT.amount, 'num'),
    th(TEXT.finalAmount, 'num'),
    th(TEXT.forfaitPaid, 'num'),
    th(TEXT.settlementPaid, 'num'),
    th(TEXT.toPay, 'num'),
  );
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  for (const p of [...past].reverse()) {
    const which = el('th');
    which.scope = 'row';
    which.append(
      el('span', '', p.label),
      el('span', 'list-detail', TEXT.fromToImported(monthName(p.from), monthName(p.to))),
    );
    if (p.missing !== undefined) which.append(el('span', 'list-detail', p.missing));
    const num = (node: HTMLElement | string): HTMLElement => {
      const td = el('td', 'num');
      td.append(node);
      return td;
    };
    const { summary } = p;
    const settled = summary.settlements;
    const tr = el('tr');
    if (p.bills.length > 0) {
      which.append(
        billsToggle(tr, p.bills.length, 7, (cell) => cell.replaceChildren(pastBills(p)), true),
      );
    }
    tr.append(
      which,
      num(String(summary.bills)),
      num(money(summary.amount)),
      num(money(summary.finalAmount)),
      num(settled === undefined ? '—' : money(settled.forfait)),
      num(settled === undefined ? '—' : money(settled.paid)),
      num(settled === undefined ? '—' : money(settled.due)),
    );
    body.append(tr);
  }
  const table = el('table', 'table apartments-table history-table');
  table.append(el('caption', 'visually-hidden', TEXT.imported), thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  const section = el('section', 'past-annualita');
  section.append(withInfo(el('h2', '', TEXT.imported), 'past-info', [TEXT.importedInfo]), wrap);
  return [section];
}

/** An annualità of «Confronta due annualità»: a period of Robin or one imported. */
type Side = { from: string; name: string } & (
  { robin: HistoryRow; past?: undefined } | { past: PastRow; robin?: undefined }
);

const cellOf = (...nodes: (HTMLElement | string)[]): HTMLElement => {
  const td = el('td', 'num');
  td.append(...nodes);
  return td;
};
const detailOf = (text: string): HTMLElement => el('span', 'list-detail', text);

function sideHead(side: Side): HTMLElement {
  const th = el('th', 'compare-head');
  th.scope = 'col';
  const { robin, past } = side;
  if (robin !== undefined) {
    const { period, view } = robin;
    th.append(
      signOf(situation(robin)),
      el('span', 'compare-label', side.name),
      detailOf(TEXT.fromTo(monthName(period.from), monthName(period.to))),
    );
    if (view === undefined) th.append(detailOf(SIGNS.unknown[1]));
    else {
      // Decision 4 of user1 (30 Dec 2026, audit MONEY-2): a kind of Robin is the tenants' part,
      // so the Excel row of the same bills can be higher; the «i» of the section says why.
      th.append(detailOf(TEXT.byTypeRobin));
      if (view.step.state === 'provisional') th.append(detailOf(TEXT.provisional));
    }
    return th;
  }
  th.append(
    el('span', 'compare-label', side.name),
    detailOf(TEXT.fromToImported(monthName(past.from), monthName(past.to))),
    detailOf(TEXT.byTypeFile),
  );
  if (past.missing !== undefined) th.append(detailOf(past.missing));
  return th;
}

/** The cell of a kind: the amount and how many, «—» when that side has none of it. */
function kindCell(side: Side, category: CostCategory): HTMLElement {
  const { robin, past } = side;
  if (robin !== undefined) {
    const c = robin.view?.categories.find((x) => x.category === category);
    return c === undefined ? cellOf('—') : cellOf(money(c.amount), detailOf(TEXT.counted(c.count)));
  }
  const c = past.byCategory.find((x) => x.category === category);
  if (c === undefined) return cellOf('—');
  const cell = cellOf(c.amount === undefined ? '—' : money(c.amount));
  if (c.count > 0) cell.append(detailOf(voci(c.count)));
  if (c.lacking > 0) cell.append(detailOf(TEXT.withoutAmount(c.lacking)));
  return cell;
}

function compareTable(sides: readonly [Side, Side]): HTMLElement {
  const head = el('tr');
  head.append(
    legendHeader(TEXT.item, 'compare-legend', legendOf(Object.values(SIGNS))),
    ...sides.map(sideHead),
  );
  const thead = el('thead');
  thead.append(head);
  const line = (label: string | HTMLElement[], cells: HTMLElement[]): HTMLElement => {
    const tr = el('tr');
    const th = el('th');
    th.scope = 'row';
    th.append(...(typeof label === 'string' ? [label] : label));
    tr.append(th, ...cells);
    return tr;
  };
  const group = (title: string, rows: HTMLElement[]): HTMLElement => {
    const body = el('tbody');
    const th = el('th', 'compare-group', title);
    th.scope = 'rowgroup';
    th.colSpan = 3;
    const tr = el('tr');
    tr.append(th);
    body.append(tr, ...rows);
    return body;
  };
  const kinds = CATEGORY_ORDER.filter((category) =>
    sides.some(({ robin, past }) =>
      (robin?.view?.categories ?? past?.byCategory ?? []).some((c) => c.category === category),
    ),
  );
  const bodies = [
    group(
      TEXT.byType,
      kinds.map((category) => {
        const name = el('span', 'list-title-plain', CATEGORIES[category][0]);
        const label = el('span', 'bill-cell');
        label.append(categoryIcon(category), name);
        return line(
          [label],
          sides.map((side) => kindCell(side, category)),
        );
      }),
    ),
  ];
  // Robin's figures, with the names of the timeline, only in a column of Robin.
  if (sides.some((s) => s.robin !== undefined)) {
    const robin = (figure: (view: SettlementView, row: HistoryRow) => Cents | undefined) =>
      sides.map(({ robin: row }) => {
        const value = row?.view === undefined ? undefined : figure(row.view, row);
        return cellOf(value === undefined ? '—' : money(value));
      });
    const tax = (view: SettlementView, row: HistoryRow) => (row.over ? view.cedolare : undefined);
    const rows = [
      line(
        TEXT.received,
        robin((v) => v.rentsCollected),
      ),
      line(
        TEXT.costs,
        robin((v) => v.costs),
      ),
      line(
        TEXT.forfait,
        robin((v) => v.forfait),
      ),
      line(
        TEXT.settlement,
        robin((v) => v.difference),
      ),
    ];
    if (
      sides.some(({ robin: row }) => row?.view !== undefined && tax(row.view, row) !== undefined)
    ) {
      rows.push(line(TEXT.cedolare, robin(tax)));
    }
    bodies.push(group(TEXT.byRobin, rows));
  }
  // The file's sums, with its names (as «Annualità importate»), only in an imported column.
  if (sides.some((s) => s.past !== undefined)) {
    const file = (figure: (p: PastRow) => Cents | undefined) =>
      sides.map(({ past }) => {
        const value = past === undefined ? undefined : figure(past);
        return cellOf(value === undefined ? '—' : money(value));
      });
    bodies.push(
      group(TEXT.fromFile, [
        line(
          TEXT.amount,
          file((p) => p.summary.amount),
        ),
        line(
          TEXT.finalAmount,
          file((p) => p.summary.finalAmount),
        ),
        line(
          TEXT.forfaitPaid,
          file((p) => p.summary.settlements?.forfait),
        ),
        line(
          TEXT.settlementPaid,
          file((p) => p.summary.settlements?.paid),
        ),
        line(
          TEXT.toPay,
          file((p) => p.summary.settlements?.due),
        ),
      ]),
    );
  }
  const node = el('table', 'table compare-table');
  node.append(el('caption', 'visually-hidden', TEXT.compareCaption), thead, ...bodies);
  return node;
}

/**
 * Plan 96 (user1, 10 Dec 2026: «Fai il confronto fianco a fianco nello Storico»): two annualità,
 * of Robin or imported, side by side with the figures Storico has; nothing summed or subtracted.
 */
function compare(rows: readonly HistoryRow[], past: readonly PastRow[] = []): HTMLElement[] {
  const sides: Side[] = [
    ...rows.map((robin) => ({ from: robin.period.from, name: periodName(robin.period), robin })),
    ...past.map((p) => ({ from: p.from, name: p.label, past: p })),
  ].sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0));
  const [newest, older] = sides;
  if (newest === undefined || older === undefined) return [];
  const chosen: [Side, Side] = [older, newest];
  const wrap = el('div', 'table-wrap');
  const draw = (): void => {
    wrap.replaceChildren(compareTable(chosen));
  };
  const options = sides.map((s, i): [string, string] => [
    String(i),
    s.past === undefined ? s.name : TEXT.importedOption(s.name),
  ]);
  const pick = (which: 0 | 1): HTMLElement => {
    const pill = select(TEXT.side(which === 0 ? 'A' : 'B'), options, (value) => {
      chosen[which] = sides[Number(value)] ?? chosen[which];
      draw();
    });
    const node = pill.querySelector('select');
    if (node !== null) node.value = String(sides.indexOf(chosen[which]));
    return pill;
  };
  const filters = el('div', 'bills-filters');
  filters.append(pick(0), pick(1));
  draw();
  const section = el('section', 'history-compare');
  section.append(
    withInfo(el('h2', '', TEXT.compare), 'compare-info', [
      TEXT.compareInfo(past.length > 0),
      ...(rows.some((row) => row.view !== undefined) ? [TEXT.byTypeInfo] : []),
    ]),
    filters,
    wrap,
  );
  return [section];
}

/**
 * Plan 95: the button «Importa annualità conclusa» and the place of its panel; first in the row,
 * the «i» of the tab (R542) when there is one.
 */
function importBar(state: PastPart, info?: HTMLElement): HTMLElement[] {
  const bar = el('div', 'review-actions');
  if (info !== undefined) bar.append(info);
  const { importPast } = state;
  if (importPast === undefined) return info === undefined ? [] : [bar];
  const slot = el('div', 'payables-slot');
  const open = el('button', 'btn btn-secondary', TEXT.importPast);
  open.type = 'button';
  open.addEventListener('click', () => {
    if (slot.childElementCount === 0) importPast(slot, open);
  });
  bar.append(open);
  return [bar, slot];
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderHistory(outlet: HTMLElement, state: HistoryState): void {
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', TEXT.loading);
    status.setAttribute('role', 'status');
    outlet.replaceChildren(status, placeholder('placeholder-table'));
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
    return;
  }
  if (state.kind === 'missing') {
    outlet.replaceChildren(el('p', 'muted', TEXT.missing));
    return;
  }
  // The «i» of the tab in every state (audit L3); the warning of the bills outside every period
  // right under the bar, in every state (audit M7).
  const info = tabInfo(TEXT.tab, 'history-info', [TEXT.info]);
  if (state.kind === 'not-computable') {
    outlet.replaceChildren(
      ...importBar(state, info),
      el('p', 'muted', TEXT.notComputable),
      ...pastSection(state.past),
      ...compare([], state.past),
    );
    return;
  }
  if (state.rows.length === 0) {
    outlet.replaceChildren(
      ...importBar(state, info),
      ...outside(state.outOfPeriods, state),
      el('p', 'muted', TEXT.noPeriod),
      ...pastSection(state.past),
      ...compare([], state.past),
    );
    return;
  }
  outlet.replaceChildren(
    ...importBar(state, info),
    ...outside(state.outOfPeriods, state),
    table(state.apartmentId, state.rows, state.bills, state),
    ...compare(state.rows, state.past),
    ...pastSection(state.past),
  );
}
