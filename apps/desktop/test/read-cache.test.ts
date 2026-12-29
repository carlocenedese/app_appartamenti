import { describe, expect, it, vi } from 'vitest';
import { readOnce } from '../src/read-cache';
import { openTrialFolder } from '../src/trial-folder';
import { loadHomeData } from '../src/home-data';
import { loadRentData } from '../src/rent-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';
import {
  JOURNAL_DIR,
  UserSchema,
  checkConsistency,
  createUser,
  latestOperationByPath,
  loadAll,
  readJournal,
} from '@bollette/core';

describe('a store that reads each file once (5 Dec 2026)', () => {
  it('reads a file and a folder once, gives copies, and forgets after a write', async () => {
    const { store } = await openTrialFolder();
    await store.writeJsonAtomic('_app/prova/a.json', { n: 1 });
    const read = vi.spyOn(store, 'readJson');
    const list = vi.spyOn(store, 'list');
    const cached = readOnce(store);
    const first = (await cached.readJson('_app/prova/a.json')) as { n: number };
    first.n = 2;
    expect(await cached.readJson('_app/prova/a.json')).toEqual({ n: 1 });
    expect(await cached.list('_app/prova')).toEqual(await cached.list('_app/prova'));
    expect(read).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledTimes(1);
    await cached.writeJsonAtomic('_app/prova/a.json', { n: 3 });
    expect(await cached.readJson('_app/prova/a.json')).toEqual({ n: 3 });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps the other methods of the store, reads folders of folders once, forgets after any other call', async () => {
    const { store } = await openTrialFolder();
    await store.writeJsonAtomic('_app/prova/a/b.json', { n: 1 });
    const folders = vi.spyOn(store, 'listFolders');
    const read = vi.spyOn(store, 'readJson');
    const cached = readOnce(store);
    // A loader that asks whether it has the store of the app still finds it (tenant-folder-data).
    expect('listFolders' in cached).toBe(true);
    expect(await cached.listFolders('_app/prova')).toEqual(['a']);
    expect(await cached.listFolders('_app/prova')).toEqual(['a']);
    expect(folders).toHaveBeenCalledTimes(1);
    expect(await cached.absolutePath('_app/prova/a/b.json')).toBe(
      await store.absolutePath('_app/prova/a/b.json'),
    );
    // A call that only reads keeps what was read.
    await cached.listFolders('_app/prova');
    expect(folders).toHaveBeenCalledTimes(1);
    await cached.readJson('_app/prova/a/b.json');
    await cached.readJson('_app/prova/a/b.json');
    expect(read).toHaveBeenCalledTimes(1);
    // A call that may write (here a new folder) forgets what was read.
    await cached.makeFolder('_app/prova/c');
    expect(await cached.listFolders('_app/prova')).toEqual(['a', 'c']);
    await cached.readJson('_app/prova/a/b.json');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('a page of the Home reads each file once (12 Dec 2026: 368 readings of 34 files)', async () => {
    const { store } = await openTrialFolder();
    const read = vi.spyOn(store, 'readJson');
    await loadHomeData(readOnce(store), { today: '2026-12-12' });
    const paths = read.mock.calls.map(([path]) => path);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.length).toBe(new Set(paths).size);
  });
});

describe('a store read once still refuses a forked record (STORE-2)', () => {
  /** Two computers create the same user record and both operation files reach the first. */
  async function forkedUser(): Promise<TauriStore> {
    const one = new MemoryFs();
    const two = new MemoryFs();
    one.dirs.add('/G');
    two.dirs.add('/G');
    const first = new TauriStore('/G', one);
    const second = new TauriStore('/G', two);
    let n = 0;
    const now = () => '2026-11-13T10:00:00.000Z';
    await createUser(first, { id: 'u-1', name: 'Uno' }, 'u-1', now, () => `a-${String(n++)}`);
    await createUser(second, { id: 'u-1', name: 'Due' }, 'u-1', now, () => `b-${String(n++)}`);
    for (const name of await second.list(JOURNAL_DIR)) {
      one.put(`/G/${JOURNAL_DIR}/${name}`, two.files.get(`/G/${JOURNAL_DIR}/${name}`) ?? '');
    }
    return first;
  }

  it('a load through readOnce refuses the record the base store refuses', async () => {
    const store = await forkedUser();
    expect(await checkConsistency(store)).toEqual([
      { path: '_app/dati/user/u-1.json', reason: 'forked' },
    ]);
    await expect(loadAll(store, 'user', UserSchema)).rejects.toMatchObject({
      name: 'UnreadableRecordsError',
    });
    await expect(loadAll(readOnce(store), 'user', UserSchema)).rejects.toMatchObject({
      name: 'UnreadableRecordsError',
    });
    // And a check made through a page counts for the base store and the other pages too.
    const other = await forkedUser();
    await checkConsistency(readOnce(other));
    await expect(loadAll(readOnce(readOnce(other)), 'user', UserSchema)).rejects.toMatchObject({
      name: 'UnreadableRecordsError',
    });
  });

  it('loadRentData says unreadable through readOnce, as on the base store', async () => {
    const { store } = await openTrialFolder();
    const path = '_app/dati/apartment/demo-1.json';
    const disk = (await store.readJson(path)) as Record<string, unknown> & { rev: number };
    const { operations } = await readJournal(store);
    const profileId = latestOperationByPath(operations).get(path)?.profileId ?? 'u-1';
    // Two computers renamed the apartment from the same rev: two operation files, same rev.
    for (const [id, name] of [
      ['fork-a', 'Nome A'],
      ['fork-b', 'Nome B'],
    ] as const) {
      await store.writeJsonAtomic(`${JOURNAL_DIR}/20261120T100000000Z-${profileId}-${id}.json`, {
        id,
        v: 1,
        at: '2026-11-20T10:00:00.000Z',
        profileId,
        kind: 'apartment.save',
        summary: 'x',
        changes: [{ path, before: disk, after: { ...disk, name, rev: disk.rev + 1 } }],
      });
    }
    await store.writeJsonAtomic(path, { ...disk, name: 'Nome A', rev: disk.rev + 1 });
    expect((await checkConsistency(store)).map((p) => p.reason)).toEqual(['forked']);
    const input = { apartmentId: 'demo-1', today: '2026-11-24' };
    const base = await loadRentData(store, input);
    const page = await loadRentData(readOnce(store), input);
    expect([base.status, page.status]).toEqual(['unreadable', 'unreadable']);
  });
});
