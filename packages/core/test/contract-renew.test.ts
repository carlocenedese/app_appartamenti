// R552 (user1, 16 Dec 2026): «Chi resta» in «Nuovo contratto». Invented data: a two-room
// apartment, a 3+2 until March 2027 renewed from April 2027, lease year from October.
import { describe, expect, it } from 'vitest';
import {
  ContractSchema,
  PeriodCloseSchema,
  TenancySchema,
  TenantRecoverySchema,
  closePeriod,
  commitChange,
  continuousStays,
  contractPeriods,
  depositChecks,
  loadAll,
  loadPeriodClosing,
  readJournal,
  recordPath,
  renewContract,
  renewalImpact,
  reopenPeriod,
  stayingTenancies,
  undoBlockedBy,
  undoByHand,
  undoOperation,
} from '../src/index';
import type { Contract, RecordKind, Tenancy } from '../src/index';
import { addMonths, isoDate, yearMonth } from '../src/period';
import { apartment, payment, tenancy } from './helpers/conguaglio-builders';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const OCTOBER = { month: 10, day: 1 };
const later = () => '2026-11-20T09:00:00.000Z';
const write = (store: MemoryStore, kind: RecordKind, after: { id: string; rev: number }) =>
  commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'x',
      changes: [{ path: recordPath(kind, after.id), after }],
    },
    clock,
    ids(`w-${kind}-${after.id}`),
  );

const A = tenancy('t-a', '2025-10', undefined, {
  room: 'camera 1',
  monthlyRent: 47000 as Tenancy['monthlyRent'],
  expectedDeposit: 94000 as NonNullable<Tenancy['expectedDeposit']>,
});
const B = tenancy('t-b', '2026-02', undefined, { room: 'camera 2' });
// Left before the end of the contract: not among who can stay.
const C = tenancy('t-c', '2025-10', '2026-01', { room: 'camera 2' });
const OLD = {
  id: 'ctr-old',
  v: 1,
  rev: 1,
  apartmentId: 'apt',
  type: '3+2',
  start: yearMonth('2025-10'),
  end: yearMonth('2027-03'),
  settlement: 'annuale',
  tenancyIds: [A.id, B.id, C.id],
} as Contract;
const NEXT = {
  type: '4+4' as const,
  start: yearMonth('2027-04'),
  end: yearMonth('2031-03'),
  settlement: 'annuale' as const,
};

async function ready(old: Contract = OLD, a: Tenancy = A) {
  const store = new MemoryStore();
  await write(store, 'apartment', apartment({ posti: 2, rooms: ['camera 1', 'camera 2'] }));
  for (const [id, name] of [
    ['t-a', 'Nome Inventato'],
    ['t-b', 'Altro Nome'],
    ['t-c', 'Terzo Nome'],
  ]) {
    await write(store, 'tenant', { id: id as string, v: 1, rev: 1, name } as never);
  }
  for (const t of [a, B, C]) await write(store, 'tenancy', t);
  await write(store, 'contract', old);
  return store;
}
/** Every rent from October 2025 to March 2027 paid, so a lease year can be closed. */
async function paid(store: MemoryStore) {
  for (let m = yearMonth('2025-10'); m <= '2027-03'; m = addMonths(m, 1)) {
    for (const t of [A, B, C]) {
      if (t.from <= m && (t.to === undefined || m <= t.to)) {
        await write(store, 'payment', payment(t.tenantId, m, t.monthlyRent + t.monthlyForfait));
      }
    }
  }
}
const renew = (store: MemoryStore, continuing: string[]) =>
  renewContract(store, { apartmentId: 'apt', contract: NEXT, continuing }, 'p1', later, ids('r'));
const state = async (store: MemoryStore) => ({
  contracts: (await loadAll(store, 'contract', ContractSchema)).records,
  tenancies: (await loadAll(store, 'tenancy', TenancySchema)).records,
});
const around = (contracts: Contract[], tenancies: Tenancy[]) =>
  contractPeriods(contracts, OCTOBER, tenancies)
    .filter((p) => p.label.startsWith('2026-27'))
    .map(({ label, from, to }) => ({ label, from, to }));

describe('stayingTenancies (R552)', () => {
  it('the stays present in the last month of the contract, ended as the settlement ends them', () => {
    expect(stayingTenancies(OLD, [OLD], [A, B, C]).map((t) => t.id)).toEqual([A.id, B.id]);
  });
});

describe('renewContract (R552)', () => {
  it('everybody stays: new stays in the new contract, one operation, one lease year', async () => {
    const store = await ready();
    const operations = (await readJournal(store)).operations.length;
    const saved = await renew(store, [A.id, B.id]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    const journal = (await readJournal(store)).operations;
    expect(journal).toHaveLength(operations + 1);
    expect(journal.at(-1)).toMatchObject({ kind: 'contract.save', summary: 'Contratto aggiunto.' });
    const { contracts, tenancies } = await state(store);
    const added = contracts.find((c) => c.id === saved.contractId);
    expect(added).toMatchObject({ ...NEXT, tenancyIds: saved.tenancyIds });
    const fresh = tenancies.filter((t) => saved.tenancyIds.includes(t.id));
    expect(
      fresh.map(({ tenantId, room, from, to, monthlyRent, monthlyForfait, expectedDeposit }) => ({
        tenantId,
        room,
        from,
        to,
        monthlyRent,
        monthlyForfait,
        expectedDeposit,
      })),
    ).toEqual([
      {
        tenantId: 't-a',
        room: 'camera 1',
        from: '2027-04',
        to: undefined,
        monthlyRent: 47000,
        monthlyForfait: 3000,
        expectedDeposit: 94000,
      },
      {
        tenantId: 't-b',
        room: 'camera 2',
        from: '2027-04',
        to: undefined,
        monthlyRent: 45000,
        monthlyForfait: 3000,
        expectedDeposit: undefined,
      },
    ]);
    // The stays continued end with their contract, written: otherwise they would last until the
    // tenant's latest contract, the new one.
    expect(tenancies.filter((t) => [A.id, B.id].includes(t.id)).map((t) => t.to)).toEqual([
      '2027-03',
      '2027-03',
    ]);
    expect(around(contracts, tenancies)).toEqual([
      { label: '2026-27', from: '2026-10', to: '2027-09' },
    ]);
    // The deposit stays the tenant's: one stay without end, the same expected deposit.
    const mine = tenancies.filter((t) => t.tenantId === 't-a');
    expect(continuousStays(mine)).toEqual([{ from: '2025-10' }]);
    expect(depositChecks({ tenancies, payments: [] })[0]).toMatchObject({
      tenantId: 't-a',
      expected: 94000,
    });
    // One undo takes everything back.
    await undoOperation(store, saved.operationId, 'p1', later, ids('u'));
    const back = await state(store);
    expect(back.contracts.map((c) => c.id)).toEqual([OLD.id]);
    const norev = (list: Tenancy[]) => list.map((t) => ({ ...t, rev: 0 }));
    expect(norev(back.tenancies)).toEqual(norev((await state(await ready())).tenancies));
  });

  it('one does not stay: only the other continues, and the lease year splits', async () => {
    const store = await ready();
    const saved = await renew(store, [A.id]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect(saved.tenancyIds).toHaveLength(1);
    const { contracts, tenancies } = await state(store);
    expect(tenancies.find((t) => t.id === B.id)?.to).toBeUndefined();
    expect(around(contracts, tenancies).map((p) => p.label)).toEqual([
      '2026-27, fino a marzo',
      '2026-27, da aprile',
    ]);
  });

  it('nobody stays: the contract alone, as before R552', async () => {
    const store = await ready();
    const saved = await renew(store, []);
    expect(saved).toMatchObject({ status: 'saved', tenancyIds: [] });
    const { contracts } = await state(store);
    expect(contracts.find((c) => c.type === '4+4')?.tenancyIds).toBeUndefined();
  });

  it('refuses, writing nothing, a stay that is not there at the end of the contract', async () => {
    const store = await ready();
    const operations = (await readJournal(store)).operations.length;
    expect(await renew(store, [A.id, C.id])).toEqual({
      status: 'refused',
      reason: 'not-staying',
      tenancyId: C.id,
    });
    // A contract that does not come after the one before: nobody to continue.
    expect(
      await renewContract(
        store,
        {
          apartmentId: 'apt',
          contract: { ...NEXT, start: yearMonth('2027-03') },
          continuing: [A.id],
        },
        'p1',
        later,
        ids('r'),
      ),
    ).toMatchObject({ reason: 'not-staying' });
    expect((await readJournal(store)).operations).toHaveLength(operations);
  });

  it('a recovery of the lease year: everybody stays saves, one leaving is refused', async () => {
    const store = await ready();
    await write(store, 'tenantRecovery', {
      id: 'rec-1',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      amount: -5000,
      shares: [{ tenantId: 't-a', amount: -5000 }],
      status: 'da-recuperare',
      periodLabel: '2026-27',
      date: '2027-02-10',
    } as never);
    const operations = (await readJournal(store)).operations.length;
    expect(await renew(store, [A.id])).toMatchObject({
      status: 'refused',
      reason: 'period-in-use',
      recordIds: ['tenantRecovery/rec-1'],
    });
    expect((await readJournal(store)).operations).toHaveLength(operations);
    expect(await renew(store, [A.id, B.id])).toMatchObject({ status: 'saved' });
  });

  it('R554: one leaving with a recovery of the lease year: moved in the same operation', async () => {
    const store = await ready();
    await write(store, 'tenantRecovery', {
      id: 'rec-1',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      amount: -5000,
      shares: [{ tenantId: 't-a', amount: -5000 }],
      status: 'da-recuperare',
      periodLabel: '2026-27',
      date: '2027-02-10',
    } as never);
    const input = { apartmentId: 'apt', contract: NEXT, continuing: [A.id] };
    const impact = await renewalImpact(store, input, 'x');
    expect(impact?.recoveries).toMatchObject([{ id: 'rec-1', lost: true }]);
    expect(impact?.periods.map((p) => p.label)).toContain('2026-27, fino a marzo');
    // A stay that is not there: nothing to say, the save refuses it.
    expect(await renewalImpact(store, { ...input, continuing: ['nessuna'] }, 'x')).toBeUndefined();
    const operations = (await readJournal(store)).operations.length;
    const saved = await renewContract(
      store,
      { ...input, moves: [{ recoveryId: 'rec-1', periodLabel: '2026-27, fino a marzo' }] },
      'p1',
      later,
      ids('r'),
    );
    expect(saved).toMatchObject({ status: 'saved' });
    expect((await readJournal(store)).operations).toHaveLength(operations + 1);
    const [recovery] = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
    expect(recovery?.periodLabel).toBe('2026-27, fino a marzo');
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect(await undoBlockedBy(store, saved.operationId)).toEqual([]);
  });

  it('an earlier closed lease year does not stop the renewal', async () => {
    const store = await ready();
    await paid(store);
    const closed = await closePeriod(
      store,
      { apartmentId: 'apt', periodLabel: '2025-26' },
      'p1',
      clock,
      ids('c'),
    );
    expect(closed).toMatchObject({ status: 'closed' });
    expect(await renew(store, [A.id, B.id])).toMatchObject({ status: 'saved' });
  });

  it('the closed lease year the change cuts: refused, nothing written', async () => {
    const store = await ready();
    await paid(store);
    const closed = await closePeriod(
      store,
      { apartmentId: 'apt', periodLabel: '2026-27' },
      'p1',
      clock,
      ids('c'),
    );
    expect(closed).toMatchObject({ status: 'closed' });
    const operations = (await readJournal(store)).operations.length;
    const out = await renew(store, [A.id, B.id]).catch((error: unknown) => error);
    expect(out).toMatchObject({ status: 'refused', reason: 'period-in-use' });
    expect((await readJournal(store)).operations).toHaveLength(operations);
  });

  it('the usual renewal: the closed lease year ends with the contract, the deposit carried', async () => {
    const old = { ...OLD, end: yearMonth('2026-09') };
    const store = await ready(old);
    await paid(store);
    const closed = await closePeriod(
      store,
      { apartmentId: 'apt', periodLabel: '2025-26' },
      'p1',
      clock,
      ids('c'),
    );
    expect(closed).toMatchObject({ status: 'closed' });
    const saved = await renewContract(
      store,
      {
        apartmentId: 'apt',
        contract: { ...NEXT, start: yearMonth('2026-10'), end: yearMonth('2030-09') },
        continuing: [A.id, B.id],
      },
      'p1',
      later,
      ids('r'),
    );
    if (saved.status !== 'saved') throw new Error(saved.status);
    const { tenancies } = await state(store);
    expect(tenancies.find((t) => t.id === saved.tenancyIds[0])).toMatchObject({
      tenantId: 't-a',
      from: '2026-10',
      expectedDeposit: 94000,
    });
    expect(tenancies.find((t) => t.id === A.id)?.to).toBe('2026-09');
  });

  it('a planned exit after the old end is kept on the new stay, at most its end', async () => {
    for (const [planned, kept] of [
      ['2027-06', '2027-06'],
      ['2032-01', '2031-03'],
    ] as const) {
      const store = await ready(OLD, { ...A, to: yearMonth(planned) });
      const saved = await renew(store, [A.id]);
      if (saved.status !== 'saved') throw new Error(saved.status);
      const { tenancies } = await state(store);
      expect(tenancies.find((t) => t.id === A.id)?.to).toBe('2027-03');
      expect(tenancies.find((t) => t.id === saved.tenancyIds[0])?.to).toBe(kept);
    }
  });

  it('a planned exit between the two contracts is kept: refused, nothing written', async () => {
    const store = await ready(OLD, { ...A, to: yearMonth('2027-04') });
    const operations = (await readJournal(store)).operations.length;
    const out = await renewContract(
      store,
      {
        apartmentId: 'apt',
        contract: { ...NEXT, start: yearMonth('2027-06') },
        continuing: [A.id],
      },
      'p1',
      later,
      ids('r'),
    );
    expect(out).toEqual({ status: 'refused', reason: 'not-staying', tenancyId: A.id });
    expect((await readJournal(store)).operations).toHaveLength(operations);
  });
});

// R554: a closing whose label a change takes away, with a new period of exactly its months, is
// renamed to that period in the same operation: same months, snapshot and marks.
describe('a closed lease year a renewal splits (R554)', () => {
  const YEAR = { apartmentId: 'apt', periodLabel: '2026-27' };
  const PART = { apartmentId: 'apt', periodLabel: '2026-27, fino a marzo' };
  const OLD_ID = 'chiusura-apt-2026-27';
  const NEW_ID = 'chiusura-apt-2026-27, fino a marzo';
  const closings = async (store: MemoryStore) =>
    (await loadAll(store, 'periodClose', PeriodCloseSchema, { includeDeleted: true })).records;
  async function closedYear(recovery = false) {
    const store = await ready();
    await paid(store);
    if (recovery) {
      await write(store, 'tenantRecovery', {
        id: 'rec-1',
        v: 1,
        rev: 1,
        apartmentId: 'apt',
        amount: -5000,
        shares: [{ tenantId: 't-a', amount: -5000 }],
        status: 'da-recuperare',
        periodLabel: '2026-27',
        date: '2027-02-10',
      } as never);
    }
    expect((await closePeriod(store, YEAR, 'p1', clock, ids('c'))).status).toBe('closed');
    const [before] = await closings(store);
    if (before === undefined) throw new Error('no closing');
    return { store, before };
  }

  it('one leaving at the change: the closing becomes «fino a marzo», one undo takes it back', async () => {
    const { store, before } = await closedYear();
    const operations = (await readJournal(store)).operations.length;
    const saved = await renew(store, [A.id]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect((await readJournal(store)).operations).toHaveLength(operations + 1);
    const after = await closings(store);
    expect(after.find((c) => c.id === OLD_ID)).toMatchObject({ deleted: true });
    const renamed = after.find((c) => c.id === NEW_ID);
    const same = (c: typeof before) => ({ ...c, id: '', periodLabel: '', rev: 0 });
    expect(renamed && same(renamed)).toEqual(same(before));
    expect(renamed?.periodLabel).toBe(PART.periodLabel);
    expect(await loadPeriodClosing(store, PART, isoDate('2027-05-01'))).toMatchObject({
      status: 'closed',
      changed: false,
      dataChanged: false,
    });
    // One undo puts back the contract, the stays and the closing under its label.
    expect(await undoByHand(store, saved.operationId, 'p1', later, ids('u'))).toMatchObject({
      status: 'undone',
    });
    const back = await closings(store);
    expect(back.find((c) => c.id === OLD_ID)?.deleted).toBeUndefined();
    expect(back.find((c) => c.id === NEW_ID)).toMatchObject({ deleted: true });
    expect(await loadPeriodClosing(store, YEAR, isoDate('2027-05-01'))).toMatchObject({
      status: 'closed',
      changed: false,
    });
    // Renewed again, the renamed record comes back over its deleted file.
    const again = await renewContract(
      store,
      { apartmentId: 'apt', contract: NEXT, continuing: [A.id] },
      'p1',
      later,
      ids('again'),
    );
    expect(again).toMatchObject({ status: 'saved' });
    expect((await closings(store)).find((c) => c.id === NEW_ID)).toMatchObject({ rev: 3 });
  });

  it('the same with the closing reopened: it stays reopened, under the new label', async () => {
    const { store } = await closedYear();
    await reopenPeriod(
      store,
      { ...YEAR, on: isoDate('2027-05-01'), reason: 'Prova' },
      'p1',
      later,
      ids('o'),
    );
    const [reopened] = await closings(store);
    const saved = await renew(store, [A.id]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    const renamed = (await closings(store)).find((c) => c.id === NEW_ID);
    expect(renamed?.reopened).toEqual(reopened?.reopened);
    expect(renamed?.snapshot).toEqual(reopened?.snapshot);
    expect(await undoByHand(store, saved.operationId, 'p1', later, ids('u'))).toMatchObject({
      status: 'undone',
    });
    const back = (await closings(store)).find((c) => c.id === OLD_ID);
    expect(back?.deleted).toBeUndefined();
    expect(back?.reopened).toEqual(reopened?.reopened);
  });

  it('a recovery of the closed lease year goes with it to the new label', async () => {
    const { store } = await closedYear(true);
    const saved = await renew(store, [A.id]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    const [recovery] = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
    expect(recovery?.periodLabel).toBe(PART.periodLabel);
    expect(await loadPeriodClosing(store, PART, isoDate('2027-05-01'))).toMatchObject({
      status: 'closed',
      changed: false,
      dataChanged: false,
    });
    expect(await undoByHand(store, saved.operationId, 'p1', later, ids('u'))).toMatchObject({
      status: 'undone',
    });
    const [back] = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
    expect(back?.periodLabel).toBe('2026-27');
  });

  it('undoing the closing after the rename waits for the renewal, then takes both files', async () => {
    const { store } = await closedYear();
    const close = (await readJournal(store)).operations.find((o) => o.kind === 'period.close');
    const saved = await renew(store, [A.id]);
    if (saved.status !== 'saved' || close === undefined) throw new Error('setup');
    const files = async () =>
      (await closings(store)).map((c) => [c.id, c.deleted === true] as const);
    const renamed = await files();
    // The renewal wrote the old closing file: it depends on the closing, which waits for it
    // (no record of the closing is left half-undone, nothing is written).
    expect(await undoByHand(store, close.id, 'p1', later, ids('u'))).toEqual({
      status: 'refused',
      reason: 'changed-since',
    });
    expect(await files()).toEqual(renamed);
    expect((await loadAll(store, 'contract', ContractSchema)).records).toHaveLength(2);
    // The renewal undone first, the closing goes: both files deleted, no closing left.
    expect(await undoByHand(store, saved.operationId, 'p1', later, ids('v'))).toMatchObject({
      status: 'undone',
    });
    expect(await undoByHand(store, close.id, 'p1', later, ids('w'))).toMatchObject({
      status: 'undone',
    });
    expect(await files()).toEqual([
      [OLD_ID, true],
      [NEW_ID, true],
    ]);
  });

  it('a live closing already under the new label: no rename offered, a refusal', async () => {
    const { store, before } = await closedYear();
    await write(store, 'periodClose', {
      ...before,
      id: NEW_ID,
      periodLabel: PART.periodLabel,
    } as never);
    const input = { apartmentId: 'apt', contract: NEXT, continuing: [A.id] };
    const impact = await renewalImpact(store, input, 'x');
    expect(impact?.relabels).toEqual([]);
    expect(impact?.closings.map((c) => c.id)).toContain(OLD_ID);
    expect(await renew(store, [A.id])).toMatchObject({
      status: 'refused',
      reason: 'period-in-use',
    });
  });

  it('an undo that would rename a closing is blocked: it does not rename', async () => {
    const store = await ready();
    await paid(store);
    const saved = await renew(store, [A.id]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect((await closePeriod(store, PART, 'p1', later, ids('c'))).status).toBe('closed');
    expect(await undoBlockedBy(store, saved.operationId)).toEqual([`periodClose/${NEW_ID}`]);
  });
});
