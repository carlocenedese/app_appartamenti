/**
 * «Bollette» of an apartment (Figma 07 and 07b, plan 37): the box with the amounts of the
 * documents, the filters «Tipologia» and «Stato», and one row for each bill or instalment of the
 * settlement period, most recent first. A view over `billsList`: it formats, it computes nothing.
 * «Apri la cartella Da_smistare» opens it with the system app (plan 79, inside the app only), and
 * «Documento» the PDF of a bill (plan 80). «Aggiungi bolletta» opens the panel of bill-add.ts
 * above the list, and a bill without a PDF has «Collega il PDF» (plan 87). Left out: the menu of
 * each row (plan 37).
 */
import { formatEuro } from '@bollette/core';
import type { Cents, CostCategory, TariDebit } from '@bollette/core';
import { legendHeader } from './apartments';
import { periodName, shownLabel } from './period-title';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import type { BillRow, BillState, BillsList } from './bills-data';
import { LEASE_YEAR, leaseYears } from './bills-data';
import type { PeriodChoice } from './settlement-data';
import type { FiledDocument } from './open-file';
import {
  closedNote,
  closedNotes as lockNotes,
  closedReason,
  lockedSign,
  lockInPlace,
} from './closed-note';
import { tabInfo } from './info-tip';
import { button, day, el, monthName, monthOnly, monthRange, robinBox, th } from './view-util';
import { iconAction, tipAction } from './icon-action';
import { rowMenu } from './row-menu';
import { closeUnderRow, underRow } from './payables';
import { TEXT } from './bills.text';

export type BillsState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' | 'no-period' | 'not-computable' }
  /**
   * `annual`: the period is a lease year («Annualità»), else the whole contract. With `periods`
   * and `onPeriod`, a past period can be chosen (plan 87, addendum).
   */
  | {
      kind: 'ready';
      list: BillsList;
      annual: boolean;
      periods?: PeriodChoice[];
      onPeriod?: (label: string) => void;
      /** Plan 88: the address of «Conguaglio» on a period, for the links of a closed one. */
      conguaglioHref?: (label: string) => string;
      /** Plan 88: the closed periods a bill just added counts in (supplementary settlement). */
      late?: readonly string[];
    };

/** Each kind of expense: its word and the name of its tint and icon (bills.css). */
export const CATEGORIES: Record<CostCategory, [string, string]> = {
  elettricita: [TEXT.categories.elettricita, 'electricity'],
  gas: [TEXT.categories.gas, 'gas'],
  acqua: [TEXT.categories.acqua, 'water'],
  internet: [TEXT.categories.internet, 'internet'],
  altro: [TEXT.categories.altro, 'other'],
  tari: [TEXT.categories.tari, 'tari'],
  condominio: [TEXT.categories.condominio, 'condominium'],
};

/**
 * R585 (user1, 20 Dec 2026): the state of a bill is a € coloured by its tone, in place of the
 * signs of signs.ts: green paid, yellow to pay, orange another amount, grey nothing to pay.
 */
type Tone = 'ok' | 'todo' | 'different' | 'none';
/** The tone and the word of each state, in the order of the legend. */
const STATES: Record<BillState, readonly [Tone, string]> = {
  paid: ['ok', TEXT.states.paid],
  waiting: ['todo', TEXT.states.waiting],
  different: ['different', TEXT.states.different],
  unchecked: ['todo', TEXT.states.unchecked],
  check: ['todo', TEXT.states.check],
  excluded: ['none', TEXT.states.excluded],
};
const CREDIT_NOTE = TEXT.creditNote;

function euroMark(tone: Tone, word: string): HTMLElement {
  const node = el('span', `icon bill-euro bill-euro-${tone}`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', word);
  node.title = word;
  return node;
}

/** A credit note still to settle is money back: grey, as nothing to pay. */
const stateOf = (row: BillRow): readonly [Tone, string] =>
  row.amount < 0 && row.state !== 'paid' && row.state !== 'excluded'
    ? ['none', `${CREDIT_NOTE} · ${STATES[row.state][1]}`]
    : STATES[row.state];

/** A button of one icon, named by `label` and on hover by `hint`. */
function iconButton(icon: string, label: string, hint: string, run: () => void): HTMLElement {
  const node = button('', run);
  node.className = 'icon-button bill-icon-button';
  node.setAttribute('aria-label', label);
  node.title = hint;
  const glyph = el('span', `icon ${icon}`);
  glyph.setAttribute('aria-hidden', 'true');
  node.append(glyph);
  return node;
}

/** «Fornitore · N. 123», «Condominio · rata 1/3 2026-27», «TARI · avviso 3/3 2026». */
export function billTitle(row: BillRow): string {
  if (row.instalment !== undefined) {
    const { index, count, esercizio } = row.instalment;
    return TEXT.instalment(row.category === 'tari', index, count, esercizio);
  }
  const supplier = row.supplier ?? CATEGORIES[row.category][0];
  return row.number === undefined ? supplier : TEXT.numbered(supplier, row.number);
}

/** The debit column: when it was debited (and how much, when different), else when it is due. */
export function debitText(row: BillRow): string {
  if (row.byHand !== undefined) return TEXT.paidByHand(day(row.byHand.date));
  if (row.debitDates.length > 0) {
    const dates = row.debitDates.map(day);
    return row.debited === undefined
      ? TEXT.debit(dates)
      : TEXT.debit(dates, formatEuro(row.debited));
  }
  return row.dueDate === undefined || row.state === 'excluded' ? '' : TEXT.dueOn(day(row.dueDate));
}

export const voci = (n: number): string => TEXT.items(n);

/**
 * A figure of a box: `label` may be a node (a label with its «i»); a negative value is red, as in
 * the tables (audit H8); no `note`, no line under it.
 */
export function figure(label: string | HTMLElement, value: string, note = ''): HTMLElement {
  const box = el('div', 'figure');
  box.append(
    typeof label === 'string' ? el('span', 'figure-label', label) : label,
    el('span', value.startsWith('-') ? 'figure-value negative' : 'figure-value', value),
  );
  if (note !== '') box.append(el('span', 'figure-label', note));
  return box;
}

function box(list: BillsList, annual: boolean): HTMLElement {
  const section = el('section', 'rent-box');
  section.setAttribute('aria-label', TEXT.summary);
  section.append(
    figure(
      TEXT.billsOf(annual),
      formatEuro(list.total.amount),
      TEXT.since(list.total.count, annual ? monthOnly(list.from) : monthName(list.from)),
    ),
    // Choice 20 (R603): the data only (the count is data too); what they mean is in the «i».
    figure(TEXT.counted, formatEuro(list.counted.amount)),
    figure(TEXT.waiting, formatEuro(list.waiting.amount), voci(list.waiting.count)),
  );
  return section;
}

/** The round tile of a kind of expense: `name` picks tint and icon (bills.css). */
export function categoryTile(word: string, name: string): HTMLElement {
  const tile = el('span', `bill-category bill-${name}`);
  tile.setAttribute('role', 'img');
  tile.setAttribute('aria-label', word);
  tile.append(el('span', 'icon'));
  return tile;
}

export const categoryIcon = (category: CostCategory): HTMLElement =>
  categoryTile(...CATEGORIES[category]);

type OpenDocument = (document: FiledDocument) => void;

/**
 * Plan 87: the panel of «Aggiungi bolletta», and «Collega il PDF» of a bill without one; R547: the
 * panel «Segna pagata» of a bill without its debit.
 */
export interface BillsAdd {
  panel: (onClose: () => void) => HTMLElement;
  link?: (row: Pick<BillRow, 'id'>) => void;
  paid?: (row: BillRow, onClose: () => void) => HTMLElement;
  /** R585: the bar that marks paid the bills ticked, read from `chosen`; `changed` after a tick. */
  paidMany?: (chosen: () => readonly BillRow[]) => { bar: HTMLElement; changed: () => void };
}

/** R547: the states of a bill that may be marked paid by hand. */
const UNPAID: readonly BillState[] = ['waiting', 'unchecked', 'check'];

/** R547: a bill that may be marked paid by hand; a credit note is money back, not «paid». */
const markable = (row: BillRow): boolean =>
  row.itemType === 'bill' &&
  row.amount >= 0 &&
  row.locked === undefined &&
  UNPAID.includes(row.state);

/** A bill that could be marked paid if its closed period did not count it (B-41, R603). */
const lockedBill = (row: BillRow): boolean =>
  markable({ ...row, locked: undefined }) && row.locked !== undefined;

/** Opens a panel of a row under it, in place of the one open (with what opened it). */
type OpenPanel = (make: (onClose: () => void) => HTMLElement, opener: HTMLElement) => void;

/** Plan 88: «a cavallo», with the share of this period when the core counts the bill. */
export function crossingText(row: BillRow): string | undefined {
  const { crossing } = row;
  if (crossing === undefined) return undefined;
  return crossing.inPeriod === undefined
    ? TEXT.crossing
    : TEXT.crossingIn(formatEuro(crossing.inPeriod));
}

const TARI_DETAIL = 'tari-quota';

/**
 * R609: how a TARI notice was split, under its row. A notice registered before format 21 has no
 * number. An amount never breaks across lines.
 */
function tariDetail(tari: TariDebit, onClose: () => void): HTMLElement {
  const euro = (amount: Cents): string => formatEuro(amount).replace(/([-€]) /g, '$1\u00a0');
  const panel = el('section', 'card settle-panel tari-detail');
  panel.id = TARI_DETAIL;
  const title = el('h2', '', TEXT.share);
  title.id = `${TARI_DETAIL}-titolo`;
  title.tabIndex = -1;
  panel.setAttribute('aria-labelledby', title.id);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') onClose();
  });
  const lines = el('dl', 'new-summary');
  const line = (label: string, value: string): void =>
    lines.append(el('dt', '', label), el('dd', '', value));
  const issued = tari.issueDate === undefined ? undefined : day(tari.issueDate);
  if (tari.number !== undefined) {
    line(TEXT.notice, issued === undefined ? tari.number : TEXT.noticeOf(tari.number, issued));
  } else if (issued !== undefined) line(TEXT.notice, TEXT.issuedOn(issued));
  line(TEXT.months, monthRange(tari.from, tari.to));
  line(TEXT.debitHead, TEXT.debitLine(euro(tari.total), day(tari.date), tari.payer.name));
  panel.append(title, lines);
  const { parts, outside, payer, debts } = tari;
  if (parts.length > 1 || outside !== undefined) panel.append(tariTable(parts, outside, euro));
  for (const { apartmentName, amount, commission } of debts) {
    const fee = commission === 0 ? undefined : euro(commission);
    panel.append(el('p', '', TEXT.owes(apartmentName, euro(amount), payer.name, fee)));
  }
  return panel;
}

/** The apartments of a shared notice: the part on the notice and the share of the debit. */
function tariTable(
  parts: TariDebit['parts'],
  outside: TariDebit['outside'],
  euro: (amount: Cents) => string,
): HTMLElement {
  const head = el('tr');
  for (const [label, className] of [
    [TEXT.apartment, ''],
    [TEXT.inNotice, 'num'],
    [TEXT.debitShare, 'num'],
  ] as const) {
    const cell = el('th', className, label);
    cell.scope = 'col';
    head.append(cell);
  }
  const sameMonths = parts.every((p) => p.from === parts[0]?.from && p.to === parts[0].to);
  const body = el('tbody');
  for (const p of parts) {
    const name = sameMonths
      ? p.apartmentName
      : TEXT.partOf(p.apartmentName, monthRange(p.from, p.to));
    const tr = el('tr');
    tr.append(
      el('td', '', name),
      el('td', 'num', euro(p.inNotice)),
      el('td', 'num', euro(p.share)),
    );
    body.append(tr);
  }
  if (outside !== undefined) {
    const tr = el('tr');
    tr.append(
      el('td', '', TEXT.notInRobin),
      el('td', 'num', euro(outside.inNotice)),
      el('td', 'num', euro(outside.share)),
    );
    body.append(tr);
  }
  const thead = el('thead');
  thead.append(head);
  const table = el('table', 'table');
  table.append(thead, body);
  return table;
}

function rowOf(
  row: BillRow,
  openDocument?: OpenDocument,
  add?: BillsAdd,
  open?: OpenPanel,
  /** R585: the box of the selection, on a bill that may be marked paid. */
  tick?: (row: BillRow, on: boolean) => void,
): HTMLElement {
  const tr = el('tr');
  if (tick !== undefined) {
    const cell = el('td', 'bill-check');
    if (markable(row)) {
      const check = el('input');
      check.type = 'checkbox';
      check.setAttribute('aria-label', TEXT.select(billTitle(row)));
      check.addEventListener('change', () => tick(row, check.checked));
      // The box inside a target of 32 px (REGOLE §6).
      const target = el('label', 'check-target');
      target.append(check);
      cell.append(target);
    }
    tr.append(cell);
  }
  const what = el('td');
  const cell = el('span', 'bill-cell');
  const text = el('span', 'bill-text');
  // R585: the title with the icon of its PDF, the months and «a cavallo» on one line.
  const title = el('span', 'bill-title-line');
  title.append(el('span', 'list-title-plain', billTitle(row)));
  const { document } = row;
  if (document !== undefined && openDocument !== undefined) {
    // The house icon of a PDF, its word in the house tooltip (owner rule, R601, R603).
    title.append(iconAction('pdf', TEXT.document(billTitle(row)), () => openDocument(document)));
  }
  const link = add?.link;
  if (row.linkable === true && link !== undefined) {
    // Plan 88 (answer 7), review M2: what a closing counted is read only until it is reopened.
    const { locked } = row;
    const glyph = el('span', 'icon icon-file-plus');
    // Its word in the house tooltip, as the PDF beside it (R603 round 1, m6); locked, the reason,
    // as the locked € (round 2).
    const tip = locked === undefined ? TEXT.link : closedReason(locked);
    const pick = tipAction(glyph, TEXT.linkPdf(billTitle(row)), tip, () => {
      if (locked === undefined) link(row);
    });
    const node = pick.querySelector('button');
    if (locked !== undefined && node !== null) lockInPlace(node, locked);
    title.append(pick);
  }
  const { tari } = row;
  if (tari !== undefined && open !== undefined) {
    const host = tipAction(
      el('span', 'icon icon-info'),
      TEXT.shareOf(billTitle(row)),
      TEXT.share,
      () => {
        if (info !== null) open((onClose) => tariDetail(tari, onClose), info);
      },
    );
    const info = host.querySelector('button');
    info?.setAttribute('aria-expanded', 'false');
    info?.setAttribute('aria-controls', TARI_DETAIL);
    // Esc closes the detail from the «i» too; the first one closes its tooltip (info-tip.ts).
    host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && info?.getAttribute('aria-expanded') === 'true') info.click();
    });
    title.append(host);
  }
  const detail = el('span', 'list-detail', monthRange(row.from, row.to));
  const crossing = crossingText(row);
  if (crossing !== undefined) detail.append(' · ', el('span', 'bill-crossing', crossing));
  text.append(title, detail);
  const note = row.byHand?.note;
  if (note !== undefined) text.append(el('span', 'list-detail bill-hand-note', note));
  cell.append(categoryIcon(row.category), text);
  what.append(cell);
  const amount = el('td', 'num');
  amount.append(el('span', row.amount < 0 ? 'amount negative' : 'amount', formatEuro(row.amount)));
  const state = el('td', 'state');
  const [tone, word] = stateOf(row);
  const sign = euroMark(tone, word);
  const paid = add?.paid;
  if (paid !== undefined && open !== undefined && markable(row)) {
    // R585: the yellow € opens «Segna pagata»; on hover, the state and the action.
    sign.removeAttribute('title');
    const mark = iconButton('', TEXT.markPaid(billTitle(row)), TEXT.markHint(word), () =>
      open((onClose) => paid(row, onClose), mark),
    );
    mark.replaceChildren(sign);
    state.append(mark);
  } else if (
    paid !== undefined &&
    open !== undefined &&
    lockedBill(row) &&
    row.locked !== undefined
  ) {
    // B-41 (R603): a bill counted by a closed period shows the € with the lock and its reason.
    state.append(
      lockedSign(
        sign,
        TEXT.lockedMark(billTitle(row), word),
        row.locked,
        `bolletta-chiusa-${row.id}`,
      ),
    );
  } else state.append(sign);
  // An amount never breaks across lines.
  const debit = el('td', 'debit', debitText(row).replace(/([-€]) /g, '$1\u00a0'));
  // R605: amount before status, as in the other tables (owner, 21 Dec 2026).
  tr.append(what, amount, state, debit);
  return tr;
}

export function select(
  label: string,
  options: readonly [string, string][],
  onChange: (value: string) => void,
): HTMLElement {
  const pill = el('span', 'select-pill');
  const node = el('select');
  node.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const option = el('option', '', text);
    option.value = value;
    node.append(option);
  }
  node.addEventListener('change', () => onChange(node.value));
  const chevron = el('span', 'icon icon-chevron-down');
  chevron.setAttribute('aria-hidden', 'true');
  pill.append(node, chevron);
  return pill;
}

const count = (n: number): string => TEXT.bills(n);

function listOf(list: BillsList, openDocument?: OpenDocument, add?: BillsAdd): HTMLElement {
  let category = '';
  let state = '';
  const body = el('tbody');
  const shown = el('span', 'muted', '');
  shown.setAttribute('aria-live', 'polite');
  const empty = el('p', 'muted', TEXT.noneFiltered);
  const table = el('table', 'table bills-table');
  const wrap = el('div', 'table-wrap');
  // Choice 11 (R603): one panel at a time, right under the row that opened it.
  const shut = (): void => {
    closeUnderRow(body);
    for (const node of body.querySelectorAll('[aria-expanded="true"]')) {
      node.setAttribute('aria-expanded', 'false');
    }
  };
  const open: OpenPanel = (make, opener) => {
    // An «i» with its detail open closes it (R609).
    const again = opener.getAttribute('aria-expanded') === 'true';
    shut();
    if (again) {
      opener.focus();
      return;
    }
    const panel = make(() => {
      shut();
      opener.focus();
    });
    if (opener.hasAttribute('aria-expanded')) opener.setAttribute('aria-expanded', 'true');
    panel.classList.add('bill-paid-panel');
    underRow(opener, panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  // R585: the bills ticked, marked paid together; a filter starts the selection again.
  const chosen = new Map<string, BillRow>();
  const many = list.rows.some(markable) ? add?.paidMany?.(() => [...chosen.values()]) : undefined;
  const tick =
    many === undefined
      ? undefined
      : (row: BillRow, on: boolean): void => {
          if (on) chosen.set(row.id, row);
          else chosen.delete(row.id);
          many.changed();
        };
  const draw = (): void => {
    const rows = list.rows.filter(
      (r) => (category === '' || r.category === category) && (state === '' || r.state === state),
    );
    chosen.clear();
    many?.changed();
    // No bill left to mark under these filters: no bar either.
    if (many !== undefined) many.bar.hidden = !rows.some(markable);
    body.replaceChildren(...rows.map((r) => rowOf(r, openDocument, add, open, tick)));
    shown.textContent = count(rows.length);
    wrap.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
  };

  const present = <T extends string>(of: (r: BillRow) => T): T[] => [...new Set(list.rows.map(of))];
  const categories = (Object.keys(CATEGORIES) as CostCategory[]).filter((c) =>
    present((r) => r.category).includes(c),
  );
  const states = (Object.keys(STATES) as BillState[]).filter((s) =>
    present((r) => r.state).includes(s),
  );
  const filters = el('div', 'bills-filters');
  filters.append(
    select(
      TEXT.type,
      [['', TEXT.allTypes], ...categories.map((c): [string, string] => [c, CATEGORIES[c][0]])],
      (value) => {
        category = value;
        draw();
      },
    ),
    select(
      TEXT.state,
      [['', TEXT.allStates], ...states.map((s): [string, string] => [s, STATES[s][1]])],
      (value) => {
        state = value;
        draw();
      },
    ),
    shown,
  );

  const head = el('tr');
  // One entry per colour, its states told together.
  const words = new Map<Tone, string[]>();
  for (const [tone, word] of [...Object.values(STATES), ['none', CREDIT_NOTE] as const]) {
    words.set(tone, [...(words.get(tone) ?? []), word]);
  }
  const legend = [...words].map(([tone, list]) => {
    const word = list.join(' · ');
    return { sign: euroMark(tone, word), word };
  });
  if (many !== undefined) {
    const pick = th('');
    pick.className = 'visually-hidden-th';
    pick.append(el('span', 'visually-hidden', TEXT.selectHead));
    head.append(pick);
  }
  head.append(
    th(TEXT.bill),
    th(TEXT.amount, 'num'),
    legendHeader(TEXT.state, 'bills-legend', legend),
    th(TEXT.debitHead),
  );
  const thead = el('thead');
  thead.append(head);
  table.append(thead, body);
  wrap.append(table);
  draw();
  // Filters and selection with their list, apart from the box above (user1, 20 Dec 2026).
  const group = el('div', 'bills-list');
  group.append(filters, ...(many === undefined ? [] : [many.bar]), wrap, empty);
  return group;
}

/**
 * Plan 88 (answers 1 and 7 of user1): the line of a closed period, and of the closed periods a
 * bill just added counts in; each links to «Conguaglio», where «Riapri il conguaglio» is.
 */
function closedNotes(state: Extract<BillsState, { kind: 'ready' }>): HTMLElement[] {
  const { list, conguaglioHref: href, late = [] } = state;
  const note = (before: string, label: string, link: string) => {
    const p = el('p', 'page-note bills-closed-note');
    const glyph = el('span', 'icon icon-info');
    glyph.setAttribute('aria-hidden', 'true');
    p.append(glyph, before);
    if (href === undefined) p.append(`${link}.`);
    else {
      const a = el('a', 'link', link);
      a.href = href(label);
      p.append(a, '.');
    }
    return p;
  };
  const notes: HTMLElement[] = [];
  if (list.closed === true) notes.push(closedNote(list.label, 'bills-closed-note', href, true));
  // Review M2: a bill a cavallo counted by another closed period.
  const others = list.rows.map((r) => (r.locked === list.label ? undefined : r.locked));
  notes.push(...lockNotes(others, 'bills-closed-note', href));
  for (const label of late.filter((l) => l !== list.label || list.closed !== true)) {
    notes.push(note(TEXT.lateNote(label), label, TEXT.lateLink(label)));
  }
  return notes;
}

/**
 * Draws the tab into `outlet`, replacing what was there; once loaded, «Aggiungi bolletta»,
 * «Importa da un’altra cartella» with `importPdfs` (plan 94) and «Apri la cartella Da_smistare».
 */
export function renderBills(
  outlet: HTMLElement,
  state: BillsState,
  /** «Importa da un’altra cartella» (plan 94); absent with the fixed data and the trial folder. */
  importPdfs?: () => void,
  openInbox?: () => void,
  /** «Documento» on a bill (plan 80); absent with the fixed data and the trial folder. */
  openDocument?: OpenDocument,
  /** «Aggiungi bolletta» (plan 87); absent with the fixed data. */
  add?: BillsAdd,
): void {
  outlet.classList.add('bills');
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
  const field: HTMLElement[] = [];
  if (openInbox !== undefined || add !== undefined || importPdfs !== undefined) {
    const bar = el('div', 'bills-actions');
    if (add !== undefined) {
      const adding = button(TEXT.add, () => {
        if (outlet.querySelector('.bill-add-panel') !== null) return;
        const panel = add.panel(() => {
          panel.remove();
          adding.focus();
        });
        panel.classList.add('bill-add-panel');
        bar.after(panel);
        panel.querySelector<HTMLElement>('h2')?.focus();
      });
      adding.className = 'btn btn-primary';
      bar.append(adding);
    }
    // Choice 4 (R603): «Aggiungi bolletta» the one primary; the folders in one «⋯» beside it.
    const folders = [
      ...(importPdfs === undefined ? [] : [[TEXT.importOther, importPdfs] as const]),
      ...(openInbox === undefined ? [] : [[TEXT.openInbox, openInbox, 'folder'] as const]),
    ];
    if (folders.length > 0) bar.append(rowMenu(TEXT.menuName, folders));
    field.push(bar);
  }
  const notes = {
    missing: TEXT.missing,
    'no-period': TEXT.noPeriod,
    'not-computable': TEXT.notComputable,
  } as const;
  if (state.kind !== 'ready') {
    outlet.replaceChildren(...field, el('p', 'muted', notes[state.kind]));
    return;
  }
  // Choice 4 (R603): the period first, then the actions.
  const { list } = state;
  const annual = state.annual || list.label.startsWith(LEASE_YEAR);
  const label = shownLabel(list.label.replace(LEASE_YEAR, ''), list.from, list.to);
  const { periods = [], onPeriod } = state;
  const choosing = periods.length > 1 && onPeriod !== undefined;
  const current = periods.find((p) => p.label === list.label);
  let chip: HTMLElement = el(
    'p',
    'period-chip',
    current === undefined ? TEXT.chip(annual, label) : periodName(current),
  );
  if (choosing) {
    // A lease year of shorter periods is offered whole too, before its periods (user1, 16 Dec 2026).
    const years = leaseYears(periods);
    chip = select(
      TEXT.period,
      periods.flatMap((p): [string, string][] => {
        const year = years.find((y) => y.periods[0] === p.label);
        return [
          ...(year === undefined
            ? []
            : [
                [
                  `${LEASE_YEAR}${year.label}`,
                  TEXT.leaseYear(shownLabel(year.label, year.from, year.to)),
                ] as [string, string],
              ]),
          [p.label, periodName(p)],
        ];
      }),
      onPeriod,
    );
    const chosen = chip.querySelector('select');
    if (chosen !== null) chosen.value = list.label;
  }
  // The «i» of the tab before the period (R542).
  const top = el('div', 'condo-bar');
  top.append(
    tabInfo(TEXT.title, 'bills-info', [
      TEXT.order(annual, choosing),
      // Choice 20 (R603): what the figures mean, word for word as they were under them.
      TEXT.figureInfo(TEXT.counted, TEXT.countedNote),
      TEXT.figureInfo(TEXT.waiting, TEXT.waitingNote),
    ]),
    chip,
  );
  if (list.rows.length === 0) {
    // Choice 25 (R603): a page with nothing is Robin asleep, as «Da rivedere».
    outlet.replaceChildren(
      top,
      ...field,
      ...closedNotes(state),
      robinBox(
        'sleep',
        el('p', 'muted', TEXT.none(list.label.startsWith(LEASE_YEAR), label, choosing)),
      ),
    );
    return;
  }
  outlet.replaceChildren(
    top,
    ...field,
    ...closedNotes(state),
    box(list, annual),
    listOf(list, openDocument, add),
  );
}
