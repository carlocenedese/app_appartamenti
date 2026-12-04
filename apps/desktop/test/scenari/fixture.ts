import { vi } from 'vitest';
import {
  ExtractionResultSchema,
  SupplierProfileSchema,
  apartmentFolder,
  createWorkspace,
  hashBytes,
  recordPath,
} from '@bollette/core';
import type { ExtractionResult } from '@bollette/core';
import { TauriStore } from '../../src/tauri-store';
import { MemoryFs } from '../helpers/memory-fs';

export const ROOT = '/Dropbox/Gruppo';
export const POD = 'IT001E12345678';
export const FOLDER = apartmentFolder('Appartamento Uno');
export const INBOX = `${ROOT}/${FOLDER}/Da_smistare`;
const source = { page: 1, box: [1, 2, 3, 4] as [number, number, number, number], text: 't' };
const field = (value: unknown) => ({ value, confidence: 'high', source });

export function reading(
  fileHash: string,
  fileName: string,
  status: ExtractionResult['status'] = 'riconosciuta',
  over: { amount?: number; start?: string; end?: string } = {},
): ExtractionResult {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: '0.1.0',
    fileHash,
    fileName,
    pages: 1,
    pageRange: [1, 1],
    status,
    profileId: 'prof-luce',
    profileRev: 1,
    kind: 'bill',
    documentKind: 'bill',
    category: 'elettricita',
    fields: {
      supplier: field('Fornitore Luce'),
      number: field(fileName),
      issueDate: field('2026-11-05'),
      dueDate: field('2026-11-25'),
      periodStart: field(over.start ?? '2026-10-01'),
      periodEnd: field(over.end ?? '2026-10-31'),
      amount: field(over.amount ?? 4620),
    },
    parts: [],
    identifiers: [{ kind: 'pod', value: POD }],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
  });
}

export async function world() {
  const fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  const store = new TauriStore(ROOT, fs);
  const readings = new Map<string, ExtractionResult>();
  let tick = 0,
    ids = 0;
  const clock = () => new Date(Date.UTC(2026, 10, 30, 8, 0, 0, tick++)).toISOString();
  const newId = () => `id-${String(ids++)}`;
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente Uno' } },
    [],
    () => '2026-11-13T10:00:00.000Z',
    () => `ws-op-${String(ids++)}`,
  );
  const put = (kind: string, record: Record<string, unknown> & { id: string }) =>
    store.writeJsonAtomic(recordPath(kind, record.id), { v: 1, rev: 1, ...record });
  await put('apartment', {
    id: 'apt-1',
    name: 'Appartamento Uno',
    locatore: 'L',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
    supplyCodes: [POD],
  });
  await put('tenancy', {
    id: 'ten-1',
    apartmentId: 'apt-1',
    tenantId: 't-1',
    from: '2025-01',
    monthlyRent: 40000,
    monthlyForfait: 5000,
  });
  await put(
    'supplierProfile',
    SupplierProfileSchema.parse({
      id: 'prof-luce',
      v: 1,
      rev: 1,
      supplier: 'Fornitore Luce',
      kind: 'bill',
      category: 'elettricita',
      status: 'confermato',
      autoRegister: true,
      validFrom: '2025-01-01',
      recognise: { allOf: ['Fornitore Luce'], noneOf: [] },
      fields: {},
      identifiers: [],
    }) as never,
  );
  const readPdf = vi.fn((input: { pdf: string }) => {
    const r = readings.get(input.pdf);
    return r === undefined ? Promise.reject(new Error('x')) : Promise.resolve(r);
  });
  async function putPdf(
    name: string,
    text: string,
    status?: ExtractionResult['status'],
    over = {},
    dir = INBOX,
  ) {
    const bytes = new TextEncoder().encode(text);
    fs.put(`${dir}/${name}`, bytes);
    readings.set(`${dir}/${name}`, reading(await hashBytes(bytes), name, status, over));
    return bytes;
  }
  const io = () => ({ store, readPdf, profileId: 'u-1', clock, newId });
  const mio = () => ({ store, profileId: 'u-1', clock, newId });
  const who = { profileId: 'u-1', clock, newId };
  return { fs, store, readings, readPdf, put, putPdf, io, mio, who, clock, newId };
}

export type World = Awaited<ReturnType<typeof world>>;

/** Throws on `undefined`, so a test fails with a clear message instead of using `!`. */
export function must<T>(value: T | undefined, what = 'value'): T {
  if (value === undefined) throw new Error(`expected ${what} to be defined`);
  return value;
}
