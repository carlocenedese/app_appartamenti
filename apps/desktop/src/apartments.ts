/**
 * «Appartamenti» (Figma 05 cards, 05b table; plan 35): each apartment with its state, the period
 * in course, tenants over beds and the locatore. A view over the card of the Home (state, link)
 * and the facts of `loadHomeData`: it formats, it computes nothing. The cash balance (#35) comes
 * with the card.
 */
import { lastDayOfMonth } from '@bollette/core';
import { apartmentPanel } from './apartment-new';
import type { ApartmentNewActions } from './apartment-new';
import { CASH_HINT, LEVEL_WORDS, cashAmount, failure, placeholder, sign } from './home';
import type { HomeState } from './home';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { shownLabel } from './period-title';
import type { ApartmentFacts } from './home-data';
import type { HomeCard, Level } from './home-model';
import { el, monthName, monthOnly } from './view-util';

export type ApartmentsView = 'card' | 'tabella';

export interface ApartmentsInput {
  state: HomeState;
  facts: readonly ApartmentFacts[];
  view: ApartmentsView;
  /** The choice of view, kept by the caller while Robin is open. */
  onView: (view: ApartmentsView) => void;
  /** «Aggiungi appartamento» (plan 57); absent: not offered. */
  add?: ApartmentNewActions;
}

type Periods = readonly ApartmentFacts['periods'][number][];

const TYPE_WORDS: Record<ApartmentFacts['contractTypes'][number], string> = {
  '1+1': '1+1',
  '3+2': '3+2',
  '4+4': '4+4',
  altro: 'di altro tipo',
};

const joinWords = (words: readonly string[]): string =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} e ${words.at(-1) ?? ''}`;

/** «5 posti · contratti 1+1»: the beds of the month and the contracts in course. */
export function subtitle(facts: ApartmentFacts): string {
  const beds = `${String(facts.posti)} ${facts.posti === 1 ? 'posto' : 'posti'}`;
  const { contractTypes } = facts;
  if (contractTypes.length === 0) return beds;
  const types = [...new Set(contractTypes)].map((type) => TYPE_WORDS[type]);
  return `${beds} · ${contractTypes.length === 1 ? 'contratto' : 'contratti'} ${joinWords(types)}`;
}

const NO_PERIOD = 'Nessun periodo in corso';
const span = (p: Periods[number]): string | undefined =>
  p.from === undefined || p.to === undefined
    ? undefined
    : p.settlement === 'annuale'
      ? `${monthOnly(p.from)} – ${monthOnly(p.to)}`
      : `${monthName(p.from)} – ${monthName(p.to)}`;

const title = (p: Periods[number]): string =>
  p.from === undefined || p.to === undefined ? p.label : shownLabel(p.label, p.from, p.to);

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
    if (p.settlement === 'intero-contratto') return [`Contratto ${title(p)}`, span(p) ?? ''];
    if (p.settlement !== 'annuale') return [p.label, span(p) ?? '']; // R515: the label says it
    // The last day from the calendar of the core: no `Date`, the same in every time zone.
    const last = Number(lastDayOfMonth(p.to).slice(8));
    return [`Annualità ${title(p)}`, `1 ${monthOnly(p.from)} – ${String(last)} ${monthOnly(p.to)}`];
  });
}

function initial(name: string): HTMLElement {
  const node = el('span', 'apartment-initial', ([...name.trim()][0] ?? '').toLocaleUpperCase('it'));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function nameBlock(card: HomeCard, facts: ApartmentFacts | undefined): HTMLElement {
  const text = el('span', 'apartment-name');
  text.append(el('span', 'card-name', card.name));
  if (facts !== undefined) text.append(el('span', 'card-note', subtitle(facts)));
  return text;
}

function cardOf(card: HomeCard, facts: ApartmentFacts | undefined): HTMLElement {
  // The whole card is the link (decision of 27 November 2026): no «Apri».
  const a = el('a', 'apartment-card');
  a.href = card.href;
  const head = el('span', 'card-head');
  head.append(initial(card.name), nameBlock(card, facts));
  const label = el('span', `status status-${card.level}`);
  const mark = sign(card.level);
  // The label says the level in words already.
  mark.setAttribute('aria-hidden', 'true');
  label.append(mark, card.label);
  a.append(head, label);
  if (facts !== undefined) {
    const list = el('dl', 'apartment-facts');
    for (const [term, value] of [
      ['Periodo in corso', periodText(facts.periods)],
      ['Inquilini', `${String(facts.tenants)}/${String(facts.posti)}`],
      ['Locatore', facts.locatore],
    ] as const) {
      const row = el('div');
      row.append(el('dt', '', term), el('dd', '', value));
      list.append(row);
    }
    const cash = el('dd', 'card-cash');
    cash.title = CASH_HINT;
    cash.append(cashAmount(card.cash));
    const row = el('div');
    row.append(el('dt', '', 'Saldo di cassa'), cash);
    list.append(row);
    a.append(el('span', 'card-rule'), list);
  }
  return a;
}

const LEGEND: readonly Level[] = ['ok', 'todo', 'late'];

/**
 * A column header `label` with its «i»: the legend of `entries` (a sign and its word) shows on
 * hover and on focus (decision of 27 November 2026). `id` names the legend for `aria-describedby`.
 */
export function legendHeader(
  label: string,
  id: string,
  entries: readonly { sign: HTMLElement; word: string }[],
): HTMLElement {
  const th = el('th', 'state');
  th.scope = 'col';
  const host = el('span', 'legend-host');
  const info = el('button', 'info-button');
  info.type = 'button';
  info.setAttribute('aria-label', 'Legenda degli stati');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  info.append(glyph);
  const legend = el('span', 'legend');
  legend.id = id;
  legend.setAttribute('role', 'tooltip');
  for (const { sign: mark, word } of entries) {
    const item = el('span', 'legend-item');
    mark.setAttribute('aria-hidden', 'true');
    item.append(mark, word);
    legend.append(item);
  }
  info.setAttribute('aria-describedby', legend.id);
  // Escape closes it until the pointer or the focus leave (WCAG 1.4.13).
  info.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') host.classList.add('legend-closed');
  });
  const reopen = (): void => host.classList.remove('legend-closed');
  info.addEventListener('blur', reopen);
  host.addEventListener('mouseleave', reopen);
  // Beside the «i», on its left (touching its target), wherever the page or the table scrolls
  // while it is open; again after the browser has scrolled a focused «i» into view.
  const place = (): void => {
    const at = host.getBoundingClientRect();
    legend.style.top = `${String(at.top)}px`;
    legend.style.right = `${String(document.documentElement.clientWidth - at.left + 4)}px`;
  };
  let hovered = false;
  let focused = false;
  const follow = (on: boolean): void => {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('scroll', place, true);
    window[method]('resize', place);
  };
  const open = (): void => {
    if (!hovered && !focused) follow(true);
    place();
    requestAnimationFrame(place);
  };
  const close = (): void => {
    if (!hovered && !focused) follow(false);
  };
  host.addEventListener('mouseenter', () => {
    open();
    hovered = true;
  });
  host.addEventListener('mouseleave', () => {
    hovered = false;
    close();
  });
  info.addEventListener('focus', () => {
    open();
    focused = true;
  });
  info.addEventListener('blur', () => {
    focused = false;
    close();
  });
  host.append(info, legend);
  th.append(label, host);
  return th;
}

const stateHeader = (): HTMLElement =>
  legendHeader(
    'Stato',
    'apartments-legend',
    legendOf(
      LEGEND.map((level): Signed => {
        const word = LEVEL_WORDS[level];
        return [level, word.charAt(0).toLocaleUpperCase('it') + word.slice(1)];
      }),
    ),
  );

function tableOf(cards: readonly HomeCard[], facts: readonly ApartmentFacts[]): HTMLElement {
  const table = el('table', 'table apartments-table');
  const head = el('thead');
  const headRow = el('tr');
  for (const label of ['Appartamento', 'Periodo in corso', 'Inquilini', 'Locatore']) {
    const th = el('th', '', label);
    th.scope = 'col';
    headRow.append(th);
  }
  const cashHead = el('th', 'num', 'Saldo di cassa');
  cashHead.scope = 'col';
  cashHead.title = CASH_HINT;
  const open = el('th');
  open.scope = 'col';
  open.append(el('span', 'visually-hidden', 'Apri'));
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
    if (own !== undefined) name.append(el('span', 'card-note', subtitle(own)));
    const who = el('td');
    const cell = el('span', 'apartment-cell');
    cell.append(initial(card.name), name);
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
    state.append(signOf([card.level, card.label]));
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
  group.append(el('legend', 'visually-hidden', 'Vista'));
  for (const [value, label] of [
    ['card', 'Card'],
    ['tabella', 'Tabella'],
  ] as const) {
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
  text.append(
    el('h1', '', 'Appartamenti'),
    el(
      'p',
      'muted',
      'Ogni appartamento ha il suo conto, le sue regole e il suo periodo di conguaglio.',
    ),
  );
  head.append(text);

  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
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
    const open = el('button', 'btn btn-primary', 'Aggiungi appartamento');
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
          add.toast('Non è stato possibile leggere la cartella. Riprova tra poco.');
        },
      );
    });
    head.append(open);
  }
  if (cards.length === 0) {
    outlet.replaceChildren(
      head,
      slot,
      el('p', 'muted', 'Non ci sono ancora appartamenti nel gruppo.'),
    );
    return;
  }

  const list = el('div', 'apartments-list');
  const drawList = (view: ApartmentsView): void => {
    if (view === 'tabella') {
      list.replaceChildren(tableOf(cards, input.facts));
      return;
    }
    const grid = el('div', 'cards');
    for (const card of cards) {
      grid.append(
        cardOf(
          card,
          input.facts.find((f) => f.id === card.apartmentId),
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

  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    'Per correggere un appartamento aprilo e premi «Modifica»; gli inquilini si aggiungono da «Inquilini».',
  );
  outlet.replaceChildren(head, slot, list, note);
}
