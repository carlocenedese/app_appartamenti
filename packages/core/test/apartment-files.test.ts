import { describe, expect, it } from 'vitest';
import { listApartmentFiles, recordPath, recordSchemas } from '../src/index';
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
  it('lists the files of the own, rent and bills folders of each apartment, read only', async () => {
    const store = new MemoryStore();
    await put(store, 'apartment', apartment('a1', 'Uno'));
    await put(store, 'apartment', apartment('a2', 'Due'));
    await put(store, 'moduleTemplate', {
      id: 'a1',
      templates: {},
      rentFolder: 'Affitti',
      billsFolder: 'Uno/Bollette proprietari',
    });
    // The rent folder is shared by the two apartments.
    await put(store, 'moduleTemplate', { id: 'a2', templates: {}, rentFolder: 'Affitti' });
    for (const path of [
      'Uno/Contratti/user2/contratto.pdf',
      'Uno/Da_smistare/luce.pdf',
      'Uno/Bollette proprietari/2026-2027/gas.pdf',
      'Uno/proroga_archivio.pdf',
      'Uno/.DS_Store',
      'Affitti/ricevuta.pdf',
      'Affitti/Vecchi_archivio/vecchio.pdf',
      'Due/nota.txt',
      'Altro/fuori.pdf',
    ]) {
      store.putRaw(path, 'x');
    }
    const before = (await store.list('_app/dati/apartment')).length;
    expect(await listApartmentFiles(store)).toEqual([
      { apartmentId: 'a1', path: 'Affitti/ricevuta.pdf', name: 'ricevuta.pdf', folder: 'rent' },
      {
        apartmentId: 'a1',
        // Under the own folder too: listed once, as its first folder.
        path: 'Uno/Bollette proprietari/2026-2027/gas.pdf',
        name: 'gas.pdf',
        folder: 'own',
      },
      {
        apartmentId: 'a1',
        path: 'Uno/Contratti/user2/contratto.pdf',
        name: 'contratto.pdf',
        folder: 'own',
      },
      { apartmentId: 'a1', path: 'Uno/Da_smistare/luce.pdf', name: 'luce.pdf', folder: 'own' },
      { apartmentId: 'a2', path: 'Affitti/ricevuta.pdf', name: 'ricevuta.pdf', folder: 'rent' },
      { apartmentId: 'a2', path: 'Due/nota.txt', name: 'nota.txt', folder: 'own' },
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
});
