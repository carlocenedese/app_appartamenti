/**
 * Where the bills of an apartment wait and where the tenants' Excel goes. Plan 94 (answer B of
 * user1, 10 Dec 2026): always Robin's own folder of the apartment; the owners' bills folder of
 * plan 78 (`billsFolder`, kept in old data) is never read or written again.
 */
import { apartmentFolder, excelFilePath } from '@bollette/core';
import type { Apartment, YearMonth } from '@bollette/core';
import type { InboxStore } from './inbox';
import type { TauriStore } from './tauri-store';
import { folderThere } from './tenant-folder-data';

/** The Da_smistare of an apartment: `<Appartamento>/Da_smistare`. */
export const inboxFolder = (apartment: Pick<Apartment, 'name'>): string =>
  `${apartmentFolder(apartment.name)}/Da_smistare`;

/** The Da_smistare «Apri la cartella» opens (plan 79), when it is on the disk. Makes nothing. */
export async function inboxToOpen(
  store: Pick<InboxStore, 'listFolders'>,
  apartment: Pick<Apartment, 'name'>,
): Promise<string | undefined> {
  const path = inboxFolder(apartment);
  return (await folderThere(store, path)) ? path : undefined;
}

/** The tenants' Excel of a period, in Robin's own folder of the apartment. Makes nothing. */
export async function excelPlace(
  store: Pick<TauriStore, 'newFileProblem'>,
  apartment: Pick<Apartment, 'name' | 'annualitaStart'>,
  period: { label: string; from: YearMonth },
): Promise<{ path: string; exists: boolean }> {
  const path = excelFilePath(apartment, period);
  return { path, exists: (await store.newFileProblem(path)) === 'file-exists' };
}
