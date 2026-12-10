// Plans 87 and 94: the files picked for «Aggiungi bolletta», «Collega il PDF» and «Importa
// estratto conto», through the app's own commands: no path ever reaches the window.
import { describe, expect, it, vi } from 'vitest';

const tauri = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke }));

const { pickPdf, pickPdfs, pickTemplates } = await import('../src/pdf-pick-tauri');
const { pickOldWorkbook, pickStatementFile } = await import('../src/statement-reader-tauri');
const bytes = (text: string) => new TextEncoder().encode(text);
const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24];
const chunk = (data: Uint8Array) => [...u32(data.length), ...data];

describe('pickPdf and pickPdfs', () => {
  it('asks for one PDF or several, and gives names and bytes, nothing when none is picked', async () => {
    tauri.invoke.mockResolvedValueOnce(
      new Uint8Array([...u32(0), ...chunk(bytes('bolletta.pdf')), ...chunk(bytes('%PDF-1.7'))])
        .buffer,
    );
    expect(await pickPdf()).toEqual({ name: 'bolletta.pdf', bytes: bytes('%PDF-1.7') });
    expect(tauri.invoke).toHaveBeenLastCalledWith('pick_pdfs', { multiple: false });
    tauri.invoke.mockResolvedValueOnce(new ArrayBuffer(0));
    expect(await pickPdf()).toBeNull();
    tauri.invoke.mockResolvedValueOnce([]);
    expect(await pickPdfs()).toBeNull();
    expect(tauri.invoke).toHaveBeenLastCalledWith('pick_pdfs', { multiple: true });
  });

  it('asks for Word templates with the same command', async () => {
    tauri.invoke.mockResolvedValueOnce(new ArrayBuffer(0));
    expect(await pickTemplates()).toBeNull();
    expect(tauri.invoke).toHaveBeenLastCalledWith('pick_pdfs', { multiple: true, word: true });
  });

  it('says a file picked that was not read (not a PDF, too large)', async () => {
    tauri.invoke.mockResolvedValueOnce(new Uint8Array(u32(1)).buffer);
    expect(await pickPdf()).toBeUndefined();
  });
});

describe('pickStatementFile', () => {
  it('gives the name, the bytes and the table, never a path', async () => {
    const body = [
      ...chunk(bytes('Lista.xlsx')),
      ...chunk(bytes('{"sheets":[]}')),
      ...chunk(bytes('PK')),
    ];
    tauri.invoke.mockResolvedValueOnce(body);
    expect(await pickStatementFile()).toEqual({
      name: 'Lista.xlsx',
      bytes: bytes('PK'),
      table: { sheets: [] },
    });
    expect(tauri.invoke).toHaveBeenLastCalledWith('pick_statement');
    tauri.invoke.mockResolvedValueOnce(new ArrayBuffer(0));
    expect(await pickStatementFile()).toBeNull();
    tauri.invoke.mockRejectedValueOnce({ code: 'path-forbidden' });
    expect(await pickStatementFile()).toBeUndefined();
    tauri.invoke.mockResolvedValueOnce(body.slice(0, 10));
    expect(await pickStatementFile()).toBeUndefined();
  });
});

describe('pickOldWorkbook (plan 95)', () => {
  it('asks for an Excel with the same command, and gets the name and the table only', async () => {
    // No bytes come back for an old workbook (plan 95): two chunks.
    const body = [...chunk(bytes('Lista bollette.xlsx')), ...chunk(bytes('{"sheets":[]}'))];
    tauri.invoke.mockResolvedValueOnce(body);
    expect(await pickOldWorkbook()).toEqual({ name: 'Lista bollette.xlsx', table: { sheets: [] } });
    expect(tauri.invoke).toHaveBeenLastCalledWith('pick_statement', { excel: true });
    tauri.invoke.mockResolvedValueOnce(new ArrayBuffer(0));
    expect(await pickOldWorkbook()).toBeNull();
    tauri.invoke.mockRejectedValueOnce({ code: 'path-forbidden' });
    expect(await pickOldWorkbook()).toBeUndefined();
    tauri.invoke.mockResolvedValueOnce(body.slice(0, 10));
    expect(await pickOldWorkbook()).toBeUndefined();
  });
});
