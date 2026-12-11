/**
 * First start (design of plan 6): «Crea gruppo», «Unisciti a un gruppo», «Chi sei?», the read-only
 * messages and the presence notice. A thin view over the core: what may be written comes from
 * `assessWorkspace`, who exists from `liveUsers`, who is active from `othersActive`.
 * User names are shown on screen only, never logged.
 */
import {
  CORE_VERSION,
  DATA_FORMAT,
  assessWorkspace,
  createUser,
  FileAccessError,
  UnreadableRecordsError,
  createWorkspace,
  liveUsers,
  othersActive,
  raiseDataFormat,
  readOnlyMessage,
  readPresence,
  repairDiverged,
  writePresence,
} from '@bollette/core';
import type { Store, User, WorkspaceAssessment } from '@bollette/core';
import { loadMachineSettings, saveMachineSettings } from './machine-settings';
import { isTooBroadFolder } from './tauri-store';
import type { SettingsBackend } from './machine-settings';
import { once } from './boot';
import { noteLaunch, renderUpdatesPanel } from './updates';
import type { UpdateBackend } from './updates';
import { button, el } from './view-util';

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
}

const APP = { version: CORE_VERSION, schemaVersion: DATA_FORMAT };
const TOO_BROAD =
  'La cartella scelta è troppo ampia (la cartella principale del disco o la cartella home): ' +
  "l'app avrebbe accesso a tutti i file che contiene. Scegli una cartella dentro, per esempio in Dropbox.";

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
  const ready = once(input.onReady);
  /**
   * Set by «Non trovo la cartella di Robin»: «Riprova» on the saved folder. From then on no
   * screen offers «Crea gruppo», and every choice of a folder can go back to it.
   */
  let recovery: (() => void) | undefined;
  /**
   * Whether another folder is saved only once it opens writable with its user: while a saved folder
   * is to be kept (recovery, «Scegli un'altra cartella» of the Home), a folder only looked at
   * never replaces it.
   */
  const keepSaved = (): boolean => recovery !== undefined || input.otherFolder !== undefined;

  root.classList.add('first-run');
  // The screens, and under them the updates panel once one is shown.
  const page = el('div');
  root.replaceChildren(page);
  let updatesShown = false;

  function show(title: string, ...children: HTMLElement[]): void {
    page.replaceChildren(el('h2', '', title), ...children);
    const { updater } = input;
    if (updater === undefined || updatesShown) return;
    updatesShown = true;
    // Not on a fresh install: without the settings file the switch reads off (R286), and the
    // panel would say «disattivato» on the welcome; it comes once the file is written.
    input.settings.exists().then(
      (there) => {
        if (!there) {
          updatesShown = false;
          return;
        }
        const updates = el('section', 'updates');
        root.append(updates);
        void renderUpdatesPanel(updates, { settings: input.settings, updater, checkAtStart: true });
      },
      () => {
        updatesShown = false;
      },
    );
  }
  function errorLine(text = ''): HTMLParagraphElement {
    const p = el('p', 'error', text);
    p.setAttribute('role', 'alert');
    return p;
  }
  function link(label: string, onClick: () => void): HTMLButtonElement {
    const b = button(label, onClick);
    b.className = 'link';
    return b;
  }
  function field(name: string, label: string): [HTMLLabelElement, HTMLInputElement] {
    const box = el('label', 'field');
    const input = el('input');
    input.name = name;
    input.type = 'text';
    input.maxLength = 200;
    box.append(el('span', '', label), input);
    return [box, input];
  }
  function message(title: string, text: string): void {
    show(
      title,
      el('p', '', text),
      button("Scegli un'altra cartella", () => showJoin(), true),
    );
  }
  /**
   * The saved folder that does not answer at start (disk unplugged, moved; or an error reading
   * it): «Riprova», and never «Crea gruppo» (recovery).
   */
  function notFound(
    folder: string,
    title = 'Non trovo la cartella di Robin',
    text = 'Robin non raggiunge la cartella del gruppo. Controlla che il disco sia collegato e che ' +
      'Dropbox sia acceso e sincronizzato su questo computer, poi riprova.',
  ): void {
    const retry = (): void => open(folder, '', true);
    recovery = retry;
    const again = button(
      'Riprova',
      () => {
        again.disabled = true;
        retry();
      },
      true,
    );
    show(
      title,
      el('p', '', text),
      again,
      link("Scegli un'altra cartella", () => showJoin()),
    );
  }
  /** `auto`: the saved folder at start, which opens the frame at once when nothing is to be asked. */
  const open = (folder: string, note = '', auto = false): void => {
    openFolder(folder, note, auto).catch((error: unknown) => {
      // These errors carry a relative path and say what to do; any other stays generic.
      if (error instanceof FileAccessError || error instanceof UnreadableRecordsError)
        message('Sola lettura', error.message);
      else if (auto)
        notFound(
          folder,
          'Cartella non raggiungibile',
          'Non è stato possibile leggere la cartella.',
        );
      else message('Cartella non raggiungibile', 'Non è stato possibile leggere la cartella.');
    });
  };

  function showCreate(): void {
    const [groupLabel, group] = field('group', 'Nome del gruppo');
    const [meLabel, me] = field('me', 'Il tuo nome');
    const error = errorLine();
    const create = button('Crea gruppo', () => void run(), true);
    async function run(): Promise<void> {
      error.textContent = '';
      const name = group.value.trim();
      const userName = me.value.trim();
      if (name === '' || userName === '') {
        error.textContent = 'Scrivi il nome del gruppo e il tuo nome.';
        return;
      }
      create.disabled = true;
      try {
        const folder = await input.pickFolder();
        if (folder === null) return;
        if (isTooBroadFolder(folder)) {
          error.textContent = TOO_BROAD;
          return;
        }
        const settings = await load();
        // The ids are fixed once and saved before any write, so a retry on the same folder resumes.
        const pending =
          settings.pendingWorkspace?.folder === folder
            ? settings.pendingWorkspace
            : { folder, workspaceId: input.newId(), userId: input.newId() };
        await saveMachineSettings(input.settings, { ...settings, pendingWorkspace: pending });
        await createWorkspace(
          input.openStore(folder),
          { workspaceId: pending.workspaceId, name, user: { id: pending.userId, name: userName } },
          await input.seeds(),
          input.clock,
          input.newId,
        );
        // Read again: the updates switch may have been saved while the group was being created.
        const done = { ...(await load()), folder, userId: pending.userId };
        delete done.pendingWorkspace;
        await saveMachineSettings(input.settings, done);
        open(folder);
      } catch (e) {
        if (e instanceof RangeError) {
          // Ruling: a refusal is not an interrupted creation, so its ids are dropped (the same
          // folder would only be refused again; a later empty folder gets fresh ones).
          const current = await load();
          delete current.pendingWorkspace;
          await saveMachineSettings(input.settings, current).catch(() => undefined);
          error.textContent =
            'Questa cartella contiene già dei dati di un gruppo. Per entrarci usa «Unisciti a un ' +
            'gruppo»; per crearne uno nuovo scegli una cartella vuota.';
          return;
        }
        error.textContent =
          'Non è stato possibile creare il gruppo. Se la cartella contiene già un gruppo, usa ' +
          '«Unisciti a un gruppo»; altrimenti riprova con la stessa cartella: il lavoro fatto non si perde.';
      } finally {
        create.disabled = false;
      }
    }
    show(
      'Crea gruppo',
      el('p', '', 'Scegli una cartella vuota nella cartella condivisa (per esempio in Dropbox).'),
      groupLabel,
      meLabel,
      error,
      create,
      link('Unisciti a un gruppo', () => showJoin()),
    );
  }

  /** `back`: «Torna alla cartella di prima»; `create: false` leaves «Crea gruppo» out. */
  function showJoin(
    back = recovery ?? input.otherFolder?.onBack,
    create = recovery === undefined,
  ): void {
    const error = errorLine();
    const choose = button(
      'Scegli la cartella del gruppo',
      () => {
        input.pickFolder().then(
          (folder) => {
            if (folder !== null) open(folder);
          },
          () => {
            error.textContent = 'Non è stato possibile aprire la scelta della cartella.';
          },
        );
      },
      true,
    );
    show(
      'Unisciti a un gruppo',
      el('p', '', 'Scegli la cartella condivisa che contiene già il gruppo.'),
      error,
      choose,
      ...(create ? [link('Crea gruppo', showCreate)] : []),
      // Nothing was changed yet: the folder of before is still the one saved.
      ...(back === undefined ? [] : [link('Torna alla cartella di prima', back)]),
    );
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
    const save = async (): Promise<void> => {
      if (settings.folder !== folder)
        await saveMachineSettings(input.settings, { ...(await load()), folder });
    };
    if (!keepSaved() || auto) await save();
    if (!assessment.writable) {
      showReadOnly(folder, store, assessment, note);
      return;
    }
    const users = await liveUsers(store);
    const me = users.find((u) => u.id === settings.userId);
    if (me === undefined) {
      showWho(folder, store, users);
      return;
    }
    await save();
    // No «Gruppo pronto»: the frame writes the presence from here on.
    if (auto) ready({ folder, userId: me.id, store });
    else showReady(folder, store, me.id, users);
  }

  function showReadOnly(
    folder: string,
    store: Store,
    assessment: WorkspaceAssessment,
    note: string,
  ): void {
    // Every reason with what to do and its files (paths relative to the folder: on screen only).
    const reasons = assessment.reasons.map(({ code, paths }) => {
      const box = el('div', 'reason');
      box.append(el('p', '', readOnlyMessage(code)));
      if (!paths.every((path) => path === '_app/workspace.json')) {
        const list = el('ul');
        for (const path of paths) list.append(el('li', '', path));
        box.append(list);
      }
      return box;
    });
    const has = (code: string) => assessment.reasons.some((reason) => reason.code === code);
    const actions: HTMLElement[] = [];
    if (has('older-format') && assessment.reasons.length === 1) {
      const raise = button(
        'Aggiorna i dati della cartella',
        () => {
          raise.disabled = true;
          raiseDataFormat(store).then(
            () => open(folder),
            () => open(folder, 'Non è stato possibile aggiornare i dati della cartella.'),
          );
        },
        true,
      );
      actions.push(raise);
    }
    if (has('diverged')) {
      // Only a diverged record is repaired, and only when the user asks; the rest is reported.
      const repair = button(
        'Ripara',
        () => {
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
            open(folder, failed);
          })();
        },
        true,
      );
      actions.push(repair);
    }
    show(
      'Sola lettura',
      ...reasons,
      errorLine(note),
      ...actions,
      link('Ricontrolla', () => open(folder)),
      link("Scegli un'altra cartella", () => showJoin()),
    );
  }

  function showWho(folder: string, store: Store, users: User[]): void {
    const select = el('select');
    select.setAttribute('aria-label', 'Utente');
    for (const u of users) {
      const o = el('option', '', u.name);
      o.value = u.id;
      select.append(o);
    }
    const fresh = el('option', '', 'Nuovo utente');
    fresh.value = '';
    select.append(fresh);
    const [meLabel, me] = field('me', 'Il tuo nome');
    const sync = () => {
      meLabel.hidden = select.value !== '';
    };
    select.addEventListener('change', sync);
    sync();
    const error = errorLine();
    const go = button(
      'Continua',
      () => {
        go.disabled = true;
        void (async () => {
          error.textContent = '';
          let userId = select.value;
          try {
            if (userId === '') {
              if (me.value.trim() === '') {
                error.textContent = 'Scrivi il tuo nome.';
                return;
              }
              userId = input.newId();
              await createUser(
                store,
                { id: userId, name: me.value.trim() },
                userId,
                input.clock,
                input.newId,
              );
            }
            // The folder with its user: a folder kept back (`keepSaved`) is saved here.
            await saveMachineSettings(input.settings, { ...(await load()), folder, userId });
            open(folder);
          } catch {
            error.textContent = 'Non è stato possibile salvare.';
          } finally {
            go.disabled = false;
          }
        })();
      },
      true,
    );
    show(
      'Chi sei?',
      el('p', '', 'Scegli il tuo nome tra gli utenti del gruppo, o aggiungilo.'),
      select,
      meLabel,
      error,
      go,
    );
  }

  function showReady(folder: string, store: S, userId: string, users: User[]): void {
    const continueButton = button(
      'Continua',
      () => {
        continueButton.disabled = true;
        ready({ folder, userId, store });
      },
      true,
    );
    const notice = el('p', 'presence');
    notice.setAttribute('role', 'status');
    show('Gruppo pronto', el('p', '', 'La cartella del gruppo è aperta.'), notice, continueButton);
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

  if (input.otherFolder !== undefined) showJoin();
  else {
    void load().then((s) => {
      if (s.folder === undefined) {
        showCreate();
        return;
      }
      // No screen while the saved folder is read: the frame comes next, most of the times.
      page.replaceChildren(el('p', 'opening', 'Apro la cartella…'));
      open(s.folder, '', true);
    });
  }
  return { stop: () => stopPresence() };
}
