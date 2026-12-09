/**
 * The files of each apartment (plan 85, R-G28): Robin's own folder of the apartment and the
 * folders of the rents and of the bills chosen for it. A plain read of names: nothing is opened
 * or written. Names ending in `_archivio` are left out, as everywhere Robin looks (8 Dec 2026).
 */
import { apartmentFolder } from './accounts';
import { ApartmentSchema, ModuleTemplateSchema } from './model';
import { isArchived } from './modules';
import { loadAll } from './store/load';
import type { Store } from './store/store';
import { compareText } from './text';

/** A store that also names the folders inside a folder (the app's, and `FsStore`). */
export type FolderListingStore = Store & { listFolders(dir: string): Promise<string[]> };

export interface ApartmentFile {
  apartmentId: string;
  /** Relative to the folder of the group. */
  path: string;
  name: string;
  /** Which of the apartment's folders holds it. */
  folder: 'own' | 'rent' | 'bills';
}

// shortcut: four folders down, 300 folders and 2000 files per apartment at most; the walk stops
// there. Raise them if an apartment ever holds more.
export const APARTMENT_FILE_LIMITS = { depth: 4, folders: 300, files: 2000 } as const;

// A folder is archived by its whole name (`08.Vecchie_archivio`): it has no extension to drop.
const archivedFolder = (name: string): boolean => /_archivio(?: \(\d+\))?$/i.test(name);
const hiddenFile = (name: string): boolean => name.startsWith('.') || isArchived(name);
const hiddenFolder = (name: string): boolean =>
  name.startsWith('.') || name === '_app' || archivedFolder(name);

/**
 * The files of the live apartments, by apartment and path. A folder named by two of them (or
 * twice by one) is read once; a file is listed once per apartment, under the first of its
 * folders in the order own, rent, bills. Missing folders give nothing. The walk of an apartment
 * stops at `limits` (folders read, files found), and goes `limits.depth` folders down.
 */
export async function listApartmentFiles(
  store: FolderListingStore,
  limits: { depth: number; folders: number; files: number } = APARTMENT_FILE_LIMITS,
): Promise<ApartmentFile[]> {
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const templates = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records;
  const filesIn = new Map<string, Promise<string[]>>();
  const foldersIn = new Map<string, Promise<string[]>>();
  const once = (
    cache: Map<string, Promise<string[]>>,
    dir: string,
    read: () => Promise<string[]>,
  ) => {
    let found = cache.get(dir);
    if (found === undefined) {
      found = read();
      cache.set(dir, found);
    }
    return found;
  };
  const out: ApartmentFile[] = [];
  for (const apartment of [...apartments].sort((a, b) => compareText(a.id, b.id))) {
    const template = templates.find((t) => t.id === apartment.id);
    const roots: [ApartmentFile['folder'], string | undefined][] = [
      ['own', apartmentFolder(apartment.name)],
      ['rent', template?.rentFolder],
      ['bills', template?.billsFolder],
    ];
    const seen = new Set<string>();
    let folders = 0;
    const full = (): boolean => seen.size >= limits.files || folders >= limits.folders;
    for (const [folder, root] of roots) {
      if (root === undefined) continue;
      const queue: [string, number][] = [[root, 0]];
      for (let next = queue.shift(); next !== undefined && !full(); next = queue.shift()) {
        const [dir, depth] = next;
        folders += 1;
        const files = (await once(filesIn, dir, () => store.list(dir))).filter(
          (n) => !hiddenFile(n),
        );
        for (const name of files) {
          const path = `${dir}/${name}`;
          if (seen.has(path)) continue;
          if (seen.size >= limits.files) break;
          seen.add(path);
          out.push({ apartmentId: apartment.id, path, name, folder });
        }
        if (depth >= limits.depth || full()) continue;
        for (const sub of await once(foldersIn, dir, () => store.listFolders(dir))) {
          if (!hiddenFolder(sub)) queue.push([`${dir}/${sub}`, depth + 1]);
        }
      }
    }
  }
  return out.sort(
    (a, b) => compareText(a.apartmentId, b.apartmentId) || compareText(a.path, b.path),
  );
}
