import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MachineSettings, SettingsBackend } from '../src/machine-settings';
import {
  checkAtLaunch,
  checkForUpdate,
  noteLaunch,
  renderUpdatesPanel,
  updatesOn,
} from '../src/updates';
import type { UpdateBackend } from '../src/updates';
import { infoText } from './helpers/info';

let saved: string | undefined;
const settings: SettingsBackend = {
  exists: () => Promise.resolve(saved !== undefined),
  readText: () =>
    saved === undefined ? Promise.reject(new Error('missing')) : Promise.resolve(saved),
  writeText: (text) => {
    saved = text;
    return Promise.resolve();
  },
};
const stored = (): MachineSettings => (saved === undefined ? {} : JSON.parse(saved));
const save = (s: MachineSettings) => {
  saved = JSON.stringify(s);
};

const install = vi.fn(() => Promise.resolve());
const restart = vi.fn(() => Promise.resolve());
const close = vi.fn(() => Promise.resolve());
/** A fake updater that offers `offer` (or nothing, or fails). */
function fakeUpdater(offer: { version: string; currentVersion: string } | null | Error) {
  const updater: UpdateBackend = {
    check: vi.fn(() =>
      offer instanceof Error
        ? Promise.reject(offer)
        : Promise.resolve(offer === null ? null : { ...offer, install, close }),
    ),
    restart,
  };
  return updater;
}

let root: HTMLElement;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const status = () => root.querySelector('.updates-status')?.textContent ?? '';
const buttonNamed = (label: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === label);
const click = (label: string) => {
  const b = buttonNamed(label);
  if (b === undefined) throw new Error(`no button ${label}`);
  b.click();
};
const toggle = () => {
  const t = root.querySelector<HTMLInputElement>('input[type=checkbox]');
  if (t === null) throw new Error('no switch');
  return t;
};

beforeEach(() => {
  // A new window for each test: the mark of the very first launch is not carried over (R3-M1).
  sessionStorage.clear();
  // The first start has written the settings file, without the switch.
  saved = '{}';
  close.mockReset().mockResolvedValue(undefined);
  install.mockReset().mockResolvedValue(undefined);
  restart.mockReset().mockResolvedValue(undefined);
  root = document.createElement('section');
});

describe('checkForUpdate', () => {
  it('makes no call when the switch is off', async () => {
    save({ checkUpdates: false });
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    expect(await checkForUpdate(settings, updater)).toEqual({ kind: 'off' });
    expect(updater.check).not.toHaveBeenCalled();
  });

  it('checks when the switch is missing from the file (on by default, open question)', async () => {
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    expect((await checkForUpdate(settings, updater)).kind).toBe('available');
  });

  it('is off, with no call, for a missing, corrupt or odd settings file', async () => {
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    for (const text of [undefined, '{"checkUpdates": ', '[]', 'null', '{"checkUpdates": "si"}']) {
      saved = text;
      expect(await updatesOn(settings)).toBe(false);
      expect(await checkForUpdate(settings, updater)).toEqual({ kind: 'off' });
    }
    expect(updater.check).not.toHaveBeenCalled();
  });

  it('reads the switch raw, whatever the other settings look like', async () => {
    saved = '{"folder": 7, "checkUpdates": true}';
    expect(await updatesOn(settings)).toBe(true);
    saved = '{"folder": 7, "checkUpdates": false}';
    expect(await updatesOn(settings)).toBe(false);
  });

  it('proposes nothing for the version in use, and frees what the plugin returned', async () => {
    expect(await checkForUpdate(settings, fakeUpdater(null))).toEqual({ kind: 'none' });
    const same = fakeUpdater({ version: '0.1.0', currentVersion: '0.1.0' });
    expect(await checkForUpdate(settings, same)).toEqual({ kind: 'none' });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('turns a network error into a result, not an exception', async () => {
    const updater = fakeUpdater(new Error('dns error: 192.0.2.1'));
    expect(await checkForUpdate(settings, updater)).toEqual({ kind: 'error' });
  });
});

describe('renderUpdatesPanel', () => {
  it('shows the installed version beside the state, and «Controlla ora» as a button of the app (R574)', async () => {
    const updater: UpdateBackend = {
      ...fakeUpdater(null),
      currentVersion: () => Promise.resolve('0.1.9'),
    };
    await renderUpdatesPanel(root, { settings, updater });
    await flush();
    const line = () => root.querySelector('.updates-version')?.parentElement?.textContent;
    // Nothing is said of the newest version before a check answers.
    expect(line()).toBe('Robin 0.1.9');
    expect(buttonNamed('Controlla ora')?.className).toBe('btn btn-small btn-secondary');
    click('Controlla ora');
    await flush();
    expect(root.querySelector('.updates-version')?.textContent).toBe('Robin 0.1.9');
    expect(status()).toBe("è l'ultima versione");
    expect(root.querySelector('.updates-status')?.getAttribute('aria-live')).toBe('polite');
  });

  it('says «Robin» alone when the version is not known', async () => {
    const failing: UpdateBackend = {
      ...fakeUpdater(null),
      currentVersion: () => Promise.reject(new Error('no')),
    };
    await renderUpdatesPanel(root, { settings, updater: failing });
    await flush();
    expect(root.querySelector('.updates-version')?.textContent).toBe('Robin');
    await renderUpdatesPanel(root, { settings, updater: fakeUpdater(null) });
    expect(root.querySelector('.updates-version')?.textContent).toBe('Robin');
  });

  it('«Controlla all’avvio» is a switch on a real checkbox, its reason behind an «i» (R574)', async () => {
    await renderUpdatesPanel(root, { settings, updater: fakeUpdater(null) });
    const box = toggle();
    expect(box.className).toBe('switch');
    expect(box.getAttribute('role')).toBe('switch');
    const label = root.querySelector('label');
    expect(label?.textContent).toBe("Controlla all'avvio");
    expect(label?.htmlFor).toBe(box.id);
    // The «i» is outside the label: pressing it does not flip the switch.
    expect(label?.querySelector('button')).toBeNull();
    expect(infoText(root, "Informazioni su Controlla all'avvio")).toBe(
      'Robin cerca una versione nuova a ogni avvio. È la sua unica connessione a internet.',
    );
    expect(root.textContent).not.toContain('(');
  });

  it('makes no network call at start when the switch is off, and «Controlla ora» is disabled', async () => {
    save({ checkUpdates: false });
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    expect(updater.check).not.toHaveBeenCalled();
    expect(toggle().checked).toBe(false);
    expect(buttonNamed('Controlla ora')?.disabled).toBe(true);
    expect(status()).toMatch(/disattivato/);
  });

  it('checks at start, shows the new version and installs only after the click', async () => {
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    expect(updater.check).toHaveBeenCalledTimes(1);
    expect(status()).toBe('È disponibile la versione 0.2.0.');
    expect(install).not.toHaveBeenCalled();
    expect(restart).not.toHaveBeenCalled();

    expect(buttonNamed('Installa e riavvia')?.className).toBe('btn btn-small btn-primary');
    click('Installa e riavvia');
    await flush();
    expect(install).toHaveBeenCalledTimes(1);
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it('does not check at start unless asked; «Controlla ora» checks', async () => {
    const updater = fakeUpdater(null);
    await renderUpdatesPanel(root, { settings, updater });
    expect(updater.check).not.toHaveBeenCalled();
    expect(buttonNamed('Installa e riavvia')).toBeUndefined();
    click('Controlla ora');
    await flush();
    expect(updater.check).toHaveBeenCalledTimes(1);
    expect(status()).toBe("è l'ultima versione");
    expect(buttonNamed('Installa e riavvia')).toBeUndefined();
  });

  it('shows a clear message on a network error, without the error text', async () => {
    await renderUpdatesPanel(root, {
      settings,
      updater: fakeUpdater(new Error('dns error: 192.0.2.1')),
      checkAtStart: true,
    });
    expect(status()).toMatch(/^Non è stato possibile controllare gli aggiornamenti/);
    expect(status()).not.toMatch(/dns/);
  });

  it('keeps the app as it was when the installation fails', async () => {
    install.mockRejectedValue(new Error('signature mismatch'));
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    click('Installa e riavvia');
    await flush();
    expect(restart).not.toHaveBeenCalled();
    expect(status()).toMatch(/^Non è stato possibile installare l'aggiornamento/);
    expect(buttonNamed('Installa e riavvia')?.disabled).toBe(false);
  });

  it('asks to reopen the app by hand when the restart fails after the installation', async () => {
    restart.mockRejectedValue(new Error('restart'));
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    click('Installa e riavvia');
    await flush();
    expect(install).toHaveBeenCalledTimes(1);
    expect(status()).toBe("Aggiornamento installato: chiudi e riapri l'app.");
  });

  it('locks the switch and the buttons while a check runs', async () => {
    let answer: (value: null) => void = () => undefined;
    const updater: UpdateBackend = {
      check: () => new Promise((resolve) => (answer = resolve)),
      restart,
    };
    await renderUpdatesPanel(root, { settings, updater });
    click('Controlla ora');
    await flush();
    expect(toggle().disabled).toBe(true);
    expect(buttonNamed('Controlla ora')?.disabled).toBe(true);
    answer(null);
    await flush();
    expect(toggle().disabled).toBe(false);
    expect(buttonNamed('Controlla ora')?.disabled).toBe(false);
  });

  it('locks the switch and both buttons while installing', async () => {
    let done: () => void = () => undefined;
    install.mockImplementation(() => new Promise<void>((resolve) => (done = resolve)));
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    click('Installa e riavvia');
    await flush();
    expect(toggle().disabled).toBe(true);
    expect(buttonNamed('Controlla ora')?.disabled).toBe(true);
    expect(buttonNamed('Installa e riavvia')?.disabled).toBe(true);
    done();
    await flush();
    expect(restart).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('frees an offered update when a new check replaces it', async () => {
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    click('Controlla ora');
    await flush();
    expect(updater.check).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledTimes(1);
    expect(buttonNamed('Installa e riavvia')).toBeDefined();
  });

  it('keeps the switch as it was when saving fails', async () => {
    const failing: SettingsBackend = {
      exists: settings.exists,
      readText: settings.readText,
      writeText: () => Promise.reject(new Error('disk')),
    };
    await renderUpdatesPanel(root, { settings: failing, updater: fakeUpdater(null) });
    toggle().checked = false;
    toggle().dispatchEvent(new Event('change'));
    await flush();
    expect(toggle().checked).toBe(true);
    expect(toggle().disabled).toBe(false);
    expect(status()).toBe('Non è stato possibile salvare. Riprova tra poco.');
  });

  it('never saves the switch over a file that does not read: the group folder is in it (R610)', async () => {
    await renderUpdatesPanel(root, { settings, updater: fakeUpdater(null) });
    saved = '{"folder":"/Dropbox/Gru';
    toggle().checked = false;
    toggle().dispatchEvent(new Event('change'));
    await flush();
    expect(saved).toBe('{"folder":"/Dropbox/Gru');
    expect(toggle().checked).toBe(true);
    expect(status()).toBe('Non è stato possibile salvare. Riprova tra poco.');
  });

  it('saves the switch without losing the other machine settings', async () => {
    save({ folder: '/Dropbox/Gruppo', userId: 'u-1' });
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    expect(toggle().checked).toBe(true);

    toggle().checked = false;
    toggle().dispatchEvent(new Event('change'));
    await flush();
    expect(stored()).toEqual({ folder: '/Dropbox/Gruppo', userId: 'u-1', checkUpdates: false });
    expect(buttonNamed('Installa e riavvia')).toBeUndefined();
    expect(close).toHaveBeenCalledTimes(1);
    expect(buttonNamed('Controlla ora')?.disabled).toBe(true);

    toggle().checked = true;
    toggle().dispatchEvent(new Event('change'));
    await flush();
    expect(stored().checkUpdates).toBe(true);
    expect(buttonNamed('Controlla ora')?.disabled).toBe(false);
    expect(updater.check).toHaveBeenCalledTimes(1);
  });
});

describe('checkAtLaunch', () => {
  it('checks once per launch for every panel and the frame, and keeps the offer open', async () => {
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    const [first, second] = await Promise.all([
      checkAtLaunch(settings, updater),
      checkAtLaunch(settings, updater),
    ]);
    expect(first.kind).toBe('available');
    expect(second).toBe(first);
    expect(updater.check).toHaveBeenCalledOnce();
    // Two panels at start (the first start, then Impostazioni): the same offer, no new call.
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    const other = document.createElement('section');
    await renderUpdatesPanel(other, { settings, updater, checkAtStart: true });
    expect(status()).toContain('0.2.0');
    expect(other.textContent).toContain('Installa e riavvia');
    expect(updater.check).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    // «Controlla ora» replaces the offer (the old one is closed) for every later panel too.
    click('Controlla ora');
    await flush();
    expect(updater.check).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenCalledOnce();
    const third = document.createElement('section');
    await renderUpdatesPanel(third, { settings, updater, checkAtStart: true });
    expect(third.textContent).toContain('Installa e riavvia');
    expect(updater.check).toHaveBeenCalledTimes(2);
  });

  it('the very first launch (no settings file at boot) never checks by itself (R286)', async () => {
    let file: string | undefined;
    const fresh: SettingsBackend = {
      exists: () => Promise.resolve(file !== undefined),
      readText: () =>
        file === undefined ? Promise.reject(new Error('missing')) : Promise.resolve(file),
      writeText: (text) => {
        file = text;
        return Promise.resolve();
      },
    };
    expect(await noteLaunch(fresh)).toBe(true);
    // The first start writes the file; the switch is on from now on, but not in this launch.
    file = '{}';
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    expect(await checkAtLaunch(fresh, updater)).toEqual({ kind: 'off' });
    await renderUpdatesPanel(root, { settings: fresh, updater, checkAtStart: true });
    expect(updater.check).not.toHaveBeenCalled();
    expect(toggle().checked).toBe(true);
    expect(status()).toBe('');
    click('Controlla ora');
    await flush();
    expect(updater.check).toHaveBeenCalledOnce();
  });

  it('a reload of the window in the very first launch checks nothing by itself either (R3-M1)', async () => {
    let file: string | undefined;
    const backend = (): SettingsBackend => ({
      exists: () => Promise.resolve(file !== undefined),
      readText: () =>
        file === undefined ? Promise.reject(new Error('missing')) : Promise.resolve(file),
      writeText: (text) => {
        file = text;
        return Promise.resolve();
      },
    });
    expect(await noteLaunch(backend())).toBe(true);
    file = '{}';
    // «Scegli un'altra cartella» of the Home reloads the page: the modules start again, with a
    // settings file that is there now. Still the same launch.
    const reloaded = backend();
    const updater = fakeUpdater({ version: '0.2.0', currentVersion: '0.1.0' });
    expect(await noteLaunch(reloaded)).toBe(true);
    expect(await checkAtLaunch(reloaded, updater)).toEqual({ kind: 'off' });
    expect(updater.check).not.toHaveBeenCalled();
    // A new launch (a new window): the file is there, the check runs.
    sessionStorage.clear();
    const next = backend();
    expect(await noteLaunch(next)).toBe(false);
  });

  it('an error is no answer either: the next panel asks again', async () => {
    let fail = true;
    const updater: UpdateBackend = {
      check: vi.fn(() =>
        fail
          ? Promise.reject(new Error('offline'))
          : Promise.resolve({ version: '0.2.0', currentVersion: '0.1.0', install, close }),
      ),
      restart,
    };
    expect((await checkAtLaunch(settings, updater)).kind).toBe('error');
    fail = false;
    expect((await checkAtLaunch(settings, updater)).kind).toBe('available');
    // A failed «Controlla ora» does not stand for the launch: the next panel asks again.
    await renderUpdatesPanel(root, { settings, updater, checkAtStart: true });
    fail = true;
    click('Controlla ora');
    await flush();
    fail = false;
    const later = document.createElement('section');
    await renderUpdatesPanel(later, { settings, updater, checkAtStart: true });
    expect(later.textContent).toContain('Installa e riavvia');
    expect(updater.check).toHaveBeenCalledTimes(4);
  });

  it('a switch that was off is no answer: once it is on, the launch checks', async () => {
    save({ checkUpdates: false });
    const updater = fakeUpdater(null);
    expect(await checkAtLaunch(settings, updater)).toEqual({ kind: 'off' });
    save({});
    expect(await checkAtLaunch(settings, updater)).toEqual({ kind: 'none' });
    expect(await checkAtLaunch(settings, updater)).toEqual({ kind: 'none' });
    expect(updater.check).toHaveBeenCalledOnce();
  });
});
