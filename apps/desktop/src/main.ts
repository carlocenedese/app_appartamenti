import { CORE_VERSION } from '@bollette/core';
import { isTauri } from '@tauri-apps/api/core';
import { bootView, once } from './boot';
import type { BootView } from './boot';
import { language, setLanguage, startLanguage } from './i18n';
import type { TauriStore } from './tauri-store';

// The two texts of this file are written here in both languages, not in a catalogue: they are
// needed before anything else is loaded (plan 106).

/** The line the window shows: the app name and the version of the calculation engine. */
export function renderVersion(): string {
  return language() === 'en' ? `Robin, engine ${CORE_VERSION}` : `Robin, motore ${CORE_VERSION}`;
}

/** Writes the version line into `element`, replacing what it showed before. */
export function showVersion(element: { textContent: string | null }): void {
  element.textContent = renderVersion();
}

// Entry point of the window. Importing this module outside a browser (the tests run in Node)
// does nothing: there is no document to write into.
if (typeof document !== 'undefined') {
  const element = document.getElementById('version');
  if (element !== null) showVersion(element);
}

const seedFiles = import.meta.glob<unknown>('../../../python/seed-profiles/*.json', {
  eager: true,
  import: 'default',
});

/**
 * A part of the app that did not load (a dynamic import, the frame failing to start): one fixed
 * line instead of a window stuck on «Apro la cartella…» (final review M5).
 */
function failed(): void {
  const line = document.createElement('p');
  line.setAttribute('role', 'alert');
  line.textContent =
    language() === 'en'
      ? 'Robin could not be opened. Close the app and open it again.'
      : "Non è stato possibile aprire Robin. Chiudi e riapri l'app.";
  (document.querySelector('main') ?? document.body).replaceChildren(line);
}

/** The frame in this page, once: a second `onReady` (a double click) mounts nothing more. */
const mountFrame = once((ready: { store: TauriStore; folder: string; userId: string }): void => {
  // An address of the frame (a reload of the window) keeps its page.
  if (!location.hash.startsWith('#/')) history.replaceState(null, '', '#/home');
  import('./shell-demo').then((m) => m.showShellDemo(import.meta.env.DEV, ready)).catch(failed);
});

/** The first start into `main`; `other`: «Scegli un'altra cartella» of the Home (plan 85). */
function mountFirstRun(main: HTMLElement, other: boolean): void {
  const tauri = isTauri();
  Promise.all([
    import('./first-run'),
    import('./machine-settings'),
    import('./tauri-store'),
    tauri ? import('./updates-tauri') : undefined,
  ])
    .then(([firstRun, settings, store, updates]) => {
      const screen = document.createElement('div');
      main.replaceChildren(screen);
      const handle = firstRun.renderFirstRun(screen, {
        settings: settings.tauriSettingsBackend,
        pickFolder: store.pickFolder,
        openStore: (folder) => new store.TauriStore(folder, store.tauriFsBackend),
        move: (opened, from, to) => opened.moveFile(from, to),
        // The same files the installer bundles (R83), taken from the repository at build time: no network.
        seeds: () => Promise.resolve(Object.values(seedFiles)),
        clock: () => new Date().toISOString(),
        newId: () => crypto.randomUUID(),
        schedule: firstRun.everyInterval,
        // The frame in this page, on the folder just opened and checked (the presence goes on
        // there): no reload, so the folder is not read again from the start.
        onReady: (ready) => {
          handle.stop();
          mountFrame(ready);
        },
        // «Torna alla cartella di prima»: the saved folder is checked again from the start.
        ...(other
          ? {
              otherFolder: {
                onBack: () => {
                  handle.stop();
                  history.replaceState(null, '', location.pathname);
                  mountFirstRun(main, false);
                },
              },
            }
          : {}),
        ...(updates === undefined ? {} : { updater: updates.tauriUpdateBackend }),
      });
    })
    .catch(failed);
}

/** Shows `view` (boot.ts); the version line is already there. */
function mount(view: BootView): void {
  const main = document.querySelector('main') as HTMLElement;
  // `import.meta.env.DEV` again, so a release build leaves the demo out.
  if (import.meta.env.DEV && view === 'utenze-demo') {
    void import('./demo').then((m) => m.showDemo(main));
  } else if (view === 'shell') {
    void import('./shell-demo').then((m) => m.showShellDemo(import.meta.env.DEV));
  } else if (view === 'first-run' || view === 'first-run-other') {
    mountFirstRun(main, view === 'first-run-other');
  }
}

// The view of this window (plan 97): the installed app opens the first start, which checks the
// saved folder and opens the frame on it. The language comes first (plan 106): the views pick
// their texts as they are loaded, so none is imported before it is known.
if (typeof document !== 'undefined') {
  void startLanguage({
    tauri: isTauri(),
    search: location.search,
    saved: async () => {
      const settings = await import('./machine-settings');
      return (await settings.loadMachineSettings(settings.tauriSettingsBackend)).language;
    },
  }).then((chosen) => {
    setLanguage(chosen);
    document.documentElement.lang = chosen;
    const element = document.getElementById('version');
    if (element !== null) showVersion(element);
    mount(bootView({ dev: import.meta.env.DEV, tauri: isTauri(), hash: location.hash }));
  });
}
