/**
 * The file of «Importa estratto conto» inside the app (plan 71): the system dialog, which adds
 * the file picked to the file scope, then its bytes and the table of the bundled Python reader
 * (`read_statement_table`). The bytes are read again after Python: a file changed meanwhile is
 * not imported, as on the command line.
 */
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { readFile } from '@tauri-apps/plugin-fs';
import type { StatementFile } from './statement-import-data';

export async function pickStatement(): Promise<string | null> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'Estratto conto', extensions: ['xlsx'] }],
  });
  return typeof path === 'string' ? path : null;
}

/** The file, or `undefined` when it cannot be read (the reason is never shown: it has paths). */
export async function readStatementFile(path: string): Promise<StatementFile | undefined> {
  try {
    const bytes = await readFile(path);
    const table: unknown = JSON.parse(await invoke<string>('read_statement_table', { file: path }));
    const again = await readFile(path);
    if (again.length !== bytes.length || again.some((b, i) => b !== bytes[i])) return undefined;
    return { name: path.split(/[\\/]/).at(-1) ?? 'estratto.xlsx', bytes, table };
  } catch {
    return undefined;
  }
}
