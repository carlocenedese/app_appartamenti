/**
 * «Condominio» of an apartment (Figma 11, plan 60). A view: the figures are the core's, the last
 * row of the table adds up the rows above it.
 */
import { TRADES, formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { legendHeader } from './apartments';
import type { AvatarOf } from './avatar';
import { CATEGORIES, categoryTile, figure, select, voci } from './bills';
import { GONE_SUPPLIER, TRADE_ORDER } from './condo-data';
import type {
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
import { day, el, monthName } from './view-util';

export interface CondoActions {
  addDocument: (input: NewCondoDocument) => Promise<ActionOutcome>;
  addRate: (input: NewCondoRate) => Promise<ActionOutcome>;
  /** `undo`: the operations «Annulla» in the message takes back (R518). */
  toast: (text: string, undo?: readonly string[]) => void;
  /** Reads the tab again, on `esercizio` when given. */
  reload: (esercizio?: string) => void;
  /** R565: reads the tab again in place, after a write of «Fornitori». */
  refresh: () => void;
  /** R565: «Registra da solo» of a supplier profile. */
  autoRegister: (profileId: string, on: boolean) => Promise<ActionOutcome>;
  saveSupplier: (input: SupplierInput) => Promise<ActionOutcome>;
  removeSupplier: (id: string) => Promise<ActionOutcome>;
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
       * (R565): a write of «Fornitori», the keyboard goes back to its title.
       */
      focus?: 'year' | 'suppliers';
    };

const STATES: Record<CondoView['rates'][number]['status'], Signed> = {
  pagata: ['ok', 'Pagata'],
  'importo-diverso': ['partial', 'Importo diverso'],
  'da-verificare': ['todo', 'Da verificare'],
  duplicato: ['todo', 'Addebitata due volte'],
  'senza-addebito': ['late', 'Scaduta senza addebito'],
  'in-programma': ['soon', 'In programma'],
};
const KINDS = { preventivo: 'Preventivo', consuntivo: 'Consuntivo' } as const;

const money = (amount: Cents): HTMLElement =>
  el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));

function box(view: CondoView): HTMLElement {
  const section = el('section', 'rent-box');
  section.setAttribute('aria-label', 'Riepilogo');
  const { document: doc } = view;
  const or = (amount?: Cents): string => (amount === undefined ? '—' : formatEuro(amount));
  const unknown = 'il documento non la dà';
  section.append(
    figure(
      'Totale dell’unità',
      or(doc?.total),
      doc === undefined
        ? 'nessun documento per questo esercizio'
        : `dal ${doc.kind} ${view.esercizio ?? ''}`,
    ),
    figure(
      'Quota conduttore',
      or(doc?.tenants),
      doc === undefined ? '' : doc.tenants === undefined ? unknown : 'agli inquilini',
    ),
    figure(
      'Proprietà',
      or(doc?.owner),
      doc === undefined ? '' : doc.owner === undefined ? unknown : 'non addebitata',
    ),
  );
  return section;
}

function ratesTable(view: CondoView): HTMLElement {
  const th = (label: string, className = ''): HTMLElement => {
    const cell = el('th', className, label);
    cell.scope = 'col';
    return cell;
  };
  // A column with every row empty («—») is not shown (16 Dec 2026).
  const owner = view.rates.some((r) => r.owner !== 0);
  const previous = view.rates.some((r) => r.previous !== 0);
  const headRow = el('tr');
  headRow.append(
    th('Rata'),
    th('Scadenza'),
    th('Importo rata', 'num'),
    ...(owner ? [th('di cui proprietà', 'num')] : []),
    ...(previous ? [th('Conguaglio', 'num')] : []),
    th('Addebito atteso', 'num'),
    legendHeader('Stato', 'condo-legend', legendOf(Object.values(STATES))),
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
      el(
        'span',
        'list-title-plain',
        r.extraordinary ? 'Straordinaria' : `${String(r.index)}ª rata`,
      ),
      el('span', 'list-detail', `da ${monthName(r.from)} a ${monthName(r.to)}`),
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
  const name = el('th', '', 'Totale');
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
  table.append(el('caption', 'visually-hidden', 'Rate dell’esercizio'), thead, body, foot);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);
  return wrap;
}

function lines(view: CondoView): HTMLElement[] {
  const all = view.document?.lines ?? [];
  if (all.length === 0) return [];
  const details = el('details', 'card condo-lines');
  const summary = el('summary', '', 'Dettagli voce per voce');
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
        line.quotaConduttore === undefined
          ? 'quota conduttore non indicata'
          : `quota conduttore ${formatEuro(line.quotaConduttore)}`,
      ),
    );
    row.append(text, money(line.amount));
    list.append(row);
  }
  details.append(summary, list);
  return [details];
}

function cards(view: CondoView): HTMLElement {
  const grid = el('div', 'condo-cards');
  const admin = el('section', 'card');
  admin.append(el('h3', '', 'Amministratore'));
  if (view.administrators.length === 0) {
    admin.append(el('p', 'muted', 'Non è ancora nella rubrica.'));
  }
  for (const a of view.administrators) {
    const row = el('div', 'bill-cell');
    const text = el('span', 'bill-text');
    const contact = [a.phone, a.email].filter((v) => v !== undefined).join(' · ');
    text.append(el('span', 'list-title-plain', a.name));
    if (contact !== '') text.append(el('span', 'list-detail', contact));
    row.append(categoryTile('Condominio', 'condominium'), text);
    admin.append(row);
  }
  grid.append(admin);
  if (view.esercizio === undefined) return grid;
  const final = el('section', 'card');
  final.append(el('h3', '', `Consuntivo ${view.esercizio}`));
  const to = view.differenceTo === 'tenants' ? 'agli inquilini' : 'al proprietario';
  if (!view.hasConsuntivo) {
    final.append(
      el('p', 'list-title-plain', 'Non ancora arrivato'),
      el(
        'p',
        'muted',
        `Quando arriva si vede la differenza col preventivo. Regola dell’appartamento: ${to}.`,
      ),
    );
  } else if (view.difference === undefined) {
    final.append(el('p', 'muted', 'Senza il preventivo non c’è una differenza da mostrare.'));
  } else {
    const line = el('p', 'list-title-plain', 'Differenza col preventivo: ');
    line.append(money(view.difference.difference));
    final.append(line);
    const share = view.difference.conduttore;
    if (share !== undefined) {
      const own = el('p', '', 'Quota conduttore: ');
      own.append(money(share.difference));
      final.append(own);
    }
    final.append(
      el(
        'p',
        'muted',
        `Regola dell’appartamento per la differenza: ${to}. Qui non si scrive nulla.`,
      ),
    );
  }
  grid.append(final);
  return grid;
}

const YEAR = /^\d{4}(-\d{2})?$/;
/** `2026-27` is the year after `2026`: any other second year is a mistake of typing. */
function esercizioField(value?: string): Field<string> {
  const read = (): string | null => {
    const text = input.value.trim();
    const [first = '', second] = text.split('-');
    const good =
      YEAR.test(text) && (second === undefined || Number(second) === (Number(first) + 1) % 100);
    return say(good ? '' : 'Scrivi un esercizio come 2026-27 o 2026.') ? text : null;
  };
  const input = textInput(value ?? '', read);
  const { wrap, say } = fieldOf('condo-esercizio', 'Esercizio', input, {
    required: true,
    help: 'Come 2026-27, o 2026 per quello che comincia nel 2026.',
  });
  return { wrap, read };
}

function choice<T extends string>(
  id: string,
  label: string,
  options: readonly (readonly [T, string])[],
  error: string | ((value: string) => string),
): Field<T> & { node: HTMLSelectElement } {
  const { wrap, node, say } = selectField(id, label, [['', 'Scegli'], ...options], '', {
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
    'Documento',
    [
      ['preventivo', KINDS.preventivo],
      ['consuntivo', KINDS.consuntivo],
    ],
    'Scegli il documento.',
  );
  const year = esercizioField(view.esercizio);
  const total = amountField('condo-totale', true, undefined, {
    label: 'Totale dell’unità',
    zero: true,
  });
  const tenants = amountField('condo-conduttore', false, undefined, {
    label: 'Quota conduttore',
    help: 'Se il documento la dà.',
    zero: true,
  });
  return formPanel({
    title: 'Aggiungi documento',
    about: ['Gli importi di un preventivo o di un consuntivo, come li scrive l’amministratore.'],
    fields: [kind.wrap, year.wrap, total.wrap, tenants.wrap],
    submit: 'Aggiungi documento',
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
    return say(amount === undefined ? 'Scrivi un importo come 48,00 o -48,00.' : '')
      ? (amount as Cents)
      : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf(id, label, input, { help });
  return { wrap, read };
}

const ratePanel: Panel = (view, actions, onClose) => {
  let written: string | undefined;
  const year = esercizioField(view.esercizio);
  const counts = [1, 2, 3, 4, 6, 12].map((n): [string, string] => [String(n), String(n)]);
  const count = choice('condo-rate', 'Rate nell’anno', counts, 'Scegli il numero di rate.');
  const places = Array.from({ length: 12 }, (_, i): [string, string] => [
    String(i + 1),
    `${String(i + 1)}ª`,
  ]);
  const index = choice('condo-rata', 'Quale rata', places, (value) =>
    value === ''
      ? 'Scegli la rata.'
      : count.node.value !== '' && Number(value) > Number(count.node.value)
        ? 'È oltre il numero di rate dell’anno.'
        : '',
  );
  const due = dateField('condo-scadenza', 'Scadenza', '');
  const kind = choice(
    'condo-genere',
    'Genere',
    [
      ['ordinaria', 'Ordinaria'],
      ['straordinaria', 'Straordinaria, tutta della proprietà'],
    ],
    'Scegli il genere.',
  );
  const rata = amountField('condo-importo', true, undefined, {
    label: 'Importo rata',
    help: 'In euro, senza il conguaglio dell’anno prima.',
    zero: true,
  });
  const owner = amountField('condo-proprieta', true, undefined, {
    label: 'Quota della proprietà nell’anno',
    help: 'Il totale dell’anno, uguale in ogni rata dell’esercizio. Anche 0,00.',
    zero: true,
  });
  const previous = signedField(
    'condo-conguaglio',
    'Conguaglio dell’anno prima',
    'Con il meno se è un credito.',
  );
  return formPanel({
    title: 'Aggiungi rata',
    about: ['Una rata alla volta, come nel piano dell’amministratore.'],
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
    submit: 'Aggiungi rata',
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

const AUTO_INFO =
  'Vale per questo fornitore in tutti gli appartamenti. Spento: Robin chiede sempre conferma.';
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
    if (!outcome.ok && outcome.text === GONE_SUPPLIER) actions.refresh();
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
    () => {
      undo?.();
      actions.toast(AGAIN);
    },
  );
}

function utilitiesGroup(view: CondoView, actions: CondoActions, writable: boolean): HTMLElement[] {
  const head = el('h3', '', 'Utenze (dalle bollette)');
  const short =
    view.utilitiesIncomplete === true
      ? [
          el(
            'p',
            'page-note',
            'Alcuni dati dei fornitori non si leggono: qui può mancare un fornitore.',
          ),
        ]
      : [];
  if (view.utilities.length === 0) {
    return [head, ...short, el('p', 'muted', 'Ancora nessuna bolletta per questo appartamento.')];
  }
  const list = el('ul', 'list');
  for (const [index, u] of view.utilities.entries()) {
    const [word, icon] = CATEGORIES[u.category];
    const state =
      u.profile === undefined
        ? undefined
        : u.profile.status === 'confermato'
          ? 'fidato'
          : 'da confermare una volta';
    const detail = [
      u.lastBill === undefined ? undefined : `Ultima bolletta ${day(u.lastBill)}`,
      state,
    ]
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
      label.append(box, 'Registra da solo');
      box.setAttribute('aria-label', `Registra da solo: ${u.supplier} · ${word}`);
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

function supplierPanel(
  view: CondoView,
  actions: CondoActions,
  row: CondoSupplier | undefined,
  onClose: () => void,
  avatarOf?: AvatarOf,
): HTMLElement {
  const trade = choice(
    'forn-mestiere',
    'Mestiere',
    TRADE_ORDER.map((t): [Trade, string] => [t, TRADES[t]]),
    'Scegli il mestiere.',
  );
  if (row !== undefined) trade.node.value = row.trade;
  const optional = (id: string, label: string, value?: string) => {
    const input = textInput(value ?? '', () => undefined);
    const { wrap } = fieldOf(id, label, input);
    return { wrap, read: () => input.value.trim() || undefined, input };
  };
  const nameInput = textInput(row?.name ?? '', () => readName());
  const name = fieldOf('forn-nome', 'Nome', nameInput, { required: true });
  const readName = (): string | null => {
    const text = nameInput.value.trim();
    return name.say(text === '' ? 'Scrivi il nome.' : '') ? text : null;
  };
  const phone = optional('forn-telefono', 'Telefono', row?.phone);
  phone.input.type = 'tel';
  const email = optional('forn-email', 'Email', row?.email);
  email.input.type = 'email';
  const served = el('fieldset', 'field');
  served.append(el('legend', 'field-label', 'Appartamenti serviti *'));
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
    servedError.textContent = ids.length === 0 ? 'Scegli almeno un appartamento.' : '';
    if (ids.length === 0) served.setAttribute('aria-invalid', 'true');
    else served.removeAttribute('aria-invalid');
    return ids.length === 0 ? null : ids;
  };
  const notesInput = el('textarea');
  notesInput.value = row?.notes ?? '';
  notesInput.rows = 3;
  const notes = fieldOf('forn-note', 'Note', notesInput, {
    help: 'Riservate ai proprietari: interventi, costi, orari.',
  });
  // R566: the image of a supplier already saved, changed at once as in its row.
  const image: HTMLElement[] = [];
  if (row !== undefined && avatarOf !== undefined) {
    const wrap = el('div', 'field');
    wrap.append(
      el('span', 'field-label', 'Immagine'),
      avatarOf({ kind: 'contact', id: row.id }, row.name, {
        className: 'condo-avatar',
        editable: true,
      }),
    );
    image.push(wrap);
  }
  return formPanel({
    title: row === undefined ? 'Aggiungi fornitore' : `Modifica · ${row.name}`,
    fields: [...image, trade.wrap, name.wrap, phone.wrap, email.wrap, served, notes.wrap],
    submit: 'Salva',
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
  const add = el('button', 'btn btn-secondary', '+ Aggiungi fornitore');
  add.type = 'button';
  add.disabled = !writable;
  add.addEventListener('click', () => open(undefined, add));
  const heading = el('div', 'condo-heading');
  const title = el('h2', '', 'Fornitori');
  title.tabIndex = -1;
  heading.append(title, add);
  const hired = el('h3', '', 'Manutenzione e altri contatti');
  const rows: HTMLElement[] = [];
  if (view.suppliers.length === 0) {
    rows.push(
      el(
        'p',
        'muted',
        'Nessun contatto. Aggiungi l’idraulico o l’elettricista di fiducia con «+ Aggiungi fornitore».',
      ),
    );
  } else {
    const list = el('ul', 'list');
    for (const s of view.suppliers) {
      const title = `${TRADES[s.trade]} · ${s.name}`;
      const detail = [
        s.phone,
        s.email,
        s.others.length === 0 ? undefined : `anche ${s.others.join(', ')}`,
      ]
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
            ['Modifica', (opener) => open(s, opener)],
            // R82: a logical removal asks nothing; «Annulla» in its message and in Cronologia.
            ['Togli', () => carry(gone(actions, actions.removeSupplier(s.id)), actions)],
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

/** Draws the tab into `outlet`, replacing what was there. */
export function renderCondo(outlet: HTMLElement, state: CondoState): void {
  outlet.classList.add('condo');
  if (state.kind === 'loading') {
    outlet.setAttribute('aria-busy', 'true');
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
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
    outlet.replaceChildren(el('p', 'muted', 'Questo appartamento non è nel gruppo.'));
    return;
  }
  const { view, actions } = state;
  const slot = el('div', 'payables-slot');
  const suppliers = suppliersSection(
    view,
    actions,
    state.writable !== false,
    () => slot.replaceChildren(),
    state.avatarOf,
  );
  const opener = (label: string, primary: boolean, panelOf: Panel): HTMLButtonElement => {
    const open = el('button', primary ? 'btn btn-primary' : 'btn btn-secondary', label);
    open.type = 'button';
    open.addEventListener('click', () => {
      suppliers.close();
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
      'Esercizio',
      view.esercizi.map((e): [string, string] => [e, `Esercizio ${e}`]),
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
  if (view.canAddRate) buttons.append(opener('Aggiungi rata', false, ratePanel));
  buttons.append(opener('Aggiungi documento', true, documentPanel));
  bar.append(buttons);
  const body: HTMLElement[] = [bar, slot];
  if (view.esercizio === undefined) {
    body.push(el('p', 'muted', 'Non c’è ancora nessun documento e nessuna rata del condominio.'));
  } else {
    const heading = el('div', 'condo-heading');
    heading.append(
      withInfo(el('h2', '', 'Rate dell’esercizio'), 'condo-rates-info', [
        'Una rata entra nel conguaglio quando l’addebito è nell’estratto conto.',
      ]),
    );
    body.push(box(view), heading);
    body.push(
      view.rates.length === 0
        ? el('p', 'muted', 'Nessuna rata per questo esercizio.')
        : ratesTable(view),
    );
    if (view.recoveryAbove) {
      body.push(
        el(
          'p',
          'page-note',
          'Un recupero dagli inquilini supera la spesa da cui viene: va corretto.',
        ),
      );
    }
    body.push(...lines(view));
  }
  if (!view.canAddRate) {
    body.push(
      el(
        'p',
        'page-note',
        'Per aggiungere le rate serve il mese in cui comincia l’esercizio del condominio di questo appartamento.',
      ),
    );
  }
  body.push(cards(view), suppliers.section);
  outlet.replaceChildren(...body);
  if (state.focus === 'year') bar.querySelector('select')?.focus();
  if (state.focus === 'suppliers') suppliers.section.querySelector<HTMLElement>('h2')?.focus();
}
