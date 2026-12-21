/**
 * «Appartamenti» (Figma 05 cards, 05b table; plan 35): each apartment with its state, the period
 * in course, tenants over beds and the locatore. A view over the card of the Home (state, link)
 * and the facts of `loadHomeData`: it formats, it computes nothing. The cash balance (#35) comes
 * with the card.
 */
import { lastDayOfMonth } from '@bollette/core';
import { apartmentPanel } from './apartment-new';
import type { ApartmentNewActions } from './apartment-new';
import type { AvatarOf } from './avatar';
import { CASH_HINT, LEVEL_WORDS, cashAmount, failure, placeholder, sign, todoHint } from './home';
import type { HomeState } from './home';
import { infoTip, withInfo } from './info-tip';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { partLabel } from './period-title';
import type { ApartmentFacts } from './home-data';
import type { HomeCard, Level } from './home-model';
import { TEXT } from './apartments.text';
import { el, monthName, monthOnly, robinBox } from './view-util';

export type ApartmentsView = 'card' | 'tabella';

export interface ApartmentsInput {
  state: HomeState;
  facts: readonly ApartmentFacts[];
  view: ApartmentsView;
  /** The choice of view, kept by the caller while Robin is open. */
  onView: (view: ApartmentsView) => void;
  /** «Aggiungi appartamento» (plan 57); absent: not offered. */
  add?: ApartmentNewActions;
  /** R566: the image of each apartment; absent: its initial. */
  avatarOf?: AvatarOf;
}

type Periods = readonly ApartmentFacts['periods'][number][];

/** «contratti 1+1»: the contracts in course; the beds are in «Inquilini 3/4» (audit A24). */
export const subtitle = (facts: ApartmentFacts): string =>
  TEXT.subtitle(facts.contractTypes.length, [...new Set(facts.contractTypes)]);

const NO_PERIOD = TEXT.noPeriod;
const span = (p: Periods[number]): string | undefined =>
  p.from === undefined || p.to === undefined
    ? undefined
    : p.settlement === 'annuale'
      ? `${monthOnly(p.from)} – ${monthOnly(p.to)}`
      : `${monthName(p.from)} – ${monthName(p.to)}`;

const title = (p: Periods[number]): string =>
  p.from === undefined || p.to === undefined ? p.label : partLabel(p.label, p.from, p.to, p.split);

/** The period in course on a card: «2026-27 · ottobre – settembre». */
export function periodText(periods: Periods): string {
  if (periods.length === 0) return NO_PERIOD;
  return periods
    .map((p) => [title(p), span(p)].filter((part) => part !== undefined).join(' · '))
    .join('; ');
}

/** The period in course in the table: a title and its days or months, one pair per period. */
export function periodCell(periods: Periods): [string, string][] {
  if (periods.length === 0) return [[NO_PERIOD, '']];
  return periods.map((p) => {
    if (p.settlement === undefined || p.from === undefined || p.to === undefined) {
      return [p.label, ''];
    }
    if (p.settlement === 'intero-contratto') return [TEXT.contract(title(p)), span(p) ?? ''];
    if (p.settlement !== 'annuale') return [title(p), span(p) ?? '']; // R515: the label says it
    // The last day from the calendar of the core: no `Date`, the same in every time zone.
    const last = Number(lastDayOfMonth(p.to).slice(8));
    return [
      TEXT.leaseYear(title(p)),
      `1 ${monthOnly(p.from)} – ${String(last)} ${monthOnly(p.to)}`,
    ];
  });
}

function initial(card: HomeCard, avatarOf?: AvatarOf): HTMLElement {
  const { name } = card;
  // R566: inside a link, never a button: it is changed in the head of the apartment.
  if (avatarOf !== undefined) {
    return avatarOf({ kind: 'apartment', id: card.apartmentId }, name, {
      className: 'apartment-initial',
    });
  }
  const node = el('span', 'apartment-initial', ([...name.trim()][0] ?? '').toLocaleUpperCase('it'));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function nameBlock(card: HomeCard, facts: ApartmentFacts | undefined): HTMLElement {
  const text = el('span', 'apartment-name');
  text.append(el('span', 'card-name', card.name));
  if (facts !== undefined && subtitle(facts) !== '') {
    text.append(el('span', 'card-note', subtitle(facts)));
  }
  return text;
}

function cardOf(
  card: HomeCard,
  facts: ApartmentFacts | undefined,
  avatarOf?: AvatarOf,
): HTMLElement {
  // The whole card is the link (decision of 27 November 2026): no «Apri».
  const a = el('a', 'apartment-card');
  a.href = card.href;
  const head = el('span', 'card-head');
  head.append(initial(card, avatarOf), nameBlock(card, facts));
  const label = el('span', `status status-${card.level}`);
  const mark = sign(card.level);
  // The label says the level in words already.
  mark.setAttribute('aria-hidden', 'true');
  label.append(mark, card.label);
  todoHint(label, card);
  a.append(head, label);
  if (facts !== undefined) {
    const list = el('dl', 'apartment-facts');
    for (const [term, value] of [
      [TEXT.currentPeriod, periodText(facts.periods)],
      [TEXT.tenants, `${String(facts.tenants)}/${String(facts.posti)}`],
      [TEXT.landlord, facts.locatore],
    ] as const) {
      const row = el('div');
      row.append(el('dt', '', term), el('dd', '', value));
      list.append(row);
    }
    const cash = el('dd', 'card-cash');
    cash.append(cashAmount(card.cash));
    const row = el('div');
    row.append(el('dt', '', TEXT.cash), cash);
    list.append(row);
    a.append(el('span', 'card-rule'), list);
  }
  return a;
}

const LEGEND: readonly Level[] = ['ok', 'todo', 'late'];

/** The lines of a legend: each sign, hidden from readers, beside its word. */
export const legendItems = (
  entries: readonly { sign: HTMLElement; word: string }[],
): HTMLElement[] =>
  entries.map(({ sign: mark, word }) => {
    const item = el('span', 'legend-item');
    mark.setAttribute('aria-hidden', 'true');
    item.append(mark, word);
    return item;
  });

/**
 * A column header `label` with its «i»: the legend of `entries` (a sign and its word) shows on
 * hover of the whole header (R548) and on focus (decision of 27 November 2026). `id` names the
 * legend for `aria-describedby`.
 */
export function legendHeader(
  label: string,
  id: string,
  entries: readonly { sign: HTMLElement; word: string }[],
): HTMLElement {
  const th = el('th', 'state');
  th.scope = 'col';
  const host = infoTip(TEXT.legend, id, legendItems(entries), 'left', undefined, [th]);
  th.append(label, host);
  return th;
}

const stateHeader = (): HTMLElement =>
  legendHeader(
    TEXT.status,
    'apartments-legend',
    legendOf(
      LEGEND.map((level): Signed => {
        const word = LEVEL_WORDS[level];
        return [level, word.charAt(0).toLocaleUpperCase('it') + word.slice(1)];
      }),
    ),
  );

function tableOf(
  cards: readonly HomeCard[],
  facts: readonly ApartmentFacts[],
  avatarOf?: AvatarOf,
): HTMLElement {
  const table = el('table', 'table apartments-table');
  const head = el('thead');
  const headRow = el('tr');
  for (const label of [TEXT.apartment, TEXT.currentPeriod, TEXT.tenants, TEXT.landlord]) {
    const th = el('th', '', label);
    th.scope = 'col';
    headRow.append(th);
  }
  const cashHead = el('th', 'num', TEXT.cash);
  cashHead.scope = 'col';
  const open = el('th');
  open.scope = 'col';
  open.append(el('span', 'visually-hidden', TEXT.open));
  headRow.append(cashHead, stateHeader(), open);
  head.append(headRow);

  const body = el('tbody');
  for (const card of cards) {
    const own = facts.find((f) => f.id === card.apartmentId);
    const tr = el('tr');
    // One link for each row: the name, stretched over the row by the style.
    const link = el('a', 'row-link', card.name);
    link.href = card.href;
    const name = el('span', 'apartment-name');
    name.append(link);
    if (own !== undefined && subtitle(own) !== '') {
      name.append(el('span', 'card-note', subtitle(own)));
    }
    const who = el('td');
    const cell = el('span', 'apartment-cell');
    cell.append(initial(card, avatarOf), name);
    who.append(cell);

    const period = el('td');
    if (own !== undefined) {
      for (const [title, detail] of periodCell(own.periods)) {
        period.append(el('span', 'list-title-plain', title));
        if (detail !== '') period.append(el('span', 'list-detail', detail));
      }
    }
    const money = el('td', 'num');
    money.append(cashAmount(card.cash));
    const state = el('td', 'state');
    // The reason on the sign, on hover too.
    state.append(
      signOf([
        card.level,
        card.todo === undefined ? card.label : `${card.label}: ${card.todo.join('; ')}`,
      ]),
    );
    const chevron = el('td', 'action');
    const glyph = el('span', 'icon icon-chevron-right');
    glyph.setAttribute('aria-hidden', 'true');
    chevron.append(glyph);
    tr.append(
      who,
      period,
      el('td', '', own === undefined ? '' : `${String(own.tenants)}/${String(own.posti)}`),
      el('td', '', own?.locatore ?? ''),
      money,
      state,
      chevron,
    );
    body.append(tr);
  }
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return wrap;
}

function viewChoice(input: ApartmentsInput, onChange: (view: ApartmentsView) => void): HTMLElement {
  const group = el('fieldset', 'segmented');
  group.append(el('legend', 'visually-hidden', TEXT.view));
  for (const value of ['card', 'tabella'] as const) {
    const label = TEXT.views[value];
    const option = el('label');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'apartments-view';
    radio.value = value;
    radio.checked = input.view === value;
    radio.addEventListener('change', () => onChange(value));
    option.append(radio, el('span', '', label));
    group.append(option);
  }
  return group;
}

/** Draws «Appartamenti» into `outlet`, replacing what was there. */
export function renderApartments(outlet: HTMLElement, input: ApartmentsInput): void {
  const { state } = input;
  outlet.classList.add('apartments');
  // «true» in words: an empty `aria-busy` reads as false.
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  // What the cash means, in the «i» of the page for both views (audit A6).
  text.append(withInfo(el('h1', '', TEXT.title), 'appartamenti-info', [...TEXT.about, CASH_HINT]));
  head.append(text);

  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', TEXT.loading);
    status.setAttribute('role', 'status');
    const cards = el('div', 'cards');
    for (let i = 0; i < 3; i += 1) cards.append(placeholder('placeholder-card'));
    outlet.replaceChildren(head, status, cards);
    return;
  }
  if (state.kind === 'error') {
    outlet.replaceChildren(head, failure(state));
    return;
  }
  const { cards } = state.model;
  const slot = el('div', 'payables-slot');
  const { add } = input;
  if (add !== undefined) {
    const open = el('button', 'btn btn-primary', TEXT.add);
    open.type = 'button';
    open.addEventListener('click', () => {
      open.disabled = true;
      add.choices().then(
        (choices) => {
          open.disabled = false;
          // The page was left meanwhile, or the panel is open already.
          if (!open.isConnected || slot.childElementCount > 0) return;
          const panel = apartmentPanel(choices, add, () => {
            slot.replaceChildren();
            open.focus();
          });
          slot.replaceChildren(panel);
          panel.querySelector<HTMLElement>('h2')?.focus();
        },
        () => {
          open.disabled = false;
          add.toast(TEXT.unreadable);
        },
      );
    });
    head.append(open);
  }
  if (cards.length === 0) {
    outlet.replaceChildren(head, slot, robinBox('sleep', el('p', 'muted', TEXT.none)));
    return;
  }

  const list = el('div', 'apartments-list');
  const drawList = (view: ApartmentsView): void => {
    if (view === 'tabella') {
      list.replaceChildren(tableOf(cards, input.facts, input.avatarOf));
      return;
    }
    const grid = el('div', 'cards');
    for (const card of cards) {
      grid.append(
        cardOf(
          card,
          input.facts.find((f) => f.id === card.apartmentId),
          input.avatarOf,
        ),
      );
    }
    list.replaceChildren(grid);
  };
  // Only the list changes: the choice keeps the focus.
  head.append(
    viewChoice(input, (view) => {
      drawList(view);
      input.onView(view);
    }),
  );
  drawList(input.view);

  outlet.replaceChildren(head, slot, list);
}
