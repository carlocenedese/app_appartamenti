import { CORE_VERSION } from '@bollette/core';
import { isTauri } from '@tauri-apps/api/core';
import { bootView } from './boot';
import type { BootView } from './boot';

/** The line the window shows: the app name and the version of the calculation engine. */
export function renderVersion(): string {
  return `Robin, motore ${CORE_VERSION}`;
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

/** The first start into `main`; `other`: «Scegli un'altra cartella» of the Home (plan 85). */
function mountFirstRun(main: HTMLElement, other: boolean): void {
  const backHome = (): void => {
    location.hash = '#/home';
    location.reload();
  };
  void Promise.all([
    import('./first-run'),
    import('./machine-settings'),
    import('./tauri-store'),
  ]).then(([firstRun, settings, tauri]) => {
    firstRun.renderFirstRun(main, {
      settings: settings.tauriSettingsBackend,
      pickFolder: tauri.pickFolder,
      openStore: (folder) => new tauri.TauriStore(folder, tauri.tauriFsBackend),
      // The same files the installer bundles (R83), taken from the repository at build time: no network.
      seeds: () => Promise.resolve(Object.values(seedFiles)),
      clock: () => new Date().toISOString(),
      newId: () => crypto.randomUUID(),
      schedule: firstRun.everyInterval,
      // To the frame, which reads the folder just opened (the presence goes on there).
      onReady: () => {
        main.replaceChildren(document.createTextNode('Cartella pronta.'));
        backHome();
      },
      ...(other ? { otherFolder: { onBack: backHome } } : {}),
    });
  });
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

// The view of this window (plan 97): the installed app opens the first start, which opens the
// frame on the saved folder. The settings are read inside the app only: outside there is no folder.
if (typeof document !== 'undefined') {
  const tauri = isTauri();
  const { hash } = location;
  void (
    tauri
      ? import('./machine-settings').then((m) => m.loadMachineSettings(m.tauriSettingsBackend))
      : Promise.resolve({ folder: undefined })
  ).then(({ folder }) => mount(bootView({ dev: import.meta.env.DEV, tauri, hash, folder })));
}
