// Plan 93 (answer 20 of user1, «un salvataggio = un'operazione»): several commands, one operation.
import { describe, expect, it } from 'vitest';
import {
  ApartmentSchema,
  ContractSchema,
  commitDraft,
  draftStore,
  loadAll,
  readJournal,
  saveApartment,
  saveContract,
  undoByHand,
} from '../src/index';
import type { YearMonth } from '../src/index';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const flat = {
  id: 'apt-a',
  name: 'Appartamento A',
  locatore: 'user1',
  posti: 2,
  annualitaStart: { month: 10, day: 1 },
  condoDifferenceTo: 'owner',
} as const;
const contract = {
  id: 'c-1',
  apartmentId: 'apt-a',
  type: '4+4',
  start: '2026-10' as YearMonth,
  end: '2030-09' as YearMonth,
  settlement: 'annuale',
} as const;

describe('draftStore and commitDraft (plan 93)', () => {
  it('writes what the commands wrote in the draft as one operation, and one undo takes it back', async () => {
    const store = new MemoryStore();
    const newId = ids('x');
    const draft = draftStore(store);
    expect((await saveApartment(draft, flat, 'p1', clock, newId)).status).toBe('created');
    // The contract checks the apartment the draft holds.
    expect((await saveContract(draft, contract, 'p1', clock, newId)).status).toBe('saved');
    // The same record twice: one change, from what is on disk to the last.
    expect(
      (await saveApartment(draft, { id: 'apt-a', address: 'Via Finta' }, 'p1', clock, newId))
        .status,
    ).toBe('updated');
    expect((await readJournal(store)).operations).toEqual([]);
    expect(await store.list('_app/dati/apartment')).toEqual([]);

    const op = await commitDraft(
      store,
      draft,
      { profileId: 'p1', kind: 'apartment.create', apartmentId: 'apt-a', summary: 'Prova.' },
      clock,
      newId,
    );
    expect(op?.changes.map((c) => [c.path, c.before, (c.after as { rev: number }).rev])).toEqual([
      ['_app/dati/apartment/apt-a.json', undefined, 1],
      ['_app/dati/contract/c-1.json', undefined, 1],
    ]);
    expect((await readJournal(store)).operations.map((o) => o.kind)).toEqual(['apartment.create']);
    expect((await loadAll(store, 'apartment', ApartmentSchema)).records).toEqual([
      { ...flat, address: 'Via Finta', v: 1, rev: 1 },
    ]);

    expect(await undoByHand(store, op?.id ?? '', 'p1', clock, newId)).toMatchObject({
      status: 'undone',
    });
    expect((await loadAll(store, 'apartment', ApartmentSchema)).records).toEqual([]);
    expect((await loadAll(store, 'contract', ContractSchema)).records).toEqual([]);
  });

  it('writes nothing when the draft is left, and nothing when it changed nothing', async () => {
    const store = new MemoryStore();
    const newId = ids('y');
    await saveApartment(store, flat, 'p1', clock, newId);
    const draft = draftStore(store);
    expect((await saveApartment(draft, flat, 'p1', clock, newId)).status).toBe('unchanged');
    expect(
      await commitDraft(store, draft, { profileId: 'p1', kind: 'k', summary: 's' }, clock, newId),
    ).toBeUndefined();
    expect((await readJournal(store)).operations).toHaveLength(1);
  });

  it('lists the files of the draft with those on disk, and refuses a write elsewhere', async () => {
    const store = new MemoryStore();
    await store.writeJsonAtomic('_app/dati/apartment/b.json', { id: 'b' });
    const draft = draftStore(store);
    await draft.writeJsonAtomic('_app/dati/apartment/a.json', { id: 'a' });
    expect(await draft.list('_app/dati/apartment')).toEqual(['a.json', 'b.json']);
    expect(await draft.readJson('_app/dati/apartment/a.json')).toEqual({ id: 'a' });
    await expect(draft.writeJsonAtomic('Altro/file.json', {})).rejects.toThrow(RangeError);
  });

  it('keeps the rev checks of the real write: a record changed meanwhile is refused', async () => {
    const store = new MemoryStore();
    const newId = ids('z');
    await saveApartment(store, flat, 'p1', clock, newId);
    const draft = draftStore(store);
    await saveApartment(draft, { id: 'apt-a', address: 'Via Finta' }, 'p1', clock, newId);
    await saveApartment(store, { id: 'apt-a', locatore: 'user2' }, 'p1', clock, newId);
    await expect(
      commitDraft(store, draft, { profileId: 'p1', kind: 'k', summary: 's' }, clock, newId),
    ).rejects.toThrow();
    expect((await readJournal(store)).operations).toHaveLength(2);
  });

  it('review M8: the version read first is the one checked, even if it changes before the write', async () => {
    const store = new MemoryStore();
    const newId = ids('w');
    await saveApartment(store, flat, 'p1', clock, newId);
    const draft = draftStore(store);
    const path = '_app/dati/apartment/apt-a.json';
    const read = (await draft.readJson(path)) as { rev: number };
    // Another save lands between the read of the command and its write.
    await saveApartment(store, { id: 'apt-a', locatore: 'user2' }, 'p1', clock, newId);
    await draft.writeJsonAtomic(path, { ...read, address: 'Via Finta', rev: read.rev + 1 });
    expect(draft.records.get(path)?.before).toMatchObject({ rev: read.rev });
    await expect(
      commitDraft(store, draft, { profileId: 'p1', kind: 'k', summary: 's' }, clock, newId),
    ).rejects.toThrow();
  });

  it('review M6: a path in NFD is the same record as in NFC', async () => {
    const store = new MemoryStore();
    const draft = draftStore(store);
    await draft.writeJsonAtomic('_app/dati/apartment/citta\u0300.json', { id: 'x' });
    expect(await draft.readJson('_app/dati/apartment/citt\u00e0.json')).toEqual({ id: 'x' });
    expect([...draft.records.keys()]).toEqual(['_app/dati/apartment/citt\u00e0.json']);
  });
});
