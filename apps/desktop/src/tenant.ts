/**
 * The page of a tenant (Figma 10, plan 42): breadcrumbs, who they are, what goes back at the exit,
 * their months year by year and their settlements. A view over `tenantPage`: it formats, it
 * computes nothing.
 */
import { MODULE_TITLES, formatEuro } from '@bollette/core';
import type { Cents, ModuleKind } from '@bollette/core';
import type { FormLine, Suggestion } from './folder-files-data';
import { legendHeader, legendItems } from './apartments';
import { infoTip } from './info-tip';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { MONTH_SIGNS, NOT_DUE } from './rent';
import { STATES } from './settlement';
import { toWhom } from './settlement-data';
import type { ActionOutcome } from './settlement-data';
import { routeHash } from './shell';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { takeoverCards } from './takeover';
import type { TakeoverActions } from './takeover';
import type { TakeoverData } from './takeover-data';
import { closedNotes, lockedButton } from './closed-note';
import { correctionPanel, monthPaymentPanel, openIn, registerButton } from './payment-panel';
import type { PaymentsInput } from './payment-panel';
import { reminderText } from './tenant-data';
import { PAGE_TODO } from './tenants';
import type { MonthTile, SettlementLine, TenantPage } from './tenant-data';
import { button, day, el, monthName, monthOnly } from './view-util';

type TenantStateReady = Extract<TenantState, { kind: 'ready' }>;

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
      /** Copies the reminder (plan 82); absent: the text is shown, to copy by hand. */
      reminder?: { copy: (text: string) => Promise<ActionOutcome>; toast: (text: string) => void };
    };

/** The files with a name Robin does not know, and what can be done with each (plan 76). */
export interface FileFixActions {
  names: string[];
  /** `readable: false`: the file could not be read, so no names are offered for it. */
  suggest: (file: string) => Promise<{ readable: boolean; suggestions: Suggestion[] }>;
  rename: (file: string, to: string) => Promise<ActionOutcome>;
  /** «Non è un modulo». */
  dismiss: (file: string) => Promise<ActionOutcome>;
}

export interface FolderActions {
  /** Absent: Robin has not made it yet. */
  path?: string;
  make: () => Promise<ActionOutcome>;
  /** Opens «Moduli» with the form of the deposit for this stay. */
  prepare: () => void;
  toast: (text: string) => void;
  reload: () => void;
  /** The latest form of each kind in the folder, with its signed copy (plan 76). */
  forms?: FormLine[];
  /** The folder is not on the disk or cannot be read now: its forms are not known. */
  unreachable?: boolean;
  /** Ticks or takes away «Firmato ricevuto» of one form; absent: no checkbox. */
  markSigned?: (kind: ModuleKind, on: boolean) => Promise<ActionOutcome>;
  /** The files to put in order (plan 76); absent: no box. */
  files?: FileFixActions;
  /** Plan 94: the folder remembered before in a folder of the owners, no longer read. */
  ownersPath?: string;
}

/** «Cartella e moduli»: where the documents of the stay go, and the form of the deposit. */
function folderCard(folder: FolderActions): HTMLElement {
  const box = el('section', 'card tenant-folder');
  const title = el('h2', '', 'Cartella e moduli');
  title.id = 'cartella-inquilino';
  box.setAttribute('aria-labelledby', title.id);
  box.append(title);
  if (folder.path === undefined && folder.ownersPath !== undefined) {
    // Plan 94: Robin no longer reads the owners' folders; «Crea la cartella» makes one of its own.
    const before = el('p', 'muted', 'La cartella di prima, ');
    before.append(
      el('code', '', folder.ownersPath),
      ', è nelle tue cartelle: Robin non la legge più. Crea la cartella di questa presenza nella cartella dell’appartamento.',
    );
    box.append(before);
  } else if (folder.path === undefined) {
    box.append(el('p', 'muted', 'Robin non ha ancora creato la cartella di questa presenza.'));
  }
  if (folder.path === undefined) {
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
    if (folder.files !== undefined && folder.files.names.length > 0) {
      box.append(filesToFix(folder, folder.files));
    }
  }
  return box;
}

/** Runs a card action: its text as a toast, a reload when it worked, `undo` when it did not. */
function run(
  folder: FolderActions,
  action: () => Promise<ActionOutcome>,
  undo: () => void,
  failure = 'Non è stato possibile salvare. Riprova tra poco.',
): void {
  action().then(
    (out) => {
      folder.toast(out.text);
      if (out.ok) folder.reload();
      else undo();
    },
    () => {
      folder.toast(failure);
      undo();
    },
  );
}

/** What the stay needs signed: each form in the folder, and its signed copy (R495, plan 76). */
function documentsList(folder: FolderActions): HTMLElement {
  const wrap = el('div', 'tenant-docs');
  const forms = folder.forms ?? [];
  if (folder.unreachable === true) wrap.append(el('p', 'muted', 'La cartella ora non si legge.'));
  else if (forms.length === 0) wrap.append(el('p', 'muted', 'Nessun modulo nella cartella.'));
  const list = el('ul');
  for (const form of forms) {
    const item = el('li', '', `${MODULE_TITLES[form.kind]}: `);
    item.append(el('code', '', form.file));
    if (form.needsSignature) item.append(signedPart(folder, form));
    list.append(item);
  }
  if (forms.length > 0) wrap.append(list);
  return wrap;
}

function signedPart(folder: FolderActions, form: FormLine): HTMLElement {
  const part = el('div', 'tenant-docs-signed');
  const text = el('span', '', 'Firmato: ');
  if (form.signedFile !== undefined) text.append(`sì (${form.signedFile})`);
  else if (form.signedOn !== undefined) text.append(`sì (ricevuto il ${day(form.signedOn)})`);
  else text.append('manca');
  part.append(text);
  // A signed PDF in the folder settles it: the checkbox is for a paper or a file named otherwise.
  const { markSigned } = folder;
  if (form.signedFile === undefined && markSigned !== undefined) {
    const label = el('label', 'tenant-docs-check');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = form.signedOn !== undefined;
    // Not disabled while saving, so the focus stays on it for a keyboard user.
    let busy = false;
    box.addEventListener('change', () => {
      if (busy) {
        box.checked = !box.checked;
        return;
      }
      busy = true;
      run(
        folder,
        () => markSigned(form.kind, box.checked),
        () => {
          box.checked = !box.checked;
          busy = false;
        },
      );
    });
    label.append(box, ' Firmato ricevuto');
    part.append(label);
  }
  return part;
}

const NAMING =
  'Nome giusto: AAAAMMGG_Nome__modulo.pdf, e _firmato alla fine per la copia firmata. Moduli: promessa, subentro, cauzione_conferma, impegno_canone, aumento_prezzi, conferma_disdetta, restituzione. Per conservare un file senza che Robin lo legga: _archivio alla fine del nome.';
const NOT_A_FORM = 'Non è un modulo';

/** «File da sistemare»: each file with a name out of the schema and the names it could take. */
function filesToFix(folder: FolderActions, files: FileFixActions): HTMLElement {
  const box = el('div', 'tenant-files-fix');
  box.append(el('h3', '', 'File da sistemare'));
  files.names.forEach((file, index) => {
    const group = el('fieldset', 'tenant-file-fix');
    group.append(el('legend', '', file));
    const body = el('div');
    body.setAttribute('aria-live', 'polite');
    body.append(el('p', 'muted', 'Sto leggendo il file…'));
    group.append(body);
    box.append(group);
    const show = (readable: boolean, suggestions: Suggestion[]): void => {
      body.replaceChildren();
      if (!readable) body.append(el('p', '', 'Robin non è riuscito a leggere il file.'));
      body.append(el('p', 'muted', NAMING));
      const go = button('Conferma', () => undefined);
      go.className = 'btn btn-secondary';
      // Nothing is ticked at first: the button waits for a choice (a guess is never one click).
      let chosen: string | undefined;
      let picked = false;
      const choices: [string | undefined, string][] = [
        ...(readable
          ? suggestions.map((s): [string | undefined, string] => [
              'name' in s ? s.name : undefined,
              s.label,
            ])
          : []),
        [undefined, NOT_A_FORM],
      ];
      choices.forEach(([name, text]) => {
        const label = el('label', 'tenant-docs-check');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `file-fix-${String(index)}`;
        radio.addEventListener('change', () => {
          chosen = name;
          picked = true;
          go.disabled = false;
          go.textContent = name === undefined ? 'Conferma' : 'Rinomina';
        });
        label.append(radio, ` ${text}`);
        body.append(label);
      });
      go.disabled = true;
      go.addEventListener('click', () => {
        if (!picked) return;
        go.disabled = true;
        const target = chosen;
        run(
          folder,
          () => (target === undefined ? files.dismiss(file) : files.rename(file, target)),
          () => {
            go.disabled = false;
          },
          'Non è stato possibile completare. Riprova tra poco.',
        );
      });
      body.append(go);
    };
    files.suggest(file).then(
      (found) => show(found.readable, found.suggestions),
      () => show(false, []),
    );
  });
  return box;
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
  const chip = (kind: 'todo' | 'ok-soft' | 'soon', text: string): void => {
    const node = el(
      'span',
      kind === 'todo'
        ? 'status status-todo'
        : kind === 'soon'
          ? 'status status-none'
          : 'status status-ok',
    );
    const sign = el('span', `sign sign-${kind}`);
    sign.setAttribute('aria-hidden', 'true');
    node.append(sign, text);
    title.append(node);
  };
  if (page.situation === 'uscita' && page.exit !== undefined) {
    chip('soon', `In uscita il ${day(page.exit)}`);
  } else if (page.situation === 'uscito' && page.exit !== undefined) {
    title.append(el('span', 'status status-none', `Uscito il ${day(page.exit)}`));
  } else if (page.situation === 'arrivo') chip('soon', 'In arrivo');
  else if (page.situation === 'cessionario') chip('ok-soft', 'Cessionario');
  // R518 (answer 17): no warning in the Home, only here and in the list.
  if (page.incomplete === true) chip('todo', PAGE_TODO[1]);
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

/**
 * `open`: the month has rents to correct; `locked` (review I3): the closed period that counted
 * them, so the tile is off and says it.
 */
function tile(
  t: MonthTile,
  open?: (from: HTMLElement) => void,
  locked?: string,
  verb = 'correggi',
): HTMLElement {
  const item = el('li');
  const li = el(open === undefined ? 'div' : 'button', `month-tile month-${t.state}`);
  if (open !== undefined) {
    li.setAttribute('type', 'button');
    li.addEventListener('click', () => open(li));
    const said = t.state === 'after' || t.state === 'absent' ? undefined : MONTH_SIGNS[t.state];
    li.setAttribute(
      'aria-label',
      `${monthName(t.month)}${said === undefined ? '' : `, ${said[1]}`}${t.paidOn === undefined ? '' : `, ${day(t.paidOn)}`}: ${verb}`,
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
  item.append(open === undefined || locked === undefined ? li : lockedButton(li, locked));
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
      box.append(p.locked === undefined ? pick : lockedButton(pick, p.locked));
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
  const title = el('h2', '', `Mesi di ${page.name}`);
  title.id = 'mesi-inquilino';
  card.setAttribute('aria-labelledby', title.id);
  // The signs have no word beside them here: their legend in the «i» of the title, opened by its
  // hover too (R548, as the titles of «Affitti»).
  const head = el('div', 'title-info');
  head.append(
    title,
    infoTip(
      'Legenda dei mesi',
      'tenant-months-legend',
      legendItems(
        legendOf([
          ...Object.values(MONTH_SIGNS),
          ['dash', NOT_DUE],
          ['dash', AFTER],
          ['dash', ABSENT],
        ]),
      ),
      'below',
      undefined,
      [title],
    ),
  );
  card.append(head);
  // Review I3: the closed periods that counted rents shown here, each with its line.
  const shown = new Set(page.years.flatMap((y) => y.months.map((m) => m.month)));
  card.append(
    ...closedNotes(
      (payments?.payments ?? [])
        .filter((p) => p.tenantId === page.tenantId && shown.has(p.month))
        .map((p) => p.locked),
      'tenant-closed-note',
      payments?.conguaglioHref,
    ),
  );
  for (const year of page.years) {
    const row = el('div', 'tenant-year');
    // R589 (user1, 20 Dec 2026, P3): a month not paid is confirmed in a box under its year.
    const pop = el('div', 'payables-slot month-pop-slot');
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
        // Off when every rent of the month was counted by a closing.
        const [first] = own;
        const locked = own.every((p) => p.locked !== undefined) ? first?.locked : undefined;
        // R556: a month due with nothing paid, confirmed with what «Registra un pagamento» proposes.
        const due = payments?.payers.find((p) => p.id === page.tenantId)?.due?.[t.month];
        if (payments === undefined) return tile(t);
        if (own.length > 0) return tile(t, (from) => monthPanel(payments, own, slot, from), locked);
        return (t.state === 'unpaid' || t.state === 'unchecked') && due !== undefined
          ? tile(
              t,
              (from) => {
                // Under the tile clicked, as far as the card lets it.
                // The row, not the slot: an empty slot is not drawn and has no place.
                const x = from.getBoundingClientRect().left - row.getBoundingClientRect().left;
                pop.style.setProperty('--tile-x', `${String(Math.max(0, x))}px`);
                openIn(pop, from, (close) =>
                  monthPaymentPanel(payments, page.tenantId, t.month, due, close),
                );
              },
              undefined,
              'conferma il pagamento',
            )
          : tile(t);
      }),
    );
    row.append(label, list);
    card.append(row, pop);
  }
  if (payments !== undefined) {
    const mine = payments.payers.some((p) => p.id === page.tenantId) ? page.tenantId : '';
    const way = registerButton(payments, mine);
    const actions = el('div');
    actions.append(way.open);
    card.append(
      el('p', 'field-help', 'Clicca un mese per registrarne o correggerne il pagamento.'),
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

/** «Un bonifico di … potrebbe essere di …» for each open proposal that names the tenant (#23). */
function maybeTheirs(page: TenantPage): HTMLElement | undefined {
  const found = page.reminder?.proposals ?? [];
  if (found.length === 0) return undefined;
  const box = el('section', 'card tenant-maybe');
  box.setAttribute('aria-label', 'Bonifici da controllare');
  const items = el('ul');
  for (const p of found) {
    items.append(
      el(
        'li',
        '',
        // «Sofia B.» ends the sentence with its own full stop.
        `Un bonifico di ${formatEuro(p.amount)} del ${day(p.date)} potrebbe essere di ${page.name}${p.others === true ? ' o di un altro inquilino.' : ''}`.replace(
          /\.?$/,
          '.',
        ),
      ),
    );
  }
  const go = el('a', '', 'Controllalo in Da rivedere');
  go.href = routeHash({ page: 'movimenti' });
  const end = el('p');
  end.append(go, ' prima di preparare un sollecito.');
  box.append(items, end);
  return box;
}

/** The reminder to copy (#22): Robin prepares the text, the person sends it. */
function reminderPanel(
  page: TenantPage,
  actions: TenantStateReady['reminder'],
  close: () => void,
): HTMLElement {
  const months = page.reminder?.months ?? [];
  const text = reminderText(page.name, months);
  const box = el('section', 'card settle-panel tenant-reminder');
  box.setAttribute('role', 'dialog');
  const [only] = months;
  const title = el(
    'h2',
    '',
    `Sollecito · ${only !== undefined && months.length === 1 ? `affitto di ${monthName(only.month)}` : 'affitti non incassati'}`,
  );
  title.id = 'sollecito-inquilino';
  title.tabIndex = -1;
  box.setAttribute('aria-labelledby', title.id);
  const area = document.createElement('textarea');
  area.readOnly = true;
  area.value = text;
  area.rows = 6;
  area.setAttribute('aria-label', 'Testo del sollecito');
  const row = el('div', 'deposit-actions');
  if (actions !== undefined) {
    const copy = button('Copia il testo', () => {
      actions.copy(text).then(
        (out) => {
          if (out.ok) copy.textContent = 'Testo copiato';
          else actions.toast(out.text);
        },
        () => actions.toast('Non è stato possibile copiare il testo.'),
      );
    });
    copy.className = 'btn btn-secondary';
    row.append(copy);
  }
  const shut = button('Chiudi', close);
  shut.className = 'btn btn-outline';
  row.append(shut);
  box.append(title, area, el('p', 'muted', 'Robin prepara solo il testo: l’invio lo fai tu.'), row);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  return box;
}

type TabId = 'pagamenti' | 'documenti' | 'note' | 'dati';
const TABS: readonly [TabId, string][] = [
  ['pagamenti', 'Pagamenti'],
  ['documenti', 'Documenti'],
  ['note', 'Note'],
  ['dati', 'Dati'],
];
/** The tab chosen for each tenant, kept while Robin is open: a reload draws the same one. */
const chosenTab = new Map<string, TabId>();

/** Forgets the tabs chosen, so each test starts on «Pagamenti». */
export function forgetChosenTabs(): void {
  chosenTab.clear();
}

/** The tabs of the page (plan 82, #19); `select` shows one, as a click on it does. */
function tabbed(
  key: string,
  panels: Record<TabId, HTMLElement[]>,
  counts: Partial<Record<TabId, number>>,
): { nodes: HTMLElement[]; select: (id: TabId) => void } {
  const bar = el('div', 'tabs tenant-tabs');
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', 'Schede dell’inquilino');
  const tabs = new Map<TabId, HTMLButtonElement>();
  const boxes = new Map<TabId, HTMLElement>();
  const select = (id: TabId): void => {
    chosenTab.set(key, id);
    for (const [other, tab] of tabs) {
      const on = other === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      const box = boxes.get(other);
      if (box !== undefined) box.hidden = !on;
    }
  };
  for (const [id, label] of TABS) {
    const n = counts[id] ?? 0;
    const tab = button(n > 0 ? `${label} ${String(n)}` : label, () => {
      select(id);
      tab.focus();
    });
    tab.id = `scheda-${id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `pannello-${id}`);
    tabs.set(id, tab);
    bar.append(tab);
    const box = el('div', 'tenant-panel');
    box.id = `pannello-${id}`;
    box.setAttribute('role', 'tabpanel');
    box.setAttribute('aria-labelledby', tab.id);
    box.append(...panels[id]);
    boxes.set(id, box);
  }
  // Left and right arrows move along the tabs, as a tab list does.
  bar.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    const at = TABS.findIndex(([id]) => tabs.get(id) === document.activeElement);
    const [next] = TABS[(at + step + TABS.length) % TABS.length] ?? TABS[0] ?? [];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    tabs.get(next)?.focus();
  });
  select(chosenTab.get(key) ?? 'pagamenti');
  return { nodes: [bar, ...boxes.values()], select };
}

/** «Note»: the notes on the stays of the tenant, with who wrote them and when. */
function notesTab(page: TenantPage): HTMLElement[] {
  if (page.notes.length === 0) return [el('p', 'muted', 'Nessuna nota.')];
  const items = el('ul', 'tenant-notes');
  for (const note of page.notes) {
    const item = el('li', 'card');
    item.append(
      el('p', '', note.text),
      el('span', 'list-detail', `${note.by} · ${day(note.at.slice(0, 10))}`),
    );
    items.append(item);
  }
  return [items];
}

const LANGUAGES = { it: 'Italiano', en: 'Inglese' } as const;

/** «Dati»: who the tenant is for the forms, as saved with «Modifica». Never an IBAN. */
function dataTab(page: TenantPage): HTMLElement[] {
  const { card } = page;
  const doc = card?.idDocument;
  const rows: [string, string | undefined][] = [
    ['Nome', page.name],
    ['Lingua dei moduli', page.language === undefined ? undefined : LANGUAGES[page.language]],
    ['Codice fiscale', card?.taxCode],
    ['Luogo di nascita', card?.birthPlace],
    ['Data di nascita', card?.birthDate === undefined ? undefined : day(card.birthDate)],
    ['Residenza', card?.residence],
    [
      'Documento',
      doc === undefined
        ? undefined
        : [
            doc.number,
            doc.issuer === undefined ? undefined : `rilasciato da ${doc.issuer}`,
            doc.issuedOn === undefined ? undefined : `il ${day(doc.issuedOn)}`,
            doc.expiresOn === undefined ? undefined : `scade il ${day(doc.expiresOn)}`,
          ]
            .filter((part) => part !== undefined)
            .join(', '),
    ],
  ];
  const list = el('dl', 'statement tenant-data');
  for (const [label, value] of rows) {
    if (value === undefined) continue;
    const row = el('div', 'statement-line');
    row.append(el('dt', '', label), el('dd', '', value));
    list.append(row);
  }
  return [list, el('p', 'muted', 'Si cambiano con «Modifica».')];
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
  const top = head(page, state.onEdit);
  const parts: HTMLElement[] = [crumbs(page.apartmentId, page.apartmentName, page.name), top];
  if ((page.reminder?.months.length ?? 0) > 0) {
    const slot = el('div', 'payables-slot');
    const open = button('Prepara messaggio', () =>
      openIn(slot, open, (close) => reminderPanel(page, state.reminder, close)),
    );
    open.className = 'btn btn-outline btn-small';
    top.append(open);
    parts.push(slot);
  }
  const maybe = maybeTheirs(page);
  if (maybe !== undefined) parts.push(maybe);
  // Filled once the tabs are drawn, below the box that leads to them.
  const toTab: { select?: (id: TabId) => void } = {};
  const takeover =
    state.takeover === undefined ? [] : takeoverCards(state.takeover.data, state.takeover.actions);
  if (page.exitTotal !== undefined && page.exit !== undefined) {
    const box = el('section', 'card tenant-exit');
    box.setAttribute('aria-label', "All'uscita");
    // The whole name: two tenants of a house may share the first one.
    const first = page.name;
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
    const statement = takeover.find((card) => card.classList.contains('deposit'));
    if (statement !== undefined) {
      const see = button('Vedi il prospetto', () => {
        toTab.select?.('pagamenti');
        statement.querySelector<HTMLElement>('h2')?.focus();
      });
      see.className = 'btn btn-outline btn-small';
      box.append(see);
    }
    parts.push(box);
  }
  const tabs = tabbed(
    `${page.apartmentId}/${page.tenantId}`,
    {
      pagamenti: [months(page, state.payments), ...settlements(page), ...takeover],
      documenti:
        state.folder === undefined
          ? [el('p', 'muted', 'I documenti si vedono con la cartella di Robin aperta.')]
          : [folderCard(state.folder)],
      note: notesTab(page),
      dati: dataTab(page),
    },
    { note: page.notes.length },
  );
  toTab.select = tabs.select;
  parts.push(...tabs.nodes);
  outlet.replaceChildren(...parts);
}
