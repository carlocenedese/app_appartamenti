/**
 * «Cartella delle bollette» (plan 78): where the owners keep the bills of an apartment, chosen
 * once like the folder of the rents (plan 74) and changed later.
 */
import {
  ModuleTemplateSchema,
  annualitaFolder,
  apartmentFolder,
  assertSafeRelPath,
  billFilingDate,
  loadAll,
  saveBillsFolder,
  typeFolderFor,
  yearFolderFor,
} from '@bollette/core';
import type {
  Apartment,
  BillCorrections,
  BillFiling,
  ExtractionResult,
  Store,
} from '@bollette/core';
import type { InboxStore } from './inbox';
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

/** A bills folder chosen; `there` is false when it is no longer on the disk. */
export interface BillsFolder {
  path: string;
  there: boolean;
}

/** The bills folder chosen, if any. */
export async function billsFolderOf(
  store: FolderStore,
  apartmentId: string,
): Promise<BillsFolder | undefined> {
  const path = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records.find(
    (t) => t.id === apartmentId,
  )?.billsFolder;
  return path === undefined ? undefined : { path, there: await folderThere(store, path) };
}

/**
 * The Da_smistare folders of an apartment, read in this order: the one in the bills folder when
 * that is on the disk, then always Robin's own. Writes nothing.
 */
export async function inboxFolders(
  store: InboxStore,
  apartment: Pick<Apartment, 'id' | 'name'>,
): Promise<string[]> {
  const bills = await billsFolderOf(store, apartment.id);
  const own = `${apartmentFolder(apartment.name)}/Da_smistare`;
  return bills?.there === true ? [`${bills.path}/Da_smistare`, own] : [own];
}

/**
 * Where a bill read from `inbox` is filed in the bills folder: its year folder (by name, else
 * `AAAA-AAAA`, made by the move) and the type folder inside it when there is exactly one (never
 * made). `undefined` without a bills folder on the disk or for a TARI notice.
 */
export async function billFiling(
  store: InboxStore,
  apartment: Pick<Apartment, 'id' | 'annualitaStart'>,
  inbox: string,
  reading: ExtractionResult,
  corrections?: BillCorrections,
  /** The bills folder already looked up by the caller, not read again. */
  known?: { bills: BillsFolder | undefined },
): Promise<BillFiling | undefined> {
  const when = billFilingDate(reading, corrections);
  if (when === undefined) return undefined;
  const bills = known === undefined ? await billsFolderOf(store, apartment.id) : known.bills;
  if (bills?.there !== true) return undefined;
  // A name fine on the disk but not as a path of the group (`:`, a trailing space or dot) is
  // never picked: the bill goes to a folder made with a usable name instead.
  const usable = async (dir: string) =>
    (await store.listFolders(dir)).filter((name) => {
      try {
        assertSafeRelPath(`${dir}/${name}`);
        return true;
      } catch {
        return false;
      }
    });
  const year = yearFolderFor(
    await usable(bills.path),
    annualitaFolder(when.date, apartment.annualitaStart),
  );
  const type = typeFolderFor(await usable(`${bills.path}/${year}`), when.category);
  return { folder: bills.path, dir: type === undefined ? year : `${year}/${type}`, inbox };
}
