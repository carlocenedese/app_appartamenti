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
  isFileAccessError,
  loadAll,
  leaseYearFolder,
  moduleFileOf,
  personFolder,
  saveRentFolder,
  saveTenantFolder,
} from '@bollette/core';
import type { ISODate, Store, Tenancy, YearMonth } from '@bollette/core';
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
async function rentFolderOf(
  store: SettlementIo['store'],
  apartmentId: string,
): Promise<string | undefined> {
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
 * The folders of the group that may hold the rents (plan 74): at the top or one level down, with
 * «affitt» or «contratt» in the name. Robin's own `_app` is left out.
 */
export async function rentFolderChoices(store: SettlementIo['store']): Promise<string[]> {
  const out: string[] = [];
  for (const top of await store.listFolders('').catch(() => [])) {
    if (top.startsWith('_') || top.startsWith('.')) continue;
    if (RENT.test(top)) out.push(top);
    for (const sub of await store.listFolders(top).catch(() => [])) {
      if (RENT.test(sub)) out.push(`${top}/${sub}`);
    }
  }
  return out;
}

/** Remembers where the owners keep the rents of the apartment (plan 74). */
export async function chooseRentFolder(
  { store, profileId, clock, newId }: SettlementIo,
  apartmentId: string,
  path: string,
): Promise<ActionOutcome> {
  const cut = path.lastIndexOf('/');
  const there = await store
    .listFolders(cut < 0 ? '' : path.slice(0, cut))
    .then((names) => names.includes(path.slice(cut + 1).normalize('NFC')))
    .catch(() => false);
  if (!there && path !== '') {
    return { ok: false, text: 'Questa cartella non c’è: scegline una che esiste nel gruppo.' };
  }
  const saved = await saveRentFolder(store, { apartmentId, path }, profileId, clock, newId);
  if (saved.status === 'refused') {
    return {
      ok: false,
      text:
        saved.reason === 'bad-path'
          ? 'Questa cartella non si può usare: scegline una dentro la cartella del gruppo.'
          : 'La cartella va controllata: per ora non si può scrivere.',
    };
  }
  return { ok: true, text: `Cartella degli affitti: ${path}.` };
}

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
  /** The latest form of the deposit Robin wrote in the folder (plan 73b). */
  formFile?: string;
  /** A PDF in the folder with «firmat…» in its name: the signed form is there (R495). */
  signedFile?: string;
  /** «Firmato ricevuto» ticked by hand, on this day. */
  signedOn?: ISODate;
}

/** The forms that ask for a signature on the deposit, in either style of name (plan 74). */
const DEPOSIT_FORMS = new Set(['conferma-cauzione', 'subentro']);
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
  const rentFolder = await rentFolderOf(store, apartmentId);
  const rent = rentFolder === undefined ? {} : { rentFolder };
  if (record === undefined) return { tenancyId: stay.id, takeover, ...rent };
  // A folder out of reach shows as empty: the person still has the checkbox.
  const names = await store.list(record.path).catch(() => []);
  let formFile: string | undefined;
  let formOn = '';
  for (const name of names) {
    const form = moduleFileOf(name);
    if (form === undefined || !DEPOSIT_FORMS.has(form.kind) || form.on < formOn) continue;
    formFile = name;
    formOn = form.on;
  }
  const signedFile = names.find((n) => SIGNED.test(n) && !UNSIGNED.test(n));
  return {
    tenancyId: stay.id,
    path: record.path,
    takeover,
    ...rent,
    ...(formFile === undefined ? {} : { formFile }),
    ...(signedFile === undefined ? {} : { signedFile }),
    ...(record.signedOn === undefined ? {} : { signedOn: record.signedOn }),
  };
}

/**
 * The stays in course in `month` whose signed deposit form is missing (plan 75, R497): Robin made
 * their folder, nobody ticked «Firmato ricevuto» and no signed PDF is in it. A stay without a
 * folder is not counted: before the rent folder is chosen, every stay would be.
 */
export async function unsignedStays(
  store: Store,
  month: YearMonth,
  apartmentId?: string,
): Promise<Tenancy[]> {
  const folders = (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records;
  const stays = (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
    (t) =>
      t.deleted !== true &&
      (apartmentId === undefined || t.apartmentId === apartmentId) &&
      t.from <= month &&
      (t.to === undefined || t.to >= month),
  );
  const unsigned: Tenancy[] = [];
  for (const stay of stays) {
    const record = folders.find((f) => f.id === stay.id && f.deleted !== true);
    if (record === undefined || record.signedOn !== undefined) continue;
    // A folder out of reach shows as empty, as on the tenant page.
    const names = await store.list(record.path).catch(() => []);
    if (!names.some((n) => SIGNED.test(n) && !UNSIGNED.test(n))) unsigned.push(stay);
  }
  return unsigned;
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
