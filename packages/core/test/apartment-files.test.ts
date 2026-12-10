import { describe, expect, it } from 'vitest';
import { APARTMENT_FILE_LIMITS, listApartmentFiles, recordPath, recordSchemas } from '../src/index';
import type { RecordKind } from '../src/index';
import { MemoryStore } from './helpers/memory-store';

// Invented records only (plan 85).
async function put(store: MemoryStore, kind: RecordKind, record: Record<string, unknown>) {
  await store.writeJsonAtomic(
    recordPath(kind, String(record.id)),
    recordSchemas[kind].parse({ v: 1, rev: 1, ...record }),
  );
}
const apartment = (id: string, name: string) => ({
  id,
  name,
  locatore: 'user1',
  posti: 2,
  annualitaStart: { month: 10, day: 1 },
  condoDifferenceTo: 'owner',
});

describe('listApartmentFiles', () => {
  it('lists the files of the own folder of each apartment only, read only (plan 94)', async () => {
    const store = new MemoryStore();
    await put(store, 'apartment', apartment('a1', 'Uno'));
    await put(store, 'apartment', apartment('a2', 'Due'));
    // Folders of the owners chosen before plan 94: never read again.
    await put(store, 'moduleTemplate', {
      id: 'a1',
      templates: {},
      rentFolder: 'Affitti',
      billsFolder: 'Bollette proprietari',
    });
    await put(store, 'moduleTemplate', { id: 'a2', templates: {}, rentFolder: 'Affitti' });
    for (const path of [
      'Uno/Contratti/user2/contratto.pdf',
      'Uno/Da_smistare/luce.pdf',
      'Uno/Bollette/Gas/2026/gas.pdf',
      'Bollette proprietari/2026-2027/gas.pdf',
      'Uno/proroga_archivio.pdf',
      'Uno/.DS_Store',
      'Affitti/ricevuta.pdf',
      'Affitti/Vecchi_archivio/vecchio.pdf',
      // A numbered folder is archived by its whole name (review I3).
      'Uno/08.Vecchie_archivio/x.pdf',
      'Due/nota.txt',
      'Altro/fuori.pdf',
    ]) {
      store.putRaw(path, 'x');
    }
    const before = (await store.list('_app/dati/apartment')).length;
    expect(await listApartmentFiles(store)).toEqual([
      { apartmentId: 'a1', path: 'Uno/Bollette/Gas/2026/gas.pdf', name: 'gas.pdf' },
      { apartmentId: 'a1', path: 'Uno/Contratti/user2/contratto.pdf', name: 'contratto.pdf' },
      { apartmentId: 'a1', path: 'Uno/Da_smistare/luce.pdf', name: 'luce.pdf' },
      { apartmentId: 'a2', path: 'Due/nota.txt', name: 'nota.txt' },
    ]);
    expect((await store.list('_app/dati/apartment')).length).toBe(before);
  });

  it('gives nothing for a folder that is not there, and stops four folders down', async () => {
    const store = new MemoryStore();
    await put(store, 'apartment', apartment('a1', 'Uno'));
    store.putRaw('Uno/1/2/3/4/quarto.pdf', 'x');
    store.putRaw('Uno/1/2/3/4/5/quinto.pdf', 'x');
    expect((await listApartmentFiles(store)).map((f) => f.name)).toEqual(['quarto.pdf']);
    expect(await listApartmentFiles(new MemoryStore())).toEqual([]);
  });

  it('stops the walk at the files and folders it may read (review I1)', async () => {
    expect(APARTMENT_FILE_LIMITS).toEqual({ depth: 4, folders: 300, files: 2000 });
    const store = new MemoryStore();
    await put(store, 'apartment', apartment('a1', 'Uno'));
    for (let i = 0; i < 2001; i += 1) store.putRaw(`Uno/f${String(i).padStart(4, '0')}.pdf`, 'x');
    store.putRaw('Uno/Sotto/g.pdf', 'x');
    const read: string[] = [];
    const counting = Object.assign(Object.create(store) as MemoryStore, {
      list: (dir: string) => {
        read.push(dir);
        return store.list(dir);
      },
      listFolders: (dir: string) => {
        read.push(`${dir}/`);
        return store.listFolders(dir);
      },
    });
    const found = await listApartmentFiles(counting);
    expect(found).toHaveLength(2000);
    expect(found.at(-1)?.name).toBe('f1999.pdf');
    // Full after the first folder: its folders are never asked for, nor read.
    expect(read.filter((d) => d.startsWith('Uno'))).toEqual(['Uno']);

    const few = new MemoryStore();
    await put(few, 'apartment', apartment('a1', 'Uno'));
    for (const path of ['Uno/a/1.pdf', 'Uno/b/2.pdf', 'Uno/c/3.pdf']) few.putRaw(path, 'x');
    expect(
      (await listApartmentFiles(few, { depth: 4, folders: 3, files: 10 })).map((f) => f.name),
    ).toEqual(['1.pdf', '2.pdf']);
  });
});
