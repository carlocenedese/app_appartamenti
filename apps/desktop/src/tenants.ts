/**
 * «Inquilini» of an apartment (Figma 09, plan 40): the period, the takeovers to come and a row for
 * each tenant. A view over `tenantsView`: it formats and calls back, it computes nothing.
 */
import { formatEuro } from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { legendHeader } from './apartments';
import { select } from './bills';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { periodName } from './settlement';
import { routeHash } from './shell';
import type { RegistrationLine } from './registration-data';
import type { ActionOutcome, PeriodChoice } from './settlement-data';
import { DEPOSIT_PAPERS, DEPOSIT_SIGNS } from './rent';
import { pageToDo } from './tenants-data';
import type { DepositLine, DocumentGap, Situation, TenantLine, TenantsView } from './tenants-data';
import { tabInfo } from './info-tip';
import { button, day, el, monthOnly } from './view-util';

export type TenantsState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' | 'no-period' }
  | {
      kind: 'ready';
      view: TenantsView;
      periods: PeriodChoice[];
      /** For the link of each row to the page of its tenant (plan 42). */
      apartmentId: string;
      onPeriod: (label: string) => void;
      /** Drawn after a change of period: the focus goes back to the period. */
      focusPeriod?: boolean;
      /** «Aggiungi inquilino» (plan 69); absent: no button. */
      onAdd?: () => void;
      /** The registration of the contracts (plan 77): absent until the receipts are read. */
      registration?: RegistrationBox;
    };

export interface RegistrationBox {
  lines: RegistrationLine[];
  save: (
    contractId: string,
    registration: { code: string; date: ISODate },
  ) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

/** The sign and the word of each situation, in the order of the legend. */
const SITUATIONS: Record<Situation, Signed> = {
  normale: ['ok', 'Normale'],
  // In order, with something of its own (signs.ts): not the ring of what is awaited.
  cessionario: ['ok-soft', 'Cessionario'],
  arrivo: ['soon', 'In arrivo'],
  uscita: ['soon', 'In uscita'],
  uscito: ['dash', 'Uscito'],
};

const nbsp = (text: string): string => text.replace(/ /g, '\u00a0');
/** «ott 2025» for `2025-10`. */
const short = (m: YearMonth): string => `${monthOnly(m).slice(0, 3)} ${m.slice(0, 4)}`;
/** «31 dicembre», «1° gennaio». */
const dayName = (iso: string): string => {
  const n = Number(iso.slice(8, 10));
  return `${n === 1 ? '1°' : String(n)} ${monthOnly(iso.slice(0, 7))}`;
};

const GAPS: Record<DocumentGap, string> = {
  modulo: 'il modulo caparra',
  firmato: 'il modulo caparra firmato',
  contratto: 'il contratto',
  registrazione: 'la registrazione',
  restituzione: 'la restituzione firmata',
};
const DOCUMENT_SIGNS = {
  ok: ['ok', 'Documenti a posto'],
  unsigned: ['todo', 'Firma mancante'],
  partial: ['partial', 'Documenti incompleti'],
  none: ['dash', 'Cartella non creata o non leggibile'],
} as const satisfies Record<string, Signed>;

const PAID = DEPOSIT_SIGNS.versata;

/** R518 (answer 17): beside the name, the page of the tenant has things to do. */
export const PAGE_TODO: Signed = ['todo', 'Pagina da completare'];

function documentsSign(line: TenantLine): Signed {
  // A form without its signed copy is «Firma mancante» for any stay, not only one in course.
  const unsigned = line.unsigned === true || line.documents?.includes('firmato') === true;
  const gaps = (line.documents ?? [])
    .filter((g) => !(unsigned && g === 'firmato'))
    .map((g) =>
      g === 'modulo' && (line.situation === 'cessionario' || line.situation === 'arrivo')
        ? 'il modulo di subentro'
        : GAPS[g],
    );
  const missing = gaps.length === 0 ? '' : `manca ${gaps.join(', ')}`;
  if (unsigned) {
    return ['todo', `${DOCUMENT_SIGNS.unsigned[1]}${missing === '' ? '' : ` · ${missing}`}`];
  }
  if (line.documents === undefined) return DOCUMENT_SIGNS.none;
  return gaps.length === 0
    ? DOCUMENT_SIGNS.ok
    : ['partial', `${DOCUMENT_SIGNS.partial[1]}: ${missing}`];
}

const DEPOSIT_DETAIL: Record<
  Exclude<DepositLine['state'], 'non-impostata' | 'trattenuta' | 'versata' | 'diversa'>,
  string
> = {
  restituita: 'restituita',
  'da-restituire': 'da restituire',
  mancante: 'attesa, non versata',
};

function row(line: TenantLine, apartmentId: string): HTMLElement {
  const tr = el('tr');
  const who = el('th');
  who.scope = 'row';
  const face = el('span', 'avatar', ([...line.name.trim()][0] ?? '').toLocaleUpperCase('it'));
  face.setAttribute('aria-hidden', 'true');
  const text = el('span', 'tenant-name');
  // The whole row opens the page of the tenant (REGOLE: card cliccabili); the name is the link
  // for the keyboard. Not a link stretched over the row: the name column is sticky.
  const open = el('a', 'list-title-plain row-open', line.name);
  open.href = routeHash({
    page: 'appartamento',
    apartmentId,
    tab: 'inquilini',
    tenant: line.tenantId,
  });
  text.append(open);
  tr.classList.add('clickable');
  tr.addEventListener('click', (event) => {
    // The link itself, or a text being selected, is not a click on the row.
    if (event.target === open || getSelection()?.toString()) return;
    open.click();
  });
  if (line.room !== undefined) text.append(el('span', 'list-detail', line.room));
  const cell = el('span', 'tenant-cell');
  cell.append(face, text);
  if (pageToDo(line)) cell.append(signOf(PAGE_TODO));
  who.append(cell);
  const situation = el('td', 'state');
  // «—» for who has left (choice of user1, R429).
  const glyph = signOf(SITUATIONS[line.situation]);
  situation.append(glyph);
  const stay = el(
    'td',
    'date',
    line.stay.to === undefined
      ? `da ${short(line.stay.from)}`
      : `${short(line.stay.from)} – ${short(line.stay.to)}`,
  );
  const rent = el(
    'td',
    'num',
    `${nbsp(formatEuro(line.rent))} + ${nbsp(formatEuro(line.forfait))}`,
  );
  const deposit = el('td');
  const d = line.deposit;
  // To set: up to the person, as the Home counts it (R415).
  if (d.state === 'non-impostata') {
    // With its word beside it, the sign is not read twice.
    const todo = signOf(['todo', 'Caparra non impostata']);
    todo.setAttribute('aria-hidden', 'true');
    deposit.append(todo, el('span', 'list-detail', 'non impostata'));
  } else if (d.state === 'trattenuta') {
    // Nothing given back (#31, E6): «—» where the amount would be, not «da restituire».
    const dash = signOf(['dash', 'Caparra trattenuta']);
    dash.setAttribute('aria-hidden', 'true');
    deposit.append(dash, el('span', 'list-detail', 'trattenuta'));
  } else {
    const amount = el('span', 'list-title-plain', nbsp(formatEuro(d.amount)));
    // R548: a deposit paid has its sign before the amount, full with its documents in order (as
    // in «Affitti»).
    if (d.state === 'versata') amount.prepend(signOf(d.papers === true ? DEPOSIT_PAPERS : PAID));
    deposit.append(
      amount,
      el(
        'span',
        'list-detail',
        d.state === 'versata'
          ? `versata ${day(d.on)}`
          : d.state === 'diversa'
            ? `attesa ${nbsp(formatEuro(d.expected))}`
            : DEPOSIT_DETAIL[d.state],
      ),
    );
  }
  // The documents of the stay (plan 82): icon only, the missing ones said on hover; a form back
  // unsigned (plan 75) is the one up to the person.
  const documents = el('td', 'state documents');
  documents.append(signOf(documentsSign(line)));
  // A short count goes in the middle (REGOLE §4).
  const notes = el('td', 'state');
  if (line.notes === 0) notes.append(signOf(['dash', 'Nessuna nota']));
  else notes.textContent = `${String(line.notes)} ${line.notes === 1 ? 'nota' : 'note'}`;
  // A row that opens has its arrow at the end (REGOLE, tables).
  const go = el('td', 'action');
  const arrow = el('span', 'icon icon-chevron-right');
  arrow.setAttribute('aria-hidden', 'true');
  go.append(arrow);
  tr.append(who, situation, stay, rent, deposit, documents, notes, go);
  return tr;
}

/** «Registrazione del contratto»: one row per contract of the period (plan 77). */
function registrationCard(box: RegistrationBox): HTMLElement {
  const card = el('section', 'card tenants-registration');
  const title = el('h2', '', 'Registrazione del contratto');
  title.id = 'registrazione-contratto';
  card.setAttribute('aria-labelledby', title.id);
  const list = el('ul', 'registration-list');
  for (const line of box.lines) {
    const item = el('li');
    item.append(el('span', 'list-title-plain', line.months));
    const { registered, found } = line;
    if (registered?.code !== undefined) {
      const on = registered.date === undefined ? '' : ` il ${day(registered.date)}`;
      item.append(el('span', 'list-detail', `Registrato${on} · codice ${registered.code}`));
    } else if (found !== undefined) {
      item.append(
        el(
          'span',
          'list-detail',
          `Trovata la ricevuta ${found.file}: codice ${found.code}, registrato il ${day(found.date)}.`,
        ),
      );
      const keep = button('Salva nel contratto', () => {
        keep.disabled = true;
        const failed = (text: string): void => {
          box.toast(text);
          keep.disabled = false;
        };
        box.save(line.contractId, { code: found.code, date: found.date }).then(
          (out) => {
            if (!out.ok) return failed(out.text);
            box.toast(out.text);
            box.reload();
          },
          () => failed('Non è stato possibile salvare. Riprova tra poco.'),
        );
      });
      keep.className = 'btn btn-secondary btn-small';
      item.append(keep);
    } else {
      item.append(
        el(
          'span',
          'list-detail',
          "Registrazione: non ancora trovata. Metti la ricevuta dell'Agenzia delle Entrate nella cartella dell'anno, in Contratti.",
        ),
      );
    }
    list.append(item);
  }
  card.append(title, list);
  return card;
}

function table(view: TenantsView, period: string, apartmentId: string): HTMLElement {
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const head = el('tr');
  const open = el('th');
  open.scope = 'col';
  open.append(el('span', 'visually-hidden', 'Apri'));
  // Review M12: the mark beside the name is explained on its own column.
  const nameHead = legendHeader('Inquilino', 'tenants-name-legend', legendOf([PAGE_TODO]));
  nameHead.classList.remove('state');
  // Left-aligned as its cells, which hold the amount (review R548).
  const depositHead = legendHeader(
    'Caparra',
    'tenants-deposit-legend',
    legendOf([DEPOSIT_PAPERS, PAID]),
  );
  depositHead.classList.remove('state');
  head.append(
    nameHead,
    legendHeader('Situazione', 'tenants-legend', legendOf(Object.values(SITUATIONS))),
    th('Presenza'),
    th('Affitto + forfait', 'num'),
    depositHead,
    legendHeader('Documenti', 'tenants-documents-legend', [
      ...legendOf(Object.values(DOCUMENT_SIGNS)),
      // Not a sign: what changes for these two (spec §31).
      { sign: el('span'), word: 'Cessionario: il modulo è quello del subentro' },
      { sign: el('span'), word: 'Chi esce: anche la restituzione firmata' },
    ]),
    th('Note', 'state'),
    open,
  );
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  body.append(...view.rows.map((line) => row(line, apartmentId)));
  const node = el('table', 'table tenants-table');
  node.append(thead, body);
  // At 1024 the table scrolls sideways, as in Figma: the keyboard reaches it too.
  const wrap = el('div', 'table-wrap');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', `Inquilini, ${period}`);
  wrap.append(node);
  return wrap;
}

/**
 * Puts the box above the list already drawn, when the receipts arrive after it: nothing else is
 * drawn again, so focus and scroll stay. A page no longer shown, or not the list, is left alone.
 */
export function addRegistration(outlet: HTMLElement, box: RegistrationBox): void {
  const list = outlet.querySelector(
    ':scope > .settlement-bar ~ .table-wrap, :scope > .settlement-bar ~ p.muted',
  );
  if (!outlet.isConnected || list === null || box.lines.length === 0) return;
  outlet.querySelector('.tenants-registration')?.remove();
  list.before(registrationCard(box));
}

export function renderTenants(outlet: HTMLElement, state: TenantsState): void {
  outlet.classList.add('tenants');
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
  if (state.kind !== 'ready') {
    outlet.replaceChildren(
      el(
        'p',
        'muted',
        state.kind === 'missing'
          ? 'Questo appartamento non è nel gruppo.'
          : 'Questo appartamento non ha ancora un periodo: serve un contratto.',
      ),
    );
    return;
  }
  const { view, periods, onPeriod } = state;
  const choice = select(
    'Periodo',
    periods.map((p): [string, string] => [p.label, periodName(p)]),
    onPeriod,
  );
  const chosen = choice.querySelector('select');
  if (chosen !== null) chosen.value = view.label;
  const bar = el('div', 'settlement-bar');
  // The «i» of the tab before the period (R542).
  bar.append(
    tabInfo('Inquilini', 'tenants-info', [
      'Dati personali (documento, codice fiscale, residenza) restano nella parte riservata ai proprietari: non finiscono negli Excel né nei messaggi.',
    ]),
    choice,
  );
  if (state.onAdd !== undefined) {
    const add = button('Aggiungi inquilino', state.onAdd);
    add.className = 'btn btn-secondary btn-small';
    bar.append(add);
  }
  const current = periods.find((p) => p.label === view.label);
  const period = current === undefined ? view.label : periodName(current);
  const parts: HTMLElement[] = [bar];
  for (const h of view.handovers) {
    const box = el('section', 'banner banner-attention');
    const robin = el('span', 'robin-attention');
    robin.setAttribute('aria-hidden', 'true');
    const text = el('div', 'banner-text');
    text.append(
      el(
        'p',
        'banner-title',
        `${h.out} esce il ${dayName(h.lastDay)}: ${h.in} subentra dal ${dayName(`${h.month}-01`)}.`,
      ),
    );
    box.append(robin, text);
    parts.push(box);
  }
  if (state.registration !== undefined && state.registration.lines.length > 0) {
    parts.push(registrationCard(state.registration));
  }
  parts.push(
    view.rows.length === 0
      ? el('p', 'muted', `Nessun inquilino nel periodo ${period}.`)
      : table(view, period, state.apartmentId),
  );
  outlet.replaceChildren(...parts);
  if (state.focusPeriod === true) chosen?.focus();
}
