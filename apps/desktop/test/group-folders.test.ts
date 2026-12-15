import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkspace } from '@bollette/core';
import {
  NOT_REACHED,
  TOO_BROAD,
  checkGroupFolder,
  forgetGroup,
  groupAt,
  groupLabel,
  refusalText,
  relocateGroup,
  reloadWindow,
  switchGroup,
  recordOpenGroup,
  rememberGroup,
  shortPath,
} from '../src/group-folders';
import type { SettingsBackend } from '../src/machine-settings';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const A = { folder: '/Dropbox/Gruppo', workspaceId: 'ws-1', name: 'Gruppo A', userId: 'u-1' };
const NOW = '2026-12-15T10:00:00.000Z';

describe('the list of group folders', () => {
  it('adds to an empty list, and keeps the path as picked, and the same folder in NFD or NFC is one entry', () => {
    const one = rememberGroup({ folder: A.folder }, A);
    expect(one.groups).toEqual([A]);
    const city = rememberGroup({}, { ...A, folder: '/Dropbox/Citta\u0300' });
    expect(city.groups?.[0]?.folder).toBe('/Dropbox/Citta\u0300');
    const again = rememberGroup(city, {
      folder: '/Dropbox/Città',
      workspaceId: 'ws-2',
      name: 'Gruppo B',
      userId: 'u-2',
      userName: 'user2',
    });
    expect(again.groups).toEqual([
      {
        folder: '/Dropbox/Città',
        workspaceId: 'ws-2',
        name: 'Gruppo B',
        userId: 'u-2',
        userName: 'user2',
      },
    ]);
    expect(groupAt(city, '/Dropbox/Città')?.name).toBe('Gruppo A');
    expect(groupAt(city, '/Dropbox/Altra')).toBeUndefined();
  });

  it('a copy with the same workspaceId in another folder is another entry', () => {
    const both = rememberGroup(rememberGroup({}, A), { ...A, folder: '/Dropbox/Copia' });
    expect(both.groups).toHaveLength(2);
  });

  it('groupLabel adds the short path only for a twin name', () => {
    const copy = { ...A, folder: '/Dropbox/Copia' };
    expect(groupLabel(A, [A])).toBe('Gruppo A');
    expect(groupLabel(copy, [A, copy])).toBe('Gruppo A (Dropbox › Copia)');
    expect(shortPath('/Volumes/Disco/Gruppo')).toBe('Disco › Gruppo');
  });
});

describe('recordOpenGroup', () => {
  function backend(text?: string, fail = false): SettingsBackend & { text?: string } {
    const b: SettingsBackend & { text?: string } = {
      exists: () => Promise.resolve(b.text !== undefined),
      readText: () =>
        fail ? Promise.reject(new Error('no access')) : Promise.resolve(b.text ?? ''),
      writeText: (t) => {
        b.text = t;
        return Promise.resolve();
      },
    };
    if (text !== undefined) b.text = text;
    return b;
  }
  async function group() {
    const fs = new MemoryFs();
    fs.dirs.add('/Dropbox');
    fs.dirs.add(A.folder);
    const store = new TauriStore(A.folder, fs);
    let n = 0;
    await createWorkspace(
      store,
      { workspaceId: 'ws-1', name: 'Gruppo A', user: { id: 'u-1', name: 'user1' } },
      [],
      () => NOW,
      () => `op-${String(n++)}`,
    );
    return store;
  }

  it('writes the entry with the name of the group and of the person, keeping the rest', async () => {
    const b = backend('{"folder":"/Dropbox/Gruppo","userId":"u-1","theme":"dark"}');
    await recordOpenGroup(b, { folder: A.folder, userId: 'u-1', store: await group() });
    expect(JSON.parse(b.text ?? '')).toEqual({
      folder: A.folder,
      userId: 'u-1',
      theme: 'dark',
      groups: [{ ...A, userName: 'user1' }],
    });
  });

  it('a settings file that does not read is left as it is, without throwing', async () => {
    const b = backend('{"folder":"/D"}', true);
    await recordOpenGroup(b, { folder: A.folder, userId: 'u-1', store: await group() });
    expect(b.text).toBe('{"folder":"/D"}');
  });

  it('a folder without a group writes nothing', async () => {
    const b = backend();
    const store = new TauriStore('/Dropbox/Vuota', new MemoryFs());
    await recordOpenGroup(b, { folder: '/Dropbox/Vuota', userId: 'u-1', store });
    expect(b.text).toBeUndefined();
  });
});

const B = { folder: '/Dropbox/Gruppo B', workspaceId: 'ws-2', name: 'Gruppo B', userId: 'u-2' };

describe('checkGroupFolder', () => {
  async function disk() {
    const fs = new MemoryFs();
    for (const g of [
      { ...A, folder: '/Dropbox/Città' },
      { ...B, userId: 'u-2' },
    ]) {
      fs.dirs.add('/Dropbox');
      fs.dirs.add(g.folder);
      let n = 0;
      await createWorkspace(
        new TauriStore(g.folder, fs),
        { workspaceId: g.workspaceId, name: g.name, user: { id: g.userId, name: 'user1' } },
        [],
        () => NOW,
        () => `${g.workspaceId}-op-${String(n++)}`,
      );
    }
    fs.dirs.add('/Dropbox/Vuota');
    fs.dirs.add('/Dropbox/Rotta');
    fs.dirs.add('/Dropbox/Rotta/_app');
    await fs.writeText('/Dropbox/Rotta/_app/workspace.json', 'not json');
    return fs;
  }
  const open = (fs: MemoryFs) => (folder: string) => new TauriStore(folder, fs);

  /** macOS: NFC and NFD name the same folder. */
  const mac = (fs: MemoryFs) => (folder: string) => new TauriStore(folder.normalize('NFC'), fs);

  it('the expected group is the same, also in NFD on macOS', async () => {
    const fs = await disk();
    const check = (f: string) => checkGroupFolder(mac(fs), f, { workspaceId: 'ws-1' }, []);
    expect(await check('/Dropbox/Città')).toEqual({ kind: 'same' });
    expect(await check('/Dropbox/Citta\u0300')).toEqual({ kind: 'same' });
  });

  it('opens the store with the path as picked (Windows: exact match)', async () => {
    const fs = new MemoryFs();
    const nfd = '/Dropbox/Citta\u0300';
    fs.dirs.add('/Dropbox');
    fs.dirs.add(nfd);
    let n = 0;
    await createWorkspace(
      new TauriStore(nfd, fs),
      { workspaceId: 'ws-1', name: 'Gruppo A', user: { id: 'u-1', name: 'user1' } },
      [],
      () => NOW,
      () => `op-${String(n++)}`,
    );
    const openStore = vi.fn(open(fs));
    expect(await checkGroupFolder(openStore, nfd, { workspaceId: 'ws-1' }, [])).toEqual({
      kind: 'same',
    });
    expect(openStore).toHaveBeenCalledWith(nfd);
  });

  it('another group, an empty folder and a broken one', async () => {
    const fs = await disk();
    const check = (f: string) => checkGroupFolder(open(fs), f, { workspaceId: 'ws-1' }, []);
    expect(await check(B.folder)).toEqual({ kind: 'other-group', name: 'Gruppo B' });
    expect(await check('/Dropbox/Vuota')).toEqual({ kind: 'no-group' });
    expect(await check('/Dropbox/Rotta')).toEqual({ kind: 'unreadable' });
  });

  it('too broad opens nothing; a listed folder reads nothing', async () => {
    const fs = await disk();
    const openStore = vi.fn(open(fs));
    expect(await checkGroupFolder(openStore, '/Users/user1', {}, [])).toEqual({
      kind: 'too-broad',
    });
    const copy = { ...B, folder: '/Dropbox/Copia' };
    expect(await checkGroupFolder(openStore, '/Dropbox/Copia', {}, [copy])).toEqual({
      kind: 'listed',
      name: 'Gruppo B',
    });
    expect(openStore).not.toHaveBeenCalled();
  });

  it('without an expected id any group is found', async () => {
    const fs = await disk();
    expect(await checkGroupFolder(open(fs), B.folder, {}, [])).toEqual({
      kind: 'found',
      workspaceId: 'ws-2',
      name: 'Gruppo B',
    });
    expect(await checkGroupFolder(open(fs), '/Dropbox/Vuota', {}, [])).toEqual({
      kind: 'no-group',
    });
  });
});

describe('refusalText', () => {
  it('says why, for a move and for «Apri»', () => {
    expect(refusalText({ kind: 'other-group', name: 'B' }, 'A', 'move')).toBe(
      'Questa cartella contiene un altro gruppo («B»). Scegli la cartella di «A».',
    );
    expect(refusalText({ kind: 'no-group' }, 'A', 'move')).toBe(
      'Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata di «A».',
    );
    // No entry, so no name (a settings file of before): a sentence without «».
    expect(refusalText({ kind: 'no-group' }, '', 'move')).toBe(
      'Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata del gruppo.',
    );
    expect(refusalText({ kind: 'unreadable' }, 'A', 'move')).toBe(NOT_REACHED);
    expect(refusalText({ kind: 'too-broad' }, 'A', 'move')).toBe(TOO_BROAD);
    expect(refusalText({ kind: 'listed', name: 'B' }, 'A', 'move')).toBe(
      "Questa cartella è già nell'elenco come «B»: aprila da lì.",
    );
    const reach =
      'Robin non raggiunge la cartella di «A». Controlla che il disco sia collegato e che Dropbox sia acceso, oppure usa «Cambia posizione».';
    expect(refusalText({ kind: 'unreadable' }, 'A', 'open')).toBe(reach);
    expect(refusalText({ kind: 'no-group' }, 'A', 'open')).toBe(reach);
    expect(refusalText({ kind: 'other-group', name: 'B' }, 'A', 'open')).toBe(
      "Nella cartella di «A» adesso c'è un altro gruppo («B»): usa «Cambia posizione».",
    );
  });
});

describe('changing the list', () => {
  const settings = { folder: A.folder, userId: 'u-1', setupStep: 3 as const, groups: [A, B] };

  it('relocateGroup moves the open entry and folder, keeps setupStep', () => {
    const next = relocateGroup(settings, A.folder, '/Volumes/Disco/Gruppo');
    expect(next.folder).toBe('/Volumes/Disco/Gruppo');
    expect(next.setupStep).toBe(3);
    expect(next.groups).toEqual([{ ...A, folder: '/Volumes/Disco/Gruppo' }, B]);
  });

  it('relocateGroup keeps the path as picked, finds the entry from NFD, writes no empty list', () => {
    const nfd = '/Dropbox/Citta\u0300';
    const next = relocateGroup(settings, A.folder, nfd);
    expect(next.folder).toBe(nfd);
    expect(next.groups?.[0]?.folder).toBe(nfd);
    const from = relocateGroup(
      { ...settings, folder: nfd, groups: [{ ...A, folder: nfd }] },
      '/Dropbox/Città',
      '/X/Y',
    );
    expect(from.folder).toBe('/X/Y');
    expect(from.groups).toEqual([{ ...A, folder: '/X/Y' }]);
    const bare = relocateGroup({ folder: A.folder, userId: 'u-1' }, A.folder, '/X/Y');
    expect(bare).toStrictEqual({ folder: '/X/Y', userId: 'u-1' });
  });

  it('relocateGroup of an entry not open leaves folder', () => {
    const next = relocateGroup(settings, B.folder, '/Dropbox/Copia');
    expect(next.folder).toBe(A.folder);
    expect(next.groups).toEqual([A, { ...B, folder: '/Dropbox/Copia' }]);
  });

  it('switchGroup opens the entry and drops setupStep; unknown folder is undefined', () => {
    const next = switchGroup(settings, B.folder);
    expect(next).toMatchObject({ folder: B.folder, userId: 'u-2' });
    expect(next?.setupStep).toBeUndefined();
    expect(switchGroup(settings, '/Dropbox/Copia')).toBeUndefined();
  });

  it('forgetGroup refuses the open group and an unknown folder', () => {
    expect(forgetGroup(settings, A.folder)).toBeUndefined();
    expect(forgetGroup(settings, '/Dropbox/Copia')).toBeUndefined();
    expect(forgetGroup(settings, B.folder)).toEqual({ ...settings, groups: [A] });
  });
});

describe('reloadWindow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    location.hash = '';
  });
  it('clears the address, then reloads once', () => {
    const reload = vi.spyOn(location, 'reload').mockImplementation(() => undefined);
    location.hash = '#/appartamento/app-a';
    reloadWindow();
    expect(location.hash).toBe('');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
