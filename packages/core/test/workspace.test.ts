import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CORE_VERSION,
  DATA_FORMAT,
  WorkspaceSchema,
  createWorkspace,
  findWorkspace,
  liveUsers,
  loadAll,
  SupplierProfileSchema,
} from '../src/index';
import type { Store } from '../src/index';
import { WORKSPACE_PATH } from '../src/store/store';
import { MemoryStore } from './helpers/memory-store';

const clock = () => '2026-11-13T09:00:00.000Z';
function ids(prefix: string): () => string {
  let n = 0;
  return () => `${prefix}-${String(++n)}`;
}
const dir = join(__dirname, '../../../python/seed-profiles');
const seeds: unknown[] = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as unknown);
const input = { workspaceId: 'ws-1', name: 'Casa', user: { id: 'u-1', name: 'Anna' } };

/** Fails the `failAt`-th write (1-based) and counts the writes it saw. */
class FlakyStore extends MemoryStore implements Store {
  writes = 0;
  constructor(private readonly failAt: number) {
    super();
  }
  override async writeJsonAtomic(path: string, value: unknown): Promise<void> {
    if (++this.writes === this.failAt) throw new Error('disk gone');
    await super.writeJsonAtomic(path, value);
  }
}

describe('createWorkspace', () => {
  it('creates the user, eleven profiles and a valid workspace.json', async () => {
    const store = new MemoryStore();
    const r = await createWorkspace(store, input, seeds, clock, ids('a'));
    expect(r.seeded).toBe(11);
    expect(r.user.name).toBe('Anna');
    expect(r.workspace).toEqual({
      workspaceId: 'ws-1',
      name: 'Casa',
      schemaVersion: DATA_FORMAT,
      minAppVersion: CORE_VERSION,
      createdAt: '2026-11-13T09:00:00.000Z',
    });
    expect(WorkspaceSchema.parse(await store.readJson(WORKSPACE_PATH))).toEqual(r.workspace);
    expect(await findWorkspace(store)).toEqual(r.workspace);
    expect(await liveUsers(store)).toHaveLength(1);
    expect((await loadAll(store, 'supplierProfile', SupplierProfileSchema)).records).toHaveLength(
      11,
    );
  });

  it('refuses when workspace.json exists, valid or not, without naming anything', async () => {
    for (const raw of ['{"x":1}', 'not json']) {
      const store = new MemoryStore();
      store.putRaw(WORKSPACE_PATH, raw);
      const err = await createWorkspace(store, input, seeds, clock, ids('a')).catch(
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(RangeError);
      expect((err as Error).message).not.toMatch(/Casa|Anna/);
      expect(await store.list('_app/dati/user')).toEqual([]);
      expect(store.getRaw(WORKSPACE_PATH)).toBe(raw);
    }
  });

  it('refuses a folder with records or operations of another group, before any write', async () => {
    const other = new FlakyStore(0);
    await createWorkspace(
      other,
      { ...input, workspaceId: 'ws-9', user: { id: 'u-9', name: 'Zeno' } },
      seeds,
      clock,
      ids('z'),
    );
    const partial = new MemoryStore(); // the other group arrived without workspace.json
    for (const dir of ['_app/journal', '_app/dati/user', '_app/dati/supplierProfile']) {
      for (const name of await other.list(dir))
        partial.putRaw(`${dir}/${name}`, other.getRaw(`${dir}/${name}`) ?? '');
    }
    const onlyData = new MemoryStore();
    onlyData.putRaw('_app/dati/user/u-9.json', other.getRaw('_app/dati/user/u-9.json') ?? '');
    for (const store of [partial, onlyData]) {
      const before = await store.list('_app/journal');
      const err = await createWorkspace(store, input, seeds, clock, ids('a')).catch(
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(RangeError);
      expect((err as Error).message).not.toMatch(/Casa|Anna|Zeno/);
      expect(store.getRaw(WORKSPACE_PATH)).toBeUndefined();
      expect(await store.list('_app/dati/user')).not.toContain('u-1.json');
      expect(await store.list('_app/journal')).toEqual(before);
    }
  });

  it('resumes after an interruption at any write, without duplicates', async () => {
    const total = new FlakyStore(0);
    await createWorkspace(total, input, seeds, clock, ids('a'));
    for (let failAt = 1; failAt <= total.writes; failAt++) {
      const store = new FlakyStore(failAt);
      await expect(createWorkspace(store, input, seeds, clock, ids('a'))).rejects.toThrow(
        'disk gone',
      );
      // workspace.json comes last: the last write is the only one that may create it.
      expect(store.getRaw(WORKSPACE_PATH) === undefined).toBe(true);
      const r = await createWorkspace(store, input, seeds, clock, ids('b'));
      expect(r.workspace.workspaceId).toBe('ws-1');
      expect(await liveUsers(store)).toHaveLength(1);
      expect(await store.list('_app/dati/supplierProfile')).toHaveLength(11);
      expect(await findWorkspace(store)).toEqual(r.workspace);
    }
  });

  it('resumes after an interruption at any write, with a new store object on the same files', async () => {
    const total = new FlakyStore(0);
    await createWorkspace(total, input, seeds, clock, ids('a'));
    for (let failAt = 1; failAt <= total.writes; failAt++) {
      const files = new MemoryStore();
      // The process dies at the failAt-th write; the app then opens a new store, as main.ts does.
      let writes = 0;
      const dying = Object.assign(Object.create(files) as MemoryStore, {
        async writeJsonAtomic(path: string, value: unknown): Promise<void> {
          if (++writes >= failAt) throw new Error('disk gone');
          await files.writeJsonAtomic(path, value);
        },
      });
      await expect(createWorkspace(dying, input, seeds, clock, ids('a'))).rejects.toThrow(
        'disk gone',
      );
      const r = await createWorkspace(
        Object.create(files) as MemoryStore,
        input,
        seeds,
        clock,
        ids('b'),
      );
      expect(r.workspace.workspaceId).toBe('ws-1');
      expect(await liveUsers(files)).toHaveLength(1);
      expect(await files.list('_app/dati/supplierProfile')).toHaveLength(11);
      expect(await findWorkspace(files)).toEqual(r.workspace);
    }
  });

  it('counts only the profiles written by the retry', async () => {
    const total = new FlakyStore(0);
    await createWorkspace(total, input, seeds, clock, ids('a'));
    const store = new FlakyStore(total.writes); // fails on the workspace.json write
    await expect(createWorkspace(store, input, seeds, clock, ids('a'))).rejects.toThrow();
    const r = await createWorkspace(store, input, seeds, clock, ids('b'));
    expect(r.seeded).toBe(0);
  });
});
