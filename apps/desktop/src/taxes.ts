/**
 * «Tasse e stime» (Figma 17, plan 49): for one taxpayer and one year, the five voci with estimate,
 * paid, still expected, difference and state. A view over `taxesView`: it formats, the state and
 * the difference are the core's. No total (the core gives none) and no action yet: read only.
 */
import { formatEuro } from '@bollette/core';
import type { Cents, TaxReason, TaxRowState, TaxVoice } from '@bollette/core';
import { legendHeader } from './apartments';
import { select } from './bills';
import { dash, failure, placeholder } from './home';
import type { HomeState } from './home';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import type { TaxLine, TaxpayerView } from './taxes-data';
import { el, list } from './view-util';

type Ready = {
  kind: 'ready';
  year: string;
  thisYear: string;
  years: readonly string[];
  tables: readonly TaxpayerView[];
  /** The taxpayer shown; the first when absent or no longer there. */
  taxpayer?: string;
  /** Another year: the frame reads the tables again. */
  onYear: (year: string) => void;
  /** Kept by the frame over a redraw. */
  onTaxpayer?: (taxpayer: string) => void;
  /** After a change of year: the keyboard goes back to the choice of the year. */
  focusYear?: boolean;
};
export type TaxesState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

const VOCI: Record<TaxVoice, string> = {
  cedolare: 'Cedolare secca',
  imu: 'IMU',
  registro: 'Imposta di registro e proroghe',
  tari: 'TARI',
  condominio: 'Condominio, quota proprietario',
};

/** One shape, one meaning (signs.ts): other than expected is the half circle, not the triangle. */
const STATES = {
  'in-linea': ['ok', 'In linea'],
  discrepanza: ['partial', 'Discrepanza'],
  confermata: ['ok-soft', 'Differenza confermata'],
  'da-verificare': ['todo', 'Da verificare'],
} as const satisfies Record<TaxRowState, Signed>;

/** Why the core cannot compare a voce, in words: one for each of its reasons. */
const REASONS: Record<TaxReason, string> = {
  'missing-estimate': 'manca la stima di inizio anno di almeno un appartamento',
  'imu-mixed-taxpayers': 'un gruppo di F24 dell’IMU comprende appartamenti di contribuenti diversi',
  'imu-expected-missing': 'manca l’importo atteso di una rata dell’IMU',
  'imu-to-check':
    'un F24 dell’IMU è da controllare: non ancora contabilizzato, diverso dall’atteso, o senza l’importo atteso della sua rata',
  'imu-year-open': 'l’IMU dell’anno si confronta quando ogni rata ha il suo F24',
  'assumed-payment': 'un pagamento è solo presunto: manca l’estratto che lo conferma',
  'stale-assignment': 'un pagamento assegnato a questa voce non è più valido',
  'unassigned-tax-movement': 'un’uscita «Tasse» dell’anno non è assegnata a una voce',
  'no-expected-source':
    'in Scadenze e pagamenti non c’è una voce per l’anno scelto, o ce n’è una senza anno',
  'expected-amount-missing': 'una voce di Scadenze e pagamenti non ha l’importo',
  'payable-paid-outside': 'una scadenza risulta pagata con un movimento assegnato altrove',
  'payable-and-payment':
    'una scadenza e un pagamento assegnato alla stessa voce potrebbero essere lo stesso denaro',
  'rule-undecided': 'la regola per la quota del proprietario non è ancora decisa',
};

/** A difference with its sign: «+ € 67,00», «- € 63,00», «€ 0,00». */
export const signed = (amount: Cents): string => `${amount > 0 ? '+ ' : ''}${formatEuro(amount)}`;

/** Under the name of a voce: why it is to verify, and what the core gives beside the columns. */
export function lineDetail(row: TaxLine): string[] {
  const lines: string[] = [];
  if (row.reasons.length > 0) lines.push(row.reasons.map((r) => REASONS[r]).join('; '));
  if (row.annualDifference !== undefined) {
    lines.push(`F24 dell’anno rispetto al totale annuo atteso: ${signed(row.annualDifference)}`);
  }
  if (row.proposals.length > 0) {
    lines.push(
      `stima proposta dai contratti, da confermare: ${row.proposals
        .map((p) => `${p.apartment} ${formatEuro(p.amount)}`)
        .join(', ')}`,
    );
  }
  return lines;
}

const moreOrLess = (value: Cents): string =>
  `${formatEuro(Math.abs(value) as Cents)} ${value > 0 ? 'più' : 'meno'}`;

/**
 * What a discrepancy says above the table. The core raises it on the difference (which holds the
 * expected too) or on the IMU annual one: only the values that are not zero are said.
 */
export function discrepancyText(row: TaxLine): string {
  const parts: string[] = [];
  if (row.difference !== undefined && row.difference !== 0) {
    parts.push(`${moreOrLess(row.difference)} della stima, tra pagato e ancora previsto`);
  }
  if (row.annualDifference !== undefined && row.annualDifference !== 0) {
    parts.push(
      `gli F24 dell’anno sono ${moreOrLess(row.annualDifference)} del totale annuo atteso`,
    );
  }
  const said = parts.length === 0 ? 'diversa dall’atteso' : parts.join('; ');
  return `${VOCI[row.voce]}: ${said}. È solo un avviso: non blocca nulla.`;
}

const amount = (value: Cents | undefined): HTMLElement =>
  value === undefined ? dash('Importo non disponibile') : el('span', 'amount', formatEuro(value));

function rowOf(row: TaxLine): HTMLElement {
  const tr = el('tr');
  const what = el('th', 'voce');
  what.scope = 'row';
  what.append(el('span', 'list-title-plain', VOCI[row.voce]));
  for (const line of lineDetail(row)) what.append(el('span', 'list-detail', line));
  const estimate = el('td', 'num');
  estimate.append(
    // Undefined only with `missing-estimate`.
    row.estimate === undefined ? el('span', 'muted', 'da inserire') : amount(row.estimate),
  );
  const paid = el('td', 'num');
  paid.append(amount(row.paid));
  const expected = el('td', 'num');
  expected.append(amount(row.expected));
  const difference = el('td', 'num');
  difference.append(
    row.difference === undefined
      ? dash('Differenza non disponibile')
      : el('span', row.difference < 0 ? 'amount negative' : 'amount', signed(row.difference)),
  );
  const state = el('td', 'state');
  state.append(signOf(STATES[row.state]));
  tr.append(what, estimate, paid, expected, difference, state);
  return tr;
}

function tableOf(view: TaxpayerView, year: string): HTMLElement {
  const table = el('table', 'table taxes-table');
  table.append(el('caption', 'visually-hidden', `Tasse e stime di ${view.taxpayer}, ${year}`));
  const head = el('thead');
  const headRow = el('tr');
  for (const [label, cls] of [
    ['Voce', ''],
    ['Stima di inizio anno', 'num'],
    ['Pagato finora', 'num'],
    ['Ancora previsto', 'num'],
    ['Differenza', 'num'],
  ] as const) {
    const th = el('th', cls, label);
    th.scope = 'col';
    headRow.append(th);
  }
  headRow.append(legendHeader('Stato', 'taxes-legend', legendOf(Object.values(STATES))));
  head.append(headRow);
  const body = el('tbody');
  body.append(...view.rows.map(rowOf));
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return wrap;
}

/** Draws the page into `outlet`, replacing what was there. */
export function renderTaxes(outlet: HTMLElement, state: TaxesState): void {
  outlet.classList.add('taxes');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  text.append(
    el('h1', '', 'Tasse e stime'),
    el(
      'p',
      'muted',
      'La stima di inizio anno contro quanto hai pagato e quanto è ancora previsto, per contribuente. Robin non compila nulla e non calcola nessuna tassa.',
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
  const year = select(
    'Anno',
    state.years.map((y): [string, string] => [y, y]),
    state.onYear,
  );
  const yearNode = year.querySelector('select');
  if (yearNode !== null) yearNode.value = state.year;
  head.append(year);

  if (state.tables.length === 0) {
    outlet.replaceChildren(head, el('p', 'muted', 'Nessun appartamento nel gruppo.'));
    if (state.focusYear === true) yearNode?.focus();
    return;
  }

  // One taxpayer at a time; the choice redraws what is under it, nothing is read again.
  const who = el('div', 'taxes-who');
  const flats = el('span', 'muted');
  flats.setAttribute('aria-live', 'polite');
  const body = el('div', 'taxes-body');
  const show = (view: TaxpayerView): void => {
    flats.textContent = list(view.apartments);
    const parts: HTMLElement[] = [];
    // The warning of the core is about the year of today only.
    if (view.noEstimates && state.year === state.thisYear) {
      parts.push(
        el(
          'p',
          'taxes-notice',
          `Per il ${state.thisYear} non c’è ancora nessuna stima di inizio anno per ${list(view.apartments)}: senza stime Robin non può confrontare.`,
        ),
      );
    }
    for (const row of view.rows.filter((r) => r.state === 'discrepanza')) {
      parts.push(el('p', 'taxes-notice', discrepancyText(row)));
    }
    body.replaceChildren(...parts, tableOf(view, state.year));
  };
  const first =
    state.tables.find((t) => t.taxpayer === state.taxpayer) ?? (state.tables[0] as TaxpayerView);
  const label = el('span', 'taxes-who-label', 'Contribuente');
  who.append(label);
  if (state.tables.length === 1) who.append(el('strong', '', first.taxpayer));
  else {
    // The legend of the group says it already.
    label.setAttribute('aria-hidden', 'true');
    const group = el('fieldset', 'segmented');
    group.append(el('legend', 'visually-hidden', 'Contribuente'));
    for (const view of state.tables) {
      const option = el('label');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'taxes-taxpayer';
      radio.value = view.taxpayer;
      radio.checked = view === first;
      radio.addEventListener('change', () => {
        state.onTaxpayer?.(view.taxpayer);
        show(view);
      });
      option.append(radio, el('span', '', view.taxpayer));
      group.append(option);
    }
    who.append(group);
  }
  who.append(flats);
  show(first);

  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    'Differenza = pagato + ancora previsto − stima. Il pagato viene dall’estratto conto e da quello che hai segnato come pagato a mano, l’ancora previsto da Scadenze e pagamenti.',
  );
  outlet.replaceChildren(head, who, body, note);
  if (state.focusYear === true) yearNode?.focus();
}
