/**
 * Updates (plan 16b): the «Aggiornamenti» panel. The check is the app's only network call (spec
 * section 28): never made while the switch in the machine settings is off, and an update is
 * installed only after the user's click. The updater plugin checks the signature. The card (R574):
 * the installed version and the state in one line, «Controlla ora» beside it, the switch below.
 */
import { loadMachineSettings, saveMachineSettings } from './machine-settings';
import type { SettingsBackend } from './machine-settings';
import { withInfo } from './info-tip';
import { button, el } from './view-util';

export interface AvailableUpdate {
  version: string;
  currentVersion: string;
  /** Downloads, verifies the signature and installs. */
  install(): Promise<void>;
  /** Frees the plugin's resource for an update that will not be installed. */
  close(): Promise<void>;
}

/** The updater, injected so the panel is tested without Tauri (real one: updates-tauri.ts). */
export interface UpdateBackend {
  /** `null` when there is nothing newer. */
  check(): Promise<AvailableUpdate | null>;
  restart(): Promise<void>;
  /** The installed version of the app, said in the card; absent: «Robin» alone. */
  currentVersion?(): Promise<string>;
}

export type CheckResult =
  | { kind: 'off' }
  | { kind: 'none' }
  | { kind: 'error' }
  | { kind: 'available'; update: AvailableUpdate };

/**
 * Whether the switch is on, read raw from the settings file: on only when the file is a JSON
 * object whose `checkUpdates` is missing or true. A missing, unreadable or corrupt file means off
 * (no network): the first start writes the file before the next launch checks (R286).
 */
export async function updatesOn(settings: SettingsBackend): Promise<boolean> {
  try {
    const parsed: unknown = JSON.parse(await settings.readText());
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return false;
    const value = (parsed as { checkUpdates?: unknown }).checkUpdates;
    return value === undefined || value === true;
  } catch {
    return false;
  }
}

const discard = (update: AvailableUpdate | undefined) => {
  void update?.close().catch(() => undefined);
};

/** Asks for a newer version, unless the switch is off; never throws. */
export async function checkForUpdate(
  settings: SettingsBackend,
  updater: UpdateBackend,
): Promise<CheckResult> {
  if (!(await updatesOn(settings))) return { kind: 'off' };
  try {
    const update = await updater.check();
    if (update === null) return { kind: 'none' };
    // The plugin offers only newer versions; the same one again is ignored all the same.
    if (update.version === update.currentVersion) {
      discard(update);
      return { kind: 'none' };
    }
    return { kind: 'available', update };
  } catch {
    // The error text is neither shown nor logged: it may hold paths or addresses.
    return { kind: 'error' };
  }
}

/** The answer of this launch, per updater (one in the app): shared by every panel and the frame. */
const launches = new WeakMap<UpdateBackend, Promise<CheckResult>>();
/** Per settings file: whether it was missing when this launch first asked (the very first launch). */
const firstLaunches = new WeakMap<SettingsBackend, Promise<boolean>>();

/**
 * Whether this is the very first launch: no settings file when it is first asked, which the first
 * start does before writing anything. Then nothing checks by itself until the next launch, so the
 * switch can be seen before the app's only network call (R286); «Controlla ora» still checks.
 */
export function noteLaunch(settings: SettingsBackend): Promise<boolean> {
  let first = firstLaunches.get(settings);
  if (first === undefined) {
    // A file that cannot be asked about counts as missing: no network.
    first = settings
      .exists()
      .then(
        (there) => !there,
        () => true,
      )
      .then((missing) => {
        // A reload of the window («Scegli un'altra cartella» of the Home) is the same launch: the
        // mark lives in the window's session, which ends when the app closes (R3-M1).
        if (missing) session((s) => s.setItem(FIRST_LAUNCH, '1'));
        return missing || session((s) => s.getItem(FIRST_LAUNCH) === '1') === true;
      });
    firstLaunches.set(settings, first);
  }
  return first;
}

const FIRST_LAUNCH = 'robin-primissimo-avvio';
/** `use` on the window's `sessionStorage`; `undefined` where there is none or it refuses. */
function session<T>(use: (storage: Storage) => T): T | undefined {
  try {
    return use(sessionStorage);
  } catch {
    return undefined;
  }
}

/**
 * The check at start (plan 16b, plan 97): once per launch, whether the first start or the frame
 * asks first; the offer stays open. A switch that was off, or a check that failed (Robin opened
 * before the network), is no answer: the next caller checks.
 */
export function checkAtLaunch(
  settings: SettingsBackend,
  updater: UpdateBackend,
): Promise<CheckResult> {
  const known = launches.get(updater);
  const ask = (): Promise<CheckResult> =>
    noteLaunch(settings).then((first) =>
      first ? { kind: 'off' } : checkForUpdate(settings, updater),
    );
  // The first caller's answer is everybody's: never two network calls for the same answer.
  const next =
    known === undefined
      ? ask()
      : known.then((result) => (result.kind === 'off' || result.kind === 'error' ? ask() : result));
  launches.set(updater, next);
  return next;
}

const TEXT = {
  off: 'Controllo degli aggiornamenti disattivato.',
  checking: 'Controllo in corso…',
  none: "è l'ultima versione",
  checkError:
    'Non è stato possibile controllare gli aggiornamenti. Controlla la connessione a internet e riprova più tardi.',
  installing: 'Scaricamento e installazione in corso…',
  installError:
    "Non è stato possibile installare l'aggiornamento. L'app resta com'era: riprova più tardi.",
  restartError: "Aggiornamento installato: chiudi e riapri l'app.",
  saveError: 'Non è stato possibile salvare.',
};

export interface UpdatesPanelInput {
  settings: SettingsBackend;
  updater: UpdateBackend;
  /** The check at start as the panel opens (`checkAtLaunch`: once per launch), if the switch is on. */
  checkAtStart?: boolean;
}

/** Fills `root` with the panel; resolves after the check at start, if any. */
export async function renderUpdatesPanel(
  root: HTMLElement,
  input: UpdatesPanelInput,
): Promise<void> {
  const { settings, updater } = input;
  const toggle = el('input', 'switch');
  toggle.type = 'checkbox';
  toggle.id = 'aggiornamenti-avvio';
  toggle.setAttribute('role', 'switch');
  const label = el('label', 'setting-name', "Controlla all'avvio");
  label.htmlFor = toggle.id;
  const start = el('div', 'setting updates-start');
  start.append(
    withInfo(label, 'aggiornamenti-avvio-info', [
      'Robin cerca una versione nuova a ogni avvio. È la sua unica connessione a internet.',
    ]),
    toggle,
  );
  // One small line: «Robin 0.1.9 · è l'ultima versione» (the dot is drawn by the style).
  const version = el('span', 'updates-version', 'Robin');
  const status = el('span', 'updates-status');
  status.setAttribute('aria-live', 'polite');
  const line = el('p', 'setting-help');
  line.append(version, status);
  const text = el('div', 'setting-text');
  text.append(el('h2', '', 'Aggiornamenti'), line);
  const actions = el('div', 'setting-actions');
  const checkNow = button('Controlla ora', () => void runCheck());
  checkNow.className = 'btn btn-small btn-outline';
  const top = el('div', 'setting');
  top.append(text, actions);
  root.replaceChildren(top, start);
  void updater.currentVersion?.().then(
    (v) => {
      version.textContent = `Robin ${v}`;
    },
    () => undefined,
  );

  /** The update on offer, closed when it is replaced or the switch goes off. */
  let offered: AvailableUpdate | undefined;
  let installButton: HTMLButtonElement | undefined;
  const show = (text: string, ...buttons: HTMLButtonElement[]) => {
    status.textContent = text;
    actions.replaceChildren(checkNow, ...buttons);
  };
  const dropOffer = () => {
    discard(offered);
    offered = installButton = undefined;
  };
  /** Nothing can be clicked while a check, an installation or a save runs. */
  const busy = (on: boolean) => {
    toggle.disabled = on;
    checkNow.disabled = on || !toggle.checked;
    if (installButton !== undefined) installButton.disabled = on;
  };

  async function runCheck(atStart = false): Promise<void> {
    if (!atStart) dropOffer();
    busy(true);
    show(TEXT.checking);
    const result = atStart
      ? await checkAtLaunch(settings, updater)
      : await checkForUpdate(settings, updater);
    // The newest answer is the one of this launch, for the panels drawn later; a failure is none.
    if (!atStart && result.kind !== 'error') launches.set(updater, Promise.resolve(result));
    else if (!atStart) launches.delete(updater);
    busy(false);
    // The switch is read again after the wait: an offer never outlives it.
    if (result.kind === 'off' || !toggle.checked) {
      if (result.kind === 'available') discard(result.update);
      launches.delete(updater);
      show(TEXT.off);
      return;
    }
    if (result.kind === 'available') {
      const update = result.update;
      offered = update;
      const install = button('Installa e riavvia', () => void runInstall(update));
      install.className = 'btn btn-small btn-primary';
      installButton = install;
      show(
        `È disponibile la versione ${update.version} (in uso: ${update.currentVersion}).`,
        install,
      );
    } else {
      show({ none: TEXT.none, error: TEXT.checkError }[result.kind]);
    }
  }

  async function runInstall(update: AvailableUpdate) {
    busy(true);
    status.textContent = TEXT.installing;
    try {
      await update.install();
    } catch {
      busy(false);
      status.textContent = TEXT.installError;
      return;
    }
    offered = undefined;
    // Windows: the installer has already closed the app. macOS: start the new version.
    try {
      await updater.restart();
    } catch {
      status.textContent = TEXT.restartError;
    }
  }

  toggle.addEventListener('change', () => {
    void (async () => {
      const on = toggle.checked;
      busy(true);
      try {
        // Read again and merge: the first start writes the same file.
        await saveMachineSettings(settings, {
          ...(await loadMachineSettings(settings)),
          checkUpdates: on,
        });
      } catch {
        toggle.checked = !on;
        busy(false);
        status.textContent = TEXT.saveError;
        return;
      }
      if (!on) {
        dropOffer();
        launches.delete(updater);
      }
      busy(false);
      if (!on) show(TEXT.off);
      else if (offered === undefined) show('');
    })();
  });

  const on = await updatesOn(settings);
  toggle.checked = on;
  busy(false);
  show(on ? '' : TEXT.off);
  if (on && input.checkAtStart === true && !(await noteLaunch(settings))) await runCheck(true);
}
