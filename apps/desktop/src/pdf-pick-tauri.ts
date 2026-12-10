/**
 * The PDFs picked inside the app (plans 87 and 94): «Importa da un’altra cartella» (several),
 * «Aggiungi bolletta» and «Collega il PDF» (one). The app's own command `pick_pdfs` shows the
 * system dialog from Rust and gives back names and bytes only, so nothing picked enters the file
 * scope and Robin keeps no path (answer B of user1, 10 Dec 2026).
 */
import { invoke } from '@tauri-apps/api/core';
import type { PickedPdf } from './bill-add-data';
import { parsePicked } from './import-pdfs-data';
import type { PickedPdfs } from './import-pdfs-data';

/** Several PDFs; `null` when nothing was picked. `unreadable`: the files that were not read. */
export async function pickPdfs(): Promise<PickedPdfs | null> {
  return parsePicked(await invoke<ArrayBuffer | number[]>('pick_pdfs', { multiple: true }));
}

/** `null` when nothing was picked; `undefined` when the file cannot be read (no path shown). */
export async function pickPdf(): Promise<PickedPdf | null | undefined> {
  const picked = parsePicked(
    await invoke<ArrayBuffer | number[]>('pick_pdfs', { multiple: false }),
  );
  return picked === null ? null : picked.files[0];
}

/** «Importa modelli» (R521 (b)): Word files, as `pickPdfs`; `null` when nothing was picked. */
export async function pickTemplates(): Promise<PickedPdfs | null> {
  return parsePicked(
    await invoke<ArrayBuffer | number[]>('pick_pdfs', { multiple: true, word: true }),
  );
}
