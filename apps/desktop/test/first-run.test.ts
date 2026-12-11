import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createUser, createWorkspace, liveUsers, repairDiverged } from '@bollette/core';
import { renderFirstRun, startPresence } from '../src/first-run';
import type { FirstRunInput } from '../src/first-run';
import type { MachineSettings, SettingsBackend } from '../src/machine-settings';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

vi.mock('@bollette/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@bollette/core')>();
  return { ...core, repairDiverged: vi.fn(core.repairDiverged) };
});

const ROOT = '/Dropbox/Gruppo';
const NOW = '2026-11-13T10:00:00.000Z';

/** A store that fails once on a chosen path, to interrupt createWorkspace. */
class FlakyStore extends TauriStore {
  failOn: string | undefined;
  override async writeJsonAtomic(path: string, value: unknown): Promise<void> {
    if (path === this.failOn) {
      this.failOn = undefined;
      throw new Error('interrotto');
    }
    return super.writeJsonAtomic(path, value);
  }
}

let fs: MemoryFs;
let store: FlakyStore;
let saved: string | undefined;
let root: HTMLElement;
let ids: number;
const ticks: { ms: number; tick: () => void }[] = [];
const stop = vi.fn();

/** A new one per test: each test is a launch of its own (the very first launch is per backend). */
let settingsBackend: SettingsBackend;
const newSettingsBackend = (): SettingsBackend => ({
  exists: () => Promise.resolve(saved !== undefined),
  readText: () =>
    saved === undefined ? Promise.reject(new Error('missing')) : Promise.resolve(saved),
  writeText: (text) => {
    saved = text;
    return Promise.resolve();
  },
});
const settings = (): MachineSettings => (saved === undefined ? {} : JSON.parse(saved));
const newId = () => `id-${String(ids++)}`;

function input(over: Partial<FirstRunInput> = {}): FirstRunInput {
  return {
    settings: settingsBackend,
    pickFolder: vi.fn(() => Promise.resolve(ROOT)),
    openStore: () => store,
    seeds: () => Promise.resolve([]),
    clock: () => NOW,
    newId,
    schedule: (ms, tick) => {
      ticks.push({ ms, tick });
      return stop;
    },
    onReady: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new FlakyStore(ROOT, fs);
  saved = undefined;
  settingsBackend = newSettingsBackend();
  ids = 0;
  ticks.length = 0;
  stop.mockReset();
  vi.mocked(repairDiverged).mockClear();
  root = document.createElement('div');
});

const heading = () => root.querySelector('h2')?.textContent;
const primaries = () => root.querySelectorAll('button.primary');
const primary = () => primaries()[0] as HTMLButtonElement;
const buttonNamed = (text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;
function type(name: string, text: string): void {
  const field = root.querySelector(`input[name="${name}"]`) as HTMLInputElement;
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
const screen = (title: string) => vi.waitFor(() => expect(heading()).toBe(title));

/** «Chi sei?» → Mario → «Gruppo pronto»: the saved user alone would open the frame at once. */
async function chooseMario(): Promise<void> {
  await screen('Chi sei?');
  const select = root.querySelector('select') as HTMLSelectElement;
  select.value = 'u-1';
  select.dispatchEvent(new Event('change'));
  primary().click();
  await screen('Gruppo pronto');
}

/** A workspace in ROOT with the user u-1 «Mario»; the machine is u-1 unless said otherwise. */
async function existingGroup(machine: MachineSettings = { folder: ROOT, userId: 'u-1' }) {
  let n = 0;
  await createWorkspace(
    new TauriStore(ROOT, fs),
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Mario' } },
    [],
    () => NOW,
    () => `seed-op-${String(n++)}`,
  );
  saved = JSON.stringify(machine);
}

describe('renderFirstRun: «Crea gruppo»', () => {
  it('saves pendingWorkspace before writing and reuses its ids on a retry with the same folder', async () => {
    renderFirstRun(root, input());
    await screen('Crea gruppo');
    type('group', 'Casa al mare');
    type('me', 'Mario');

    let pendingAtFirstWrite: unknown;
    const write = store.writeJsonAtomic.bind(store);
    store.writeJsonAtomic = async (path, value) => {
      pendingAtFirstWrite ??= settings().pendingWorkspace ?? null;
      return write(path, value);
    };
    store.failOn = '_app/workspace.json';
    primary().click();
    await vi.waitFor(() => expect(root.querySelector('.error')?.textContent).not.toBe(''));
    const pending = settings().pendingWorkspace;
    expect(pending).toEqual({ folder: ROOT, workspaceId: 'id-0', userId: 'id-1' });
    expect(pendingAtFirstWrite).toEqual(pending);
    expect(settings().folder).toBeUndefined();

    primary().click();
    await screen('Gruppo pronto');
    const workspace = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    expect(workspace.workspaceId).toBe('id-0');
    expect((await liveUsers(store)).map((u) => u.id)).toEqual(['id-1']);
    expect(settings()).toEqual({ folder: ROOT, userId: 'id-1' });
  });

  it('refuses a folder that already holds data of a group, with a message and no pending ids', async () => {
    // Another group arrived without its workspace.json.
    let n = 0;
    await createUser(
      store,
      { id: 'u-9', name: 'Zeno' },
      'u-9',
      () => NOW,
      () => `z-${String(n++)}`,
    );
    renderFirstRun(root, input());
    await screen('Crea gruppo');
    type('group', 'Casa al mare');
    type('me', 'Mario');
    primary().click();
    await vi.waitFor(() =>
      expect(root.querySelector('.error')?.textContent).toContain('già dei dati'),
    );
    expect(fs.names(`${ROOT}/_app`)).not.toContain('workspace.json');
    expect((await liveUsers(store)).map((u) => u.id)).toEqual(['u-9']);
    expect(settings().pendingWorkspace).toBeUndefined();
  });

  it('refuses a home folder or a root before writing anything', async () => {
    renderFirstRun(root, input({ pickFolder: () => Promise.resolve('/Users/user2') }));
    await screen('Crea gruppo');
    type('group', 'Casa al mare');
    type('me', 'Mario');
    primary().click();
    await vi.waitFor(() =>
      expect(root.querySelector('.error')?.textContent).toContain('troppo ampia'),
    );
    expect(saved).toBeUndefined();
  });

  it('starts a new group with new ids when the retry picks another folder', async () => {
    saved = JSON.stringify({
      pendingWorkspace: { folder: '/Dropbox/Altro', workspaceId: 'old-ws', userId: 'old-u' },
    });
    renderFirstRun(root, input());
    await screen('Crea gruppo');
    type('group', 'Casa al mare');
    type('me', 'Mario');
    primary().click();
    await screen('Gruppo pronto');
    expect(settings().userId).not.toBe('old-u');
    expect((await liveUsers(store)).map((u) => u.id)).toEqual([settings().userId]);
  });

  it('switches to «Unisciti a un gruppo» and back', async () => {
    renderFirstRun(root, input());
    await screen('Crea gruppo');
    buttonNamed('Unisciti a un gruppo').click();
    await screen('Unisciti a un gruppo');
    expect(primaries()).toHaveLength(1);
    buttonNamed('Crea gruppo').click();
    await screen('Crea gruppo');
    expect(primaries()).toHaveLength(1);
  });

  it('joins a valid group folder and asks who the user is', async () => {
    await existingGroup({});
    renderFirstRun(root, input());
    await screen('Crea gruppo');
    buttonNamed('Unisciti a un gruppo').click();
    await screen('Unisciti a un gruppo');
    primary().click();
    await screen('Chi sei?');
    expect(settings().folder).toBe(ROOT);
  });
});

describe('renderFirstRun: another folder (plan 85)', () => {
  it('«Torna alla cartella di prima» after a read-only folder: the folder of before, checked again', async () => {
    await existingGroup();
    const B = '/Dropbox/Copia';
    fs.dirs.add(B);
    let n = 0;
    await createWorkspace(
      new TauriStore(B, fs),
      { workspaceId: 'ws-b', name: 'Copia', user: { id: 'u-9', name: 'Zeno' } },
      [],
      () => NOW,
      () => `b-op-${String(n++)}`,
    );
    // A conflict copy makes B read-only.
    const copy = `${B}/_app/dati/user/u-9 (Copia in conflitto di PC 2026-11-18).json`;
    fs.put(copy, await fs.readText(`${B}/_app/dati/user/u-9.json`));
    const onBack = vi.fn();
    const openStore = (folder: string) => new TauriStore(folder, fs);
    renderFirstRun(
      root,
      input({ otherFolder: { onBack }, openStore, pickFolder: () => Promise.resolve(B) }),
    );
    await screen('Unisciti a un gruppo');
    primary().click();
    await screen('Sola lettura');
    // Not saved: B did not open writable with a known user.
    expect(settings().folder).toBe(ROOT);
    buttonNamed("Scegli un'altra cartella").click();
    await screen('Unisciti a un gruppo');
    buttonNamed('Torna alla cartella di prima').click();
    expect(onBack).toHaveBeenCalledOnce();
    // What main.ts does on «Torna»: the first start again, which checks the saved folder.
    const onReady = vi.fn();
    const again = document.createElement('div');
    renderFirstRun(again, input({ onReady, openStore }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: ROOT, userId: 'u-1' });
  });

  it('starts on the choice, never opens the saved folder, and keeps it until another opens', async () => {
    await existingGroup();
    const OTHER = '/Dropbox/Altro';
    fs.dirs.add(OTHER);
    let n = 0;
    await createWorkspace(
      new TauriStore(OTHER, fs),
      { workspaceId: 'ws-2', name: 'Altro', user: { id: 'u-2', name: 'user2' } },
      [],
      () => NOW,
      () => `other-op-${String(n++)}`,
    );
    const onBack = vi.fn();
    const pickFolder = vi.fn<FirstRunInput['pickFolder']>(() => Promise.resolve(null));
    const openStore = vi.fn((folder: string) =>
      folder === ROOT ? store : new TauriStore(folder, fs),
    );
    renderFirstRun(root, input({ otherFolder: { onBack }, pickFolder, openStore }));
    await screen('Unisciti a un gruppo');
    expect(openStore).not.toHaveBeenCalled();
    // Cancelled: the folder of before stays.
    primary().click();
    await vi.waitFor(() => expect(pickFolder).toHaveBeenCalledOnce());
    expect(heading()).toBe('Unisciti a un gruppo');
    expect(settings().folder).toBe(ROOT);
    buttonNamed('Torna alla cartella di prima').click();
    expect(onBack).toHaveBeenCalledOnce();
    expect(settings().folder).toBe(ROOT);
    // Another group folder: saved once it opens.
    pickFolder.mockResolvedValueOnce(OTHER);
    primary().click();
    await screen('Chi sei?');
    // Saved only once it opens with a user of its own.
    expect(settings().folder).toBe(ROOT);
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = 'u-2';
    select.dispatchEvent(new Event('change'));
    primary().click();
    await screen('Gruppo pronto');
    expect(settings()).toMatchObject({ folder: OTHER, userId: 'u-2' });
  });
});

describe('renderFirstRun: opening a folder', () => {
  it('the saved folder, writable, with the machine user: onReady at once, no screen, no presence', async () => {
    await existingGroup();
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: ROOT, userId: 'u-1', store });
    // A neutral line while the folder is read, no screen and no updates panel.
    expect(heading()).toBeUndefined();
    expect(root.textContent).toBe('Apro la cartella…');
    expect(ticks).toHaveLength(0);
    expect(fs.names(`${ROOT}/_app`)).not.toContain('presenza');
  });

  it('the saved folder that is not there: «Non trovo la cartella di Robin», «Riprova», never «Crea gruppo»', async () => {
    saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Non trovo la cartella di Robin');
    expect(primary().textContent).toBe('Riprova');
    expect(fs.names(ROOT)).toEqual([]);
    buttonNamed("Scegli un'altra cartella").click();
    await screen('Unisciti a un gruppo');
    expect(buttonNamed('Crea gruppo')).toBeUndefined();
    buttonNamed('Torna alla cartella di prima').click();
    await screen('Non trovo la cartella di Robin');
    // The disk is back: «Riprova» opens it.
    await existingGroup();
    primary().click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it('from «Non trovo», no path reaches «Crea gruppo», and the saved folder stays until another opens', async () => {
    saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    const EMPTY = '/Dropbox/Vuota';
    fs.dirs.add(EMPTY);
    const B = '/Dropbox/Copia';
    fs.dirs.add(B);
    let n = 0;
    await createWorkspace(
      new TauriStore(B, fs),
      { workspaceId: 'ws-b', name: 'Copia', user: { id: 'u-9', name: 'Zeno' } },
      [],
      () => NOW,
      () => `b-op-${String(n++)}`,
    );
    fs.put(
      `${B}/_app/dati/user/u-9 (Copia in conflitto di PC 2026-11-18).json`,
      await fs.readText(`${B}/_app/dati/user/u-9.json`),
    );
    const pickFolder = vi.fn<FirstRunInput['pickFolder']>(() => Promise.resolve(EMPTY));
    renderFirstRun(root, input({ pickFolder, openStore: (f) => new TauriStore(f, fs) }));
    await screen('Non trovo la cartella di Robin');
    const noCreate = () => {
      expect(buttonNamed('Crea gruppo')).toBeUndefined();
      expect(buttonNamed('Torna alla cartella di prima')).toBeDefined();
    };
    buttonNamed("Scegli un'altra cartella").click();
    await screen('Unisciti a un gruppo');
    noCreate();
    // A folder that is not a group, then its «Scegli un'altra cartella».
    primary().click();
    await screen('Cartella non valida');
    buttonNamed("Scegli un'altra cartella").click();
    await screen('Unisciti a un gruppo');
    noCreate();
    // A read-only group, then its «Scegli un'altra cartella».
    pickFolder.mockResolvedValueOnce(B);
    primary().click();
    await screen('Sola lettura');
    buttonNamed("Scegli un'altra cartella").click();
    await screen('Unisciti a un gruppo');
    noCreate();
    expect(settings().folder).toBe(ROOT);
    buttonNamed('Torna alla cartella di prima').click();
    await screen('Non trovo la cartella di Robin');
  });

  it('a double click on «Riprova» or on «Continua» calls onReady once', async () => {
    saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Non trovo la cartella di Robin');
    await existingGroup();
    const retry = primary();
    retry.click();
    retry.click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onReady).toHaveBeenCalledOnce();

    const ready = vi.fn();
    const other = document.createElement('div');
    saved = JSON.stringify({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(other, input({ onReady: ready }));
    await vi.waitFor(() => expect(other.querySelector('h2')?.textContent).toBe('Chi sei?'));
    const select = other.querySelector('select') as HTMLSelectElement;
    select.value = 'u-1';
    select.dispatchEvent(new Event('change'));
    (other.querySelector('button.primary') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(other.querySelector('h2')?.textContent).toBe('Gruppo pronto'));
    const go = other.querySelector('button.primary') as HTMLButtonElement;
    go.click();
    go.click();
    expect(ready).toHaveBeenCalledOnce();
  });

  it('at start, an error of the app is not «Non trovo»: «Cartella non raggiungibile», with «Riprova» and no «Crea gruppo»', async () => {
    await existingGroup();
    const list = store.list.bind(store);
    store.list = () => Promise.reject(new Error('guasto'));
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Cartella non raggiungibile');
    expect(primary().textContent).toBe('Riprova');
    buttonNamed("Scegli un'altra cartella").click();
    await screen('Unisciti a un gruppo');
    expect(buttonNamed('Crea gruppo')).toBeUndefined();
    buttonNamed('Torna alla cartella di prima').click();
    await screen('Cartella non raggiungibile');
    store.list = list;
    primary().click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it('the saved folder unplugged (no folder at all): the same message, nothing created', async () => {
    saved = JSON.stringify({ folder: '/Volumes/Disco/Gruppo', userId: 'u-1' });
    renderFirstRun(root, input({ openStore: (folder) => new TauriStore(folder, fs) }));
    await screen('Non trovo la cartella di Robin');
    expect(fs.dirs.has('/Volumes')).toBe(false);
  });

  it('the very first launch (R286): no automatic check, even once the settings are written', async () => {
    const updater = { check: vi.fn(() => Promise.resolve(null)), restart: vi.fn() };
    renderFirstRun(root, input({ updater }));
    await screen('Crea gruppo');
    type('group', 'Casa al mare');
    type('me', 'Mario');
    primary().click();
    await screen('Gruppo pronto');
    await vi.waitFor(() => expect(root.querySelector('.updates')).not.toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(updater.check).not.toHaveBeenCalled();
    // «Controlla ora» is a click: it checks.
    buttonNamed('Controlla ora').click();
    await vi.waitFor(() => expect(updater.check).toHaveBeenCalledOnce());
  });

  it('a fresh install (no settings file): no updates panel, no call', async () => {
    const updater = { check: vi.fn(() => Promise.resolve(null)), restart: vi.fn() };
    renderFirstRun(root, input({ updater }));
    await screen('Crea gruppo');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(root.querySelector('.updates')).toBeNull();
    expect(updater.check).not.toHaveBeenCalled();
  });

  it('shows the updates panel under every screen, checking once; none on the automatic path', async () => {
    await existingGroup();
    const ws = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify({ ...ws, minAppVersion: '99.0.0' }));
    const updater = {
      check: vi.fn(() => Promise.resolve(null)),
      restart: vi.fn(() => Promise.resolve()),
    };
    renderFirstRun(root, input({ updater }));
    await screen('Sola lettura');
    await vi.waitFor(() =>
      expect(root.querySelector('.updates-status')?.textContent).toBe(
        'Stai usando la versione più recente.',
      ),
    );
    expect(buttonNamed('Controlla ora')).toBeDefined();
    buttonNamed('Ricontrolla').click();
    await screen('Sola lettura');
    expect(root.querySelectorAll('.updates')).toHaveLength(1);
    expect(updater.check).toHaveBeenCalledOnce();

    // A writable folder with its user: the frame opens at once, without the panel.
    const other = { check: vi.fn(() => Promise.resolve(null)), restart: vi.fn() };
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify(ws));
    const quiet = document.createElement('div');
    const onReady = vi.fn();
    renderFirstRun(quiet, input({ updater: other, onReady }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(quiet.querySelector('.updates')).toBeNull();
    expect(other.check).not.toHaveBeenCalled();
  });

  it('the saved folder without the machine user: «Chi sei?», no onReady', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Chi sei?');
    expect(onReady).not.toHaveBeenCalled();
  });

  it('with sync behind: read-only message, no write, and «Ripara» repairs once, only on click', async () => {
    await existingGroup();
    // The record is not as the journal says (cut short: a half-synchronised folder). A record at
    // the same rev with other content is a fork and is not repaired (revisione 2026-11-18, G1).
    const userFile = `${ROOT}/_app/dati/user/u-1.json`;
    fs.put(userFile, '{"id": "u-1", "v": 1, "re');
    renderFirstRun(root, input());
    await screen('Sola lettura');
    expect(root.textContent).toContain('sincronizzazione in corso o incompleta');
    expect(primaries()).toHaveLength(1);
    expect(primary().textContent).toBe('Ripara');
    expect(root.querySelectorAll('input')).toHaveLength(0);
    expect(repairDiverged).not.toHaveBeenCalled();
    expect(fs.names(`${ROOT}/_app`)).not.toContain('presenza');

    primary().click();
    await screen('Gruppo pronto');
    expect(repairDiverged).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repairDiverged).mock.calls[0]?.[1]).toBe('_app/dati/user/u-1.json');
    expect(JSON.parse(await fs.readText(userFile)).name).toBe('Mario');
  });

  it('a saved or joined folder that is a home or a root: message, nothing read or written', async () => {
    saved = JSON.stringify({ folder: '/', userId: 'u-1' });
    const openStore = vi.fn(() => store);
    renderFirstRun(root, input({ openStore }));
    await screen('Cartella troppo ampia');
    expect(openStore).not.toHaveBeenCalled();
    expect(primary().textContent).toBe("Scegli un'altra cartella");
  });

  it('a folder without a group: message and no write action', async () => {
    saved = JSON.stringify({ folder: '/Dropbox/Altro', userId: 'u-1' });
    renderFirstRun(root, input({ otherFolder: { onBack: vi.fn() } }));
    await screen('Unisciti a un gruppo');
    primary().click();
    await screen('Cartella non valida');
    expect(primaries()).toHaveLength(1);
    expect(primary().textContent).toBe("Scegli un'altra cartella");
    expect(fs.names(ROOT)).toEqual([]);
  });

  it('a folder written by a newer app opens read-only, without «Ripara»', async () => {
    await existingGroup();
    const ws = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify({ ...ws, minAppVersion: '99.0.0' }));
    renderFirstRun(root, input());
    await screen('Sola lettura');
    expect(root.textContent).toContain('versione più nuova');
    expect(buttonNamed('Ripara')).toBeUndefined();
  });

  it('asks to choose another user when the machine user is not in the folder', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    expect(primaries()).toHaveLength(1);
    const select = root.querySelector('select') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Mario', 'Nuovo utente']);
    select.value = 'u-1';
    select.dispatchEvent(new Event('change'));
    primary().click();
    await screen('Gruppo pronto');
    expect(settings().userId).toBe('u-1');
  });

  it('a double click on «Continua» creates one user only', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = '';
    select.dispatchEvent(new Event('change'));
    type('me', 'Lucia');
    const go = primary();
    go.click();
    go.click();
    await screen('Gruppo pronto');
    expect((await liveUsers(store)).filter((u) => u.name === 'Lucia')).toHaveLength(1);
  });

  it('a conflict copy: says what it is and lists it, never «sincronizzazione in corso»', async () => {
    await existingGroup();
    const copy = '_app/dati/user/u-1 (Copia in conflitto di PC 2026-11-18).json';
    fs.put(`${ROOT}/${copy}`, await fs.readText(`${ROOT}/_app/dati/user/u-1.json`));
    renderFirstRun(root, input());
    await screen('Sola lettura');
    expect(root.textContent).toContain('copie in conflitto');
    expect(root.textContent).toContain(copy);
    expect(root.textContent).not.toContain('sincronizzazione in corso');
    expect(buttonNamed('Ripara')).toBeUndefined();
  });

  it('with only a cut-short journal file: no «Ripara», the wait message and a way to check again', async () => {
    await existingGroup();
    fs.put(`${ROOT}/_app/journal/2026-11-13T10-00-00.000Z-u-1-zz.json`, '{"id":');
    renderFirstRun(root, input());
    await screen('Sola lettura');
    expect(buttonNamed('Ripara')).toBeUndefined();
    expect(root.textContent).toContain('Aspetta che Dropbox finisca');
    expect(root.textContent).not.toContain('usa «Ripara»');
    fs.put(`${ROOT}/_app/journal/2026-11-13T10-00-00.000Z-u-1-zz.json`, '{}');
    buttonNamed('Ricontrolla').click();
    await vi.waitFor(() => expect(heading()).toBe('Sola lettura'));
    expect(repairDiverged).not.toHaveBeenCalled();
  });

  it('creates a new user with a fresh id when asked', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = '';
    select.dispatchEvent(new Event('change'));
    type('me', 'Lucia');
    primary().click();
    await screen('Gruppo pronto');
    const me = settings().userId;
    expect(me).toMatch(/^id-/);
    expect((await liveUsers(store)).find((u) => u.id === me)?.name).toBe('Lucia');
  });

  it('writes presence every minute, names the other active user, and stops', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    let n = 0;
    await createUser(
      store,
      { id: 'u-2', name: 'Lucia' },
      'u-2',
      () => NOW,
      () => `x-${String(n++)}`,
    );
    fs.put(
      `${ROOT}/_app/presenza/u-2.json`,
      JSON.stringify({ userId: 'u-2', at: '2026-11-13T09:59:00.000Z' }),
    );
    const handle = renderFirstRun(root, input());
    await chooseMario();
    await vi.waitFor(() =>
      expect(root.querySelector('.presence')?.textContent).toBe('Lucia sta lavorando'),
    );
    expect(primaries()).toHaveLength(1);
    expect(fs.names(`${ROOT}/_app/presenza`)).toEqual(['u-1.json', 'u-2.json']);
    expect(ticks.map((t) => t.ms)).toEqual([60_000]);
    handle.stop();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('a tick rewrites the presence and updates the notice', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    let n = 0;
    await createUser(
      store,
      { id: 'u-2', name: 'Lucia' },
      'u-2',
      () => NOW,
      () => `x-${String(n++)}`,
    );
    let now = NOW;
    renderFirstRun(root, input({ clock: () => now }));
    await chooseMario();
    await vi.waitFor(() => expect(fs.names(`${ROOT}/_app/presenza`)).toEqual(['u-1.json']));
    expect(root.querySelector('.presence')?.textContent).toBe('');
    now = '2026-11-13T10:01:00.000Z';
    fs.put(`${ROOT}/_app/presenza/u-2.json`, JSON.stringify({ userId: 'u-2', at: now }));
    ticks[0]?.tick();
    await vi.waitFor(() =>
      expect(root.querySelector('.presence')?.textContent).toBe('Lucia sta lavorando'),
    );
    expect(JSON.parse(await fs.readText(`${ROOT}/_app/presenza/u-1.json`)).at).toBe(now);
  });

  it('shows no notice when nobody else is active', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await chooseMario();
    await vi.waitFor(() => expect(fs.names(`${ROOT}/_app/presenza`)).toEqual(['u-1.json']));
    expect(root.querySelector('.presence')?.textContent).toBe('');
  });
});

describe('startPresence', () => {
  it('never creates the folder of the group: a folder moved away skips the turn', async () => {
    await existingGroup();
    const gone = new TauriStore('/Dropbox/Spostata', fs);
    const cancel = startPresence({
      store: gone,
      userId: 'u-1',
      clock: () => NOW,
      schedule: (ms, tick) => {
        ticks.push({ ms, tick });
        return stop;
      },
    });
    ticks[0]?.tick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fs.dirs.has('/Dropbox/Spostata')).toBe(false);
    expect(fs.names('/Dropbox')).toEqual(['Gruppo']);
    cancel();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('a group folder without _app/workspace.json gets no presence either', async () => {
    const onOthers = vi.fn();
    startPresence({ store, userId: 'u-1', clock: () => NOW, schedule: () => stop, onOthers });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fs.names(ROOT)).toEqual([]);
    expect(onOthers).not.toHaveBeenCalled();
  });
});
