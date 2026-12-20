/**
 * «Bollette» of an apartment (Figma 07 and 07b, plan 37): the box with the amounts of the
 * documents, the filters «Tipologia» and «Stato», and one row for each bill or instalment of the
 * settlement period, most recent first. A view over `billsList`: it formats, it computes nothing.
 * «Apri la cartella Da_smistare» opens it with the system app (plan 79, inside the app only), and
 * «Documento» the PDF of a bill (plan 80). «Aggiungi bolletta» opens the panel of bill-add.ts
 * above the list, and a bill without a PDF has «Collega il PDF» (plan 87). Left out: the menu of
 * each row (plan 37).
 */
import { formatEuro, monthRangeLabel } from '@bollette/core';
import type { CostCategory } from '@bollette/core';
import { legendHeader } from './apartments';
import { periodName, shownLabel } from './period-title';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import type { BillRow, BillState, BillsList } from './bills-data';
import { LEASE_YEAR, leaseYears } from './bills-data';
import type { PeriodChoice } from './settlement-data';
import type { FiledDocument } from './open-file';
import { closedNote, closedNotes as lockNotes, lockedButton } from './closed-note';
import { tabInfo } from './info-tip';
import { button, day, el, monthName, monthOnly } from './view-util';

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

export const CATEGORIES: Record<CostCategory, [string, string]> = {
  elettricita: ['Luce', 'electricity'],
  gas: ['Gas', 'gas'],
  acqua: ['Acqua', 'water'],
  internet: ['Internet', 'internet'],
  altro: ['Altro', 'other'],
  tari: ['TARI', 'tari'],
  condominio: ['Condominio', 'condominium'],
};

/**
 * R585 (user1, 20 Dec 2026): the state of a bill is a € coloured by its tone, in place of the
 * signs of signs.ts: green paid, yellow to pay, orange another amount, grey nothing to pay.
 */
type Tone = 'ok' | 'todo' | 'different' | 'none';
/** The tone and the word of each state, in the order of the legend. */
const STATES: Record<BillState, readonly [Tone, string]> = {
  paid: ['ok', 'Pagata'],
  waiting: ['todo', 'In attesa di pagamento'],
  different: ['different', 'Importo diverso'],
  unchecked: ['todo', 'Da verificare'],
  check: ['todo', 'Da controllare'],
  excluded: ['none', 'Fuori conguaglio'],
};
const CREDIT_NOTE = 'Nota di credito';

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
    const what = row.category === 'tari' ? 'TARI · avviso' : 'Condominio · rata';
    return `${what} ${String(index)}/${String(count)} ${esercizio}`;
  }
  const supplier = row.supplier ?? CATEGORIES[row.category][0];
  return row.number === undefined ? supplier : `${supplier} · N. ${row.number}`;
}

/** The debit column: when it was debited (and how much, when different), else when it is due. */
export function debitText(row: BillRow): string {
  if (row.byHand !== undefined) return `Pagata a mano il ${day(row.byHand.date)}`;
  if (row.debitDates.length > 0) {
    const dates = row.debitDates.map(day).join(' e ');
    return row.debited === undefined
      ? `Addebito ${dates}`
      : `Addebito ${dates} di ${formatEuro(row.debited)}`;
  }
  return row.dueDate === undefined || row.state === 'excluded'
    ? ''
    : `Scade il ${day(row.dueDate)}`;
}

export const voci = (n: number): string => `${String(n)} ${n === 1 ? 'voce' : 'voci'}`;

export function figure(label: string, value: string, note: string): HTMLElement {
  const box = el('div', 'figure');
  box.append(
    el('span', 'figure-label', label),
    el('span', 'figure-value', value),
    el('span', 'figure-label', note),
  );
  return box;
}

function box(list: BillsList, annual: boolean): HTMLElement {
  const section = el('section', 'rent-box');
  section.setAttribute('aria-label', 'Riepilogo');
  section.append(
    figure(
      annual ? "Bollette dell'annualità" : 'Bollette del periodo',
      formatEuro(list.total.amount),
      `${voci(list.total.count)} da ${annual ? monthOnly(list.from) : monthName(list.from)}`,
    ),
    figure(
      'Contano nel conguaglio',
      formatEuro(list.counted.amount),
      "pagate: nell'estratto conto o segnate a mano",
    ),
    figure(
      'In attesa di pagamento',
      formatEuro(list.waiting.amount),
      `${voci(list.waiting.count)}: fuori dal conguaglio finché non c'è l'addebito`,
    ),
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

/** Opens a panel of a row above the table, in place of the one open (with what opened it). */
type OpenPanel = (make: (onClose: () => void) => HTMLElement, opener: HTMLElement) => void;

/** Plan 88: «a cavallo», with the share of this period when the core counts the bill. */
export function crossingText(row: BillRow): string | undefined {
  const { crossing } = row;
  if (crossing === undefined) return undefined;
  return crossing.inPeriod === undefined
    ? 'A cavallo con un altro periodo'
    : `A cavallo: ${formatEuro(crossing.inPeriod)} in questo periodo`;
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
      check.setAttribute('aria-label', `Seleziona: ${billTitle(row)}`);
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
    title.append(
      iconButton('icon-file-pdf', `Documento: ${billTitle(row)}`, 'Apri il PDF', () =>
        openDocument(document),
      ),
    );
  }
  const link = add?.link;
  if (row.linkable === true && link !== undefined) {
    const pick = iconButton(
      'icon-file-plus',
      `Collega il PDF: ${billTitle(row)}`,
      'Collega il PDF',
      () => link(row),
    );
    // Plan 88 (answer 7), review M2: what a closing counted is read only until it is reopened.
    title.append(row.locked === undefined ? pick : lockedButton(pick, row.locked));
  }
  const detail = el('span', 'list-detail', monthRangeLabel(row.from, row.to));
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
    const mark = iconButton('', `Segna pagata: ${billTitle(row)}`, `${word} · Segna pagata`, () =>
      open((onClose) => paid(row, onClose), mark),
    );
    mark.replaceChildren(sign);
    state.append(mark);
  } else state.append(sign);
  // An amount never breaks across lines.
  const debit = el('td', 'debit', debitText(row).replace(/([-€]) /g, '$1\u00a0'));
  tr.append(what, state, amount, debit);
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

const count = (n: number): string => `${String(n)} ${n === 1 ? 'bolletta' : 'bollette'}`;

function listOf(list: BillsList, openDocument?: OpenDocument, add?: BillsAdd): HTMLElement {
  let category = '';
  let state = '';
  const body = el('tbody');
  const shown = el('span', 'muted', '');
  shown.setAttribute('aria-live', 'polite');
  const empty = el('p', 'muted', 'Nessuna bolletta con questi filtri.');
  const table = el('table', 'table bills-table');
  const wrap = el('div', 'table-wrap');
  const slot = el('div');
  const open: OpenPanel = (make, opener) => {
    const panel = make(() => {
      panel.remove();
      opener.focus();
    });
    panel.classList.add('bill-paid-panel');
    slot.replaceChildren(panel);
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
  const tally = (pick: (r: BillRow) => boolean): string => String(list.rows.filter(pick).length);
  const categories = (Object.keys(CATEGORIES) as CostCategory[]).filter((c) =>
    present((r) => r.category).includes(c),
  );
  const states = (Object.keys(STATES) as BillState[]).filter((s) =>
    present((r) => r.state).includes(s),
  );
  const filters = el('div', 'bills-filters');
  filters.append(
    select(
      'Tipologia',
      [
        ['', `Tipologia: tutte (${String(list.rows.length)})`],
        ...categories.map((c): [string, string] => [
          c,
          `${CATEGORIES[c][0]} (${tally((r) => r.category === c)})`,
        ]),
      ],
      (value) => {
        category = value;
        draw();
      },
    ),
    select(
      'Stato',
      [['', 'Stato: tutti'], ...states.map((s): [string, string] => [s, STATES[s][1]])],
      (value) => {
        state = value;
        draw();
      },
    ),
    shown,
  );

  const head = el('tr');
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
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
    pick.append(el('span', 'visually-hidden', 'Seleziona'));
    head.append(pick);
  }
  head.append(
    th('Bolletta'),
    legendHeader('Stato', 'bills-legend', legend),
    th('Importo', 'num'),
    th('Addebito'),
  );
  const thead = el('thead');
  thead.append(head);
  table.append(thead, body);
  wrap.append(table);
  draw();
  // Filters and selection with their list, apart from the box above (user1, 20 Dec 2026).
  const group = el('div', 'bills-list');
  group.append(filters, ...(many === undefined ? [] : [many.bar]), slot, wrap, empty);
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
    notes.push(
      note(
        `Il conguaglio ${label} è chiuso: la bolletta aggiunta conta nel suo conguaglio supplementare. Per riaprirlo: `,
        label,
        `Conguaglio ${label}`,
      ),
    );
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
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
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
      const adding = button('Aggiungi bolletta', () => {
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
    if (importPdfs !== undefined) {
      const importing = button('Importa da un’altra cartella', importPdfs);
      importing.className = 'btn btn-secondary';
      bar.append(importing);
    }
    if (openInbox !== undefined) {
      const open = button('Apri la cartella Da_smistare', openInbox);
      open.className = 'btn btn-secondary';
      bar.append(open);
    }
    field.push(bar);
  }
  const notes = {
    missing: 'Questo appartamento non è nel gruppo.',
    'no-period':
      'Nessun periodo di conguaglio in corso: le bollette si vedono quando un contratto copre oggi.',
    'not-computable':
      'Il conguaglio di questo periodo non si può calcolare: controlla contratti e inquilini.',
  } as const;
  if (state.kind !== 'ready') {
    outlet.replaceChildren(...field, el('p', 'muted', notes[state.kind]));
    return;
  }
  const { list } = state;
  const annual = state.annual || list.label.startsWith(LEASE_YEAR);
  const label = shownLabel(list.label.replace(LEASE_YEAR, ''), list.from, list.to);
  const { periods = [], onPeriod } = state;
  const choosing = periods.length > 1 && onPeriod !== undefined;
  const current = periods.find((p) => p.label === list.label);
  let chip: HTMLElement = el(
    'p',
    'period-chip',
    current === undefined ? `${annual ? 'Annualità' : 'Contratto'} ${label}` : periodName(current),
  );
  if (choosing) {
    // A lease year of shorter periods is offered whole too, before its periods (user1, 16 Dec 2026).
    const years = leaseYears(periods);
    chip = select(
      'Periodo',
      periods.flatMap((p): [string, string][] => {
        const year = years.find((y) => y.periods[0] === p.label);
        return [
          ...(year === undefined
            ? []
            : [
                [
                  `${LEASE_YEAR}${year.label}`,
                  `Annualità ${shownLabel(year.label, year.from, year.to)}`,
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
    tabInfo('Bollette', 'bills-info', [
      !annual
        ? 'Ordinate dalla più recente.'
        : choosing
          ? 'Ordinate dalla più recente. Le annualità precedenti si scelgono nel periodo.'
          : 'Ordinate dalla più recente. Le annualità precedenti sono nello Storico.',
    ]),
    chip,
  );
  if (list.rows.length === 0) {
    outlet.replaceChildren(
      ...field,
      top,
      ...closedNotes(state),
      el(
        'p',
        'muted',
        `Nessuna bolletta ${list.label.startsWith(LEASE_YEAR) ? 'nell’annualità' : 'nel periodo'} ${label}. Quelle dei periodi passati ${
          choosing ? 'si scelgono nel periodo' : 'sono nella scheda «Storico»'
        }.`,
      ),
    );
    return;
  }
  outlet.replaceChildren(
    ...field,
    top,
    ...closedNotes(state),
    box(list, annual),
    listOf(list, openDocument, add),
  );
}
