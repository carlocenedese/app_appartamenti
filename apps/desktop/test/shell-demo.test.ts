import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkspace } from '@bollette/core';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

// The frame inside the app (plan 97): the folder, the settings and the updater are in memory.
const hoisted = vi.hoisted(() => ({
  tauri: false,
  saved: undefined as string | undefined,
  fs: undefined as unknown,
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
  tauriUpdateBackend: { check: () => Promise.resolve(null), restart: () => Promise.resolve() },
}));

const { showShellDemo } = await import('../src/shell-demo');

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;

beforeEach(() => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  hoisted.fs = fs;
  hoisted.tauri = false;
  hoisted.saved = undefined;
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
  it('outside development builds ignores ?stati and ?prova and draws no invented data', async () => {
    history.replaceState(null, '', '/?stati&prova#/home');
    await showShellDemo(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (const text of invented) expect(document.body.textContent).not.toContain(text);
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
    let n = 0;
    await createWorkspace(
      new TauriStore(ROOT, fs),
      { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Mario' } },
      [],
      () => '2026-11-13T10:00:00.000Z',
      () => `seed-op-${String(n++)}`,
    );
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
});
