/**
 * The plain text of a PDF, DOCX or DOC (plan 76): the Rust command `read_file_text` runs the
 * bundled `python -I -m bollette_pdf text`; its JSON is validated here. The text is never logged
 * and a failure carries only a code (the command's `{ code, message }` can hold nothing of it).
 */
import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';

export const FileTextSchema = z.strictObject({
  text: z.string(),
  source: z.enum(['pdf', 'ocr', 'docx']),
});
export type FileText = z.infer<typeof FileTextSchema>;

/** Reads one file by absolute path; rejects with `{ code }`. `ocr: false` reads the text layer only. */
export interface FileTextBackend {
  read(absolutePath: string, options?: { ocr?: boolean }): Promise<FileText>;
}

/** What a rejection carries: only the code of the Rust command, or `invalid-result`/`internal`. */
export interface FileTextRefusal {
  code: string;
}

/** The backend over an `invoke`-like function; tests give a fake one. */
export function createFileTextBackend(
  call: (command: string, args: { file: string; ocr?: false }) => Promise<string>,
): FileTextBackend {
  return {
    async read(absolutePath, options) {
      let raw: string;
      try {
        raw = await call(
          'read_file_text',
          options?.ocr === false ? { file: absolutePath, ocr: false } : { file: absolutePath },
        );
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        throw { code: typeof code === 'string' ? code : 'internal' } satisfies FileTextRefusal;
      }
      try {
        return FileTextSchema.parse(JSON.parse(raw));
      } catch {
        throw { code: 'invalid-result' } satisfies FileTextRefusal;
      }
    },
  };
}

export const tauriFileTextBackend: FileTextBackend = createFileTextBackend((command, args) =>
  invoke<string>(command, args),
);
