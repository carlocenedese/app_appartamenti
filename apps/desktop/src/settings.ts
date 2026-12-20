/**
 * «Impostazioni» (Figma 18, plan 55): one page, its cards one after the other in a single column
 * (no side menu since 16 Dec 2026). The numbers are changed in the house panel, inside their card.
 */
import { localTime } from './folder-status';
import { failure, placeholder } from './home';
import { OUTGOING_KINDS } from './movements';
import type { HomeState } from './home';
import { fieldOf, formPanel, textInput, yearField } from './payables';
import type { Field } from './payables';
import type { AvatarOf } from './avatar';
import type { ActionOutcome } from './settlement-data';
import type { MetricLimits, RuleRow, SettingsView, ThresholdRow } from './settings-data';
import { signOf } from './signs';
import { screenDate } from './review-model';
import { withInfo } from './info-tip';
import { el, formatPercent } from './view-util';

export interface SettingsActions {
  tolerance: (bp: number | null) => Promise<ActionOutcome>;
  thresholds: (input: {
    apartmentId?: string;
    giallo: MetricLimits;
    rosso: MetricLimits;
  }) => Promise<ActionOutcome>;
  rate: (input: { year: string; bp: number }) => Promise<ActionOutcome>;
  /** «Togli» of a remembered rule (plan 63). */
  removeRule: (rule: RuleRow) => Promise<ActionOutcome>;
  /** The thresholds of an apartment's own: it goes back to the common ones (plan 85). */
  removeThresholds: (apartmentId: string) => Promise<ActionOutcome>;
  /** A legal rate of a year (plan 85). */
  removeRate: (year: string) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  /** Something of `section` was written. */
  reload: (section: string) => void;
  /** The group folders of this computer (plan 104); absent with invented data. */
  groups?: GroupActions;
}

export interface GroupRow {
  folder: string;
  /** `groupLabel` of the entry; for the open group the name read now (`view.groupName`). */
  label: string;
  userName?: string;
  current: boolean;
}
export interface GroupActions {
  /** Checks, saves and reloads (`switchGroup` + `reloadWindow`); a refusal comes back as its text. */
  open: (folder: string) => Promise<ActionOutcome>;
  /** The dialog, `checkGroupFolder`, `relocateGroup`; `undefined` when the dialog is cancelled. */
  relocate: (folder: string) => Promise<ActionOutcome | undefined>;
  forget: (folder: string) => Promise<ActionOutcome>;
  /** «Aggiungi cartella»: `#primo-avvio-altra` and a reload, as `onOtherFolder` of the Home. */
  add: () => void;
}

interface Ready {
  kind: 'ready';
  view: SettingsView;
  /** Where the folder is on this computer; absent with invented data. */
  folder?: string;
  /** The groups this computer knows, the open one included; absent with invented data. */
  groups?: readonly GroupRow[];
  /** Nothing keeps the folder from being written. */
  writable: boolean;
  actions: SettingsActions;
  /** Drawn after a save: the section it was of, where the person goes on. */
  focus?: string;
  /** R566: the image of each person, changed by pressing it; absent: the initial. */
  avatarOf?: AvatarOf;
}
export type SettingsState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

/** A card of the page that is not read from the folder (updates, appearance). */
export interface ExtraCard {
  id: string;
  card: HTMLElement;
}

const METRICS = [
  ['consumption', 'Consumo'],
  ['amount', 'Importo'],
  ['unitPrice', 'Prezzo unitario'],
] as const;

/** Basis points, or `undefined` for an empty box: an empty threshold is none, never zero. */
export function percentField(
  id: string,
  label: string,
  value: number | undefined,
  more: { max?: number; required?: boolean; help?: string } = {},
): Field<number | undefined> {
  const { max } = more;
  const read = (): number | undefined | null => {
    const text = input.value.trim();
    if (text === '') {
      return say(more.required === true ? 'Scrivi una percentuale, come 2,50.' : '')
        ? undefined
        : null;
    }
    const match = /^(\d{1,5})(?:,(\d{1,2}))?%?$/.exec(text);
    const bp =
      match === null ? undefined : Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
    if (bp === undefined) {
      say('Scrivi una percentuale con la virgola, come 2,50.');
      return null;
    }
    return say(max !== undefined && bp > max ? `Al massimo ${formatPercent(max)}.` : '')
      ? bp
      : null;
  };
  const input = textInput(value === undefined ? '' : formatPercent(value).slice(0, -1), read);
  input.inputMode = 'decimal';
  const { wrap, say } = fieldOf(id, label, input, {
    ...(more.required === true ? { required: true } : {}),
    ...(more.help === undefined ? {} : { help: more.help }),
  });
  return { wrap, read };
}

/** «consumo 20,00% · importo 15,00%», or what an empty level says. */
function levelText(limits: MetricLimits): string {
  const parts = METRICS.flatMap(([key, label]) => {
    const bp = limits[key];
    return bp === undefined ? [] : [`${label.toLowerCase()} ${formatPercent(bp)}`];
  });
  return parts.length === 0 ? 'nessuna soglia' : parts.join(' · ');
}

const thresholdText = (row: ThresholdRow): string =>
  row.limits === undefined
    ? row.apartmentId === undefined
      ? 'Non impostate: nessun allarme per gli appartamenti senza soglie proprie.'
      : 'Come tutti'
    : `Giallo: ${levelText(row.limits.giallo)}. Rosso: ${levelText(row.limits.rosso)}.`;

function settingRow(name: string, help: string, ...more: HTMLElement[]): HTMLElement {
  const row = el('div', 'setting');
  const text = el('div', 'setting-text');
  text.append(el('p', 'setting-name', name), el('p', 'setting-help', help));
  row.append(text, ...more);
  return row;
}

export function renderSettings(
  outlet: HTMLElement,
  state: SettingsState,
  extras: readonly ExtraCard[],
): void {
  // The cards of this computer stay usable while the folder is read: the focus stays with them.
  const held = outlet.contains(document.activeElement) ? document.activeElement : null;
  outlet.classList.add('settings');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const headText = el('div', 'page-head-text');
  const heading = el('h1', '', 'Impostazioni');
  heading.tabIndex = -1;
  headText.append(
    withInfo(heading, 'impostazioni-info', [
      'Valgono per tutto il gruppo, salvo aspetto, aggiornamenti e cartella locale, che sono di questo computer.',
    ]),
  );
  head.append(headText);

  const sections: { id: string; cards: HTMLElement[] }[] = [];
  const cards = el('div', 'settings-cards');
  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', 'Caricamento dei dati…');
    status.setAttribute('role', 'status');
    cards.append(status, placeholder('placeholder-table'));
  } else if (state.kind === 'error') {
    // What belongs to this computer stays below: it does not need the folder.
    cards.append(failure(state));
  } else {
    sections.push(
      { id: 'cartella', cards: [folderCard(state), peopleCard(state)] },
      { id: 'regole', cards: [toleranceCard(state)] },
      { id: 'soglie', cards: [thresholdsCard(state)] },
      { id: 'tassi', cards: [ratesCard(state)] },
      // R574: with no remembered rule the card is not drawn.
      { id: 'ricordate', cards: state.view.rules.length === 0 ? [] : [rulesCard(state)] },
    );
  }
  for (const { id, card } of extras) sections.push({ id, cards: [card] });
  for (const section of sections) cards.append(...section.cards);
  outlet.replaceChildren(head, cards);
  if (held instanceof HTMLElement && held.isConnected) held.focus({ preventScroll: true });
  // Opened for a section (after a save, or from the «Aggiorna» banner): its card, title focused.
  const focus = state.kind === 'ready' ? state.focus : undefined;
  const first = sections.find((section) => section.id === focus)?.cards[0];
  const title = first?.querySelector<HTMLElement>('h2');
  if (first === undefined || title === null || title === undefined) {
    // The card of the section is gone (the last remembered rule taken away): the page's title.
    if (focus !== undefined) heading.focus({ preventScroll: true });
    return;
  }
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
  first.scrollIntoView({ block: 'start' });
}

/** A small button that runs `run` and tells its outcome; a good one draws the section again. */
function groupButton(
  state: Ready,
  label: string,
  name: string,
  run: () => Promise<ActionOutcome | undefined>,
  quiet = false,
): HTMLButtonElement {
  const button = el('button', 'btn btn-small btn-outline', label);
  button.type = 'button';
  button.setAttribute('aria-label', `${label}: ${name}`);
  const { toast, reload } = panelActions(state, 'cartella');
  button.addEventListener('click', () => {
    button.disabled = true;
    run().then(
      (outcome) => {
        button.disabled = false;
        button.focus();
        if (outcome === undefined) return;
        // A good «Apri» reloads the window: nothing to say.
        if (!(quiet && outcome.ok)) toast(outcome.text);
        if (outcome.ok && !quiet) reload();
      },
      () => {
        toast('Non è stato possibile: riprova.');
        button.disabled = false;
        button.focus();
      },
    );
  });
  return button;
}

function folderCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  // R574: one sign, on the folder in use; what it means (in use, and whether it can be written) is
  // its name, on hover and for screen readers. A folder that needs something says what in the band
  // at the top of the page.
  const signed = (row: HTMLElement, current: boolean): HTMLElement => {
    const place = el('span', 'settings-sign');
    if (current) {
      place.append(
        signOf(
          state.writable
            ? ['ok', 'In uso · cartella leggibile e scrivibile']
            : ['todo', 'In uso · cartella da controllare'],
        ),
      );
    }
    row.prepend(place);
    return row;
  };
  const head = el('div', 'settings-head');
  head.append(el('h2', '', 'Cartelle dei gruppi'));
  card.append(head);
  const group = state.actions.groups;
  if (state.groups === undefined || group === undefined) {
    card.append(
      signed(
        settingRow(
          state.view.groupName,
          state.folder === undefined
            ? 'Dati inventati: nessuna cartella su questo computer.'
            : `${state.folder} · percorso di questo computer. Dropbox deve tenere i file «sempre su questo dispositivo».`,
        ),
        true,
      ),
    );
    return card;
  }
  const add = el('button', 'btn btn-small btn-outline', 'Aggiungi cartella');
  add.type = 'button';
  add.addEventListener('click', group.add);
  head.append(add);
  const slot = el('div', 'payables-slot');
  const rows = [...state.groups].sort((a, b) => Number(b.current) - Number(a.current));
  for (const row of rows) {
    const buttons = el('div', 'setting-actions');
    if (!row.current && rows.length > 1) {
      buttons.append(groupButton(state, 'Apri', row.label, () => group.open(row.folder), true));
    }
    buttons.append(
      groupButton(state, 'Cambia posizione', row.label, () => group.relocate(row.folder)),
    );
    if (!row.current && rows.length > 1) {
      buttons.append(
        opener("Togli dall'elenco", row.label, slot, (close) =>
          forgetPanel(state, row, group, close),
        ),
      );
    }
    card.append(
      signed(
        settingRow(
          row.label,
          row.userName === undefined ? row.folder : `${row.folder} · tu sei ${row.userName}`,
          buttons,
        ),
        row.current,
      ),
    );
  }
  card.append(slot);
  return card;
}

/** «Togli dall'elenco»: asks first; the files stay where they are. */
function forgetPanel(
  state: Ready,
  row: GroupRow,
  group: GroupActions,
  close: () => void,
): HTMLElement {
  const panel = el('section', 'card settle-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'togli-titolo');
  const title = el('h2', '', `Togli «${row.label}» dall'elenco`);
  title.id = 'togli-titolo';
  title.tabIndex = -1;
  const cancel = el('button', 'btn btn-secondary', 'Annulla');
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const take = groupButton(state, "Togli dall'elenco", row.label, () => group.forget(row.folder));
  take.className = 'btn btn-danger';
  take.textContent = "Togli dall'elenco";
  take.removeAttribute('aria-label');
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, take);
  panel.append(
    title,
    el(
      'p',
      'setting-help',
      'Robin dimentica questa cartella su questo computer. I file restano dove sono.',
    ),
    buttons,
  );
  return panel;
}

function peopleCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  // How a person is added: in the «i» beside the title (R573).
  card.append(
    withInfo(el('h2', '', 'Persone del gruppo'), 'persone-info', [
      'Per aggiungere una persona, condividi la cartella del gruppo: aprendo Robin sceglierà «Apri una cartella di Robin». Non servono password.',
    ]),
  );
  for (const person of state.view.people) {
    // R566: a button that changes it where the folder can be written; else beside the name, hidden.
    const avatar =
      state.avatarOf?.({ kind: 'user', id: person.id }, person.name, { editable: true }) ??
      el('span', 'avatar', ([...person.name][0] ?? '').toLocaleUpperCase('it'));
    if (avatar.classList.contains('avatar')) avatar.setAttribute('aria-hidden', 'true');
    const last =
      person.lastAt === undefined
        ? 'nessuna modifica'
        : `ultima modifica ${localTime(person.lastAt)}`;
    const row = settingRow(person.name, person.you ? `questo computer · ${last}` : last);
    row.prepend(avatar);
    if (person.you) {
      const you = el('span', 'settings-you');
      you.append(signOf(['ok', 'Sei tu']), el('span', '', 'Sei tu'));
      row.append(you);
    }
    card.append(row);
  }
  return card;
}

const panelActions = (
  { actions }: Ready,
  section: string,
): { toast: (text: string) => void; reload: () => void } => ({
  toast: actions.toast,
  reload: () => actions.reload(section),
});

/** «Togli»: one undoable write, said in a message; no panel and no confirmation (plan 63). */
function remover(
  state: Ready,
  section: string,
  label: string,
  name: string,
  run: () => Promise<ActionOutcome>,
): HTMLButtonElement {
  const button = el('button', 'btn btn-small btn-danger', label);
  button.type = 'button';
  button.setAttribute('aria-label', name);
  const { toast, reload } = panelActions(state, section);
  button.addEventListener('click', () => {
    button.disabled = true;
    run().then(
      (outcome) => {
        toast(outcome.text);
        if (outcome.ok) reload();
        else button.disabled = false;
      },
      () => {
        toast('Non è stato possibile: riprova.');
        button.disabled = false;
      },
    );
  });
  return button;
}

/** The panel of the page: one at a time; closing it gives the keyboard back to its button. */
function opener(
  label: string,
  name: string,
  slot: HTMLElement,
  panelOf: (close: () => void) => HTMLElement,
): HTMLButtonElement {
  const button = el('button', 'btn btn-small btn-outline', label);
  button.type = 'button';
  button.setAttribute('aria-label', `${label}: ${name}`);
  button.addEventListener('click', () => {
    for (const other of document.querySelectorAll('.settings .payables-slot')) {
      other.replaceChildren();
    }
    const panel = panelOf(() => {
      slot.replaceChildren();
      button.focus();
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  });
  return button;
}

function toleranceCard(state: Ready): HTMLElement {
  const { imuTolerance } = state.view;
  const card = el('section', 'card');
  const slot = el('div', 'payables-slot');
  const button = opener('Modifica', 'Tolleranza dell’F24 dell’IMU', slot, (close) => {
    const field = percentField(
      'impostazione-tolleranza',
      'Tolleranza',
      imuTolerance.isDefault ? undefined : imuTolerance.bp,
      {
        max: 10000,
        help: 'In percentuale dell’importo atteso, come 1,00. Vuota: il valore di partenza.',
      },
    );
    return formPanel({
      title: 'Tolleranza dell’F24 dell’IMU',
      // Its reach is said where the change is made (R542).
      intro: 'Vale per tutto il gruppo, anche per gli F24 già assegnati alle rate.',
      fields: [field.wrap],
      submit: 'Salva',
      allOptional: true,
      run: () => {
        const bp = field.read();
        return bp === null ? undefined : state.actions.tolerance(bp ?? null);
      },
      actions: panelActions(state, 'regole'),
      onClose: close,
    });
  });
  card.append(
    el('h2', '', 'Regole e controlli'),
    settingRow(
      'Tolleranza dell’F24 dell’IMU',
      `${formatPercent(imuTolerance.bp)}${imuTolerance.isDefault ? ' (valore di partenza)' : ''} · quanto un F24 può scostarsi dalla rata attesa (o dal totale dell’anno, se c’è solo quello) e valere lo stesso.`,
      button,
    ),
    slot,
  );
  return card;
}

function thresholdsCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  card.append(
    el('h2', '', 'Soglie dei consumi'),
    el(
      'p',
      'setting-help',
      'Quanto una bolletta può scostarsi dalle precedenti, in più o in meno, prima di diventare gialla o rossa. Una bolletta oltre soglia si conferma a mano. Un appartamento con soglie sue non usa quelle comuni, finché non le togli.',
    ),
  );
  const slot = el('div', 'payables-slot');
  for (const row of state.view.thresholds) {
    // An apartment on the common ones gets its own with «Soglie proprie» (16 Dec 2026).
    const own = row.apartmentId === undefined || row.limits !== undefined;
    const button = opener(
      own ? 'Modifica' : 'Soglie proprie',
      `soglie di ${row.name}`,
      slot,
      (close) => {
        const levels = (['giallo', 'rosso'] as const).map((level) => ({
          level,
          fields: METRICS.map(
            ([key, label]) =>
              [
                key,
                percentField(
                  `soglia-${level}-${key}`,
                  `${level === 'giallo' ? 'Giallo' : 'Rosso'} · ${label}`,
                  row.limits?.[level][key],
                ),
              ] as const,
          ),
        }));
        const read = (at: number): MetricLimits | null => {
          const out: MetricLimits = {};
          let good = true;
          for (const [key, field] of levels[at]?.fields ?? []) {
            const bp = field.read();
            if (bp === null) good = false;
            else if (bp !== undefined) out[key] = bp;
          }
          return good ? out : null;
        };
        const grid = el('div', 'settings-levels');
        for (const { fields } of levels) {
          const column = el('div', 'settings-level');
          column.append(...fields.map(([, field]) => field.wrap));
          grid.append(column);
        }
        return formPanel({
          title: `Soglie dei consumi · ${row.name}`,
          intro:
            row.apartmentId === undefined
              ? 'In percentuale, come 20,00. Vuota: nessuna soglia. Valgono per gli appartamenti senza soglie proprie.'
              : 'In percentuale, come 20,00. Vuota: nessuna soglia. Salvando, questo appartamento non usa più le soglie comuni, anche se lasci tutto vuoto.',
          fields: [grid],
          submit: 'Salva',
          allOptional: true,
          run: () => {
            const giallo = read(0);
            const rosso = read(1);
            return giallo === null || rosso === null
              ? undefined
              : state.actions.thresholds({
                  ...(row.apartmentId === undefined ? {} : { apartmentId: row.apartmentId }),
                  giallo,
                  rosso,
                });
          },
          actions: panelActions(state, 'soglie'),
          onClose: close,
        });
      },
    );
    const { apartmentId } = row;
    card.append(
      settingRow(
        row.name,
        thresholdText(row),
        button,
        // Plan 85: back to the common ones; the common ones are emptied with «Modifica».
        ...(apartmentId === undefined || row.limits === undefined
          ? []
          : [
              remover(
                state,
                'soglie',
                'Togli le soglie proprie',
                `Togli le soglie proprie: ${row.name}`,
                () => state.actions.removeThresholds(apartmentId),
              ),
            ]),
      ),
    );
  }
  card.append(slot);
  return card;
}

function ratesCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  const slot = el('div', 'payables-slot');
  const panel = (close: () => void, row?: { year: string; bp: number }): HTMLElement => {
    const year =
      row === undefined
        ? yearField('tasso-anno', undefined, { label: 'Anno', required: true, help: 'Come 2026.' })
        : undefined;
    const rate = percentField('tasso-valore', 'Tasso', row?.bp, {
      required: true,
      max: 10000,
      help: 'In percentuale, come 2,50.',
    });
    return formPanel({
      title: row === undefined ? 'Aggiungi un tasso legale' : `Tasso legale del ${row.year}`,
      // What it overwrites stays in sight (R542).
      intro: 'Un tasso già scritto per lo stesso anno viene sostituito.',
      about: [
        'Serve agli interessi della caparra. Lo scrivi tu: Robin non lo cerca e non lo conosce.',
      ],
      fields: [...(year === undefined ? [] : [year.wrap]), rate.wrap],
      submit: 'Salva',
      run: () => {
        const chosen = year === undefined ? Number(row?.year) : year.read();
        const bp = rate.read();
        return chosen === null || chosen === undefined || bp === null || bp === undefined
          ? undefined
          : state.actions.rate({ year: String(chosen).padStart(4, '0'), bp });
      },
      actions: panelActions(state, 'tassi'),
      onClose: close,
    });
  };
  card.append(el('h2', '', 'Tasso legale'));
  if (state.view.rates.length === 0) {
    card.append(
      el(
        'p',
        'setting-help',
        'Nessun tasso scritto: senza, gli interessi della caparra non si calcolano.',
      ),
    );
  }
  for (const row of state.view.rates) {
    card.append(
      settingRow(
        row.year,
        `${formatPercent(row.bp)} · interessi della caparra`,
        opener('Modifica', `tasso del ${row.year}`, slot, (close) => panel(close, row)),
        remover(state, 'tassi', 'Togli', `Togli il tasso del ${row.year}`, () =>
          state.actions.removeRate(row.year),
        ),
      ),
    );
  }
  const add = opener('Aggiungi un tasso', 'tasso legale', slot, (close) => panel(close));
  const way = el('div');
  way.append(add);
  card.append(way, slot);
  return card;
}

/** «Utenze di Via dei Tigli 4 · dal conto Conto corrente · dal 01/03/2026». */
function ruleText(rule: RuleRow): string {
  const flats = rule.apartments.join(', ');
  return [
    rule.as === undefined
      ? `F24 dell’IMU${flats === '' ? '' : ` di ${flats}`}`
      : `${OUTGOING_KINDS[rule.as]} di ${flats}`,
    `${rule.incoming ? 'in entrata sul' : 'dal'} conto «${rule.account}»`,
    ...(rule.from === undefined ? [] : [`dal ${screenDate(rule.from)}`]),
    ...(rule.to === undefined ? [] : [`fino al ${screenDate(rule.to)}`]),
  ].join(' · ');
}

function rulesCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  card.append(
    el('h2', '', 'Regole ricordate'),
    el(
      'p',
      'setting-help',
      'Con «Togli» Robin non usa più quella regola: le uscite già classificate restano come sono. Una regola finita perché un’altra ne ha preso il posto resta finita.',
    ),
  );
  for (const rule of state.view.rules) {
    const name = rule.counterparty ?? 'F24 senza controparte';
    const button = remover(state, 'ricordate', 'Togli', `Togli la regola: ${name}`, () =>
      state.actions.removeRule(rule),
    );
    card.append(settingRow(name, ruleText(rule), button));
  }
  return card;
}
