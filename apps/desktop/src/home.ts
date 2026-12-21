/**
 * The Home (Figma 02, 02c, 02d): date and greeting, «Cose da fare», the apartments as cards.
 * A view over `homeModel`: it formats and links, it computes nothing. What the core does not give
 * yet («Per me») is not drawn (plan 28); the history is in Cronologia alone (17 Dec 2026); the cash balance
 * since #35.
 */
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { localTime } from './folder-status';
import type { AvatarOf } from './avatar';
import type { HomeCard, HomeModel, Level } from './home-model';
import type { SignKind } from './signs';
import { routeHash } from './shell';
import { TEXT } from './home.text';
import { infoTip, withInfo } from './info-tip';
import { TEXT as INFO } from './info-tip.text';
import { button, el } from './view-util';
import { TEXT as FORMAT } from './view-util.text';

export type HomeState =
  | { kind: 'loading' }
  /**
   * The reasons of `loadHomeData` (a folder that fails in any other way is `unreachable`), and
   * `failed` for a mistake of the app itself.
   */
  | {
      kind: 'error';
      reason: 'unreachable' | 'inconsistent' | 'unreadable' | 'failed';
      onRetry: () => void;
      /** When the folder was last read whole, since Robin opened (plan 85); kept nowhere. */
      lastLoaded?: string;
      /** «Scegli un'altra cartella»: the first start again (plan 85); absent outside the app. */
      onOtherFolder?: () => void;
      /** «Cerca la cartella spostata» (plan 104): for an unreachable folder only; absent outside the app. */
      onMovedFolder?: () => void;
    }
  | { kind: 'ready'; model: HomeModel };

export interface HomeInput {
  /** Today as `YYYY-MM-DD` and the hour of the day, both from the clock of the caller. */
  today: string;
  hour: number;
  userName?: string;
  state: HomeState;
  /** Plan 94: «Importa da un’altra cartella» for each apartment, at the first start only. */
  firstBills?: readonly FirstBills[];
  /** R572: the image of each apartment, as in «Appartamenti»; absent: its initial. */
  avatarOf?: AvatarOf;
}

/** An apartment and the import of its bills (plan 94). */
export interface FirstBills {
  name: string;
  import: () => void;
}

/** «Cose da fare» shows at most this many rows (README of the screens); the cards count the rest. */
export const MAX_ROWS = 4;

/** «Martedì 24 novembre 2026», «Tuesday, 24 November 2026»: the same in every time zone. */
export function longDate(today: string): string {
  const text = new Intl.DateTimeFormat(FORMAT.dateLocale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${today}T00:00:00Z`));
  return text.charAt(0).toLocaleUpperCase('it') + text.slice(1);
}

const summary = (model: HomeModel): string =>
  TEXT.summary(model.rows.length, model.rows.filter((row) => row.level === 'late').length);

export const LEVEL_WORDS: Record<Level, string> = TEXT.levels;

/** A status sign of `kind` (`sign-<kind>` in the style), named `word` for screen readers. */
export function mark(kind: Exclude<SignKind, 'dash'>, word: string): HTMLElement {
  const node = el('span', `sign sign-${kind}`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', word);
  return node;
}

/** A dash in place of a sign, named `word` for screen readers. */
export function dash(word: string): HTMLElement {
  const node = el('span', 'dash', '—');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', word);
  return node;
}

/** The sign of a level: a shape for each meaning, named for screen readers. */
export const sign = (level: Level): HTMLElement => mark(level, LEVEL_WORDS[level]);

export function placeholder(className: string): HTMLElement {
  const node = el('div', `placeholder ${className}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function loading(): HTMLElement[] {
  const status = el('p', 'visually-hidden', TEXT.loading);
  status.setAttribute('role', 'status');
  const rows = el('div', 'list');
  for (let i = 0; i < MAX_ROWS; i += 1) rows.append(placeholder('placeholder-row'));
  const cards = el('div', 'cards');
  for (let i = 0; i < 3; i += 1) cards.append(placeholder('placeholder-card'));
  return [status, placeholder('placeholder-title'), rows, cards];
}

export function failure(state: Extract<HomeState, { kind: 'error' }>): HTMLElement {
  const box = el('section', 'page-error');
  const robin = el('span', 'robin-problem');
  robin.setAttribute('aria-hidden', 'true');
  const [title, text] = TEXT.errors[state.reason];
  const retry = el('button', 'btn btn-primary', TEXT.retry);
  retry.type = 'button';
  retry.addEventListener('click', state.onRetry);
  // Announced when it appears; the button stays out of the announcement.
  const message = el('div', 'page-error-text');
  message.setAttribute('role', 'alert');
  message.append(el('h2', '', title), el('p', '', text));
  if (state.lastLoaded !== undefined) {
    message.append(el('p', 'muted page-error-last', TEXT.lastLoaded(localTime(state.lastLoaded))));
  }
  // «Riprova» right under the message (audit A33).
  box.append(robin, message, retry);
  const { onOtherFolder, onMovedFolder } = state;
  if (onMovedFolder !== undefined && state.reason === 'unreachable') {
    const moved = el('button', 'btn btn-secondary', TEXT.movedFolder);
    moved.type = 'button';
    moved.addEventListener('click', onMovedFolder);
    box.append(moved);
  }
  if (onOtherFolder !== undefined) {
    const other = el('button', 'btn btn-secondary', TEXT.otherFolder);
    other.type = 'button';
    other.addEventListener('click', onOtherFolder);
    box.append(other);
  }
  return box;
}

function ready(model: HomeModel, avatarOf?: AvatarOf): HTMLElement[] {
  // R567: «Da rivedere» is the button at the top only, not a row too.
  const rows = model.rows.filter((row) => row.icon !== 'review');
  const todo = el('section', 'home-todo');
  todo.append(el('h2', '', TEXT.todoTitle));
  if (rows.length > 0) {
    const list = el('ul', 'list');
    for (const row of rows.slice(0, MAX_ROWS)) {
      const a = el('a', 'list-row');
      a.href = row.href;
      const round = el('span', 'round');
      const glyph = el('span', `icon icon-${row.icon}`);
      round.setAttribute('aria-hidden', 'true');
      round.append(glyph);
      const text = el('span', 'list-text');
      const title = el('span', 'list-title');
      title.append(sign(row.level), ` ${row.title}`);
      text.append(title);
      if (row.detail !== '') text.append(el('span', 'list-detail', row.detail));
      a.append(round, text, el('span', 'list-action', row.action));
      const item = el('li');
      item.append(a);
      list.append(item);
    }
    todo.append(list);
    const more = rows.length - MAX_ROWS;
    if (more > 0) {
      // Choice 28: the rows left out, as a link to «Scadenze e pagamenti».
      const line = el('p', 'muted');
      const go = el('a', '', TEXT.more(more));
      go.href = routeHash({ page: 'scadenze' });
      line.append(go);
      todo.append(line);
    }
  }

  const apartments = el('section', 'home-apartments');
  apartments.append(el('h2', 'visually-hidden', TEXT.apartments));
  if (model.rents !== undefined) {
    // R518: the count of «Affitti» (every month up to today paid in full), as a link; what it
    // and the cash of the cards mean in the «i» beside it, for the keyboard too (audit A6). No
    // «i» alone without the count (review A3): the cash is also in the «i» of «Appartamenti».
    const rents = el('p', 'home-rents');
    const link = el('a', '', model.rents.text);
    link.href = model.rents.href;
    rents.append(
      link,
      infoTip(INFO.about(TEXT.apartments), 'home-cards-info', [
        TEXT.rentsHint,
        ...(model.cards.length === 0 ? [] : [CASH_HINT]),
      ]),
    );
    apartments.append(rents);
  }
  if (model.cards.length === 0) {
    const empty = el('p', 'muted', TEXT.noApartments);
    const add = el('a', '', TEXT.goToApartments);
    add.href = routeHash({ page: 'appartamenti' });
    empty.append(add);
    apartments.append(empty);
  } else {
    const cards = el('div', 'cards');
    for (const card of model.cards) {
      // The whole card is the link (decision of 27 November 2026): no «Apri».
      const a = el('a', 'card-link');
      a.href = card.href;
      const head = el('span', 'card-head');
      // R572: inside the link, never a button: the image is changed in the head of the apartment.
      let initial: HTMLElement;
      if (avatarOf === undefined) {
        initial = el('span', 'tile', ([...card.name.trim()][0] ?? '').toLocaleUpperCase('it'));
        initial.setAttribute('aria-hidden', 'true');
      } else {
        initial = avatarOf({ kind: 'apartment', id: card.apartmentId }, card.name, {
          className: 'card-avatar',
        });
      }
      head.append(initial, el('span', 'card-name', card.name));
      const label = el('span', `status status-${card.level}`);
      const mark = sign(card.level);
      // The label says the level in words already.
      mark.setAttribute('aria-hidden', 'true');
      label.append(mark, card.label);
      todoHint(label, card);
      const cash = el('span', 'card-cash', TEXT.cash);
      cash.append(cashAmount(card.cash));
      a.append(head, label, cash);
      cards.append(a);
    }
    apartments.append(cards);
  }
  // Nothing in the list: the header says it, no empty «Cose da fare» (R567, audit A21).
  return rows.length === 0 ? [apartments] : [todo, apartments];
}

export const CASH_HINT = TEXT.cashHint;

/**
 * R570: what there is to do on hover over the label of a card, one line each; for screen
 * readers the same lines follow the label as hidden text.
 */
export function todoHint(label: HTMLElement, card: HomeCard): void {
  if (card.todo === undefined || card.todo.length === 0) return;
  label.title = card.todo.join('\n');
  label.append(el('span', 'visually-hidden', `: ${card.todo.join('; ')}.`));
}

/** The cash balance (#35): the amount, red when negative; «—» when the apartment has no account. */
export function cashAmount(cash: Cents | undefined): Node {
  if (cash === undefined) return document.createTextNode('—');
  return el('span', cash < 0 ? 'amount negative' : 'amount', formatEuro(cash));
}

/** Draws the Home into `outlet`, replacing what was there. */
export function renderHome(outlet: HTMLElement, input: HomeInput): void {
  const { state } = input;
  outlet.classList.add('home');
  // «true» in words: an empty `aria-busy` reads as false.
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  text.append(
    el('p', 'overline', longDate(input.today)),
    el('h1', '', TEXT.greeting(input.hour, input.userName?.trim() ?? '')),
  );
  head.append(text);
  if (state.kind === 'ready') {
    text.append(el('p', 'muted', summary(state.model)));
    if (state.model.reviewCount > 0) {
      const review = el('a', 'btn btn-primary btn-with-icon');
      const glyph = el('span', 'icon icon-review');
      glyph.setAttribute('aria-hidden', 'true');
      review.append(glyph, TEXT.review);
      review.href = routeHash({ page: 'da-rivedere' });
      head.append(review);
    }
  }

  outlet.replaceChildren(
    head,
    ...(state.kind === 'loading'
      ? loading()
      : state.kind === 'error'
        ? [failure(state)]
        : [
            ...(input.firstBills === undefined || input.firstBills.length === 0
              ? []
              : [firstBillsBlock(input.firstBills)]),
            ...ready(state.model, input.avatarOf),
          ]),
  );
}

/**
 * Plan 94 (answer B of user1): at the first start, with the apartments and no bill yet, the PDFs
 * of the bills of the year in course are imported from another folder, picked each time.
 */
function firstBillsBlock(apartments: readonly FirstBills[]): HTMLElement {
  const box = el('section', 'card home-first-bills');
  const title = el('h2', '', TEXT.firstBills);
  title.id = 'prime-bollette';
  box.setAttribute('aria-labelledby', title.id);
  const row = el('div', 'bills-actions');
  for (const a of apartments) {
    const go = button(
      apartments.length === 1 ? TEXT.importOther : TEXT.importFor(a.name),
      a.import,
    );
    go.className = 'btn btn-secondary';
    row.append(go);
  }
  box.append(withInfo(title, 'prime-bollette-info', [TEXT.firstBillsText]), row);
  return box;
}
