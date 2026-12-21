/**
 * The review of «Importa annualità conclusa» (plan 95): what Robin read in each sheet of the old
 * Excel, the label and months it proposes (to change), the rows with what is missing or could not
 * be read, a tick to leave a row out, then one «Importa». Nothing is computed here.
 */
import { formatEuro } from '@bollette/core';
import type { Cents, PastBill, PastSettlement } from '@bollette/core';
import { monthField } from './apartment-new';
import type { PastChoice, PastFile } from './past-import-data';
import { fieldOf, formPanel, textInput } from './payables';
import type { ActionOutcome } from './settlement-data';
import { day, el, monthName } from './view-util';
import { TEXT } from './past-import.text';

export interface PastImportActions {
  run: (choice: PastChoice) => Promise<ActionOutcome>;
  toast: (text: string, undo?: readonly string[]) => void;
  reload: () => void;
}

const NOT_IN_FILE = TEXT.notInFile;
const NOT_READ = TEXT.notRead;

/** A cell: the value, or «non letto» / «non nel file» marked. */
function cell<T>(
  value: T | undefined,
  unread: boolean,
  show: (v: T) => string | HTMLElement,
): HTMLElement {
  if (value === undefined) return el('td', 'past-missing', unread ? NOT_READ : NOT_IN_FILE);
  const td = el('td');
  td.append(show(value));
  return td;
}
/** Negatives in red, as everywhere (27 Nov rules). */
const money = (v: Cents): HTMLElement =>
  el('span', v < 0 ? 'amount negative' : 'amount', formatEuro(v));
/** An amount cell, on the right (REGOLE «Tabelle»). */
const amount = (td: HTMLElement): HTMLElement => {
  td.classList.add('num');
  return td;
};
const text = (v: string): string => v;

/** A table of rows, each with the tick «Tieni» first, unticked on a row left out (C-L9, R603). */
function rowsTable<R extends { row: number; unread?: readonly string[] }>(
  caption: string,
  heads: readonly string[],
  rows: readonly R[],
  cells: (r: R, unread: (field: string) => boolean) => HTMLElement[],
  leftOut: (r: R) => boolean,
  ticks: Map<number, HTMLInputElement>,
  /** The columns of `heads` that hold amounts: on the right. */
  amounts: readonly number[],
): HTMLElement {
  const table = el('table', 'table past-table');
  table.append(el('caption', '', caption));
  const head = el('tr');
  for (const [i, label] of [TEXT.keep, TEXT.row, ...heads].entries()) {
    const th = el('th', amounts.includes(i - 2) ? 'num' : '', label);
    th.scope = 'col';
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  for (const r of rows) {
    const tr = el('tr');
    const tick = el('input');
    tick.type = 'checkbox';
    tick.checked = !leftOut(r);
    tick.setAttribute('aria-label', TEXT.keepRow(r.row));
    ticks.set(r.row, tick);
    // The box inside a target of 32 px (REGOLE §6).
    const target = el('label', 'check-target');
    target.append(tick);
    const first = el('td');
    first.append(target);
    const at = el('th', '', String(r.row));
    at.scope = 'row';
    tr.append(first, at, ...cells(r, (field) => r.unread?.includes(field) === true));
    body.append(tr);
  }
  table.append(thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return wrap;
}

function billCells(b: PastBill, unread: (field: string) => boolean): HTMLElement[] {
  const months =
    b.from === undefined || b.to === undefined
      ? undefined
      : b.from === b.to
        ? monthName(b.from)
        : `${monthName(b.from)} – ${monthName(b.to)}`;
  const periodCell = (): HTMLElement => {
    if (b.periodText === undefined && months === undefined) {
      return cell(undefined, unread('period'), text);
    }
    const td = el('td', '', b.periodText ?? '');
    td.append(
      el(
        'span',
        months === undefined ? 'list-detail past-missing' : 'list-detail',
        months ?? TEXT.monthsNotRead,
      ),
    );
    return td;
  };
  // The bank fee has no column here: when it was there and could not be read, the row says so.
  const code = cell(b.code, unread('code'), text);
  if (unread('fee')) code.append(el('span', 'list-detail past-missing', TEXT.feeNotRead));
  return [
    code,
    cell(b.type, unread('type'), text),
    amount(cell(b.amount, unread('amount'), money)),
    amount(cell(b.finalAmount, unread('finalAmount'), money)),
    cell(b.issueDate, unread('issueDate'), day),
    cell(b.dueDate, unread('dueDate'), day),
    periodCell(),
  ];
}

function settlementCells(r: PastSettlement, unread: (field: string) => boolean): HTMLElement[] {
  return [
    cell(r.tenant, unread('tenant'), text),
    cell(r.room, unread('room'), text),
    cell(r.periodText, unread('period'), text),
    amount(cell(r.forfait, unread('forfait'), money)),
    amount(cell(r.paid, unread('paid'), money)),
    amount(cell(r.due, unread('due'), money)),
  ];
}

export function pastImportPanel(
  file: PastFile,
  actions: PastImportActions,
  onClose: () => void,
): HTMLElement {
  const { read } = file;
  // What was read in each sheet.
  const sheets = el('ul', 'past-sheets');
  for (const sheet of read.sheets) {
    const n = sheet.used === 'register' ? read.bills.length : read.settlements.length;
    sheets.append(el('li', '', TEXT.sheet(sheet.name, sheet.used, n)));
  }
  const fromFile = el('div', 'field');
  fromFile.append(el('span', 'field-label', TEXT.readFrom(file.name)), sheets);

  const proposal = read.proposal;
  const labelRead = (): string | null => {
    const value = label.value.trim();
    return say(value === '' ? TEXT.writeName : '') ? value : null;
  };
  const label = textInput(proposal?.label ?? '', labelRead);
  const { wrap: labelWrap, say } = fieldOf('passata-nome', TEXT.name, label, {
    required: true,
    info: TEXT.nameHelp,
  });
  const from = monthField('passata-da', TEXT.fromMonth, proposal?.from);
  const to = monthField('passata-a', TEXT.toMonth, proposal?.to);
  const help = el('p', 'field-help', proposal === undefined ? TEXT.noMonths : TEXT.proposedMonths);

  const billTicks = new Map<number, HTMLInputElement>();
  const settlementTicks = new Map<number, HTMLInputElement>();
  const parts: HTMLElement[] = [fromFile, labelWrap, from.wrap, to.wrap, help];
  if (read.bills.length > 0) {
    parts.push(
      rowsTable(
        TEXT.bills,
        TEXT.billHeads,
        read.bills,
        billCells,
        // A row with neither kind nor code (only amounts) is often a total: left out to start with.
        (b) => b.type === undefined && b.code === undefined,
        billTicks,
        [2, 3],
      ),
    );
    if (read.bills.some((b) => b.type === undefined && b.code === undefined)) {
      parts.push(el('p', 'field-help', TEXT.totalsBills));
    }
  }
  if (read.settlements.length > 0) {
    parts.push(
      rowsTable(
        TEXT.settlements,
        TEXT.settlementHeads,
        read.settlements,
        settlementCells,
        // A row without a tenant is often a subtotal: left out unless the person keeps it.
        (r) => r.tenant === undefined,
        settlementTicks,
        [3, 4, 5],
      ),
      el('p', 'field-help', TEXT.totalsSettlements),
    );
  }
  // The rows left out are the ones not kept.
  const unticked = (ticks: Map<number, HTMLInputElement>) =>
    new Set([...ticks].filter(([, tick]) => !tick.checked).map(([row]) => row));

  const panel = formPanel({
    title: TEXT.title,
    about: [TEXT.about],
    fields: parts,
    submit: TEXT.submit,
    run: () => {
      const name = labelRead();
      const first = from.read();
      const last = to.read();
      if (name === null || first === null || last === null) return undefined;
      if (first > last) {
        // Under the last month, as any error of a field; the panel then focuses it.
        // (`monthField` is of apartment-new.ts and gives no `say`: its error line is used.)
        const error = to.wrap.querySelector('.field-error');
        if (error !== null) error.textContent = TEXT.order;
        to.wrap.querySelector('input')?.setAttribute('aria-invalid', 'true');
        return undefined;
      }
      return actions.run({
        label: name,
        from: first,
        to: last,
        leaveOut: { bills: unticked(billTicks), settlements: unticked(settlementTicks) },
      });
    },
    actions,
    onClose,
  });
  // Two tables of 7 and 8 columns: the panel takes the width of the page (audit M13).
  panel.classList.add('wide');
  return panel;
}
