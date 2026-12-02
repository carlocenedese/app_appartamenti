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
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import type { MonthTile, SettlementLine, TenantPage } from './tenant-data';
import { day, el, monthName, monthOnly } from './view-util';

export type TenantState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing'; apartmentId: string }
  | { kind: 'ready'; page: TenantPage };

const PROVISIONAL: Signed = ['soon', 'Provvisorio'];
const AFTER = 'Dopo l’uscita';

const money = (amount: Cents, className = 'amount'): HTMLElement =>
  el('span', amount < 0 ? `${className} negative` : className, formatEuro(amount));
/** «05/10» for `2026-10-05`. */
const dayMonth = (iso: string): string => day(iso).slice(0, 5);

function crumbs(apartmentId: string, apartmentName: string, name: string): HTMLElement {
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
  step('Inquilini', routeHash({ page: 'appartamento', apartmentId, tab: 'inquilini' }));
  const here = el('span', '', name);
  here.setAttribute('aria-current', 'page');
  nav.append(here);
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
        `affitto ${formatEuro(page.rent)} + forfait ${formatEuro(page.forfait)}`,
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
  // A month to come or in course is awaited; before or after the stay there is nothing to mark.
  li.append(
    signOf(
      known ??
        (t.state === 'not-due'
          ? ['soon', NOT_DUE]
          : ['dash', t.state === 'after' ? AFTER : 'Non presente']),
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
  const title = el('h2', '', `Mesi di ${page.name.split(' ')[0] ?? page.name}`);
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
  return card;
}

/** «inviato il 15/10/2026», «chiuso il …», «provvisorio». */
const stepText = (step: SettlementLine['step']): string =>
  step.state === 'provisional'
    ? 'calcolo provvisorio'
    : step.state === 'closed'
      ? `chiuso il ${day(step.closedOn)}`
      : step.state === 'sent' && step.sentOn !== undefined
        ? `inviato il ${day(step.sentOn)}`
        : step.state === 'settled'
          ? 'saldato da tutti'
          : `chiuso il ${day(step.closedOn)}`;

function settlements(page: TenantPage): HTMLElement[] {
  if (page.settlements.length === 0) return [];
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
    const to = el(
      'a',
      'list-title-plain',
      provisional ? `${line.label} · provvisorio` : line.label,
    );
    to.href = routeHash({
      page: 'appartamento',
      apartmentId: page.apartmentId,
      tab: 'conguaglio',
      period: line.label,
    });
    which.append(to, el('span', 'list-detail', stepText(line.step)));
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
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(
      status,
      placeholder('placeholder-card'),
      placeholder('placeholder-table'),
    );
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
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
    const first = page.name.split(' ')[0] ?? page.name;
    box.append(
      el('span', 'figure-label', `All'uscita, il ${day(page.exit)}`),
      money(Math.abs(page.exitTotal) as Cents, 'figure-value'),
      el(
        'span',
        'list-detail',
        page.exitTotal < 0
          ? `da ricevere da ${first}: i conguagli superano la caparra con gli interessi. Altre trattenute si aggiungono nel prospetto.`
          : `da bonificare a ${first}: caparra con interessi, meno i conguagli. Altre trattenute si aggiungono nel prospetto.`,
      ),
    );
    parts.push(box);
  }
  parts.push(months(page), ...settlements(page));
  outlet.replaceChildren(...parts);
}
