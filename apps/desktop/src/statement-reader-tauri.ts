/**
 * The file of «Importa estratto conto» inside the app (plans 71 and 94): the app's own command
 * `pick_statement` shows the system dialog from Rust, reads the table with the bundled Python
 * reader and the bytes again after it (a file changed meanwhile is refused), and gives back the
 * name, the table and the bytes: no path, so Robin keeps none (answer B of user1, 10 Dec 2026).
 */
import { invoke } from '@tauri-apps/api/core';
import { bodyChunks } from './import-pdfs-data';
import type { StatementFile } from './statement-import-data';

/**
 * `null` when nothing was picked; `undefined` when the file cannot be read (the reason is never
 * shown: it may have paths).
 */
export async function pickStatementFile(): Promise<StatementFile | null | undefined> {
  try {
    const body = bodyChunks(await invoke<ArrayBuffer | number[]>('pick_statement'));
    if (body === null) return null;
    const [name, table, bytes] = body.chunks;
    if (name === undefined || table === undefined || bytes === undefined) return undefined;
    const text = new TextDecoder();
    return {
      name: text.decode(name) || 'estratto.xlsx',
      bytes,
      table: JSON.parse(text.decode(table)) as unknown,
    };
  } catch {
    return undefined;
  }
}

/**
 * «Importa annualità conclusa» (plan 95): one owners' old Excel through the same command (the
 * dialog says «Excel»), its name and its sheets; the bytes are not kept and no path comes back.
 * `null` when nothing was picked, `undefined` when the file cannot be read.
 */
export async function pickOldWorkbook(): Promise<
  { name: string; table: unknown } | null | undefined
> {
  try {
    const body = bodyChunks(
      await invoke<ArrayBuffer | number[]>('pick_statement', { excel: true }),
    );
    if (body === null) return null;
    const [name, table] = body.chunks;
    if (name === undefined || table === undefined) return undefined;
    const text = new TextDecoder();
    return {
      name: text.decode(name) || 'lista.xlsx',
      table: JSON.parse(text.decode(table)) as unknown,
    };
  } catch {
    return undefined;
  }
}
