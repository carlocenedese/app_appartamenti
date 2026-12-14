import { describe, expect, it } from 'vitest';
import {
  AccountSchema,
  BankTransactionSchema,
  BillMatchSchema,
  MovementClassSchema,
  cashBalances,
  cents,
  commitChange,
  isoDate,
  loadCashBalances,
  PaymentSchema,
  recordManualTransfer,
  TransferSchema,
  confirmIncome,
  excludeMovement,
  excludedIds,
  loadAll,
  readJournal,
  recordPath,
  StatementSchema,
  listExclusionProposals,
  listMovements,
  runReconcile,
  supersededPending,
  saveTenant,
  undoByHand,
  undoOperation,
  undoRefusal,
  yearMonth,
} from '../src/index';
import type { MovementClass } from '../src/index';
import { clock, ids, snapshot, year, yearStore } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

/** The year, plus `t1`: a second copy of the exact January rent of `t-anna` (a duplicate). */
async function duplicateStore() {
  const store = await yearStore();
  const original = (year.records.transaction ?? []).find((t) => t.id === 'tx-anna-2026-01');
  const t1 = BankTransactionSchema.parse({ ...original, id: 't1' });
  await store.writeJsonAtomic(recordPath('transaction', 't1'), t1);
  return store;
}
const dryRun = async (store: Awaited<ReturnType<typeof duplicateStore>>) => {
  const r = await runReconcile(store, 'p1', clock, ids('dry'), { dryRun: true });
  if (r.status !== 'reconciled') throw new Error('refused');
  return r;
};
const exclude = (
  store: Awaited<ReturnType<typeof duplicateStore>>,
  transactionId = 't1',
  prefix = 'x',
) => excludeMovement(store, { transactionId, reason: 'doppione' }, 'p1', clock, ids(prefix));
const classes = async (store: Awaited<ReturnType<typeof duplicateStore>>) =>
  (await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })).records;

describe('excludedIds', () => {
  it('lists the movements of the live exclusions only', () => {
    const c = (over: Partial<MovementClass> & { transactionId: string }): MovementClass => ({
      id: `mc-${over.transactionId}`,
      v: 1,
      rev: 1,
      kind: 'escluso',
      excludeReason: 'doppione',
      ...over,
    });
    expect(
      excludedIds([
        c({ transactionId: 'a' }),
        c({ transactionId: 'b', deleted: true }),
        c({ transactionId: 'c', kind: 'utenze', excludeReason: undefined, apartmentId: 'a1' }),
      ]),
    ).toEqual(new Set(['a']));
  });
});

describe('excludeMovement (plan 3c, task 1)', () => {
  it('excludes a duplicate in one operation: the reconciliation no longer sees it', async () => {
    const store = await duplicateStore();
    const baseline = await dryRun(store);
    expect(baseline.proposals.some((p) => p.transactionId === 'tx-anna-2026-01')).toBe(true);
    expect(await exclude(store)).toEqual({ status: 'excluded', operationId: 'x-1' });
    const { operations } = await readJournal(store);
    expect(operations.map((o) => [o.kind, o.summary, o.apartmentId])).toEqual([
      ['movement.exclude', 'Movimento escluso.', 'a1'],
    ]);
    expect(await classes(store)).toEqual([
      {
        id: 'mc-t1',
        v: 1,
        rev: 1,
        transactionId: 't1',
        kind: 'escluso',
        excludeReason: 'doppione',
      },
    ]);
    const after = await dryRun(store);
    expect(after.proposals.some((p) => p.transactionId === 't1')).toBe(false);
    // The original is the automatic payment now; the duplicate gives none.
    const run = await runReconcile(store, 'p1', clock, ids('r'));
    expect(run).toMatchObject({ written: 1 });
    const payments = (await readJournal(store)).operations.flatMap((o) =>
      o.changes.map((c) => c.path),
    );
    expect(payments).toContain(recordPath('payment', 'pay-tx-anna-2026-01'));
    expect(payments).not.toContain(recordPath('payment', 'pay-t1'));
  });

  it('undoing the exclusion deletes it: the next run treats the movement as before', async () => {
    const store = await duplicateStore();
    const baseline = await dryRun(store);
    expect(baseline.proposals.some((p) => p.transactionId === 't1')).toBe(false);
    await exclude(store);
    await undoOperation(store, 'x-1', 'p1', clock, ids('u'));
    expect(await classes(store)).toMatchObject([{ id: 'mc-t1', rev: 2, deleted: true }]);
    expect(await dryRun(store)).toEqual(baseline);
    // Excluded again over the deleted record.
    expect(await exclude(store, 't1', 'y')).toMatchObject({ status: 'excluded' });
    expect(await classes(store)).toMatchObject([{ id: 'mc-t1', rev: 3, kind: 'escluso' }]);
    expect((await classes(store))[0]).not.toHaveProperty('deleted');
  });

  it('refuses without writing: unknown or deleted movement, already excluded, inconsistent store', async () => {
    const store = await duplicateStore();
    const t1 = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
      (t) => t.id === 't1',
    );
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test',
        summary: 'x',
        changes: [{ path: recordPath('transaction', 't1'), before: t1, after: undefined }],
      },
      clock,
      ids('d'),
    );
    await exclude(store, 'tx-anna-2026-01');
    const before = await snapshot(store);
    expect(await exclude(store, 'nessuno')).toEqual({
      status: 'refused',
      reason: 'unknown-transaction',
    });
    expect(await exclude(store, 't1')).toEqual({
      status: 'refused',
      reason: 'unknown-transaction',
    });
    expect(await exclude(store, 'tx-anna-2026-01')).toEqual({
      status: 'refused',
      reason: 'already-classified',
    });
    expect(await snapshot(store)).toEqual(before);

    await saveTenant(
      store,
      { id: 't-anna', name: 'Anna Verdi', language: 'it' },
      'p1',
      clock,
      ids('a'),
    );
    store.putRaw(recordPath('tenant', 't-anna'), '{"id":"t-anna","v":1,"rev":1,"name":"Altro"}\n');
    const diverged = await snapshot(store);
    expect(await exclude(store, 'tx-bruno-2026-01')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await snapshot(store)).toEqual(diverged);
  });

  it('refuses a movement with a live payment: has-dependents with its id', async () => {
    const store = await duplicateStore();
    await runReconcile(store, 'p1', clock, ids('r'));
    const before = await snapshot(store);
    expect(await exclude(store)).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['pay-t1'],
    });
    expect(await snapshot(store)).toEqual(before);
  });

  it('refuses a movement with a live confirmed match; assumed or unconfirmed ones do not block', async () => {
    const store = await duplicateStore();
    const match = (id: string, over: Record<string, unknown>) =>
      store.writeJsonAtomic(
        recordPath('match', id),
        BillMatchSchema.parse({
          id,
          v: 1,
          rev: 1,
          itemType: 'bill',
          itemId: 'b1',
          transactionId: 't1',
          transactionDate: '2026-01-03',
          amount: 45000,
          part: 'amount',
          confirmed: true,
          by: 'manual',
          ...over,
        }),
      );
    await match('m-assumed', { by: 'assumed' });
    await match('m-proposed', { confirmed: false, by: 'auto' });
    await match('m-gone', { deleted: true });
    await match('m-1', {});
    const before = await snapshot(store);
    expect(await exclude(store)).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['m-1'],
    });
    expect(await snapshot(store)).toEqual(before);
    await store.writeJsonAtomic(
      recordPath('match', 'm-1'),
      BillMatchSchema.parse({
        ...(await loadAll(store, 'match', BillMatchSchema)).records.find((m) => m.id === 'm-1'),
        deleted: true,
      }),
    );
    expect(await exclude(store)).toMatchObject({ status: 'excluded' });
  });

  it('a proposal of a movement excluded after it is no longer confirmable', async () => {
    const store = await duplicateStore();
    const proposal = (await dryRun(store)).proposals.find(
      (p) => p.transactionId === 'tx-anna-2026-01',
    );
    expect(proposal).toBeDefined();
    await exclude(store, 'tx-anna-2026-01');
    const input = {
      proposalId: proposal?.id ?? '',
      tenantId: 't-anna',
      parts: [{ kind: 'canone' as const, forMonth: yearMonth('2026-02'), amount: cents(45000) }],
      rememberPayer: true,
    };
    expect(await confirmIncome(store, input, 'p1', clock, ids('k'))).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
  });

  it('a reconciliation never writes an exclusion, even with an evident duplicate', async () => {
    const store = await duplicateStore();
    await runReconcile(store, 'p1', clock, ids('r'));
    await runReconcile(store, 'p1', clock, ids('r2'));
    expect(await classes(store)).toEqual([]);
    const paths = (await readJournal(store)).operations.flatMap((o) =>
      o.changes.map((c) => c.path),
    );
    expect(paths.some((p) => p.includes('movementClass'))).toBe(false);
  });
});

describe('supersededPending (plan 3c, task 2)', () => {
  const account = AccountSchema.parse({
    id: 'c1',
    v: 1,
    rev: 1,
    apartmentId: 'a1',
    label: 'Conto',
    bankProfileId: 'bp',
  });
  const tx = (over: Record<string, unknown> = {}) =>
    BankTransactionSchema.parse({
      id: 'tx1',
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      accountId: 'c1',
      date: '2027-03-30',
      amount: -2500,
      description: 'x',
      statementHash: 'march',
      booked: false,
      ...over,
    });
  const st = (id: string, from: string, to: string, ids: string[], over = {}) =>
    StatementSchema.parse({
      id,
      v: 1,
      rev: 1,
      accountId: 'c1',
      bankProfileId: 'bp',
      fileName: 'f',
      suggestedPath: 'p',
      from,
      to,
      periodSource: 'file',
      rowCount: ids.length,
      transactionIds: ids,
      held: [],
      ...over,
    });
  const march = st('march', '2027-03-01', '2027-03-31', ['tx1']);
  const april = st('april', '2027-03-30', '2027-04-30', []);
  const run = (over: Record<string, unknown> = {}) =>
    supersededPending({
      accounts: [account],
      statements: [march, april],
      transactions: [tx()],
      classes: [],
      ...over,
    });

  it('proposes a pending movement a newer statement covers without listing it', () => {
    expect(run()).toEqual([
      {
        id: 'p-escl-tx1',
        transactionId: 'tx1',
        reason: 'pending-superseded',
        suggestedReason: 'non-contabilizzato',
      },
    ]);
  });

  it('proposes nothing in the other cases', () => {
    const none = (over: Record<string, unknown>) => expect(run(over)).toEqual([]);
    none({ statements: [march, st('april', '2027-04-01', '2027-04-30', [])] }); // does not cover
    none({ statements: [march] }); // no newer statement
    none({ statements: [april] }); // no statement lists it
    none({ statements: [{ ...march, deleted: true }, april] }); // the only lister is deleted
    none({ transactions: [tx({ accountId: undefined })] });
    none({ transactions: [tx({ booked: true })] });
    none({ transactions: [tx({ booked: undefined })] });
    none({ transactions: [tx({ deleted: true })] });
    none({ statements: [march, { ...april, deleted: true }] });
    none({ statements: [march, st('older', '2027-02-15', '2027-03-30', [])] }); // older
    none({ statements: [march, st('same', '2027-03-01', '2027-03-31', [])] }); // same `to`
    none({ statements: [march, st('other', '2027-03-30', '2027-04-30', [], { accountId: 'c2' })] });
    none({ statements: [march, st('april', '2027-03-30', '2027-04-30', ['tx1'])] }); // lists it
    none({ accounts: [{ ...account, deleted: true }] });
    none({ accounts: [] });
    none({
      classes: [
        {
          id: 'mc-tx1',
          v: 1,
          rev: 1,
          transactionId: 'tx1',
          kind: 'escluso',
          excludeReason: 'doppione',
        },
      ],
    });
  });

  it('the first and the last day of the covering statement are included', () => {
    const lister = st('m', '2027-03-01', '2027-03-29', ['tx1']);
    const edge = (date: string, from: string, to: string) =>
      run({ transactions: [tx({ date })], statements: [lister, st('n', from, to, [])] });
    expect(edge('2027-03-30', '2027-03-30', '2027-04-30')).toHaveLength(1);
    expect(edge('2027-03-30', '2027-03-01', '2027-03-30')).toHaveLength(1);
    expect(edge('2027-03-30', '2027-03-31', '2027-04-30')).toHaveLength(0);
    expect(edge('2027-03-30', '2027-03-01', '2027-03-29')).toHaveLength(0);
  });

  it('a deleted class does not hide it; the result is sorted by id', () => {
    const deleted = {
      id: 'mc-tx1',
      v: 1,
      rev: 1,
      transactionId: 'tx1',
      kind: 'escluso' as const,
      excludeReason: 'doppione' as const,
      deleted: true as const,
    };
    expect(run({ classes: [deleted] })).toHaveLength(1);
    const both = run({
      statements: [st('m', '2027-03-01', '2027-03-31', ['tx1', 'tx0']), april],
      transactions: [tx(), tx({ id: 'tx0' })],
    });
    expect(both.map((p) => p.id)).toEqual(['p-escl-tx0', 'p-escl-tx1']);
  });

  it('excluding the movement removes the proposal; a reconciliation writes nothing for it', async () => {
    const store = new MemoryStore();
    for (const [kind, r] of [
      ['account', account],
      ['statement', march],
      ['statement', april],
      ['transaction', tx()],
    ] as const) {
      await store.writeJsonAtomic(recordPath(kind, r.id), r);
    }
    expect((await listExclusionProposals(store)).map((p) => p.id)).toEqual(['p-escl-tx1']);
    const before = await snapshot(store);
    await runReconcile(store, 'p1', clock, ids('r'));
    expect(await snapshot(store)).toEqual(before);

    const done = await excludeMovement(
      store,
      { transactionId: 'tx1', reason: 'non-contabilizzato' },
      'p1',
      clock,
      ids('x'),
    );
    expect(done.status).toBe('excluded');
    expect(await listExclusionProposals(store)).toEqual([]);
  });
});

describe('listMovements (R-G28)', () => {
  it('reads the live movements, newest first, with the apartment of their account; writes nothing', async () => {
    const store = new MemoryStore();
    const base = { v: 1, rev: 1, statementHash: 'h', description: 'Bonifico inventato' };
    const put = async (record: Record<string, unknown> & { id: string }) =>
      store.writeJsonAtomic(
        recordPath('transaction', record.id),
        BankTransactionSchema.parse(record),
      );
    await store.writeJsonAtomic(
      recordPath('account', 'acc-b'),
      AccountSchema.parse({
        v: 1,
        rev: 1,
        id: 'acc-b',
        apartmentId: 'b',
        label: 'Conto',
        bankProfileId: 'bp',
        deleted: true,
      }),
    );
    await put({ ...base, id: 't-old', apartmentId: 'a', date: '2026-01-02', amount: -100 });
    await put({
      ...base,
      id: 't-new',
      apartmentId: 'a',
      accountId: 'acc-b',
      date: '2026-03-04',
      amount: 250,
      counterparty: { name: 'User1 Rossi', iban: 'IT85X0542811101000000000301' },
      booked: false,
    });
    await put({
      ...base,
      id: 't-gone',
      apartmentId: 'a',
      date: '2026-05-06',
      amount: 1,
      deleted: true,
    });
    expect(await listMovements(store)).toEqual([
      {
        transactionId: 't-new',
        apartmentId: 'b',
        date: '2026-03-04',
        amount: 250,
        description: 'Bonifico inventato',
        counterpartyName: 'User1 Rossi',
        booked: false,
      },
      {
        transactionId: 't-old',
        apartmentId: 'a',
        date: '2026-01-02',
        amount: -100,
        description: 'Bonifico inventato',
        booked: true,
      },
    ]);
    expect((await readJournal(store)).operations).toEqual([]);
  });
});

describe('undoByHand (R-G17)', () => {
  const account = (rev: number, label: string) =>
    AccountSchema.parse({ v: 1, rev, id: 'acc-x', apartmentId: 'a', label, bankProfileId: 'bp' });
  const write = (store: MemoryStore, rev: number, label: string, prefix: string) =>
    commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.write',
        summary: 'Scritto.',
        changes: [
          {
            path: recordPath('account', 'acc-x'),
            ...(rev === 1 ? {} : { before: account(rev - 1, 'Conto') }),
            after: account(rev, label),
          },
        ],
      },
      clock,
      ids(prefix),
    );

  it('undoes, and says why it refuses without writing', async () => {
    const store = new MemoryStore();
    const first = await write(store, 1, 'Conto', 'w');
    expect(await undoRefusal(store, 'nope')).toEqual({ reason: 'unknown-operation' });
    const second = await write(store, 2, 'Conto due', 'v');
    expect(await undoByHand(store, first.id, 'p1', clock, ids('u'))).toEqual({
      status: 'refused',
      reason: 'changed-since',
    });
    const done = await undoByHand(store, second.id, 'p1', clock, ids('u'));
    expect(done).toMatchObject({ status: 'undone' });
    expect(await undoByHand(store, second.id, 'p1', clock, ids('u2'))).toEqual({
      status: 'refused',
      reason: 'already-undone',
    });
    const count = (await readJournal(store)).operations.length;
    // A record not as the journal leaves it (a sync not arrived): the folder is to check.
    const path = recordPath('account', 'acc-x');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('"Conto"', '"Altro"'));
    expect(await undoByHand(store, first.id, 'p1', clock, ids('u3'))).toEqual({
      status: 'refused',
      reason: 'folder-to-check',
    });
    expect((await readJournal(store)).operations).toHaveLength(count);
    store.putRaw(path, (store.getRaw(path) ?? '').replace('"Altro"', '"Conto"'));
    // Brought back by undoing its undo: in force, but it is the redo that is undone.
    if (done.status !== 'undone') throw new Error('not undone');
    await undoOperation(store, done.operationId, 'p1', clock, ids('r'));
    expect(await undoRefusal(store, second.id)).toEqual({ reason: 'redone' });
  });
});

describe('cashBalances (#35, D2 = A)', () => {
  const base = { v: 1 as const, rev: 1 };
  const acc = (id: string, apartmentId: string, extra: Record<string, unknown> = {}) =>
    AccountSchema.parse({
      ...base,
      id,
      apartmentId,
      label: 'Conto',
      bankProfileId: 'bp',
      ...extra,
    });
  const tx = (id: string, accountId: string, amount: number, extra: Record<string, unknown> = {}) =>
    BankTransactionSchema.parse({
      ...base,
      id,
      apartmentId: 'a1',
      accountId,
      date: '2027-01-05',
      amount,
      description: 'X',
      statementHash: 's',
      ...extra,
    });
  const cls = (transactionId: string, extra: Record<string, unknown>) =>
    MovementClassSchema.parse({ ...base, id: `mc-${transactionId}`, transactionId, ...extra });
  const pay = (id: string, transactionId: string, kind: string) =>
    PaymentSchema.parse({
      ...base,
      id,
      apartmentId: 'a1',
      tenantId: 't',
      date: '2027-01-05',
      amount: 1,
      confirmed: true,
      kind,
      source: 'csv',
      transactionId,
    });
  const input = () => ({
    accounts: [acc('c1', 'a1'), acc('c1-old', 'a1', { deleted: true }), acc('c2', 'a2')],
    transactions: [
      tx('rent', 'c1', 100000),
      tx('dep', 'c1', 80000),
      tx('bill', 'c1', -12000),
      tx('giro', 'c1', -30000),
      tx('priv', 'c1', -5000),
      tx('none', 'c1', -7000),
      tx('wait', 'c1', 4000, { booked: false }),
      tx('old', 'c1-old', 1000),
      tx('other', 'c1', -2000),
      tx('b-rent', 'c2', 500),
      tx('loose', 'c1', 900, { accountId: undefined }),
    ],
    classes: [
      cls('priv', { kind: 'escluso', excludeReason: 'privato' }),
      cls('other', { kind: 'utenze', apartmentId: 'a2' }),
      cls('old', { kind: 'altro', apartmentId: 'a1' }),
    ],
    payments: [
      pay('p1', 'rent', 'canone'),
      pay('p2', 'dep', 'caparra'),
      pay('p3', 'wait', 'canone'),
    ],
    matches: [
      BillMatchSchema.parse({
        ...base,
        id: 'm1',
        itemType: 'bill',
        itemId: 'b1',
        transactionId: 'bill',
        transactionDate: '2027-01-05',
        amount: 12000,
        part: 'amount',
        confirmed: true,
        by: 'auto',
      }),
    ],
    transfers: [
      TransferSchema.parse({
        ...base,
        id: 'g1',
        fromAccountId: 'c1',
        toAccountId: 'c2',
        amount: 30000,
        date: '2027-01-05',
        outTransactionId: 'giro',
        purpose: 'saldo',
        source: 'confirmed',
      }),
    ],
  });

  it('counts the confirmed uses of the account movements of each apartment', () => {
    const balances = cashBalances(input());
    // 138000 (the example), + 1000 (deleted account), - 2000 (class of a2 on an account of a1)
    expect(balances.get('a1')).toBe(137000);
    // Its only movement has no use; an apartment without an account is absent.
    expect(balances.get('a2')).toBe(0);
    expect(balances.has('a3')).toBe(false);
  });

  it('leaves out a movement whose only use is an unconfirmed payment', () => {
    const i = input();
    i.transactions.push(tx('proposed', 'c1', 6000));
    i.payments.push(PaymentSchema.parse({ ...pay('p4', 'proposed', 'canone'), confirmed: false }));
    expect(cashBalances(i).get('a1')).toBe(137000);
  });

  it('leaves out a deleted transaction', () => {
    const i = input();
    i.transactions.push(tx('gone', 'c1', 9000, { deleted: true }));
    i.payments.push(pay('p5', 'gone', 'canone'));
    expect(cashBalances(i).get('a1')).toBe(137000);
  });

  it('loads the live records, and is refused while the store is inconsistent', async () => {
    const store = new MemoryStore();
    const i = input();
    for (const a of i.accounts) await store.writeJsonAtomic(recordPath('account', a.id), a);
    for (const t of i.transactions) await store.writeJsonAtomic(recordPath('transaction', t.id), t);
    const manual = await recordManualTransfer(
      store,
      {
        fromAccountId: 'c2',
        toAccountId: 'c1',
        amount: cents(20000),
        date: isoDate('2027-04-20'),
        purpose: 'saldo',
      },
      'p1',
      clock,
      ids('t'),
    );
    expect(manual.status).toBe('recorded');
    // The loose and unused rows count for nothing; the transfer legs are in no transaction file.
    expect(await loadCashBalances(store)).toEqual({
      status: 'computed',
      balances: new Map([
        ['a1', 0],
        ['a2', 0],
      ]),
    });
    const [path] = (await store.list('_app/dati/transfer')).map((n) => `_app/dati/transfer/${n}`);
    store.putRaw(path as string, (store.getRaw(path as string) ?? '').replace('20000', '19000'));
    expect(await loadCashBalances(store)).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });
});
