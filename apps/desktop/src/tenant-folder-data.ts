/**
 * The folder of a stay (plan 73, R494): `<Appartamento>/<annualità>/Inquilini/<Inquilino>`, made
 * on the disk and remembered in a `tenantFolder` record, so a renamed tenant keeps it. Making a
 * folder is not in the journal and Robin never deletes: an undo leaves the empty folder.
 */
import {
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  TenantFolderSchema,
  TenantSchema,
  isFileAccessError,
  loadAll,
  saveTenantFolder,
  tenantFolderPath,
} from '@bollette/core';
import type { ISODate, Tenancy, YearMonth } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';

const NO_NAME =
  'Il nome dell’inquilino non ha lettere né cifre: Robin non sa come chiamare la cartella.';
const BLOCKED = 'Al posto della cartella c’è un file: spostalo, poi riprova.';
const OUT_OF_REACH =
  'Robin non può scrivere nella cartella: controlla che Dropbox sia raggiungibile.';

/**
 * Makes the folder of the live stay `tenancyId` and remembers it; a folder already remembered is
 * made again if it is not on the disk. A name another tenant's folder already has gets `-2`, `-3`.
 */
export async function ensureTenantFolder(
  io: SettlementIo,
  tenancyId: string,
): Promise<ActionOutcome & { path?: string }> {
  const { store, profileId, clock, newId } = io;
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
    const base = tenantFolderPath(apartment, stay, tenant);
    if (base === undefined) return { ok: false, text: NO_NAME };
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
  const saved = await saveTenantFolder(store, { tenancyId, path }, profileId, clock, newId);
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
  /** The latest form of the deposit Robin wrote in the folder (plan 73b). */
  formFile?: string;
  /** A PDF in the folder with «firmat…» in its name: the signed form is there (R495). */
  signedFile?: string;
  /** «Firmato ricevuto» ticked by hand, on this day. */
  signedOn?: ISODate;
}

/** The forms of «Moduli» that ask for a signature on the deposit: `<day>_<kind>.docx`. */
const FORM = /^\d{4}-\d{2}-\d{2}_(conferma-cauzione|subentro)\.docx$/;
/** «firmato», «firmata», «Firmati» in any case: the name people give the scan they get back. */
const SIGNED = /firmat.*\.pdf$/i;
/** «non firmato», «da firmare»: not the signed one. */
const UNSIGNED = /non[\s_-]*firmat/i;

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
  if (record === undefined) return { tenancyId: stay.id, takeover };
  // A folder out of reach shows as empty: the person still has the checkbox.
  const names = await store.list(record.path).catch(() => []);
  const formFile = names.filter((n) => FORM.test(n)).at(-1);
  const signedFile = names.find((n) => SIGNED.test(n) && !UNSIGNED.test(n));
  return {
    tenancyId: stay.id,
    path: record.path,
    takeover,
    ...(formFile === undefined ? {} : { formFile }),
    ...(signedFile === undefined ? {} : { signedFile }),
    ...(record.signedOn === undefined ? {} : { signedOn: record.signedOn }),
  };
}

/** «Firmato ricevuto» ticked on `on`, or taken away with `null` (plan 73b, R495). */
export async function markSigned(
  { store, profileId, clock, newId }: SettlementIo,
  tenancyId: string,
  on: ISODate | null,
): Promise<ActionOutcome> {
  const saved = await saveTenantFolder(store, { tenancyId, signedOn: on }, profileId, clock, newId);
  if (saved.status === 'refused') {
    return { ok: false, text: 'La cartella va controllata: per ora non si può scrivere.' };
  }
  return {
    ok: true,
    text: on === null ? 'Tolto: modulo firmato ricevuto.' : 'Segnato: modulo firmato ricevuto.',
  };
}
