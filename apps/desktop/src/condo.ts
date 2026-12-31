/**
 * «Condominio» of an apartment (Figma 11, plan 60). A view: the figures are the core's, the last
 * row of the table adds up the rows above it.
 */
import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { legendHeader } from './apartments';
import type { AvatarOf } from './avatar';
import { CATEGORIES, categoryTile, figure, select, voci } from './bills';
import { TRADE_ORDER } from './condo-data';
import type {
  AdministratorInput,
  CondoSupplier,
  CondoView,
  NewCondoDocument,
  NewCondoRate,
  SupplierInput,
  Trade,
} from './condo-data';
import { failure, placeholder } from './home';
import type { HomeState } from './home';
import { amountField, dateField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import { parseAmount } from './review-model';
import type { ActionOutcome } from './settlement-data';
import { legendOf, signOf } from './signs';
import type { Signed } from './signs';
import { withInfo } from './info-tip';
import { AGAIN } from './payables-data';
import { rowMenu } from './row-menu';
import { day, el, monthName, readOnlyText, th } from './view-util';
import { TEXT } from './condo.text';
import { TEXT as PAY } from './payables.text';

export interface CondoActions {
  addDocument: (input: NewCondoDocument) => Promise<ActionOutcome>;
  addRate: (input: NewCondoRate) => Promise<ActionOutcome>;
  /** `undo`: the operations «Annulla» in the message takes back (R518). */
  toast: (text: string, undo?: readonly string[]) => void;
  /** Reads the tab again, on `esercizio` when given. */
  reload: (esercizio?: string) => void;
  /**
   * R565: reads the tab again in place, after a write of «Fornitori»; with `manager`, after one of
   * the card «Amministratore»: the keyboard goes back to the title of the part that wrote.
   */
  refresh: (place?: 'manager') => void;
  /** R565: «Registra da solo» of a supplier profile. */
  autoRegister: (profileId: string, on: boolean) => Promise<ActionOutcome>;
  saveSupplier: (input: SupplierInput) => Promise<ActionOutcome>;
  removeSupplier: (id: string) => Promise<ActionOutcome>;
  /** The card «Amministratore»: the same two writes. */
  saveAdministrator: (input: AdministratorInput) => Promise<ActionOutcome>;
  removeAdministrator: (id: string) => Promise<ActionOutcome>;
}

export type CondoState =
  | { kind: 'loading' }
  | Extract<HomeState, { kind: 'error' }>
  | { kind: 'missing' }
  | {
      kind: 'ready';
      view: CondoView;
      actions: CondoActions;
      /** R565: false while the folder is read-only: «Fornitori» offers no write. */
      writable?: boolean;
      /** R566: the image of each supplier typed by hand; absent: the icon of its trade. */
      avatarOf?: AvatarOf;
      /**
       * `year`: the year was just chosen, the keyboard goes back to its selector; `suppliers`
       * (R565): a write of «Fornitori», the keyboard goes back to its title; `manager`: a write of
       * the card «Amministratore», the keyboard goes back to the title of the card.
       */
      focus?: 'year' | 'suppliers' | 'manager';
    };

const STATES: Record<CondoView['rates'][number]['status'], Signed> = {
  pagata: ['ok', TEXT.states.pagata],
  'importo-diverso': ['partial', TEXT.states['importo-diverso']],
  'da-verificare': ['todo', TEXT.states['da-verificare']],
  duplicato: ['todo', TEXT.states.duplicato],
  'senza-addebito': ['late', TEXT.states['senza-addebito']],
  'in-programma': ['soon', TEXT.states['in-programma']],
};

const money = (amount: Cents): HTMLElement =>
  el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));

function box(view: CondoView): HTMLElement {
  const section = el('section', 'rent-box');
  section.setAttribute('aria-label', TEXT.summary);
  const { document: doc } = view;
  const or = (amount?: Cents): string => (amount === undefined ? '—' : formatEuro(amount));
  const unknown = TEXT.unknown;
  section.append(
    figure(
      TEXT.total,
      or(doc?.total),
      doc === undefined ? TEXT.noDocument : TEXT.fromDocument(doc.kind, view.esercizio ?? ''),
    ),
    figure(
      TEXT.tenantsShare,
      or(doc?.tenants),
      doc === undefined ? '' : doc.tenants === undefined ? unknown : TEXT.toTenants,
    ),
    figure(
      TEXT.owner,
      or(doc?.owner),
      doc === undefined ? '' : doc.owner === undefined ? unknown : TEXT.notCharged,
    ),
  );
  return section;
}

function ratesTable(view: CondoView): HTMLElement {
  // A column with every row empty («—») is not shown (16 Dec 2026).
  const owner = view.rates.some((r) => r.owner !== 0);
  const previous = view.rates.some((r) => r.previous !== 0);
  const headRow = el('tr');
  headRow.append(
    th(TEXT.rate),
    th(TEXT.dueDate),
    th(TEXT.rateAmount, 'num'),
    ...(owner ? [th(TEXT.ofWhichOwner, 'num')] : []),
    ...(previous ? [th(TEXT.settlement, 'num')] : []),
    th(TEXT.expected, 'num'),
    legendHeader(TEXT.status, 'condo-legend', legendOf(Object.values(STATES))),
  );
  const thead = el('thead');
  thead.append(headRow);
  const num = (amount: Cents): HTMLElement => {
    const td = el('td', 'num');
    td.append(amount === 0 ? '—' : money(amount));
    return td;
  };
  const body = el('tbody');
  for (const r of view.rates) {
    const tr = el('tr');
    const which = el('td');
    which.append(
      el('span', 'list-title-plain', r.extraordinary ? TEXT.extraordinary : TEXT.nth(r.index)),
      el('span', 'list-detail', TEXT.months(monthName(r.from), monthName(r.to))),
    );
    const state = el('td', 'state');
    state.append(signOf(STATES[r.status]));
    tr.append(
      which,
      el('td', '', day(r.dueDate)),
      num(r.rata),
      ...(owner ? [num(r.owner)] : []),
      ...(previous ? [num(r.previous)] : []),
      num(r.expected),
      state,
    );
    body.append(tr);
  }
  const total = el('tr', 'condo-total');
  const name = el('th', '', TEXT.sum);
  name.scope = 'row';
  total.append(
    name,
    el('td'),
    num(view.totals.rata),
    ...(owner ? [num(view.totals.owner)] : []),
    ...(previous ? [num(view.totals.previous)] : []),
    num(view.totals.expected),
    el('td'),
  );
  const foot = el('tfoot');
  foot.append(total);
  const table = el('table', 'table condo-table');
  table.append(el('caption', 'visually-hidden', TEXT.caption), thead, body, foot);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return wrap;
}

function lines(view: CondoView): HTMLElement[] {
  const all = view.document?.lines ?? [];
  if (all.length === 0) return [];
  const details = el('details', 'card condo-lines');
  const summary = el('summary', '', TEXT.lines);
  summary.append(el('span', 'muted', voci(all.length)));
  const list = el('ul', 'list');
  for (const line of all) {
    const row = el('li', 'list-row');
    const text = el('span', 'list-text');
    text.append(
      el('span', 'list-title-plain', line.label),
      el(
        'span',
        'list-detail',
        TEXT.lineShare(
          line.quotaConduttore === undefined ? undefined : formatEuro(line.quotaConduttore),
        ),
      ),
    );
    row.append(text, money(line.amount));
    list.append(row);
  }
  details.append(summary, list);
  return [details];
}

/** «Consuntivo», under «Amministratore» on the page (C-L14, R604). */
function finalCard(view: CondoView): HTMLElement[] {
  if (view.esercizio === undefined) return [];
  const final = el('section', 'card');
  // What the card does not do, in its «i» (audit L8).
  final.append(
    withInfo(el('h3', '', TEXT.finalOf(view.esercizio)), 'consuntivo-info', [TEXT.readOnly]),
  );
  const tenants = view.differenceTo === 'tenants';
  if (!view.hasConsuntivo) {
    final.append(
      el('p', 'list-title-plain', TEXT.notArrived),
      el('p', 'muted', TEXT.whenArrives(tenants)),
    );
  } else if (view.difference === undefined) {
    final.append(el('p', 'muted', TEXT.noBudget));
  } else {
    const line = el('p', 'list-title-plain', TEXT.difference);
    line.append(money(view.difference.difference));
    final.append(line);
    const share = view.difference.conduttore;
    if (share !== undefined) {
      const own = el('p', '', TEXT.shareDifference);
      own.append(money(share.difference));
      final.append(own);
    }
    final.append(el('p', 'muted', TEXT.rule(tenants)));
  }
  return [final];
}

const YEAR = /^\d{4}(-\d{2})?$/;
/** `2026-27` is the year after `2026`: any other second year is a mistake of typing. */
function esercizioField(value?: string): Field<string> {
  const read = (): string | null => {
    const text = input.value.trim();
    const [first = '', second] = text.split('-');
    const good =
      YEAR.test(text) && (second === undefined || Number(second) === (Number(first) + 1) % 100);
    return say(good ? '' : TEXT.yearError) ? text : null;
  };
  const input = textInput(value ?? '', read);
  const { wrap, say } = fieldOf('condo-esercizio', TEXT.year, input, {
    required: true,
    help: TEXT.yearHelp,
  });
  return { wrap, read };
}

function choice<T extends string>(
  id: string,
  label: string,
  options: readonly (readonly [T, string])[],
  error: string | ((value: string) => string),
): Field<T> & { node: HTMLSelectElement } {
  const { wrap, node, say } = selectField(id, label, [['', TEXT.choose], ...options], '', {
    required: true,
  });
  return {
    wrap,
    node,
    read: () =>
      say(typeof error === 'function' ? error(node.value) : node.value === '' ? error : '')
        ? (node.value as T)
        : null,
  };
}

type Panel = (view: CondoView, actions: CondoActions, onClose: () => void) => HTMLElement;

const documentPanel: Panel = (view, actions, onClose) => {
  let written: string | undefined;
  const kind = choice(
    'condo-tipo',
    TEXT.document,
    [
      ['preventivo', TEXT.kinds.preventivo],
      ['consuntivo', TEXT.kinds.consuntivo],
    ],
    TEXT.chooseDocument,
  );
  const year = esercizioField(view.esercizio);
  const total = amountField('condo-totale', true, undefined, {
    label: TEXT.total,
    zero: true,
  });
  const tenants = amountField('condo-conduttore', false, undefined, {
    label: TEXT.tenantsShare,
    help: TEXT.ifGiven,
    zero: true,
  });
  return formPanel({
    title: TEXT.addDocument,
    about: [TEXT.documentAbout],
    fields: [kind.wrap, year.wrap, total.wrap, tenants.wrap],
    submit: TEXT.addDocument,
    run: () => {
      const v = {
        kind: kind.read(),
        esercizio: year.read(),
        total: total.read(),
        tenants: tenants.read(),
      };
      if (v.kind === null || v.esercizio === null || v.total == null || v.tenants === null) return;
      written = v.esercizio;
      return actions.addDocument({
        apartmentId: view.apartmentId,
        kind: v.kind,
        esercizio: v.esercizio,
        total: v.total,
        ...(v.tenants === undefined ? {} : { tenants: v.tenants }),
      });
    },
    // The tab goes to the fiscal year just written.
    actions: { toast: actions.toast, reload: () => actions.reload(written) },
    onClose,
  });
};

/** Last year's settlement in an instalment: a credit is negative, none is empty. */
function signedField(id: string, label: string, help: string): Field<Cents> {
  const read = (): Cents | null => {
    const amount = input.value.trim() === '' ? 0 : parseAmount(input.value);
    return say(amount === undefined ? TEXT.signedError : '') ? (amount as Cents) : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf(id, label, input, { help });
  return { wrap, read };
}

const ratePanel: Panel = (view, actions, onClose) => {
  let written: string | undefined;
  const year = esercizioField(view.esercizio);
  const counts = [1, 2, 3, 4, 6, 12].map((n): [string, string] => [String(n), String(n)]);
  const count = choice('condo-rate', TEXT.count, counts, TEXT.chooseCount);
  const places = Array.from({ length: 12 }, (_, i): [string, string] => [
    String(i + 1),
    TEXT.nthShort(i + 1),
  ]);
  const index = choice('condo-rata', TEXT.which, places, (value) =>
    value === ''
      ? TEXT.chooseRate
      : count.node.value !== '' && Number(value) > Number(count.node.value)
        ? TEXT.beyond
        : '',
  );
  const due = dateField('condo-scadenza', TEXT.dueDate, '');
  const kind = choice(
    'condo-genere',
    TEXT.kind,
    [
      ['ordinaria', TEXT.ordinary],
      ['straordinaria', TEXT.extraordinaryOwner],
    ],
    TEXT.chooseKind,
  );
  const rata = amountField('condo-importo', true, undefined, {
    label: TEXT.rateAmount,
    help: TEXT.rateHelp,
    zero: true,
  });
  const owner = amountField('condo-proprieta', true, undefined, {
    label: TEXT.ownerShare,
    help: TEXT.ownerHelp,
    zero: true,
  });
  const previous = signedField('condo-conguaglio', TEXT.previous, TEXT.previousHelp);
  return formPanel({
    title: TEXT.addRate,
    about: [TEXT.rateAbout],
    fields: [
      year.wrap,
      kind.wrap,
      count.wrap,
      index.wrap,
      due.wrap,
      rata.wrap,
      owner.wrap,
      previous.wrap,
    ],
    submit: TEXT.addRate,
    run: () => {
      const v = {
        esercizio: year.read(),
        kind: kind.read(),
        count: count.read(),
        index: index.read(),
        due: due.read(),
        rata: rata.read(),
        owner: owner.read(),
        previous: previous.read(),
      };
      if (v.esercizio === null || v.kind === null || v.count === null || v.index === null) return;
      if (v.due === null || v.rata == null || v.owner == null || v.previous === null) return;
      written = v.esercizio;
      return actions.addRate({
        apartmentId: view.apartmentId,
        esercizio: v.esercizio,
        rateIndex: Number(v.index),
        rateCount: Number(v.count),
        dueDate: v.due,
        rata: v.rata,
        quotaProprieta: v.owner,
        conguaglioPrec: v.previous,
        extraordinary: v.kind === 'straordinaria',
      });
    },
    actions: { toast: actions.toast, reload: () => actions.reload(written) },
    onClose,
  });
};

// --- «Fornitori» (R565) ------------------------------------------------------------------------

const AUTO_INFO = TEXT.autoInfo;
/** The icon of a trade, among those the app has. */
const TRADE_ICONS: Record<Trade, string> = {
  idraulico: 'water',
  elettricista: 'electricity',
  fabbro: 'other',
  pulizie: 'other',
  altro: 'other',
};

/** An icon beside words that already say it: hidden from a screen reader. */
function decorative(name: string): HTMLElement {
  const tile = categoryTile('', name);
  tile.removeAttribute('role');
  tile.removeAttribute('aria-label');
  tile.setAttribute('aria-hidden', 'true');
  return tile;
}

function supplierRow(title: string, detail: string, icon: string | HTMLElement): HTMLElement {
  const row = el('li', 'list-row');
  const cell = el('span', 'bill-cell');
  const text = el('span', 'bill-text');
  text.append(el('span', 'list-title-plain', title));
  if (detail !== '') text.append(el('span', 'list-detail', detail));
  cell.append(typeof icon === 'string' ? decorative(icon) : icon, text);
  row.append(cell);
  return row;
}

/** A supplier no longer there: the tab is read again, so its row goes too. */
const gone = (actions: CondoActions, write: Promise<ActionOutcome>): Promise<ActionOutcome> =>
  write.then((outcome) => {
    if (!outcome.ok && outcome.gone === true) actions.refresh();
    return outcome;
  });

/** A write of a row: its message (with «Annulla»), then the tab again; `undo` on a refusal. */
function carry(write: Promise<ActionOutcome>, actions: CondoActions, undo?: () => void): void {
  void write.then(
    (outcome) => {
      actions.toast(outcome.text, outcome.ok ? outcome.undo : undefined);
      if (outcome.ok) actions.refresh();
      else undo?.();
    },
    (error: unknown) => {
      undo?.();
      actions.toast(readOnlyText(error) ?? AGAIN);
    },
  );
}

function utilitiesGroup(view: CondoView, actions: CondoActions, writable: boolean): HTMLElement[] {
  const head = el('h3', '', TEXT.utilities);
  const short = view.utilitiesIncomplete === true ? [el('p', 'page-note', TEXT.unreadable)] : [];
  if (view.utilities.length === 0) {
    return [head, ...short, el('p', 'muted', TEXT.noBills)];
  }
  const list = el('ul', 'list');
  for (const [index, u] of view.utilities.entries()) {
    const [word, icon] = CATEGORIES[u.category];
    const state =
      u.profile === undefined
        ? undefined
        : u.profile.status === 'confermato'
          ? TEXT.trusted
          : TEXT.toConfirm;
    const detail = [u.lastBill === undefined ? undefined : TEXT.lastBill(day(u.lastBill)), state]
      .filter((t) => t !== undefined)
      .join(' · ');
    const row = supplierRow(`${u.supplier} · ${word}`, detail, icon);
    const { profile } = u;
    if (profile !== undefined) {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = profile.autoRegister;
      box.disabled = !writable;
      const label = el('label', 'check-row');
      label.append(box, TEXT.auto);
      box.setAttribute('aria-label', TEXT.autoOf(`${u.supplier} · ${word}`));
      box.addEventListener('change', () => {
        box.disabled = true;
        const on = box.checked;
        carry(actions.autoRegister(profile.id, on), actions, () => {
          box.checked = !on;
          box.disabled = false;
        });
      });
      // R543: what it means in the «i» beside it.
      row.append(withInfo(label, `forn-auto-info-${String(index)}`, [AUTO_INFO]));
    }
    list.append(row);
  }
  return [head, ...short, list];
}

/** «Nome», «Telefono» and «Email»: the fields a supplier and an administrator share. */
function contactFields(prefix: string, row?: { name: string; phone?: string; email?: string }) {
  const optional = (id: string, label: string, value?: string) => {
    const input = textInput(value ?? '', () => undefined);
    const { wrap } = fieldOf(id, label, input);
    return { wrap, read: () => input.value.trim() || undefined, input };
  };
  const nameInput = textInput(row?.name ?? '', () => readName());
  const name = fieldOf(`${prefix}-nome`, TEXT.name, nameInput, { required: true });
  const readName = (): string | null => {
    const text = nameInput.value.trim();
    return name.say(text === '' ? TEXT.writeName : '') ? text : null;
  };
  const phone = optional(`${prefix}-telefono`, TEXT.phone, row?.phone);
  phone.input.type = 'tel';
  const email = optional(`${prefix}-email`, TEXT.email, row?.email);
  email.input.type = 'email';
  return { name, readName, phone, email };
}

function supplierPanel(
  view: CondoView,
  actions: CondoActions,
  row: CondoSupplier | undefined,
  onClose: () => void,
  avatarOf?: AvatarOf,
): HTMLElement {
  const trade = choice(
    'forn-mestiere',
    TEXT.trade,
    TRADE_ORDER.map((t): [Trade, string] => [t, TEXT.trades[t]]),
    TEXT.chooseTrade,
  );
  if (row !== undefined) trade.node.value = row.trade;
  const { name, readName, phone, email } = contactFields('forn', row);
  const served = el('fieldset', 'field');
  // Required, starred as `fieldOf` does (audit M10).
  served.append(el('legend', 'field-label', PAY.required(TEXT.served)));
  const ticks = view.apartments.map((a) => {
    const box = el('input');
    box.type = 'checkbox';
    box.id = `forn-app-${a.id}`;
    box.checked = row === undefined ? a.id === view.apartmentId : row.apartmentIds.includes(a.id);
    const label = el('label', 'check-row');
    label.append(box, a.name);
    served.append(label);
    return [a.id, box] as const;
  });
  const servedError = el('p', 'field-error');
  servedError.id = 'forn-appartamenti-errore';
  servedError.setAttribute('role', 'alert');
  served.append(servedError);
  served.setAttribute('aria-describedby', servedError.id);
  // The group takes the focus when it stops the save (`formPanel` goes to the first invalid).
  served.tabIndex = -1;
  const readServed = (): string[] | null => {
    const ids = ticks.filter(([, box]) => box.checked).map(([id]) => id);
    servedError.textContent = ids.length === 0 ? TEXT.chooseApartment : '';
    if (ids.length === 0) served.setAttribute('aria-invalid', 'true');
    else served.removeAttribute('aria-invalid');
    return ids.length === 0 ? null : ids;
  };
  const notesInput = el('textarea');
  notesInput.value = row?.notes ?? '';
  notesInput.rows = 3;
  const notes = fieldOf('forn-note', TEXT.notes, notesInput, {
    help: TEXT.notesHelp,
  });
  // R566: the image of a supplier already saved, changed at once as in its row.
  const image: HTMLElement[] = [];
  if (row !== undefined && avatarOf !== undefined) {
    const wrap = el('div', 'field');
    wrap.append(
      el('span', 'field-label', TEXT.image),
      avatarOf({ kind: 'contact', id: row.id }, row.name, {
        className: 'condo-avatar',
        editable: true,
      }),
    );
    image.push(wrap);
  }
  return formPanel({
    title: TEXT.supplierTitle(row?.name),
    fields: [...image, trade.wrap, name.wrap, phone.wrap, email.wrap, served, notes.wrap],
    submit: TEXT.save,
    run: () => {
      const v = { trade: trade.read(), name: readName(), apartmentIds: readServed() };
      if (v.trade === null || v.name === null || v.apartmentIds === null) return;
      const more = { phone: phone.read(), email: email.read(), notes: notesInput.value.trim() };
      return gone(
        actions,
        actions.saveSupplier({
          ...(row === undefined ? {} : { id: row.id }),
          trade: v.trade,
          name: v.name,
          ...(more.phone === undefined ? {} : { phone: more.phone }),
          ...(more.email === undefined ? {} : { email: more.email }),
          ...(more.notes === '' ? {} : { notes: more.notes }),
          apartmentIds: v.apartmentIds,
        }),
      );
    },
    actions: { toast: actions.toast, reload: actions.refresh },
    onClose,
  });
}

/** «Fornitori»: the utilities from the bills, then the contacts typed by hand. */
function suppliersSection(
  view: CondoView,
  actions: CondoActions,
  writable: boolean,
  /** Closes the panel open above, so one form is open at a time. */
  closeOther: () => void,
  avatarOf?: AvatarOf,
): { section: HTMLElement; close: () => void } {
  const section = el('section', 'condo-suppliers');
  const slot = el('div', 'payables-slot');
  const open = (row: CondoSupplier | undefined, opener: HTMLElement): void => {
    closeOther();
    const panel = supplierPanel(
      view,
      actions,
      row,
      () => {
        slot.replaceChildren();
        opener.focus();
      },
      avatarOf,
    );
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const add = el('button', 'btn btn-secondary', TEXT.addSupplier);
  add.type = 'button';
  add.disabled = !writable;
  add.addEventListener('click', () => open(undefined, add));
  const heading = el('div', 'condo-heading');
  const title = el('h2', '', TEXT.suppliers);
  title.tabIndex = -1;
  heading.append(title, add);
  const hired = el('h3', '', TEXT.hired);
  const rows: HTMLElement[] = [];
  if (view.suppliers.length === 0) {
    rows.push(el('p', 'muted', TEXT.noContacts));
  } else {
    const list = el('ul', 'list');
    for (const s of view.suppliers) {
      const title = `${TEXT.trades[s.trade]} · ${s.name}`;
      const detail = [s.phone, s.email, s.others.length === 0 ? undefined : TEXT.also(s.others)]
        .filter((t) => t !== undefined)
        .join(' · ');
      // R566: the image of the supplier; its trade stays in the words.
      const face =
        avatarOf?.({ kind: 'contact', id: s.id }, s.name, {
          className: 'condo-avatar',
          editable: true,
        }) ?? TRADE_ICONS[s.trade];
      const row = supplierRow(title, detail, face);
      if (writable) {
        row.append(
          rowMenu(title, [
            [TEXT.edit, (opener) => open(s, opener), 'edit'],
            // R82: a logical removal asks nothing; «Annulla» in its message and in Cronologia.
            [
              TEXT.remove,
              () => carry(gone(actions, actions.removeSupplier(s.id)), actions),
              'remove',
            ],
          ]),
        );
      }
      list.append(row);
    }
    rows.push(list);
  }
  section.append(heading, slot, ...utilitiesGroup(view, actions, writable), hired, ...rows);
  return { section, close: () => slot.replaceChildren() };
}

// --- «Amministratore» --------------------------------------------------------------------------

type Manager = CondoView['administrators'][number];

/** The panel of an administrator: of the fields of a supplier, the three it has too. */
function managerPanel(
  view: CondoView,
  actions: CondoActions,
  row: Manager | undefined,
  onClose: () => void,
): HTMLElement {
  const { name, readName, phone, email } = contactFields('amm', row);
  return formPanel({
    title: row === undefined ? TEXT.managerTitle : TEXT.supplierTitle(row.name),
    fields: [name.wrap, phone.wrap, email.wrap],
    submit: TEXT.save,
    run: () => {
      const v = { name: readName(), phone: phone.read(), email: email.read() };
      if (v.name === null) return;
      return gone(
        actions,
        actions.saveAdministrator({
          ...(row === undefined ? {} : { id: row.id }),
          apartmentId: view.apartmentId,
          name: v.name,
          ...(v.phone === undefined ? {} : { phone: v.phone }),
          ...(v.email === undefined ? {} : { email: v.email }),
        }),
      );
    },
    actions: { toast: actions.toast, reload: actions.refresh },
    onClose,
  });
}

/** «Amministratore»: its card and, under it, the place of its panel. */
function managerCard(
  view: CondoView,
  actions: CondoActions,
  writable: boolean,
  /** Closes the panels open elsewhere, so one form is open at a time. */
  closeOthers: () => void,
): { nodes: HTMLElement[]; title: HTMLElement; close: () => void } {
  // After a write of the card the tab is read again with the keyboard on its title, not on
  // «Fornitori».
  const here: CondoActions = { ...actions, refresh: () => actions.refresh('manager') };
  const slot = el('div', 'payables-slot');
  const open = (row: Manager | undefined, opener: HTMLElement): void => {
    closeOthers();
    const panel = managerPanel(view, here, row, () => {
      slot.replaceChildren();
      opener.focus();
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const card = el('section', 'card');
  const title = el('h3', '', TEXT.manager);
  title.tabIndex = -1;
  card.append(title);
  // One from the app; several written by the command line are all listed.
  if (view.administrators.length === 0) {
    const add = el('button', 'btn btn-secondary', TEXT.addManager);
    add.type = 'button';
    add.disabled = !writable;
    add.addEventListener('click', () => open(undefined, add));
    // In a box of its own: the card would stretch the button to its width.
    const box = el('div');
    box.append(add);
    card.append(el('p', 'muted', TEXT.noManager), box);
  }
  for (const a of view.administrators) {
    const row = el('div', 'bill-cell');
    const text = el('span', 'bill-text');
    // The other apartments it is of, as a supplier row: «Modifica» and «Togli» act on all.
    const contact = [a.phone, a.email, a.others.length === 0 ? undefined : TEXT.also(a.others)]
      .filter((v) => v !== undefined)
      .join(' · ');
    text.append(el('span', 'list-title-plain', a.name));
    if (contact !== '') text.append(el('span', 'list-detail', contact));
    row.append(categoryTile(TEXT.condo, 'condominium'), text);
    if (writable) {
      row.append(
        rowMenu(a.name, [
          [TEXT.edit, (opener) => open(a, opener), 'edit'],
          // As a supplier (R82): asks nothing; «Annulla» in its message and in Cronologia.
          [TEXT.remove, () => carry(gone(here, here.removeAdministrator(a.id)), here), 'remove'],
        ]),
      );
    }
    card.append(row);
  }
  return { nodes: [card, slot], title, close: () => slot.replaceChildren() };
}

/** Draws the tab into `outlet`, replacing what was there. */
export function renderCondo(outlet: HTMLElement, state: CondoState): void {
  outlet.classList.add('condo');
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', TEXT.loading);
    status.setAttribute('role', 'status');
    outlet.replaceChildren(
      status,
      placeholder('placeholder-card'),
      placeholder('placeholder-table'),
    );
    return;
  }
  outlet.removeAttribute('aria-busy');
  if (state.kind === 'error') {
    outlet.replaceChildren(failure(state));
    return;
  }
  if (state.kind === 'missing') {
    outlet.replaceChildren(el('p', 'muted', TEXT.missing));
    return;
  }
  const { view, actions } = state;
  const slot = el('div', 'payables-slot');
  const writable = state.writable !== false;
  // One form open at a time: each of the three places closes the other two.
  const manager = managerCard(view, actions, writable, () => {
    slot.replaceChildren();
    suppliers.close();
  });
  const suppliers = suppliersSection(
    view,
    actions,
    writable,
    () => {
      slot.replaceChildren();
      manager.close();
    },
    state.avatarOf,
  );
  const opener = (label: string, primary: boolean, panelOf: Panel): HTMLButtonElement => {
    const open = el('button', primary ? 'btn btn-primary' : 'btn btn-secondary', label);
    open.type = 'button';
    open.addEventListener('click', () => {
      suppliers.close();
      manager.close();
      const panel = panelOf(view, actions, () => {
        slot.replaceChildren();
        open.focus();
      });
      slot.replaceChildren(panel);
      panel.querySelector<HTMLElement>('h2')?.focus();
    });
    return open;
  };
  const bar = el('div', 'condo-bar');
  if (view.esercizi.length > 0) {
    const pill = select(
      TEXT.year,
      view.esercizi.map((e): [string, string] => [e, TEXT.esercizio(e)]),
      (value) => actions.reload(value),
    );
    const node = pill.querySelector('select');
    if (node !== null) node.value = view.esercizio ?? '';
    bar.append(pill);
  }
  if (view.range !== undefined) {
    bar.append(el('span', 'muted', `${day(view.range.from)} – ${day(view.range.to)}`));
  }
  const buttons = el('div', 'condo-buttons');
  if (view.canAddRate) buttons.append(opener(TEXT.addRate, false, ratePanel));
  buttons.append(opener(TEXT.addDocument, true, documentPanel));
  bar.append(buttons);
  // Why «Aggiungi rata» is missing, right under the bar where it would be (audit L7).
  const body: HTMLElement[] = [
    bar,
    ...(view.canAddRate ? [] : [el('p', 'page-note', TEXT.noStart)]),
    slot,
  ];
  if (view.esercizio === undefined) {
    body.push(el('p', 'muted', TEXT.nothing));
  } else {
    const heading = el('div', 'condo-heading');
    heading.append(withInfo(el('h2', '', TEXT.caption), 'condo-rates-info', [TEXT.ratesInfo]));
    body.push(box(view), heading);
    body.push(view.rates.length === 0 ? el('p', 'muted', TEXT.noRates) : ratesTable(view));
    if (view.recoveryAbove) {
      body.push(el('p', 'page-note', TEXT.recoveryAbove));
    }
    body.push(...lines(view));
  }
  body.push(...manager.nodes, ...finalCard(view), suppliers.section);
  outlet.replaceChildren(...body);
  if (state.focus === 'year') bar.querySelector('select')?.focus();
  if (state.focus === 'suppliers') suppliers.section.querySelector<HTMLElement>('h2')?.focus();
  if (state.focus === 'manager') manager.title.focus();
}
