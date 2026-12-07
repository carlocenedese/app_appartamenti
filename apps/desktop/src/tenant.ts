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
import { firstName, toWhom } from './settlement-data';
import type { ActionOutcome } from './settlement-data';
import { rentFolderField } from './rent-folder';
import type { RentFolderActions } from './rent-folder';
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { takeoverCards } from './takeover';
import type { TakeoverActions } from './takeover';
import type { TakeoverData } from './takeover-data';
import { correctionPanel, openIn, registerButton } from './payment-panel';
import type { PaymentsInput } from './payment-panel';
import type { MonthTile, SettlementLine, TenantPage } from './tenant-data';
import { button, day, el, monthName, monthOnly } from './view-util';

/** `apartment`: for the way back while the page is not there yet. */
export type TenantState =
  | { kind: 'loading'; apartment?: { id: string; name: string } }
  | (Extract<HomeState, { kind: 'error' }> & { apartment?: { id: string; name: string } })
  | { kind: 'missing'; apartmentId: string }
  | {
      kind: 'ready';
      page: TenantPage;
      /** The rents to record and correct; absent with the fixed invented data. */
      payments?: PaymentsInput;
      /** The deposit and the takeover to record; absent with the fixed invented data. */
      takeover?: { data: TakeoverData; actions: TakeoverActions };
      /** «Modifica» (plan 72); absent: no button, as without a folder to write to. */
      onEdit?: () => void;
      /** The folder of the latest stay and its form (plan 73); absent without a folder to write to. */
      folder?: FolderActions;
    };

export interface FolderActions {
  /** Absent: Robin has not made it yet. */
  path?: string;
  make: () => Promise<ActionOutcome>;
  /** Opens «Moduli» with the form of the deposit for this stay. */
  prepare: () => void;
  toast: (text: string) => void;
  reload: () => void;
  /** The latest form of the deposit in the folder (plan 73b). */
  formFile?: string;
  /** A signed PDF found in the folder: no checkbox then. */
  signedFile?: string;
  /** «Firmato ricevuto» ticked by hand. */
  signedOn?: string;
  /** Ticks or takes away «Firmato ricevuto»; absent: no checkbox. */
  markSigned?: (on: boolean) => Promise<ActionOutcome>;
  /** Where the owners keep the rents of the apartment (plan 74). */
  rent?: RentFolderActions;
}

/** «Cartella e moduli»: where the documents of the stay go, and the form of the deposit. */
function folderCard(folder: FolderActions): HTMLElement {
  const box = el('section', 'card tenant-folder');
  const title = el('h2', '', 'Cartella e moduli');
  title.id = 'cartella-inquilino';
  box.setAttribute('aria-labelledby', title.id);
  box.append(title);
  if (folder.path === undefined && folder.rent !== undefined && folder.rent.current === undefined) {
    // Before any folder: where the owners keep the rents of this apartment (plan 74).
    box.append(
      el('p', '', 'Dove tieni gli affitti di questo appartamento?'),
      rentFolderField(folder.rent),
    );
    return box;
  }
  if (folder.path === undefined) {
    box.append(el('p', 'muted', 'Robin non ha ancora creato la cartella di questa presenza.'));
    const make = button('Crea la cartella', () => {
      make.disabled = true;
      folder.make().then(
        (out) => {
          folder.toast(out.text);
          if (out.ok) folder.reload();
          else make.disabled = false;
        },
        () => {
          folder.toast('Non è stato possibile creare la cartella. Riprova tra poco.');
          make.disabled = false;
        },
      );
    });
    make.className = 'btn btn-secondary';
    box.append(make);
  } else {
    const where = el('p', 'muted', 'I documenti vanno in ');
    where.append(el('code', '', folder.path), '.');
    const prepare = button('Prepara il modulo caparra', folder.prepare);
    prepare.className = 'btn btn-secondary';
    box.append(where, documentsList(folder), prepare);
  }
  if (folder.rent !== undefined) box.append(rentFolderField(folder.rent));
  return box;
}

/** What the stay needs signed: the form of the deposit, then the same form back signed (R495). */
function documentsList(folder: FolderActions): HTMLElement {
  const wrap = el('div', 'tenant-docs');
  const list = el('ul');
  const form = el('li', '', 'Modulo caparra: ');
  form.append(folder.formFile === undefined ? 'da preparare' : el('code', '', folder.formFile));
  const signed = el('li', '', 'Modulo firmato: ');
  signed.append(
    folder.signedFile !== undefined
      ? el('code', '', folder.signedFile)
      : folder.signedOn === undefined
        ? 'manca'
        : `ricevuto il ${day(folder.signedOn)}`,
  );
  list.append(form, signed);
  wrap.append(list);
  // A signed PDF in the folder settles it: the checkbox is for a paper or a file named otherwise.
  const { markSigned } = folder;
  if (folder.signedFile === undefined && markSigned !== undefined) {
    const label = el('label', 'tenant-docs-check');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = folder.signedOn !== undefined;
    // Not disabled while saving, so the focus stays on it for a keyboard user.
    let busy = false;
    box.addEventListener('change', () => {
      if (busy) {
        box.checked = !box.checked;
        return;
      }
      busy = true;
      const back = (): void => {
        box.checked = !box.checked;
        busy = false;
      };
      markSigned(box.checked).then(
        (out) => {
          folder.toast(out.text);
          if (out.ok) folder.reload();
          else back();
        },
        () => {
          folder.toast('Non è stato possibile salvare. Riprova tra poco.');
          back();
        },
      );
    });
    label.append(box, ' Firmato ricevuto');
    wrap.append(label);
  }
  return wrap;
}

const PROVISIONAL: Signed = ['soon', 'Provvisorio'];
const AFTER = "Dopo l'uscita";
const ABSENT = 'Non presente';
const nbsp = (text: string): string => text.replace(/ /g, '\u00a0');

const money = (amount: Cents, className = 'amount'): HTMLElement =>
  el('span', amount < 0 ? `${className} negative` : className, formatEuro(amount));
/** «05/10» for `2026-10-05`. */
const dayMonth = (iso: string): string => day(iso).slice(0, 5);

function crumbs(apartmentId: string, apartmentName: string, name?: string): HTMLElement {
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
  const up = step('Inquilini', routeHash({ page: 'appartamento', apartmentId, tab: 'inquilini' }));
  // Without the name (the page is not read yet) «Inquilini» is the last step: no arrow after it.
  if (name === undefined) up.nextElementSibling?.remove();
  else {
    const here = el('span', '', name);
    here.setAttribute('aria-current', 'page');
    nav.append(here);
  }
  return nav;
}

function head(page: TenantPage, onEdit?: () => void): HTMLElement {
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
        `affitto ${nbsp(formatEuro(page.rent))} + forfait ${nbsp(formatEuro(page.forfait))}`,
      ]
        .filter((part) => part !== undefined)
        .join(' · '),
    ),
  );
  box.append(face, text);
  if (onEdit !== undefined) {
    // As «Modifica» of an apartment (R479): the pencil before the word, at the end of the head.
    const edit = button('Modifica', onEdit);
    edit.className = 'btn btn-secondary btn-small apartment-edit';
    edit.setAttribute('aria-label', `Modifica ${page.name}`);
    const pencil = el('span', 'icon icon-pencil');
    pencil.setAttribute('aria-hidden', 'true');
    edit.prepend(pencil);
    box.append(edit);
  }
  return box;
}

/** `open`: the month has rents to correct. */
function tile(t: MonthTile, open?: (from: HTMLElement) => void): HTMLElement {
  const item = el('li');
  const li = el(open === undefined ? 'div' : 'button', `month-tile month-${t.state}`);
  if (open !== undefined) {
    li.setAttribute('type', 'button');
    li.addEventListener('click', () => open(li));
    const said = t.state === 'after' || t.state === 'absent' ? undefined : MONTH_SIGNS[t.state];
    li.setAttribute(
      'aria-label',
      `${monthName(t.month)}${said === undefined ? '' : `, ${said[1]}`}${t.paidOn === undefined ? '' : `, ${day(t.paidOn)}`}: correggi`,
    );
  }
  li.append(el('span', 'month-name', monthOnly(t.month).slice(0, 3)));
  const known = t.state === 'after' || t.state === 'absent' ? undefined : MONTH_SIGNS[t.state];
  // Not due yet, before or after the stay: nothing to mark, as in «Affitti» (signs.ts).
  li.append(
    signOf(
      known ?? ['dash', t.state === 'not-due' ? NOT_DUE : t.state === 'after' ? AFTER : ABSENT],
    ),
  );
  // The first name only, as «Mesi di …»: a whole name does not fit a tile.
  const detail = t.paidOn !== undefined ? dayMonth(t.paidOn) : (t.successor?.split(' ')[0] ?? '');
  const under = el('span', 'month-detail', detail);
  // Whole on hover.
  if (t.successor !== undefined) under.title = t.successor;
  li.append(under);
  item.append(li);
  return item;
}

/** The rents of a month: the one to correct, or which of them. */
function monthPanel(
  input: PaymentsInput,
  list: PaymentsInput['payments'],
  slot: HTMLElement,
  from: HTMLElement,
): void {
  const [only] = list;
  if (only !== undefined && list.length === 1) {
    openIn(slot, from, (close) => correctionPanel(input, only, close));
    return;
  }
  openIn(slot, from, () => {
    const box = el('section', 'card settle-panel');
    const title = el('h2', '', 'Quale pagamento?');
    title.tabIndex = -1;
    title.id = 'quale-pagamento';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', title.id);
    const shut = (): void => {
      slot.replaceChildren();
      from.focus();
    };
    box.append(title);
    for (const p of list) {
      const pick = button(`Correggi ${formatEuro(p.amount)} del ${day(p.date)}`, () =>
        openIn(slot, from, (close) => correctionPanel(input, p, close)),
      );
      pick.className = 'btn btn-outline';
      box.append(pick);
    }
    const cancel = button('Annulla', shut);
    cancel.className = 'btn btn-secondary';
    box.append(cancel);
    box.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') shut();
    });
    return box;
  });
}

function months(page: TenantPage, payments?: PaymentsInput): HTMLElement {
  const slot = el('div', 'payables-slot');
  const card = el('section', 'card tenant-months');
  const title = el('h2', '', `Mesi di ${firstName(page.name)}`);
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
    list.append(
      ...year.months.map((t) => {
        const own =
          payments?.payments.filter((p) => p.tenantId === page.tenantId && p.month === t.month) ??
          [];
        return payments === undefined || own.length === 0
          ? tile(t)
          : tile(t, (from) => monthPanel(payments, own, slot, from));
      }),
    );
    row.append(label, list);
    card.append(row);
  }
  // The signs have no word beside them here: their legend, as under the grid of «Affitti».
  const legend = el('ul', 'rent-legend');
  legend.setAttribute('aria-label', 'Legenda');
  for (const { sign, word } of legendOf([
    ...Object.values(MONTH_SIGNS),
    ['dash', NOT_DUE],
    ['dash', AFTER],
    ['dash', ABSENT],
  ])) {
    const item = el('li');
    sign.setAttribute('aria-hidden', 'true');
    item.append(sign, word);
    legend.append(item);
  }
  card.append(legend);
  if (payments !== undefined) {
    const mine = payments.payers.some((p) => p.id === page.tenantId) ? page.tenantId : '';
    const way = registerButton(payments, mine);
    const actions = el('div');
    actions.append(way.open);
    card.append(
      el('p', 'field-help', 'Clicca un mese con un pagamento per correggerlo.'),
      actions,
      way.slot,
    );
  }
  card.append(slot);
  return card;
}

/** «inviato il 15/10/2026», «chiuso il …», «calcolo provvisorio». */
const stepText = (step: SettlementLine['step']): string =>
  step.state === 'provisional'
    ? 'calcolo provvisorio'
    : step.state === 'sent' && step.sentOn !== undefined
      ? `inviato il ${day(step.sentOn)}`
      : step.state === 'settled'
        ? 'saldato da tutti'
        : `chiuso il ${day(step.closedOn)}`;

function settlements(page: TenantPage): HTMLElement[] {
  if (page.settlements.length === 0 && page.uncomputed.length === 0) return [];
  const to = (label: string): HTMLAnchorElement => {
    const a = el('a', 'list-title-plain', label);
    a.href = routeHash({
      page: 'appartamento',
      apartmentId: page.apartmentId,
      tab: 'conguaglio',
      period: label,
    });
    return a;
  };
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
    which.append(to(line.label), el('span', 'list-detail', stepText(line.step)));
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
  // A period the core cannot compute now: said, with the way to «Conguaglio».
  for (const label of page.uncomputed) {
    const tr = el('tr');
    const which = el('th');
    which.scope = 'row';
    which.append(to(label), el('span', 'list-detail', 'non si può calcolare ora'));
    tr.append(which, ...Array.from({ length: 4 }, () => el('td')));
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
  // The way back and a heading also while the page is read, or could not be.
  const before = (): HTMLElement[] =>
    state.kind === 'ready' || state.kind === 'missing' || state.apartment === undefined
      ? []
      : [
          crumbs(state.apartment.id, state.apartment.name),
          el('h1', 'visually-hidden', 'Scheda inquilino'),
        ];
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    outlet.replaceChildren(
      ...before(),
      status,
      placeholder('placeholder-card'),
      placeholder('placeholder-table'),
    );
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(...before(), failure(state));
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
    head(page, state.onEdit),
  ];
  if (page.exitTotal !== undefined && page.exit !== undefined) {
    const box = el('section', 'card tenant-exit');
    box.setAttribute('aria-label', "All'uscita");
    const first = firstName(page.name);
    // The total of the core holds more than deposit and settlements (rents, recoveries): the
    // sentence says where it comes from, not what is in it.
    box.append(
      el('span', 'figure-label', `All'uscita, il ${day(page.exit)}`),
      money(Math.abs(page.exitTotal) as Cents, 'figure-value'),
      el(
        'span',
        'list-detail',
        `${page.exitTotal < 0 ? `da ricevere da ${first}` : `da bonificare ${toWhom(first)}`}, secondo il prospetto della caparra a oggi. Altre trattenute si aggiungono nel prospetto.`,
      ),
    );
    parts.push(box);
  }
  if (state.folder !== undefined) parts.push(folderCard(state.folder));
  parts.push(months(page, state.payments), ...settlements(page));
  if (state.takeover !== undefined) {
    parts.push(...takeoverCards(state.takeover.data, state.takeover.actions));
  }
  outlet.replaceChildren(...parts);
}
