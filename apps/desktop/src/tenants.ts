/**
 * «Inquilini» of an apartment (Figma 09, plan 40): the period, the takeovers to come and a row for
 * each tenant. A view over `tenantsView`: it formats and calls back, it computes nothing.
 */
import { formatEuro } from '@bollette/core';
import type { YearMonth } from '@bollette/core';
import { legendHeader } from './apartments';
import { select } from './bills';
import { dash, failure, mark, placeholder } from './home';
import type { HomeState } from './home';
import { periodName } from './settlement';
import type { PeriodChoice } from './settlement-data';
import type { DepositLine, Situation, TenantLine, TenantsView } from './tenants-data';
import { day, el, monthOnly } from './view-util';

export type TenantsState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' | 'no-period' }
  | {
      kind: 'ready';
      view: TenantsView;
      periods: PeriodChoice[];
      onPeriod: (label: string) => void;
      /** Drawn after a change of period: the focus goes back to the period. */
      focusPeriod?: boolean;
    };

/** The sign and the word of each situation, in the order of the legend. */
const SITUATIONS: Record<Situation, [string, string]> = {
  normale: ['ok', 'Normale'],
  cessionario: ['soon', 'Cessionario'],
  uscita: ['todo', 'In uscita'],
  uscito: ['dash', 'Uscito'],
};

/** A dash that says its word on hover too, as the signs do. */
const named = (word: string): HTMLElement => {
  const node = dash(word);
  node.title = word;
  return node;
};

/** The sign of a situation: «—» for who has left (choice of user1, R429). */
const sign = (kind: string, word: string): HTMLElement =>
  kind === 'dash' ? dash(word) : mark(kind, word);

const nbsp = (text: string): string => text.replace(/ /g, '\u00a0');
/** «ott 2025» for `2025-10`. */
const short = (m: YearMonth): string => `${monthOnly(m).slice(0, 3)} ${m.slice(0, 4)}`;
/** «31 dicembre», «1° gennaio». */
const dayName = (iso: string): string => {
  const n = Number(iso.slice(8, 10));
  return `${n === 1 ? '1°' : String(n)} ${monthOnly(iso.slice(0, 7))}`;
};

const DEPOSIT_DETAIL: Record<
  Exclude<DepositLine['state'], 'non-impostata' | 'versata' | 'diversa'>,
  string
> = {
  restituita: 'restituita',
  'da-restituire': 'da restituire',
  mancante: 'attesa, non versata',
};

function row(line: TenantLine): HTMLElement {
  const tr = el('tr');
  const who = el('th');
  who.scope = 'row';
  const face = el('span', 'avatar', ([...line.name.trim()][0] ?? '').toLocaleUpperCase('it'));
  face.setAttribute('aria-hidden', 'true');
  const text = el('span', 'tenant-name');
  text.append(el('span', 'list-title-plain', line.name));
  if (line.room !== undefined) text.append(el('span', 'list-detail', line.room));
  const cell = el('span', 'tenant-cell');
  cell.append(face, text);
  who.append(cell);
  const situation = el('td', 'state');
  const [kind, word] = SITUATIONS[line.situation];
  const glyph = sign(kind, word);
  glyph.title = word;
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
  if (d.state === 'non-impostata') deposit.append(named('Caparra non impostata'));
  else {
    deposit.append(
      el('span', 'list-title-plain', nbsp(formatEuro(d.amount))),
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
  // A short count goes in the middle (REGOLE §4).
  const notes = el('td', 'state');
  if (line.notes === 0) notes.append(named('Nessuna nota'));
  else notes.textContent = `${String(line.notes)} ${line.notes === 1 ? 'nota' : 'note'}`;
  tr.append(who, situation, stay, rent, deposit, notes);
  return tr;
}

function table(view: TenantsView, period: string): HTMLElement {
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  const head = el('tr');
  head.append(
    th('Inquilino'),
    legendHeader(
      'Situazione',
      'tenants-legend',
      Object.values(SITUATIONS).map(([kind, word]) => ({ sign: sign(kind, word), word })),
    ),
    th('Presenza'),
    th('Affitto + forfait', 'num'),
    th('Caparra'),
    th('Note', 'state'),
  );
  const thead = el('thead');
  thead.append(head);
  const body = el('tbody');
  body.append(...view.rows.map(row));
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
  bar.append(choice);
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
  parts.push(
    view.rows.length === 0
      ? el('p', 'muted', `Nessun inquilino nel periodo ${period}.`)
      : table(view, period),
  );
  const foot = el('p', 'page-note');
  const glyph = el('span', 'icon icon-info');
  glyph.setAttribute('aria-hidden', 'true');
  foot.append(
    glyph,
    'Dati personali (documento, codice fiscale, residenza) restano nella parte riservata ai proprietari: non finiscono negli Excel né nei messaggi.',
  );
  parts.push(foot);
  outlet.replaceChildren(...parts);
  if (state.focusPeriod === true) chosen?.focus();
}
