import { describe, expect, it, vi } from 'vitest';
import { readOnce } from '../src/read-cache';
import { openTrialFolder } from '../src/trial-folder';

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
});
