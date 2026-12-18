import { beforeEach, describe, expect, it } from 'vitest';
import {
  commitChange,
  createUser,
  createWorkspace,
  recordPath,
  undoOperation,
} from '@bollette/core';
import { recentOperations, selectionConflicts } from '../src/notifications';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
let n = 0;
let minute = 0;
const clock = () => `2026-11-13T10:${String(minute++).padStart(2, '0')}:00.000Z`;
const newId = () => `op-${String(n++).padStart(3, '0')}`;
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  fs.put(`${ROOT}/_app/dati/${kind}/${value.id}.json`, JSON.stringify({ v: 1, rev: 1, ...value }));

/** One operation writing one record, on top of what is on disk. */
async function write(
  kind: string,
  type: string,
  record: Record<string, unknown> & { id: string },
  over: { profileId?: string; apartmentId?: string } = {},
) {
  const path = recordPath(type, record.id);
  return commitChange(
    store,
    {
      profileId: over.profileId ?? 'u-1',
      kind,
      summary: `${kind} ${record.id}`,
      ...(over.apartmentId === undefined ? {} : { apartmentId: over.apartmentId }),
      changes: [{ path, before: await store.readJson(path), after: { v: 1, ...record } }],
    },
    clock,
    newId,
  );
}

beforeEach(async () => {
  n = 0;
  minute = 0;
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
    [],
    clock,
    newId,
  );
  await createUser(store, { id: 'u-2', name: 'Seconda' }, 'u-2', clock, newId);
  put('apartment', {
    id: 'a1',
    name: 'Appartamento Uno',
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
});

describe('recentOperations: filters and order on the whole journal (R560)', () => {
  it('filters by apartment, none, person and Robin before the limit, and pages oldest first', async () => {
    const o1 = await write(
      'tenant.save',
      'tenant',
      { id: 't1', name: 'Uno' },
      { apartmentId: 'a1' },
    );
    const o2 = await write(
      'tenant.save',
      'tenant',
      { id: 't2', name: 'Due' },
      { apartmentId: 'a2', profileId: 'u-2' },
    );
    const o3 = await write(
      'match.reconcile',
      'tenant',
      { id: 't3', name: 'Tre' },
      { apartmentId: 'a1' },
    );
    const o4 = await write('tenant.save', 'tenant', { id: 't4', name: 'Quattro' });
    const o5 = await write(
      'tenant.save',
      'tenant',
      { id: 't5', name: 'Cinque' },
      { apartmentId: 'a2', profileId: 'u-2' },
    );
    const ids = async (limit: number, filter: Parameters<typeof recentOperations>[2]) =>
      (await recentOperations(store, limit, filter)).map((o) => o.id);
    const all = { apartment: '', who: '', order: 'new' } as const;
    // Before the limit: the newest of a1 is the third operation from the top.
    expect(await ids(1, { ...all, apartment: 'a1' })).toEqual([o3.id]);
    expect(await ids(5, { ...all, apartment: 'a1' })).toEqual([o3.id, o1.id]);
    // No apartment: o4 first, then the creation of the group and of its people.
    const none = await recentOperations(store, 10, { ...all, apartment: '-' });
    expect(none[0]?.id).toBe(o4.id);
    expect(none.every((o) => o.apartmentId === undefined)).toBe(true);
    expect(none.map((o) => o.id)).not.toContain(o1.id);
    // A person: what Robin did by itself is not theirs, though it carries their profile.
    expect(await ids(5, { ...all, who: 'u-2' })).toEqual(
      (await ids(10, { ...all, who: 'u-2' })).slice(0, 5),
    );
    expect((await ids(10, { ...all, who: 'u-2' })).slice(0, 2)).toEqual([o5.id, o2.id]);
    expect(await ids(10, { ...all, who: 'auto' })).toEqual([o3.id]);
    const mine = await ids(10, { ...all, who: 'u-1' });
    expect(mine).toContain(o1.id);
    expect(mine).toContain(o4.id);
    expect(mine).not.toContain(o3.id);
    // The row says whose and where.
    const [row] = await recentOperations(store, 1, { ...all, apartment: 'a1' });
    expect(row).toMatchObject({ apartmentId: 'a1', whoId: 'auto', automatic: true });
    const [first] = await recentOperations(store, 1, { ...all, apartment: 'a2' });
    expect(first).toMatchObject({ apartmentId: 'a2', whoId: 'u-2' });
    // Oldest first: the first page is the oldest operations, ascending.
    expect(await ids(5, { apartment: 'a2', who: '', order: 'old' })).toEqual([o2.id, o5.id]);
    expect(await ids(1, { apartment: 'a2', who: '', order: 'old' })).toEqual([o2.id]);
    const oldest = await recentOperations(store, 3, { ...all, order: 'old' });
    expect(oldest.map((o) => o.at)).toEqual([...oldest.map((o) => o.at)].sort());
    expect(oldest[0]?.id).toBe((await recentOperations(store, 100)).at(-1)?.id);
    // No filter: as before, newest first.
    expect(await ids(2, undefined)).toEqual([o5.id, o4.id]);
  });
});

describe('recentOperations: the purpose of a transfer under a filter (R560)', () => {
  it('stays on the newest row of the whole journal, also oldest first', async () => {
    const transfer = {
      id: 'tr-1',
      fromAccountId: 'acc-1',
      toAccountId: 'acc-2',
      amount: 10000,
      date: '2026-11-02',
      outTransactionId: 'tx-1',
      purpose: 'saldo',
      source: 'confirmed',
    };
    const confirmed = await write('transfer.confirm', 'transfer', transfer, {
      apartmentId: 'a1',
    });
    const changed = await write(
      'transfer.purpose',
      'transfer',
      { ...transfer, purpose: 'altro' },
      { apartmentId: 'a1' },
    );
    const old = { apartment: 'a1', who: '', order: 'old' } as const;
    const [first] = await recentOperations(store, 1, old);
    expect(first?.id).toBe(confirmed.id);
    expect(first?.transfer).toBeUndefined();
    const both = await recentOperations(store, 2, old);
    expect(both.map((o) => [o.id, o.transfer])).toEqual([
      [confirmed.id, undefined],
      [changed.id, { id: 'tr-1', purpose: 'altro' }],
    ]);
  });
});

describe('selectionConflicts (R560)', () => {
  it('names the later changes an undo needs, and nothing once they are chosen too', async () => {
    const first = await write('tenant.save', 'tenant', { id: 't1', name: 'Uno' });
    const later = await write(
      'tenant.save',
      'tenant',
      { id: 't1', name: 'Uno bis' },
      { profileId: 'u-2' },
    );
    expect(await selectionConflicts(store, [first.id])).toEqual([
      {
        id: first.id,
        needs: [{ id: later.id, at: later.at, summary: later.summary, offer: true }],
      },
    ]);
    expect(await selectionConflicts(store, [first.id, later.id])).toEqual([]);
    expect(await selectionConflicts(store, [later.id])).toEqual([]);
    // Not by hand: no check before, the undo itself still refuses.
    const auto = await write('match.reconcile', 'tenant', { id: 't9', name: 'Nove' });
    expect(await selectionConflicts(store, [auto.id])).toEqual([]);
    // A need that cannot be undone from here is not offered.
    const blocked = await write('tenant.save', 'tenant', { id: 't8', name: 'Otto' });
    await write('match.reconcile', 'tenant', { id: 't8', name: 'Otto bis' });
    const [conflict] = await selectionConflicts(store, [blocked.id]);
    expect(conflict?.needs.map((need) => need.offer)).toEqual([false]);
  });

  it('names the change that holds what a creation wrote (blocked)', async () => {
    put('tenant', { id: 't1', name: 'Uno' });
    const stay = await write(
      'tenancy.save',
      'tenancy',
      {
        id: 'st-1',
        apartmentId: 'a1',
        tenantId: 't1',
        from: '2026-10',
        monthlyRent: 40000,
        monthlyForfait: 8000,
      },
      { apartmentId: 'a1' },
    );
    const payment = await write(
      'payment.manual',
      'payment',
      {
        id: 'pay-1',
        apartmentId: 'a1',
        tenantId: 't1',
        date: '2026-10-05',
        amount: 48000,
        confirmed: true,
        kind: 'canone',
        source: 'manual',
      },
      { apartmentId: 'a1' },
    );
    expect(await selectionConflicts(store, [stay.id])).toEqual([
      {
        id: stay.id,
        needs: [{ id: payment.id, at: payment.at, summary: payment.summary, offer: true }],
      },
    ]);
    expect(await selectionConflicts(store, [stay.id, payment.id])).toEqual([]);
  });

  it('refuses what is blocked by a record no operation wrote, or cannot be undone now', async () => {
    put('tenant', { id: 't1', name: 'Uno' });
    put('payment', {
      id: 'pay-1',
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: 48000,
      confirmed: true,
      kind: 'canone',
      source: 'manual',
    });
    const stay = await write('tenancy.save', 'tenancy', {
      id: 'st-1',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2026-10',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    });
    expect(await selectionConflicts(store, [stay.id])).toEqual([
      { id: stay.id, needs: [], refused: true },
    ]);
    // Undone already.
    const gone = await write('tenant.save', 'tenant', { id: 't7', name: 'Sette' });
    await undoOperation(store, gone.id, 'u-1', clock, newId);
    expect(await selectionConflicts(store, [gone.id])).toEqual([
      { id: gone.id, needs: [], refused: true },
    ]);
  });

  it('adds the later changes of what is blocked, and refuses a blocker older than it', async () => {
    put('tenant', { id: 't1', name: 'Uno' });
    const tenancy = {
      id: 'st-1',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2026-10',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    };
    const payment = {
      id: 'pay-1',
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: 48000,
      confirmed: true,
      kind: 'canone',
      source: 'manual',
    };
    const stay = await write('tenancy.save', 'tenancy', tenancy);
    const paid = await write('payment.manual', 'payment', payment);
    const rent = await write('tenancy.save', 'tenancy', { ...tenancy, monthlyRent: 41000 });
    expect(await selectionConflicts(store, [stay.id])).toEqual([
      {
        id: stay.id,
        needs: [
          { id: paid.id, at: paid.at, summary: paid.summary, offer: true },
          { id: rent.id, at: rent.at, summary: rent.summary, offer: true },
        ],
      },
    ]);
    expect(await selectionConflicts(store, [stay.id, paid.id, rent.id])).toEqual([]);
    // The payment came first: undoing what came after does not free the stay.
    put('tenant', { id: 't2', name: 'Due' });
    await write('payment.manual', 'payment', { ...payment, id: 'pay-2', tenantId: 't2' });
    const late = await write('tenancy.save', 'tenancy', { ...tenancy, id: 'st-2', tenantId: 't2' });
    expect(await selectionConflicts(store, [late.id])).toEqual([
      { id: late.id, needs: [], refused: true },
    ]);
  });
});
