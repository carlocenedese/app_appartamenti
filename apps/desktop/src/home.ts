/**
 * The Home (Figma 02, 02c, 02d): date and greeting, «Cose da fare», the apartments as cards.
 * A view over `homeModel`: it formats and links, it computes nothing. What the core does not give
 * yet («Per me») is not drawn (plan 28); the recent operations since plan 85; the cash balance
 * since #35.
 */
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { localTime } from './folder-status';
import type { HomeModel, Level } from './home-model';
import { screenDates } from './notifications';
import type { RecentOperation } from './notifications';
import type { SignKind } from './signs';
import { routeHash } from './shell';
import { button, el } from './view-util';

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
  /** The latest operations of the journal, newest first (plan 85); absent: not read. */
  recent?: readonly RecentOperation[];
  /** Plan 94: «Importa da un’altra cartella» for each apartment, at the first start only. */
  firstBills?: readonly FirstBills[];
}

/** An apartment and the import of its bills (plan 94). */
export interface FirstBills {
  name: string;
  import: () => void;
}

/** «Operazioni recenti» shows this many: the others, and «Annulla», are in Notifiche. */
export const RECENT_SHOWN = 5;

/** «Cose da fare» shows at most this many rows (README of the screens); the cards count the rest. */
export const MAX_ROWS = 4;

const COUNT_WORDS = ['Una', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Otto', 'Nove'];
const countWord = (n: number): string => COUNT_WORDS[n - 1] ?? String(n);

/** «Martedì 24 novembre 2026», the same in every time zone. */
export function longDate(today: string): string {
  const text = new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${today}T00:00:00Z`));
  return text.charAt(0).toLocaleUpperCase('it') + text.slice(1);
}

function greeting(hour: number, userName: string): string {
  const hello = hour < 13 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera';
  return userName === '' ? `${hello}.` : `${hello}, ${userName}.`;
}

function summary(model: HomeModel): string {
  const total = model.rows.length;
  if (total === 0) return 'Niente da fare: è tutto a posto.';
  const late = model.rows.filter((row) => row.level === 'late').length;
  const things = `${countWord(total)} ${total === 1 ? 'cosa' : 'cose'} da fare.`;
  if (late === 0) return things;
  if (total === 1) return `${things} È in ritardo.`;
  return `${things} ${late === 1 ? 'Una è' : `${countWord(late)} sono`} in ritardo.`;
}

export const LEVEL_WORDS: Record<Level, string> = {
  ok: 'in regola',
  todo: 'da fare',
  late: 'in ritardo',
};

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
  const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
  status.setAttribute('role', 'status');
  const rows = el('div', 'list');
  for (let i = 0; i < MAX_ROWS; i += 1) rows.append(placeholder('placeholder-row'));
  const cards = el('div', 'cards');
  for (let i = 0; i < 3; i += 1) cards.append(placeholder('placeholder-card'));
  return [status, placeholder('placeholder-title'), rows, cards];
}

const ERRORS = {
  unreachable: [
    'Non trovo la cartella di Robin',
    'Robin adesso non raggiunge la cartella del gruppo. Controlla che Dropbox sia acceso e che ' +
      'la cartella sia sincronizzata su questo computer.',
  ],
  inconsistent: [
    'La cartella va riparata',
    "Nella cartella c'è un'operazione rimasta a metà: finché non è riparata Robin non mostra i dati.",
  ],
  unreadable: [
    'Alcuni dati non si leggono',
    'Aspetta che Dropbox finisca di sincronizzare, poi riprova. Se i dati vengono da una versione ' +
      'più nuova di Robin, aggiorna Robin.',
  ],
  failed: [
    'Qualcosa non ha funzionato',
    'Robin non è riuscito a preparare la pagina. Riprova; se succede ancora, aggiorna Robin.',
  ],
} as const;

export function failure(state: Extract<HomeState, { kind: 'error' }>): HTMLElement {
  const box = el('section', 'page-error');
  const robin = el('span', 'robin-problem');
  robin.setAttribute('aria-hidden', 'true');
  const [title, text] = ERRORS[state.reason];
  const retry = el('button', 'btn btn-primary', 'Riprova');
  retry.type = 'button';
  retry.addEventListener('click', state.onRetry);
  // Announced when it appears; the button stays out of the announcement.
  const message = el('div', 'page-error-text');
  message.setAttribute('role', 'alert');
  message.append(el('h2', '', title), el('p', '', text));
  if (state.lastLoaded !== undefined) {
    message.append(
      el(
        'p',
        'muted page-error-last',
        `Ultimo aggiornamento riuscito: ${localTime(state.lastLoaded)}.`,
      ),
    );
  }
  box.append(robin, message);
  const { onOtherFolder, onMovedFolder } = state;
  if (onMovedFolder !== undefined && state.reason === 'unreachable') {
    const moved = el('button', 'btn btn-secondary', 'Cerca la cartella spostata');
    moved.type = 'button';
    moved.addEventListener('click', onMovedFolder);
    box.append(moved);
  }
  if (onOtherFolder !== undefined) {
    const other = el('button', 'btn btn-secondary', "Scegli un'altra cartella");
    other.type = 'button';
    other.addEventListener('click', onOtherFolder);
    box.append(other);
  }
  box.append(retry);
  return box;
}

/** «Operazioni recenti» (Figma 02, R-G5): who, when, what; «Annulla» stays in Notifiche. */
function recentBlock(operations: readonly RecentOperation[]): HTMLElement {
  const box = el('section', 'home-todo home-recent');
  box.append(el('h2', '', 'Operazioni recenti'));
  if (operations.length === 0) {
    box.append(el('p', 'muted', 'Ancora nessuna operazione.'));
  } else {
    const list = el('ul', 'list');
    for (const op of operations.slice(0, RECENT_SHOWN)) {
      const item = el('li', 'list-row');
      const body = el('span', 'list-text');
      body.append(
        el('span', 'list-title', screenDates(op.summary)),
        el(
          'span',
          'list-detail',
          [op.automatic ? 'Robin, da solo' : op.who, localTime(op.at), op.apartmentName]
            .filter((part) => part !== undefined)
            .join(' · '),
        ),
      );
      item.append(body);
      list.append(item);
    }
    box.append(list);
  }
  const all = el('a', '', 'Tutte le operazioni, e «Annulla», in Notifiche');
  all.href = routeHash({ page: 'notifiche' });
  box.append(el('p', 'muted'));
  box.lastElementChild?.append(all);
  return box;
}

function ready(model: HomeModel): HTMLElement[] {
  const todo = el('section', 'home-todo');
  todo.append(el('h2', '', 'Cose da fare'));
  if (model.rows.length === 0) {
    todo.append(el('p', 'muted', 'Niente da fare per ora.'));
  } else {
    const list = el('ul', 'list');
    for (const row of model.rows.slice(0, MAX_ROWS)) {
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
    const more = model.rows.length - MAX_ROWS;
    if (more > 0) {
      // The rows left out are in the cards of their apartments, or in «Da rivedere».
      todo.append(
        el(
          'p',
          'muted',
          (more === 1
            ? "C'è un'altra cosa da fare"
            : `Ci sono altre ${String(more)} cose da fare`) +
            ': le trovi in «Da rivedere», in «Scadenze e pagamenti» e nelle schede degli appartamenti.',
        ),
      );
    }
  }

  const apartments = el('section', 'home-apartments');
  apartments.append(el('h2', 'visually-hidden', 'Appartamenti'));
  if (model.rents !== undefined) {
    // R518: the count of «Affitti» (every month up to today paid in full), as a link.
    const rents = el('p', 'home-rents');
    const link = el('a', '', model.rents.text);
    link.href = model.rents.href;
    link.title = 'Ogni mese fino a oggi pagato per intero.';
    rents.append(link);
    apartments.append(rents);
  }
  if (model.cards.length === 0) {
    const empty = el('p', 'muted', 'Non ci sono ancora appartamenti. ');
    const add = el('a', '', 'Vai agli appartamenti');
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
      const initial = el('span', 'tile', ([...card.name.trim()][0] ?? '').toLocaleUpperCase('it'));
      initial.setAttribute('aria-hidden', 'true');
      head.append(initial, el('span', 'card-name', card.name));
      const label = el('span', `status status-${card.level}`);
      const mark = sign(card.level);
      // The label says the level in words already.
      mark.setAttribute('aria-hidden', 'true');
      label.append(mark, card.label);
      const cash = el('span', 'card-cash', 'Saldo di cassa ');
      cash.title = CASH_HINT;
      cash.append(cashAmount(card.cash));
      a.append(head, label, cash);
      cards.append(a);
    }
    apartments.append(cards);
  }
  return [todo, apartments];
}

export const CASH_HINT = 'Entrate meno uscite riconciliate del conto, da sempre';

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
    el('h1', '', greeting(input.hour, input.userName?.trim() ?? '')),
  );
  head.append(text);
  if (state.kind === 'ready') {
    text.append(el('p', 'muted', summary(state.model)));
    if (state.model.reviewCount > 0) {
      const review = el('a', 'btn btn-primary', `Rivedi (${String(state.model.reviewCount)})`);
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
            ...ready(state.model),
            ...(input.recent === undefined ? [] : [recentBlock(input.recent)]),
          ]),
  );
}

/**
 * Plan 94 (answer B of user1): at the first start, with the apartments and no bill yet, the PDFs
 * of the bills of the year in course are imported from another folder, picked each time.
 */
function firstBillsBlock(apartments: readonly FirstBills[]): HTMLElement {
  const box = el('section', 'card home-first-bills');
  const title = el('h2', '', 'Le bollette dell’anno in corso');
  title.id = 'prime-bollette';
  box.setAttribute('aria-labelledby', title.id);
  const row = el('div', 'bills-actions');
  for (const a of apartments) {
    const go = button(
      apartments.length === 1 ? 'Importa da un’altra cartella' : `Importa per ${a.name}`,
      a.import,
    );
    go.className = 'btn btn-secondary';
    row.append(go);
  }
  box.append(
    title,
    el(
      'p',
      'muted',
      'Se le bollette dell’anno in corso sono in un’altra cartella, scegli i PDF: Robin ne mette una copia nella cartella Da_smistare dell’appartamento e le legge. I file scelti restano dove sono e Robin non ricorda la cartella.',
    ),
    row,
  );
  return box;
}
