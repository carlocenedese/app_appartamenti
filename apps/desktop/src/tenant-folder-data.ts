/**
 * The folder of a stay (plan 73, R494): `<Appartamento>/<annualità>/Inquilini/<Inquilino>`, made
 * on the disk and remembered in a `tenantFolder` record, so a renamed tenant keeps it. Making a
 * folder is not in the journal and Robin never deletes: an undo leaves the empty folder.
 */
import {
  ApartmentSchema,
  ContractSchema,
  ModuleTemplateSchema,
  TenancySchema,
  TenantFolderSchema,
  TenantSchema,
  isArchived,
  isFileAccessError,
  loadAll,
  leaseYearFolder,
  moduleFileOf,
  personFolder,
  saveRentFolder,
} from '@bollette/core';
import type {
  Apartment,
  FolderWriteResult,
  ISODate,
  ModuleKind,
  Store,
  Tenancy,
  TenantFolder,
  YearMonth,
} from '@bollette/core';
import {
  DEPOSIT_KINDS,
  formLines,
  namesOnDisk,
  saveFolder,
  unknownFiles,
} from './folder-files-data';
import type { FormLine } from './folder-files-data';
import type { ActionOutcome, SettlementIo } from './settlement-data';

const NO_NAME =
  'Il nome dell’inquilino non ha lettere né cifre: Robin non sa come chiamare la cartella.';
const BLOCKED = 'Al posto della cartella c’è un file: spostalo, poi riprova.';
const NO_RENT = 'Scegli prima la cartella degli affitti di questo appartamento.';
const OUT_OF_REACH =
  'Robin non può scrivere nella cartella: controlla che Dropbox sia raggiungibile.';

/** «Inquilini», «01.Inquilini», «01 . inquilini». */
const INQUILINI = /^(\d+\s*\.\s*)?inquilini$/i;
/** The names of the folders that hold the rents: «04.Affitti e contratti», «03.Contratti». */
const RENT = /affitt|contratt/i;

/** Where the owners keep the rents of an apartment (plan 74), if chosen. */
async function rentFolderOf(store: Store, apartmentId: string): Promise<string | undefined> {
  return (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records.find(
    (t) => t.id === apartmentId,
  )?.rentFolder;
}

/** The one folder in `dir` that passes `test`; none, or two (a guess), give `undefined`. */
async function onlyFolder(
  store: SettlementIo['store'],
  dir: string,
  test: (name: string) => boolean,
): Promise<string | undefined> {
  const found = (await store.listFolders(dir).catch(() => [])).filter(test);
  return found.length === 1 ? found[0] : undefined;
}

/**
 * The folders of the group whose name passes `test` (plans 74 and 78): at the top or one level
 * down. Robin's own `_app` and hidden folders are left out.
 */
export async function folderChoices(
  store: Pick<SettlementIo['store'], 'listFolders'>,
  test: RegExp,
): Promise<string[]> {
  const out: string[] = [];
  for (const top of await store.listFolders('').catch(() => [])) {
    if (top.startsWith('_') || top.startsWith('.')) continue;
    if (test.test(top)) out.push(top);
    for (const sub of await store.listFolders(top).catch(() => [])) {
      if (test.test(sub)) out.push(`${top}/${sub}`);
    }
  }
  return out;
}

/** The folders that may hold the rents (plan 74): «affitt» or «contratt» in the name. */
export const rentFolderChoices = (store: SettlementIo['store']): Promise<string[]> =>
  folderChoices(store, RENT);

/** `path` is a folder on the disk; a reading that fails counts as not there. */
export const folderThere = (
  store: Pick<SettlementIo['store'], 'listFolders'>,
  path: string,
): Promise<boolean> => {
  const cut = path.lastIndexOf('/');
  return store
    .listFolders(cut < 0 ? '' : path.slice(0, cut))
    .then((names) => names.includes(path.slice(cut + 1).normalize('NFC')))
    .catch(() => false);
};

/** Remembers a folder of the group with `save`, if it is there; `label` names it on success. */
export async function chooseFolder(
  { store }: SettlementIo,
  path: string,
  save: () => Promise<FolderWriteResult>,
  label: string,
): Promise<ActionOutcome> {
  if (path !== '' && !(await folderThere(store, path))) {
    return { ok: false, text: 'Questa cartella non c’è: scegline una che esiste nel gruppo.' };
  }
  const saved = await save();
  if (saved.status === 'refused') {
    return {
      ok: false,
      text:
        saved.reason === 'bad-path'
          ? 'Questa cartella non si può usare: scegline una dentro la cartella del gruppo.'
          : 'La cartella va controllata: per ora non si può scrivere.',
    };
  }
  return { ok: true, text: `${label}: ${path}.` };
}

/** Remembers where the owners keep the rents of the apartment (plan 74). */
export function chooseRentFolder(
  io: SettlementIo,
  apartmentId: string,
  path: string,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  return chooseFolder(
    io,
    path,
    () => saveRentFolder(store, { apartmentId, path }, profileId, clock, newId),
    'Cartella degli affitti',
  );
}

/**
 * Makes the folder of the live stay `tenancyId` and remembers it; a folder already remembered is
 * made again if it is not on the disk. A name another tenant's folder already has gets `-2`, `-3`.
 */
export async function ensureTenantFolder(
  io: SettlementIo,
  tenancyId: string,
): Promise<ActionOutcome & { path?: string }> {
  const { store } = io;
  const stay = (await loadAll(store, 'tenancy', TenancySchema)).records.find(
    (t) => t.id === tenancyId,
  );
  if (stay === undefined)
    return { ok: false, text: 'Questa presenza non c’è più: ricarica la pagina.' };
  const folders = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records;
  let path = folders.find((f) => f.id === tenancyId)?.path;
  if (path === undefined) {
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === stay.apartmentId,
    );
    const tenant = (await loadAll(store, 'tenant', TenantSchema)).records.find(
      (t) => t.id === stay.tenantId,
    );
    if (apartment === undefined || tenant === undefined) {
      return { ok: false, text: 'Questa presenza non c’è più: ricarica la pagina.' };
    }
    const rent = await rentFolderOf(store, stay.apartmentId);
    if (rent === undefined) return { ok: false, text: NO_RENT };
    const person = personFolder(tenant.name);
    if (person === '') return { ok: false, text: NO_NAME };
    const tenancies = new Map(
      (await loadAll(store, 'tenancy', TenancySchema)).records.map((t) => [t.id, t] as const),
    );
    // Another person with a name that gives the same folder: a number after it.
    const taken = (candidate: string): boolean =>
      folders.some(
        (f) =>
          f.path.toLocaleLowerCase('it') === candidate.toLocaleLowerCase('it') &&
          tenancies.get(f.id)?.tenantId !== stay.tenantId,
      );
    // The owners' folders already there: «01.Inquilini», «<Nome Cognome>_new».
    const year = `${rent}/${leaseYearFolder(apartment, stay.from)}`;
    const people = `${year}/${(await onlyFolder(store, year, (n) => INQUILINI.test(n))) ?? 'Inquilini'}`;
    const key = person.toLocaleLowerCase('it');
    const own = await onlyFolder(store, people, (n) => {
      const name = n.toLocaleLowerCase('it');
      // «<Nome>», «<Nome>_new», «<Nome> (2025)»: a space and another word is another person.
      return name.startsWith(key) && /^($|[_\-.(]| \()/.test(name.slice(key.length));
    });
    const base = `${people}/${person}`;
    path = own !== undefined && !taken(`${people}/${own}`) ? `${people}/${own}` : base;
    for (let n = 2; taken(path); n += 1) path = `${base}-${String(n)}`;
  }
  let made;
  try {
    made = await store.makeFolder(path);
  } catch (error) {
    if (isFileAccessError(error)) return { ok: false, text: OUT_OF_REACH };
    throw error;
  }
  if (made === 'bad-default-folder') return { ok: false, text: BLOCKED };
  // The names already there are remembered in the same operation (plan 76): only a file that
  // comes later is flagged, and no write of its own holds back «Annulla» of this one.
  const folderPath = path;
  const saved = await saveFolder(io, tenancyId, () => ({ path: folderPath }));
  if (saved.status === 'refused') {
    return { ok: false, text: 'La cartella va controllata: per ora non si può scrivere.' };
  }
  return { ok: true, text: `Cartella pronta: ${path}.`, path };
}

/** A stay in course or to come on `month`: the ones that get a folder after a write. */
const current = (t: Tenancy, month: YearMonth): boolean => t.to === undefined || t.to >= month;

/**
 * After a write that adds stays («Aggiungi inquilino», a new apartment, a takeover): the folder of
 * each stay of the apartment, in course or to come, that has none yet. Never fails the write it
 * follows: what could not be made is said, and the page offers the button.
 */
export async function ensureNewFolders(
  io: SettlementIo,
  apartmentId: string,
  month: YearMonth,
): Promise<string | undefined> {
  try {
    const have = new Set(
      (await loadAll(io.store, 'tenantFolder', TenantFolderSchema)).records.map((f) => f.id),
    );
    const stays = (await loadAll(io.store, 'tenancy', TenancySchema)).records.filter(
      (t) => t.apartmentId === apartmentId && !have.has(t.id) && current(t, month),
    );
    if (stays.length > 0 && (await rentFolderOf(io.store, apartmentId)) === undefined) {
      return 'Le cartelle degli inquilini non sono state create: scegli la cartella degli affitti dalla scheda di un inquilino.';
    }
    let failed = 0;
    for (const stay of stays) if (!(await ensureTenantFolder(io, stay.id)).ok) failed += 1;
    return failed === 0
      ? undefined
      : `${String(failed)} ${failed === 1 ? 'cartella non è stata creata' : 'cartelle non sono state create'}: creale dalla scheda dell’inquilino.`;
  } catch {
    return 'Le cartelle degli inquilini non sono state create: creale dalla scheda dell’inquilino.';
  }
}

/** The folder of the latest stay of a tenant in an apartment, for its page. */
export interface StayFolder {
  tenancyId: string;
  /** Absent: Robin has not made it yet. */
  path?: string;
  /** Part of a takeover: the form is «Subentro e cauzione». */
  takeover: boolean;
  /** Where the owners keep the rents of the apartment (plan 74); absent: to choose. */
  rentFolder?: string;
  /** The latest form of each kind in the folder, with its signed copy (plan 76). */
  forms: FormLine[];
  /** The folder is not on the disk or cannot be read now: its forms are unknown (plan 76). */
  unreachable?: true;
}

export async function stayFolder(
  store: SettlementIo['store'],
  apartmentId: string,
  tenantId: string,
): Promise<StayFolder | undefined> {
  const stay = (await loadAll(store, 'tenancy', TenancySchema)).records
    .filter((t) => t.apartmentId === apartmentId && t.tenantId === tenantId)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
    .at(-1);
  if (stay === undefined) return undefined;
  const record = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records.find(
    (f) => f.id === stay.id,
  );
  const takeover = (await loadAll(store, 'contract', ContractSchema)).records.some((c) =>
    (c.takeovers ?? []).some((t) => t.inTenancyId === stay.id),
  );
  const rentFolder = await rentFolderOf(store, apartmentId);
  const rent = rentFolder === undefined ? {} : { rentFolder };
  if (record === undefined) return { tenancyId: stay.id, takeover, ...rent, forms: [] };
  const names = await namesOnDisk(store, record.path);
  return {
    tenancyId: stay.id,
    path: record.path,
    takeover,
    ...rent,
    forms: names === undefined ? [] : formLines(names, record),
    ...(names === undefined ? { unreachable: true as const } : {}),
  };
}

/** The live stays in course in `month` that have a folder, with its record and the names in it. */
async function foldersInCourse(
  store: Store,
  month: YearMonth,
  apartmentId?: string,
): Promise<{ stay: Tenancy; record: TenantFolder; names: string[] }[]> {
  const folders = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records;
  const stays = (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
    (t) =>
      t.deleted !== true &&
      (apartmentId === undefined || t.apartmentId === apartmentId) &&
      t.from <= month &&
      (t.to === undefined || t.to >= month),
  );
  const out = [];
  for (const stay of stays) {
    const record = folders.find((f) => f.id === stay.id && f.deleted !== true);
    if (record === undefined) continue;
    // A folder out of reach shows as empty: no warning from it (plan 76), the page says it.
    out.push({ stay, record, names: await store.list(record.path).catch(() => []) });
  }
  return out;
}

/**
 * The stays in course in `month` with a form that asks for a signature and has no signed copy
 * (plan 75, R497; per form since plan 76): nobody ticked «Firmato ricevuto» and no signed PDF is
 * in the folder. A stay without a folder is not counted: before the rent folder is chosen, every
 * stay would be.
 */
export async function unsignedStays(
  store: Store,
  month: YearMonth,
  apartmentId?: string,
): Promise<Tenancy[]> {
  return (await foldersInCourse(store, month, apartmentId))
    .filter(({ record, names }) =>
      formLines(names, record).some(
        (f) => f.needsSignature && f.signedFile === undefined && f.signedOn === undefined,
      ),
    )
    .map(({ stay }) => stay);
}

/** The files to put in order of each stay in course, by name only: nothing is written (plan 76). */
export async function stayFilesToFix(
  store: Store,
  month: YearMonth,
): Promise<{ stay: Tenancy; count: number }[]> {
  return (await foldersInCourse(store, month))
    .map(({ stay, record, names }) => ({ stay, count: unknownFiles(names, record).length }))
    .filter((s) => s.count > 0);
}

/** «Firmato ricevuto» of one form ticked on `on`, or taken away with `null` (plan 73b, R495). */
export async function markSigned(
  io: SettlementIo,
  tenancyId: string,
  kind: ModuleKind,
  on: ISODate | null,
): Promise<ActionOutcome> {
  const saved = await saveFolder(io, tenancyId, () => ({
    signed: { kind, on },
    // The tick of before plan 76 counts for the deposit forms: unticking takes it away too.
    ...(on === null && DEPOSIT_KINDS.includes(kind) ? { signedOn: null } : {}),
  }));
  if (saved.status === 'refused') {
    return { ok: false, text: 'La cartella va controllata: per ora non si può scrivere.' };
  }
  return {
    ok: true,
    text: on === null ? 'Tolto: modulo firmato ricevuto.' : 'Segnato: modulo firmato ricevuto.',
  };
}

/** What the folders say of a stay (plan 82, #15): its forms, and the contract of its year. */
export interface StayDocuments {
  forms: FormLine[];
  /** A contract file in `<anno>/Contratto` of the rent folder; absent: not known (no rent folder, unreadable). */
  contractFile?: boolean;
}

/**
 * The documents of each live stay of `stays` that has a folder Robin can read, by stay id. Read
 * only. A stay without a folder, or with one that cannot be read, is left out: nothing is said of it
 * (R497, R499).
 */
export async function stayDocuments(
  store: Store,
  apartment: Pick<Apartment, 'id' | 'annualitaStart'>,
  stays: readonly Tenancy[],
): Promise<Map<string, StayDocuments>> {
  const records = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records;
  const rent = await rentFolderOf(store, apartment.id);
  const years = new Map<string, Promise<boolean | undefined>>();
  const contractIn = (year: string): Promise<boolean | undefined> => {
    const dir = `${rent ?? ''}/${year}`;
    const found =
      years.get(year) ??
      store.list(`${dir}/Contratto`).then(
        // A folder not there lists empty: no contract yet.
        (names) => names.some((n) => !isArchived(n) && moduleFileOf(n)?.kind === 'contratto'),
        () => undefined,
      );
    years.set(year, found);
    return found;
  };
  const out = new Map<string, StayDocuments>();
  for (const stay of stays) {
    const record = records.find((r) => r.id === stay.id);
    if (record === undefined || stay.deleted === true) continue;
    // A folder not there or not readable says nothing (R499).
    const names =
      'listFolders' in store
        ? await namesOnDisk(store as SettlementIo['store'], record.path)
        : await store.list(record.path).catch(() => undefined);
    if (names === undefined) continue;
    const contractFile =
      rent === undefined ? undefined : await contractIn(leaseYearFolder(apartment, stay.from));
    out.set(stay.id, {
      forms: formLines(names, record),
      ...(contractFile === undefined ? {} : { contractFile }),
    });
  }
  return out;
}
