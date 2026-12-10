/**
 * What the files in the folder of a stay say (plan 76): the latest form of each kind with its
 * signed copy, and the new files with a name Robin does not know. Names only: nothing is opened.
 */
import {
  ApartmentSchema,
  MATCH_THRESHOLD,
  MODULE_KINDS,
  MODULE_TITLES,
  SIGNED_KINDS,
  TenancySchema,
  TenantFolderSchema,
  formStem,
  freeName,
  inApartmentFolder,
  isArchived,
  loadAll,
  moduleFileOf,
  registrationReceipt,
  saveTenantFolder,
  signedFileName,
  textScore,
} from '@bollette/core';
import type { ISODate, ModuleKind, TenantFolder } from '@bollette/core';
import type { SettlementIo } from './settlement-data';
import type { FileText, FileTextBackend } from './file-text-tauri';

/** The latest form of one kind in the folder, and whether its signed copy came back. */
export interface FormLine {
  kind: ModuleKind;
  file: string;
  on: ISODate;
  needsSignature: boolean;
  signedFile?: string;
  signedOn?: ISODate;
}

/** The forms that ask for a signature on the deposit, in either style of name (plan 74). */
export const DEPOSIT_KINDS: readonly ModuleKind[] = ['conferma-cauzione', 'subentro'];
/** «firmato», «firmata», «Firmati» in any case: the name people give the scan they get back (R495). */
export const SIGNED = /firmat.*\.pdf$/i;
/** «non firmato», «da firmare»: not the signed one. */
export const UNSIGNED = /non[\s_-]*firmat/i;

const legacySigned = (name: string): boolean =>
  !isArchived(name) &&
  SIGNED.test(name) &&
  !UNSIGNED.test(name) &&
  moduleFileOf(name) === undefined;

const isDocx = (name: string): boolean => /\.docx$/i.test(name);

/** The latest name by day; on the same day the `.docx` wins (the PDF made from it is the same form). */
function latest(found: { name: string; on: ISODate }[]): { name: string; on: ISODate } | undefined {
  let best: { name: string; on: ISODate } | undefined;
  for (const f of found) {
    if (
      best === undefined ||
      f.on > best.on ||
      (f.on === best.on && isDocx(f.name) && !isDocx(best.name))
    )
      best = f;
  }
  return best;
}

/** The latest form of each kind, in the order of `MODULE_KINDS`. */
export function formLines(names: readonly string[], record: TenantFolder): FormLine[] {
  const parsed = names.flatMap((name) => {
    const f = isArchived(name) ? undefined : moduleFileOf(name);
    return f === undefined ? [] : [{ name, ...f }];
  });
  // One legacy scan covers every deposit form (either style of name).
  const legacy = names.find(legacySigned);
  const lines: FormLine[] = [];
  for (const kind of MODULE_KINDS) {
    const form = latest(parsed.filter((p) => p.kind === kind && !p.signed));
    if (form === undefined) continue;
    const deposit = DEPOSIT_KINDS.includes(kind);
    const signedFile =
      latest(parsed.filter((p) => p.kind === kind && p.signed))?.name ??
      (deposit ? legacy : undefined);
    const signedOn = record.signed?.[kind] ?? (deposit ? record.signedOn : undefined);
    lines.push({
      kind,
      file: form.name,
      on: form.on,
      needsSignature: SIGNED_KINDS.includes(kind),
      ...(signedFile === undefined ? {} : { signedFile }),
      ...(signedOn === undefined ? {} : { signedOn }),
    });
  }
  return lines;
}

/** The deposit form of the stay: the later of «Conferma cauzione» and «Subentro». */
export function depositLine(forms: readonly FormLine[]): FormLine | undefined {
  return forms
    .filter((f) => DEPOSIT_KINDS.includes(f.kind))
    .sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))
    .at(-1);
}

/**
 * PDF and Word files out of the schema, not signed by name, not known (plan 76). A record
 * without `known` (a folder made before plan 76) knows none: every such file is flagged.
 */
export function unknownFiles(names: readonly string[], record: TenantFolder): string[] {
  const known = new Set((record.known ?? []).map((n) => n.normalize('NFC')));
  return names.filter(
    (n) =>
      /\.(pdf|docx?)$/i.test(n) &&
      !n.startsWith('.') &&
      !n.startsWith('~$') &&
      !isArchived(n) &&
      moduleFileOf(n) === undefined &&
      !legacySigned(n) &&
      !known.has(n.normalize('NFC')),
  );
}

/** The files to put in order (`unknownFiles`); nothing is written. */
export async function lookAtFolder(io: SettlementIo, tenancyId: string): Promise<string[]> {
  const record = await folderOf(io, tenancyId);
  if (record === undefined) return [];
  return unknownFiles(await io.store.list(record.path).catch(() => []), record);
}

/** The names in the folder at `path`; `undefined` when it is not on the disk or cannot be read. */
export async function namesOnDisk(
  store: SettlementIo['store'],
  path: string,
): Promise<string[] | undefined> {
  const cut = path.lastIndexOf('/');
  try {
    // `list` gives [] for a folder that is not there: told apart from an empty one.
    const there = (await store.listFolders(cut < 0 ? '' : path.slice(0, cut))).includes(
      path.slice(cut + 1).normalize('NFC'),
    );
    return there ? await store.list(path) : undefined;
  } catch {
    return undefined;
  }
}

type FolderInput = Omit<Parameters<typeof saveTenantFolder>[1], 'tenancyId'>;
type FolderSaved = Awaited<ReturnType<typeof saveTenantFolder>>;
const writing = new Map<string, Promise<unknown>>();

/**
 * Writes the folder record of a stay, one write at a time for each stay: two at once could both
 * pass the core's `rev` check and leave the record diverged. `change` gets the live record as it
 * is when the write starts (`undefined`: none), and gives what to write. A write that sets the
 * path («Crea la cartella») on a record without `known` remembers the names in the folder in the
 * same operation, never in one of its own (plan 76), and only when the folder is on the disk.
 * Other writes never take the names: a tick or a rename does not silence the files to fix.
 */
export function saveFolder(
  io: SettlementIo,
  tenancyId: string,
  change: (record: TenantFolder | undefined) => FolderInput,
): Promise<FolderSaved> {
  const run = async (): Promise<FolderSaved> => {
    const record = await folderOf(io, tenancyId);
    const input = change(record);
    const { path } = input;
    const known =
      input.known !== undefined || record?.known !== undefined || path === undefined
        ? undefined
        : await namesOnDisk(io.store, path);
    return saveTenantFolder(
      io.store,
      { ...input, ...(known === undefined ? {} : { known }), tenancyId },
      io.profileId,
      io.clock,
      io.newId,
    );
  };
  const next = (writing.get(tenancyId) ?? Promise.resolve()).catch(() => undefined).then(run);
  writing.set(tenancyId, next);
  const forget = (): void => {
    if (writing.get(tenancyId) === next) writing.delete(tenancyId);
  };
  next.then(forget, forget);
  return next;
}

/** A name offered for a file out of the schema, with the words that say what it is. */
export type Suggestion = { label: string; name: string } | { label: string; dismiss: true };

export const RECEIPT_LABEL = 'È la ricevuta di registrazione';

const words = (text: string): number => text.split(/\s+/).filter((w) => w !== '').length;

/** The day in a file name, as `AAAAMMGG` or `GG-MM-AAAA`, as an ISO date; else `undefined`. */
function dayInName(name: string): string | undefined {
  const a = /(\d{4})(\d{2})(\d{2})/.exec(name);
  if (a !== null) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = /(\d{2})-(\d{2})-(\d{4})/.exec(name);
  return b === null ? undefined : `${b[3]}-${b[2]}-${b[1]}`;
}

/**
 * The names to offer for `file`, from the form it copies: forms by text score (at least
 * `MATCH_THRESHOLD`), each as signed and as to be signed; the signed first when the text came from
 * OCR or has fewer words than the form. Without text, the forms of the day the name carries.
 * `texts` is the text of each form's file; `taken` the names to avoid.
 */
export function suggestionsFor(
  file: { name: string; text?: FileText },
  forms: readonly FormLine[],
  texts: ReadonlyMap<ModuleKind, string>,
  taken: ReadonlySet<string> = new Set(),
): Suggestion[] {
  const text = file.text?.text.trim() ?? '';
  const day = text === '' ? dayInName(file.name) : undefined;
  const matches = forms
    .map((form) => {
      const formText = texts.get(form.kind) ?? '';
      const score = text === '' ? (day === form.on ? 1 : 0) : textScore(text, formText);
      return { form, score, fewer: text !== '' && words(text) < words(formText) };
    })
    .filter((m) => m.score >= MATCH_THRESHOLD)
    .sort((a, b) => b.score - a.score);
  // The file keeps its own type: a Word file is never offered a `.pdf` name (a `.doc` none).
  const ext = /\.(?:pdf|docx)$/i.exec(file.name)?.[0];
  if (ext === undefined) return [];
  // A receipt is told by its own words, so only a text layer counts, never OCR.
  const receipt: Suggestion[] =
    file.text?.source === 'pdf' && registrationReceipt(text) !== undefined
      ? [{ label: RECEIPT_LABEL, dismiss: true }]
      : [];
  const forForms = matches.flatMap(({ form, fewer }) => {
    const stem = formStem(form.file);
    if (stem === undefined) return [];
    const title = MODULE_TITLES[form.kind];
    const unsigned = {
      label: SIGNED_KINDS.includes(form.kind) ? `È «${title}» (da firmare)` : `È «${title}»`,
      name: freeName(`${stem}${ext}`, taken),
    };
    // Only a PDF is a signed copy (`moduleFileOf` refuses `_firmato.docx`).
    if (!SIGNED_KINDS.includes(form.kind) || !/\.pdf$/i.test(ext)) return [unsigned];
    const signed = {
      label: `È «${title}» firmato`,
      name: freeName(signedFileName(form.file), taken),
    };
    return file.text?.source === 'ocr' || fewer ? [signed, unsigned] : [unsigned, signed];
  });
  return [...receipt, ...forForms];
}

// shortcut: the store gives no modification time cheaply, so the cache is keyed on the path
// alone and lives until the app closes; key it on the modification time once the store has one.
const textCache = new Map<string, FileText>();

export async function cachedText(
  io: SettlementIo,
  backend: FileTextBackend,
  path: string,
): Promise<FileText | undefined> {
  const absolute = await io.store.absolutePath(path);
  if (!textCache.has(absolute)) {
    // A failed read is not kept: the file may only be syncing, or the reader busy.
    const read = await backend.read(absolute).catch(() => undefined);
    if (read === undefined) return undefined;
    textCache.set(absolute, read);
  }
  return textCache.get(absolute);
}

/** Whether the text of `file` can be read at all: false for an error and for `.doc` (plan 76). */
export async function fileReadable(
  io: SettlementIo,
  backend: FileTextBackend,
  tenancyId: string,
  file: string,
): Promise<boolean> {
  if (/\.doc$/i.test(file)) return false;
  const record = await folderOf(io, tenancyId);
  // The read is kept: `readSuggestions` right after reads nothing again.
  return (
    record !== undefined && (await cachedText(io, backend, `${record.path}/${file}`)) !== undefined
  );
}

/**
 * The names to offer for `file` of the folder of the stay: its text against the latest unsigned
 * form of each kind, `.docx` or `.pdf` (on the same day the `.docx`, as `formLines`).
 */
export async function readSuggestions(
  io: SettlementIo,
  backend: FileTextBackend,
  tenancyId: string,
  file: string,
): Promise<Suggestion[]> {
  const record = await folderOf(io, tenancyId);
  if (record === undefined) return [];
  const names = await io.store.list(record.path).catch(() => undefined);
  if (names === undefined) return [];
  const forms = formLines(names, record);
  const texts = new Map<ModuleKind, string>();
  for (const form of forms) {
    const read = await cachedText(io, backend, `${record.path}/${form.file}`);
    if (read !== undefined) texts.set(form.kind, read.text);
  }
  const text = await cachedText(io, backend, `${record.path}/${file}`);
  return suggestionsFor(
    { name: file, ...(text === undefined ? {} : { text }) },
    forms,
    texts,
    new Set(names),
  );
}

/** The folder of the stay; plan 94: never one in a folder of the owners, which is not read. */
async function folderOf(io: SettlementIo, tenancyId: string): Promise<TenantFolder | undefined> {
  const record = (await loadAll(io.store, 'tenantFolder', TenantFolderSchema)).records.find(
    (f) => f.id === tenancyId && f.deleted !== true,
  );
  const stay = (await loadAll(io.store, 'tenancy', TenancySchema)).records.find(
    (t) => t.id === tenancyId,
  );
  const apartment = (await loadAll(io.store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === stay?.apartmentId,
  );
  return record !== undefined &&
    apartment !== undefined &&
    inApartmentFolder(apartment, record.path)
    ? record
    : undefined;
}

export type RenameOutcome = 'renamed' | 'missing' | 'taken' | 'failed' | 'empty-left';

const RENAME_TEXT: Record<Exclude<RenameOutcome, 'empty-left'>, string> = {
  renamed: 'File rinominato.',
  missing: 'Il file non c’è più.',
  taken: 'C’è già un file con questo nome.',
  failed: 'Non è stato possibile rinominare il file.',
};
const RENAMED_NO_UNDO = 'File rinominato. Non si potrà annullare.';

/** One file name: no folder, no `..`, nothing Windows forbids. */
const SAFE_NAME = /^(?!\.\.?$)[^/\\<>:"|?*]+$/;

/** Renames `from` to `to` in the folder of the stay; never over a file, and remembered to undo. */
export async function renameFile(
  io: SettlementIo,
  tenancyId: string,
  from: string,
  to: string,
): Promise<{ outcome: RenameOutcome; text: string }> {
  const record = await folderOf(io, tenancyId);
  const done = (outcome: Exclude<RenameOutcome, 'empty-left'>) => ({
    outcome,
    text: RENAME_TEXT[outcome],
  });
  if (record === undefined || !SAFE_NAME.test(to) || [...to].some((c) => c < ' '))
    return done('failed');
  const moved = await io.store
    .moveFile(`${record.path}/${from}`, `${record.path}/${to}`)
    .catch(() => 'bad-default-folder' as const);
  if (moved === 'missing') return done('missing');
  if (moved === 'file-exists') return done('taken');
  // The new name was taken with an empty file and the rename failed: the app cannot delete it.
  if (moved === 'reserved-left') {
    return {
      outcome: 'empty-left',
      text: `Non è stato possibile rinominare il file (forse è aperto in un altro programma). È rimasto un file vuoto con il nome nuovo, «${to}»: toglilo tu e riprova.`,
    };
  }
  if (moved !== 'moved') return done('failed');
  // The file is moved already: a refused record leaves it moved, only «Annulla» is lost.
  // The old and the new path now hold other files: forget what was read there.
  for (const name of [from, to]) {
    textCache.delete(await io.store.absolutePath(`${record.path}/${name}`));
  }
  const saved = await saveFolder(io, tenancyId, () => ({ renamed: { from, to } }));
  return saved.status === 'refused'
    ? { outcome: 'renamed', text: RENAMED_NO_UNDO }
    : done('renamed');
}

/** «Non è un modulo»: the name is remembered and the file is not flagged again. */
export async function dismissFile(
  io: SettlementIo,
  tenancyId: string,
  name: string,
): Promise<{ ok: boolean }> {
  // Read inside the write: two «Non è un modulo» at once both stay.
  // That one name only: dismissing one file never silences the others.
  const saved = await saveFolder(io, tenancyId, (record) => ({
    known: [...(record?.known ?? []), name],
  }));
  return { ok: saved.status !== 'refused' };
}
