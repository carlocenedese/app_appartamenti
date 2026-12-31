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
    move: (from, to) => store.moveFile(from, to),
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

  describe('a damaged file of the change log (STORE-4)', () => {
    const NAME = '20261113T100100000Z-u9-zzz.json';
    const journal = () =>
      [...fs.files.keys()].filter((path) => path.startsWith(`${ROOT}/_app/journal/`));

    it('is set aside when that is safe, nothing deleted, and the folder is writable again', async () => {
      // As a save cut by a power failure leaves it: the name is there, the content is not.
      fs.put(`${ROOT}/_app/journal/${NAME}`, '');
      expect(await assessFolder(store)).toEqual([
        { code: 'damaged-journal', paths: [`_app/journal/${NAME}`], canSetAside: true },
      ]);
      expect(await actions().setAside?.()).toBe('set-aside');
      expect(fs.files.has(`${ROOT}/_app/journal/${NAME}`)).toBe(false);
      expect(fs.files.get(`${ROOT}/_app/journal-danneggiati/${NAME}`)).toHaveLength(0);
      expect(await assessFolder(store)).toEqual([]);
      // Again: nothing to do.
      expect(await actions().setAside?.()).toBe('none');
    });

    it('is left where it is when the operation it held wrote data nothing else explains', async () => {
      const before = journal();
      for (const path of before) fs.put(path, '{"id": "op');
      const reasons = await assessFolder(store);
      expect(reasons.find(({ code }) => code === 'damaged-journal')?.canSetAside).toBeUndefined();
      expect(await actions().setAside?.()).toBe('not-safe');
      expect(journal()).toEqual(before);
      expect([...fs.files.keys()].some((path) => path.includes('journal-danneggiati'))).toBe(false);
    });

    it('goes under the next free name when a file of that name is already aside, never over it', async () => {
      fs.put(`${ROOT}/_app/journal/${NAME}`, 'damaged now');
      fs.dirs.add(`${ROOT}/_app/journal-danneggiati`);
      fs.put(`${ROOT}/_app/journal-danneggiati/${NAME}`, 'set aside before');
      expect(await actions().setAside?.()).toBe('set-aside');
      const text = (name: string) =>
        new TextDecoder().decode(fs.files.get(`${ROOT}/_app/journal-danneggiati/${name}`));
      expect(text(NAME)).toBe('set aside before');
      expect(text(NAME.replace('.json', '.2.json'))).toBe('damaged now');
      expect(fs.files.has(`${ROOT}/_app/journal/${NAME}`)).toBe(false);
      expect(await assessFolder(store)).toEqual([]);
    });

    it('works at the next press after a rename that failed once (a file held for a moment)', async () => {
      fs.put(`${ROOT}/_app/journal/${NAME}`, '');
      const rename = fs.rename.bind(fs);
      let fail = true;
      fs.rename = (from, to) => {
        if (!fail) return rename(from, to);
        fail = false;
        return Promise.reject(new Error('os error 32'));
      };
      expect(await actions().setAside?.()).toBe('not-moved');
      // The name was taken by the try that failed: the file is still in the journal, and offered.
      expect(fs.files.has(`${ROOT}/_app/journal/${NAME}`)).toBe(true);
      expect(await assessFolder(store)).toEqual([
        { code: 'damaged-journal', paths: [`_app/journal/${NAME}`], canSetAside: true },
      ]);
      expect(await actions().setAside?.()).toBe('set-aside');
      expect(fs.files.has(`${ROOT}/_app/journal/${NAME}`)).toBe(false);
      expect(
        fs.files.has(`${ROOT}/_app/journal-danneggiati/${NAME.replace('.json', '.2.json')}`),
      ).toBe(true);
      expect(await assessFolder(store)).toEqual([]);
    });

    it('is not offered without a way to move files', () => {
      const plain = folderActions(store, {
        clock: () => NOW,
        newId: () => 'x',
        recheck: () => undefined,
      });
      expect(plain.setAside).toBeUndefined();
    });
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
