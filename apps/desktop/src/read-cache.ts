import type { Store } from '@bollette/core';

/**
 * The same store, reading each file and each folder once: for one page that loads many kinds of
 * records, where every read inside the app is a call to Tauri (5 Dec 2026: the page of a tenant
 * read 257 files and 111 folders, many of them again and again). A write forgets what was read.
 * Use it for one load only: files changed by someone else meanwhile are not seen.
 */
export function readOnce(store: Store): Store {
  let files = new Map<string, Promise<unknown>>();
  let folders = new Map<string, Promise<string[]>>();
  const once = <T>(cache: Map<string, Promise<T>>, path: string, read: () => Promise<T>) => {
    let found = cache.get(path);
    if (found === undefined) {
      found = read();
      cache.set(path, found);
    }
    return found;
  };
  return {
    // A copy each time: a caller that changes what it got does not change it for the others.
    readJson: async (path) => structuredClone(await once(files, path, () => store.readJson(path))),
    list: async (dir) => [...(await once(folders, dir, () => store.list(dir)))],
    readBytes: (path) => store.readBytes(path),
    writeJsonAtomic: async (path, value) => {
      files = new Map();
      folders = new Map();
      await store.writeJsonAtomic(path, value);
    },
  };
}
