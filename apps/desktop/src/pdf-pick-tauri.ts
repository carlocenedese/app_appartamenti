/**
 * The PDF of «Aggiungi bolletta» and «Collega il PDF» inside the app (plan 87): the system
 * dialog, which adds the file picked to the file scope, then its bytes, as «Importa estratto
 * conto» does (statement-reader-tauri.ts).
 */
import { open } from '@tauri-apps/plugin-dialog';
import { readFile } from '@tauri-apps/plugin-fs';
import type { PickedPdf } from './bill-add-data';

/** `null` when nothing was picked; `undefined` when the file cannot be read (no path shown). */
export async function pickPdf(): Promise<PickedPdf | null | undefined> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (typeof path !== 'string') return null;
  try {
    return { name: path.split(/[\\/]/).at(-1) ?? 'bolletta.pdf', bytes: await readFile(path) };
  } catch {
    return undefined;
  }
}
