/**
 * «Importa da un’altra cartella» (plan 94, answer B of user1, 10 Dec 2026): PDFs picked each time
 * from any folder are copied into the Da_smistare of an apartment, then follow the normal flow
 * (read, registered or «Da rivedere», filed in `Bollette`). The originals stay as they are; the
 * folder picked is never remembered (only names and bytes come here, never a path).
 */
import {
  BillSchema,
  assertSafeRelPath,
  freeName,
  hashBytes,
  holdsFile,
  inboxIndex,
  isArchived,
  loadAll,
} from '@bollette/core';
import type { Apartment, Store } from '@bollette/core';
import type { PickedPdf } from './bill-add-data';
import { inboxFolder } from './bills-folder-data';
import type { TauriStore } from './tauri-store';

export type ImportStore = Store & Pick<TauriStore, 'list' | 'fileSize' | 'writeNewFile'>;

/** What became of the PDFs picked, by count: never a name or a path in a message. */
export interface ImportReport {
  copied: number;
  /** The same bytes already in Da_smistare, or a bill already registered with them. */
  duplicate: number;
  /** A name ending in `_archivio`, left out as everywhere Robin looks (8 Dec 2026). */
  archived: number;
  /** Not read, not a PDF, or not written. */
  failed: number;
}

/** What `pick_pdfs` gives: the PDFs read, and how many of the files picked were not read. */
export interface PickedPdfs {
  files: PickedPdf[];
  unreadable: number;
}

/**
 * The body of `pick_pdfs` (`encode_picked` in Rust): the count of files not read, then for each
 * PDF the length and UTF-8 bytes of its name and the length and bytes of the file, lengths as u32
 * little-endian. Empty: nothing was picked. A body cut short throws.
 */
export function parsePicked(raw: ArrayBuffer | Uint8Array | number[]): PickedPdfs | null {
  // A raw response is an ArrayBuffer over the ipc: protocol; the postMessage fallback gives numbers.
  const body = raw instanceof ArrayBuffer ? raw : Uint8Array.from(raw).buffer;
  if (body.byteLength === 0) return null;
  const view = new DataView(body);
  let at = 0;
  const chunk = (): Uint8Array => {
    const length = view.getUint32(at, true);
    if (at + 4 + length > body.byteLength) throw new RangeError('pick_pdfs: body cut short');
    at += 4 + length;
    return new Uint8Array(body, at - length, length);
  };
  const unreadable = view.getUint32(0, true);
  at = 4;
  const files: PickedPdf[] = [];
  while (at < body.byteLength) {
    const name = new TextDecoder().decode(chunk());
    files.push({ name, bytes: chunk() });
  }
  return { files, unreadable };
}

/** The name of the copy: the one picked, without what Windows forbids, ending in `.pdf`. */
function copyName(picked: string): string {
  // Control characters too: Windows forbids them in names.
  // eslint-disable-next-line no-control-regex
  const forbidden = /[<>:"/\\|?*\u0000-\u001f]/g;
  const clean = picked.normalize('NFC').replace(forbidden, '_').trim();
  const name = /\.pdf$/i.test(clean) ? clean : `${clean}.pdf`;
  try {
    assertSafeRelPath(name);
    return name;
  } catch {
    // A name Windows changes or reserves (`CON.pdf`, `a .pdf`).
    return 'bolletta.pdf';
  }
}

/** The same bytes are in `dir` already: only a PDF of the same size is read (as plan 88 did). */
async function alreadyIn(
  store: ImportStore,
  dir: string,
  names: readonly string[],
  size: number,
  fileHash: string,
): Promise<boolean> {
  for (const name of names) {
    if (!/\.pdf$/i.test(name)) continue;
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
  const inbox = inboxFolder(apartment);
  const stateOf = await inboxIndex(store);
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
    if (
      stateOf(fileHash) === 'registered' ||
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

/** The first start of plan 94: the group has never had a bill (not even one undone). */
export async function noBillsYet(store: Store): Promise<boolean> {
  return (await loadAll(store, 'bill', BillSchema, { includeDeleted: true })).records.length === 0;
}

const count = (n: number, one: string, many: string): string =>
  n === 1 ? one : many.replace('#', String(n));

/** The message of an import; `unreadable`: the files the dialog gave that could not be read. */
export function importMessage(report: ImportReport, unreadable = 0): string {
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
          'Un PDF c’era già: non è stato copiato di nuovo.',
          '# PDF c’erano già: non sono stati copiati di nuovo.',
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
          'Un file non si è potuto copiare (non è un PDF o non si legge).',
          '# file non si sono potuti copiare (non sono PDF o non si leggono).',
        ),
    report.copied === 0 ? '' : 'I file scelti restano dove sono.',
  ];
  return sentences.filter((s) => s !== '').join(' ');
}
