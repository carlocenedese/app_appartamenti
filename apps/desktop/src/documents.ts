/**
 * The generated documents from the app (plan 26): the Excel of a settlement (tenants' or owners'
 * file), the file for the commercialista and the forms filled from the owners' Word templates,
 * with the same bytes as `pnpm excel` and `pnpm moduli`. The core builds them
 * (`commands/documents.ts`); they go to their default path inside the picked folder, through
 * `TauriStore`, never over an existing file. The one exception is the Excel of a settlement (plan
 * 90, R516): its old bytes are kept in `_app/excel_versioni` first, then the new file replaces it.
 *
 * Results carry reason codes and fields, never the command line's `message` (R387, R405).
 */
import {
  CommandStop,
  ADVANCE_NOTE,
  DOCX_LIMITS,
  commandRefusal,
  conguaglioExcelCommand,
  docxPlaceholders,
  excelVersionPath,
  inflateAhead,
  moduleCommand,
  refuseNewerData,
  suppliedValues,
  taxExcelCommand,
} from '@bollette/core';
import type { BuiltDocument, ModuleKind, PreparedDocument } from '@bollette/core';
import { billsFolderOf } from './bills-folder-data';
import type { TauriStore } from './tauri-store';

/** Why a document was not written. */
export const DOCUMENT_REFUSAL_REASONS = [
  // Writing (R403, R406) and the data folder.
  'newer-data',
  'file-exists',
  'bad-default-folder',
  'write-interrupted',
  'bad-arguments',
  'inconsistent-store',
  'file-access',
  'inconsistent-record',
  'unreadable-records',
  // Excel.
  'unknown-apartment',
  'unknown-period',
  'ambiguous-period',
  'bad-periods',
  'missing-tenant',
  'settlement-input',
  // Forms.
  'bad-template-file',
  'template-too-large',
  'bad-values',
  'unknown-tenancy',
  'unknown-tenant',
  'ambiguous-contract',
  'bad-template',
  'bad-placeholder',
  'unclosed-placeholder',
  'unknown-fields',
  'unknown-values',
  'unfilled-elsewhere',
  'field-from-app',
  'advance-without-note',
  'missing-fields',
  'bad-value',
  'no-tenant-folder',
  // Plan 90: the Excel of a settlement made again.
  'old-unreadable',
  'version-failed',
  'replace-failed',
] as const;
export type DocumentRefusalReason = (typeof DOCUMENT_REFUSAL_REASONS)[number];

export type DocumentResult =
  /** `path` is relative to the picked folder (NFC); the other fields are counts and ids. */
  | { status: 'written'; path: string; [field: string]: unknown }
  /**
   * Fields: ids, field names or counts (`tenantIds`, `fields`, `count`, `paths`, ...);
   * `write-interrupted` gives in `paths` the partial file to delete.
   */
  | { status: 'rejected' | 'invalid'; reason: DocumentRefusalReason; [field: string]: unknown }
  | { status: 'failed'; reason: 'failed' };

const rejected = (reason: DocumentRefusalReason, extra?: Record<string, unknown>) =>
  new CommandStop('rejected', reason, extra);
const invalid = (reason: DocumentRefusalReason) => new CommandStop('invalid', reason);

/** A reason or status this file does not list is a failure: a screen never meets an unknown one. */
const known = (result: { status: unknown; reason: unknown }) =>
  (result.status === 'rejected' || result.status === 'invalid') &&
  (DOCUMENT_REFUSAL_REASONS as readonly unknown[]).includes(result.reason);

const FAILED: DocumentResult = { status: 'failed', reason: 'failed' };

async function run(task: () => Promise<DocumentResult>): Promise<DocumentResult> {
  try {
    return await task();
  } catch (error) {
    if (error instanceof CommandStop) {
      const result = { ...error.extra, status: error.status, reason: error.reason };
      return known(result) ? (result as DocumentResult) : FAILED;
    }
    const refusal = commandRefusal(error);
    if (refusal !== undefined) {
      delete refusal.message;
      const result = refusal as { status: unknown; reason: unknown };
      return known(result) ? (result as DocumentResult) : FAILED;
    }
    // Never the error's message: it could hold a path or a value.
    return FAILED;
  }
}

async function write(store: TauriStore, path: string, { bytes, body }: BuiltDocument) {
  const outcome = await store.writeNewFile(path, bytes);
  if (outcome === 'write-interrupted') throw rejected(outcome, { paths: [path.normalize('NFC')] });
  if (outcome !== 'written') throw rejected(outcome);
  return { ...body, status: 'written' as const, path: path.normalize('NFC') };
}

/** As the command line: the default path is checked before the file is built. */
async function writePrepared(store: TauriStore, { path, build }: PreparedDocument) {
  const problem = await store.newFileProblem(path);
  if (problem !== undefined) throw rejected(problem);
  return write(store, path, build());
}

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

/**
 * Plan 90 (M5): the local time of `iso` (the app's clock) as `AAAA-MM-GG_HH-MM-SS-mmm`, for the
 * name of a version; anything that is not a time is given back as it is.
 */
export function localStamp(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  const time = `${two(at.getHours())}-${two(at.getMinutes())}-${two(at.getSeconds())}`;
  return `${day}_${time}-${String(at.getMilliseconds()).padStart(3, '0')}`;
}

/**
 * Plan 90 (R516): the old bytes of the Excel are kept at `version`, written to a `.tmp-` file and
 * then given the name, so a write cut short never looks like a version. Nothing is written when
 * the newest version of this Excel already holds those bytes (a try again after a refusal).
 * Gives the version that holds them.
 */
async function keepVersion(store: TauriStore, version: string, old: Uint8Array) {
  const slash = version.lastIndexOf('/');
  const dir = version.slice(0, slash);
  const stem = version.slice(slash + 1).replace(/ [^ ]*$/, ' ');
  const newest = (await store.list(dir).catch(() => []))
    .filter((name) => name.startsWith(stem) && name.endsWith('.xlsx'))
    .at(-1);
  if (newest !== undefined) {
    const there = await store.readBytes(`${dir}/${newest}`).catch(() => undefined);
    if (there !== undefined && sameBytes(there, old)) return `${dir}/${newest}`;
  }
  const temp = `${dir}/.tmp-${crypto.randomUUID()}`;
  const written = await store.writeNewFile(temp, old).catch(() => undefined);
  const moved = written === 'written' ? await store.moveFile(temp, version) : undefined;
  if (moved !== 'moved') throw rejected('version-failed');
  return version;
}

/**
 * Plan 90 (R516): the Excel at `path` made again. The same bytes: nothing written (`unchanged`).
 * Other bytes: the old ones are kept first (`keepVersion`); only once they are there does the new
 * file replace the old one (`version` in the result). Refused, the old file is left as it was.
 */
async function replaceExcel(
  store: TauriStore,
  path: string,
  { bytes, body }: BuiltDocument,
  version: string,
) {
  const done = { ...body, status: 'written' as const, path: path.normalize('NFC') };
  let old: Uint8Array;
  try {
    old = await store.readBytes(path);
  } catch {
    throw rejected('old-unreadable');
  }
  if (sameBytes(old, bytes)) return { ...done, unchanged: true };
  const kept = await keepVersion(store, version, old);
  // shortcut: a change made to the file by another program between the read above and the rename
  // is lost (kept nowhere); comparing and swapping in one step needs a Rust command.
  try {
    await store.replaceFile(path, bytes, kept.slice(0, kept.lastIndexOf('/')));
  } catch {
    throw rejected('replace-failed');
  }
  return { ...done, version: kept.normalize('NFC') };
}

/**
 * The Excel of the settlement of one apartment and one period
 * (`<Appartamento>/<periodo>/Excel/Conguaglio_…xlsx`), or with `owners` the owners' file; `today`
 * (`AAAA-MM-GG`) is the caller's clock, for «Generato il» (R408), and `at` its time
 * (`localStamp`), for the name of the version of an Excel made again (plan 90).
 */
export function writeConguaglioExcel(
  store: TauriStore,
  args: {
    apartmentId: string;
    periodLabel: string;
    owners?: boolean;
    today: string;
    at: string;
    /**
     * The tenants' file only: written here instead of the old place (plan 78). A file already
     * there is replaced only in the year folder of the apartment's bills folder (`excelPlace`).
     */
    path?: string;
  },
): Promise<DocumentResult> {
  return run(async () => {
    await refuseNewerData(store);
    const prepared = await conguaglioExcelCommand(store, args);
    const path = args.path === undefined || args.owners === true ? prepared.path : args.path;
    const name = prepared.path.slice(prepared.path.lastIndexOf('/') + 1);
    // Only Robin's own place and name for this Excel are ever replaced (M4).
    const parts = path.split('/');
    const bills = path === prepared.path ? undefined : await billsFolderOf(store, args.apartmentId);
    const ours =
      path === prepared.path ||
      (bills !== undefined &&
        parts.length >= 3 &&
        parts.at(-1) === name &&
        parts.slice(0, -2).join('/') === bills.path);
    if (!ours || (await store.newFileProblem(path)) !== 'file-exists') {
      return writePrepared(store, { ...prepared, path });
    }
    const version = excelVersionPath(args.apartmentId, args.periodLabel, name, args.at);
    return replaceExcel(store, path, prepared.build(), version);
  });
}

/** The file for the commercialista of `year` (`AAAA`); `today` (`AAAA-MM-GG`) as above. */
export function writeTaxExcel(
  store: TauriStore,
  args: { year: string; today: string },
): Promise<DocumentResult> {
  return run(async () => {
    await refuseNewerData(store);
    return writePrepared(store, await taxExcelCommand(store, args));
  });
}

/**
 * Raw deflate with `DecompressionStream` (R404), never more than `maxOutputLength` bytes: the
 * webview has no `node:zlib`.
 */
export async function inflateRawStream(
  data: Uint8Array,
  maxOutputLength: number,
): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  // A broken stream rejects these too: the reader below reports it.
  writer.write(data as Uint8Array<ArrayBuffer>).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxOutputLength) {
      await reader.cancel().catch(() => undefined);
      throw new RangeError('Inflated data too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** The template at `path` (relative to the picked folder), checked and ready to be read. */
async function readTemplate(store: TauriStore, path: string) {
  if (!path.toLowerCase().endsWith('.docx')) throw invalid('bad-template-file');
  let template: Uint8Array;
  try {
    template = await store.readBytes(path);
  } catch {
    throw invalid('bad-template-file');
  }
  // R407: after the read; checking before would need the `fs:allow-stat` permission.
  if (template.length > DOCX_LIMITS.templateBytes) throw invalid('template-too-large');
  return { template, inflateRaw: await inflateAhead(template, inflateRawStream) };
}

/** What a template needs: the fields Robin fills, the ones left to write (plan 61). */
export type PreparedModulo =
  | { status: 'ready'; filled: string[]; asked: string[]; note: boolean }
  | Exclude<DocumentResult, { status: 'written' }>;

/**
 * As `writeModulo` with no value, writing nothing: the fields the records leave out are the ones
 * to ask. `note`: the template prints the note of an advance typed by hand.
 */
export async function prepareModulo(
  store: TauriStore,
  args: { kind: ModuleKind; tenancyId: string; templatePath: string; today: string },
): Promise<PreparedModulo> {
  let fields: string[] = [];
  let asked: string[] = [];
  const result = await run(async () => {
    await refuseNewerData(store);
    const { template, inflateRaw } = await readTemplate(store, args.templatePath);
    const placeholders = docxPlaceholders(template, inflateRaw);
    if (placeholders.status === 'ok') fields = placeholders.fields;
    const fill = (supplied: Record<string, string>) =>
      moduleCommand(store, {
        kind: args.kind,
        tenancyId: args.tenancyId,
        template,
        supplied,
        today: args.today,
        inflateRaw,
      });
    let path: string | undefined;
    try {
      ({ path } = await fill({}));
    } catch (error) {
      if (!(error instanceof CommandStop) || error.reason !== 'missing-fields') throw error;
      asked = error.extra?.fields as string[];
      // With every field written: what else would refuse it, before anything is typed.
      ({ path } = await fill(Object.fromEntries(asked.map((field) => [field, '—']))));
    }
    if (path === undefined) throw rejected('no-tenant-folder');
    const problem = await store.newFileProblem(path);
    if (problem !== undefined) throw rejected(problem);
    return { status: 'written', path };
  });
  if (result.status !== 'written') return result;
  return {
    status: 'ready',
    filled: fields.filter((f) => !asked.includes(f)),
    asked: asked.filter((f) => f !== ADVANCE_NOTE),
    note: fields.includes(ADVANCE_NOTE),
  };
}

/**
 * A form of `kind` for the tenancy `tenancyId`, from the Word template at `templatePath` (relative
 * to the picked folder), to `<cartella dell’inquilino>/<AAAA-MM-GG>_<modulo>.docx` (R494).
 * `values` are the fields the app does not know; `today` (`AAAA-MM-GG`) is the caller's clock.
 */
export function writeModulo(
  store: TauriStore,
  args: {
    kind: ModuleKind;
    tenancyId: string;
    templatePath: string;
    values?: Record<string, string>;
    today: string;
  },
): Promise<DocumentResult> {
  return run(async () => {
    await refuseNewerData(store);
    const { template, inflateRaw } = await readTemplate(store, args.templatePath);
    const supplied = suppliedValues(args.values ?? {});
    const result = await moduleCommand(store, {
      kind: args.kind,
      tenancyId: args.tenancyId,
      template,
      supplied,
      today: args.today,
      inflateRaw,
    });
    if (result.path === undefined) throw rejected('no-tenant-folder');
    return write(store, result.path, result);
  });
}
