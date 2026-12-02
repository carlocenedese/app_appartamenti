/**
 * «Scadenze e pagamenti» (Figma 15, plan 43): the owner's payables of every apartment in one
 * list, with a filter by state and one by kind. A view over `payableRows`: it formats, the state
 * of each item is the core's. Nothing is written from here yet (plan 44).
 */
import { formatEuro } from '@bollette/core';
import type { PayableItemKind } from '@bollette/core';
import { legendHeader } from './apartments';
import { categoryTile, select, voci } from './bills';
import { dash, failure, placeholder } from './home';
import type { HomeState } from './home';
import type { PayableRow } from './payables-data';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { day, el } from './view-util';

export type PayablesState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'ready'; rows: readonly PayableRow[] };

/** The word of each kind, and its category (word and tile of bills.css), in the order of the menu. */
const KINDS: Record<PayableItemKind, [string, string, string]> = {
  imu: ['IMU', 'Imposte', 'taxes'],
  condominio: ['Condominio', 'Condominio', 'condominium'],
  tari: ['TARI', 'TARI', 'tari'],
  registro: ['Imposta di registro', 'Imposte', 'taxes'],
  bollo: ['Imposta di bollo', 'Imposte', 'taxes'],
  cedolare: ['Cedolare secca', 'Imposte', 'taxes'],
  f24: ['F24', 'Imposte', 'taxes'],
  altro: ['Altra voce', 'Altro', 'other'],
};

/** The signs of the legend, in its order. One shape, one meaning (signs.ts). */
const SIGNS = {
  paid: ['ok', 'Pagata'],
  late: ['late', 'In ritardo'],
  different: ['partial', 'Importo diverso'],
  reconcile: ['partial', 'Da riconciliare'],
  due: ['todo', 'In scadenza'],
  amount: ['todo', 'Importo da inserire'],
  planned: ['soon', 'Programmata'],
} as const satisfies Record<string, Signed>;

/** «IMU · rata 2/2 2026», «TARI · avviso 1/3 2026», «Cedolare secca 2026»: as in «Bollette». */
export function payableTitle(row: PayableRow): string {
  const [word] = KINDS[row.kind];
  if (row.rate !== undefined) {
    const { index, count, label } = row.rate;
    return `${word} · ${row.kind === 'tari' ? 'avviso' : 'rata'} ${String(index)}/${String(count)} ${label}`;
  }
  return row.taxYear === undefined ? word : `${word} ${String(row.taxYear)}`;
}

/**
 * The sign of an item. Late wins, as on the Home (R415); then a debit that differs from what was
 * expected (the half circle wins over the triangle, REGOLE «Stati»); then what is up to the
 * person, with the word of the Home first; then what only waits.
 */
export function payableSign(row: PayableRow): Signed {
  if (row.state === 'pagata') return SIGNS.paid;
  if (row.state === 'in-ritardo') return SIGNS.late;
  if (row.check === 'importo-diverso') return SIGNS.different;
  if (row.check === 'da-riconciliare') return SIGNS.reconcile;
  if (row.state === 'in-scadenza') return SIGNS.due;
  // Only where an amount is typed: an IMU year known by its total has no amount for each rate.
  const toType = row.source === 'payable' && row.expected === undefined;
  return row.check === 'importo-mancante' || toType ? SIGNS.amount : SIGNS.planned;
}

/** How it was paid, or what does not check; empty when there is nothing to say. */
export function paymentText(row: PayableRow): string {
  if (row.state === 'pagata') {
    return row.paidOn === undefined ? 'pagata' : `pagata il ${day(row.paidOn)}`;
  }
  if (row.check === 'importo-diverso') return 'addebito di importo diverso';
  if (row.check === 'da-riconciliare') return "F24 diverso dall'atteso";
  if (row.check === 'importo-mancante') return "F24 trovato, manca l'importo atteso";
  // No statement can cover a day still to come: said only once the item is late.
  return row.check === 'periodo-senza-estratto' && row.state === 'in-ritardo'
    ? 'nessun estratto copre la scadenza'
    : '';
}

/** «A», «A e B», «A, B e C». */
const list = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} e ${words.at(-1) ?? ''}`;

function rowOf(row: PayableRow): HTMLElement {
  const tr = el('tr');
  const what = el('td');
  const cell = el('span', 'bill-cell');
  const text = el('span', 'bill-text');
  const [, category, tile] = KINDS[row.kind];
  text.append(
    el('span', 'list-title-plain', payableTitle(row)),
    el(
      'span',
      'list-detail',
      [
        // The item of an apartment taken out of the group still says whose it was not.
        row.apartments.length === 0 ? 'appartamento non più nel gruppo' : list(row.apartments),
        // No gender in the data: «a nome di», not «intestataria».
        row.taxpayers.length === 0 ? '' : `a nome di ${list(row.taxpayers)}`,
        row.shared ? 'avviso comune' : '',
      ]
        .filter((part) => part !== '')
        .join(' · '),
    ),
  );
  cell.append(categoryTile(category, tile), text);
  what.append(cell);
  const due = el('td', 'due');
  due.append(row.dueDate === undefined ? dash('Senza scadenza') : day(row.dueDate));
  const amount = el('td', 'num');
  // An amount that is not there shows «—», never a zero.
  amount.append(
    row.expected === undefined
      ? dash('Senza importo')
      : el('span', 'amount', formatEuro(row.expected).replace(/ /g, '\u00a0')),
  );
  const state = el('td', 'state');
  state.append(signOf(payableSign(row)));
  const payment = el('td', 'payment');
  const said = paymentText(row);
  payment.append(said === '' ? dash('Nessun pagamento') : said);
  tr.append(what, due, amount, state, payment);
  return tr;
}

type Filter = 'todo' | 'paid' | 'all';
const FILTERS: readonly [Filter, string][] = [
  ['todo', 'Da fare'],
  ['paid', 'Pagate'],
  ['all', 'Tutte'],
];
function listOf(
  all: readonly PayableRow[],
  kindSelect: (onChange: (kind: string) => void) => void,
) {
  let filter: Filter = 'todo';
  let kind = '';
  const body = el('tbody');
  const shown = el('span', 'muted', '');
  shown.setAttribute('aria-live', 'polite');
  const empty = el('p', 'muted');
  const wrap = el('div', 'table-wrap');
  const chips = new Map<Filter, HTMLButtonElement>();
  const draw = (): void => {
    const rows = all.filter(
      (r) =>
        (kind === '' || r.kind === kind) &&
        (filter === 'all' || (filter === 'paid') === (r.state === 'pagata')),
    );
    // What was paid, the latest first; the rest in the order of the core (by due date).
    if (filter === 'paid') {
      rows.sort((a, b) => (b.paidOn ?? '').localeCompare(a.paidOn ?? ''));
    }
    body.replaceChildren(...rows.map(rowOf));
    shown.textContent = voci(rows.length);
    wrap.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    empty.textContent =
      filter === 'todo' && kind === ''
        ? 'Niente da fare: tutte le voci sono pagate.'
        : 'Nessuna voce con questi filtri.';
    for (const [value, chip] of chips) chip.setAttribute('aria-pressed', String(value === filter));
  };

  const filters = el('div', 'payables-filters');
  const group = el('div', 'payables-states');
  group.setAttribute('role', 'group');
  const groupName = el('span', 'muted', 'Stato');
  groupName.id = 'payables-stato';
  group.setAttribute('aria-labelledby', groupName.id);
  group.append(groupName);
  for (const [value, label] of FILTERS) {
    const chip = el('button', 'chip-toggle', label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      filter = value;
      draw();
    });
    chips.set(value, chip);
    group.append(chip);
  }
  filters.append(group, shown);
  kindSelect((value) => {
    kind = value;
    draw();
  });

  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const head = el('tr');
  head.append(
    th('Voce'),
    th('Scadenza'),
    th('Importo', 'num'),
    legendHeader('Stato', 'payables-legend', legendOf(Object.values(SIGNS))),
    th('Pagamento'),
  );
  const thead = el('thead');
  thead.append(head);
  const table = el('table', 'table payables-table');
  table.append(thead, body);
  wrap.append(table);
  draw();
  return [filters, wrap, empty];
}

/** Draws the page into `outlet`, replacing what was there. */
export function renderPayables(outlet: HTMLElement, state: PayablesState): void {
  outlet.classList.add('payables');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  text.append(
    el('h1', '', 'Scadenze e pagamenti'),
    el(
      'p',
      'muted',
      'Imposte, rate e altre voci dei proprietari, per tutti gli appartamenti. Una voce risulta pagata quando il suo addebito è abbinato nell’estratto conto, o quando è segnata pagata a mano.',
    ),
  );
  head.append(text);

  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(head, status, placeholder('placeholder-table'));
    return;
  }
  if (state.kind === 'error') {
    outlet.replaceChildren(head, failure(state));
    return;
  }
  const { rows } = state;
  if (rows.length === 0) {
    outlet.replaceChildren(
      head,
      el(
        'p',
        'muted',
        'Nessuna voce. Le rate di IMU, condominio e TARI compaiono qui quando sono registrate.',
      ),
    );
    return;
  }
  // Only the kinds that are there, in the order of the menu.
  const kinds = (Object.keys(KINDS) as PayableItemKind[]).filter((k) =>
    rows.some((r) => r.kind === k),
  );
  const parts = listOf(rows, (onChange) =>
    head.append(
      select(
        'Tipo',
        [['', 'Tutti i tipi'], ...kinds.map((k): [string, string] => [k, KINDS[k][0]])],
        onChange,
      ),
    ),
  );
  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    "Robin non compila l'F24: tiene traccia delle scadenze e cerca il pagamento negli estratti conto. Se non lo trova, la voce resta in ritardo qui e sulla Home.",
  );
  outlet.replaceChildren(head, ...parts, note);
}
