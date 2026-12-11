/**
 * «Impostazioni» (Figma 18, plan 55): one page, with the list of its sections at the side; each
 * entry leads to its card. The numbers are changed in the house panel, inside their card.
 */
import { localTime } from './folder-status';
import { failure, placeholder } from './home';
import { OUTGOING_KINDS } from './movements';
import type { HomeState } from './home';
import { fieldOf, formPanel, textInput, yearField } from './payables';
import type { Field } from './payables';
import type { ActionOutcome } from './settlement-data';
import type { MetricLimits, RuleRow, SettingsView, ThresholdRow } from './settings-data';
import { signOf } from './signs';
import { screenDate } from './review-model';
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
}

interface Ready {
  kind: 'ready';
  view: SettingsView;
  /** Where the folder is on this computer; absent with invented data. */
  folder?: string;
  /** Nothing keeps the folder from being written. */
  writable: boolean;
  actions: SettingsActions;
  /** Drawn after a save: the section it was of, where the person goes on. */
  focus?: string;
}
export type SettingsState = { kind: 'loading' } | Extract<HomeState, { kind: 'error' }> | Ready;

/** A card of the page that is not read from the folder (updates, appearance). */
export interface ExtraCard {
  id: string;
  label: string;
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
      : 'Come «Tutti gli appartamenti».'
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
  const heldLink = held?.classList.contains('settings-link') === true ? held.textContent : null;
  outlet.classList.add('settings');
  if (state.kind === 'loading') outlet.setAttribute('aria-busy', 'true');
  else outlet.removeAttribute('aria-busy');

  const head = el('header', 'page-head');
  const headText = el('div', 'page-head-text');
  const heading = el('h1', '', 'Impostazioni');
  heading.tabIndex = -1;
  headText.append(
    heading,
    el(
      'p',
      'muted',
      'Valgono per tutto il gruppo, salvo aspetto, aggiornamenti e cartella locale, che sono di questo computer.',
    ),
  );
  head.append(headText);

  const sections: { id: string; label: string; cards: HTMLElement[] }[] = [];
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
      { id: 'cartella', label: 'Cartella e utenti', cards: [folderCard(state), peopleCard(state)] },
      { id: 'regole', label: 'Regole e controlli', cards: [toleranceCard(state)] },
      { id: 'soglie', label: 'Soglie dei consumi', cards: [thresholdsCard(state)] },
      { id: 'tassi', label: 'Tasso legale', cards: [ratesCard(state)] },
      { id: 'ricordate', label: 'Regole ricordate', cards: [rulesCard(state)] },
    );
  }
  for (const { id, label, card } of extras) sections.push({ id, label, cards: [card] });

  let focusSection = (): void => undefined;
  const nav = el('nav', 'card settings-nav');
  nav.setAttribute('aria-label', 'Sezioni delle impostazioni');
  for (const section of sections) {
    const [first] = section.cards;
    const button = el('button', 'settings-link', section.label);
    button.type = 'button';
    // A button, not a link: the address of the page is the one of the frame.
    const go = (): void => {
      for (const other of nav.children) other.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'true');
      const title = first?.querySelector<HTMLElement>('h2');
      if (title === null || title === undefined) return;
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      first?.scrollIntoView({ block: 'start' });
    };
    button.addEventListener('click', go);
    if (state.kind === 'ready' && state.focus === section.id) focusSection = go;
    if (nav.childElementCount === 0) button.setAttribute('aria-current', 'true');
    nav.append(button);
    cards.append(...section.cards);
  }
  const body = el('div', 'settings-body');
  body.append(nav, cards);
  outlet.replaceChildren(head, body);
  if (heldLink !== null) {
    for (const link of nav.querySelectorAll('button')) {
      if (link.textContent === heldLink) link.focus({ preventScroll: true });
    }
  } else if (held instanceof HTMLElement && held.isConnected) held.focus({ preventScroll: true });
  focusSection();
}

function folderCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  const status = el('p', 'settings-status');
  // A folder that needs something says what in the band at the top of the page.
  status.append(
    signOf(state.writable ? ['ok', 'In regola'] : ['todo', 'Da controllare']),
    el(
      'span',
      '',
      `${state.writable ? 'Cartella leggibile e scrivibile' : 'Cartella da controllare'} · formato dei dati ${String(state.view.dataFormat)}`,
    ),
  );
  card.append(
    el('h2', '', 'Cartella del gruppo'),
    settingRow(
      state.view.groupName,
      state.folder === undefined
        ? 'Dati inventati: nessuna cartella su questo computer.'
        : `${state.folder} · percorso di questo computer. Dropbox deve tenere i file «sempre su questo dispositivo».`,
    ),
    status,
  );
  return card;
}

function peopleCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  card.append(el('h2', '', 'Persone del gruppo'));
  for (const person of state.view.people) {
    const avatar = el('span', 'avatar', ([...person.name][0] ?? '').toLocaleUpperCase('it'));
    avatar.setAttribute('aria-hidden', 'true');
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
  card.append(
    el(
      'p',
      'setting-help',
      'Per aggiungere una persona, condividi la cartella del gruppo: aprendo Robin sceglierà «Apri una cartella di Robin». Non servono password.',
    ),
  );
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
    const button = opener('Modifica', `soglie di ${row.name}`, slot, (close) => {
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
    });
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
      intro:
        'Serve agli interessi della caparra. Lo scrivi tu: Robin non lo cerca e non lo conosce. Un tasso già scritto per lo stesso anno viene sostituito.',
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
      state.view.rules.length === 0
        ? 'Nessuna: si ricordano in «Da rivedere · Movimenti», quando si classifica un’uscita.'
        : 'Con «Togli» Robin non usa più quella regola: le uscite già classificate restano come sono. Una regola finita perché un’altra ne ha preso il posto resta finita.',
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
