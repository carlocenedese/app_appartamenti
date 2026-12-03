/**
 * «Storico» of an apartment (Figma 12, plan 58): one row for each settlement period started, newest
 * first, with the same figures of its page «Conguaglio». It formats, it computes nothing.
 */
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { legendHeader } from './apartments';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { periodName } from './settlement';
import type {
  PeriodChoice,
  SettlementData,
  SettlementStep,
  SettlementView,
} from './settlement-data';
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { day, el, monthName } from './view-util';

/** `view` absent: the core cannot compute that period now. */
export interface HistoryRow {
  period: PeriodChoice;
  view?: SettlementView;
}

export type HistoryData =
  | { status: 'loaded'; rows: HistoryRow[] }
  | { status: Exclude<SettlementData['status'], 'loaded' | 'period-refused'> };

/** Reads every period started by `today`, newest first, as «Conguaglio» reads one. */
export async function loadHistory(
  read: (label?: string) => Promise<SettlementData>,
  today: string,
): Promise<HistoryData> {
  const first = await read();
  if (first.status !== 'loaded' && first.status !== 'period-refused') {
    return { status: first.status };
  }
  const rows: HistoryRow[] = [];
  for (const period of [...first.periods].reverse()) {
    if (period.from > today.slice(0, 7)) continue;
    const data = await read(period.label);
    if (data.status === 'loaded') rows.push({ period, view: data.view });
    else if (data.status === 'period-refused' || data.status === 'not-computable') {
      rows.push({ period });
    } else return { status: data.status };
  }
  return { status: 'loaded', rows };
}

export type HistoryState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  /** No settlement can be read: the contracts or the tenants are to look at. */
  | { kind: 'not-computable' }
  | { kind: 'ready'; apartmentId: string; rows: readonly HistoryRow[] };

const STEPS: Record<SettlementStep['state'], Signed> = {
  settled: ['ok', 'Saldato da tutti'],
  sent: ['partial', 'Inviato, saldi da ricevere o da rendere'],
  closed: ['todo', 'Chiuso, da inviare'],
  provisional: ['soon', 'Provvisorio'],
};
const UNKNOWN: Signed = ['dash', 'Non si può calcolare ora'];

const stepText = (view: SettlementView): string => {
  const { step } = view;
  if (step.state === 'provisional') {
    return step.reopenedOn === undefined ? 'provvisorio' : `riaperto il ${day(step.reopenedOn)}`;
  }
  const settled = `saldati ${String(step.settled)} di ${String(view.rows.length)}`;
  return step.sentOn === undefined
    ? `chiuso il ${day(step.closedOn)}, ${settled}`
    : `inviato il ${day(step.sentOn)}, ${settled}`;
};

const money = (amount: Cents): HTMLElement =>
  el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));

function table(apartmentId: string, rows: readonly HistoryRow[]): HTMLElement {
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const headRow = el('tr');
  headRow.append(
    th('Periodo'),
    legendHeader('Stato', 'history-legend', legendOf([...Object.values(STEPS), UNKNOWN])),
    th('Inquilini', 'num'),
    th('Costi', 'num'),
    th('Forfait', 'num'),
    th('Conguaglio', 'num'),
  );
  const thead = el('thead');
  thead.append(headRow);
  const body = el('tbody');
  for (const { period, view } of rows) {
    const tr = el('tr');
    const which = el('th');
    which.scope = 'row';
    const link = el('a', 'row-link', periodName(period));
    link.href = routeHash({
      page: 'appartamento',
      apartmentId,
      tab: 'conguaglio',
      period: period.label,
    });
    which.append(
      link,
      el('span', 'list-detail', `da ${monthName(period.from)} a ${monthName(period.to)}`),
      el('span', 'list-detail', view === undefined ? 'non si può calcolare ora' : stepText(view)),
    );
    const state = el('td', 'state');
    state.append(signOf(view === undefined ? UNKNOWN : STEPS[view.step.state]));
    const num = (node: HTMLElement | string): HTMLElement => {
      const td = el('td', 'num');
      td.append(node);
      return td;
    };
    tr.append(
      which,
      state,
      num(view === undefined ? '—' : String(view.rows.length)),
      num(view === undefined ? '—' : money(view.costs)),
      num(view === undefined ? '—' : money(view.forfait)),
      num(view === undefined ? '—' : money(view.difference)),
    );
    body.append(tr);
  }
  const node = el('table', 'table apartments-table history-table');
  const caption = el('caption', 'visually-hidden', 'Periodi di conguaglio');
  node.append(caption, thead, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(node);
  return wrap;
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderHistory(outlet: HTMLElement, state: HistoryState): void {
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(status, placeholder('placeholder-table'));
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
    return;
  }
  if (state.kind === 'not-computable') {
    outlet.replaceChildren(
      el('p', 'muted', 'I conguagli non si possono calcolare: controlla contratti e inquilini.'),
    );
    return;
  }
  if (state.rows.length === 0) {
    outlet.replaceChildren(el('p', 'muted', 'Non c’è ancora un periodo di conguaglio cominciato.'));
    return;
  }
  const note = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  note.append(
    glyph,
    'Gli importi sono quelli della scheda Conguaglio. Affitti incassati e spese della proprietà per annualità non ci sono ancora.',
  );
  outlet.replaceChildren(table(state.apartmentId, state.rows), note);
}
