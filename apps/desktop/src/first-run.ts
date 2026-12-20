/**
 * First start (plan 6, look of plan 97: Figma 01-1…01-5, 01a–01d): the welcome, «Crea il gruppo»,
 * «Apri una cartella di Robin», «Chi sei?», «Robin è pronto», the read-only messages and the
 * presence notice. A thin view over the core:
 * what may be written comes from `assessWorkspace`, who exists from `liveUsers`, who is active from
 * `othersActive`, the counts of a group from `groupCounts`. User names are shown on screen only,
 * never logged.
 */
import './tokens.css';
import './shell.css';
import './home.css';
import './folder-status.css';
import './review.css';
// The «i» of the updates panel (R574).
import './apartments.css';
import './first-run.css';
import {
  CORE_VERSION,
  DATA_FORMAT,
  assessWorkspace,
  createUser,
  FileAccessError,
  UnreadableRecordsError,
  createWorkspace,
  groupCounts,
  isoDate,
  liveUsers,
  othersActive,
  raiseDataFormat,
  readOnlyMessage,
  readPresence,
  recordPath,
  repairDiverged,
  writePresence,
} from '@bollette/core';
import type { Store, User, WorkspaceAssessment } from '@bollette/core';
import { folderActions, groupUsers } from './folder-data';
import { forkPanel, localTime, readOnlyTone } from './folder-status';
import {
  loadMachineSettings,
  moved,
  saveMachineSettings,
  sameFolder,
  updateMachineSettings,
} from './machine-settings';
import type { MachineSettings } from './machine-settings';
import {
  NOT_REACHED,
  TOO_BROAD,
  checkGroupFolder,
  groupAt,
  groupLabel,
  recordOpenGroup,
  refusalText,
  relocateGroup,
  rememberGroup,
  shortPath,
  switchGroup,
} from './group-folders';
import { loadSettingsPage } from './settings-data';
import type { Person } from './settings-data';
import { isTooBroadFolder } from './tauri-store';
import type { SettingsBackend } from './machine-settings';
import { once } from './boot';
import { setTextSize, watchTheme } from './theme';
import { noteLaunch, renderUpdatesPanel } from './updates';
import type { UpdateBackend } from './updates';
import { count, firstRunHead, readyData, renderReady } from './ready';
import { button, el } from './view-util';
import { renderWelcome } from './welcome';

/** `S`: the store of the folder, handed on as it is to `onReady` (the frame needs a `TauriStore`). */
export interface FirstRunInput<S extends Store = Store> {
  settings: SettingsBackend;
  /** The folder dialog; `null` when the user cancels. */
  pickFolder: () => Promise<string | null>;
  openStore: (folder: string) => S;
  /** The bundled supplier profiles, written once when a group is created. */
  seeds: () => Promise<unknown[]>;
  clock: () => string;
  newId: () => string;
  /** Calls `tick` every `ms` milliseconds until the returned function is called. */
  schedule: (ms: number, tick: () => void) => () => void;
  /** «Continua» on a writable folder with a known user. */
  onReady: (ready: { folder: string; userId: string; store: S }) => void;
  presenceEveryMinutes?: number;
  presenceWindowMinutes?: number;
  /**
   * «Scegli un'altra cartella» of the Home (plan 85): start on the choice of a folder, never
   * opening the saved one; the saved folder changes only when another group folder opens.
   */
  otherFolder?: { onBack: () => void };
  /**
   * The updater: its panel, with the check at start, stays under every screen (a folder of a newer
   * version asks to update the app). Never on the way straight to the frame.
   */
  updater?: UpdateBackend;
  /**
   * Without a saved folder: absent, the welcome (01-1…01-5); `new` starts on «Crea il gruppo»,
   * `join` on «Apri una cartella di Robin».
   */
  mode?: 'new' | 'join';
}

const APP = { version: CORE_VERSION, schemaVersion: DATA_FORMAT };
const NO_FOLDER = 'Scegli la cartella del gruppo.';
const NOT_FOUND = 'Non trovo la cartella di Robin';
const NOT_SAVED = 'Non è stato possibile salvare. Riprova tra poco.';
const NO_PICKER = 'Non è stato possibile aprire la scelta della cartella.';

/** `schedule` on the clock of the window. */
export const everyInterval: FirstRunInput['schedule'] = (ms, tick) => {
  const handle = setInterval(tick, ms);
  return () => clearInterval(handle);
};

/**
 * The presence signal («who else is using Robin»): writes it now and every `everyMinutes`, then
 * tells `onOthers` who else wrote theirs in the last `windowMinutes`. Returns the stop. Shared by
 * the first start and the frame on a folder (plan 97).
 */
export function startPresence(input: {
  store: Store;
  userId: string;
  clock: () => string;
  schedule: FirstRunInput['schedule'];
  everyMinutes?: number;
  windowMinutes?: number;
  onOthers?: (userIds: string[]) => void;
}): () => void {
  const { store, userId, clock } = input;
  const beat = async (): Promise<void> => {
    try {
      // A group folder moved, renamed or gone: the write would create it again (and Dropbox would
      // share the empty copy). That turn is skipped.
      if ((await store.readJson('_app/workspace.json')) === undefined) return;
      await writePresence(store, userId, clock());
      const others = othersActive(
        clock(),
        await readPresence(store),
        userId,
        input.windowMinutes ?? 3,
      );
      input.onOthers?.(others);
    } catch {
      // Presence is only a hint: a failed signal is tried again at the next tick.
    }
  };
  void beat();
  return input.schedule((input.everyMinutes ?? 1) * 60_000, () => void beat());
}

/** «Lucia sta lavorando»: the others of `startPresence`, by name; `''` when nobody else is. */
export function presenceText(others: string[], names: ReadonlyMap<string, string>): string {
  const who = others.map((id) => names.get(id) ?? 'Un altro utente').join(', ');
  return others.length === 0 ? '' : `${who} ${others.length === 1 ? 'sta' : 'stanno'} lavorando`;
}

/** Whether the folder says «aggiorna l'app»: the updates panel must be there to do it. */
const needsNewerApp = (assessment: WorkspaceAssessment): boolean =>
  assessment.reasons.some(({ code }) => code === 'newer-format' || code === 'newer-data');

/** What a screen has above its content: the title, and for the steps of 01a–01c the bar. */
interface Top {
  subtitle?: string;
  /** [this step, of how many, its name in capitals]. */
  step?: [number, number, string];
}

/** Draws the first-start screens into `root`; `stop` ends the presence signal. */
export function renderFirstRun<S extends Store>(
  root: HTMLElement,
  input: FirstRunInput<S>,
): { stop: () => void } {
  let stopPresence = (): void => undefined;
  const load = () => loadMachineSettings(input.settings);
  // Before anything is written: a launch without the settings file checks no update (R286).
  void noteLaunch(input.settings);
  // A double click on «Continua» or «Riprova»: the frame opens once (R1-I1).
  // The list of group folders is written before the frame reads the settings.
  const ready = once((r: Parameters<typeof input.onReady>[0]) => {
    void recordOpenGroup(input.settings, r).then(() => input.onReady(r));
  });
  /**
   * Set when the first start begins from a saved folder, whatever its state: the saved folder
   * opened again from the start. Then no screen offers «Crea il gruppo», «Indietro» leads back to
   * it, and a folder only looked at never replaces it.
   */
  let recovery: (() => void) | undefined;
  /**
   * Whether another folder is saved only once it opens writable with its user: while a saved folder
   * is to be kept (recovery, «Scegli un'altra cartella» of the Home), a folder only looked at
   * never replaces it.
   */
  const keepSaved = (): boolean => recovery !== undefined || input.otherFolder !== undefined;
  /**
   * The user written on 01c by a try whose settings save failed, by folder: «Sono un'altra
   * persona» stays that user, even after «Indietro» (no second user).
   */
  const usersMade = new Map<string, { id: string; name: string }>();
  /** The day of this computer, as the Home reads it (shell-demo.ts `clockOf`). */
  const localDay = (): string => {
    const at = new Date(input.clock());
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${String(at.getFullYear())}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  };
  /** Where «Indietro» of 01b goes without a folder of before: 01a, or the welcome it came from. */
  let cameFrom: () => void = showCreate;

  // The components of the frame are scoped to `.shell` (shell.css): the first start is drawn in
  // the same scope, with its own layout (first-run.css).
  root.classList.add('shell', 'first-run');
  // The screens, and under them the updates panel once one is shown.
  const page = el('div', 'first-run-card');
  root.replaceChildren(page);
  /** The updates panel, once drawn; `asking` while it waits to know whether the settings exist. */
  let updatesBox: HTMLElement | undefined;
  let asking = false;
  // Light unless this computer chose otherwise (REGOLE §7), as the frame does.
  const theme = watchTheme(
    document.documentElement,
    window.matchMedia('(prefers-color-scheme: dark)'),
  );

  function show(title: string, top: Top, ...children: HTMLElement[]): void {
    const { head, focus } = firstRunHead(title, top.subtitle);
    const parts: HTMLElement[] = [head];
    if (top.step !== undefined) {
      const [n, of, name] = top.step;
      const steps = el('div', 'steps');
      const bar = el('div', 'steps-bar');
      bar.setAttribute('aria-hidden', 'true');
      for (let i = 1; i <= of; i++) bar.append(el('span', i <= n ? 'step step-done' : 'step'));
      steps.append(el('p', 'steps-label', `PASSO ${String(n)} DI ${String(of)} · ${name}`), bar);
      parts.push(steps);
    }
    page.replaceChildren(...parts, ...children);
    // The focus goes to the title at each change of screen (REGOLE §6).
    focus();
    updatesPanel();
  }
  /**
   * The updates panel under the card, from the first screen drawn on. Not on a fresh install:
   * without the settings file the switch reads off (R286), and the panel would say «disattivato»
   * on the welcome; it comes once the file is written, or at once (`always`) where a screen says
   * «aggiorna l'app» (final review I1).
   */
  function updatesPanel(always = false): void {
    const { updater } = input;
    if (updater === undefined || updatesBox !== undefined) return;
    const draw = (): void => {
      if (updatesBox !== undefined) return;
      updatesBox = el('section', 'updates');
      root.append(updatesBox);
      void renderUpdatesPanel(updatesBox, {
        settings: input.settings,
        updater,
        checkAtStart: true,
      });
    };
    if (always) {
      draw();
      return;
    }
    if (asking) return;
    asking = true;
    input.settings.exists().then(
      (there) => {
        asking = false;
        if (there) draw();
      },
      () => {
        asking = false;
      },
    );
  }
  /** While a folder is read: one line in the card, announced. */
  function opening(): void {
    const line = el('p', 'opening', 'Apro la cartella…');
    line.setAttribute('role', 'status');
    page.replaceChildren(line);
  }
  function errorLine(text = ''): HTMLParagraphElement {
    const p = el('p', 'field-error', text);
    p.setAttribute('role', 'alert');
    return p;
  }
  function action(
    label: string,
    onClick: () => void,
    kind: 'primary' | 'secondary' = 'secondary',
  ): HTMLButtonElement {
    const b = button(label, onClick);
    b.className = `btn btn-${kind}`;
    return b;
  }
  function link(label: string, onClick: () => void): HTMLButtonElement {
    const b = button(label, onClick);
    b.className = 'link';
    return b;
  }
  function actions(...buttons: HTMLElement[]): HTMLElement {
    const row = el('div', 'first-run-actions');
    row.append(...buttons);
    return row;
  }
  /** A field with its label, its help and its error, which marks the input (REGOLE §4 «Campi»). */
  function field(name: string, label: string, help?: string) {
    const box = el('div', 'field');
    const id = `first-run-${name}`;
    const caption = el('label', 'field-label', `${label} *`);
    caption.htmlFor = id;
    const input = el('input', 'field-input');
    input.id = id;
    input.name = name;
    input.type = 'text';
    input.maxLength = 200;
    input.setAttribute('aria-required', 'true');
    const error = el('p', 'field-error');
    error.id = `${id}-error`;
    box.append(caption, input);
    const described = [error.id];
    if (help !== undefined) {
      const note = el('p', 'field-help', help);
      note.id = `${id}-help`;
      described.unshift(note.id);
      box.append(note);
    }
    input.setAttribute('aria-describedby', described.join(' '));
    box.append(error);
    const say = (text: string): boolean => {
      error.textContent = text;
      if (text === '') input.removeAttribute('aria-invalid');
      else input.setAttribute('aria-invalid', 'true');
      return text !== '';
    };
    return { box, input, say };
  }
  /** The row of a folder (01a, 01b): where it is, and the button that opens the choice. */
  function folderField(label: string, pickLabel: string, onPick: () => void, help?: string) {
    const box = el('div', 'field');
    const caption = el('p', 'field-label', label);
    caption.id = 'first-run-folder';
    const row = el('div', 'folder-row');
    const icon = el('span', 'icon icon-folder');
    icon.setAttribute('aria-hidden', 'true');
    const path = el('span', 'folder-path', 'Nessuna cartella scelta');
    const pick = action(pickLabel, onPick);
    pick.classList.add('btn-small', 'folder-pick');
    const error = el('p', 'field-error');
    error.id = `${caption.id}-error`;
    // The focus stays on «Scegli» or «Cambia» while the folder is read: the message is announced.
    error.setAttribute('role', 'alert');
    pick.setAttribute('aria-describedby', `${caption.id} ${error.id}`);
    row.append(icon, path, pick);
    box.append(caption, row);
    if (help !== undefined) box.append(el('p', 'field-help', help));
    box.append(error);
    return {
      box,
      pick,
      set(folder: string | undefined): void {
        path.textContent = folder === undefined ? 'Nessuna cartella scelta' : shortPath(folder);
        path.title = folder ?? '';
      },
      say(text: string): void {
        error.textContent = text;
      },
    };
  }
  /** A band notice (REGOLE §4 «Avvisi», R417): the robin of its tone, or the «i» when neutral. */
  function notice(
    tone: 'ok' | 'neutral' | 'attention' | 'problem',
    ...parts: HTMLElement[]
  ): HTMLElement {
    const box = el('section', `banner banner-${tone}`);
    const mark = el('span', tone === 'neutral' ? 'icon icon-info' : `robin-${tone}`);
    mark.setAttribute('aria-hidden', 'true');
    const text = el('div', 'banner-text');
    // The texts in the middle; the one button on the right.
    text.append(...parts.filter((part) => !(part instanceof HTMLButtonElement)));
    box.append(mark, text, ...parts.filter((part) => part instanceof HTMLButtonElement));
    return box;
  }
  /** `folder` as the open group, with its person `userId` when known, in one write. */
  async function saveFolder(folder: string, userId?: string): Promise<void> {
    const settings = await load();
    const next = { ...moved(settings, folder), ...(userId === undefined ? {} : { userId }) };
    if (settings.folder !== folder || settings.userId !== next.userId)
      await saveMachineSettings(input.settings, next);
  }
  function message(title: string, text: string): void {
    show(
      title,
      {},
      el('p', '', text),
      actions(action("Scegli un'altra cartella", () => showJoin(), 'primary')),
    );
  }
  /**
   * The saved folder that does not answer at start (disk unplugged, moved; or an error reading
   * it): «Riprova», and never «Crea il gruppo» (recovery).
   */
  function notFound(folder: string, title = NOT_FOUND, text = NOT_REACHED): void {
    // The list is read first, so the buttons of the other groups come with the screen.
    load().then(
      (s) => drawNotFound(folder, title, text, s),
      () => drawNotFound(folder, title, text, {}),
    );
  }
  /** What a «Cerca…» or «Apri…» changes in the settings, the other keys kept (`undefined` removes). */
  const saveNext = (next: MachineSettings): Promise<void> =>
    updateMachineSettings(input.settings, {
      folder: next.folder,
      userId: next.userId,
      groups: next.groups,
      setupStep: next.setupStep,
    });
  /** `saveNext`, false when the file does not write. */
  const saved = (next: MachineSettings): Promise<boolean> =>
    saveNext(next).then(
      () => true,
      () => false,
    );
  /** Settings saved, then the folder opens in place (no reload): the way back is the new folder. */
  function reopen(folder: string): void {
    recovery = () => open(folder, '', true);
    recovery();
  }
  function drawNotFound(
    folder: string,
    title: string,
    text: string,
    settings: MachineSettings,
  ): void {
    const retry = (): void => open(folder, '', true);
    const again = action(
      'Riprova',
      () => {
        again.disabled = true;
        retry();
      },
      'primary',
    );
    const problem = errorLine();
    /**
     * Runs `work` with the button off; it answers the refusal to show, `''` for nothing to say
     * (dialog cancelled), `undefined` once the folder opens. After a refusal the focus returns.
     */
    const attempt = (b: HTMLButtonElement, work: () => Promise<string | undefined>): void => {
      b.disabled = true;
      problem.textContent = '';
      // Each step says its own failure; nothing else throws, and the button comes back anyway.
      work()
        .catch(() => '')
        .then((said) => {
          if (said === undefined) return;
          problem.textContent = said;
          b.disabled = false;
          b.focus();
        });
    };
    const all = settings.groups ?? [];
    const entry = groupAt(settings, folder);
    const others = all.filter((g) => !sameFolder(g.folder, folder));
    const buttons: HTMLElement[] = [];
    if (title === NOT_FOUND) {
      const search = action('Cerca la cartella spostata', () =>
        attempt(search, async () => {
          const picked = await input.pickFolder().catch(() => undefined);
          if (picked === undefined) return NO_PICKER;
          if (picked === null) return '';
          const check = await checkGroupFolder(
            input.openStore,
            picked,
            entry === undefined ? {} : { workspaceId: entry.workspaceId },
            others,
          );
          if (check.kind === 'found') {
            confirmMoved(folder, picked, check.name);
            return undefined;
          }
          if (check.kind !== 'same') return refusalText(check, entry?.name ?? '', 'move');
          if (!(await saved(relocateGroup(await load(), folder, picked)))) return NOT_SAVED;
          reopen(picked);
          return undefined;
        }),
      );
      buttons.push(search);
    }
    for (const g of others) {
      const go = action(`Apri «${groupLabel(g, all)}»`, () =>
        attempt(go, async () => {
          const check = await checkGroupFolder(
            input.openStore,
            g.folder,
            { workspaceId: g.workspaceId },
            [],
          );
          // `found` comes only without a workspaceId, which an entry always has: not reached.
          if (check.kind === 'found') return refusalText({ kind: 'unreadable' }, g.name, 'open');
          if (check.kind !== 'same') return refusalText(check, g.name, 'open');
          const next = switchGroup(await load(), g.folder);
          if (next === undefined || !(await saved(next))) return NOT_SAVED;
          reopen(g.folder);
          return undefined;
        }),
      );
      buttons.push(go);
    }
    show(
      title,
      {},
      el('p', '', text),
      actions(
        ...buttons,
        action("Scegli un'altra cartella", () => showJoin()),
        again,
      ),
      problem,
    );
  }
  /** A saved folder with no entry: any group found there is asked about before it replaces the folder. */
  function confirmMoved(from: string, picked: string, name: string): void {
    const problem = errorLine();
    const yes = action(
      'Sì, aprila',
      () => {
        yes.disabled = true;
        load()
          .then((s) => saveNext(moved(s, picked)))
          .then(() => reopen(picked))
          .catch(() => {
            problem.textContent = NOT_SAVED;
            yes.disabled = false;
            yes.focus();
          });
      },
      'primary',
    );
    show(
      'È la cartella spostata?',
      {},
      el('p', '', `Ho trovato il gruppo «${name}». È la cartella spostata?`),
      actions(
        action('Indietro', () => notFound(from)),
        yes,
      ),
      problem,
    );
  }
  /** `auto`: the saved folder at start, which opens the frame at once when nothing is to be asked. */
  const open = (folder: string, note = '', auto = false): void => {
    openFolder(folder, note, auto).catch((error: unknown) => {
      // These errors carry a relative path and say what to do; any other stays generic. At start
      // the saved folder is kept, with «Riprova», as when it is not found (final review I2).
      const known = error instanceof FileAccessError || error instanceof UnreadableRecordsError;
      if (known && auto) notFound(folder, 'Sola lettura', error.message);
      else if (known) message('Sola lettura', error.message);
      else if (auto)
        notFound(
          folder,
          'Cartella non raggiungibile',
          'Non è stato possibile leggere la cartella.',
        );
      else message('Cartella non raggiungibile', 'Non è stato possibile leggere la cartella.');
    });
  };

  /** 01-1…01-5, from page `first`: «Inizia da zero» goes to 01a, «Apri una cartella» to 01b. */
  function showWelcome(first = 1): void {
    cameFrom = () => showWelcome(5);
    renderWelcome(page, { start: showCreate, open: () => showJoin() }, first);
    updatesPanel();
  }

  /** 01a: the names and the folder, then «Avanti» creates the group. */
  function showCreate(): void {
    cameFrom = showCreate;
    const group = field('group', 'Nome del gruppo');
    const me = field('me', 'Il tuo nome', 'Lo vedono gli altri nel registro delle modifiche.');
    let folder: string | undefined;
    const where = folderField(
      'Cartella del gruppo *',
      'Scegli',
      () => {
        input.pickFolder().then(
          (picked) => {
            if (picked === null) return;
            // Refused before anything is read or written.
            folder = isTooBroadFolder(picked) ? undefined : picked;
            where.set(folder);
            where.say(folder === undefined ? TOO_BROAD : '');
          },
          () => where.say(NO_PICKER),
        );
      },
      'Scegli una cartella vuota dentro la cartella condivisa. Robin ci crea solo la sottocartella _app.',
    );
    const problem = errorLine();
    const next = action('Avanti', () => void run(), 'primary');
    next.classList.add('first-run-wide');
    /** Set from the first write on; cleared only by a failure (the screen goes on otherwise). */
    let creating = false;
    async function run(): Promise<void> {
      if (creating) return;
      problem.textContent = '';
      const name = group.input.value.trim();
      const userName = me.input.value.trim();
      where.say(folder === undefined ? NO_FOLDER : '');
      // Every field says what is wrong; the keyboard goes to the first of them.
      const first = [
        group.say(name === '' ? 'Scrivi il nome del gruppo.' : '') ? group.input : undefined,
        me.say(userName === '' ? 'Scrivi il tuo nome.' : '') ? me.input : undefined,
        folder === undefined ? where.pick : undefined,
      ].find((x) => x !== undefined);
      if (first !== undefined || folder === undefined) {
        first?.focus();
        return;
      }
      const chosen = folder;
      creating = true;
      next.disabled = true;
      // A second click while the folder is opened would make new ids for a group already there.
      const failed = (text: string): void => {
        problem.textContent = text;
        creating = false;
        next.disabled = false;
      };
      try {
        const settings = await load();
        // The ids are fixed once and saved before any write, so a retry on the same folder resumes.
        const pending =
          settings.pendingWorkspace?.folder === chosen
            ? settings.pendingWorkspace
            : { folder: chosen, workspaceId: input.newId(), userId: input.newId() };
        await saveMachineSettings(input.settings, { ...settings, pendingWorkspace: pending });
        await createWorkspace(
          input.openStore(chosen),
          { workspaceId: pending.workspaceId, name, user: { id: pending.userId, name: userName } },
          await input.seeds(),
          input.clock,
          input.newId,
        );
        // Read again: the updates switch may have been saved while the group was being created.
        const done: MachineSettings = {
          ...(await load()),
          folder: chosen,
          userId: pending.userId,
          setupStep: 2,
        };
        delete done.pendingWorkspace;
        await saveMachineSettings(input.settings, done);
        // The group written with `setupStep: 2`: the frame, whose guide strip leads the steps 2–5
        // of «Inizia da zero» and then shows «Robin è pronto» (plan 97 Task 4, R527).
        open(chosen);
      } catch (e) {
        if (e instanceof RangeError) {
          // Ruling: a refusal is not an interrupted creation, so its ids are dropped (the same
          // folder would only be refused again; a later empty folder gets fresh ones).
          const current = await load();
          delete current.pendingWorkspace;
          await saveMachineSettings(input.settings, current).catch(() => undefined);
          failed(
            'Questa cartella contiene già dei dati di un gruppo. Per entrarci usa «Apri una ' +
              'cartella di Robin»; per crearne uno nuovo scegli una cartella vuota.',
          );
          return;
        }
        failed(
          'Non è stato possibile creare il gruppo. Se la cartella contiene già un gruppo, usa ' +
            '«Apri una cartella di Robin»; altrimenti riprova con la stessa cartella: il lavoro ' +
            'fatto non si perde.',
        );
      }
    }
    const footer = el('p', 'first-run-footer', 'Hai già una cartella di Robin? ');
    footer.append(link('Aprila', () => showJoin()));
    show(
      'Crea il gruppo',
      { subtitle: 'Prima volta con Robin', step: [1, 5, 'GRUPPO E CARTELLA'] },
      el(
        'p',
        '',
        'Il gruppo è la cartella dove Robin salva tutto. Chi la condivide con te ne fa parte e vede gli stessi dati.',
      ),
      group.box,
      me.box,
      where.box,
      el('p', 'field-help', '* Campo obbligatorio'),
      problem,
      next,
      footer,
    );
  }

  /**
   * 01b: the folder is chosen and read here («Trovato il gruppo», or why it cannot be opened);
   * «Avanti» opens it. `folder`: shown and read at once («Indietro» of «Chi sei?»).
   */
  function showJoin(folder?: string): void {
    // «Indietro»: the folder of before (recovery, the Home), else the creation of a group.
    const back = recovery ?? input.otherFolder?.onBack ?? cameFrom;
    let chosen: string | undefined;
    let usable = false;
    let turn = 0;
    /** «Avanti» clicked: the folder is being opened, and the screen goes on from there. */
    let leaving = false;
    const notices = el('div', 'folder-notices');
    // How many readings ended: what the tests wait for (only a counter, nothing on screen).
    notices.dataset.checks = '0';
    // Always there, so the result of a reading is announced where the focus stays (on «Cambia»):
    // the titles and texts of the notices only, once; their buttons, files and alerts stay out.
    const result = el('p', 'visually-hidden');
    result.setAttribute('role', 'status');
    result.setAttribute('aria-live', 'polite');
    const where = folderField('Cartella', 'Scegli', () => {
      input.pickFolder().then(
        (picked) => {
          if (picked !== null) void check(picked);
        },
        () => where.say(NO_PICKER),
      );
    });
    const next = action(
      'Avanti',
      () => {
        if (chosen === undefined) {
          where.say(NO_FOLDER);
          where.pick.focus();
          return;
        }
        // Every outcome of `open` replaces this screen: «Avanti» stays off (one open, one presence).
        leaving = true;
        next.disabled = true;
        open(chosen);
      },
      'primary',
    );
    const sync = (): void => {
      next.disabled = leaving || (chosen !== undefined && !usable);
      where.pick.textContent = chosen === undefined ? 'Scegli' : 'Cambia';
    };
    async function check(picked: string, note = ''): Promise<void> {
      const mine = ++turn;
      chosen = picked;
      usable = false;
      where.set(picked);
      where.say('');
      notices.replaceChildren();
      result.textContent = '';
      notices.setAttribute('aria-busy', 'true');
      sync();
      const seen = await look(picked, note, (again) => void check(picked, again));
      // A later choice wins over this reading.
      if (mine !== turn) return;
      usable = seen.usable;
      where.say(seen.fieldError ?? '');
      notices.replaceChildren(...seen.notices);
      result.textContent = [
        ...notices.querySelectorAll('.banner-title, .banner-detail, .banner-message'),
      ]
        .map((line) => line.textContent)
        .join(' ');
      notices.removeAttribute('aria-busy');
      notices.dataset.checks = String(Number(notices.dataset.checks) + 1);
      sync();
    }
    const create = recovery === undefined && input.otherFolder !== undefined;
    const footer = el('p', 'first-run-footer');
    // From «Scegli un'altra cartella» of the Home a new group can still be made (plan 85).
    if (create) footer.append(link('Crea il gruppo', showCreate));
    show(
      'Apri una cartella di Robin',
      { subtitle: 'Ritrovi appartamenti, inquilini, bollette e storico', step: [1, 2, 'CARTELLA'] },
      el(
        'p',
        '',
        'Indica la cartella di Robin, anche se è condivisa su Dropbox. Robin la riconosce da sola.',
      ),
      where.box,
      result,
      notices,
      actions(action('Indietro', back), next),
      ...(create ? [footer] : []),
    );
    if (folder !== undefined) void check(folder);
  }

  /** What 01b says of a folder: whether «Avanti» can open it, and why not. Never throws. */
  async function look(
    folder: string,
    note: string,
    recheck: (note: string) => void,
  ): Promise<{ usable: boolean; notices: HTMLElement[]; fieldError?: string }> {
    if (isTooBroadFolder(folder)) return { usable: false, notices: [], fieldError: TOO_BROAD };
    try {
      const store = input.openStore(folder);
      const assessment = await assessWorkspace(store, APP);
      if (assessment.compat === 'invalid')
        return {
          usable: false,
          notices: [
            notice('problem', el('p', 'banner-title', readOnlyMessage('invalid-workspace'))),
          ],
        };
      // Saved only by «Avanti» (`openFolder`): a folder only looked at is not this computer's
      // group (final review M3).
      if (needsNewerApp(assessment)) updatesPanel(true);
      const found = await foundNotice(store);
      if (assessment.writable) return { usable: true, notices: found };
      return {
        usable: false,
        notices: [...found, ...readOnlyNotices(store, assessment, note, recheck)],
      };
    } catch (error) {
      const text =
        error instanceof FileAccessError || error instanceof UnreadableRecordsError
          ? error.message
          : 'Non è stato possibile leggere la cartella.';
      return { usable: false, notices: [notice('problem', el('p', 'banner-title', text))] };
    }
  }

  /**
   * «Trovato il gruppo «…»», with its apartments and tenants (`groupCounts`) and who changed it
   * last (the people of «Impostazioni»). Nothing when the folder does not read that far.
   */
  async function foundNotice(store: Store): Promise<HTMLElement[]> {
    try {
      const group = await loadSettingsPage(store);
      if (group.status !== 'loaded') return [];
      const counts = await groupCounts(store, isoDate(localDay()));
      let last: Person | undefined;
      for (const person of group.people) {
        if (person.lastAt !== undefined && person.lastAt > (last?.lastAt ?? '')) last = person;
      }
      const line = [
        count(counts.apartments, 'appartamento', 'appartamenti'),
        count(counts.tenants, 'inquilino', 'inquilini'),
        ...(last?.lastAt === undefined
          ? []
          : [`aggiornato da ${last.name} il ${localTime(last.lastAt)}`]),
      ].join(' · ');
      return [
        notice(
          'ok',
          el('p', 'banner-title', `Trovato il gruppo «${group.groupName}»`),
          el('p', 'banner-detail', line),
        ),
      ];
    } catch {
      return [];
    }
  }

  async function openFolder(folder: string, note: string, auto: boolean): Promise<void> {
    stopPresence();
    if (isTooBroadFolder(folder)) {
      message('Cartella troppo ampia', TOO_BROAD);
      return;
    }
    const store = input.openStore(folder);
    const assessment = await assessWorkspace(store, APP);
    if (assessment.compat === 'invalid') {
      // The saved folder held a group: gone at start, it is not there now (or not yet synchronised).
      if (auto) notFound(folder);
      else message('Cartella non valida', 'Questa cartella non contiene un gruppo valido.');
      return;
    }
    const settings = await load();
    if (!keepSaved() || auto) await saveFolder(folder);
    if (!assessment.writable) {
      // In the same box as on 01b; «Ricontrolla», last, goes in the row of the card's buttons.
      const notices = el('div', 'folder-notices');
      const parts = readOnlyNotices(store, assessment, note, (again) => open(folder, again));
      // `readOnlyNotices` ends with «Ricontrolla».
      const recheck = parts.pop() as HTMLElement;
      recheck.classList.remove('btn-small');
      notices.append(...parts);
      show(
        'Sola lettura',
        {},
        notices,
        actions(
          action("Scegli un'altra cartella", () => showJoin()),
          recheck,
        ),
      );
      if (needsNewerApp(assessment)) updatesPanel(true);
      return;
    }
    const users = await liveUsers(store);
    // The person of the saved folder is its own `userId`; an entry speaks only for another folder.
    const isSaved = settings.folder !== undefined && sameFolder(settings.folder, folder);
    const myId = isSaved ? settings.userId : (groupAt(settings, folder)?.userId ?? settings.userId);
    const me = users.find((u) => u.id === myId);
    if (me === undefined) {
      showWho(folder, store, users, await loadSettingsPage(store).catch(() => undefined));
      return;
    }
    await saveFolder(folder, me.id);
    // Not on the way straight to the frame, which writes the presence from here on. A folder that
    // does not read that far goes to the Home too, which says why, with «Riprova».
    if (!auto) opening();
    // In the middle of the steps of «Inizia da zero» 01d comes after them, from the frame. Read
    // after `saveFolder`, which drops the steps for another folder.
    const found =
      auto || typeof (await load()).setupStep === 'number'
        ? undefined
        : await readyData(store, localDay(), me.id).catch(() => undefined);
    if (found === undefined) ready({ folder, userId: me.id, store });
    else showReady(folder, store, me.id, users, found);
  }

  /**
   * One notice for each reason of a read-only folder, with the texts of `readOnlyMessage` (for the
   * first start, R417 point 1) in the tone of the frame's banners, its files, and the one action
   * the core allows; then «Ricontrolla». `after` reads the folder again, with what went wrong.
   */
  function readOnlyNotices(
    store: Store,
    assessment: WorkspaceAssessment,
    note: string,
    after: (note: string) => void,
  ): HTMLElement[] {
    const tone = (code: Parameters<typeof readOnlyTone>[0]): string =>
      `btn btn-small btn-tone btn-tone-${readOnlyTone(code)}`;
    const only = assessment.reasons.length === 1;
    const banners = assessment.reasons.map(({ code, paths }) => {
      const extra: HTMLElement[] = [];
      // Every reason with what to do and its files (paths relative to the folder: on screen only).
      if (!paths.every((path) => path === '_app/workspace.json')) {
        const list = el('ul', 'banner-files');
        for (const path of paths) list.append(el('li', '', path));
        extra.push(list);
      }
      if (code === 'older-format' && only) {
        const raise = button('Aggiorna i dati della cartella', () => {
          raise.disabled = true;
          raiseDataFormat(store).then(
            () => after(''),
            () => after('Non è stato possibile aggiornare i dati della cartella.'),
          );
        });
        raise.className = tone(code);
        extra.push(raise);
      }
      if (code === 'diverged') {
        // Only a diverged record is repaired, and only when the user asks; the rest is reported.
        const repair = button('Ripara', () => {
          repair.disabled = true;
          void (async () => {
            let failed = '';
            for (const p of assessment.problems.filter((x) => x.reason === 'diverged')) {
              try {
                await repairDiverged(store, p.path);
              } catch {
                failed =
                  'Alcuni dati non si possono riparare da soli: il dato sul disco non è uno stato ' +
                  'da cui parte il registro. Aspetta che Dropbox finisca la sincronizzazione e ' +
                  'ricontrolla; se resta, serve scegliere a mano.';
              }
            }
            after(failed);
          })();
        });
        repair.className = tone(code);
        extra.push(repair);
      }
      const [forked] = paths;
      if (code === 'forked' && forked !== undefined) {
        // R529: the choice of the frame, here too; only a user of this group signs it.
        const panel = el('div', 'fork-panel');
        const choose = button('Scegli la versione', () => {
          choose.disabled = true;
          (async () => {
            const { userId } = await load();
            const users = await groupUsers(store).catch(() => []);
            // A user of this group, also when the record changed in two places is their own.
            const known =
              userId !== undefined &&
              (users.some((user) => user.id === userId) || forked === recordPath('user', userId))
                ? userId
                : undefined;
            const actions = folderActions(store, {
              userId: known,
              clock: input.clock,
              newId: input.newId,
              recheck: () => after(''),
            });
            choose.remove();
            forkPanel(
              forked,
              {
                reasons: assessment.reasons,
                actions,
                toast: () => {},
                // «Chi sei?» comes only once the folder can be written.
                unknownUser:
                  'Su questo computer Robin non sa ancora chi sei, e finché la cartella è in sola ' +
                  'lettura non te lo può chiedere: la versione la tiene chi usa già Robin con ' +
                  'questo gruppo, dal suo computer.',
              },
              panel,
            );
          })().catch(() => {
            // The folder or the settings did not read: the button stays, to try again.
            choose.disabled = false;
          });
        });
        choose.className = tone(code);
        extra.push(choose, panel);
      }
      return notice(readOnlyTone(code), el('p', 'banner-message', readOnlyMessage(code)), ...extra);
    });
    const recheck = action('Ricontrolla', () => after(''));
    recheck.classList.add('btn-small');
    return [...banners, errorLine(note), recheck];
  }

  /** 01c: who is using this computer, among the people of the group, or someone new. */
  function showWho(
    folder: string,
    store: Store,
    users: User[],
    group?: Awaited<ReturnType<typeof loadSettingsPage>>,
  ): void {
    const loaded = group?.status === 'loaded' ? group : undefined;
    const people: Pick<Person, 'id' | 'name' | 'lastAt'>[] = loaded?.people ?? users;
    const list = el('fieldset', 'people');
    list.append(el('legend', 'visually-hidden', 'Chi sei?'));
    const row = (value: string, ...parts: HTMLElement[]): HTMLLabelElement => {
      const label = el('label', 'person');
      const radio = el('input', 'visually-hidden');
      radio.type = 'radio';
      radio.name = 'who';
      radio.value = value;
      const tick = el('span', 'icon icon-check');
      tick.setAttribute('aria-hidden', 'true');
      label.append(radio, ...parts, tick);
      return label;
    };
    for (const person of people) {
      const avatar = el('span', 'avatar', ([...person.name][0] ?? '').toLocaleUpperCase('it'));
      avatar.setAttribute('aria-hidden', 'true');
      const text = el('span', 'person-text');
      // As «Persone del gruppo» of «Impostazioni» says it (settings.ts).
      const last =
        person.lastAt === undefined
          ? 'nessuna modifica'
          : `ultima modifica ${localTime(person.lastAt)}`;
      text.append(el('span', 'person-name', person.name), el('span', 'person-last', last));
      list.append(row(person.id, avatar, text));
    }
    const plus = el('span', 'person-plus', '+');
    plus.setAttribute('aria-hidden', 'true');
    const other = el('span', 'person-text');
    other.append(el('span', 'person-name', "Sono un'altra persona"));
    list.append(row('', plus, other));
    const me = field('me', 'Il tuo nome');
    // Only for another person, so with the name field (REGOLE §4 «Campi»).
    me.box.append(el('p', 'field-help', '* Campo obbligatorio'));
    const picked = (): string | undefined =>
      list.querySelector<HTMLInputElement>('input:checked')?.value;
    const sync = (): void => {
      me.box.hidden = picked() !== '';
    };
    list.addEventListener('change', sync);
    sync();
    const problem = errorLine();
    /** From the click to a failure: a click while the folder opens does nothing (one user only). */
    let busy = false;
    /**
     * The user made by a try that failed later (saving the settings): a retry signs as them, with
     * the name written then, which the field no longer changes (no second user).
     */
    let created = usersMade.get(folder);
    if (created !== undefined) {
      me.input.value = created.name;
      me.input.readOnly = true;
      // Why the field does not change (M5 of the review of Task 3).
      const why = el('p', 'field-help', `Sei già nel gruppo come «${created.name}».`);
      why.id = 'first-run-me-made';
      me.input.setAttribute(
        'aria-describedby',
        `${why.id} ${me.input.getAttribute('aria-describedby') ?? ''}`.trim(),
      );
      me.input.after(why);
    }
    const go = action(
      'Apri Robin',
      () => {
        if (busy) return;
        problem.textContent = '';
        let userId = picked();
        if (userId === undefined) {
          // Robin never signs for someone by itself.
          problem.textContent = 'Scegli chi sei.';
          return;
        }
        if (userId === '' && me.say(me.input.value.trim() === '' ? 'Scrivi il tuo nome.' : '')) {
          me.input.focus();
          return;
        }
        busy = true;
        go.disabled = true;
        void (async () => {
          try {
            if (userId === '' && created !== undefined) userId = created.id;
            else if (userId === '') {
              userId = input.newId();
              const name = me.input.value.trim();
              await createUser(store, { id: userId, name }, userId, input.clock, input.newId);
              created = { id: userId, name };
              usersMade.set(folder, created);
            }
            // The folder with its user: a folder kept back (`keepSaved`) is saved here.
            const next = { ...moved(await load(), folder), userId };
            // The listed entry of this folder follows, or `openFolder` would read the old user.
            const listed = groupAt(next, folder);
            await saveMachineSettings(
              input.settings,
              listed === undefined ? next : rememberGroup(next, { ...listed, userId }),
            );
            // Not enabled again: `open` replaces this screen whatever it finds.
            open(folder);
          } catch {
            if (created === undefined) problem.textContent = 'Non è stato possibile salvare.';
            else {
              me.input.readOnly = true;
              problem.textContent =
                `Non è stato possibile salvare. Sei già nel gruppo come «${created.name}»: ` +
                'riprova con «Apri Robin».';
            }
            busy = false;
            go.disabled = false;
          }
        })();
      },
      'primary',
    );
    show(
      'Chi sei?',
      {
        ...(loaded === undefined ? {} : { subtitle: `Gruppo «${loaded.groupName}»` }),
        step: [2, 2, 'CHI SEI'],
      },
      el(
        'p',
        '',
        "Serve per firmare le modifiche nel registro. Non è un account e non c'è password.",
      ),
      list,
      me.box,
      problem,
      actions(
        action('Indietro', () => showJoin(folder)),
        go,
      ),
    );
  }

  /** 01d «Robin è pronto»: what the folder holds, then the Home or the page of a row. */
  function showReady(
    folder: string,
    store: S,
    userId: string,
    users: User[],
    found: Awaited<ReturnType<typeof readyData>>,
  ): void {
    // Two opens at once (a double click) would leave the first signal running.
    stopPresence();
    const go = (): void => ready({ folder, userId, store });
    renderReady(page, {
      ...found,
      onHome: () => {
        // The Home, even when the window was reloaded on another page of the frame.
        history.replaceState(null, '', '#/home');
        go();
      },
      onOpen: (hash) => {
        // The frame keeps an address of its own (main.ts `mountFrame`).
        history.replaceState(null, '', hash);
        go();
      },
    });
    const notice = el('p', 'presence');
    notice.setAttribute('role', 'status');
    page.append(notice);
    updatesPanel();
    const names = new Map(users.map((u) => [u.id, u.name]));
    const cancel = startPresence({
      store,
      userId,
      clock: input.clock,
      schedule: input.schedule,
      ...(input.presenceEveryMinutes === undefined
        ? {}
        : { everyMinutes: input.presenceEveryMinutes }),
      ...(input.presenceWindowMinutes === undefined
        ? {}
        : { windowMinutes: input.presenceWindowMinutes }),
      onOthers: (others) => {
        notice.textContent = presenceText(others, names);
      },
    });
    stopPresence = () => {
      cancel();
      stopPresence = () => undefined;
    };
  }

  void load().then((s) => {
    theme.set(s.theme ?? 'light');
    setTextSize(document.documentElement, s.textSize ?? 'normal');
    if (input.otherFolder !== undefined) showJoin();
    else if (s.folder === undefined) {
      if (input.mode === 'join') showJoin();
      // A creation left half done resumes on 01a, past the welcome already seen.
      else if (input.mode === 'new' || s.pendingWorkspace !== undefined) showCreate();
      else showWelcome();
    } else {
      // A start from a saved folder, whatever it turns out to be, is recovery: every way back
      // leads to it, never to «Crea il gruppo» (final review I2 and its two other paths).
      const saved = s.folder;
      recovery = () => open(saved, '', true);
      // No screen while the saved folder is read: the frame comes next, most of the times.
      opening();
      recovery();
    }
  });
  // The frame, or the next first start, watches the theme from here on.
  return {
    stop: () => {
      stopPresence();
      theme.stop();
    },
  };
}
