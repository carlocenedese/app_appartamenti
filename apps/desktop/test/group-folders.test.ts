import { describe, expect, it } from 'vitest';
import { createWorkspace } from '@bollette/core';
import {
  groupAt,
  groupLabel,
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
  it('adds to an empty list, and replaces the same folder in NFD with one entry in NFC', () => {
    const one = rememberGroup({ folder: A.folder }, A);
    expect(one.groups).toEqual([A]);
    const city = rememberGroup({}, { ...A, folder: '/Dropbox/Citta\u0300' });
    expect(city.groups?.[0]?.folder).toBe('/Dropbox/Città');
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
