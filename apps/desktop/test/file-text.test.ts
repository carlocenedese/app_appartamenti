import { describe, expect, it } from 'vitest';
import { createFileTextBackend } from '../src/file-text-tauri';

const ok = (json: string) => createFileTextBackend(() => Promise.resolve(json));

describe('file text backend', () => {
  it('returns a valid result and sends the path as `file`', async () => {
    let seen: unknown;
    const backend = createFileTextBackend((command, args) => {
      seen = [command, args];
      return Promise.resolve('{"text":"Modulo di prova","source":"ocr"}');
    });
    await expect(backend.read('/c/a.pdf')).resolves.toEqual({
      text: 'Modulo di prova',
      source: 'ocr',
    });
    expect(seen).toEqual(['read_file_text', { file: '/c/a.pdf' }]);
    await backend.read('/c/a.pdf', { ocr: false });
    expect(seen).toEqual(['read_file_text', { file: '/c/a.pdf', ocr: false }]);
  });

  it.each([
    'not json',
    '{"text":"x"}',
    '{"text":"x","source":"xlsx"}',
    '{"text":1,"source":"pdf"}',
    '{"text":"x","source":"pdf","extra":1}',
  ])('refuses invalid JSON %s', async (json) => {
    await expect(ok(json).read('/c/a.pdf')).rejects.toEqual({ code: 'invalid-result' });
  });

  it('turns a command error into a bare code', async () => {
    const failing = (error: unknown) => createFileTextBackend(() => Promise.reject(error));
    await expect(
      failing({ code: 'exit-code', message: 'Lettura non riuscita.' }).read('/c/a.pdf'),
    ).rejects.toEqual({ code: 'exit-code' });
    await expect(failing('/c/secret path').read('/c/a.pdf')).rejects.toEqual({ code: 'internal' });
  });
});
