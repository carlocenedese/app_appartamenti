import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import firstRunCss from '../src/first-run.css?raw';
import {
  commitChange,
  createUser,
  createWorkspace,
  FileAccessError,
  UnreadableRecordsError,
  liveUsers,
  recordPath,
  repairDiverged,
  assessWorkspace,
  forkVersions,
  resolveFork,
} from '@bollette/core';
import { localTime } from '../src/folder-status';
import { loadHomeData } from '../src/home-data';
import { renderFirstRun, startPresence } from '../src/first-run';
import type { FirstRunInput } from '../src/first-run';
import { updateMachineSettings } from '../src/machine-settings';
import type { MachineSettings, SettingsBackend } from '../src/machine-settings';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

vi.mock('../src/home-data', async (importOriginal) => {
  const data = await importOriginal<typeof import('../src/home-data')>();
  return { ...data, loadHomeData: vi.fn(data.loadHomeData) };
});
vi.mock('@bollette/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@bollette/core')>();
  return {
    ...core,
    repairDiverged: vi.fn(core.repairDiverged),
    assessWorkspace: vi.fn(core.assessWorkspace),
    forkVersions: vi.fn(core.forkVersions),
    resolveFork: vi.fn(core.resolveFork),
  };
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
    // Past the welcome, which has tests of its own below.
    mode: 'new',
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
  // A new window for each test: the very first launch is not carried over (R3-M1), nor the theme.
  sessionStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.textSize;
  root = document.createElement('div');
  // In the document, so where the focus goes can be checked.
  document.body.replaceChildren(root);
});
afterEach(() => {
  document.body.replaceChildren();
  // «Apri …» of 01d sets the address of the frame.
  history.replaceState(null, '', location.pathname);
});

const heading = () => root.querySelector('h2')?.textContent;
const primaries = () => root.querySelectorAll('button.btn-primary');
const primary = () => primaries()[0] as HTMLButtonElement;
const buttonNamed = (text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;
const texts = (selector: string) =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent ?? '');
/** Every message under a field or a form, in the order of the screen. */
const errors = () => texts('.field-error').filter(Boolean).join(' ');
/** The intro of a screen: in the tooltip of the «i» beside its title, and in no paragraph. */
const intro = (title: string) => {
  const info = root.querySelector(`.first-run-titles [aria-label="Informazioni su ${title}"]`);
  const tip = document.getElementById(info?.getAttribute('aria-describedby') ?? '');
  const text = tip?.textContent ?? '';
  expect(texts('p').includes(text)).toBe(false);
  return text;
};
const folderShown = () => root.querySelector('.folder-path')?.textContent;
const found = () => root.querySelector('.banner-ok')?.textContent ?? '';
function type(name: string, text: string): void {
  const field = root.querySelector(`input[name="${name}"]`) as HTMLInputElement;
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
const screen = (title: string) => vi.waitFor(() => expect(heading()).toBe(title));
const CREATE = 'Crea il gruppo';
const READY = 'Robin è pronto';
const JOIN = 'Apri una cartella di Robin';

/** 01a with its two names and the folder chosen with «Scegli». */
async function fillCreate(): Promise<void> {
  await screen(CREATE);
  type('group', 'Casa al mare');
  type('me', 'Mario');
  buttonNamed('Scegli').click();
  await vi.waitFor(() => expect(folderShown()).not.toBe('Nessuna cartella scelta'));
}
/** «Scegli» or «Cambia» of 01b, then what Robin says of the folder (each reading is counted). */
async function pickJoin(label: 'Scegli' | 'Cambia' = 'Scegli'): Promise<void> {
  const checks = () =>
    Number((root.querySelector('.folder-notices') as HTMLElement).dataset.checks);
  const before = checks();
  buttonNamed(label).click();
  await vi.waitFor(() => expect(checks()).toBe(before + 1));
}
/** One of the people of 01c, or `''`: «Sono un'altra persona». */
function choose(id: string): void {
  const radio = root.querySelector(`input[name="who"][value="${id}"]`) as HTMLInputElement;
  radio.click();
  // happy-dom checks the radio on a click but sends no «change», which a browser does.
  radio.dispatchEvent(new Event('change', { bubbles: true }));
}
/** On 01b the first start never offers the creation of a group, by any button. */
function noCreate(): void {
  expect(heading()).toBe(JOIN);
  expect(buttonNamed('Aprila')).toBeUndefined();
  expect(buttonNamed(CREATE)).toBeUndefined();
  expect(buttonNamed('Indietro')).toBeDefined();
}

/** «Chi sei?» → Mario → «Robin è pronto»: the saved user alone would open the frame at once. */
async function chooseMario(): Promise<void> {
  await screen('Chi sei?');
  choose('u-1');
  buttonNamed('Apri Robin').click();
  await screen(READY);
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

describe('renderFirstRun: «Crea il gruppo» (01a)', () => {
  it('shows the texts of Figma: steps bar, fields with their help, «Scegli», «Avanti», «Aprila»', async () => {
    renderFirstRun(root, input());
    await screen(CREATE);
    expect(texts('.first-run-subtitle')).toEqual(['Prima volta con Robin']);
    expect(texts('.steps-label')).toEqual(['PASSO 1 DI 5 · GRUPPO E CARTELLA']);
    expect(root.querySelectorAll('.step')).toHaveLength(5);
    expect(root.querySelectorAll('.step-done')).toHaveLength(1);
    // Choice 33: the intro is behind the «i» of the title, not in sight.
    expect(intro('Crea il gruppo')).toBe(
      'Il gruppo è la cartella dove Robin salva tutto. Chi la condivide con te ne fa parte e vede gli stessi dati.',
    );
    expect(texts('.field-label')).toEqual([
      'Nome del gruppo *',
      'Il tuo nome *',
      'Cartella del gruppo *',
    ]);
    expect(texts('.field-help')).toEqual([
      'Lo vedono gli altri nel registro delle modifiche.',
      'Scegli una cartella vuota dentro la cartella condivisa. Robin ci crea solo la sottocartella _app.',
      '* Campo obbligatorio',
    ]);
    expect(folderShown()).toBe('Nessuna cartella scelta');
    expect(texts('button:not(.info-button)')).toEqual(['Scegli', 'Avanti', 'Aprila']);
    expect(texts('.first-run-footer')).toEqual(['Hai già una cartella di Robin? Aprila']);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('«Avanti» with nothing filled: an error under each field, nothing asked or written', async () => {
    const pickFolder = vi.fn(() => Promise.resolve(ROOT));
    renderFirstRun(root, input({ pickFolder }));
    await screen(CREATE);
    buttonNamed('Avanti').click();
    await vi.waitFor(() => expect(errors()).not.toBe(''));
    expect(texts('.field-error')).toEqual([
      'Scrivi il nome del gruppo.',
      'Scrivi il tuo nome.',
      'Scegli la cartella del gruppo.',
      '',
    ]);
    expect(root.querySelector('input[name="group"]')?.getAttribute('aria-invalid')).toBe('true');
    expect(pickFolder).not.toHaveBeenCalled();
    expect(saved).toBeUndefined();
    // The names typed, still no folder: only its error is left.
    type('group', 'Casa al mare');
    type('me', 'Mario');
    buttonNamed('Avanti').click();
    expect(texts('.field-error')).toEqual(['', '', 'Scegli la cartella del gruppo.', '']);
    expect(root.querySelector('input[name="group"]')?.hasAttribute('aria-invalid')).toBe(false);
    expect(saved).toBeUndefined();
  });

  it('the folder is chosen with «Scegli» before «Avanti», and shown in its row', async () => {
    const pickFolder = vi.fn(() => Promise.resolve(ROOT));
    const onReady = vi.fn();
    renderFirstRun(root, input({ pickFolder, onReady }));
    await fillCreate();
    expect(pickFolder).toHaveBeenCalledOnce();
    expect(folderShown()).toBe('Dropbox › Gruppo');
    // Choosing writes nothing: the group is made by «Avanti».
    expect(fs.names(ROOT)).toEqual([]);
    buttonNamed('Avanti').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(pickFolder).toHaveBeenCalledOnce();
  });

  it('a double click on «Avanti» makes one group with one user', async () => {
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await fillCreate();
    const next = buttonNamed('Avanti');
    next.click();
    next.click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect((await liveUsers(store)).map((u) => u.id)).toEqual(['id-1']);
    expect(JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`)).workspaceId).toBe('id-0');
  });

  it('a second «Avanti» while the new group opens does nothing (no new ids, no refusal)', async () => {
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await fillCreate();
    const next = buttonNamed('Avanti');
    next.click();
    await vi.waitFor(() => expect(settings().folder).toBe(ROOT));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const made = ids;
    next.click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ids).toBe(made);
    expect(errors()).toBe('');
    expect(settings().pendingWorkspace).toBeUndefined();
  });

  it('marks the required fields for screen readers and focuses the title of each screen', async () => {
    renderFirstRun(root, input());
    await screen(CREATE);
    expect(document.activeElement).toBe(root.querySelector('h2'));
    for (const name of ['group', 'me']) {
      expect(root.querySelector(`input[name="${name}"]`)?.getAttribute('aria-required')).toBe(
        'true',
      );
    }
    buttonNamed('Aprila').click();
    await screen(JOIN);
    expect(document.activeElement).toBe(root.querySelector('h2'));
  });

  it('saves pendingWorkspace before writing and reuses its ids on a retry with the same folder', async () => {
    renderFirstRun(root, input());
    await fillCreate();

    let pendingAtFirstWrite: unknown;
    const write = store.writeJsonAtomic.bind(store);
    store.writeJsonAtomic = async (path, value) => {
      pendingAtFirstWrite ??= settings().pendingWorkspace ?? null;
      return write(path, value);
    };
    store.failOn = '_app/workspace.json';
    primary().click();
    await vi.waitFor(() => expect(errors()).not.toBe(''));
    const pending = settings().pendingWorkspace;
    expect(pending).toEqual({ folder: ROOT, workspaceId: 'id-0', userId: 'id-1' });
    expect(pendingAtFirstWrite).toEqual(pending);
    expect(settings().folder).toBeUndefined();

    primary().click();
    await vi.waitFor(() => expect(settings().groups).toHaveLength(1));
    const workspace = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    expect(workspace.workspaceId).toBe('id-0');
    expect((await liveUsers(store)).map((u) => u.id)).toEqual(['id-1']);
    expect(settings()).toMatchObject({ folder: ROOT, userId: 'id-1', setupStep: 2 });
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
    await fillCreate();
    primary().click();
    await vi.waitFor(() => expect(errors()).toContain('già dei dati'));
    expect(errors()).toContain('«Apri una cartella di Robin»');
    expect(fs.names(`${ROOT}/_app`)).not.toContain('workspace.json');
    expect((await liveUsers(store)).map((u) => u.id)).toEqual(['u-9']);
    expect(settings().pendingWorkspace).toBeUndefined();
  });

  it('refuses a home folder or a root before writing anything', async () => {
    renderFirstRun(root, input({ pickFolder: () => Promise.resolve('/Users/user2') }));
    await screen(CREATE);
    type('group', 'Casa al mare');
    type('me', 'Mario');
    buttonNamed('Scegli').click();
    await vi.waitFor(() => expect(errors()).toContain('troppo ampia'));
    expect(folderShown()).toBe('Nessuna cartella scelta');
    primary().click();
    await vi.waitFor(() => expect(errors()).toContain('Scegli la cartella del gruppo.'));
    expect(saved).toBeUndefined();
  });

  it('starts a new group with new ids when the retry picks another folder', async () => {
    saved = JSON.stringify({
      pendingWorkspace: { folder: '/Dropbox/Altro', workspaceId: 'old-ws', userId: 'old-u' },
    });
    renderFirstRun(root, input());
    await fillCreate();
    primary().click();
    await vi.waitFor(() => expect(settings().setupStep).toBe(2));
    expect(settings().userId).not.toBe('old-u');
    expect((await liveUsers(store)).map((u) => u.id)).toEqual([settings().userId]);
  });

  it('«Aprila» goes to «Apri una cartella di Robin», and «Indietro» back', async () => {
    renderFirstRun(root, input());
    await screen(CREATE);
    buttonNamed('Aprila').click();
    await screen(JOIN);
    expect(primaries()).toHaveLength(1);
    buttonNamed('Indietro').click();
    await screen(CREATE);
    expect(primaries()).toHaveLength(1);
  });

  it('joins a valid group folder and asks who the user is', async () => {
    await existingGroup({});
    renderFirstRun(root, input());
    await screen(CREATE);
    buttonNamed('Aprila').click();
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
    expect(settings().folder).toBe(ROOT);
  });

  it('starts on «Apri una cartella di Robin» when the welcome says so (mode join)', async () => {
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
  });

  it('applies the theme of this computer, dark included', async () => {
    saved = JSON.stringify({ theme: 'dark' });
    renderFirstRun(root, input());
    await screen(CREATE);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('applies the text size of this computer, «Normale» when none is saved (R574)', async () => {
    saved = JSON.stringify({ textSize: 'large' });
    renderFirstRun(root, input());
    await screen(CREATE);
    expect(document.documentElement.dataset.textSize).toBe('large');
    saved = JSON.stringify({});
    renderFirstRun(root, input());
    await vi.waitFor(() => expect(document.documentElement.dataset.textSize).toBe('normal'));
  });

  it('«Come il computer» follows the computer, until the first start is stopped', async () => {
    const listeners: (() => void)[] = [];
    const media = {
      matches: true,
      addEventListener: (_type: string, listener: () => void) => void listeners.push(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        void listeners.splice(listeners.indexOf(listener), 1),
    };
    const real = window.matchMedia;
    window.matchMedia = (() => media) as unknown as typeof window.matchMedia;
    try {
      saved = JSON.stringify({ theme: 'system' });
      const handle = renderFirstRun(root, input());
      await screen(CREATE);
      expect(document.documentElement.dataset.theme).toBe('dark');
      media.matches = false;
      for (const listener of listeners) listener();
      expect(document.documentElement.dataset.theme).toBe('light');
      handle.stop();
      expect(listeners).toHaveLength(0);
    } finally {
      window.matchMedia = real;
    }
  });

  it('keeps every rule of its stylesheet inside the first start (the frame has .steps too)', () => {
    const selectors = [...firstRunCss.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)]
      .flatMap((m) => (m[1] ?? '').split(','))
      .map((selector) => selector.trim())
      .filter((selector) => selector !== '' && !selector.startsWith('@'));
    expect(selectors.length).toBeGreaterThan(30);
    for (const selector of selectors) expect(selector).toMatch(/^(\.shell)?\.first-run([ .:[]|$)/);
  });

  it('puts the button of a notice under its text: the card is too narrow for both (T5c)', () => {
    expect(firstRunCss).toMatch(
      /\.first-run \.banner \{\s*display: grid;\s*grid-template-columns: auto 1fr;/,
    );
    expect(firstRunCss).toMatch(/\.first-run \.banner > \.btn \{\s*grid-column: 2;/);
  });
});

describe('renderFirstRun: the welcome (01-1…01-5)', () => {
  const welcome = () => root.querySelector('h2')?.firstChild?.textContent;

  it('opens the very first start on page 1; «Inizia da zero» goes to 01a', async () => {
    renderFirstRun(root, input({ mode: undefined }));
    await vi.waitFor(() => expect(welcome()).toBe('Legge le bollette'));
    expect(document.activeElement).toBe(root.querySelector('h2'));
    buttonNamed('Salta').click();
    buttonNamed('Inizia da zero').click();
    await screen(CREATE);
    expect(document.activeElement).toBe(root.querySelector('h2'));
  });

  it('«Apri una cartella di Robin» goes to 01b, whose «Indietro» comes back to page 5', async () => {
    renderFirstRun(root, input({ mode: undefined }));
    await vi.waitFor(() => expect(welcome()).toBe('Legge le bollette'));
    buttonNamed('Salta').click();
    buttonNamed('Apri una cartella di Robin').click();
    await screen(JOIN);
    buttonNamed('Indietro').click();
    expect(welcome()).toBe('Lavorate insieme, sulla stessa cartella');
    // From 01a, «Aprila» and «Indietro» come back to 01a as before.
    buttonNamed('Inizia da zero').click();
    buttonNamed('Aprila').click();
    await screen(JOIN);
    buttonNamed('Indietro').click();
    await screen(CREATE);
  });

  it('has the updates panel under it once this computer has its settings', async () => {
    saved = JSON.stringify({ updates: false });
    const updater = { check: vi.fn(() => Promise.resolve(null)), restart: vi.fn() };
    renderFirstRun(root, input({ mode: undefined, updater }));
    await vi.waitFor(() => expect(welcome()).toBe('Legge le bollette'));
    await vi.waitFor(() => expect(root.querySelector('.updates')).not.toBeNull());
  });

  it("never shows with a creation left half done, a saved folder or «Scegli un'altra cartella»", async () => {
    saved = JSON.stringify({
      pendingWorkspace: { folder: ROOT, workspaceId: 'ws-9', userId: 'u-9' },
    });
    renderFirstRun(root, input({ mode: undefined }));
    await screen(CREATE);

    root = document.createElement('div');
    document.body.replaceChildren(root);
    saved = JSON.stringify({ folder: '/Dropbox/Altrove', userId: 'u-1' });
    renderFirstRun(root, input({ mode: undefined }));
    await screen('Non trovo la cartella di Robin');

    root = document.createElement('div');
    document.body.replaceChildren(root);
    saved = undefined;
    renderFirstRun(root, input({ mode: undefined, otherFolder: { onBack: vi.fn() } }));
    await screen(JOIN);
  });
});

describe('renderFirstRun: «Robin è pronto» (01d)', () => {
  it('after a new group: no 01d yet, the frame with the steps 2–5 (setupStep 2, plan 97 Task 4)', async () => {
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await fillCreate();
    primary().click();
    await vi.waitFor(() =>
      expect(onReady).toHaveBeenCalledWith(
        expect.objectContaining({ folder: ROOT, userId: 'id-1' }),
      ),
    );
    expect(heading()).not.toBe(READY);
    expect(settings()).toMatchObject({ folder: ROOT, userId: 'id-1', setupStep: 2 });
    expect(settings().pendingWorkspace).toBeUndefined();
  });

  it('the saved folder in the middle of the steps opens the frame at once, the step kept', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-1', setupStep: 4 });
    const onReady = vi.fn();
    renderFirstRun(root, input({ mode: undefined, onReady }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(settings().setupStep).toBe(4);
  });

  it('who joins a group never gets the steps of «Inizia da zero», even left on this computer', async () => {
    await existingGroup({ setupStep: 3 });
    const onReady = vi.fn();
    renderFirstRun(root, input({ mode: 'join', onReady }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await chooseMario();
    expect(settings()).toEqual({ folder: ROOT, userId: 'u-1' });
    buttonNamed('Vai alla Home').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it("another folder whose user is this computer's: 01d, and the steps dropped", async () => {
    await existingGroup({ folder: '/Dropbox/Altro', userId: 'u-1', setupStep: 3 });
    const onReady = vi.fn();
    renderFirstRun(root, input({ mode: undefined, otherFolder: { onBack: vi.fn() }, onReady }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen(READY);
    expect(onReady).not.toHaveBeenCalled();
    expect(settings()).toEqual({ folder: ROOT, userId: 'u-1' });
  });

  it('saving the folder keeps a setting another writer changed meanwhile (STORE-5)', async () => {
    await existingGroup({ folder: '/Dropbox/Altro', userId: 'u-1', setupStep: 3 });
    renderFirstRun(root, input({ mode: undefined, otherFolder: { onBack: vi.fn() } }));
    await screen(JOIN);
    await pickJoin();
    // From here every plain reading of the file (not the one of an update, which asks `exists`
    // first) is overtaken by an update of another writer before it returns what it read.
    const { exists, readText } = settingsBackend;
    let asked = false;
    let n = 0;
    settingsBackend.exists = () => {
      asked = true;
      return exists();
    };
    settingsBackend.readText = async () => {
      const text = await readText();
      if (asked) asked = false;
      else {
        const key = `k${String(++n)}`;
        await updateMachineSettings(settingsBackend, (s) => ({
          leftovers: { ...s.leftovers, [key]: { at: NOW, why: 'x' } },
        }));
      }
      return text;
    };
    buttonNamed('Avanti').click();
    await screen(READY);
    expect(n).toBeGreaterThan(0);
    const { leftovers, ...rest } = settings();
    expect(Object.keys(leftovers ?? {})).toHaveLength(n);
    expect(rest).toEqual({ folder: ROOT, userId: 'u-1' });
  });

  it('a settings file that does not read is written whole when a folder is opened', async () => {
    await existingGroup({});
    saved = '{ cut short';
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
    expect(settings()).toEqual({ folder: ROOT });
  });

  it('a write of the folder that fails is not tried again as a whole-file save', async () => {
    await existingGroup({ theme: 'dark' });
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    const writeText = vi.fn(() => Promise.reject(new Error('EBUSY')));
    settingsBackend.writeText = writeText;
    buttonNamed('Avanti').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 0));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(settings()).toEqual({ theme: 'dark' });
  });

  it('a new user of a joined group drops the steps too, when its folder is saved last (keepSaved)', async () => {
    await existingGroup({ folder: '/Dropbox/Altro', userId: 'u-x', setupStep: 2 });
    renderFirstRun(root, input({ mode: undefined, otherFolder: { onBack: vi.fn() } }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await chooseMario();
    expect(settings()).toEqual({ folder: ROOT, userId: 'u-1' });
  });

  it('a group with data: its counts and history from the core, and the rows of the Home that open their page', async () => {
    await existingGroup({});
    const base = { v: 1, rev: 1 };
    const records = [
      {
        ...base,
        kind: 'apartment',
        id: 'apt-1',
        name: 'Bilocale',
        locatore: 'user1',
        posti: 2,
        annualitaStart: { month: 10, day: 1 },
      },
      { ...base, kind: 'tenant', id: 't-1', name: 'Elena', language: 'it' },
      {
        ...base,
        kind: 'tenancy',
        id: 's-1',
        apartmentId: 'apt-1',
        tenantId: 't-1',
        from: '2026-10',
        monthlyRent: 40000,
        monthlyForfait: 5000,
      },
      {
        ...base,
        kind: 'pendingDocument',
        id: 'doc-1',
        apartmentId: 'apt-1',
        fileHash: 'H1',
        documentKind: 'bill',
      },
      {
        ...base,
        kind: 'pastAnnualita',
        id: 'pa-1',
        apartmentId: 'apt-1',
        label: '2023-24',
        from: '2023-10',
        to: '2024-09',
        bills: [],
        settlements: [],
      },
    ];
    await commitChange(
      new TauriStore(ROOT, fs),
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Prova',
        changes: records.map(({ kind, ...after }) => ({
          path: recordPath(kind, after.id),
          before: undefined,
          after,
        })),
      },
      () => NOW,
      () => 'op-data',
    );
    const onReady = vi.fn();
    renderFirstRun(root, input({ mode: 'join', onReady }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await chooseMario();
    expect(texts('.ready-list li')[0]).toBe('1 appartamento, 1 inquilino, storico dal 2023-24');
    const rows = [...root.querySelectorAll<HTMLButtonElement>('.ready-list button')];
    // The stay has no contract: the Home has that row too, in its order.
    expect(rows.map((b) => b.textContent)).toEqual([
      '1 voce da rivedere: 1 documentoApri Da rivedere',
      'Inquilini e contratti di Bilocale: 1 presenza oltre il contrattoApri gli inquilini',
    ]);
    rows[0]?.click();
    expect(location.hash).toBe('#/da-rivedere');
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it('a folder whose Home does not load: no 01d, the Home at once (it says why)', async () => {
    await existingGroup({});
    vi.mocked(loadHomeData).mockResolvedValueOnce({ status: 'inconsistent' });
    const onReady = vi.fn();
    renderFirstRun(root, input({ mode: 'join', onReady }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
    choose('u-1');
    buttonNamed('Apri Robin').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(heading()).not.toBe(READY);
  });

  it('says «Apro la cartella…» while what 01d shows is read', async () => {
    await existingGroup({});
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { loadHomeData: real } =
      await vi.importActual<typeof import('../src/home-data')>('../src/home-data');
    vi.mocked(loadHomeData).mockImplementationOnce(async (...args) => {
      await gate;
      return real(...args);
    });
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
    choose('u-1');
    buttonNamed('Apri Robin').click();
    await vi.waitFor(() =>
      expect(root.querySelector('.opening')?.textContent).toBe('Apro la cartella…'),
    );
    expect(root.querySelector('.opening')?.getAttribute('role')).toBe('status');
    release();
    await screen(READY);
  });

  it('its rows show the hover of the Home (a rule of the first start must not hide it)', () => {
    expect(firstRunCss).toMatch(
      /\.shell\.first-run button\.ready-row:hover \{\s*background: var\(--neutri-incavo\);/,
    );
  });
});

describe('renderFirstRun: «Apri una cartella di Robin» (01b)', () => {
  it('shows the texts of Figma and the green notice with the counts of the core', async () => {
    await existingGroup({});
    const put = (kind: string, record: Record<string, unknown> & { id: string }) => {
      fs.put(`${ROOT}/${recordPath(kind, record.id)}`, JSON.stringify(record));
    };
    put('apartment', {
      id: 'apt-1',
      v: 1,
      rev: 1,
      name: 'Appartamento A',
      locatore: 'user1',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    });
    put('tenant', { id: 't-1', v: 1, rev: 1, name: 'Inquilino Uno' });
    put('tenant', { id: 't-2', v: 1, rev: 1, name: 'Inquilino Due' });
    put('tenant', { id: 't-3', v: 1, rev: 1, name: 'Inquilino Tre' });
    // R525 (6): who lives there now or is due to move in; not who left (t-3).
    const stay = (id: string, tenantId: string, from: string, to?: string) =>
      put('tenancy', {
        id,
        v: 1,
        rev: 1,
        apartmentId: 'apt-1',
        tenantId,
        from,
        ...(to === undefined ? {} : { to }),
        monthlyRent: 40000,
        monthlyForfait: 5000,
      });
    stay('s-1', 't-1', '2025-10');
    stay('s-2', 't-2', '2026-12');
    stay('s-3', 't-3', '2025-10', '2026-10');
    const pickFolder = vi.fn(() => Promise.resolve(ROOT));
    renderFirstRun(root, input({ mode: 'join', pickFolder }));
    await screen(JOIN);
    expect(texts('.first-run-subtitle')).toEqual([
      'Ritrovi appartamenti, inquilini, bollette e storico',
    ]);
    expect(texts('.steps-label')).toEqual(['PASSO 1 DI 2 · CARTELLA']);
    expect(root.querySelectorAll('.step')).toHaveLength(2);
    expect(intro(JOIN)).toBe(
      'Indica la cartella di Robin, anche se è condivisa su Dropbox. Robin la riconosce da sola.',
    );
    expect(texts('.field-label')).toEqual(['Cartella']);
    expect(texts('button:not(.info-button)')).toEqual(['Scegli', 'Indietro', 'Avanti']);
    // «Avanti» before a folder: the same message as on 01a.
    buttonNamed('Avanti').click();
    expect(errors()).toBe('Scegli la cartella del gruppo.');

    await pickJoin();
    expect(folderShown()).toBe('Dropbox › Gruppo');
    expect(texts('.banner-ok .banner-title')).toEqual(['Trovato il gruppo «Gruppo»']);
    expect(texts('.banner-ok .banner-detail')).toEqual([
      `1 appartamento · 2 inquilini · aggiornato da Mario il ${localTime(NOW)}`,
    ]);
    expect(errors()).toBe('');
    // «Cambia» opens the choice again.
    expect(texts('button:not(.info-button)')).toEqual(['Cambia', 'Indietro', 'Avanti']);
    await pickJoin('Cambia');
    expect(pickFolder).toHaveBeenCalledTimes(2);
    expect(found()).toContain('Trovato il gruppo «Gruppo»');
  });

  it('announces what it found in a live region, and the folder errors as alerts', async () => {
    await existingGroup({});
    renderFirstRun(root, input({ mode: 'join', pickFolder: () => Promise.resolve('/') }));
    await screen(JOIN);
    const live = root.querySelector('[role="status"][aria-live="polite"]') as HTMLElement;
    expect(live).not.toBeNull();
    expect(root.querySelector('.field-error')?.getAttribute('role')).toBe('alert');
    buttonNamed('Avanti').click();
    expect(document.activeElement).toBe(buttonNamed('Scegli'));
    await pickJoin();
    expect(errors()).toContain('troppo ampia');
    // Another folder: the group, said in the live region.
    root.replaceChildren();
    const again = document.createElement('div');
    document.body.replaceChildren(again);
    root = again;
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    expect(root.querySelector('[role="status"]')?.textContent).toContain(
      'Trovato il gruppo «Gruppo»',
    );
  });

  it('a double click on «Avanti» opens the folder once (one presence signal)', async () => {
    await existingGroup();
    renderFirstRun(root, input({ otherFolder: { onBack: vi.fn() } }));
    await screen(JOIN);
    await pickJoin();
    const next = buttonNamed('Avanti');
    next.click();
    next.click();
    await screen(READY);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ticks).toHaveLength(1);
  });

  it('a read-only folder: the group found, its notices in the tones of R417, no «Avanti»', async () => {
    await existingGroup({});
    const copy = '_app/dati/user/u-1 (Copia in conflitto di PC 2026-11-18).json';
    fs.put(`${ROOT}/${copy}`, await fs.readText(`${ROOT}/_app/dati/user/u-1.json`));
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    expect(root.querySelector('.banner-problem .robin-problem')).not.toBeNull();
    expect(texts('.banner-problem')[0]).toContain('copie in conflitto');
    expect(root.textContent).toContain(copy);
    expect(buttonNamed('Avanti').disabled).toBe(true);
    expect(buttonNamed('Ricontrolla')).toBeDefined();
    // The live region says the titles and texts once: no buttons, no files, no alert inside.
    const live = root.querySelector('[role="status"]') as HTMLElement;
    expect(live.textContent).toContain('Trovato il gruppo «Gruppo»');
    expect(live.textContent).toContain('copie in conflitto');
    expect(live.textContent).not.toContain(copy);
    expect(live.querySelector('button, [role="alert"]')).toBeNull();
    // The copy moved away: «Ricontrolla» reads again and «Avanti» goes on.
    fs.files.delete(`${ROOT}/${copy}`);
    const before = Number((root.querySelector('.folder-notices') as HTMLElement).dataset.checks);
    buttonNamed('Ricontrolla').click();
    await vi.waitFor(() =>
      expect(
        Number((root.querySelector('.folder-notices') as HTMLElement).dataset.checks),
      ).toBeGreaterThan(before),
    );
    expect(root.querySelector('.banner-problem')).toBeNull();
    expect(buttonNamed('Avanti').disabled).toBe(false);
  });

  it('from another folder of the Home, «Crea il gruppo» stays reachable', async () => {
    await existingGroup();
    renderFirstRun(root, input({ otherFolder: { onBack: vi.fn() } }));
    await screen(JOIN);
    buttonNamed(CREATE).click();
    await screen(CREATE);
  });
});

describe('renderFirstRun: «Chi sei?» (01c)', () => {
  it('shows the people with their last change, one chosen with the tick, and «Indietro» to 01b', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    expect(texts('.first-run-subtitle')).toEqual(['Gruppo «Gruppo»']);
    expect(texts('.steps-label')).toEqual(['PASSO 2 DI 2 · CHI SEI']);
    expect(root.querySelectorAll('.step-done')).toHaveLength(2);
    expect(intro('Chi sei?')).toBe(
      "Serve per firmare le modifiche nel registro. Non è un account e non c'è password.",
    );
    expect(texts('.person-name')).toEqual(['Mario', "Sono un'altra persona"]);
    expect(texts('.person-last')).toEqual([`ultima modifica ${localTime(NOW)}`]);
    expect(texts('.avatar')).toEqual(['M']);
    expect(texts('button:not(.info-button)')).toEqual(['Indietro', 'Apri Robin']);
    // The name field only for another person.
    const name = () => root.querySelector('input[name="me"]')?.closest('.field') as HTMLElement;
    expect(name().hidden).toBe(true);
    // Nobody chosen yet: Robin never signs for someone by itself.
    buttonNamed('Apri Robin').click();
    expect(errors()).toBe('Scegli chi sei.');
    choose('');
    expect(name().hidden).toBe(false);
    expect(texts('.field-label')).toEqual(['Il tuo nome *']);
    expect(name().textContent).toContain('* Campo obbligatorio');
    expect(root.querySelector('input[name="me"]')?.getAttribute('aria-required')).toBe('true');
    buttonNamed('Apri Robin').click();
    await vi.waitFor(() => expect(errors()).toBe('Scrivi il tuo nome.'));
    choose('u-1');
    expect(root.querySelector('.person:has(:checked) .person-name')?.textContent).toBe('Mario');
    buttonNamed('Indietro').click();
    await screen(JOIN);
    await vi.waitFor(() => expect(found()).toContain('Trovato il gruppo «Gruppo»'));
    expect(folderShown()).toBe('Dropbox › Gruppo');
  });
});

describe('renderFirstRun: another folder (plan 85)', () => {
  it('«Indietro» after a read-only folder: the folder of before, checked again', async () => {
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
    await screen(JOIN);
    await pickJoin();
    expect(root.textContent).toContain('copie in conflitto');
    expect(buttonNamed('Avanti').disabled).toBe(true);
    // Not saved: B did not open writable with a known user.
    expect(settings().folder).toBe(ROOT);
    await pickJoin('Cambia');
    expect(heading()).toBe(JOIN);
    buttonNamed('Indietro').click();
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
    await screen(JOIN);
    expect(openStore).not.toHaveBeenCalled();
    // Cancelled: the folder of before stays.
    buttonNamed('Scegli').click();
    await vi.waitFor(() => expect(pickFolder).toHaveBeenCalledOnce());
    expect(heading()).toBe(JOIN);
    expect(folderShown()).toBe('Nessuna cartella scelta');
    expect(settings().folder).toBe(ROOT);
    buttonNamed('Indietro').click();
    expect(onBack).toHaveBeenCalledOnce();
    expect(settings().folder).toBe(ROOT);
    // Another group folder: saved once it opens.
    pickFolder.mockResolvedValueOnce(OTHER);
    await pickJoin();
    expect(found()).toContain('Trovato il gruppo «Altro»');
    expect(settings().folder).toBe(ROOT);
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
    // Saved only once it opens with a user of its own.
    expect(settings().folder).toBe(ROOT);
    choose('u-2');
    buttonNamed('Apri Robin').click();
    await screen(READY);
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

  it('the saved folder that is not there: «Non trovo la cartella di Robin», «Riprova», never «Crea il gruppo»', async () => {
    saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Non trovo la cartella di Robin');
    expect(primary().textContent).toBe('Riprova');
    expect(fs.names(ROOT)).toEqual([]);
    buttonNamed("Scegli un'altra cartella").click();
    await screen(JOIN);
    noCreate();
    buttonNamed('Indietro').click();
    await screen('Non trovo la cartella di Robin');
    // The disk is back: «Riprova» opens it.
    await existingGroup();
    primary().click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it('from «Non trovo», no path reaches «Crea il gruppo», and the saved folder stays until another opens', async () => {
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
    buttonNamed("Scegli un'altra cartella").click();
    await screen(JOIN);
    noCreate();
    // A folder that is not a group: its notice, and «Cambia».
    await pickJoin();
    expect(texts('.banner-problem .banner-title')).toEqual([
      'Questa cartella non contiene un gruppo valido.',
    ]);
    expect(buttonNamed('Avanti').disabled).toBe(true);
    noCreate();
    // A read-only group, chosen with «Cambia».
    pickFolder.mockResolvedValueOnce(B);
    await pickJoin('Cambia');
    expect(root.textContent).toContain('copie in conflitto');
    noCreate();
    expect(settings().folder).toBe(ROOT);
    buttonNamed('Indietro').click();
    await screen('Non trovo la cartella di Robin');
  });

  it('a double click on «Riprova» or on «Vai alla Home» calls onReady once', async () => {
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
    (other.querySelector('input[name="who"][value="u-1"]') as HTMLInputElement).click();
    (other.querySelector('button.btn-primary') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(other.querySelector('h2')?.textContent).toBe(READY));
    const go = other.querySelector('button.btn-primary') as HTMLButtonElement;
    go.click();
    go.click();
    await vi.waitFor(() => expect(ready).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ready).toHaveBeenCalledOnce();
  });

  it('at start, an error of the app is not «Non trovo»: «Cartella non raggiungibile», with «Riprova» and no «Crea il gruppo»', async () => {
    await existingGroup();
    const list = store.list.bind(store);
    store.list = () => Promise.reject(new Error('guasto'));
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Cartella non raggiungibile');
    expect(primary().textContent).toBe('Riprova');
    buttonNamed("Scegli un'altra cartella").click();
    await screen(JOIN);
    noCreate();
    buttonNamed('Indietro').click();
    await screen('Cartella non raggiungibile');
    store.list = list;
    primary().click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it("the saved folder read-only at start: «Scegli un'altra cartella» never reaches «Crea il gruppo» and never replaces it (final review I2)", async () => {
    await existingGroup();
    const ws = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify({ ...ws, minAppVersion: '99.0.0' }));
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
    const pickFolder = vi.fn<FirstRunInput['pickFolder']>(() => Promise.resolve(OTHER));
    renderFirstRun(root, input({ pickFolder, openStore: (f) => new TauriStore(f, fs) }));
    await screen('Sola lettura');
    buttonNamed("Scegli un'altra cartella").click();
    await screen(JOIN);
    noCreate();
    // Another group, only looked at: the saved folder stays.
    await pickJoin();
    expect(found()).toContain('Trovato il gruppo «Altro»');
    expect(settings().folder).toBe(ROOT);
    // «Indietro»: the saved folder again, still read-only.
    buttonNamed('Indietro').click();
    await screen('Sola lettura');
    expect(settings().folder).toBe(ROOT);
  });

  it("«Sola lettura» at start: «Ricontrolla» in the row of «Scegli un'altra cartella», same size", async () => {
    await existingGroup();
    const ws = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify({ ...ws, minAppVersion: '99.0.0' }));
    renderFirstRun(root, input());
    await screen('Sola lettura');
    const row = root.querySelector('.first-run-actions');
    expect([...(row?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual([
      "Scegli un'altra cartella",
      'Ricontrolla',
    ]);
    expect(buttonNamed('Ricontrolla').className).toBe(
      buttonNamed("Scegli un'altra cartella").className,
    );
  });

  it('records that cannot be used at start: the reasons of the banner, no ids, paths or commands (WORDS-1)', async () => {
    await existingGroup();
    store.list = () =>
      Promise.reject(
        new UnreadableRecordsError('bill', [
          { id: 'b-1', path: '_app/dati/bill/b-1.json', reason: 'forked' },
          { id: 'b-2', path: '_app/dati/bill/b-2.json', reason: 'forked' },
          { id: 'b-3', path: '_app/dati/bill/b-3.json', reason: 'malformed-json' },
          { id: 'b-4', path: '_app/dati/bill/b-4.json', reason: 'unreadable' },
          { id: 'b-5', path: '_app/dati/bill/b-5.json', reason: 'unreadable' },
          { id: 'b-6', path: '_app/dati/bill/b-6.json', reason: 'future-version' },
        ]),
      );
    renderFirstRun(root, input());
    await screen('Sola lettura');
    const text = root.textContent;
    expect(text).toContain(
      'Alcuni dati sono stati cambiati su due computer quasi insieme. 2 dati: scegli la versione da tenere, uno alla volta.',
    );
    expect(text).toContain('Alcuni file della cartella non si possono usare. 1 file.');
    // Files held open or still syncing: the sentence of a file that cannot be read now, once.
    expect(text.split('non si può leggere ora')).toHaveLength(2);
    expect(text).toContain(
      'Alcuni dati sono di una versione più nuova di Robin: la cartella è in sola lettura. Aggiorna Robin per modificarli.',
    );
    for (const internal of ['b-1', '_app/dati', 'pnpm', 'bill:'])
      expect(text).not.toContain(internal);
  });

  it('01b: a folder with a file that cannot be read now says so, without its path (WORDS-1)', async () => {
    await existingGroup({});
    store.list = () => Promise.reject(new FileAccessError('_app/workspace.json', 'EBUSY'));
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    const notices = root.querySelector('.folder-notices')?.textContent ?? '';
    expect(notices).toContain('Un file della cartella non si può leggere ora');
    expect(notices).not.toContain('EBUSY');
    expect(notices).not.toContain('_app');
  });

  it('the saved folder unreadable at start: «Sola lettura» with «Riprova», in recovery (final review I2)', async () => {
    await existingGroup();
    const list = store.list.bind(store);
    store.list = () => Promise.reject(new FileAccessError('_app/workspace.json', 'unknown'));
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Sola lettura');
    // WORDS-1: worded from the kind of error, never its message (no path, no code).
    expect(root.textContent).toContain(
      'Un file della cartella non si può leggere ora: aspetta che finisca la sincronizzazione e riprova.',
    );
    expect(root.textContent).not.toContain('_app');
    expect(root.querySelector('[lang="it"]')).toBeNull();
    expect(primary().textContent).toBe('Riprova');
    buttonNamed("Scegli un'altra cartella").click();
    await screen(JOIN);
    noCreate();
    buttonNamed('Indietro').click();
    await screen('Sola lettura');
    store.list = list;
    primary().click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
  });

  it('a fresh install: a folder of a newer Robin on 01b shows the updates panel, which checks only on a click (final review I1)', async () => {
    await existingGroup({});
    saved = undefined;
    const ws = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify({ ...ws, minAppVersion: '99.0.0' }));
    const updater = { check: vi.fn(() => Promise.resolve(null)), restart: vi.fn() };
    renderFirstRun(root, input({ updater, mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    expect(root.textContent).toContain("aggiorna l'app");
    await vi.waitFor(() => expect(root.querySelector('.updates')).not.toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(updater.check).not.toHaveBeenCalled();
    // Without the settings file the switch reads off (R286): the user turns it on, then checks.
    const toggle = root.querySelector('.updates input[type="checkbox"]') as HTMLInputElement;
    await vi.waitFor(() => expect(buttonNamed('Controlla ora')).toBeDefined());
    expect(toggle.checked).toBe(false);
    expect(buttonNamed('Controlla ora').disabled).toBe(true);
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(buttonNamed('Controlla ora').disabled).toBe(false));
    expect(updater.check).not.toHaveBeenCalled();
    buttonNamed('Controlla ora').click();
    await vi.waitFor(() => expect(updater.check).toHaveBeenCalledOnce());
    // The switch is saved; the folder only looked at is not (M3).
    expect(settings()).toEqual({ checkUpdates: true });
  });

  it('a fresh install: a folder only looked at on 01b is not saved (final review M3)', async () => {
    await existingGroup({});
    saved = undefined;
    renderFirstRun(root, input({ mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    expect(found()).toContain('Trovato il gruppo');
    expect(settings().folder).toBeUndefined();
  });

  it('«Chi sei?» at start: «Indietro» twice comes back to it, never to «Crea il gruppo»', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    buttonNamed('Indietro').click();
    await screen(JOIN);
    noCreate();
    buttonNamed('Indietro').click();
    await screen('Chi sei?');
    expect(settings().folder).toBe(ROOT);
  });

  it("«Cartella troppo ampia» at start: «Scegli un'altra cartella», «Indietro» comes back to it", async () => {
    saved = JSON.stringify({ folder: '/', userId: 'u-1' });
    renderFirstRun(root, input());
    await screen('Cartella troppo ampia');
    buttonNamed("Scegli un'altra cartella").click();
    await screen(JOIN);
    noCreate();
    buttonNamed('Indietro').click();
    await screen('Cartella troppo ampia');
  });

  it('every «Indietro» from every start on a saved folder leads back to it, never to «Crea il gruppo»', async () => {
    const never = (): void => {
      expect(heading()).not.toBe(CREATE);
      expect(buttonNamed(CREATE)).toBeUndefined();
      expect(buttonNamed('Aprila')).toBeUndefined();
      expect(root.querySelector('.welcome')).toBeNull();
      expect(root.textContent).not.toContain('Inizia da zero');
    };
    /** A new launch on the saved folder: its first screen, the way out, 01b, every «Indietro». */
    async function walk(title: string, out: string): Promise<void> {
      root = document.createElement('div');
      document.body.replaceChildren(root);
      renderFirstRun(root, input());
      await screen(title);
      never();
      buttonNamed(out).click();
      await screen(JOIN);
      never();
      buttonNamed('Indietro').click();
      await screen(title);
      never();
    }
    saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    await walk('Non trovo la cartella di Robin', "Scegli un'altra cartella");
    await existingGroup();
    const list = store.list.bind(store);
    store.list = () => Promise.reject(new Error('guasto'));
    await walk('Cartella non raggiungibile', "Scegli un'altra cartella");
    store.list = () => Promise.reject(new FileAccessError('_app/workspace.json', 'unknown'));
    await walk('Sola lettura', "Scegli un'altra cartella");
    store.list = list;
    saved = JSON.stringify({ folder: ROOT, userId: 'u-gone' });
    await walk('Chi sei?', 'Indietro');
    saved = JSON.stringify({ folder: '/', userId: 'u-1' });
    await walk('Cartella troppo ampia', "Scegli un'altra cartella");
    saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    const ws = JSON.parse(await fs.readText(`${ROOT}/_app/workspace.json`));
    fs.put(`${ROOT}/_app/workspace.json`, JSON.stringify({ ...ws, minAppVersion: '99.0.0' }));
    await walk('Sola lettura', "Scegli un'altra cartella");
  });

  it('the saved folder unplugged (no folder at all): the same message, nothing created', async () => {
    saved = JSON.stringify({ folder: '/Volumes/Disco/Gruppo', userId: 'u-1' });
    renderFirstRun(root, input({ openStore: (folder) => new TauriStore(folder, fs) }));
    await screen('Non trovo la cartella di Robin');
    expect(fs.dirs.has('/Volumes')).toBe(false);
  });

  it('the very first launch (R286): no automatic check, even once the settings are written', async () => {
    await existingGroup({});
    saved = undefined;
    const updater = { check: vi.fn(() => Promise.resolve(null)), restart: vi.fn() };
    // «Inizia da zero» goes on in the frame (plan 97 Task 4): 01c is the screen drawn after the
    // settings are written («Avanti» of 01b writes them).
    renderFirstRun(root, input({ updater, mode: 'join' }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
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
    await screen(CREATE);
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
      expect(root.querySelector('.updates-status')?.textContent).toBe("è l'ultima versione"),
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
    // R417: «Ripara» is the one button of its notice, in the tone of the notice.
    expect(texts('.banner button')).toEqual(['Ripara']);
    expect(root.querySelector('.banner-attention .robin-attention')).not.toBeNull();
    expect(primaries()).toHaveLength(0);
    expect(root.querySelectorAll('input')).toHaveLength(0);
    expect(repairDiverged).not.toHaveBeenCalled();
    expect(fs.names(`${ROOT}/_app`)).not.toContain('presenza');

    buttonNamed('Ripara').click();
    await screen(READY);
    expect(repairDiverged).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repairDiverged).mock.calls[0]?.[1]).toBe('_app/dati/user/u-1.json');
    expect(JSON.parse(await fs.readText(userFile)).name).toBe('Mario');
  });

  it('a record changed in two places: «Scegli la versione» on the card, kept by the user of this computer (R529)', async () => {
    await existingGroup();
    const path = '_app/dati/user/u-1.json';
    vi.mocked(assessWorkspace).mockResolvedValueOnce({
      compat: 'ok',
      sync: 'ok',
      writable: false,
      problems: [{ path, reason: 'forked' }],
      reasons: [{ code: 'forked', paths: [path] }],
    } as Awaited<ReturnType<typeof assessWorkspace>>);
    vi.mocked(forkVersions).mockResolvedValueOnce([
      { id: 'op-a', at: NOW, profileId: 'u-1', summary: 'Modifica di Mario' },
      { id: 'op-b', at: NOW, profileId: 'u-x', summary: 'Modifica di un altro' },
    ] as Awaited<ReturnType<typeof forkVersions>>);
    vi.mocked(resolveFork).mockResolvedValueOnce(undefined as never);
    renderFirstRun(root, input());
    await screen('Sola lettura');
    expect(root.textContent).toContain('«Scegli la versione»');
    expect(root.textContent).not.toMatch(/pnpm|scegli-versione/);
    expect(texts('.banner button')).toEqual(['Scegli la versione']);

    buttonNamed('Scegli la versione').click();
    await vi.waitFor(() => expect(buttonNamed('Tieni questa')).toBeDefined());
    expect(texts('.fork-who')).toEqual(['MMario', "UUn'altra persona"]);
    buttonNamed('Tieni questa').click();
    await screen(READY);
    expect(vi.mocked(resolveFork).mock.calls[0]?.slice(1, 4)).toEqual([path, 'op-a', 'u-1']);
  });

  it('a record changed in two places on a computer that does not know its user: the versions, no «Tieni questa»', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    const path = '_app/dati/user/u-1.json';
    vi.mocked(assessWorkspace).mockResolvedValueOnce({
      compat: 'ok',
      sync: 'ok',
      writable: false,
      problems: [{ path, reason: 'forked' }],
      reasons: [{ code: 'forked', paths: [path] }],
    } as Awaited<ReturnType<typeof assessWorkspace>>);
    vi.mocked(forkVersions).mockResolvedValueOnce([
      { id: 'op-a', at: NOW, profileId: 'u-1', summary: 'Modifica di Mario' },
    ] as Awaited<ReturnType<typeof forkVersions>>);
    renderFirstRun(root, input());
    await screen('Sola lettura');
    buttonNamed('Scegli la versione').click();
    await vi.waitFor(() => expect(texts('.fork-who')).toEqual(['MMario']));
    expect(buttonNamed('Tieni questa')).toBeUndefined();
    // «Chi sei?» comes only after the folder opens: the card says who can choose (round 2, I2).
    expect(root.textContent).not.toContain('scegli il tuo nome al primo avvio');
    expect(root.textContent).toContain('dal suo computer');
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
    await screen(JOIN);
    await pickJoin();
    expect(texts('.banner-problem .banner-title')).toEqual([
      'Questa cartella non contiene un gruppo valido.',
    ]);
    expect(found()).toBe('');
    expect(buttonNamed('Avanti').disabled).toBe(true);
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
    expect(texts('.person-name')).toEqual(['Mario', "Sono un'altra persona"]);
    choose('u-1');
    primary().click();
    await screen(READY);
    expect(settings().userId).toBe('u-1');
  });

  it('a double click on «Apri Robin» creates one user only', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    choose('');
    type('me', 'Lucia');
    const go = primary();
    go.click();
    go.click();
    await screen(READY);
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
    // True for a folder that is not in Dropbox too (STORE-4).
    expect(root.textContent).toContain('Aspetta che finisca la sincronizzazione e ricontrolla');
    expect(root.textContent).not.toContain('usa «Ripara»');
    fs.put(`${ROOT}/_app/journal/2026-11-13T10-00-00.000Z-u-1-zz.json`, '{}');
    buttonNamed('Ricontrolla').click();
    await vi.waitFor(() => expect(heading()).toBe('Sola lettura'));
    expect(repairDiverged).not.toHaveBeenCalled();
  });

  it('a damaged journal file that is safe to set aside: «Metti da parte» moves it and the folder opens (STORE-4)', async () => {
    await existingGroup();
    const name = '20261113T100100000Z-u9-zzz.json';
    fs.put(`${ROOT}/_app/journal/${name}`, '');
    const opened = new TauriStore(ROOT, fs);
    renderFirstRun(
      root,
      input({ openStore: () => opened, move: (_s, from, to) => opened.moveFile(from, to) }),
    );
    await screen('Sola lettura');
    // The card has no message afterwards: what follows is said before the click, as in the frame.
    expect(root.querySelector('.banner-message')?.textContent).toBe(
      "Un file del registro delle modifiche è vuoto o rovinato. Aspetta che finisca la sincronizzazione e ricontrolla. Se resta, mettilo da parte: Robin lo sposta fuori dal registro senza cancellarlo; poi controlla l'ultima modifica che avevi fatto e, se manca, rifalla.",
    );
    expect(root.textContent).not.toContain('ripristina il file');
    // Under the name of the file it moves (the card puts the button under the text).
    expect(
      [...(root.querySelector('.banner')?.children ?? [])].map((part) => part.tagName),
    ).toEqual(['SPAN', 'DIV', 'BUTTON']);
    expect(root.querySelector('.banner-text > ul.banner-files:last-child')?.textContent).toBe(
      `_app/journal/${name}`,
    );
    buttonNamed('Metti da parte').click();
    // Writable again: the first start goes on.
    await screen('Robin è pronto');
    // Moved, not deleted.
    expect(fs.files.has(`${ROOT}/_app/journal/${name}`)).toBe(false);
    expect(fs.files.has(`${ROOT}/_app/journal-danneggiati/${name}`)).toBe(true);
  });

  it('on «Apri una cartella di Robin» too: «Metti da parte», then «Avanti» opens the folder (STORE-4)', async () => {
    await existingGroup({});
    const name = '20261113T100100000Z-u9-zzz.json';
    fs.put(`${ROOT}/_app/journal/${name}`, '');
    const opened = new TauriStore(ROOT, fs);
    renderFirstRun(
      root,
      input({
        mode: 'join',
        openStore: () => opened,
        move: (_s, from, to) => opened.moveFile(from, to),
      }),
    );
    await screen(JOIN);
    await pickJoin();
    expect(buttonNamed('Avanti').disabled).toBe(true);
    expect(root.textContent).toContain('se manca, rifalla');
    const notices = root.querySelector('.folder-notices') as HTMLElement;
    const before = Number(notices.dataset.checks);
    buttonNamed('Metti da parte').click();
    await vi.waitFor(() => expect(Number(notices.dataset.checks)).toBe(before + 1));
    expect(fs.files.has(`${ROOT}/_app/journal-danneggiati/${name}`)).toBe(true);
    expect(buttonNamed('Metti da parte')).toBeUndefined();
    expect(buttonNamed('Avanti').disabled).toBe(false);
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
  });

  it('in a folder of a newer format «Metti da parte» is not offered; in an older one it is (STORE-4)', async () => {
    for (const [delta, offered] of [
      [1, false],
      [-1, true],
    ] as const) {
      fs = new MemoryFs();
      fs.dirs.add('/Dropbox');
      fs.dirs.add(ROOT);
      await existingGroup();
      const file = `${ROOT}/_app/workspace.json`;
      const group = JSON.parse(new TextDecoder().decode(fs.files.get(file))) as {
        schemaVersion: number;
      };
      fs.put(file, JSON.stringify({ ...group, schemaVersion: group.schemaVersion + delta }));
      fs.put(`${ROOT}/_app/journal/20261113T100100000Z-u9-zzz.json`, '');
      const opened = new TauriStore(ROOT, fs);
      renderFirstRun(
        root,
        input({ openStore: () => opened, move: (_s, from, to) => opened.moveFile(from, to) }),
      );
      await screen('Sola lettura');
      await vi.waitFor(() => expect(root.querySelectorAll('.banner')).toHaveLength(2));
      expect(buttonNamed('Metti da parte') !== undefined, String(delta)).toBe(offered);
    }
  });

  it('without a way to move files, or when it fails, the damaged file stays and the card says so (STORE-4)', async () => {
    await existingGroup();
    const path = `${ROOT}/_app/journal/20261113T100100000Z-u9-zzz.json`;
    fs.put(path, '');
    renderFirstRun(root, input({ move: () => Promise.resolve('reserved-left') }));
    await screen('Sola lettura');
    buttonNamed('Metti da parte').click();
    await vi.waitFor(() =>
      expect(root.textContent).toContain('Non è stato possibile mettere da parte il file.'),
    );
    expect(fs.files.has(path)).toBe(true);
    // No `move`: only «Ricontrolla», as before.
    renderFirstRun(root, input());
    await screen('Sola lettura');
    expect(buttonNamed('Metti da parte')).toBeUndefined();
    expect(root.textContent).toContain('ripristina il file');
  });

  it('a second «Apri Robin» while the folder opens creates no second user', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    choose('');
    type('me', 'Lucia');
    // Once the new user is saved on this computer, reading the folder waits: a slow Dropbox.
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const list = store.list.bind(store);
    store.list = async (path) => {
      if (settings().userId?.startsWith('id-') === true) await gate;
      return list(path);
    };
    const go = buttonNamed('Apri Robin');
    go.click();
    await vi.waitFor(() => expect(settings().userId).toMatch(/^id-/));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(heading()).toBe('Chi sei?');
    go.click();
    release();
    await screen(READY);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await liveUsers(store)).filter((u) => u.name === 'Lucia')).toHaveLength(1);
  });

  it('a failed save after the new user is written: says under which name, and the retry keeps it', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    choose('');
    type('me', 'Lucia');
    const write = settingsBackend.writeText;
    settingsBackend.writeText = () => Promise.reject(new Error('disco pieno'));
    primary().click();
    await vi.waitFor(() => expect(texts('.field-error').join(' ')).toContain('come «Lucia»'));
    const field = root.querySelector('input[name="me"]') as HTMLInputElement;
    expect(field.readOnly).toBe(true);
    settingsBackend.writeText = write;
    primary().click();
    await screen(READY);
    expect((await liveUsers(store)).filter((u) => u.name === 'Lucia')).toHaveLength(1);
    expect((await liveUsers(store)).find((u) => u.id === settings().userId)?.name).toBe('Lucia');
  });

  it('the user written before a failed save stays the one of this folder after «Indietro»', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    choose('');
    type('me', 'Lucia');
    const write = settingsBackend.writeText;
    settingsBackend.writeText = () => Promise.reject(new Error('disco pieno'));
    primary().click();
    await vi.waitFor(() => expect(texts('.field-error').join(' ')).toContain('come «Lucia»'));
    settingsBackend.writeText = write;
    buttonNamed('Indietro').click();
    await screen(JOIN);
    await vi.waitFor(() => expect(buttonNamed('Avanti').disabled).toBe(false));
    buttonNamed('Avanti').click();
    await screen('Chi sei?');
    // Back on 01c: «Sono un'altra persona» is that user, with the name written then.
    choose('');
    const field = root.querySelector('input[name="me"]') as HTMLInputElement;
    expect(field.value).toBe('Lucia');
    expect(field.readOnly).toBe(true);
    // Read-only with its reason, read with the field (M5 of the review of Task 3).
    const help = root.querySelector('#first-run-me-made') as HTMLElement;
    expect(help.textContent).toBe('Sei già nel gruppo come «Lucia».');
    expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(help.id);
    primary().click();
    await screen(READY);
    expect((await liveUsers(store)).filter((u) => u.name === 'Lucia')).toHaveLength(1);
  });

  it('creates a new user with a fresh id when asked', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-gone' });
    renderFirstRun(root, input());
    await screen('Chi sei?');
    choose('');
    type('me', 'Lucia');
    primary().click();
    await screen(READY);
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

describe('renderFirstRun: the list of group folders (plan 104)', () => {
  const entry = (over: object = {}) => ({
    folder: ROOT,
    workspaceId: 'ws-1',
    name: 'Gruppo',
    userId: 'u-1',
    userName: 'Mario',
    ...over,
  });

  it('a new group is listed when it opens, before onReady, which is called once', async () => {
    let listedAtReady: unknown;
    const onReady = vi.fn(() => {
      listedAtReady = settings().groups;
    });
    renderFirstRun(root, input({ onReady }));
    await fillCreate();
    primary().click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    const want = [
      {
        folder: ROOT,
        workspaceId: 'id-0',
        name: 'Casa al mare',
        userId: 'id-1',
        userName: 'Mario',
      },
    ];
    expect(settings().groups).toEqual(want);
    expect(listedAtReady).toEqual(want);
  });

  it('a file of before (folder and user, no list) fills the entry by itself', async () => {
    await existingGroup();
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(settings().groups).toEqual([entry()]);
  });

  it('an older Robin: the list holds A and the folder is B, which is not listed: both after', async () => {
    const A = '/Dropbox/Gruppo A';
    await existingGroup({
      folder: ROOT,
      userId: 'u-1',
      groups: [entry({ folder: A, workspaceId: 'ws-a', name: 'Gruppo A' })],
    });
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(settings().groups?.map((g) => g.folder)).toEqual([A, ROOT]);
  });

  it("«Sono un'altra persona»: the entry of that folder has the new user, the others stay", async () => {
    const OTHER = entry({ folder: '/Dropbox/Gruppo B', workspaceId: 'ws-b', name: 'Gruppo B' });
    await existingGroup({
      folder: ROOT,
      userId: 'u-gone',
      groups: [entry({ userId: 'u-gone' }), OTHER],
    });
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await screen('Chi sei?');
    choose('');
    type('me', 'user2');
    buttonNamed('Apri Robin').click();
    await screen(READY);
    buttonNamed('Vai alla Home').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    const [mine, other] = settings().groups ?? [];
    expect(mine).toMatchObject({ folder: ROOT, userName: 'user2' });
    expect(mine?.userId).not.toBe('u-gone');
    expect(other).toEqual(OTHER);
  });

  it('a listed folder chosen again opens with the user of its entry, no «Chi sei?»; both saved', async () => {
    await existingGroup({ folder: '/Dropbox/Altro', userId: 'u-x', groups: [entry()] });
    const onReady = vi.fn();
    renderFirstRun(root, input({ mode: undefined, otherFolder: { onBack: vi.fn() }, onReady }));
    await screen(JOIN);
    await pickJoin();
    buttonNamed('Avanti').click();
    await screen(READY);
    buttonNamed('Vai alla Home').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(settings()).toMatchObject({ folder: ROOT, userId: 'u-1' });
  });

  it('the saved folder: its own user wins over the one of its entry (an older Robin asked)', async () => {
    await existingGroup({ folder: ROOT, userId: 'u-1', groups: [entry({ userId: 'u-2' })] });
    let n = 0;
    await createUser(
      store,
      { id: 'u-2', name: 'Lucia' },
      'u-2',
      () => NOW,
      () => `x-${String(n++)}`,
    );
    const onReady = vi.fn();
    renderFirstRun(root, input({ onReady }));
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: ROOT, userId: 'u-1' });
    expect(settings()).toMatchObject({ folder: ROOT, userId: 'u-1' });
    expect(settings().groups?.[0]?.userId).toBe('u-1');
  });
});

// Plan 104 Task 4: «Cerca la cartella spostata» and «Apri «Nome»» on «Non trovo la cartella di Robin».
describe('renderFirstRun: «Non trovo» and the known groups (plan 104)', () => {
  const NEW = '/Volumes/Disco/Gruppo';
  const B = '/Dropbox/Gruppo B';
  const COPIA = '/Dropbox/Copia';
  const NOT_FOUND = 'Non trovo la cartella di Robin';
  const made = async (dir: string, workspaceId: string, name: string, id: string, who: string) => {
    fs.dirs.add(dir);
    let n = 0;
    await createWorkspace(
      new TauriStore(dir, fs),
      { workspaceId, name, user: { id, name: who } },
      [],
      () => NOW,
      () => `seed-${workspaceId}-${String(n++)}`,
    );
  };
  const entry = (
    folder: string,
    workspaceId: string,
    name: string,
    userId: string,
    who: string,
  ) => ({
    folder,
    workspaceId,
    name,
    userId,
    userName: who,
  });
  const A = entry(ROOT, 'ws-a', 'Gruppo A', 'u-1', 'user1');
  const start = async (machine: MachineSettings, pick: string | null = null) => {
    saved = JSON.stringify(machine);
    const onReady = vi.fn();
    const pickFolder = vi.fn<FirstRunInput['pickFolder']>(() => Promise.resolve(pick));
    renderFirstRun(root, input({ onReady, pickFolder, openStore: (f) => new TauriStore(f, fs) }));
    await screen(NOT_FOUND);
    return { onReady, pickFolder };
  };
  const alert = () => root.querySelector('.field-error')?.textContent;

  it('«Cerca la cartella spostata» on the same group: opens there, entry and folder move, setupStep stays', async () => {
    await made(NEW, 'ws-a', 'Gruppo A', 'u-1', 'user1');
    const { onReady } = await start(
      { folder: ROOT, userId: 'u-1', setupStep: 3, groups: [A] },
      NEW,
    );
    buttonNamed('Cerca la cartella spostata').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: NEW, userId: 'u-1' });
    expect(settings()).toMatchObject({ folder: NEW, setupStep: 3 });
    expect(settings().groups?.map((g) => g.folder)).toEqual([NEW]);
  });

  it('«Cerca la cartella spostata» refuses another group, an empty folder and a listed one; nothing saved', async () => {
    await made('/Dropbox/Altro', 'ws-b', 'Gruppo B', 'u-2', 'user2');
    await made(COPIA, 'ws-c', 'Gruppo C', 'u-3', 'user3');
    fs.dirs.add('/Dropbox/Vuota');
    const { pickFolder } = await start({
      folder: ROOT,
      userId: 'u-1',
      groups: [A, entry(COPIA, 'ws-c', 'Gruppo C', 'u-3', 'user3')],
    });
    const before = saved;
    const search = buttonNamed('Cerca la cartella spostata');
    const tries: [string, string][] = [
      [
        '/Dropbox/Altro',
        'Questa cartella contiene un altro gruppo («Gruppo B»). Scegli la cartella di «Gruppo A».',
      ],
      [
        '/Dropbox/Vuota',
        'Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata di «Gruppo A».',
      ],
      [COPIA, "Questa cartella è già nell'elenco come «Gruppo C»: aprila da lì."],
    ];
    for (const [pick, text] of tries) {
      pickFolder.mockResolvedValueOnce(pick);
      search.click();
      await vi.waitFor(() => expect(alert()).toBe(text));
      expect(search.disabled).toBe(false);
      expect(document.activeElement).toBe(search);
    }
    expect(saved).toBe(before);
    expect(heading()).toBe(NOT_FOUND);
  });

  it('without an entry: a group found is asked about; «Indietro» saves nothing, «Sì, aprila» opens it', async () => {
    await made(B, 'ws-b', 'Gruppo B', 'u-2', 'user2');
    fs.dirs.add('/Dropbox/Vuota');
    const { onReady, pickFolder } = await start({ folder: ROOT, userId: 'u-1' }, B);
    const before = saved;
    buttonNamed('Cerca la cartella spostata').click();
    await screen('È la cartella spostata?');
    expect(root.textContent).toContain('Ho trovato il gruppo «Gruppo B». È la cartella spostata?');
    buttonNamed('Indietro').click();
    await screen(NOT_FOUND);
    expect(saved).toBe(before);
    pickFolder.mockResolvedValueOnce('/Dropbox/Vuota');
    buttonNamed('Cerca la cartella spostata').click();
    await vi.waitFor(() =>
      expect(alert()).toBe(
        'Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata del gruppo.',
      ),
    );
    buttonNamed('Cerca la cartella spostata').click();
    await screen('È la cartella spostata?');
    buttonNamed('Sì, aprila').click();
    // The user of before is not in B: «Chi sei?», with only the people of B (T4-M3).
    await screen('Chi sei?');
    const people = [...root.querySelectorAll<HTMLInputElement>('input[name="who"]')];
    expect(people.map((p) => p.value)).toEqual(['u-2', '']);
    expect(settings().folder).toBe(B);
    expect(onReady).not.toHaveBeenCalled();
  });

  it('without an entry, the same group moved: «Sì, aprila» opens it with the user of before, listed at the new place', async () => {
    await made(NEW, 'ws-a', 'Gruppo A', 'u-1', 'user1');
    const { onReady } = await start({ folder: ROOT, userId: 'u-1' }, NEW);
    buttonNamed('Cerca la cartella spostata').click();
    await screen('È la cartella spostata?');
    buttonNamed('Sì, aprila').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(heading()).not.toBe('Chi sei?');
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: NEW, userId: 'u-1' });
    expect(settings()).toMatchObject({ folder: NEW, userId: 'u-1' });
    expect(settings().groups).toEqual([entry(NEW, 'ws-a', 'Gruppo A', 'u-1', 'user1')]);
  });

  it('a settings file that does not write, or a dialog that does not open: each says its own text', async () => {
    await made(NEW, 'ws-a', 'Gruppo A', 'u-1', 'user1');
    const { onReady, pickFolder } = await start({ folder: ROOT, userId: 'u-1', groups: [A] }, NEW);
    const before = saved;
    settingsBackend.writeText = () => Promise.reject(new Error('read-only'));
    const search = buttonNamed('Cerca la cartella spostata');
    search.click();
    await vi.waitFor(() =>
      expect(alert()).toBe('Non è stato possibile salvare. Riprova tra poco.'),
    );
    expect(search.disabled).toBe(false);
    expect(document.activeElement).toBe(search);
    pickFolder.mockRejectedValueOnce(new Error('no dialog'));
    search.click();
    await vi.waitFor(() =>
      expect(alert()).toBe(
        'Non è stato possibile aprire la scelta della cartella. Riprova tra poco.',
      ),
    );
    expect(document.activeElement).toBe(search);
    expect(saved).toBe(before);
    expect(onReady).not.toHaveBeenCalled();
  });

  it('«Apri «Gruppo B»» opens B with the user of its entry; B gone: the text of «open», nothing changed', async () => {
    await made(B, 'ws-b', 'Gruppo B', 'u-2', 'user2');
    const { onReady } = await start({
      folder: ROOT,
      userId: 'u-1',
      groups: [A, entry(B, 'ws-b', 'Gruppo B', 'u-2', 'user2')],
    });
    expect(buttonNamed('Apri «Gruppo A»')).toBeUndefined();
    const before = saved;
    for (const key of [...fs.files.keys()]) if (key.startsWith(B)) fs.files.delete(key);
    buttonNamed('Apri «Gruppo B»').click();
    await vi.waitFor(() =>
      expect(alert()).toContain('Robin non raggiunge la cartella di «Gruppo B»'),
    );
    expect(saved).toBe(before);
    await made(B, 'ws-b', 'Gruppo B', 'u-2', 'user2');
    buttonNamed('Apri «Gruppo B»').click();
    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: B, userId: 'u-2' });
    expect(settings()).toMatchObject({ folder: B, userId: 'u-2' });
  });

  it.each([
    [NOT_FOUND, undefined],
    ['Sola lettura', new FileAccessError('_app/workspace.json', 'unknown')],
    ['Cartella non raggiungibile', new Error('disco')],
  ])(
    'under «%s» at start: «Apri «Gruppo B»» opens B; no «Crea il gruppo»',
    async (title, error) => {
      await made(B, 'ws-b', 'Gruppo B', 'u-2', 'user2');
      saved = JSON.stringify({
        folder: ROOT,
        userId: 'u-1',
        groups: [A, entry(B, 'ws-b', 'Gruppo B', 'u-2', 'user2')],
      });
      if (error !== undefined) {
        await existingGroup(settings());
        store.list = () => Promise.reject(error);
      }
      const onReady = vi.fn();
      const openStore = (f: string) => (f === ROOT ? store : new TauriStore(f, fs));
      renderFirstRun(root, input({ onReady, openStore }));
      await screen(title);
      expect(buttonNamed('Cerca la cartella spostata') === undefined).toBe(title !== NOT_FOUND);
      expect(buttonNamed(CREATE)).toBeUndefined();
      buttonNamed('Apri «Gruppo B»').click();
      await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
      expect(onReady.mock.calls[0]?.[0]).toMatchObject({ folder: B, userId: 'u-2' });
    },
  );
});
