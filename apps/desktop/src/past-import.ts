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

export interface PastImportActions {
  run: (choice: PastChoice) => Promise<ActionOutcome>;
  toast: (text: string, undo?: readonly string[]) => void;
  reload: () => void;
}

const NOT_IN_FILE = 'non nel file';
const NOT_READ = 'non letto';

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
const text = (v: string): string => v;

/** A table of rows, each with the tick «Lascia fuori» first. */
function rowsTable<R extends { row: number; unread?: readonly string[] }>(
  caption: string,
  heads: readonly string[],
  rows: readonly R[],
  cells: (r: R, unread: (field: string) => boolean) => HTMLElement[],
  leftOut: (r: R) => boolean,
  ticks: Map<number, HTMLInputElement>,
): HTMLElement {
  const table = el('table', 'table past-table');
  table.append(el('caption', '', caption));
  const head = el('tr');
  for (const label of ['Lascia fuori', 'Riga', ...heads]) {
    const th = el('th', '', label);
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
    tick.checked = leftOut(r);
    tick.setAttribute('aria-label', `Lascia fuori la riga ${String(r.row)}`);
    ticks.set(r.row, tick);
    const first = el('td');
    first.append(tick);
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
        months ?? 'mesi non letti',
      ),
    );
    return td;
  };
  // The bank fee has no column here: when it was there and could not be read, the row says so.
  const code = cell(b.code, unread('code'), text);
  if (unread('fee')) code.append(el('span', 'list-detail past-missing', 'non letto: commissione'));
  return [
    code,
    cell(b.type, unread('type'), text),
    cell(b.amount, unread('amount'), money),
    cell(b.finalAmount, unread('finalAmount'), money),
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
    cell(r.forfait, unread('forfait'), money),
    cell(r.paid, unread('paid'), money),
    cell(r.due, unread('due'), money),
  ];
}

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

export function pastImportPanel(
  file: PastFile,
  actions: PastImportActions,
  onClose: () => void,
): HTMLElement {
  const { read } = file;
  // What was read in each sheet.
  const sheets = el('ul', 'past-sheets');
  for (const sheet of read.sheets) {
    const said =
      sheet.used === 'register'
        ? `${count(read.bills.length, 'bolletta letta', 'bollette lette')}`
        : sheet.used === 'settlements'
          ? `${count(read.settlements.length, 'riga di conguaglio letta', 'righe di conguaglio lette')}`
          : 'non letto';
    sheets.append(el('li', '', `${sheet.name}: ${said}`));
  }
  const fromFile = el('div', 'field');
  fromFile.append(el('span', 'field-label', `Letto da ${file.name}`), sheets);

  const proposal = read.proposal;
  const labelRead = (): string | null => {
    const value = label.value.trim();
    return say(value === '' ? 'Scrivi il nome dell’annualità, per esempio 2023-24.' : '')
      ? value
      : null;
  };
  const label = textInput(proposal?.label ?? '', labelRead);
  const { wrap: labelWrap, say } = fieldOf('passata-nome', 'Annualità', label, {
    required: true,
    help: 'Il nome con cui compare nello Storico.',
  });
  const from = monthField('passata-da', 'Dal mese', proposal?.from);
  const to = monthField('passata-a', 'Al mese', proposal?.to);
  const help = el(
    'p',
    'field-help',
    proposal === undefined
      ? 'Robin non ha letto i mesi nel file: scrivili tu.'
      : 'Robin propone i mesi dalla prima all’ultima bolletta letta: correggili se serve.',
  );

  const billTicks = new Map<number, HTMLInputElement>();
  const settlementTicks = new Map<number, HTMLInputElement>();
  const parts: HTMLElement[] = [fromFile, labelWrap, from.wrap, to.wrap, help];
  if (read.bills.length > 0) {
    parts.push(
      rowsTable(
        'Bollette',
        ['Codice', 'Tipo', 'Importo', 'Importo finale', 'Emessa il', 'Scadenza', 'Periodo'],
        read.bills,
        billCells,
        // A row with neither kind nor code (only amounts) is often a total: left out to start with.
        (b) => b.type === undefined && b.code === undefined,
        billTicks,
      ),
    );
    if (read.bills.some((b) => b.type === undefined && b.code === undefined)) {
      parts.push(
        el(
          'p',
          'field-help',
          'Le righe senza tipo né codice sono spesso dei totali: sono lasciate fuori, togli la spunta per tenerle.',
        ),
      );
    }
  }
  if (read.settlements.length > 0) {
    parts.push(
      rowsTable(
        'Conguagli',
        ['Inquilino', 'Camera', 'Periodo', 'Forfait versato', 'Conguaglio versato', 'Da versare'],
        read.settlements,
        settlementCells,
        // A row without a tenant is often a subtotal: left out unless the person keeps it.
        (r) => r.tenant === undefined,
        settlementTicks,
      ),
      el(
        'p',
        'field-help',
        'Le righe senza inquilino sono spesso dei totali: sono lasciate fuori, togli la spunta per tenerle.',
      ),
    );
  }
  const ticked = (ticks: Map<number, HTMLInputElement>) =>
    new Set([...ticks].filter(([, tick]) => tick.checked).map(([row]) => row));

  return formPanel({
    title: 'Importa annualità conclusa',
    about: [
      'Robin la tiene chiusa e in sola lettura: non entra in nessun conguaglio né calcolo, solo nello Storico e nel confronto dei consumi. Si annulla da Cronologia.',
    ],
    fields: parts,
    submit: 'Importa',
    run: () => {
      const name = labelRead();
      const first = from.read();
      const last = to.read();
      if (name === null || first === null || last === null) return undefined;
      if (first > last) {
        return Promise.resolve({
          ok: false,
          text: 'Il mese finale viene prima di quello iniziale.',
        });
      }
      return actions.run({
        label: name,
        from: first,
        to: last,
        leaveOut: { bills: ticked(billTicks), settlements: ticked(settlementTicks) },
      });
    },
    actions,
    onClose,
  });
}
