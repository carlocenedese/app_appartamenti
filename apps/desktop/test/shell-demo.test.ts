import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitChange, createUser, createWorkspace, recordPath } from '@bollette/core';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

// The frame inside the app (plan 97): the folder, the settings and the updater are in memory.
const hoisted = vi.hoisted(() => ({
  tauri: false,
  saved: undefined as string | undefined,
  fs: undefined as unknown,
  check: (): Promise<unknown> => Promise.resolve(null),
}));
vi.mock('@tauri-apps/api/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tauri-apps/api/core')>()),
  isTauri: () => hoisted.tauri,
  invoke: () => Promise.reject(new Error('no Tauri in the tests')),
}));
vi.mock('../src/machine-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/machine-settings')>()),
  tauriSettingsBackend: {
    exists: () => Promise.resolve(hoisted.saved !== undefined),
    readText: () =>
      hoisted.saved === undefined
        ? Promise.reject(new Error('missing'))
        : Promise.resolve(hoisted.saved),
    writeText: (text: string) => {
      hoisted.saved = text;
      return Promise.resolve();
    },
  },
}));
vi.mock('../src/tauri-store', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/tauri-store')>();
  // The real class on the folder in memory of each test.
  return {
    ...real,
    tauriFsBackend: new Proxy(
      {},
      { get: (_, key) => Reflect.get(hoisted.fs as object, key, hoisted.fs) },
    ),
  };
});
vi.mock('../src/pdf-view', () => ({
  pdfJsRenderer: { render: () => Promise.resolve({ pages: 1 }) },
}));
vi.mock('../src/updates-tauri', () => ({
  tauriUpdateBackend: { check: () => hoisted.check(), restart: () => Promise.resolve() },
}));

// A new launch per test (the answer of the update check at start is kept for the launch).
let showShellDemo: typeof import('../src/shell-demo').showShellDemo;

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;

/** The group in ROOT with the user u-1 «Mario». */
async function group(): Promise<void> {
  let n = 0;
  await createWorkspace(
    new TauriStore(ROOT, fs),
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Mario' } },
    [],
    () => '2026-11-13T10:00:00.000Z',
    () => `seed-op-${String(n++)}`,
  );
}

beforeEach(async () => {
  vi.resetModules();
  ({ showShellDemo } = await import('../src/shell-demo'));
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  hoisted.fs = fs;
  hoisted.tauri = false;
  hoisted.saved = undefined;
  hoisted.check = vi.fn(() => Promise.resolve(null));
  document.body.replaceChildren();
});

afterEach(() => {
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

const invented = [
  'Versione di sviluppo',
  'Cartella di prova',
  'dati fissi',
  'Elena',
  // A banner of `?stati` (DEMO_REASONS).
  'copia in conflitto',
];

describe('showShellDemo', () => {
  it('outside development builds ignores ?stati and ?prova and draws nothing', async () => {
    history.replaceState(null, '', '/?stati&prova#/home');
    const before = document.createElement('main');
    document.body.replaceChildren(before);
    await showShellDemo(false);
    expect([...document.body.children]).toEqual([before]);
    expect(document.body.textContent).toBe('');
  });

  it('outside development builds, a folder without a user draws nothing either', async () => {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT });
    hoisted.tauri = true;
    const before = document.createElement('main');
    document.body.replaceChildren(before);
    await showShellDemo(false);
    expect([...document.body.children]).toEqual([before]);
  });

  it('in development builds, ?stati and ?prova still work in the browser', async () => {
    history.replaceState(null, '', '/?stati#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Versione di sviluppo'));
    // The invented banners of `?stati`, under the one of the fixed data.
    await vi.waitFor(() => expect(document.querySelectorAll('.banner').length).toBeGreaterThan(1));
    history.replaceState(null, '', '/?prova#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Cartella di prova'));
  });

  it('on a folder inside the app: writes the presence every minute and stops it on exit', async () => {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    history.replaceState(null, '', '/?stati#/home');
    const every = vi.spyOn(window, 'setInterval');
    const cleared = vi.spyOn(window, 'clearInterval');
    await showShellDemo(false);
    await vi.waitFor(() => expect(fs.names(`${ROOT}/_app/presenza`)).toEqual(['u-1.json']));
    const minute = every.mock.calls.findIndex(([, ms]) => ms === 60_000);
    expect(minute).toBeGreaterThanOrEqual(0);
    const handle = every.mock.results[minute]?.value as number;
    expect(cleared).not.toHaveBeenCalledWith(handle);
    window.dispatchEvent(new Event('pagehide'));
    expect(cleared).toHaveBeenCalledWith(handle);
    for (const text of invented) expect(document.body.textContent).not.toContain(text);
  });

  it('on the store the first start opened: says who else is working', async () => {
    await group();
    const store = new TauriStore(ROOT, fs);
    let n = 0;
    await createUser(
      store,
      { id: 'u-2', name: 'Lucia' },
      'u-2',
      () => '2026-11-13T10:00:00.000Z',
      () => `x-${String(n++)}`,
    );
    fs.put(
      `${ROOT}/_app/presenza/u-2.json`,
      JSON.stringify({ userId: 'u-2', at: new Date().toISOString().replace(/\.\d+Z$/, '.000Z') }),
    );
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false, { store });
    await vi.waitFor(() =>
      expect(document.querySelector('.presence')?.textContent).toBe('Lucia sta lavorando'),
    );
    expect(document.querySelector<HTMLElement>('.presence')?.hidden).toBe(false);
  });

  it('a newer Robin found at start: a banner that stays, «Aggiorna» to Impostazioni', async () => {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    const close = vi.fn(() => Promise.resolve());
    const check = vi.fn(() =>
      Promise.resolve({ version: '0.2.0', currentVersion: '0.1.0', install: vi.fn(), close }),
    );
    hoisted.check = check;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('È disponibile Robin 0.2.0'),
    );
    const go = [...document.querySelectorAll('a')].find((a) => a.textContent === 'Aggiorna');
    expect(go?.getAttribute('href')).toBe('#/impostazioni');
    // Impostazioni shows the same offer, ready to install, without a second call.
    location.hash = '#/impostazioni';
    await vi.waitFor(() => expect(document.body.textContent).toContain('Installa e riavvia'));
    expect(document.body.textContent).toContain('È disponibile Robin 0.2.0');
    expect(check).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
  });
});

// Plan 97 Task 4: the steps 2–5 of «Inizia da zero», a strip over the pages of the frame.
describe('showShellDemo: the steps of «Inizia da zero»', () => {
  const label = () => document.querySelector('.setup-strip-label')?.textContent;
  const later = () =>
    [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Lo faccio dopo',
    ) as HTMLButtonElement;
  const step = () => (JSON.parse(hoisted.saved ?? '{}') as { setupStep?: unknown }).setupStep;
  /** A first apartment in the group, as «Aggiungi appartamento» writes it. */
  async function apartment(): Promise<void> {
    await commitChange(
      new TauriStore(ROOT, fs),
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Prova',
        changes: [
          {
            path: recordPath('apartment', 'apt-1'),
            before: undefined,
            after: {
              v: 1,
              rev: 1,
              id: 'apt-1',
              name: 'Bilocale',
              locatore: 'user1',
              posti: 2,
              annualitaStart: { month: 10, day: 1 },
            },
          },
        ],
      },
      () => '2026-11-13T10:00:00.000Z',
      () => 'op-apt',
    );
  }
  async function open(setupStep?: unknown): Promise<void> {
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1', setupStep });
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false);
  }

  it('step 2 on a new group; «Lo faccio dopo» with no apartment passes 3–5: 01d, then the Home', async () => {
    await group();
    await open(2);
    await vi.waitFor(() => expect(label()).toBe('PASSO 2 DI 5 · APPARTAMENTO'));
    const strip = document.querySelector('.setup-strip') as HTMLElement;
    expect(strip.closest('main')).not.toBeNull();
    expect(strip.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti');
    later().click();
    await vi.waitFor(() =>
      expect(document.querySelector('h2')?.textContent).toBe('Robin è pronto'),
    );
    expect(document.querySelector('.ready-list li')?.textContent).toBe(
      '0 appartamenti, 0 inquilini',
    );
    expect(document.activeElement).toBe(document.querySelector('h2'));
    await vi.waitFor(() => expect(step()).toBe('done'));
    const home = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Vai alla Home',
    ) as HTMLButtonElement;
    home.click();
    await vi.waitFor(() => expect(document.querySelector('main')).not.toBeNull());
    expect(location.hash).toBe('#/home');
    expect(document.querySelector('.setup-strip')).toBeNull();
    expect(document.querySelector('.first-run')).toBeNull();
  });

  it('a step already done is passed and saved; «Lo faccio dopo» goes on, the focus kept', async () => {
    await group();
    await apartment();
    await open(2);
    await vi.waitFor(() => expect(label()).toBe('PASSO 3 DI 5 · INQUILINI'));
    await vi.waitFor(() => expect(step()).toBe(3));
    const strip = document.querySelector('.setup-strip') as HTMLElement;
    expect(strip.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti/apt-1/inquilini');
    const button = later();
    button.focus();
    button.click();
    await vi.waitFor(() => expect(label()).toBe('PASSO 4 DI 5 · ESTRATTO CONTO'));
    await vi.waitFor(() => expect(step()).toBe(4));
    expect(document.activeElement).toBe(button);
    // On another page the strip is the same, over the content.
    location.hash = '#/scadenze';
    await vi.waitFor(() =>
      expect(document.querySelector('main h1')?.textContent).toContain('Scadenze'),
    );
    expect(label()).toBe('PASSO 4 DI 5 · ESTRATTO CONTO');
  });

  it('at a restart the step saved goes on; without a step, or done, no strip', async () => {
    await group();
    await apartment();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    // «Lo faccio dopo» on the last step: «Robin è pronto», and done.
    later().click();
    await vi.waitFor(() =>
      expect(document.querySelector('h2')?.textContent).toBe('Robin è pronto'),
    );
    await vi.waitFor(() => expect(step()).toBe('done'));
    for (const saved of [undefined, 'done']) {
      document.body.replaceChildren();
      vi.resetModules();
      ({ showShellDemo } = await import('../src/shell-demo'));
      await open(saved);
      await vi.waitFor(() => expect(document.querySelector('main')).not.toBeNull());
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(document.querySelector('.setup-strip')).toBeNull();
    }
  });

  it('in the browser only with ?prova and a step in the address, on an empty folder in memory', async () => {
    history.replaceState(null, '', '/?prova#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Cartella di prova'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(document.querySelector('.setup-strip')).toBeNull();
    document.body.replaceChildren();
    vi.resetModules();
    ({ showShellDemo } = await import('../src/shell-demo'));
    history.replaceState(null, '', '/?prova&passo=2#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(label()).toBe('PASSO 2 DI 5 · APPARTAMENTO'));
    // Never in a release build.
    document.body.replaceChildren();
    await showShellDemo(false);
    expect(document.body.textContent).toBe('');
  });
});
