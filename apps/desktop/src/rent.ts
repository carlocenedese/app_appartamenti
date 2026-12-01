/**
 * «Affitti e pagamenti» of an apartment (Figma 06, plan 36): the box with the amounts up to
 * today, then «Gli inquilini sono in regola?» with a month for each column and the legend in view
 * (README of the screens, line 91). A view over `rentGrid`: it formats, it computes nothing.
 * Left out until the core has them: manual payment, reminder, the transfer to check, «n/m in
 * regola» (plan 36).
 */
import { formatEuro } from '@bollette/core';
import type { DepositStatus, YearMonth } from '@bollette/core';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import type { MonthState, RentGrid } from './rent-data';
import { el, monthName, monthOnly } from './view-util';

export type RentState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' }
  | { kind: 'ready'; grid: RentGrid };

/** The sign and the word of each state; `not-due` is a dash, `absent` nothing. */
const MONTH_SIGNS: Partial<Record<MonthState, [string, string]>> = {
  paid: ['ok', 'Incassato'],
  partial: ['partial', 'Parziale'],
  unpaid: ['late', 'Non incassato'],
  unchecked: ['todo', 'Da verificare'],
};
const NOT_DUE = 'Non ancora dovuto';

const DEPOSIT_SIGNS: Record<DepositStatus, [string, string] | undefined> = {
  versata: ['ok-soft', 'Caparra versata'],
  diversa: ['partial', 'Caparra diversa da quella attesa'],
  mancante: ['late', 'Caparra non versata'],
  'non-impostata': undefined,
};

function mark(kind: string, word: string): HTMLElement {
  const node = el('span', `sign sign-${kind}`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', word);
  return node;
}

function dash(word: string): HTMLElement {
  const node = el('span', 'dash', '—');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', word);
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
  const section = el('section', 'rent-box');
  section.setAttribute('aria-label', 'Riepilogo');
  section.append(
    figure(`Incassato da ${monthOnly(grid.months[0] ?? grid.current)}`, formatEuro(grid.collected)),
    figure(`Atteso fino a ${monthOnly(grid.current)}`, formatEuro(grid.expected)),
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

function table(grid: RentGrid): HTMLElement {
  const head = el('tr');
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  head.append(
    th('Inquilino'),
    th('Caparra'),
    ...grid.months.map(monthHead),
    th('Incassato', 'num'),
  );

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
    const sign = DEPOSIT_SIGNS[row.deposit.status];
    if (sign !== undefined) deposit.append(mark(...sign));
    else deposit.append(el('span', 'list-detail', 'Non impostata'));
    if (row.deposit.amount !== undefined) {
      deposit.append(el('span', 'list-detail', formatEuro(row.deposit.amount)));
    }
    tr.append(who, deposit);
    for (const state of row.months) {
      const td = el('td', 'month');
      const known = MONTH_SIGNS[state];
      if (known !== undefined) td.append(mark(...known));
      else if (state === 'not-due') td.append(dash(NOT_DUE));
      tr.append(td);
    }
    tr.append(el('td', 'num strong', formatEuro(row.collected)));
    body.append(tr);
  }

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
  const wrap = el('div', 'table-wrap');
  wrap.append(t);
  return wrap;
}

function legend(): HTMLElement {
  const list = el('ul', 'rent-legend');
  list.setAttribute('aria-label', 'Legenda');
  for (const [kind, word] of Object.values(MONTH_SIGNS)) {
    const item = el('li');
    const sign = mark(kind, word);
    sign.setAttribute('aria-hidden', 'true');
    item.append(sign, word);
    list.append(item);
  }
  const item = el('li');
  item.append(`— ${NOT_DUE.toLocaleLowerCase('it')}`);
  list.append(item);
  // The column «Caparra» has signs of its own.
  for (const sign of Object.values(DEPOSIT_SIGNS)) {
    if (sign === undefined) continue;
    const entry = el('li');
    const shown = mark(...sign);
    shown.setAttribute('aria-hidden', 'true');
    entry.append(shown, sign[1]);
    list.append(entry);
  }
  return list;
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
  const period = el('p', 'period-chip', `Annualità ${grid.label}`);
  const title = el('h2', '', 'Gli inquilini sono in regola?');
  if (grid.rows.length === 0) {
    outlet.replaceChildren(
      period,
      title,
      el('p', 'muted', `Nessun inquilino nell'annualità ${grid.label}.`),
    );
    return;
  }
  outlet.replaceChildren(period, box(grid), title, table(grid), legend());
}
