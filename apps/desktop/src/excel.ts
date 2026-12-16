/** «Excel» of an apartment (Figma 13, plan 62): one card for the tenants' file, one for the owners'. */
import { EXCEL_SHEETS } from '@bollette/core';
import { select } from './bills';
import type { ExcelFile, ExcelView } from './excel-data';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { periodName } from './settlement';
import type { ActionOutcome } from './settlement-data';
import { signOf } from './signs';
import { infoTip, tabInfo } from './info-tip';
import { el } from './view-util';

export interface ExcelActions {
  write: (owners: boolean) => Promise<ActionOutcome>;
  /** Opens a file that is there with the system app (plan 79, inside the app only). */
  open?: (path: string) => void;
  period: (label: string) => void;
  toast: (text: string) => void;
  reload: () => void;
}

export type ExcelState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' | 'no-period' | 'not-computable' }
  | { kind: 'ready'; view: ExcelView; actions: ExcelActions; focusPeriod?: boolean };

const NOTHING = {
  missing: 'Questo appartamento non è nel gruppo.',
  'no-period': 'Non c’è ancora un periodo: serve un contratto di questo appartamento.',
  'not-computable': 'I periodi non si possono leggere: controlla i contratti e gli inquilini.',
} as const;
const AGAIN = 'Non è stato possibile creare l’Excel. Riprova.';

function card(file: ExcelFile, actions: ExcelActions, busy: (on: boolean) => void): HTMLElement {
  const { owners } = file;
  const box = el('section', 'card excel-card');
  const title = el('h3', '', owners ? 'File riservato ai proprietari' : 'Excel per gli inquilini');
  title.id = owners ? 'excel-proprietari' : 'excel-inquilini';
  box.setAttribute('aria-labelledby', title.id);
  const state = el('p', 'excel-state');
  const word = file.exists ? 'Creato' : 'Non ancora creato';
  const said = el('span', '', word);
  // The sign says it already.
  said.setAttribute('aria-hidden', 'true');
  state.append(signOf([file.exists ? 'ok' : 'dash', word]), said);
  const create = el(
    'button',
    'btn btn-secondary excel-create',
    file.exists ? 'Crea di nuovo' : 'Crea',
  );
  create.type = 'button';
  create.setAttribute('aria-describedby', title.id);
  create.addEventListener('click', () => {
    busy(true);
    actions.write(owners).then(
      (outcome) => {
        actions.toast(outcome.text);
        // Also after a refusal: the file may be there by now, whole or not.
        actions.reload();
      },
      () => {
        actions.toast(AGAIN);
        busy(false);
      },
    );
  });
  // The file name in sight; its folder in the «i» beside it (16 Dec 2026).
  const cut = file.path.lastIndexOf('/');
  const name = file.path.slice(cut + 1);
  const where = el('p', 'list-detail excel-path', name);
  if (cut > 0) {
    where.append(infoTip(`Cartella di ${name}`, `${title.id}-cartella`, [file.path.slice(0, cut)]));
  }
  box.append(
    title,
    where,
    el(
      'p',
      'list-detail',
      owners
        ? 'In Riservato_proprietari: mai agli inquilini.'
        : `Fogli: ${EXCEL_SHEETS.join(', ')}.`,
    ),
    state,
    create,
  );
  const { open } = actions;
  if (file.exists && open !== undefined) {
    const apri = el('button', 'btn btn-secondary', 'Apri');
    apri.type = 'button';
    apri.setAttribute('aria-describedby', title.id);
    apri.addEventListener('click', () => open(file.path));
    box.append(apri);
  }
  if (file.exists) {
    box.append(
      el('p', 'list-detail', 'Rifacendolo, Robin tiene quello di prima in _app/excel_versioni.'),
    );
  }
  return box;
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderExcel(outlet: HTMLElement, state: ExcelState): void {
  outlet.classList.add('excel');
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(status, placeholder('placeholder-card'));
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
    return;
  }
  if (state.kind !== 'ready') {
    outlet.replaceChildren(el('p', 'muted', NOTHING[state.kind]));
    return;
  }
  const { view, actions } = state;
  const bar = el('div', 'condo-bar');
  const pill = select(
    'Periodo',
    view.periods.map((p): [string, string] => [p.label, periodName(p)]),
    actions.period,
  );
  const node = pill.querySelector('select');
  if (node !== null) node.value = view.label;
  // The «i» of the tab before the period (R542).
  bar.append(
    tabInfo('Excel', 'excel-info', [
      'Due file per periodo: uno per gli inquilini, uno riservato ai proprietari.',
      'Le correzioni si fanno in Robin: quello che si cambia a mano nell’Excel Robin non lo legge.',
    ]),
    pill,
  );
  const cards = el('div', 'condo-cards');
  // One file at a time.
  const busy = (on: boolean): void => {
    for (const b of cards.querySelectorAll<HTMLButtonElement>('button.excel-create')) {
      b.disabled = on;
    }
  };
  cards.append(...view.files.map((file) => card(file, actions, busy)));
  outlet.replaceChildren(bar, cards);
  if (state.focusPeriod === true) node?.focus();
}
