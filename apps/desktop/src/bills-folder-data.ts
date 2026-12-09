/**
 * «Cartella delle bollette» (plan 78): where the owners keep the bills of an apartment, chosen
 * once like the folder of the rents (plan 74) and changed later.
 */
import {
  ApartmentSchema,
  ContractSchema,
  ModuleTemplateSchema,
  annualitaFolder,
  annualitaFolders,
  apartmentFolder,
  assertSafeRelPath,
  billFilingDate,
  excelFileName,
  excelFilePath,
  freeFilePath,
  holdsFile,
  isoDate,
  lastDayOfMonth,
  loadAll,
  saveBillsFolder,
  settlementPeriods,
  typeFolderFor,
  yearFolderFor,
} from '@bollette/core';
import type {
  Apartment,
  BillCorrections,
  BillFiling,
  ExtractionResult,
  ISODate,
  Store,
  YearMonth,
} from '@bollette/core';
import type { InboxStore } from './inbox';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import type { TauriStore } from './tauri-store';
import { chooseFolder, folderChoices, folderThere } from './tenant-folder-data';

/** The store of the app or of the reading of the inbox: both list folders. */
export type FolderStore = Store & Pick<TauriStore, 'listFolders'>;

/**
 * The folders that may hold the bills: «bollett» in the name, never Robin's own `Bollette` of an
 * apartment (nor anything under it).
 */
export async function billsFolderChoices(store: FolderStore): Promise<string[]> {
  const own = (
    await loadAll(store, 'apartment', ApartmentSchema).catch(() => undefined)
  )?.records.map((a) => `${apartmentFolder(a.name)}/Bollette`);
  return (await folderChoices(store, /bollett/i)).filter(
    (c) => !own?.some((o) => c === o || c.startsWith(`${o}/`)),
  );
}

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
  return [...new Set(bills?.there === true ? [`${bills.path}/Da_smistare`, own] : [own])];
}

/** The Da_smistare «Apri la cartella» opens (plan 79): the first of `inboxFolders` on the disk. */
export async function inboxToOpen(
  store: InboxStore,
  apartment: Pick<Apartment, 'id' | 'name'>,
): Promise<string | undefined> {
  for (const path of await inboxFolders(store, apartment)) {
    if (await folderThere(store, path)) return path;
  }
  return undefined;
}

/**
 * Where a bill read from `inbox` is filed in the bills folder: its year folder (by name, else
 * `AAAA-AAAA`, made by the move) and the type folder inside it when there is exactly one (never
 * made). `undefined` without a bills folder on the disk or for a TARI notice. Plan 88: `copies`,
 * the year folders of the other lease years its consumption period touches.
 */
export async function billFiling(
  store: InboxStore,
  apartment: Pick<Apartment, 'id' | 'annualitaStart'>,
  inbox: string,
  reading: ExtractionResult,
  corrections?: BillCorrections,
  /** The bills folder already looked up by the caller, not read again. */
  known?: { bills: BillsFolder | undefined },
): Promise<(BillFiling & { copies: string[]; skipped: string[] }) | undefined> {
  const when = billFilingDate(reading, corrections);
  if (when === undefined) return undefined;
  const place = await billPlace(store, apartment, when, known);
  return place === undefined ? undefined : { ...place, inbox };
}

/**
 * Plan 87: the folder and the year and type folders of a bill in the bills folder, as
 * `billFiling`; `undefined` without a bills folder on disk. Plan 88 (answer 2 of user1): the lease
 * years of its consumption period `when.period`, else of `when.date` (issue, else end of the
 * period); `dir` is the most recent, `copies` the others, oldest first.
 */
export async function billPlace(
  store: FolderStore,
  apartment: Pick<Apartment, 'id' | 'annualitaStart'>,
  when: { date: ISODate; category: string; period?: { start: ISODate; end: ISODate } },
  known?: { bills: BillsFolder | undefined },
): Promise<(Omit<BillFiling, 'inbox'> & { copies: string[]; skipped: string[] }) | undefined> {
  const bills = known === undefined ? await billsFolderOf(store, apartment.id) : known.bills;
  if (bills?.there !== true) return undefined;
  const years =
    when.period === undefined
      ? [annualitaFolder(when.date, apartment.annualitaStart)]
      : annualitaFolders(when.period.start, when.period.end, apartment.annualitaStart);
  const names = await usableFolders(store, bills.path);
  // Review I2: a copy only for a lease year a settlement period covers or that has a folder, so
  // a mistyped year never makes a folder for each year in between (Robin never deletes them).
  const covered = years.length > 1 ? await coveredYears(store, apartment) : new Set<string>();
  const dirs: string[] = [];
  const skipped: string[] = [];
  // R1-N1: the latest of them holds the record's PDF, so a mistyped end year makes no far-off
  // folder either; with none of them, the latest year of the bill, as before.
  const usable = (annualita: string) =>
    years.length === 1 || covered.has(annualita) || names.includes(yearFolderFor(names, annualita));
  const anyUsable = years.some(usable);
  for (const [i, annualita] of years.entries()) {
    const year = yearFolderFor(names, annualita);
    if (anyUsable ? !usable(annualita) : i < years.length - 1) {
      skipped.push(annualita);
      continue;
    }
    const type = typeFolderFor(await usableFolders(store, `${bills.path}/${year}`), when.category);
    dirs.push(type === undefined ? year : `${year}/${type}`);
  }
  const unique = [...new Set(dirs)];
  return { folder: bills.path, dir: unique.at(-1) ?? '', copies: unique.slice(0, -1), skipped };
}

/** Review I2: the lease years the settlement periods of the apartment's live contracts cover. */
async function coveredYears(
  store: Store,
  apartment: Pick<Apartment, 'id' | 'annualitaStart'>,
): Promise<Set<string>> {
  const years = new Set<string>();
  for (const contract of (await loadAll(store, 'contract', ContractSchema)).records) {
    if (contract.apartmentId !== apartment.id) continue;
    let periods;
    try {
      periods = settlementPeriods(contract, apartment.annualitaStart);
    } catch {
      // A contract the settlement cannot read covers nothing.
      continue;
    }
    for (const p of periods) {
      const from = isoDate(`${p.from}-01`);
      for (const y of annualitaFolders(from, lastDayOfMonth(p.to), apartment.annualitaStart)) {
        years.add(y);
      }
    }
  }
  return years;
}

/** Review I2: the lease years left without a copy, in words; `''` when none. */
export function skippedYearsText(years: readonly string[]): string {
  if (years.length === 0) return '';
  return years.length === 1
    ? `Nessuna copia nell’annualità ${years.join('')}: nessun periodo di conguaglio la copre e non ha una cartella.`
    : `Nessuna copia nelle annualità ${years.join(', ')}: nessun periodo di conguaglio le copre e non hanno una cartella.`;
}

/**
 * Plan 88 (answer 2 of user1): a copy of the PDF `bytes` of a bill filed at `filePath` in each
 * of `place.copies`, by the same name; never over another file, and never a second copy of the
 * same PDF (`freeFilePath`, by its hash). At the first that cannot be written, its year folder
 * (R1-N2: for the message), and the caller undoes the bill (R505); `undefined` when all are
 * there. Robin never deletes, so the copies already written stay.
 */
export async function writeCopies(
  store: Store & Pick<TauriStore, 'writeNewFile' | 'fileSize'>,
  place: { folder: string; copies: readonly string[] },
  filePath: string,
  bytes: Uint8Array,
  fileHash: string,
): Promise<string | undefined> {
  const name = filePath.split('/').pop() ?? filePath;
  for (const dir of place.copies) {
    // Review M1: the same PDF already in the folder by another name is not copied again. R1-N4:
    // only a PDF of the same size is read (an online-only file of another size is not downloaded).
    const here = `${place.folder}/${dir}`;
    let found = false;
    for (const other of await store.list(here).catch(() => [] as string[])) {
      if (!/\.pdf$/iu.test(other)) continue;
      const size = await store.fileSize(`${here}/${other}`).catch(() => undefined);
      if (size !== bytes.length) continue;
      if (await holdsFile(store, `${here}/${other}`, fileHash)) {
        found = true;
        break;
      }
    }
    if (found) continue;
    // The apartment is only for its own folder, never used with `folder`.
    const free = await freeFilePath(
      store,
      { name: '' },
      { filePath: `${dir}/${name}`, folder: place.folder },
      fileHash,
    );
    const target = `${place.folder}/${free}`;
    const written = await store.writeNewFile(target, bytes).catch(() => 'failed' as const);
    if (written === 'written') continue;
    if (written === 'file-exists' && (await holdsFile(store, target, fileHash))) continue;
    return dir.split('/')[0] ?? dir;
  }
  return undefined;
}

/**
 * Where the tenants' Excel of a period goes (`target`) and where it is looked for (`path`): the
 * year folder of the bills folder first, then the old place. Without a bills folder on the disk,
 * the old place. Makes nothing.
 */
export async function excelPlace(
  store: FolderStore & Pick<TauriStore, 'newFileProblem'>,
  apartment: Pick<Apartment, 'id' | 'name' | 'annualitaStart'>,
  period: { label: string; from: YearMonth },
): Promise<{ path: string; exists: boolean; target: string }> {
  const old = excelFilePath(apartment, period);
  const there = async (path: string) => (await store.newFileProblem(path)) === 'file-exists';
  const bills = await billsFolderOf(store, apartment.id);
  if (bills?.there !== true) return { path: old, exists: await there(old), target: old };
  const year = yearFolderFor(
    await usableFolders(store, bills.path),
    annualitaFolder(isoDate(`${period.from}-01`), apartment.annualitaStart),
  );
  const target = `${bills.path}/${year}/${excelFileName(apartment, period)}`;
  if (await there(target)) return { path: target, exists: true, target };
  if (await there(old)) return { path: old, exists: true, target };
  return { path: target, exists: false, target };
}

/**
 * The folders in `dir` whose names are usable as a path of the group: one fine on the disk but
 * not here (`:`, a trailing space or dot) is never picked, a folder with a usable name is made.
 */
async function usableFolders(store: FolderStore, dir: string): Promise<string[]> {
  return (await store.listFolders(dir)).filter((name) => {
    try {
      assertSafeRelPath(`${dir}/${name}`);
      return true;
    } catch {
      return false;
    }
  });
}
