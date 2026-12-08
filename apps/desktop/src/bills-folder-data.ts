/**
 * «Cartella delle bollette» (plan 78): where the owners keep the bills of an apartment, chosen
 * once like the folder of the rents (plan 74) and changed later.
 */
import { ModuleTemplateSchema, loadAll, saveBillsFolder } from '@bollette/core';
import type { Store } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import type { TauriStore } from './tauri-store';
import { chooseFolder, folderChoices, folderThere } from './tenant-folder-data';

/** The store of the app or of the reading of the inbox: both list folders. */
export type FolderStore = Store & Pick<TauriStore, 'listFolders'>;

/** The folders that may hold the bills: «bollett» in the name. */
export const billsFolderChoices = (store: FolderStore): Promise<string[]> =>
  folderChoices(store, /bollett/i);

/** Remembers where the owners keep the bills of the apartment. */
export function chooseBillsFolder(
  io: SettlementIo,
  apartmentId: string,
  path: string,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  return chooseFolder(
    io,
    path,
    () => saveBillsFolder(store, { apartmentId, path }, profileId, clock, newId),
    'Cartella delle bollette',
  );
}

/** The bills folder chosen, if any; `there` is false when it is no longer on the disk. */
export async function billsFolderOf(
  store: FolderStore,
  apartmentId: string,
): Promise<{ path: string; there: boolean } | undefined> {
  const path = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records.find(
    (t) => t.id === apartmentId,
  )?.billsFolder;
  return path === undefined ? undefined : { path, there: await folderThere(store, path) };
}
