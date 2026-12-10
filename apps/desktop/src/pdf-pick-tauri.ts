/**
 * The PDF of «Aggiungi bolletta» and «Collega il PDF» inside the app (plan 87): the system
 * dialog, which adds the file picked to the file scope, then its bytes, as «Importa estratto
 * conto» does (statement-reader-tauri.ts).
 */
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { readFile } from '@tauri-apps/plugin-fs';
import type { PickedPdf } from './bill-add-data';
import { parsePicked } from './import-pdfs-data';
import type { PickedPdfs } from './import-pdfs-data';

/**
 * «Importa da un’altra cartella» (plan 94): several PDFs picked in the dialog the app's own command
 * `pick_pdfs` shows, so nothing picked enters the file scope and no path is ever stored; `null`
 * when nothing was picked. `unreadable`: the files that were not read (not a PDF, too large).
 */
export async function pickPdfs(): Promise<PickedPdfs | null> {
  return parsePicked(await invoke<ArrayBuffer | number[]>('pick_pdfs'));
}

/** `null` when nothing was picked; `undefined` when the file cannot be read (no path shown). */
export async function pickPdf(): Promise<PickedPdf | null | undefined> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (typeof path !== 'string') return null;
  let bytes: Uint8Array;
  try {
    bytes = await readFile(path);
  } catch {
    return undefined;
  }
  // The dialog filters by name only: a PDF starts with «%PDF-».
  const head = '%PDF-';
  if ([...head].some((c, i) => bytes[i] !== c.charCodeAt(0))) return undefined;
  return { name: path.split(/[\\/]/).at(-1) ?? 'bolletta.pdf', bytes };
}
