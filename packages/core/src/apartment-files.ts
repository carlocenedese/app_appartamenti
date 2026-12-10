/**
 * The files of each apartment (plan 85, R-G28): Robin's own folder of the apartment only (plan 94:
 * never a folder of the owners). A plain read of names: nothing is opened or written. Names ending
 * in `_archivio` are left out, as everywhere Robin looks (8 Dec 2026).
 */
import { apartmentFolder } from './accounts';
import { ApartmentSchema } from './model';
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
 * The files of the live apartments, by apartment and path. Missing folders give nothing. The walk
 * of an apartment stops at `limits` (folders read, files found), and goes `limits.depth` folders
 * down.
 */
export async function listApartmentFiles(
  store: FolderListingStore,
  limits: { depth: number; folders: number; files: number } = APARTMENT_FILE_LIMITS,
): Promise<ApartmentFile[]> {
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const out: ApartmentFile[] = [];
  for (const apartment of [...apartments].sort((a, b) => compareText(a.id, b.id))) {
    let files = 0;
    let folders = 0;
    const full = (): boolean => files >= limits.files || folders >= limits.folders;
    const queue: [string, number][] = [[apartmentFolder(apartment.name), 0]];
    for (let next = queue.shift(); next !== undefined && !full(); next = queue.shift()) {
      const [dir, depth] = next;
      folders += 1;
      for (const name of (await store.list(dir)).filter((n) => !hiddenFile(n))) {
        if (files >= limits.files) break;
        files += 1;
        out.push({ apartmentId: apartment.id, path: `${dir}/${name}`, name });
      }
      if (depth >= limits.depth || full()) continue;
      for (const sub of await store.listFolders(dir)) {
        if (!hiddenFolder(sub)) queue.push([`${dir}/${sub}`, depth + 1]);
      }
    }
  }
  return out.sort(
    (a, b) => compareText(a.apartmentId, b.apartmentId) || compareText(a.path, b.path),
  );
}
