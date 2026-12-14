/**
 * «Storico» of an apartment (Figma 12, plan 58): one row for each settlement period started, newest
 * first, with the same figures of its page «Conguaglio». It formats, it computes nothing.
 */
import { CATEGORY_ORDER, formatEuro, monthRangeLabel, pastCostCategory } from '@bollette/core';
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
import { button, day, el, monthName } from './view-util';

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
      /** Plan 88: «Documento» and «Collega il PDF» of a bill opened; absent outside the app. */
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
  settled: ['ok', 'Saldato da tutti'],
  supplementary: ['partial', 'Saldato, resta un conguaglio supplementare'],
  sent: ['partial', 'Inviato, saldi da ricevere o da rendere'],
  closed: ['todo', 'Chiuso, da inviare'],
  toClose: ['todo', 'Finito, da chiudere'],
  toCloseAgain: ['todo', 'Riaperto, da chiudere di nuovo'],
  provisional: ['soon', 'In corso, calcolo provvisorio'],
  unknown: ['dash', 'Non si può calcolare ora'],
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
    return step.reopenedOn === undefined ? undefined : `riaperto il ${day(step.reopenedOn)}`;
  }
  const settled = `saldati ${String(step.settled)} di ${String(view.rows.length)}`;
  return step.sentOn === undefined
    ? `chiuso il ${day(step.closedOn)}, ${settled}`
    : `inviato il ${day(step.sentOn)}, ${settled}`;
}

const money = (amount: Cents): HTMLElement =>
  el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));

let opened = 0;
const nextId = (prefix: string): string => `${prefix}-${String((opened += 1))}`;

/**
 * Plan 96: «Bollette (n)», a button of its own (never the row link): it opens under `tr` a row
 * that `fill` fills the first time, and closes it again.
 */
function billsToggle(
  tr: HTMLElement,
  n: number,
  columns: number,
  fill: (cell: HTMLElement) => void,
): HTMLButtonElement {
  const toggle = el('button', 'btn-link history-bills-toggle', `Bollette (${String(n)})`);
  toggle.type = 'button';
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

/** A bill of a period: its title opens «Documento» or «Collega il PDF», when there is one. */
function billTitleCell(
  row: BillRow,
  { openDocument, link }: Actions,
  closed: boolean,
): HTMLElement {
  const title = billTitle(row);
  const buttons: HTMLElement[] = [];
  const { document } = row;
  if (document !== undefined && openDocument !== undefined) {
    const open = button('Documento', () => openDocument(document));
    open.className = 'btn btn-small btn-outline';
    open.setAttribute('aria-label', `Documento: ${title}`);
    buttons.push(open);
  }
  // A closed or sent period, and a bill a closing counted, stay read only: only what opens.
  if (row.linkable === true && !closed && row.locked === undefined && link !== undefined) {
    const pick = button('Collega il PDF', () => link(row));
    pick.className = 'btn btn-small btn-outline';
    pick.setAttribute('aria-label', `Collega il PDF: ${title}`);
    buttons.push(pick);
  }
  const text = el('span', 'bill-text');
  if (buttons.length === 0) text.append(el('span', 'list-title-plain', title));
  else {
    const open = el('button', 'btn-link history-bill-open', title);
    open.type = 'button';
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
  const status = el('p', 'visually-hidden', 'Caricamento delle bollette…');
  status.setAttribute('role', 'status');
  cell.replaceChildren(status);
  const unread = (): void => {
    const retry = button('Riprova', () => {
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
    retry.className = 'btn btn-small btn-outline';
    cell.replaceChildren(
      el('p', 'muted', 'Le bollette di questo periodo non si possono leggere ora.'),
      retry,
    );
  };
  load(label).then((data) => {
    // The invented bills of the browser are those of the period in course only.
    if (data.status !== 'loaded' || data.list.label !== label) {
      unread();
      return;
    }
    const { rows } = data.list;
    if (rows.length === 0) {
      cell.replaceChildren(el('p', 'muted', 'Nessuna bolletta in questo periodo.'));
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
        el('td', '', monthRangeLabel(row.from, row.to)),
        amount,
      );
      body.append(tr);
    }
    const node = el('table', 'table history-bills');
    node.append(
      el('caption', 'visually-hidden', `Bollette del periodo ${label}`),
      headCells(['Data'], ['Bolletta'], ['Mesi'], ['Importo', 'num']),
      body,
    );
    cell.replaceChildren(node);
  }, unread);
}

/** Plan 96: the rows of an imported annualità, under the names of its file, with nothing to do. */
function pastBills(p: PastRow): HTMLElement {
  const lacking = (): HTMLElement => el('span', 'past-missing', 'non nel file');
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
      cell.append(el('span', 'list-title-plain', b.type));
      kind.append(cell);
    }
    const months = el('td');
    months.append(
      b.from !== undefined && b.to !== undefined
        ? monthRangeLabel(b.from, b.to)
        : (b.periodText ?? lacking()),
    );
    const tr = el('tr');
    tr.append(kind, months, amount(b.amount), amount(b.finalAmount));
    body.append(tr);
  }
  const node = el('table', 'table history-bills');
  node.append(
    el('caption', 'visually-hidden', `Bollette dell’annualità ${p.label}`),
    headCells(['Tipo'], ['Mesi'], ['Importo', 'num'], ['Importo finale', 'num']),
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
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const headRow = el('tr');
  headRow.append(
    th('Periodo'),
    legendHeader('Stato', 'history-legend', legendOf(Object.values(SIGNS))),
    th('Inquilini', 'num'),
    th('Incassato', 'num'),
    th('Costi', 'num'),
    th('Forfait', 'num'),
    th('Conguaglio', 'num'),
    th('Cedolare ripartita', 'num'),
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
      el('span', 'list-detail', `da ${monthName(period.from)} a ${monthName(period.to)}`),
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
  const caption = el('caption', 'visually-hidden', 'Periodi di conguaglio');
  node.append(caption, thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(node);
  return wrap;
}

/**
 * Plan 88 (answer 3 of user1, 9 Dec 2026): a bill of the list opens (click, Enter) on its details,
 * with «Documento» or «Collega il PDF» as secondary buttons inside, never on the row itself.
 */
function outsideRow(b: OutOfPeriodBill, actions: Actions): HTMLElement {
  const title = b.number === undefined ? b.supplier : `${b.supplier} · N. ${b.number}`;
  const li = el('li');
  const row = el(
    'button',
    'out-of-period-row',
    `${title} · ${monthRangeLabel(b.from, b.to)} · ${formatEuro(b.amount)}`,
  );
  row.type = 'button';
  row.setAttribute('aria-expanded', 'false');
  const detail = el('div', 'out-of-period-detail');
  detail.id = `fuori-${b.id}`;
  detail.hidden = true;
  row.setAttribute('aria-controls', detail.id);
  const facts = el('p', 'settlement-facts');
  facts.append(el('span', '', CATEGORIES[b.category][0]));
  if (b.issueDate !== undefined) facts.append(el('span', '', `Emessa il ${day(b.issueDate)}`));
  if (b.dueDate !== undefined) facts.append(el('span', '', `Scadenza ${day(b.dueDate)}`));
  detail.append(facts);
  const buttons = el('div', 'out-of-period-actions');
  const { openDocument, link } = actions;
  const { document } = b;
  if (document !== undefined && openDocument !== undefined) {
    const open = button('Documento', () => openDocument(document));
    open.className = 'btn btn-small btn-outline';
    open.setAttribute('aria-label', `Documento: ${title}`);
    buttons.append(open);
  }
  if (b.linkable === true && link !== undefined) {
    const pick = button('Collega il PDF', () => link(b));
    pick.className = 'btn btn-small btn-outline';
    pick.setAttribute('aria-label', `Collega il PDF: ${title}`);
    buttons.append(pick);
  }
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
  note.append(
    glyph,
    'Attenzione: queste bollette non cadono in nessun periodo di conguaglio, quindi non entrano in nessun conguaglio. Controlla le date o i contratti.',
  );
  const list = el('ul', 'out-of-periods-list');
  for (const b of bills) list.append(outsideRow(b, actions));
  section.append(el('h2', '', 'Bollette fuori da ogni annualità registrata'), note, list);
  return [section];
}

/**
 * Plan 95: the annualità imported from the old Excel, read only, with the sums of what the file
 * had under its own column names (they are not Robin's figures) and what it lacks.
 */
function pastSection(past: readonly PastRow[] = []): HTMLElement[] {
  if (past.length === 0) return [];
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const head = el('tr');
  head.append(
    th('Annualità'),
    th('Bollette', 'num'),
    th('Importo', 'num'),
    th('Importo finale', 'num'),
    th('Forfait versato', 'num'),
    th('Conguaglio versato', 'num'),
    th('Da versare', 'num'),
  );
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  for (const p of [...past].reverse()) {
    const which = el('th');
    which.scope = 'row';
    which.append(
      el('span', '', p.label),
      el('span', 'list-detail', `da ${monthName(p.from)} a ${monthName(p.to)} · importata`),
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
        billsToggle(tr, p.bills.length, 7, (cell) => cell.replaceChildren(pastBills(p))),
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
  table.append(el('caption', 'visually-hidden', 'Annualità importate'), thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    'Importate dai vecchi Excel: chiuse e in sola lettura, non entrano in nessun conguaglio né calcolo. Le somme sono quelle delle colonne del file, solo delle righe che le hanno.',
  );
  const section = el('section', 'past-annualita');
  section.append(el('h2', '', 'Annualità importate'), wrap, note);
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
      detailOf(`da ${monthName(period.from)} a ${monthName(period.to)}`),
    );
    if (view === undefined) th.append(detailOf(SIGNS.unknown[1]));
    else {
      // Review I1: what Robin's amount of a kind is, as the Conguaglio tab names it.
      th.append(detailOf('Per tipologia: bollette incluse nel conguaglio'));
      if (view.step.state === 'provisional') th.append(detailOf('calcolo provvisorio'));
    }
    return th;
  }
  th.append(
    el('span', 'compare-label', side.name),
    detailOf(`da ${monthName(past.from)} a ${monthName(past.to)} · importata`),
    detailOf('Per tipologia: Importo (dal file)'),
  );
  if (past.missing !== undefined) th.append(detailOf(past.missing));
  return th;
}

/** The cell of a kind: the amount and how many, «—» when that side has none of it. */
function kindCell(side: Side, category: CostCategory): HTMLElement {
  const { robin, past } = side;
  if (robin !== undefined) {
    const c = robin.view?.categories.find((x) => x.category === category);
    return c === undefined
      ? cellOf('—')
      : cellOf(money(c.amount), detailOf(`${voci(c.count)} contate`));
  }
  const c = past.byCategory.find((x) => x.category === category);
  if (c === undefined) return cellOf('—');
  const cell = cellOf(c.amount === undefined ? '—' : money(c.amount));
  if (c.count > 0) cell.append(detailOf(voci(c.count)));
  if (c.lacking > 0) cell.append(detailOf(`${String(c.lacking)} senza Importo`));
  return cell;
}

function compareTable(sides: readonly [Side, Side]): HTMLElement {
  const head = el('tr');
  head.append(
    legendHeader('Voce', 'compare-legend', legendOf(Object.values(SIGNS))),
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
      'Per tipologia',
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
        'Incassato',
        robin((v) => v.rentsCollected),
      ),
      line(
        'Costi',
        robin((v) => v.costs),
      ),
      line(
        'Forfait',
        robin((v) => v.forfait),
      ),
      line(
        'Conguaglio',
        robin((v) => v.difference),
      ),
    ];
    if (
      sides.some(({ robin: row }) => row?.view !== undefined && tax(row.view, row) !== undefined)
    ) {
      rows.push(line('Cedolare ripartita', robin(tax)));
    }
    bodies.push(group('Calcolati da Robin', rows));
  }
  // The file's sums, with its names (as «Annualità importate»), only in an imported column.
  if (sides.some((s) => s.past !== undefined)) {
    const file = (figure: (p: PastRow) => Cents | undefined) =>
      sides.map(({ past }) => {
        const value = past === undefined ? undefined : figure(past);
        return cellOf(value === undefined ? '—' : money(value));
      });
    bodies.push(
      group('Dal file importato', [
        line(
          'Importo',
          file((p) => p.summary.amount),
        ),
        line(
          'Importo finale',
          file((p) => p.summary.finalAmount),
        ),
        line(
          'Forfait versato',
          file((p) => p.summary.settlements?.forfait),
        ),
        line(
          'Conguaglio versato',
          file((p) => p.summary.settlements?.paid),
        ),
        line(
          'Da versare',
          file((p) => p.summary.settlements?.due),
        ),
      ]),
    );
  }
  const node = el('table', 'table compare-table');
  node.append(el('caption', 'visually-hidden', 'Confronto di due annualità'), thead, ...bodies);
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
    s.past === undefined ? s.name : `${s.name} · importata`,
  ]);
  const pick = (which: 0 | 1): HTMLElement => {
    const pill = select(`Annualità ${which === 0 ? 'A' : 'B'}`, options, (value) => {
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
  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    'Nessuna differenza calcolata: le due colonne si leggono una accanto all’altra.',
  );
  if (past.length > 0) {
    note.append(
      ' Per le annualità importate le tipologie sono la somma della colonna Importo del file, solo delle righe che la hanno.',
    );
  }
  const section = el('section', 'history-compare');
  section.append(el('h2', '', 'Confronta due annualità'), filters, wrap, note);
  return [section];
}

/** Plan 95: the button «Importa annualità conclusa» and the place of its panel. */
function importBar(state: PastPart): HTMLElement[] {
  const { importPast } = state;
  if (importPast === undefined) return [];
  const slot = el('div', 'payables-slot');
  const open = el('button', 'btn btn-outline', 'Importa annualità conclusa');
  open.type = 'button';
  open.addEventListener('click', () => {
    if (slot.childElementCount === 0) importPast(slot, open);
  });
  const bar = el('div', 'review-actions');
  bar.append(open);
  return [bar, slot];
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderHistory(outlet: HTMLElement, state: HistoryState): void {
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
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
    outlet.replaceChildren(el('p', 'muted', 'Questo appartamento non è nel gruppo.'));
    return;
  }
  if (state.kind === 'not-computable') {
    outlet.replaceChildren(
      ...importBar(state),
      el('p', 'muted', 'I conguagli non si possono calcolare: controlla contratti e inquilini.'),
      ...pastSection(state.past),
      ...compare([], state.past),
    );
    return;
  }
  if (state.rows.length === 0) {
    outlet.replaceChildren(
      ...importBar(state),
      el('p', 'muted', 'Non c’è ancora un periodo di conguaglio cominciato.'),
      ...outside(state.outOfPeriods, state),
      ...pastSection(state.past),
      ...compare([], state.past),
    );
    return;
  }
  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    'Gli importi sono quelli della scheda Conguaglio. La cedolare è ripartita: gli affitti incassati del periodo, senza forfait, per l’aliquota del contratto; solo a periodo finito. Le spese della proprietà per annualità non ci sono ancora.',
  );
  outlet.replaceChildren(
    ...importBar(state),
    table(state.apartmentId, state.rows, state.bills, state),
    note,
    ...compare(state.rows, state.past),
    ...outside(state.outOfPeriods, state),
    ...pastSection(state.past),
  );
}
