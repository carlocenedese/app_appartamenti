import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace } from '@bollette/core';
import { assessFolder, folderActions } from '../src/folder-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
const NOW = '2026-11-13T10:00:00.000Z';
const USER = `${ROOT}/_app/dati/user/u-1.json`;

let fs: MemoryFs;
let store: TauriStore;
let rechecks: number;
const actions = () =>
  folderActions(store, {
    userId: 'u-1',
    clock: () => NOW,
    newId: () => 'op-new',
    recheck: () => {
      rechecks += 1;
    },
  });

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  rechecks = 0;
  let n = 0;
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Mario' } },
    [],
    () => NOW,
    () => `op-${String(n++)}`,
  );
});

describe('assessFolder and folderActions', () => {
  it('finds nothing in a new group', async () => {
    expect(await assessFolder(store)).toEqual([]);
  });

  it('repairs a record that is not as the journal says, when asked', async () => {
    // A save cut short: the record is not the one its operation in the journal left.
    fs.put(USER, '{"id":"u-1"}');
    const reasons = await assessFolder(store);
    // A file that does not read is also unusable until it is repaired.
    expect(reasons).toEqual([
      { code: 'unreadable-files', paths: ['_app/dati/user/u-1.json'] },
      { code: 'diverged', paths: ['_app/dati/user/u-1.json'] },
    ]);
    const diverged = reasons.find((r) => r.code === 'diverged')?.paths ?? [];
    expect(await actions().repair(diverged)).toBe('repaired');
    expect(await assessFolder(store)).toEqual([]);
    expect(new TextDecoder().decode(fs.files.get(USER))).toContain('"Mario"');
  });

  it('says when a record could not be repaired, and still repairs the others', async () => {
    fs.put(USER, '{"id":"u-1"}');
    expect(await actions().repair(['_app/dati/user/nessuno.json', '_app/dati/user/u-1.json'])).toBe(
      'refused',
    );
    expect(new TextDecoder().decode(fs.files.get(USER))).toContain('"Mario"');
  });

  it('says the folder failed, not that the core refused, when a write fails', async () => {
    fs.put(USER, '{"id":"u-1"}');
    const full = Object.assign(Object.create(store) as TauriStore, {
      writeJsonAtomic: () => Promise.reject(new Error('No space left on device')),
    });
    const broken = folderActions(full, {
      clock: () => NOW,
      newId: () => 'x',
      recheck: () => undefined,
    });
    expect(await broken.repair(['_app/dati/user/u-1.json'])).toBe('failed');
    // A path no operation touched is a refusal of the core; with the failure, both are said.
    expect(await broken.repair(['_app/dati/user/nessuno.json', '_app/dati/user/u-1.json'])).toBe(
      'both',
    );
    expect(await broken.repair(['_app/dati/user/nessuno.json'])).toBe('refused');
  });

  it('has no versions to choose for a record that is not forked, and passes recheck on', async () => {
    expect(actions().canKeep).toBe(true);
    expect(await actions().versions('_app/dati/user/u-1.json')).toEqual([]);
    await expect(actions().keep('_app/dati/user/u-1.json', 'op-0')).rejects.toThrow(/not forked/);
    actions().recheck();
    expect(rechecks).toBe(1);
  });

  it('refuses to choose a version without knowing who chooses', async () => {
    const anonymous = folderActions(store, {
      clock: () => NOW,
      newId: () => 'op-new',
      recheck: () => undefined,
    });
    expect(anonymous.canKeep).toBe(false);
    await expect(anonymous.keep('_app/dati/user/u-1.json', 'op-0')).rejects.toThrow(/No user/);
  });
});
