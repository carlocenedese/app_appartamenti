/**
 * The data of the forms of one tenancy, read from the store (plan 12, R232). Writes nothing.
 */
import type { ZodType } from 'zod';
import { commitChange, writesBlocked } from './journal';
import {
  AccountSchema,
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  TenantCardSchema,
  ModuleTemplateSchema,
  TenantFolderSchema,
  TenantSchema,
} from './model';
import type { ModuleData, ModuleKind } from './modules';
import { recordPath } from './store/records';
import type { ISODate } from './period';
import { loadAll } from './store/load';
import { assertSafeRelPath } from './store/store';
import type { Store } from './store/store';
import { compareText } from './text';

export type LoadModuleDataResult =
  | { status: 'ok'; data: ModuleData }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'unknown-tenancy'
        | 'unknown-apartment'
        | 'unknown-tenant'
        | 'ambiguous-contract';
    };

/**
 * The live tenancy `tenancyId` with its live apartment and tenant, the live contract that links it
 * (`tenancyIds`; none is fine, two are `ambiguous-contract`) and the distinct IBANs of the live
 * accounts of the apartment, sorted. Refused while `checkConsistency` reports a problem.
 */
export async function loadModuleData(
  store: Store,
  query: { tenancyId: string },
): Promise<LoadModuleDataResult> {
  const refuse = (reason: Extract<LoadModuleDataResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  // `loadAll` leaves deleted records out.
  const live = async <T extends { id: string }>(kind: string, schema: ZodType<T>) =>
    (await loadAll(store, kind, schema)).records;
  const tenancy = (await live('tenancy', TenancySchema)).find((t) => t.id === query.tenancyId);
  if (tenancy === undefined) return refuse('unknown-tenancy');
  const apartment = (await live('apartment', ApartmentSchema)).find(
    (a) => a.id === tenancy.apartmentId,
  );
  if (apartment === undefined) return refuse('unknown-apartment');
  const tenant = (await live('tenant', TenantSchema)).find((t) => t.id === tenancy.tenantId);
  if (tenant === undefined) return refuse('unknown-tenant');
  const contracts = (await live('contract', ContractSchema)).filter((c) =>
    (c.tenancyIds ?? []).includes(tenancy.id),
  );
  if (contracts.length > 1) return refuse('ambiguous-contract');
  const ibans = (await live('account', AccountSchema))
    .filter((a) => a.apartmentId === apartment.id)
    .flatMap((a) => (a.iban === undefined ? [] : [a.iban]));
  const card = (await live('tenantCard', TenantCardSchema)).find((c) => c.id === tenant.id);
  const data: ModuleData = {
    apartment,
    tenant,
    ...(card === undefined ? {} : { card }),
    tenancy,
    ibans: [...new Set(ibans)].sort(compareText),
  };
  const [contract] = contracts;
  if (contract !== undefined) data.contract = contract;
  const folder = (await live('tenantFolder', TenantFolderSchema)).find((f) => f.id === tenancy.id);
  if (folder !== undefined) data.folder = folder.path;
  const rent = (await live('moduleTemplate', ModuleTemplateSchema)).find(
    (t) => t.id === apartment.id,
  )?.rentFolder;
  if (rent !== undefined) data.rentFolder = rent;
  return { status: 'ok', data };
}

export type FolderWriteResult =
  | { status: 'saved'; operationId: string }
  | { status: 'unchanged' }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'unknown-tenancy' | 'unknown-apartment' | 'bad-path';
    };

function tenantFolderSummary(input: {
  signedOn?: ISODate | null;
  signed?: { on: ISODate | null };
  known?: string[];
  renamed?: unknown;
}): string {
  if (input.known !== undefined || input.renamed !== undefined) {
    return 'File della cartella dell’inquilino.';
  }
  const tick = input.signed === undefined ? input.signedOn : input.signed.on;
  if (tick === undefined) return 'Cartella dell’inquilino.';
  return tick === null ? 'Tolto «Firmato ricevuto».' : 'Firmato ricevuto.';
}

/**
 * Remembers the folder Robin made for the live stay `tenancyId` (plan 73, R494), or the day
 * «Firmato ricevuto» was ticked (`signedOn`; `null` takes it away). One `tenant.folder`
 * operation; the same values write nothing. The path is never in the summary.
 */
export async function saveTenantFolder(
  store: Store,
  input: {
    tenancyId: string;
    path?: string;
    signedOn?: ISODate | null;
    /** Plan 76: tick («on») or untick (`null`) «Firmato ricevuto» of one form. */
    signed?: { kind: ModuleKind; on: ISODate | null };
    /** Plan 76: replaces the list of known file names. */
    known?: string[];
    /** Plan 76: appended to the renames. */
    renamed?: { from: string; to: string };
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<FolderWriteResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const tenancy = (await loadAll(store, 'tenancy', TenancySchema)).records.find(
    (t) => t.id === input.tenancyId,
  );
  if (tenancy === undefined) return { status: 'refused', reason: 'unknown-tenancy' };
  const before = (
    await loadAll(store, 'tenantFolder', TenantFolderSchema, { includeDeleted: true })
  ).records.find((f) => f.id === tenancy.id);
  const live = before?.deleted === true ? undefined : before;
  const path = input.path ?? live?.path;
  if (path === undefined) return { status: 'refused', reason: 'unknown-tenancy' };
  const signedOn = input.signedOn === undefined ? live?.signedOn : (input.signedOn ?? undefined);
  const old = Object.entries(live?.signed ?? {});
  const { kind, on } = input.signed ?? {};
  const signed = Object.fromEntries(
    input.signed === undefined
      ? old
      : on === null
        ? old.filter(([k]) => k !== kind)
        : old.some(([k]) => k === kind)
          ? old.map(([k, d]) => [k, k === kind ? on : d])
          : [...old, [kind, on]],
  );
  const known = input.known ?? live?.known;
  const renamed =
    input.renamed === undefined ? live?.renamed : [...(live?.renamed ?? []), input.renamed];
  const after = TenantFolderSchema.parse({
    id: tenancy.id,
    v: 1,
    rev: (before?.rev ?? 0) + 1,
    apartmentId: tenancy.apartmentId,
    path,
    ...(signedOn === undefined ? {} : { signedOn }),
    ...(Object.keys(signed).length === 0 ? {} : { signed }),
    ...(known === undefined ? {} : { known }),
    ...(renamed === undefined ? {} : { renamed }),
  });
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  if (
    live !== undefined &&
    live.path === after.path &&
    live.signedOn === after.signedOn &&
    same(live.signed, after.signed) &&
    same(live.known, after.known) &&
    same(live.renamed, after.renamed)
  ) {
    return { status: 'unchanged' };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'tenant.folder',
      apartmentId: tenancy.apartmentId,
      summary: tenantFolderSummary(input),
      changes: [{ path: recordPath('tenantFolder', after.id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id };
}

/**
 * Remembers the owners' Word template of `kind` for the apartment (plan 73, R494): chosen once,
 * changed by choosing another. One `module.template` operation; the same path writes nothing.
 */
export async function saveModuleTemplate(
  store: Store,
  input: { apartmentId: string; kind: ModuleKind; path: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<FolderWriteResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  if (
    !(await loadAll(store, 'apartment', ApartmentSchema)).records.some(
      (a) => a.id === input.apartmentId,
    )
  ) {
    return { status: 'refused', reason: 'unknown-apartment' };
  }
  const before = (
    await loadAll(store, 'moduleTemplate', ModuleTemplateSchema, { includeDeleted: true })
  ).records.find((t) => t.id === input.apartmentId);
  const templates = before?.deleted === true ? {} : (before?.templates ?? {});
  if (templates[input.kind] === input.path) return { status: 'unchanged' };
  const after = ModuleTemplateSchema.parse({
    id: input.apartmentId,
    v: 1,
    rev: (before?.rev ?? 0) + 1,
    templates: { ...templates, [input.kind]: input.path },
    ...(before?.deleted === true || before?.rentFolder === undefined
      ? {}
      : { rentFolder: before.rentFolder }),
    ...(before?.deleted === true || before?.billsFolder === undefined
      ? {}
      : { billsFolder: before.billsFolder }),
  });
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'module.template',
      apartmentId: input.apartmentId,
      summary: 'Modello del modulo scelto.',
      changes: [{ path: recordPath('moduleTemplate', after.id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id };
}

/**
 * Remembers where the owners keep the rents of an apartment (plan 74): a folder of the group,
 * chosen once and changed by choosing another. One `module.template` operation; the path is never
 * in the summary.
 */
export function saveRentFolder(
  store: Store,
  input: { apartmentId: string; path: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<FolderWriteResult> {
  const summary = 'Cartella degli affitti scelta.';
  return saveFolder(store, 'rentFolder', summary, input, profileId, clock, newId);
}

/** Same for the bills of an apartment (plan 78). */
export function saveBillsFolder(
  store: Store,
  input: { apartmentId: string; path: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<FolderWriteResult> {
  const summary = 'Cartella delle bollette scelta.';
  return saveFolder(store, 'billsFolder', summary, input, profileId, clock, newId);
}

async function saveFolder(
  store: Store,
  field: 'rentFolder' | 'billsFolder',
  summary: string,
  input: { apartmentId: string; path: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<FolderWriteResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  try {
    assertSafeRelPath(input.path);
  } catch {
    return { status: 'refused', reason: 'bad-path' };
  }
  // Never inside Robin's own `_app` or a hidden folder.
  if (/^[_.]/.test(input.path)) return { status: 'refused', reason: 'bad-path' };
  if (
    !(await loadAll(store, 'apartment', ApartmentSchema)).records.some(
      (a) => a.id === input.apartmentId,
    )
  ) {
    return { status: 'refused', reason: 'unknown-apartment' };
  }
  const before = (
    await loadAll(store, 'moduleTemplate', ModuleTemplateSchema, { includeDeleted: true })
  ).records.find((t) => t.id === input.apartmentId);
  const live = before?.deleted === true ? undefined : before;
  if (live?.[field] === input.path) return { status: 'unchanged' };
  // The live record with only `field` changed, so no other field is dropped.
  const after = ModuleTemplateSchema.parse({
    templates: {},
    ...live,
    id: input.apartmentId,
    v: 1,
    rev: (before?.rev ?? 0) + 1,
    [field]: input.path,
  });
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'module.template',
      apartmentId: input.apartmentId,
      summary,
      changes: [{ path: recordPath('moduleTemplate', after.id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id };
}
