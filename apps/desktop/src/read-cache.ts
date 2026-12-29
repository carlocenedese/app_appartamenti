import type { Store } from '@bollette/core';

/** The key the core asks a wrapper for the store it wraps (`forkKey` in core's store/load.ts). */
const UNDERLYING_STORE = Symbol.for('bollette.underlying-store');

/** Methods of the app's store that only read: they pass through without forgetting the cache. */
const READ_ONLY = new Set<PropertyKey>([
  'readBytes',
  'fileSize',
  'absolutePath',
  'relativePath',
  'newFileProblem',
]);

/**
 * The same store, reading each file and each folder once: for one page that loads many kinds of
 * records, where every read inside the app is a call to Tauri (5 Dec 2026: the page of a tenant
 * read 257 files and 111 folders, many of them again and again; 12 Dec 2026: the Home read 34
 * files 368 times, about a second in the app). The other methods of the store are kept; any call
 * that may write forgets what was read. Use it for one load only: files changed by someone else
 * meanwhile are not seen.
 */
export function readOnce<S extends Store>(store: S): S {
  let files = new Map<string, Promise<unknown>>();
  let folders = new Map<string, Promise<string[]>>();
  let subfolders = new Map<string, Promise<string[]>>();
  const forget = (): void => {
    files = new Map();
    folders = new Map();
    subfolders = new Map();
  };
  const once = <T>(cache: Map<string, Promise<T>>, path: string, read: () => Promise<T>) => {
    let found = cache.get(path);
    if (found === undefined) {
      found = read();
      cache.set(path, found);
    }
    return found;
  };
  const own = store as unknown as Record<PropertyKey, unknown>;
  const cached: Record<PropertyKey, unknown> = {
    // A copy each time: a caller that changes what it got does not change it for the others.
    readJson: async (path: string) =>
      structuredClone(await once(files, path, () => store.readJson(path))),
    list: async (dir: string) => [...(await once(folders, dir, () => store.list(dir)))],
    writeJsonAtomic: async (path: string, value: unknown) => {
      forget();
      try {
        await store.writeJsonAtomic(path, value);
      } finally {
        // A read started during the write may have kept the old content.
        forget();
      }
    },
  };
  if (typeof own.listFolders === 'function') {
    const listFolders = own.listFolders as (dir: string) => Promise<string[]>;
    cached.listFolders = async (dir: string) => [
      ...(await once(subfolders, dir, () => listFolders.call(store, dir))),
    ];
  }
  return new Proxy(store, {
    get(target, key) {
      // The forks checkConsistency saw on the store count here too, and the other way round.
      if (key === UNDERLYING_STORE) return Reflect.get(target, key, target) ?? target;
      if (Object.hasOwn(cached, key)) return cached[key];
      const value: unknown = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      const method = value as (...args: unknown[]) => unknown;
      if (READ_ONLY.has(key)) return method.bind(target);
      return (...args: unknown[]) => {
        forget();
        const result = method.apply(target, args);
        // As for `writeJsonAtomic`: forgotten again once the call is over.
        if (result instanceof Promise) return result.finally(forget);
        forget();
        return result;
      };
    },
  });
}
