// Plan 87: the PDF picked for «Aggiungi bolletta» and «Collega il PDF».
import { describe, expect, it, vi } from 'vitest';

const tauri = vi.hoisted(() => ({ open: vi.fn(), readFile: vi.fn() }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: tauri.open }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readFile: tauri.readFile }));

const { pickPdf } = await import('../src/pdf-pick-tauri');
const bytes = (text: string) => new TextEncoder().encode(text);

describe('pickPdf', () => {
  it('gives the name and the bytes of a PDF, nothing when none is picked', async () => {
    tauri.open.mockResolvedValueOnce('/Utente/Scaricati/bolletta.pdf');
    tauri.readFile.mockResolvedValueOnce(bytes('%PDF-1.7 ...'));
    expect(await pickPdf()).toEqual({ name: 'bolletta.pdf', bytes: bytes('%PDF-1.7 ...') });
    tauri.open.mockResolvedValueOnce(null);
    expect(await pickPdf()).toBeNull();
  });

  it('refuses a file that is not a PDF, whatever its name', async () => {
    tauri.open.mockResolvedValueOnce('C:\\Utente\\finto.pdf');
    tauri.readFile.mockResolvedValueOnce(bytes('PK\u0003\u0004 non un pdf'));
    expect(await pickPdf()).toBeUndefined();
    tauri.open.mockResolvedValueOnce('C:\\Utente\\sparito.pdf');
    tauri.readFile.mockRejectedValueOnce(new Error('gone'));
    expect(await pickPdf()).toBeUndefined();
  });
});
