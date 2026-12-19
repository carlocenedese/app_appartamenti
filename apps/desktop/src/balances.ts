/**
 * «Saldo tra conti» (Figma 16, plan 46): a card for each pair of apartments, who owes whom and
 * the items behind it. A view over `balancesView`: it formats, the amounts are the core's. A
 * repayment is recorded by hand in the house panel of «Scadenze e pagamenti» (payables.ts).
 */
import { formatEuro } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { SAME_ACCOUNT } from './balances-data';
import type { BalanceAccount, BalanceCard, BalanceLine, RepaymentFields } from './balances-data';
import type { FiledDocument } from './open-file';
import { categoryTile, voci } from './bills';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { amountField, dateField, formPanel, selectField } from './payables';
import type { ActionOutcome } from './settlement-data';
import { withInfo } from './info-tip';
import { button, day, el, robinBox } from './view-util';

export interface BalanceActions {
  repay: (fields: RepaymentFields) => Promise<ActionOutcome>;
  /** «Documento»: opens the PDF of a bill with the system app (plan 79, inside the app only). */
  open?: (document: FiledDocument) => void;
  toast: (text: string) => void;
  /** Reads the page again after a write. */
  reload: () => void;
}

type Ready = {
  kind: 'ready';
  cards: readonly BalanceCard[];
  accounts: readonly BalanceAccount[];
  pending: number;
  today: ISODate;
  actions: BalanceActions;
  /** After a write: the keyboard goes back to the title of the page. */
  focusTitle?: boolean;
};
export type BalancesState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

/** #47: the lines of an open balance are the ones after the last «pareggio». */
const shown = ({ lines, evenOn }: BalanceCard): BalanceLine[] =>
  evenOn === undefined ? lines : lines.filter((l) => l.date > evenOn);

/** Under the names of a pair: what is behind its balance. */
export function cardDetail(card: BalanceCard): string {
  const n = card.amount > 0 ? shown(card).length : card.lines.length;
  if (card.amount > 0) {
    return card.oneWay
      ? `${voci(n)} ${n === 1 ? 'pagata' : 'pagate'} dal conto di ${card.creditor}`
      : `${voci(n)} tra i due conti`;
  }
  if (card.last !== undefined) {
    const what = card.last.manual ? 'ultima restituzione' : 'ultimo giroconto';
    return `${what} ${formatEuro(card.last.amount)} il ${day(card.last.date)}`;
  }
  return n === 0 ? 'nessuna spesa in comune' : 'le voci si compensano';
}

function cardOf(card: BalanceCard, openDocument?: (document: FiledDocument) => void): HTMLElement {
  const box = el('section', 'card balance-card');
  const head = el('div', 'balance-head');
  const text = el('div', 'balance-text');
  const open = card.amount > 0;
  text.append(
    el(
      'h2',
      'balance-title',
      open ? `${card.debtor} deve a ${card.creditor}` : `${card.creditor} · ${card.debtor}`,
    ),
    el('p', 'list-detail', cardDetail(card)),
  );
  // Decoration here: every card has the same tile, and the title says what the card is.
  const tile = categoryTile('Conti', 'bank');
  tile.setAttribute('aria-hidden', 'true');
  head.append(
    tile,
    text,
    // The colour says it again: the title already tells whether someone owes (REGOLE §5).
    el('span', `balance-amount ${open ? 'open' : 'settled'}`, formatEuro(card.amount)),
  );
  box.append(head);
  // At zero nothing is owed: the items behind it are not listed (Figma 16).
  if (!open) return box;
  if (card.evenOn !== undefined) {
    box.append(el('p', 'list-detail balance-since', `Voci dal pareggio del ${day(card.evenOn)}`));
  }
  const list = el('ul', 'balance-lines');
  for (const line of shown(card)) {
    const row = el('li', 'balance-line');
    const what = el('span', 'balance-what');
    what.append(el('span', 'list-title-plain', line.title));
    if (line.note !== undefined) what.append(el('span', 'list-detail', line.note));
    const { document } = line;
    if (document !== undefined && openDocument !== undefined) {
      const show = button('Documento', () => openDocument(document));
      show.className = 'btn-link';
      show.setAttribute('aria-label', `Documento: ${line.title}`);
      what.append(show);
    }
    row.append(
      el('span', 'balance-date', day(line.date)),
      what,
      el('span', line.amount < 0 ? 'amount negative' : 'amount', formatEuro(line.amount)),
    );
    list.append(row);
  }
  box.append(list);
  return box;
}

/** «Registra restituzione»: from the account of who gives back to the one of who waits. */
function repayPanel(state: Ready, onClose: () => void): HTMLElement {
  const { accounts } = state;
  const flatOf = (accountId: string): string | undefined =>
    accounts.find((a) => a.id === accountId)?.apartmentId;
  const first = (apartmentId: string | undefined): string | undefined =>
    accounts.find((a) => a.apartmentId === apartmentId)?.id;
  // Open on the first pair with a balance and an account on each side (an apartment may have
  // none here); else on two accounts of different apartments.
  const owed = state.cards.find(
    (c) => c.amount > 0 && first(c.debtorId) !== undefined && first(c.creditorId) !== undefined,
  );
  const fromId = first(owed?.debtorId) ?? accounts[0]?.id ?? '';
  const toId =
    first(owed?.creditorId) ?? accounts.find((a) => a.apartmentId !== flatOf(fromId))?.id ?? '';
  const options = accounts.map((a) => [a.id, a.name] as const);
  const from = selectField('restituzione-da', 'Dal conto', options, fromId, {
    required: true,
    help: 'Il conto di chi restituisce.',
  });
  const to = selectField('restituzione-a', 'Al conto', options, toId, {
    required: true,
    help: 'Il conto che aveva pagato.',
  });
  /** Two accounts of one apartment would be recorded and change no balance. */
  const pair = (): boolean =>
    to.say(
      from.node.value === to.node.value
        ? SAME_ACCOUNT
        : flatOf(from.node.value) === flatOf(to.node.value)
          ? 'I due conti sono dello stesso appartamento: nessun saldo cambierebbe.'
          : '',
    );
  from.node.addEventListener('change', pair);
  to.node.addEventListener('change', pair);
  const amount = amountField('restituzione-importo', true);
  const on = dateField('restituzione-data', 'Data', day(state.today), state.today);
  return formPanel({
    title: 'Registra restituzione',
    // Only the warning against counting it twice stays in sight (R542).
    intro:
      'Un giroconto letto da un estratto si conferma in Da rivedere: registrato anche qui conterebbe due volte.',
    about: [
      'Per una restituzione che non passa da un estratto conto: dal conto di chi deve riduce subito il saldo. Va nel registro delle modifiche: si annulla da Cronologia.',
    ],
    fields: [from.wrap, to.wrap, amount.wrap, on.wrap],
    submit: 'Registra restituzione',
    run: () => {
      // Every field is read: each says what is wrong with it.
      const [distinct, cents, date] = [pair(), amount.read(), on.read()];
      if (!distinct || cents === null || cents === undefined || date === null) return undefined;
      return state.actions.repay({
        fromAccountId: from.node.value,
        toAccountId: to.node.value,
        amount: cents,
        date,
      });
    },
    actions: state.actions,
    onClose,
  });
}

/** Draws the page into `outlet`, replacing what was there. */
export function renderBalances(outlet: HTMLElement, state: BalancesState): void {
  outlet.classList.add('balances');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  const heading = el('h1', '', 'Saldo tra conti');
  heading.tabIndex = -1;
  text.append(
    withInfo(heading, 'saldo-info', [
      'Quando un conto paga una spesa di un altro appartamento, qui vedi quanto deve tornare e da quali voci nasce.',
      'Il saldo conta le spese abbinate o riconosciute negli estratti conto, i giroconti registrati come restituzione (confermati in Da rivedere, o riconosciuti poi da Robin) e le restituzioni registrate qui.',
    ]),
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
  // The panel, above the cards; closing it gives the keyboard back to the button.
  const slot = el('div', 'payables-slot');
  // A repayment goes between two apartments: with the accounts of one there is none to record.
  if (new Set(state.accounts.map((a) => a.apartmentId)).size > 1) {
    const repay = el('button', 'btn btn-primary', 'Registra restituzione');
    repay.type = 'button';
    repay.addEventListener('click', () => {
      const panel = repayPanel(state, () => {
        slot.replaceChildren();
        repay.focus();
      });
      slot.replaceChildren(panel);
      panel.querySelector<HTMLElement>('h2')?.focus();
    });
    head.append(repay);
  }
  const parts: HTMLElement[] = [];
  if (state.pending > 0) {
    // A balance at zero with an F24 still to split behind it would read as settled.
    const pending = el('p', 'page-note balance-pending');
    const glyph = el('span', 'icon icon-info');
    glyph.setAttribute('aria-hidden', 'true');
    pending.append(glyph, `${voci(state.pending)} ancora da chiarire: il saldo può cambiare.`);
    parts.push(pending);
  }
  if (state.cards.length === 0) {
    // Nothing to compare: Robin confused, in the colours of the logo (R573).
    parts.push(
      robinBox(
        'confused',
        el('p', 'muted', 'Servono almeno due appartamenti per avere un saldo tra conti.'),
      ),
    );
  } else {
    parts.push(...state.cards.map((c) => cardOf(c, state.actions.open)));
  }
  outlet.replaceChildren(head, slot, ...parts);
  if (state.focusTitle === true) heading.focus();
}
