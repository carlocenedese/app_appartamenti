/**
 * «Moduli» of an apartment (plan 61): the forms of section 26, the stays they can be for, the
 * documents already in the tenants' folders, and the two steps that write one.
 */
import {
  assertSafeRelPath,
  APP_FIELDS,
  ApartmentSchema,
  MODULE_KINDS,
  MODULE_TITLES,
  MalformedJsonError,
  NewerDataError,
  TenancySchema,
  TenantSchema,
  UnreadableRecordsError,
  isFileAccessError,
  loadAll,
  apartmentFolder,
  inApartmentFolder,
  leaseYearPath,
  moduleFileOf,
  tenantFolderPath,
  ModuleTemplateSchema,
  TenantFolderSchema,
  saveModuleTemplate,
} from '@bollette/core';
import type { ISODate, ModuleKind, YearMonth } from '@bollette/core';
import { TEMPLATES_FOLDER, prepareModulo, writeModulo } from './documents';
import type { DocumentRefusalReason, DocumentResult, PreparedModulo } from './documents';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import type { TauriStore } from './tauri-store';

export interface ModuleStay {
  tenancyId: string;
  tenant: string;
  room?: string;
  from: YearMonth;
  to?: YearMonth;
}

export interface ModulesView {
  apartmentId: string;
  /** The newest stay first. */
  stays: ModuleStay[];
  /** `tenant` is absent when two tenants share the folder (R235). */
  forms: { kind: ModuleKind; title: string; last?: { on: ISODate; tenant?: string } }[];
  /** The template remembered for each kind of form in this apartment (R494). */
  templates: Partial<Record<ModuleKind, string>>;
}

export type ModulesData =
  { status: 'loaded'; view: ModulesView } | { status: 'unreachable' | 'unreadable' | 'missing' };

export async function loadModulesPage(
  store: TauriStore,
  query: { apartmentId: string; today: ISODate },
): Promise<ModulesData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === query.apartmentId,
    );
    if (apartment === undefined) return { status: 'missing' };
    const tenants = new Map(
      (await loadAll(store, 'tenant', TenantSchema)).records.map((t) => [t.id, t] as const),
    );
    const made = new Map(
      (await loadAll(store, 'tenantFolder', TenantFolderSchema)).records.map(
        (f) => [f.id, f.path] as const,
      ),
    );
    const setup = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records.find(
      (t) => t.id === apartment.id,
    );
    const stays: ModuleStay[] = [];
    const last = new Map<string, { on: ISODate; tenant?: string }>();
    const folders = new Map<string, Map<string, string>>();
    for (const t of (await loadAll(store, 'tenancy', TenancySchema)).records) {
      const tenant = tenants.get(t.tenantId);
      if (t.apartmentId !== apartment.id || tenant === undefined) continue;
      stays.push({
        tenancyId: t.id,
        tenant: tenant.name,
        ...(t.room === undefined ? {} : { room: t.room }),
        from: t.from,
        ...(t.to === undefined ? {} : { to: t.to }),
      });
      // Plan 94: a folder remembered in a folder of the owners is not read.
      const remembered = made.get(t.id);
      const folder =
        remembered !== undefined && inApartmentFolder(apartment, remembered)
          ? remembered
          : tenantFolderPath(apartment, t, tenant);
      if (folder === undefined) continue;
      // The forms made before R494 stay in Contratti/<Inquilino>: still counted. The contract of
      // the lease year is in Contratti/<anno>/Contratto (plan 74, plan 94).
      for (const where of [
        folder,
        `${apartmentFolder(apartment.name)}/Contratti/${apartmentFolder(tenant.name)}`,
        `${leaseYearPath(apartment, t.from)}/Contratto`,
      ]) {
        folders.set(where, (folders.get(where) ?? new Map()).set(tenant.id, tenant.name));
      }
    }
    for (const [folder, owners] of folders) {
      const [only] = owners.size === 1 ? owners.values() : [];
      // Only a date to show: a folder that cannot be read now stops nothing.
      for (const name of await store.list(folder).catch(() => [])) {
        const form = moduleFileOf(name);
        if (form === undefined || form.signed || form.on <= (last.get(form.kind)?.on ?? ''))
          continue;
        last.set(form.kind, { on: form.on, ...(only === undefined ? {} : { tenant: only }) });
      }
    }
    stays.sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0));
    const templates = setup?.templates ?? {};
    return {
      status: 'loaded',
      view: {
        apartmentId: apartment.id,
        stays,
        templates,
        forms: MODULE_KINDS.map((kind) => {
          const made = last.get(kind);
          return {
            kind,
            title: MODULE_TITLES[kind],
            ...(made === undefined ? {} : { last: made }),
          };
        }),
      },
    };
  } catch (error) {
    if (
      error instanceof UnreadableRecordsError ||
      error instanceof MalformedJsonError ||
      error instanceof NewerDataError ||
      isFileAccessError(error)
    ) {
      return { status: 'unreadable' };
    }
    throw error;
  }
}

/** The name a person reads of a field of a template. */
export function fieldLabel(field: string): string {
  if (Object.hasOwn(APP_FIELDS, field)) return APP_FIELDS[field as keyof typeof APP_FIELDS];
  const words = field.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const CHANGED = 'I dati o il modello sono cambiati: chiudi e prepara di nuovo il modulo.';
const TEXTS: Partial<Record<DocumentRefusalReason, string>> = {
  'newer-data': 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'file-exists': 'Questo modulo di oggi c’è già: spostalo o rinominalo per farne uno nuovo.',
  'bad-default-folder':
    'La cartella dell’inquilino non si può usare: controlla che non ci sia un file con lo stesso nome.',
  'write-interrupted':
    'La scrittura si è interrotta: cancella il file a metà nella cartella dell’inquilino e riprova.',
  'bad-template-file': 'Il modello non si può leggere: scegli un altro file Word .docx o riprova.',
  'missing-fields': CHANGED,
  'field-from-app': CHANGED,
  'template-too-large': 'Il modello è troppo grande.',
  'bad-template': 'Il modello non è un file Word che Robin sa leggere.',
  'bad-placeholder': 'Nel modello un segnaposto è scritto male.',
  'unclosed-placeholder': 'Nel modello un segnaposto non è chiuso con }}.',
  'unfilled-elsewhere':
    'Nel modello c’è un segnaposto dove Robin non può scrivere, come un commento.',
  'unknown-fields': 'Nel modello ci sono segnaposto che questo modulo non conosce',
  'bad-value': 'Un dato ha caratteri che il modulo non può contenere',
  'ambiguous-contract': 'L’inquilino è in due contratti: controlla i contratti.',
  'no-tenant-folder':
    'Dal nome dell’inquilino non si ricava una cartella: serve almeno una lettera o una cifra.',
  'advance-without-note':
    'Per scrivere l’acconto a mano serve la nota, con {{nota_acconto}} nel modello.',
};

/** A refusal in words: names of fields only, never a value. */
function refusal(result: Exclude<DocumentResult, { status: 'written' }>): string {
  const text = result.status === 'failed' ? undefined : TEXTS[result.reason];
  if (text === undefined) return 'Non è stato possibile preparare il modulo.';
  if (text.endsWith('.')) return text;
  const fields = 'fields' in result && Array.isArray(result.fields) ? result.fields : [];
  return fields.length === 0 ? `${text}.` : `${text}: ${fields.join(', ')}.`;
}

export interface ModuleChoice {
  kind: ModuleKind;
  tenancyId: string;
  templatePath: string;
}

export type ModuleNeeds =
  | { ok: true; needs: Omit<Extract<PreparedModulo, { status: 'ready' }>, 'status'> }
  | { ok: false; text: string };

export async function moduleNeeds(
  store: TauriStore,
  choice: ModuleChoice,
  today: ISODate,
): Promise<ModuleNeeds> {
  const result = await prepareModulo(store, { ...choice, today });
  if (result.status !== 'ready') return { ok: false, text: refusal(result) };
  const { filled, asked, note } = result;
  return { ok: true, needs: { filled, asked, note } };
}

export async function createModule(
  io: Pick<SettlementIo, 'store'> | SettlementIo,
  choice: ModuleChoice,
  values: Record<string, string>,
  today: ISODate,
): Promise<ActionOutcome> {
  // Plan 94: always in Robin's own folder of the apartment, never one of the owners.
  const result = await writeModulo(io.store, { ...choice, values, today });
  if (result.status !== 'written') return { ok: false, text: refusal(result) };
  // The template used is the one of this apartment from now on (R494); the form is written anyway.
  const stay = (await loadAll(io.store, 'tenancy', TenancySchema)).records.find(
    (t) => t.id === choice.tenancyId,
  );
  if (stay !== undefined && 'profileId' in io) {
    await saveModuleTemplate(
      io.store,
      { apartmentId: stay.apartmentId, kind: choice.kind, path: choice.templatePath },
      io.profileId,
      io.clock,
      io.newId,
    ).catch(() => undefined);
  }
  return { ok: true, text: `Modulo salvato in ${result.path}.` };
}

/**
 * The Word templates: the `.docx` files of Robin's own `Modelli` folder only, never the rest of
 * the group (R521, answer (b) of user1); hidden, temporary and made forms left out.
 */
export async function moduleTemplates(store: TauriStore): Promise<string[]> {
  const names = await store.list(TEMPLATES_FOLDER).catch(() => [] as string[]);
  return names
    .filter((name) => /\.docx$/i.test(name) && !/^[.~]/.test(name))
    .filter((name) => moduleFileOf(name) === undefined)
    .flatMap((name) => {
      const path = `${TEMPLATES_FOLDER}/${name}`;
      try {
        assertSafeRelPath(path);
        return [path];
      } catch {
        return [];
      }
    });
}
