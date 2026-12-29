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
import { TEXT } from './settings.text';
import { signOf } from './signs';
import { screenDate } from './review-model';
import { withInfo } from './info-tip';
import { el, formatPercent, readOnlyText } from './view-util';
import { iconAction, iconActions } from './icon-action';
import { rowMenu } from './row-menu';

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
  ['consumption', TEXT.metrics.consumption],
  ['amount', TEXT.metrics.amount],
  ['unitPrice', TEXT.metrics.unitPrice],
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
      return say(more.required === true ? TEXT.writePercent : '') ? undefined : null;
    }
    const match = /^(\d{1,5})(?:,(\d{1,2}))?%?$/.exec(text);
    const bp =
      match === null ? undefined : Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
    if (bp === undefined) {
      say(TEXT.writePercentComma);
      return null;
    }
    return say(max !== undefined && bp > max ? TEXT.atMost(formatPercent(max)) : '') ? bp : null;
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
  return parts.length === 0 ? TEXT.noThreshold : parts.join(' · ');
}

const thresholdText = (row: ThresholdRow): string =>
  row.limits === undefined
    ? row.apartmentId === undefined
      ? TEXT.notSet
      : TEXT.asAll
    : TEXT.levels(levelText(row.limits.giallo), levelText(row.limits.rosso));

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
  const heading = el('h1', '', TEXT.title);
  heading.tabIndex = -1;
  headText.append(withInfo(heading, 'impostazioni-info', [TEXT.titleInfo]));
  head.append(headText);

  const sections: { id: string; cards: HTMLElement[] }[] = [];
  const cards = el('div', 'settings-cards');
  if (state.kind === 'loading') {
    const status = el('p', 'visually-hidden', TEXT.loading);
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
  const button = el('button', 'btn btn-small btn-secondary', label);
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
      (error: unknown) => {
        toast(readOnlyText(error) ?? TEXT.tryAgain);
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
      place.append(signOf(state.writable ? ['ok', TEXT.inUseOk] : ['todo', TEXT.inUseCheck]));
    }
    row.prepend(place);
    return row;
  };
  const head = el('div', 'settings-head');
  head.append(el('h2', '', TEXT.groupFolders));
  card.append(head);
  const group = state.actions.groups;
  if (state.groups === undefined || group === undefined) {
    card.append(
      signed(
        settingRow(
          state.view.groupName,
          state.folder === undefined ? TEXT.inventedData : TEXT.localPath(state.folder),
        ),
        true,
      ),
    );
    return card;
  }
  const add = el('button', 'btn btn-small btn-secondary', TEXT.addFolder);
  add.type = 'button';
  add.addEventListener('click', group.add);
  head.append(add);
  const slot = el('div', 'payables-slot');
  const rows = [...state.groups].sort((a, b) => Number(b.current) - Number(a.current));
  for (const row of rows) {
    const buttons = el('div', 'setting-actions');
    if (!row.current && rows.length > 1) {
      buttons.append(groupButton(state, TEXT.open, row.label, () => group.open(row.folder), true));
    }
    buttons.append(groupButton(state, TEXT.relocate, row.label, () => group.relocate(row.folder)));
    if (!row.current && rows.length > 1) {
      buttons.append(
        opener(TEXT.forget, row.label, slot, (close) => forgetPanel(state, row, group, close)),
      );
    }
    card.append(
      signed(
        settingRow(
          row.label,
          row.userName === undefined ? row.folder : TEXT.youAre(row.folder, row.userName),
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
  const title = el('h2', '', TEXT.forgetTitle(row.label));
  title.id = 'togli-titolo';
  title.tabIndex = -1;
  const cancel = el('button', 'btn btn-secondary', TEXT.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const take = groupButton(state, TEXT.forget, row.label, () => group.forget(row.folder));
  take.className = 'btn btn-danger';
  take.textContent = TEXT.forget;
  take.removeAttribute('aria-label');
  // Inside the page: «Annulla» and Esc, no «×» (choice 9, R601).
  const top = el('div', 'settle-head');
  top.append(title);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, take);
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  panel.append(top, el('p', 'setting-help', TEXT.forgetNote), buttons);
  return panel;
}

function peopleCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  // How a person is added: in the «i» beside the title (R573).
  card.append(withInfo(el('h2', '', TEXT.people), 'persone-info', [TEXT.peopleInfo]));
  for (const person of state.view.people) {
    // R566: a button that changes it where the folder can be written; else beside the name, hidden.
    const avatar =
      state.avatarOf?.({ kind: 'user', id: person.id }, person.name, { editable: true }) ??
      el('span', 'avatar', ([...person.name][0] ?? '').toLocaleUpperCase('it'));
    if (avatar.classList.contains('avatar')) avatar.setAttribute('aria-hidden', 'true');
    const last =
      person.lastAt === undefined ? TEXT.noChanges : TEXT.lastChange(localTime(person.lastAt));
    const row = settingRow(person.name, person.you ? TEXT.thisComputer(last) : last);
    row.prepend(avatar);
    if (person.you) {
      const you = el('span', 'settings-you');
      you.append(signOf(['ok', TEXT.you]), el('span', '', TEXT.you));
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

/**
 * «Togli», an item of the row's «⋯» (choice 13, R601): one undoable write, said in a message; no
 * panel and no confirmation (plan 63). Refused, the keyboard goes back to «⋯».
 */
function removeItem(
  state: Ready,
  section: string,
  label: string,
  run: () => Promise<ActionOutcome>,
): readonly [string, (opener: HTMLElement) => void, 'remove'] {
  const { toast, reload } = panelActions(state, section);
  const take = (more: HTMLElement): void => {
    const button = more as HTMLButtonElement;
    const back = (): void => {
      button.disabled = false;
      button.focus();
    };
    button.disabled = true;
    run().then(
      (outcome) => {
        toast(outcome.text);
        if (outcome.ok) reload();
        else back();
      },
      (error: unknown) => {
        toast(readOnlyText(error) ?? TEXT.tryAgain);
        back();
      },
    );
  };
  return [label, take, 'remove'];
}

/** An empty place as wide as an icon action. */
function emptySlot(): HTMLElement {
  const slot = el('span', 'icon-action-slot');
  slot.setAttribute('aria-hidden', 'true');
  return slot;
}

/** The panel of the page: one at a time; closing it gives the keyboard back to its button. */
function opener(
  label: string,
  name: string,
  slot: HTMLElement,
  panelOf: (close: () => void) => HTMLElement,
  /** «Modifica» is the pencil with its tooltip (R601). */
  edit = false,
): HTMLElement {
  const show = (): void => {
    for (const other of document.querySelectorAll('.settings .payables-slot')) {
      other.replaceChildren();
    }
    const panel = panelOf(() => {
      slot.replaceChildren();
      button.focus();
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const node = edit
    ? iconAction('edit', `${label}: ${name}`, show)
    : el('button', 'btn btn-small btn-secondary', label);
  const button = node.querySelector('button') ?? node;
  if (!edit) {
    node.setAttribute('type', 'button');
    node.setAttribute('aria-label', `${label}: ${name}`);
    node.addEventListener('click', show);
  }
  return node;
}

function toleranceCard(state: Ready): HTMLElement {
  const { imuTolerance } = state.view;
  const card = el('section', 'card');
  const slot = el('div', 'payables-slot');
  const button = opener(
    TEXT.edit,
    TEXT.tolerance,
    slot,
    (close) => {
      const field = percentField(
        'impostazione-tolleranza',
        TEXT.toleranceField,
        imuTolerance.isDefault ? undefined : imuTolerance.bp,
        {
          max: 10000,
          help: TEXT.toleranceHelp,
        },
      );
      return formPanel({
        title: TEXT.tolerance,
        // Its reach is said where the change is made (R542).
        intro: TEXT.toleranceIntro,
        fields: [field.wrap],
        submit: TEXT.save,
        allOptional: true,
        run: () => {
          const bp = field.read();
          return bp === null ? undefined : state.actions.tolerance(bp ?? null);
        },
        actions: panelActions(state, 'regole'),
        onClose: close,
      });
    },
    true,
  );
  card.append(
    withInfo(el('h2', '', TEXT.rules), 'regole-info', [TEXT.rulesInfo]),
    settingRow(
      TEXT.tolerance,
      TEXT.toleranceText(formatPercent(imuTolerance.bp), imuTolerance.isDefault),
      button,
    ),
    slot,
  );
  return card;
}

function thresholdsCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  card.append(withInfo(el('h2', '', TEXT.thresholds), 'soglie-info', [TEXT.thresholdsNote]));
  const slot = el('div', 'payables-slot');
  for (const row of state.view.thresholds) {
    // An apartment on the common ones gets its own with «Soglie proprie» (16 Dec 2026).
    const own = row.apartmentId === undefined || row.limits !== undefined;
    const button = opener(
      own ? TEXT.edit : TEXT.ownThresholds,
      TEXT.thresholdsOf(row.name),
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
                  TEXT.levelField(level === 'giallo', label),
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
          title: TEXT.thresholdsTitle(row.name),
          intro: row.apartmentId === undefined ? TEXT.thresholdsCommon : TEXT.thresholdsOwn,
          fields: [grid],
          submit: TEXT.save,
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
      own,
    );
    const { apartmentId } = row;
    card.append(
      settingRow(
        row.name,
        thresholdText(row),
        // Plan 85: back to the common ones; the common ones are emptied with «Modifica».
        apartmentId === undefined || row.limits === undefined
          ? own
            ? // The place of «⋯» kept, so the pencils of the card line up (R601 round 1).
              iconActions(button, emptySlot())
            : button
          : iconActions(
              button,
              rowMenu(row.name, [
                removeItem(state, 'soglie', TEXT.removeOwn, () =>
                  state.actions.removeThresholds(apartmentId),
                ),
              ]),
            ),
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
        ? yearField('tasso-anno', undefined, {
            label: TEXT.year,
            required: true,
            help: TEXT.yearHelp,
          })
        : undefined;
    const rate = percentField('tasso-valore', TEXT.rate, row?.bp, {
      required: true,
      max: 10000,
      help: TEXT.rateHelp,
    });
    return formPanel({
      title: row === undefined ? TEXT.addRateTitle : TEXT.rateOf(row.year),
      // What it overwrites stays in sight (R542).
      intro: TEXT.rateIntro,
      about: [TEXT.rateAbout],
      fields: [...(year === undefined ? [] : [year.wrap]), rate.wrap],
      submit: TEXT.save,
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
  card.append(el('h2', '', TEXT.rateCard));
  if (state.view.rates.length === 0) {
    card.append(el('p', 'setting-help', TEXT.noRate));
  }
  for (const row of state.view.rates) {
    card.append(
      settingRow(
        row.year,
        TEXT.rateUse(formatPercent(row.bp)),
        iconActions(
          opener(TEXT.edit, TEXT.rateName(row.year), slot, (close) => panel(close, row), true),
          rowMenu(TEXT.rateName(row.year), [
            removeItem(state, 'tassi', TEXT.remove, () => state.actions.removeRate(row.year)),
          ]),
        ),
      ),
    );
  }
  const add = opener(TEXT.addRate, TEXT.rateLower, slot, (close) => panel(close));
  const way = el('div');
  way.append(add);
  card.append(way, slot);
  return card;
}

/** «Utenze di Via dei Tigli 4 · dal conto Conto corrente · dal 01/03/2026». */
function ruleText(rule: RuleRow): string {
  const flats = rule.apartments.join(', ');
  return [
    rule.as === undefined ? TEXT.imuF24(flats) : TEXT.kindOf(OUTGOING_KINDS[rule.as], flats),
    TEXT.account(rule.incoming, rule.account),
    ...(rule.from === undefined ? [] : [TEXT.from(screenDate(rule.from))]),
    ...(rule.to === undefined ? [] : [TEXT.until(screenDate(rule.to))]),
  ].join(' · ');
}

function rulesCard(state: Ready): HTMLElement {
  const card = el('section', 'card');
  card.append(withInfo(el('h2', '', TEXT.remembered), 'ricordate-info', [TEXT.rememberedNote]));
  for (const rule of state.view.rules) {
    const name = rule.counterparty ?? TEXT.noCounterparty;
    // Even alone, «Togli» is in the «⋯» (choice 13, R601): fewer clicks by mistake.
    const menu = rowMenu(name, [
      removeItem(state, 'ricordate', TEXT.remove, () => state.actions.removeRule(rule)),
    ]);
    card.append(settingRow(name, ruleText(rule), menu));
  }
  return card;
}
