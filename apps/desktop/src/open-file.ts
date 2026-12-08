/**
 * Opening a file or folder of the group with the system app (plan 79): the Rust command
 * `open_path` checks the path (inside the picked folder, only a PDF, an XLSX or a folder) and
 * opens it. A refusal is said with a fixed sentence: never the path nor the command's text.
 */
import { invoke } from '@tauri-apps/api/core';
import { holdsFile } from '@bollette/core';
import type { Store } from '@bollette/core';
import type { ActionOutcome } from './settlement-data';
import type { TauriStore } from './tauri-store';

export const NOT_OPENED = 'Robin non ha potuto aprirlo: forse è stato spostato o rinominato.';
export const NOT_FILED = 'Il PDF di questa bolletta non è dove Robin l’ha archiviato.';

/** A PDF Robin filed: opened only if the file at `path` is still that PDF (R502). */
export interface FiledDocument {
  path: string;
  fileHash: string;
}

export type OpenStore = Pick<TauriStore, 'absolutePath'> & Pick<Store, 'readBytes'>;

export interface Opener {
  /** `path` relative to the folder of the group. */
  open(store: OpenStore, path: string): Promise<ActionOutcome>;
  openFiled(store: OpenStore, document: FiledDocument): Promise<ActionOutcome>;
}

/** The opener over an `invoke`-like function; tests give a fake one. */
export function createOpener(
  call: (command: 'open_path', args: { path: string }) => Promise<unknown>,
): Opener {
  const open = async (store: OpenStore, path: string): Promise<ActionOutcome> => {
    try {
      await call('open_path', { path: await store.absolutePath(path) });
      return { ok: true, text: '' };
    } catch {
      return { ok: false, text: NOT_OPENED };
    }
  };
  return {
    open,
    openFiled: async (store, document) =>
      (await holdsFile(store, document.path, document.fileHash))
        ? open(store, document.path)
        : { ok: false, text: NOT_FILED },
  };
}

export const tauriOpener: Opener = createOpener((command, args) => invoke(command, args));
