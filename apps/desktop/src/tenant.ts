/**
 * The page of a tenant (Figma 10, plan 42): breadcrumbs, who they are, what goes back at the exit,
 * their months year by year and their settlements. A view over `tenantPage`: it formats, it
 * computes nothing.
 */
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { legendHeader } from './apartments';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { MONTH_SIGNS, NOT_DUE } from './rent';
import { STATES } from './settlement';
import { firstName, toWhom } from './settlement-data';
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { takeoverCards } from './takeover';
import type { TakeoverActions } from './takeover';
import type { TakeoverData } from './takeover-data';
import type { MonthTile, SettlementLine, TenantPage } from './tenant-data';
import { day, el, monthName, monthOnly } from './view-util';

/** `apartment`: for the way back while the page is not there yet. */
export type TenantState =
  | { kind: 'loading'; apartment?: { id: string; name: string } }
  | (Extract<HomeState, { kind: 'error' }> & { apartment?: { id: string; name: string } })
  | { kind: 'missing'; apartmentId: string }
  | {
      kind: 'ready';
      page: TenantPage;
      /** The deposit and the takeover to record; absent with the fixed invented data. */
      takeover?: { data: TakeoverData; actions: TakeoverActions };
    };

const PROVISIONAL: Signed = ['soon', 'Provvisorio'];
const AFTER = "Dopo l'uscita";
const ABSENT = 'Non presente';
const nbsp = (text: string): string => text.replace(/ /g, '\u00a0');

const money = (amount: Cents, className = 'amount'): HTMLElement =>
  el('span', amount < 0 ? `${className} negative` : className, formatEuro(amount));
/** «05/10» for `2026-10-05`. */
const dayMonth = (iso: string): string => day(iso).slice(0, 5);

function crumbs(apartmentId: string, apartmentName: string, name?: string): HTMLElement {
  const nav = el('nav', 'breadcrumbs');
  nav.setAttribute('aria-label', 'Percorso');
  const step = (label: string, href: string): HTMLElement => {
    const a = el('a', '', label);
    a.href = href;
    const arrow = el('span', 'icon icon-chevron-right');
    arrow.setAttribute('aria-hidden', 'true');
    nav.append(a, arrow);
    return a;
  };
  step('Appartamenti', routeHash({ page: 'appartamenti' }));
  step(apartmentName, routeHash({ page: 'appartamento', apartmentId, tab: 'affitti' }));
  const up = step('Inquilini', routeHash({ page: 'appartamento', apartmentId, tab: 'inquilini' }));
  // Without the name (the page is not read yet) «Inquilini» is the last step: no arrow after it.
  if (name === undefined) up.nextElementSibling?.remove();
  else {
    const here = el('span', '', name);
    here.setAttribute('aria-current', 'page');
    nav.append(here);
  }
  return nav;
}

function head(page: TenantPage): HTMLElement {
  const box = el('header', 'tenant-head');
  const face = el('span', 'avatar', ([...page.name.trim()][0] ?? '').toLocaleUpperCase('it'));
  face.setAttribute('aria-hidden', 'true');
  const title = el('div', 'tenant-title');
  title.append(el('h1', '', page.name));
  // The situation beside the name, with its word: outside a table a sign has its word (REGOLE).
  const chip = (kind: 'todo' | 'ok-soft', text: string): void => {
    const node = el('span', kind === 'todo' ? 'status status-todo' : 'status status-ok');
    const sign = el('span', `sign sign-${kind}`);
    sign.setAttribute('aria-hidden', 'true');
    node.append(sign, text);
    title.append(node);
  };
  if (page.situation === 'uscita' && page.exit !== undefined) {
    chip('todo', `In uscita il ${day(page.exit)}`);
  } else if (page.situation === 'uscito' && page.exit !== undefined) {
    title.append(el('span', 'status status-none', `Uscito il ${day(page.exit)}`));
  } else if (page.situation === 'cessionario') chip('ok-soft', 'Cessionario');
  const text = el('div', 'tenant-head-text');
  text.append(
    title,
    el(
      'p',
      'muted',
      [
        page.room === undefined
          ? undefined
          : page.room.charAt(0).toLocaleUpperCase('it') + page.room.slice(1),
        page.apartmentName,
        `da ${monthName(page.since)}`,
        `affitto ${nbsp(formatEuro(page.rent))} + forfait ${nbsp(formatEuro(page.forfait))}`,
      ]
        .filter((part) => part !== undefined)
        .join(' · '),
    ),
  );
  box.append(face, text);
  return box;
}

function tile(t: MonthTile): HTMLElement {
  const li = el('li', `month-tile month-${t.state}`);
  li.append(el('span', 'month-name', monthOnly(t.month).slice(0, 3)));
  const known = t.state === 'after' || t.state === 'absent' ? undefined : MONTH_SIGNS[t.state];
  // Not due yet, before or after the stay: nothing to mark, as in «Affitti» (signs.ts).
  li.append(
    signOf(
      known ?? ['dash', t.state === 'not-due' ? NOT_DUE : t.state === 'after' ? AFTER : ABSENT],
    ),
  );
  const detail = t.paidOn !== undefined ? dayMonth(t.paidOn) : (t.successor ?? '');
  const under = el('span', 'month-detail', detail);
  // A long name is cut in a narrow window: whole on hover.
  if (t.successor !== undefined) under.title = t.successor;
  li.append(under);
  return li;
}

function months(page: TenantPage): HTMLElement {
  const card = el('section', 'card tenant-months');
  const title = el('h2', '', `Mesi di ${firstName(page.name)}`);
  title.id = 'mesi-inquilino';
  card.setAttribute('aria-labelledby', title.id);
  card.append(title);
  for (const year of page.years) {
    const row = el('div', 'tenant-year');
    const label = el('div', 'tenant-year-label');
    label.append(
      el('span', 'list-title-plain', year.label),
      el('span', 'list-detail', `${formatEuro(year.monthly)} al mese`),
    );
    const list = el('ul', 'month-tiles');
    list.setAttribute('aria-label', `Mesi dell'annualità ${year.label}`);
    list.append(...year.months.map(tile));
    row.append(label, list);
    card.append(row);
  }
  // The signs have no word beside them here: their legend, as under the grid of «Affitti».
  const legend = el('ul', 'rent-legend');
  legend.setAttribute('aria-label', 'Legenda');
  for (const { sign, word } of legendOf([
    ...Object.values(MONTH_SIGNS),
    ['dash', NOT_DUE],
    ['dash', AFTER],
    ['dash', ABSENT],
  ])) {
    const item = el('li');
    sign.setAttribute('aria-hidden', 'true');
    item.append(sign, word);
    legend.append(item);
  }
  card.append(legend);
  return card;
}

/** «inviato il 15/10/2026», «chiuso il …», «calcolo provvisorio». */
const stepText = (step: SettlementLine['step']): string =>
  step.state === 'provisional'
    ? 'calcolo provvisorio'
    : step.state === 'sent' && step.sentOn !== undefined
      ? `inviato il ${day(step.sentOn)}`
      : step.state === 'settled'
        ? 'saldato da tutti'
        : `chiuso il ${day(step.closedOn)}`;

function settlements(page: TenantPage): HTMLElement[] {
  if (page.settlements.length === 0 && page.uncomputed.length === 0) return [];
  const to = (label: string): HTMLAnchorElement => {
    const a = el('a', 'list-title-plain', label);
    a.href = routeHash({
      page: 'appartamento',
      apartmentId: page.apartmentId,
      tab: 'conguaglio',
      period: label,
    });
    return a;
  };
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const headRow = el('tr');
  headRow.append(
    th('Periodo'),
    th('Dovuto', 'num'),
    th('Versato', 'num'),
    th('Residuo', 'num'),
    legendHeader('Stato', 'tenant-legend', legendOf([...Object.values(STATES), PROVISIONAL])),
  );
  const thead = el('thead');
  thead.append(headRow);
  const body = el('tbody');
  for (const line of page.settlements) {
    const tr = el('tr');
    const provisional = line.step.state === 'provisional';
    const which = el('th');
    which.scope = 'row';
    which.append(to(line.label), el('span', 'list-detail', stepText(line.step)));
    const num = (node: HTMLElement | string): HTMLElement => {
      const td = el('td', 'num');
      td.append(node);
      return td;
    };
    const state = el('td', 'state');
    state.append(signOf(provisional ? PROVISIONAL : STATES[line.state]));
    tr.append(
      which,
      num(money(line.due)),
      num(line.paid === undefined ? '—' : money(line.paid)),
      num(money(line.remaining, 'amount strong')),
      state,
    );
    body.append(tr);
  }
  // A period the core cannot compute now: said, with the way to «Conguaglio».
  for (const label of page.uncomputed) {
    const tr = el('tr');
    const which = el('th');
    which.scope = 'row';
    which.append(to(label), el('span', 'list-detail', 'non si può calcolare ora'));
    tr.append(which, ...Array.from({ length: 4 }, () => el('td')));
    body.append(tr);
  }
  const table = el('table', 'table tenant-settlements');
  const title = el('h2', '', 'Conguagli');
  title.id = 'conguagli-inquilino';
  table.setAttribute('aria-labelledby', title.id);
  table.append(thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return [title, wrap];
}

/** Draws the page into `outlet`, replacing what was there. */
export function renderTenant(outlet: HTMLElement, state: TenantState): void {
  outlet.classList.add('tenant');
  // The way back and a heading also while the page is read, or could not be.
  const before = (): HTMLElement[] =>
    state.kind === 'ready' || state.kind === 'missing' || state.apartment === undefined
      ? []
      : [
          crumbs(state.apartment.id, state.apartment.name),
          el('h1', 'visually-hidden', 'Scheda inquilino'),
        ];
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(
      ...before(),
      status,
      placeholder('placeholder-card'),
      placeholder('placeholder-table'),
    );
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(...before(), failure(state));
    return;
  }
  if (state.kind === 'missing') {
    const back = el('a', '', 'Vai agli inquilini');
    back.href = routeHash({
      page: 'appartamento',
      apartmentId: state.apartmentId,
      tab: 'inquilini',
    });
    const text = el('p', '', 'Questo inquilino non è in questo appartamento. ');
    text.append(back);
    outlet.replaceChildren(el('h1', '', 'Inquilino non trovato'), text);
    return;
  }
  const { page } = state;
  const parts: HTMLElement[] = [
    crumbs(page.apartmentId, page.apartmentName, page.name),
    head(page),
  ];
  if (page.exitTotal !== undefined && page.exit !== undefined) {
    const box = el('section', 'card tenant-exit');
    box.setAttribute('aria-label', "All'uscita");
    const first = firstName(page.name);
    // The total of the core holds more than deposit and settlements (rents, recoveries): the
    // sentence says where it comes from, not what is in it.
    box.append(
      el('span', 'figure-label', `All'uscita, il ${day(page.exit)}`),
      money(Math.abs(page.exitTotal) as Cents, 'figure-value'),
      el(
        'span',
        'list-detail',
        `${page.exitTotal < 0 ? `da ricevere da ${first}` : `da bonificare ${toWhom(first)}`}, secondo il prospetto della caparra a oggi. Altre trattenute si aggiungono nel prospetto.`,
      ),
    );
    parts.push(box);
  }
  parts.push(months(page), ...settlements(page));
  if (state.takeover !== undefined) {
    parts.push(
      ...takeoverCards(
        state.takeover.data,
        page.situation === 'uscita' || page.situation === 'uscito',
        state.takeover.actions,
      ),
    );
  }
  outlet.replaceChildren(...parts);
}
