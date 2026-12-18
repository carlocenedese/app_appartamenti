import { describe, expect, it } from 'vitest';
import {
  BillMatchSchema,
  MovementClassSchema,
  PaymentSchema,
  TransferSchema,
  cents,
  confirmTransfer,
  excludeMovement,
  isoDate,
  loadAccountBalances,
  loadAll,
  movementUses,
  readJournal,
  cancelAutomaticTransfer,
  commitChange,
  recordManualTransfer,
  recordPath,
  recordSchemas,
  runTransfers,
  setTransferPurpose,
  undoBlockedBy,
  undoOperation,
} from '../src/index';
import type { RecordKind, TransferPurpose } from '../src/index';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Synthetic records only: the own accounts of fixtures/README.md (…0301 Appartamento A, …0302 Appartamento B).
const APT_A = 'IT85X0542811101000000000301';
const APT_B = 'IT58X0542811101000000000302';
const base = { v: 1, rev: 1 };
const account = (id: string, iban: string) => ({
  ...base,
  id,
  apartmentId: id.replace('acc-', ''),
  label: 'Conto',
  bankProfileId: 'bp',
  iban,
});
const tx = (id: string, accountId: string, date: string, amount: number, iban?: string) => ({
  ...base,
  id,
  apartmentId: accountId.replace('acc-', ''),
  accountId,
  date,
  amount,
  description: 'BONIFICO',
  statementHash: 's',
  ...(iban === undefined ? {} : { counterparty: { name: 'Conto', iban } }),
});
/** Appartamento B → Appartamento A: −200,00 € on the account of Appartamento B, +200,00 € on Appartamento A. */
const april = [
  tx('o', 'acc-app-b', '2027-04-02', -20000, APT_A),
  tx('i', 'acc-app-a', '2027-04-07', 20000),
];
const may = [
  tx('o2', 'acc-app-b', '2027-05-03', -15000, APT_A),
  tx('i2', 'acc-app-a', '2027-05-05', 15000),
];

async function put(store: MemoryStore, kind: RecordKind, records: { id: string }[]) {
  for (const r of records) {
    await store.writeJsonAtomic(recordPath(kind, r.id), recordSchemas[kind].parse(r));
  }
}
async function storeWith(...transactions: ReturnType<typeof tx>[]) {
  const store = new MemoryStore();
  await put(store, 'account', [account('acc-app-a', APT_A), account('acc-app-b', APT_B)]);
  await put(store, 'transaction', transactions);
  return store;
}

const run = (store: MemoryStore, prefix = 'r', dryRun = false) =>
  runTransfers(store, 'p1', clock, ids(prefix), { dryRun });
const confirm = (
  store: MemoryStore,
  proposalId: string,
  purpose: TransferPurpose = 'saldo',
  extra: Partial<Parameters<typeof confirmTransfer>[1]> = {},
  prefix = 'c',
) =>
  confirmTransfer(
    store,
    { proposalId, purpose, rememberPair: true, ...extra },
    'p1',
    clock,
    ids(prefix),
  );
const transfers = async (store: MemoryStore) =>
  (await loadAll(store, 'transfer', TransferSchema, { includeDeleted: true })).records;
async function usesOf(store: MemoryStore) {
  return movementUses({
    classes: (await loadAll(store, 'movementClass', MovementClassSchema)).records,
    payments: (await loadAll(store, 'payment', PaymentSchema)).records,
    matches: (await loadAll(store, 'match', BillMatchSchema)).records,
    transfers: (await loadAll(store, 'transfer', TransferSchema)).records,
  });
}
/** A store the journal no longer explains: a manual transfer edited by hand. */
async function diverge(store: MemoryStore) {
  await recordManualTransfer(
    store,
    {
      fromAccountId: 'acc-app-a',
      toAccountId: 'acc-app-b',
      amount: cents(100),
      date: isoDate('2027-01-01'),
      purpose: 'saldo',
    },
    'p1',
    clock,
    ids('m'),
  );
  const path = recordPath('transfer', 'tr-m-1');
  store.putRaw(path, (store.getRaw(path) ?? '').replace('100', '200'));
}

describe('runTransfers and confirmTransfer (plan 3c, task 5)', () => {
  it('a first transfer is a proposal and writes nothing', async () => {
    const store = await storeWith(...april);
    const empty = await snapshot(store);
    expect(await run(store)).toEqual({
      status: 'reconciled',
      written: 0,
      completed: 0,
      proposals: [
        {
          id: 'p-giro-o',
          transactionId: 'o',
          fromAccountId: 'acc-app-b',
          toAccountId: 'acc-app-a',
          legIds: ['i'],
          reason: 'new-pair',
        },
      ],
    });
    expect(await snapshot(store)).toEqual(empty);
  });

  it('confirming saldo writes one transfer with both legs; the next month is automatic', async () => {
    const store = await storeWith(...april);
    expect(await confirm(store, 'p-giro-o')).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      transferId: 'tr-o',
    });
    expect(await transfers(store)).toEqual([
      {
        id: 'tr-o',
        v: 1,
        rev: 1,
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        amount: 20000,
        date: '2027-04-02',
        outTransactionId: 'o',
        inTransactionId: 'i',
        purpose: 'saldo',
        source: 'confirmed',
      },
    ]);
    const { operations } = await readJournal(store);
    expect(operations.map((o) => [o.kind, o.summary])).toEqual([
      ['transfer.confirm', 'Confermato un giroconto.'],
    ]);
    expect(Object.fromEntries(await usesOf(store))).toEqual({ o: ['giroconto'], i: ['giroconto'] });
    expect(await run(store)).toMatchObject({ written: 0, proposals: [] });

    await put(store, 'transaction', [
      ...may,
      // Appartamento A → Appartamento B: the other direction is a new pair.
      tx('b', 'acc-app-a', '2027-05-10', -8000, APT_B),
    ]);
    const result = await run(store);
    expect(result).toEqual({
      status: 'reconciled',
      written: 1,
      completed: 0,
      proposals: [expect.objectContaining({ id: 'p-giro-b', reason: 'new-pair', legIds: [] })],
      operationId: 'r-1',
    });
    const auto = (await transfers(store)).find((t) => t.id === 'tr-o2');
    expect(auto).toMatchObject({ source: 'auto', purpose: 'saldo', inTransactionId: 'i2' });
    expect((await readJournal(store)).operations.at(-1)).toMatchObject({
      kind: 'transfer.reconcile',
      summary: 'Riconciliati i giroconti: 1 automatico, 1 da rivedere.',
    });

    // The second run writes nothing.
    const once = await snapshot(store);
    expect(await run(store, 's')).toEqual({
      status: 'reconciled',
      written: 0,
      completed: 0,
      proposals: [expect.objectContaining({ id: 'p-giro-b' })],
    });
    expect(await snapshot(store)).toEqual(once);
  });

  it('a dry run writes nothing and says what a real run writes', async () => {
    const store = await storeWith(...april, ...may);
    await confirm(store, 'p-giro-o');
    const before = await snapshot(store);
    const dry = await run(store, 'd', true);
    expect(await snapshot(store)).toEqual(before);
    expect(dry).toEqual({ status: 'reconciled', written: 1, completed: 0, proposals: [] });
  });

  it('rememberPair false: a one-off, the next one is not automatic', async () => {
    const store = await storeWith(...april, ...may);
    expect(await confirm(store, 'p-giro-o', 'saldo', { rememberPair: false })).toMatchObject({
      status: 'confirmed',
    });
    expect((await transfers(store))[0]).toMatchObject({ id: 'tr-o', oneOff: true });
    expect(await run(store)).toMatchObject({
      written: 0,
      proposals: [{ id: 'p-giro-o2', reason: 'new-pair' }],
    });
  });

  it('two confirmations with different purposes: purpose-conflict', async () => {
    // May has two candidate legs, so it stays a proposal (with the purpose of the pair) even
    // though the pair is known; confirmed as mutuo, the pair has two purposes.
    const store = await storeWith(
      ...april,
      ...may,
      tx('i2b', 'acc-app-a', '2027-05-06', 15000),
      tx('o3', 'acc-app-b', '2027-06-01', -5000, APT_A),
    );
    await confirm(store, 'p-giro-o', 'saldo', {}, 'c');
    expect(await run(store, 'd', true)).toMatchObject({
      written: 1,
      proposals: [{ id: 'p-giro-o2', reason: 'several-legs', purpose: 'saldo' }],
    });
    await confirm(store, 'p-giro-o2', 'mutuo', { otherLegId: 'i2' }, 'k');
    expect(await run(store)).toEqual({
      status: 'reconciled',
      written: 0,
      completed: 0,
      proposals: [expect.objectContaining({ id: 'p-giro-o3', reason: 'purpose-conflict' })],
    });
  });

  it('several legs: the person picks one; an id outside the legs is refused', async () => {
    const store = await storeWith(...april, tx('i-bis', 'acc-app-a', '2027-04-03', 20000));
    expect(await run(store)).toMatchObject({
      proposals: [{ id: 'p-giro-o', legIds: ['i', 'i-bis'], reason: 'several-legs' }],
    });
    const before = await snapshot(store);
    expect(await confirm(store, 'p-giro-o', 'saldo', { otherLegId: 'x' })).toEqual({
      status: 'refused',
      reason: 'leg-not-allowed',
    });
    expect(await snapshot(store)).toEqual(before);
    expect(await confirm(store, 'p-giro-o', 'altro', { otherLegId: 'i-bis' })).toMatchObject({
      status: 'confirmed',
    });
    expect((await transfers(store))[0]).toMatchObject({
      inTransactionId: 'i-bis',
      purpose: 'altro',
    });
  });

  it('several legs without a choice: only the movement of the proposal', async () => {
    const store = await storeWith(...april, tx('i-bis', 'acc-app-a', '2027-04-03', 20000));
    await confirm(store, 'p-giro-o');
    expect((await transfers(store))[0]).not.toHaveProperty('inTransactionId');
  });

  it('one leg without a statement of the other account is enough', async () => {
    const store = await storeWith(tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B));
    expect(await confirm(store, 'p-giro-i', 'saldo')).toMatchObject({ transferId: 'tr-i' });
    expect((await transfers(store))[0]).toEqual({
      id: 'tr-i',
      v: 1,
      rev: 1,
      fromAccountId: 'acc-app-b',
      toAccountId: 'acc-app-a',
      amount: 20000,
      date: '2027-04-07',
      inTransactionId: 'i',
      purpose: 'saldo',
      source: 'confirmed',
    });
  });

  it('one leg confirmed, then the other statement: the transfer is completed, never doubled', async () => {
    const store = await storeWith(tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B));
    await confirm(store, 'p-giro-i');
    await put(store, 'transaction', [april[0] as ReturnType<typeof tx>]);
    expect(await run(store, 'd', true)).toEqual({
      status: 'reconciled',
      written: 0,
      completed: 1,
      proposals: [],
    });
    const result = await run(store);
    expect(result).toMatchObject({ written: 0, completed: 1, proposals: [], operationId: 'r-1' });
    expect(await transfers(store)).toEqual([
      {
        id: 'tr-i',
        v: 1,
        rev: 2,
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        amount: 20000,
        date: '2027-04-07',
        outTransactionId: 'o',
        inTransactionId: 'i',
        purpose: 'saldo',
        source: 'confirmed',
      },
    ]);
    expect((await readJournal(store)).operations.at(-1)).toMatchObject({
      kind: 'transfer.reconcile',
      summary: 'Riconciliati i giroconti: 1 automatico, 0 da rivedere.',
    });
    expect(Object.fromEntries(await usesOf(store))).toEqual({ i: ['giroconto'], o: ['giroconto'] });
    const once = await snapshot(store);
    expect(await run(store, 's')).toMatchObject({ written: 0, completed: 0 });
    expect(await snapshot(store)).toEqual(once);

    // Undone, the transfer has its one leg again.
    await undoOperation(store, 'r-1', 'p1', clock, ids('u'));
    const [back] = await transfers(store);
    expect(back).toMatchObject({ id: 'tr-i', inTransactionId: 'i' });
    expect(back).not.toHaveProperty('outTransactionId');
    expect(Object.fromEntries(await usesOf(store))).toEqual({ i: ['giroconto'] });
  });

  it('a late leg: completes the transfer, or is another one, as the person says (plan 67)', async () => {
    const late = async () => {
      const store = await storeWith(tx('i', 'acc-app-a', '2027-04-20', 20000, APT_B));
      await confirm(store, 'p-giro-i');
      await put(store, 'transaction', [april[0] as ReturnType<typeof tx>]);
      expect(await run(store)).toMatchObject({
        written: 0,
        completed: 0,
        proposals: [{ id: 'p-giro-o', reason: 'late-leg', completes: 'tr-i' }],
      });
      return store;
    };
    const one = await late();
    expect(await confirm(one, 'p-giro-o', 'saldo', { completes: 'tr-x' }, 'k')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    await confirm(one, 'p-giro-o', 'saldo', { completes: 'tr-i' }, 'k');
    expect(await transfers(one)).toMatchObject([
      { id: 'tr-i', inTransactionId: 'i', outTransactionId: 'o' },
    ]);
    const two = await late();
    await confirm(two, 'p-giro-o', 'saldo', { asNew: true }, 'k');
    expect((await transfers(two)).map((t) => t.id)).toEqual(['tr-i', 'tr-o']);
    expect(await run(two, 's')).toMatchObject({ written: 0, completed: 0, proposals: [] });
  });

  describe('cancelAutomaticTransfer (plan 64, R-G9)', () => {
    const cancel = (store: MemoryStore, id: string, prefix = 'x') =>
      cancelAutomaticTransfer(store, id, 'p1', clock, ids(prefix));

    it('an automatic transfer goes and is asked again, never automatic', async () => {
      const store = await storeWith(...april, ...may);
      await confirm(store, 'p-giro-o');
      await run(store);
      expect(await cancel(store, 'tr-o')).toEqual({ status: 'refused', reason: 'not-automatic' });
      expect(await cancel(store, 'nope')).toEqual({
        status: 'refused',
        reason: 'unknown-transfer',
      });
      expect(await cancel(store, 'tr-o2')).toEqual({ status: 'cancelled', operationId: 'x-1' });
      expect(await run(store, 's')).toMatchObject({
        written: 0,
        proposals: [{ id: 'p-giro-o2', legIds: ['i2'], reason: 'undone', purpose: 'saldo' }],
      });
      // Confirmed with another purpose, it holds the undo of the cancellation.
      expect(
        await confirm(store, 'p-giro-o2', 'altro', { rememberPair: false }, 'k'),
      ).toMatchObject({ status: 'confirmed', transferId: 'tr-o2' });
      expect(await undoBlockedBy(store, 'x-1')).toEqual(['tr-o2']);
      await undoOperation(store, 'k-1', 'p1', clock, ids('u'));
      expect(await undoBlockedBy(store, 'x-1')).toEqual([]);
      await undoOperation(store, 'x-1', 'p1', clock, ids('v'));
      expect((await transfers(store)).find((t) => t.id === 'tr-o2')).toMatchObject({
        source: 'auto',
        purpose: 'saldo',
      });
      expect(await run(store, 'w')).toMatchObject({ written: 0, proposals: [] });
    });

    it('a confirmed one loses only the leg tied to it, and gets it back with another purpose', async () => {
      const store = await storeWith(tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B));
      await confirm(store, 'p-giro-i', 'saldo', { rememberPair: false });
      await put(store, 'transaction', [april[0] as ReturnType<typeof tx>]);
      await run(store);
      expect(await cancel(store, 'tr-i')).toEqual({ status: 'cancelled', operationId: 'x-1' });
      const [half] = await transfers(store);
      expect(half).toMatchObject({ id: 'tr-i', inTransactionId: 'i', source: 'confirmed' });
      expect(half).not.toHaveProperty('outTransactionId');
      expect(await run(store, 's')).toMatchObject({
        completed: 0,
        proposals: [{ id: 'p-giro-o', legIds: [], reason: 'undone', completes: 'tr-i' }],
      });
      expect(await undoBlockedBy(store, 'x-1')).toEqual([]);
      expect(await confirm(store, 'p-giro-o', 'altro', {}, 'k')).toMatchObject({
        status: 'confirmed',
        transferId: 'tr-i',
      });
      expect(await undoBlockedBy(store, 'x-1')).toEqual(['tr-i']);
      const all = await transfers(store);
      expect(all).toHaveLength(1);
      expect(all[0]).toMatchObject({
        outTransactionId: 'o',
        inTransactionId: 'i',
        purpose: 'altro',
        date: '2027-04-07',
      });
      expect(all[0]).not.toHaveProperty('oneOff');
      await undoOperation(store, 'k-1', 'p1', clock, ids('u'));
      expect((await transfers(store))[0]).toMatchObject({ purpose: 'saldo', oneOff: true });
    });

    it('a movement whose match was taken back is never a transfer by itself', async () => {
      const store = await storeWith(...april, ...may);
      await confirm(store, 'p-giro-o');
      const match = BillMatchSchema.parse({
        ...base,
        id: 'm-bill-b-amount-o2',
        itemType: 'bill',
        itemId: 'b',
        transactionId: 'o2',
        transactionDate: '2027-05-03',
        amount: 15000,
        part: 'amount',
        confirmed: true,
        by: 'auto',
      });
      const path = recordPath('match', match.id);
      const write = (kind: string, before: unknown, after: unknown, prefix: string) =>
        commitChange(
          store,
          { profileId: 'p1', kind, summary: kind, changes: [{ path, before, after }] },
          clock,
          ids(prefix),
        );
      await write('match.reconcile', undefined, match, 'm');
      await write('match.cancel-auto', match, undefined, 'n');
      expect(await run(store)).toMatchObject({
        written: 0,
        proposals: [{ id: 'p-giro-o2', reason: 'undone' }],
      });
    });

    it('writes nothing on a store the journal does not explain', async () => {
      const store = await storeWith(...april);
      await diverge(store);
      expect(await cancel(store, 'tr-m-1')).toEqual({
        status: 'refused',
        reason: 'inconsistent-store',
      });
    });
  });

  it('setTransferPurpose: the purpose changes also after the other leg is tied (R-G9)', async () => {
    const store = await storeWith(tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B));
    await confirm(store, 'p-giro-i', 'saldo', { rememberPair: false });
    await put(store, 'transaction', [april[0] as ReturnType<typeof tx>]);
    await run(store);
    const purpose = (transferId: string, to: TransferPurpose, prefix = 'p') =>
      setTransferPurpose(store, { transferId, purpose: to }, 'p1', clock, ids(prefix));
    expect(await purpose('tr-i', 'saldo')).toEqual({ status: 'unchanged' });
    expect(await purpose('nope', 'altro')).toEqual({
      status: 'refused',
      reason: 'unknown-transfer',
    });
    expect(await purpose('tr-i', 'altro')).toEqual({
      status: 'changed',
      operationId: 'p-1',
      pair: 'one-off',
    });
    const [changed] = await transfers(store);
    expect(changed).toMatchObject({
      outTransactionId: 'o',
      inTransactionId: 'i',
      purpose: 'altro',
      source: 'confirmed',
      oneOff: true,
      rev: 3,
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'p-1');
    expect(op).toMatchObject({
      kind: 'transfer.purpose',
      summary:
        'Cambiato lo scopo di un giroconto di € 200,00 del 2027-04-07: da Restituzione tra conti a Altro.',
    });
    // A change after Robin's: the leg no longer comes off by itself.
    expect(await cancelAutomaticTransfer(store, 'tr-i', 'p1', clock, ids('x'))).toEqual({
      status: 'refused',
      reason: 'not-automatic',
    });
    await undoOperation(store, 'p-1', 'p1', clock, ids('u'));
    expect((await transfers(store))[0]).toMatchObject({ purpose: 'saldo', outTransactionId: 'o' });
    await recordManualTransfer(
      store,
      {
        fromAccountId: 'acc-app-a',
        toAccountId: 'acc-app-b',
        amount: cents(100),
        date: isoDate('2027-01-01'),
        purpose: 'saldo',
      },
      'p1',
      clock,
      ids('m'),
    );
    expect(await purpose('tr-m-1', 'altro')).toEqual({
      status: 'refused',
      reason: 'not-confirmed',
    });
    await diverge(store);
    expect(await purpose('tr-i', 'altro', 'q')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });

  it('setTransferPurpose on a remembered pair: the next transfers take it (R-G9, R517)', async () => {
    const store = await storeWith(...april, ...may);
    await confirm(store, 'p-giro-o');
    const change = (prefix: string, to: TransferPurpose = 'mutuo') =>
      setTransferPurpose(store, { transferId: 'tr-o', purpose: to }, 'p1', clock, ids(prefix));
    // The only transfer of the pair: the pair takes the new purpose.
    expect(await change('p')).toEqual({ status: 'changed', operationId: 'p-1', pair: 'follows' });
    expect(await run(store)).toMatchObject({ written: 1, proposals: [] });
    expect((await transfers(store)).find((t) => t.id === 'tr-o2')).toMatchObject({
      source: 'auto',
      purpose: 'mutuo',
    });
    // Another confirmed transfer of the pair with its own purpose: the latest change still holds
    // for the next ones (user1, 9 December 2026); the confirmed one keeps its purpose.
    await put(store, 'transaction', [
      tx('o3', 'acc-app-b', '2027-06-03', -5000, APT_A),
      tx('i3', 'acc-app-a', '2027-06-04', 5000),
    ]);
    await cancelAutomaticTransfer(store, 'tr-o2', 'p1', clock, ids('x'));
    // The test clock stands still: operations of one instant are in the order of their ids.
    await confirm(store, 'p-giro-o2', 'altro', {}, 'pk');
    expect(await change('q', 'saldo')).toEqual({
      status: 'changed',
      operationId: 'q-1',
      pair: 'follows',
    });
    expect(await run(store, 's', true)).toMatchObject({ written: 1, proposals: [] });
    expect((await transfers(store)).find((t) => t.id === 'tr-o2')).toMatchObject({
      purpose: 'altro',
    });
    // Undone, the change no longer speaks: two purposes, the pair is asked again.
    await undoOperation(store, 'q-1', 'p1', clock, ids('u'));
    expect(await run(store, 'v', true)).toMatchObject({
      written: 0,
      proposals: [{ id: 'p-giro-o3', reason: 'purpose-conflict' }],
    });
    // Changed again, then a confirmation with another purpose is the latest word: asked again.
    await change('w', 'saldo');
    expect(await run(store, 'z')).toMatchObject({ written: 1, proposals: [] });
    expect((await transfers(store)).find((t) => t.id === 'tr-o3')).toMatchObject({
      source: 'auto',
      purpose: 'saldo',
    });
    await cancelAutomaticTransfer(store, 'tr-o3', 'p1', clock, ids('y'));
    await confirm(store, 'p-giro-o3', 'mutuo', {}, 'yy');
    await put(store, 'transaction', [tx('o4', 'acc-app-b', '2027-07-03', -7000, APT_A)]);
    expect(await run(store, 'zz', true)).toMatchObject({
      written: 0,
      proposals: [{ id: 'p-giro-o4', reason: 'purpose-conflict' }],
    });
  });

  it('a change of purpose holds after a confirmation with the same purpose (review I2)', async () => {
    // The test clock stands still: the prefixes are in the order of the operations.
    const store = await storeWith(...april, ...may);
    await confirm(store, 'p-giro-o', 'saldo', {}, 'a');
    await run(store, 'b');
    await cancelAutomaticTransfer(store, 'tr-o2', 'p1', clock, ids('c'));
    await confirm(store, 'p-giro-o2', 'mutuo', {}, 'd');
    await setTransferPurpose(
      store,
      { transferId: 'tr-o', purpose: 'altro' },
      'p1',
      clock,
      ids('e'),
    );
    await put(store, 'transaction', [tx('o3', 'acc-app-b', '2027-06-03', -5000, APT_A)]);
    await run(store, 'f');
    expect((await transfers(store)).find((t) => t.id === 'tr-o3')).toMatchObject({
      source: 'auto',
      purpose: 'altro',
    });
    await cancelAutomaticTransfer(store, 'tr-o3', 'p1', clock, ids('g'));
    await confirm(store, 'p-giro-o3', 'altro', {}, 'h');
    await put(store, 'transaction', [tx('o4', 'acc-app-b', '2027-07-03', -7000, APT_A)]);
    expect(await run(store, 'i', true)).toMatchObject({ written: 1, proposals: [] });
  });

  it('the state changed after the proposal: unknown-proposal or leg-not-allowed, nothing written', async () => {
    // The movement of the proposal excluded.
    const excluded = await storeWith(...april);
    await run(excluded, 'd', true);
    await excludeMovement(
      excluded,
      { transactionId: 'o', reason: 'doppione' },
      'p1',
      clock,
      ids('x'),
    );
    let before = await snapshot(excluded);
    expect(await confirm(excluded, 'p-giro-o')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await snapshot(excluded)).toEqual(before);

    // The movement of the proposal became a leg of another transfer: the statement of the
    // other account came in later, and its outgoing was confirmed with it.
    const linked = await storeWith(tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B));
    expect(await run(linked, 'd', true)).toMatchObject({ proposals: [{ id: 'p-giro-i' }] });
    await put(linked, 'transaction', [april[0] as ReturnType<typeof tx>]);
    expect(await confirm(linked, 'p-giro-o', 'saldo', { otherLegId: 'i' })).toMatchObject({
      transferId: 'tr-o',
    });
    before = await snapshot(linked);
    expect(await confirm(linked, 'p-giro-i', 'saldo', {}, 'k')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await snapshot(linked)).toEqual(before);

    // The other leg excluded after the proposal: unknown-proposal, with or without otherLegId
    // (fix round 1, Minor 3); an id that never was a leg stays leg-not-allowed.
    const leg = await storeWith(...april);
    await excludeMovement(leg, { transactionId: 'i', reason: 'doppione' }, 'p1', clock, ids('x'));
    before = await snapshot(leg);
    expect(await confirm(leg, 'p-giro-o', 'saldo', { otherLegId: 'i' })).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await confirm(leg, 'p-giro-o', 'saldo', { legIds: ['i'] })).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await confirm(leg, 'p-giro-o', 'saldo', { otherLegId: 'x' })).toEqual({
      status: 'refused',
      reason: 'leg-not-allowed',
    });
    expect(await snapshot(leg)).toEqual(before);
    // The legs shown are the legs now: confirmed.
    expect(await confirm(leg, 'p-giro-o', 'saldo', { legIds: [] }, 'k')).toMatchObject({
      status: 'confirmed',
    });
    expect(await confirm(leg, 'p-giro-nessuna')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
  });

  it('a leg cannot be excluded while its transfer is live: has-dependents', async () => {
    const store = await storeWith(...april);
    await confirm(store, 'p-giro-o');
    for (const transactionId of ['o', 'i']) {
      expect(
        await excludeMovement(store, { transactionId, reason: 'doppione' }, 'p1', clock, ids('x')),
      ).toEqual({ status: 'refused', reason: 'has-dependents', recordIds: ['tr-o'] });
    }
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect(
      await excludeMovement(
        store,
        { transactionId: 'i', reason: 'doppione' },
        'p1',
        clock,
        ids('x'),
      ),
    ).toMatchObject({ status: 'excluded' });
  });

  it('refuses a diverged store and writes nothing', async () => {
    const store = await storeWith(...april);
    await diverge(store);
    const diverged = await snapshot(store);
    const refused = { status: 'refused', reason: 'inconsistent-store' };
    expect(await run(store)).toEqual(refused);
    expect(await confirm(store, 'p-giro-o')).toEqual(refused);
    expect(
      await recordManualTransfer(
        store,
        {
          fromAccountId: 'acc-app-a',
          toAccountId: 'acc-app-b',
          amount: cents(100),
          date: isoDate('2027-01-01'),
          purpose: 'saldo',
        },
        'p1',
        clock,
        ids('z'),
      ),
    ).toEqual(refused);
    expect(await snapshot(store)).toEqual(diverged);
  });
});

describe('recordManualTransfer (plan 3c, task 5; section 24)', () => {
  const manual = (store: MemoryStore, extra = {}) =>
    recordManualTransfer(
      store,
      {
        fromAccountId: 'acc-app-a',
        toAccountId: 'acc-app-b',
        amount: cents(6300),
        date: isoDate('2027-04-30'),
        purpose: 'saldo',
        ...extra,
      },
      'p1',
      clock,
      ids('m'),
    );

  it('writes a manual transfer without movements in one transfer.manual operation', async () => {
    const store = await storeWith();
    expect(await manual(store)).toEqual({
      status: 'recorded',
      operationId: 'm-2',
      transferId: 'tr-m-1',
    });
    expect(await transfers(store)).toEqual([
      {
        id: 'tr-m-1',
        v: 1,
        rev: 1,
        fromAccountId: 'acc-app-a',
        toAccountId: 'acc-app-b',
        amount: 6300,
        date: '2027-04-30',
        purpose: 'saldo',
        source: 'manual',
      },
    ]);
    expect((await readJournal(store)).operations.map((o) => [o.kind, o.summary])).toEqual([
      [
        'transfer.manual',
        'Registrata una restituzione a mano di € 63,00 il 2027-04-30 da Appartamento non più nel gruppo · Conto a Appartamento non più nel gruppo · Conto.',
      ],
    ]);
  });

  it('E2: the same transfer again is unchanged; a second identical one needs its own id', async () => {
    const store = await storeWith();
    await manual(store);
    expect(await manual(store)).toEqual({ status: 'unchanged', transferId: 'tr-m-1' });
    expect(await manual(store, { id: 'tr-contanti-2' })).toMatchObject({
      status: 'recorded',
      transferId: 'tr-contanti-2',
    });
    expect(await manual(store, { id: 'tr-contanti-2' })).toEqual({
      status: 'unchanged',
      transferId: 'tr-contanti-2',
    });
    expect(await manual(store, { id: 'tr-contanti-2', amount: cents(100) })).toEqual({
      status: 'refused',
      reason: 'id-in-use',
    });
    expect(await transfers(store)).toHaveLength(2);
  });

  it.each([
    ['unknown-account', { toAccountId: 'acc-nessuno' }],
    ['same-account', { toAccountId: 'acc-app-a' }],
    ['invalid-amount', { amount: cents(0) }],
    ['invalid-amount', { amount: cents(-100) }],
  ])('refuses %s and writes nothing', async (reason, extra) => {
    const store = await storeWith();
    expect(await manual(store, extra)).toEqual({ status: 'refused', reason });
    expect(await snapshot(store)).toEqual(await snapshot(await storeWith()));
  });
});

describe('a repayment recorded by hand takes its statement transfer (#43)', () => {
  // € 300,00 from Appartamento B to Appartamento A, written by hand on 3 March 2026.
  const repay = (store: MemoryStore) =>
    recordManualTransfer(
      store,
      {
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        amount: cents(30000),
        date: isoDate('2026-03-03'),
        purpose: 'saldo',
      },
      'p1',
      clock,
      ids('m'),
    );
  const o = tx('o', 'acc-app-b', '2026-03-05', -30000, APT_A);
  const i = tx('i', 'acc-app-a', '2026-03-05', 30000);
  const written = {
    id: 'tr-m-1',
    v: 1,
    fromAccountId: 'acc-app-b',
    toAccountId: 'acc-app-a',
    amount: 30000,
    date: '2026-03-03',
    purpose: 'saldo',
  };
  /** The «giroconto» items of March in «Saldo tra conti». */
  const march = async (store: MemoryStore) => {
    const balances = await loadAccountBalances(store);
    if (balances.status !== 'computed') throw new Error(balances.status);
    return balances.pairs
      .flatMap((p) => p.items)
      .filter((item) => item.kind === 'giroconto' && item.date.startsWith('2026-03'))
      .map((item) => [item.refId, item.amount]);
  };

  it('links in a transfer.reconcile; undone, cancelled and cancelled back as the person says', async () => {
    const store = await storeWith();
    await repay(store);
    await put(store, 'transaction', [o, i]);
    expect(await run(store)).toEqual({
      status: 'reconciled',
      written: 0,
      completed: 1,
      proposals: [],
      operationId: 'r-1',
    });
    const linked = {
      ...written,
      rev: 2,
      outTransactionId: 'o',
      inTransactionId: 'i',
      source: 'auto',
    };
    expect(await transfers(store)).toEqual([linked]);
    expect((await readJournal(store)).operations.at(-1)?.kind).toBe('transfer.reconcile');
    expect(await march(store)).toEqual([['tr-m-1', -30000]]);
    const once = await snapshot(store);
    expect(await run(store, 's')).toMatchObject({ written: 0, completed: 0, proposals: [] });
    // Written again by hand, linked, it is the same repayment (E2).
    expect(await repay(store)).toEqual({ status: 'unchanged', transferId: 'tr-m-1' });
    expect(await snapshot(store)).toEqual(once);

    // Undone, the repayment is written by hand again, without movements.
    await undoOperation(store, 'r-1', 'p1', clock, ids('u'));
    expect(await transfers(store)).toEqual([{ ...written, rev: 3, source: 'manual' }]);
    // As after any run undone whole, the next one links it again.
    expect(await run(store, 'r2')).toMatchObject({ completed: 1 });

    // Cancelled from «Cronologia»: unlinked, never deleted; the movement is to confirm.
    expect(await cancelAutomaticTransfer(store, 'tr-m-1', 'p1', clock, ids('k'))).toEqual({
      status: 'cancelled',
      operationId: 'k-1',
    });
    expect(await transfers(store)).toEqual([{ ...written, rev: 5, source: 'manual' }]);
    expect((await readJournal(store)).operations.find((op) => op.id === 'k-1')).toMatchObject({
      kind: 'transfer.cancel-auto',
      summary: "Scollegata una restituzione a mano dai movimenti dell'estratto.",
    });
    expect(await run(store, 'r3', true)).toMatchObject({
      proposals: [{ transactionId: 'o', reason: 'undone' }],
    });
    // Its undo links it again.
    await undoOperation(store, 'k-1', 'p1', clock, ids('w'));
    expect(await transfers(store)).toEqual([{ ...linked, rev: 6 }]);
  });

  it('linked by the incoming, completed by the outgoing a run later, then cancelled: by hand again', async () => {
    const store = await storeWith();
    await repay(store);
    await put(store, 'transaction', [tx('i', 'acc-app-a', '2026-03-05', 30000, APT_B)]);
    expect(await run(store)).toMatchObject({ written: 0, completed: 1 });
    await put(store, 'transaction', [o]);
    expect(await run(store, 's')).toMatchObject({ written: 0, completed: 1, proposals: [] });
    expect(await transfers(store)).toEqual([
      { ...written, rev: 3, outTransactionId: 'o', inTransactionId: 'i', source: 'auto' },
    ]);
    expect(await cancelAutomaticTransfer(store, 'tr-m-1', 'p1', clock, ids('k'))).toMatchObject({
      status: 'cancelled',
    });
    expect(await transfers(store)).toEqual([{ ...written, rev: 4, source: 'manual' }]);
  });

  it('D2 B: an automatic double recorded before is dropped in the same operation, undone with it', async () => {
    // January confirmed once: March is automatic, then the same money is written by hand.
    const store = await storeWith(
      tx('jo', 'acc-app-b', '2026-01-10', -10000, APT_A),
      tx('ji', 'acc-app-a', '2026-01-10', 10000),
    );
    await confirm(store, 'p-giro-jo');
    await put(store, 'transaction', [o, i]);
    expect(await run(store, 'a')).toMatchObject({ written: 1, operationId: 'a-1' });
    await repay(store);
    expect(await march(store)).toEqual([
      ['tr-m-1', -30000],
      ['tr-o', -30000],
    ]);
    expect(await run(store)).toMatchObject({ written: 0, completed: 1, operationId: 'r-1' });
    expect((await readJournal(store)).operations.at(-1)?.changes.map((c) => c.path)).toEqual([
      recordPath('transfer', 'tr-m-1'),
      recordPath('transfer', 'tr-o'),
    ]);
    expect(await march(store)).toEqual([['tr-m-1', -30000]]);
    const all = await transfers(store);
    expect(all.find((t) => t.id === 'tr-m-1')).toMatchObject({
      outTransactionId: 'o',
      inTransactionId: 'i',
      source: 'auto',
    });
    expect(all.find((t) => t.id === 'tr-o')).toMatchObject({ deleted: true });
    // Gone: «Annulla» of the run in «Cronologia» skips it.
    expect(await cancelAutomaticTransfer(store, 'tr-o', 'p1', clock, ids('k'))).toEqual({
      status: 'refused',
      reason: 'unknown-transfer',
    });

    // M3: «Annulla» of the run from «Cronologia» unlinks the repayment and brings the double back.
    expect(await cancelAutomaticTransfer(store, 'tr-m-1', 'p1', clock, ids('n'))).toMatchObject({
      status: 'cancelled',
    });
    expect(await march(store)).toEqual([
      ['tr-m-1', -30000],
      ['tr-o', -30000],
    ]);
    expect((await transfers(store)).find((t) => t.id === 'tr-o')).toMatchObject({
      outTransactionId: 'o',
      inTransactionId: 'i',
      source: 'auto',
    });
    expect(await transfers(store)).not.toContainEqual(expect.objectContaining({ deleted: true }));
    // The person took the merge back: the next opening does not make it again.
    expect(await run(store, 'q')).toMatchObject({ written: 0, completed: 0 });
    // Its undo merges again, in one operation.
    await undoOperation(store, 'n-1', 'p1', clock, ids('v'));
    expect(await march(store)).toEqual([['tr-m-1', -30000]]);
    await undoOperation(store, 'v-1', 'p1', clock, ids('x'));

    await undoOperation(store, 'r-1', 'p1', clock, ids('u'), { cascade: true });
    const back = await transfers(store);
    expect(back.find((t) => t.id === 'tr-m-1')).toMatchObject({ source: 'manual' });
    expect(back.find((t) => t.id === 'tr-m-1')).not.toHaveProperty('outTransactionId');
    expect(back.find((t) => t.id === 'tr-o')).not.toHaveProperty('deleted');
  });
});

describe('a repayment by hand stays removable after Robin linked it (#43, I1)', () => {
  const repay = () =>
    recordManualTransfer(
      store,
      {
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        amount: cents(30000),
        date: isoDate('2026-03-03'),
        purpose: 'saldo',
      },
      'p1',
      clock,
      ids('m'),
    );
  let store: MemoryStore;
  const live = async () => (await loadAll(store, 'transfer', TransferSchema)).records;

  it('linked: its undo deletes it, the statement transfer is free again; the redo brings it back', async () => {
    store = await storeWith();
    await repay();
    await put(store, 'transaction', [
      tx('o', 'acc-app-b', '2026-03-05', -30000, APT_A),
      tx('i', 'acc-app-a', '2026-03-05', 30000),
    ]);
    await run(store);
    expect(await undoBlockedBy(store, 'm-2')).toEqual([]);
    const undo = await undoOperation(store, 'm-2', 'p1', clock, ids('u'));
    expect(undo.changes).toHaveLength(1);
    expect(await live()).toEqual([]);
    // As with no repayment: a pair never seen is a transfer to confirm.
    expect(await run(store, 's', true)).toMatchObject({
      written: 0,
      completed: 0,
      proposals: [{ transactionId: 'o', legIds: ['i'], reason: 'new-pair' }],
    });
    await undoOperation(store, undo.id, 'p1', clock, ids('w'));
    expect(await live()).toMatchObject([
      { id: 'tr-m-1', outTransactionId: 'o', inTransactionId: 'i', source: 'auto' },
    ]);
  });

  it('unlinked from «Cronologia»: its undo deletes it too', async () => {
    store = await storeWith();
    await repay();
    await put(store, 'transaction', [tx('o', 'acc-app-b', '2026-03-05', -30000, APT_A)]);
    await run(store);
    await cancelAutomaticTransfer(store, 'tr-m-1', 'p1', clock, ids('k'));
    await undoOperation(store, 'm-2', 'p1', clock, ids('u'));
    expect(await live()).toEqual([]);
  });

  it('deleted with its own undo: the old link or unlink cannot bring it back (final review M1)', async () => {
    store = await storeWith();
    await repay();
    await put(store, 'transaction', [tx('o', 'acc-app-b', '2026-03-05', -30000, APT_A)]);
    await run(store);
    await cancelAutomaticTransfer(store, 'tr-m-1', 'p1', clock, ids('k'));
    await undoOperation(store, 'm-2', 'p1', clock, ids('u'));
    const { operations } = await readJournal(store);
    for (const kind of ['transfer.reconcile', 'transfer.cancel-auto']) {
      const id = operations.find((o) => o.kind === kind)?.id ?? '';
      await expect(undoOperation(store, id, 'p1', clock, ids('z'))).rejects.toThrow('depend on it');
    }
    expect(await live()).toEqual([]);
  });

  it('changed by a person since (its purpose is no run): still refused', async () => {
    store = await storeWith();
    await repay();
    const path = recordPath('transfer', 'tr-m-1');
    const before = TransferSchema.parse(await store.readJson(path));
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'transfer.purpose',
        summary: 'x',
        changes: [{ path, before, after: { ...before, purpose: 'altro' } }],
      },
      clock,
      ids('h'),
    );
    await expect(undoOperation(store, 'm-2', 'p1', clock, ids('u'))).rejects.toThrow(
      'later operation',
    );
  });
});
