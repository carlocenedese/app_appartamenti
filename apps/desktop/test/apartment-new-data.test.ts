import { describe, expect, it } from 'vitest';
import {
  DATA_FORMAT,
  WORKSPACE_PATH,
  commitChange,
  createWorkspace,
  recordPath,
} from '@bollette/core';
import { oneOperation, undoable } from '../src/apartment-new-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
const READ_ONLY =
  'La cartella è in sola lettura: premi «Aggiorna i dati» nell’avviso in alto, poi riprova.';
const apartment = {
  id: 'a1',
  v: 1,
  rev: 1,
  name: 'Alfa',
  locatore: 'user1',
  posti: 2,
  annualitaStart: { month: 10, day: 1 },
};

/** A group whose workspace.json still has the format before this app's. */
async function olderFolder() {
  const fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  const store = new TauriStore(ROOT, fs);
  let n = 0;
  const newId = () => `op-${String(n++)}`;
  const clock = () => '2026-11-13T10:00:00.000Z';
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
    [],
    clock,
    newId,
  );
  const workspace = (await store.readJson(WORKSPACE_PATH)) as object;
  await store.writeJsonAtomic(WORKSPACE_PATH, { ...workspace, schemaVersion: DATA_FORMAT - 1 });
  return { store, io: { store, profileId: 'u-1', clock, newId } };
}

// Audit SCREENS-1: the core refuses a write before «Aggiorna i dati»; the panels say what to press,
// never that the write stopped halfway or to try again in a moment.
describe('a write refused in a folder of an older data format', () => {
  it('oneOperation says the folder is read-only', async () => {
    const { store, io } = await olderFolder();
    const outcome = await oneOperation(io, { kind: 'test', summary: 'Prova' }, async (draft) => {
      await draft.writeJsonAtomic(recordPath('apartment', 'a1'), apartment);
      return 'Fatto.';
    });
    expect(outcome).toEqual({ ok: false, text: READ_ONLY });
    expect(await store.readJson(recordPath('apartment', 'a1'))).toBeUndefined();
  });

  it('undoable says the folder is read-only', async () => {
    const { store, io } = await olderFolder();
    const outcome = await undoable(io, async (wrote, started) => {
      started();
      const operation = await commitChange(
        store,
        {
          profileId: 'u-1',
          kind: 'test',
          summary: 'Prova',
          changes: [{ path: recordPath('apartment', 'a1'), after: apartment }],
        },
        io.clock,
        io.newId,
      );
      wrote(operation.id);
      return 'Fatto.';
    });
    expect(outcome).toEqual({ ok: false, text: READ_ONLY });
  });
});
