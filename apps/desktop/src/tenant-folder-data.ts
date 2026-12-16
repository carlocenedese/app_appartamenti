/**
 * The folder of a stay (plan 73, R494): `<Appartamento>/Contratti/<annualità>/Inquilini/
 * <Inquilino>` (plan 94: always in Robin's own folder of the apartment), made on the disk and
 * remembered in a `tenantFolder` record, so a renamed tenant keeps it. Making a folder is not in the
 * journal and Robin never deletes: an undo leaves the empty folder. A folder remembered in a folder
 * of the owners before plan 94 is never read or written again (`inApartmentFolder`).
 */
import {
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  TenantFolderSchema,
  TenantSchema,
  inApartmentFolder,
  isArchived,
  isFileAccessError,
  leaseYearPath,
  loadAll,
  moduleFileOf,
  tenantFolderPath,
} from '@bollette/core';
import type {
  Apartment,
  ISODate,
  ModuleKind,
  Store,
  Tenancy,
  TenantFolder,
  YearMonth,
} from '@bollette/core';
import {
  DEPOSIT_KINDS,
  depositLine,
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
const OUT_OF_REACH =
  'Robin non può scrivere nella cartella: controlla che Dropbox sia raggiungibile.';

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

/** The live apartments by id, for `inApartmentFolder`. */
async function apartmentsById(store: Store): Promise<Map<string, Apartment>> {
  return new Map(
    (await loadAll(store, 'apartment', ApartmentSchema)).records.map((a) => [a.id, a] as const),
  );
}

/**
 * Makes the folder of the live stay `tenancyId` and remembers it; a folder already remembered is
 * made again if it is not on the disk. A name another tenant's folder already has gets `-2`, `-3`.
 * Plan 94: one remembered in a folder of the owners is left there and a new one is made.
 */
export async function ensureTenantFolder(
  io: SettlementIo,
  tenancyId: string,
): Promise<ActionOutcome & { path?: string }> {
  const { store } = io;
  const tenancies = new Map(
    (await loadAll(store, 'tenancy', TenancySchema)).records.map((t) => [t.id, t] as const),
  );
  const stay = tenancies.get(tenancyId);
  const apartment = stay && (await apartmentsById(store)).get(stay.apartmentId);
  if (stay === undefined || apartment === undefined) {
    return { ok: false, text: 'Questa presenza non c’è più: ricarica la pagina.' };
  }
  const folders = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records;
  let path = folders.find((f) => f.id === tenancyId)?.path;
  if (path === undefined || !inApartmentFolder(apartment, path)) {
    const tenant = (await loadAll(store, 'tenant', TenantSchema)).records.find(
      (t) => t.id === stay.tenantId,
    );
    if (tenant === undefined) {
      return { ok: false, text: 'Questa presenza non c’è più: ricarica la pagina.' };
    }
    const base = tenantFolderPath(apartment, stay, tenant);
    if (base === undefined) return { ok: false, text: NO_NAME };
    // Another person with a name that gives the same folder: a number after it.
    const taken = (candidate: string): boolean =>
      folders.some(
        (f) =>
          f.path.toLocaleLowerCase('it') === candidate.toLocaleLowerCase('it') &&
          tenancies.get(f.id)?.tenantId !== stay.tenantId,
      );
    path = base;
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
 * each stay of the apartment, in course or to come, that has none yet in the apartment folder
 * (one remembered in the owners' folders before plan 94 counts as none). Never fails the write it
 * follows: what could not be made is said, and the page offers the button.
 */
export async function ensureNewFolders(
  io: SettlementIo,
  apartmentId: string,
  month: YearMonth,
): Promise<string | undefined> {
  try {
    const apartment = (await apartmentsById(io.store)).get(apartmentId);
    // A folder remembered in the owners' folders counts as none: a new one is made (review M5).
    const have = new Set(
      (await loadAll(io.store, 'tenantFolder', TenantFolderSchema)).records
        .filter((f) => apartment !== undefined && inApartmentFolder(apartment, f.path))
        .map((f) => f.id),
    );
    const stays = (await loadAll(io.store, 'tenancy', TenancySchema)).records.filter(
      (t) => t.apartmentId === apartmentId && !have.has(t.id) && current(t, month),
    );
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
  /** Absent: Robin has not made it yet (or, plan 94, it is in a folder of the owners). */
  path?: string;
  /** Plan 94: the folder remembered before in a folder of the owners, never read again. */
  ownersPath?: string;
  /** Part of a takeover: the form is «Subentro e cauzione». */
  takeover: boolean;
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
  const apartment = (await apartmentsById(store)).get(apartmentId);
  if (stay === undefined || apartment === undefined) return undefined;
  const record = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records.find(
    (f) => f.id === stay.id,
  );
  const takeover = (await loadAll(store, 'contract', ContractSchema)).records.some((c) =>
    (c.takeovers ?? []).some((t) => t.inTenancyId === stay.id),
  );
  if (record === undefined) return { tenancyId: stay.id, takeover, forms: [] };
  if (!inApartmentFolder(apartment, record.path)) {
    return { tenancyId: stay.id, ownersPath: record.path, takeover, forms: [] };
  }
  const names = await namesOnDisk(store, record.path);
  return {
    tenancyId: stay.id,
    path: record.path,
    takeover,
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
  const apartments = await apartmentsById(store);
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
    const apartment = apartments.get(stay.apartmentId);
    // Plan 94: a folder in a folder of the owners counts as none.
    if (record === undefined || apartment === undefined) continue;
    if (!inApartmentFolder(apartment, record.path)) continue;
    // A folder out of reach shows as empty: no warning from it (plan 76), the page says it.
    out.push({ stay, record, names: await store.list(record.path).catch(() => []) });
  }
  return out;
}

/**
 * The stays in course in `month` with a form that asks for a signature and has no signed copy
 * (plan 75, R497; per form since plan 76): nobody ticked «Firmato ricevuto» and no signed PDF is
 * in the folder. A stay without a folder of its own (none yet, or one of plan 94 left in the
 * owners' folders) is not counted.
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
  /** A contract file in `<Appartamento>/Contratti/<anno>/Contratto`; absent: not known (unreadable). */
  contractFile?: boolean;
}

/**
 * R548: the deposit form of the stay is there and signed (its signed file, or «Firmato ricevuto»):
 * the documents of the deposit are in order. Never when the folder is not known. The rule of the
 * deposit sign in «Affitti» and in «Inquilini».
 */
export function depositPapers(docs: StayDocuments | undefined): boolean {
  const form = docs === undefined ? undefined : depositLine(docs.forms);
  return form?.signedFile !== undefined || form?.signedOn !== undefined;
}

/**
 * The documents of each live stay of `stays` that has a folder Robin can read, by stay id. Read
 * only. A stay without a folder (plan 94: or with one in a folder of the owners), or with one that
 * cannot be read, is left out: nothing is said of it (R497, R499).
 */
export async function stayDocuments(
  store: Store,
  apartment: Pick<Apartment, 'id' | 'name' | 'annualitaStart'>,
  stays: readonly Tenancy[],
): Promise<Map<string, StayDocuments>> {
  const records = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records;
  const years = new Map<string, Promise<boolean | undefined>>();
  const contractIn = (dir: string): Promise<boolean | undefined> => {
    const found =
      years.get(dir) ??
      store.list(`${dir}/Contratto`).then(
        // A folder not there lists empty: no contract yet.
        (names) => names.some((n) => !isArchived(n) && moduleFileOf(n)?.kind === 'contratto'),
        () => undefined,
      );
    years.set(dir, found);
    return found;
  };
  const out = new Map<string, StayDocuments>();
  for (const stay of stays) {
    const record = records.find((r) => r.id === stay.id);
    if (record === undefined || stay.deleted === true) continue;
    if (!inApartmentFolder(apartment, record.path)) continue;
    // A folder not there or not readable says nothing (R499).
    const names =
      'listFolders' in store
        ? await namesOnDisk(store as SettlementIo['store'], record.path)
        : await store.list(record.path).catch(() => undefined);
    if (names === undefined) continue;
    const contractFile = await contractIn(leaseYearPath(apartment, stay.from));
    out.set(stay.id, {
      forms: formLines(names, record),
      ...(contractFile === undefined ? {} : { contractFile }),
    });
  }
  return out;
}
