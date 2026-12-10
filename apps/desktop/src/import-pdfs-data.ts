/**
 * «Importa da un’altra cartella» (plan 94, answer B of user1, 10 Dec 2026): PDFs picked each time
 * from any folder are copied into the Da_smistare of an apartment, then follow the normal flow
 * (read, registered or «Da rivedere», filed in `Bollette`). The originals stay as they are; the
 * folder picked is never remembered (only names and bytes come here, never a path).
 */
import {
  ApartmentSchema,
  BillSchema,
  PendingDocumentSchema,
  assertSafeRelPath,
  freeName,
  hashBytes,
  holdsFile,
  inboxIndex,
  isArchived,
  loadAll,
  moduleFileOf,
  refuseNewerData,
  writesBlocked,
} from '@bollette/core';
import type { Apartment, Store } from '@bollette/core';
import type { PickedPdf } from './bill-add-data';
import { inboxFolder } from './bills-folder-data';
import { TEMPLATES_FOLDER } from './documents';
import type { TauriStore } from './tauri-store';

export type ImportStore = Store & Pick<TauriStore, 'list' | 'fileSize' | 'writeNewFile'>;

/** What became of the PDFs picked, by count: never a name or a path in a message. */
export interface ImportReport {
  copied: number;
  /** The same bytes already in Da_smistare, or a file registered or set aside (`inboxIndex`). */
  duplicate: number;
  /** A name ending in `_archivio`, left out as everywhere Robin looks (8 Dec 2026). */
  archived: number;
  /** Not read, not a PDF, or not written. */
  failed: number;
  /** Plan 94 (review I5): nothing copied, as every other writer refuses: the reason in words. */
  refused?: string;
}

/** What `pick_pdfs` gives: the PDFs read, and how many of the files picked were not read. */
export interface PickedPdfs {
  files: PickedPdf[];
  unreadable: number;
}

/**
 * The chunks of a body of the app's own commands `pick_pdfs` and `pick_statement`, from byte
 * `from`: each a length (u32, little-endian) and its bytes (`push_chunk` in Rust). Empty: nothing
 * was picked (`null`). A body cut short throws.
 */
export function bodyChunks(
  raw: ArrayBuffer | Uint8Array | number[],
  from = 0,
): { head: DataView; chunks: Uint8Array[] } | null {
  // A raw response is an ArrayBuffer over the ipc: protocol; the postMessage fallback gives numbers.
  const body = raw instanceof ArrayBuffer ? raw : Uint8Array.from(raw).buffer;
  if (body.byteLength === 0) return null;
  const head = new DataView(body);
  const chunks: Uint8Array[] = [];
  for (let at = from; at < body.byteLength;) {
    const length = head.getUint32(at, true);
    if (at + 4 + length > body.byteLength) throw new RangeError('body cut short');
    chunks.push(new Uint8Array(body, at + 4, length));
    at += 4 + length;
  }
  return { head, chunks };
}

/**
 * The body of `pick_pdfs` (`encode_picked` in Rust): the count of files not read (u32), then the
 * name (UTF-8) and the bytes of each PDF, as chunks. Empty: nothing was picked.
 */
export function parsePicked(raw: ArrayBuffer | Uint8Array | number[]): PickedPdfs | null {
  const body = bodyChunks(raw, 4);
  if (body === null) return null;
  const files: PickedPdf[] = [];
  for (let i = 0; i + 1 < body.chunks.length; i += 2) {
    const [name, bytes] = [body.chunks[i], body.chunks[i + 1]];
    if (name !== undefined && bytes !== undefined) {
      files.push({ name: new TextDecoder().decode(name), bytes });
    }
  }
  if (body.chunks.length % 2 !== 0) throw new RangeError('body cut short');
  return { files, unreadable: body.head.getUint32(0, true) };
}

const BLOCKED = 'La cartella va controllata: per ora non si può scrivere.';
const NEWER = 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.';

/** Why nothing can be written now, in the words of the other writers; `undefined`: it can. */
async function refusal(store: Store): Promise<string | undefined> {
  if (await writesBlocked(store)) return BLOCKED;
  try {
    await refuseNewerData(store);
    return undefined;
  } catch {
    return NEWER;
  }
}

/** The name of the copy: the one picked, without what Windows forbids, ending in `.<ext>`. */
function copyName(picked: string, ext = 'pdf', fallback = 'bolletta'): string {
  // Control characters too: Windows forbids them in names.
  // eslint-disable-next-line no-control-regex
  const forbidden = /[<>:"/\\|?*\u0000-\u001f]/g;
  const clean = picked.normalize('NFC').replace(forbidden, '_').trim();
  const name = clean.toLowerCase().endsWith(`.${ext}`) ? clean : `${clean}.${ext}`;
  try {
    assertSafeRelPath(name);
    return name;
  } catch {
    // A name Windows changes or reserves (`CON.pdf`, `a .pdf`).
    return `${fallback}.${ext}`;
  }
}

/** The same bytes are in `dir` already: only a file of the same size is read (as plan 88 did). */
async function alreadyIn(
  store: ImportStore,
  dir: string,
  names: readonly string[],
  size: number,
  fileHash: string,
  ext = 'pdf',
): Promise<boolean> {
  for (const name of names) {
    if (!name.toLowerCase().endsWith(`.${ext}`)) continue;
    if ((await store.fileSize(`${dir}/${name}`).catch(() => undefined)) !== size) continue;
    if (await holdsFile(store, `${dir}/${name}`, fileHash)) return true;
  }
  return false;
}

/**
 * Copies `picked` into the Da_smistare of `apartment`: never over a file (`(2)` after the name),
 * never a second copy of the same bytes, never a PDF of a bill already registered.
 */
export async function importPdfs(
  store: ImportStore,
  apartment: Pick<Apartment, 'name'>,
  picked: readonly PickedPdf[],
): Promise<ImportReport> {
  const report: ImportReport = { copied: 0, duplicate: 0, archived: 0, failed: 0 };
  const refused = await refusal(store);
  if (refused !== undefined) return { ...report, refused };
  const inbox = inboxFolder(apartment);
  const stateOf = await inboxIndex(store);
  // A file registered in part with another part still waiting (re-review m1): its PDF may be gone.
  const waitingHashes = new Set(
    (await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records.map((d) => d.fileHash),
  );
  for (const pdf of picked) {
    if (isArchived(pdf.name)) {
      report.archived += 1;
      continue;
    }
    // The dialog filters by name only: a PDF starts with «%PDF» (Rust checks «%PDF-» too).
    if (![...'%PDF'].every((c, i) => pdf.bytes[i] === c.charCodeAt(0))) {
      report.failed += 1;
      continue;
    }
    const fileHash = await hashBytes(pdf.bytes);
    const names = await store.list(inbox).catch(() => [] as string[]);
    // Registered (whole, or by parts with none waiting) or set aside by a person: reading it again
    // would do nothing (review M4). A document waiting or undone is copied: its PDF may be gone
    // (one in the owners' Da_smistare, R521), and the reading finds it again; the same bytes here
    // are skipped below.
    const state = stateOf(fileHash);
    if (
      state === 'registered' ||
      (state === 'partial' && !waitingHashes.has(fileHash)) ||
      state === 'dismissed' ||
      (await alreadyIn(store, inbox, names, pdf.bytes.length, fileHash))
    ) {
      report.duplicate += 1;
      continue;
    }
    const target = `${inbox}/${freeName(copyName(pdf.name), new Set(names))}`;
    const written = await store.writeNewFile(target, pdf.bytes).catch(() => 'failed' as const);
    if (written === 'written') report.copied += 1;
    else report.failed += 1;
  }
  return report;
}

/**
 * «Importa modelli» (R521, answer (b) of user1): copies the Word files picked into `Modelli`, the
 * only folder Robin looks for templates in: never over a file (`(2)` after the name), never a
 * second copy of the same bytes, never what is not a Word file (a `.docx` is a zip, «PK»).
 */
export async function importTemplates(
  store: ImportStore,
  picked: readonly PickedPdf[],
): Promise<ImportReport> {
  const report: ImportReport = { copied: 0, duplicate: 0, archived: 0, failed: 0 };
  const refused = await refusal(store);
  if (refused !== undefined) return { ...report, refused };
  for (const file of picked) {
    if (![0x50, 0x4b, 3, 4].every((b, i) => file.bytes[i] === b)) {
      report.failed += 1;
      continue;
    }
    const names = await store.list(TEMPLATES_FOLDER).catch(() => [] as string[]);
    const fileHash = await hashBytes(file.bytes);
    if (await alreadyIn(store, TEMPLATES_FOLDER, names, file.bytes.length, fileHash, 'docx')) {
      report.duplicate += 1;
      continue;
    }
    // A name the list of templates shows: not hidden, not the name of a form made (re-review m6).
    const plain = copyName(file.name.replace(/^[.~$]+/, ''), 'docx', 'modello');
    const shown = moduleFileOf(plain) === undefined ? plain : 'modello.docx';
    const name = freeName(shown, new Set(names));
    const written = await store
      .writeNewFile(`${TEMPLATES_FOLDER}/${name}`, file.bytes)
      .catch(() => 'failed' as const);
    if (written === 'written') report.copied += 1;
    else report.failed += 1;
  }
  return report;
}

/** The message of «Importa modelli»: counts only, never a name or a path. */
export function templatesMessage(report: ImportReport, unreadable = 0): string {
  if (report.refused !== undefined) return report.refused;
  const failed = report.failed + unreadable;
  return [
    report.copied === 0
      ? 'Nessun modello copiato.'
      : count(
          report.copied,
          'Robin ha copiato un modello in Modelli.',
          'Robin ha copiato # modelli in Modelli.',
        ),
    report.duplicate === 0
      ? ''
      : count(
          report.duplicate,
          'Un modello c’era già: non è stato copiato.',
          '# modelli c’erano già: non sono stati copiati.',
        ),
    failed === 0
      ? ''
      : count(
          failed,
          'Un file non si è potuto copiare (non è un file Word, non si legge o è troppo grande).',
          '# file non si sono potuti copiare (non sono file Word, non si leggono o sono troppo grandi).',
        ),
    'I file scelti restano dove sono.',
  ]
    .filter((t) => t !== '')
    .join(' ');
}

/**
 * The first start of plan 94, apartment by apartment (review I1): the ids of the apartments that
 * have never had a bill (not even one undone), so one added later still gets the offer.
 */
export async function apartmentsWithoutBills(store: Store): Promise<Set<string>> {
  const [apartments, bills] = await Promise.all([
    loadAll(store, 'apartment', ApartmentSchema),
    loadAll(store, 'bill', BillSchema, { includeDeleted: true }),
  ]);
  const billed = new Set(bills.records.map((b) => b.apartmentId));
  return new Set(apartments.records.map((a) => a.id).filter((id) => !billed.has(id)));
}

const count = (n: number, one: string, many: string): string =>
  n === 1 ? one : many.replace('#', String(n));

/** The message of an import; `unreadable`: the files the dialog gave that could not be read. */
export function importMessage(report: ImportReport, unreadable = 0): string {
  if (report.refused !== undefined) return report.refused;
  const failed = report.failed + unreadable;
  const sentences = [
    report.copied === 0
      ? 'Nessun PDF copiato.'
      : count(
          report.copied,
          'Robin ha copiato un PDF in Da_smistare.',
          'Robin ha copiato # PDF in Da_smistare.',
        ),
    report.duplicate === 0
      ? ''
      : count(
          report.duplicate,
          'Un PDF c’era già o Robin lo conosce già: non è stato copiato.',
          '# PDF c’erano già o Robin li conosce già: non sono stati copiati.',
        ),
    report.archived === 0
      ? ''
      : count(
          report.archived,
          'Un file finisce con _archivio: lasciato fuori.',
          '# file finiscono con _archivio: lasciati fuori.',
        ),
    failed === 0
      ? ''
      : count(
          failed,
          'Un file non si è potuto copiare (non è un PDF, non si legge o è troppo grande).',
          '# file non si sono potuti copiare (non sono PDF, non si leggono o sono troppo grandi).',
        ),
    report.copied === 0 ? '' : 'I file scelti restano dove sono.',
  ];
  return sentences.filter((s) => s !== '').join(' ');
}
