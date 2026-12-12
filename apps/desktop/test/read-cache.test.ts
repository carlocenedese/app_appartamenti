import { describe, expect, it, vi } from 'vitest';
import { readOnce } from '../src/read-cache';
import { openTrialFolder } from '../src/trial-folder';
import { loadHomeData } from '../src/home-data';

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
