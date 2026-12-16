/**
 * «Affitti e pagamenti» of an apartment (Figma 06, plan 36): the box with the amounts up to
 * today, then «Gli inquilini sono in regola?» with a month for each column. The legends are in
 * the «i» of «Caparra» and of the title of the table (the months), opened by the hover of their
 * column titles and by a click on a sign too (R548).
 * A view over `rentGrid`: it formats, it computes nothing.
 * Left out until the core has them: reminder, the transfer to check (plan 36).
 */
import { addMonths, formatEuro } from '@bollette/core';
import type { DepositStatus, YearMonth } from '@bollette/core';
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
import { el, monthName, monthOnly } from './view-util';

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
  paid: ['ok', 'Incassato'],
  partial: ['partial', 'Parziale'],
  unpaid: ['late', 'Non incassato'],
  unchecked: ['todo', 'Da verificare'],
};
export const NOT_DUE = 'Non ancora dovuto';

/** R548: paid, and the deposit form and its signed copy there (`depositPapers`). */
export const DEPOSIT_PAPERS: Signed = ['ok', 'Caparra versata, documenti a posto'];

export const DEPOSIT_SIGNS: Record<DepositStatus, Signed> = {
  versata: ['ok-soft', 'Caparra versata'],
  diversa: ['partial', 'Caparra diversa da quella attesa'],
  mancante: ['late', 'Caparra non versata'],
  // To set: up to the person, as the Home counts it (R415).
  'non-impostata': ['todo', 'Caparra non impostata'],
};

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
  section.setAttribute('aria-label', 'Riepilogo');
  section.append(
    figure(`Incassato da ${monthOnly(grid.months[0] ?? grid.current)}`, formatEuro(grid.collected)),
    // A past year is expected whole, to its last month (R549).
    figure(`Atteso fino a ${monthOnly(upTo)}`, formatEuro(grid.expected)),
    figure('Da ricevere', formatEuro(grid.toReceive), grid.toReceive > 0),
    figure('Caparre', `${String(grid.deposits.versate)}/${String(grid.deposits.of)}`),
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

/** The «i» of a legend, opened by the hover of `titles` too (R548). */
const legendTip = (
  label: string,
  id: string,
  states: readonly Signed[],
  side: 'left' | 'below',
  titles: readonly HTMLElement[],
) => infoTip(label, id, legendItems(legendOf(states)), side, undefined, titles);

/** The grid, and the «i» of the legend of its months, for the title above it. */
function table(grid: RentGrid): { node: HTMLElement; monthsLegend: HTMLElement } {
  const head = el('tr');
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  // R548 (user1, 16 Dec 2026): the legends on the titles, not in view under the table. The «i»
  // of the months goes beside the title of the table: in a month header of 34 px it does not fit,
  // and twelve would crowd the row; the hover of any month title opens it.
  const deposits = th('Caparra');
  deposits.append(
    legendTip(
      'Legenda della caparra',
      'rent-deposit-legend',
      [DEPOSIT_PAPERS, ...Object.values(DEPOSIT_SIGNS)],
      'left',
      [deposits],
    ),
  );
  const monthHeads = grid.months.map(monthHead);
  const monthsLegend = legendTip(
    'Legenda dei mesi',
    'rent-months-legend',
    [...Object.values(MONTH_SIGNS), ['dash', NOT_DUE]],
    'below',
    monthHeads,
  );
  head.append(th('Inquilino'), deposits, ...monthHeads, th('Incassato', 'num'));
  const infoOf = (node: HTMLElement) =>
    node.querySelector<HTMLElement>('.info-button') ?? undefined;
  const depositInfo = infoOf(deposits);
  const monthsInfo = infoOf(monthsLegend);

  const body = el('tbody');
  for (const row of grid.rows) {
    const tr = el('tr');
    const who = el('th');
    who.scope = 'row';
    const detail = `${formatEuro(row.monthly)} al mese`;
    who.append(
      el('span', 'list-title-plain', row.name),
      el('span', 'list-detail', row.room === undefined ? detail : `${row.room} · ${detail}`),
    );
    const deposit = el('td', 'deposit');
    const sign = signOf(
      row.deposit.status === 'versata' && row.deposit.papers === true
        ? DEPOSIT_PAPERS
        : DEPOSIT_SIGNS[row.deposit.status],
    );
    deposit.append(sign);
    // With its word beside it, the sign is not read twice.
    if (row.deposit.status === 'non-impostata') {
      sign.setAttribute('aria-hidden', 'true');
      deposit.append(el('span', 'list-detail', 'Non impostata'));
    }
    if (row.deposit.amount !== undefined) {
      deposit.append(el('span', 'list-detail', formatEuro(row.deposit.amount)));
    }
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
  const name = el('th', '', 'Totale');
  name.scope = 'row';
  total.append(name, el('td', 'strong', formatEuro(grid.deposits.paid)));
  for (const count of grid.monthCounts) {
    const td = el('td', 'month strong');
    if (count !== null) {
      td.textContent = `${String(count.paid)}/${String(count.present)}`;
      td.setAttribute('aria-label', `${String(count.paid)} su ${String(count.present)} incassati`);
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
  wrap.setAttribute('aria-label', 'Mesi degli affitti');
  wrap.append(t);
  return { node: wrap, monthsLegend };
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderRent(outlet: HTMLElement, state: RentState): void {
  outlet.classList.add('rent');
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
  if (state.kind === 'missing') {
    outlet.replaceChildren(el('p', 'muted', 'Questo appartamento non è nel gruppo.'));
    return;
  }
  const { grid } = state;
  const label = shownLabel(grid.label, grid.months[0] ?? '', grid.months.at(-1) ?? '');
  const { years = [], onYear } = state;
  let period: HTMLElement = el('p', 'period-chip', `Annualità ${label}`);
  if (years.length > 1 && onYear !== undefined) {
    // Each year shown as the chip would show it, from the first month of the lease year.
    const month = (grid.months[0] ?? grid.current).slice(4);
    period = select(
      'Annualità',
      years.map((y): [string, string] => {
        const from = `${y.slice(0, 4)}${month}` as YearMonth;
        return [y, `Annualità ${shownLabel(y, from, addMonths(from, 11))}`];
      }),
      onYear,
    );
    const chosen = period.querySelector('select');
    if (chosen !== null) chosen.value = grid.label;
  }
  const title = el('h2', '', 'Gli inquilini sono in regola?');
  if (grid.rows.length === 0) {
    outlet.replaceChildren(
      period,
      title,
      el('p', 'muted', `Nessun inquilino nell'annualità ${label}.`),
    );
    return;
  }
  const way = state.payments === undefined ? undefined : registerButton(state.payments);
  const actions = el('div');
  if (way !== undefined) actions.append(way.open);
  const { node, monthsLegend } = table(grid);
  const heading = el('div', 'title-info');
  heading.append(title, monthsLegend);
  outlet.replaceChildren(
    period,
    box(grid),
    heading,
    ...(grid.regular.of === 0
      ? []
      : [
          el(
            'p',
            'muted',
            `${String(grid.regular.n)} su ${String(grid.regular.of)} in regola: ogni mese fino a oggi pagato per intero.`,
          ),
        ]),
    node,
    ...(way === undefined ? [] : [actions, way.slot]),
  );
}
