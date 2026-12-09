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

// shortcut: four folders down and 2000 files per apartment at most, read at each opening of
// «Cerca»; raise them if an apartment ever holds more.
const MAX_DEPTH = 4;
const MAX_FILES = 2000;

const hidden = (name: string): boolean =>
  name.startsWith('.') || name === '_app' || isArchived(name);

/**
 * The files of the live apartments, by apartment and path. A folder named by two of them (or
 * twice by one) is read once; a file is listed once per apartment, under the first of its
 * folders in the order own, rent, bills. Missing folders give nothing.
 */
export async function listApartmentFiles(store: FolderListingStore): Promise<ApartmentFile[]> {
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const templates = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records;
  const read = new Map<string, Promise<{ files: string[]; folders: string[] }>>();
  const folderOf = (dir: string) => {
    let found = read.get(dir);
    if (found === undefined) {
      found = Promise.all([store.list(dir), store.listFolders(dir)]).then(([files, folders]) => ({
        files: files.filter((n) => !hidden(n)),
        folders: folders.filter((n) => !hidden(n)),
      }));
      read.set(dir, found);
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
    for (const [folder, root] of roots) {
      if (root === undefined) continue;
      const queue: [string, number][] = [[root, 0]];
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        const [dir, depth] = next;
        const { files, folders } = await folderOf(dir);
        for (const name of files) {
          const path = `${dir}/${name}`;
          if (seen.has(path) || seen.size >= MAX_FILES) continue;
          seen.add(path);
          out.push({ apartmentId: apartment.id, path, name, folder });
        }
        if (depth < MAX_DEPTH) for (const sub of folders) queue.push([`${dir}/${sub}`, depth + 1]);
      }
    }
  }
  return out.sort(
    (a, b) => compareText(a.apartmentId, b.apartmentId) || compareText(a.path, b.path),
  );
}
