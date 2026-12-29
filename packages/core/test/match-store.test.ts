import { describe, expect, it } from 'vitest';
import {
  BillMatchSchema,
  MovementClassSchema,
  cents,
  cancelAutomaticMatch,
  confirmMatch,
  excludeMovement,
  loadAll,
  payerKeyOf,
  planMatch,
  planOutgoing,
  readJournal,
  recordPath,
  recordSchemas,
  rejectMatchProposal,
  runMatch,
  runOutgoing,
  undoBlockedBy,
  undoOperation,
} from '../src/index';
import type { ConfirmMatchInput, RecordKind } from '../src/index';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Synthetic records only: one account of Appartamento A with the statements of January and March 2027.
const base = { v: 1, rev: 1 };
const account = {
  ...base,
  id: 'acc-b',
  apartmentId: 'app-a',
  label: 'Conto',
  bankProfileId: 'bp',
};
const statement = (id: string, from: string, to: string) => ({
  ...base,
  id,
  accountId: 'acc-b',
  bankProfileId: 'bp',
  fileName: `${id}.csv`,
  suggestedPath: `estratti/${id}.csv`,
  from,
  to,
  periodSource: 'file',
  rowCount: 0,
  transactionIds: [],
  held: [],
});
const instalment = (id: string, dueDate: string, rata = 15000, extra = {}) => ({
  ...base,
  id,
  apartmentId: 'app-a',
  kind: 'condominio',
  esercizio: '2026-27',
  rateIndex: 1,
  rateCount: 3,
  dueDate,
  rata,
  quotaProprieta: 0,
  conguaglioPrec: 0,
  coversFrom: '2027-01',
  coversTo: '2027-04',
  ...extra,
});
const bill = (id: string, amount: number, dueDate: string, supplier = 'Hera') => ({
  ...base,
  id,
  apartmentId: 'app-a',
  category: 'gas',
  supplier,
  dueDate,
  periodStart: '2026-11-01',
  periodEnd: '2026-12-31',
  amount,
  includedInConguaglio: true,
  sharedWithTenants: true,
  fileHash: `hash-${id}`,
  filePath: `bollette/${id}.pdf`,
});
const tx = (id: string, date: string, amount: number, description = 'ADDEBITO CONDOMINIO') => ({
  ...base,
  id,
  apartmentId: 'app-a',
  accountId: 'acc-b',
  date,
  amount,
  description,
  statementHash: 'st-1',
});

type Rec = { id: string } & Record<string, unknown>;
async function build(records: Partial<Record<RecordKind, Rec[]>>) {
  const store = new MemoryStore();
  const all: Partial<Record<RecordKind, Rec[]>> = {
    account: [account],
    statement: [
      statement('s-jan', '2027-01-01', '2027-01-31'),
      statement('s-mar', '2027-03-01', '2027-03-31'),
    ],
    ...records,
  };
  for (const [kind, list] of Object.entries(all) as [RecordKind, Rec[]][]) {
    for (const record of list) {
      await store.writeJsonAtomic(recordPath(kind, record.id), recordSchemas[kind].parse(record));
    }
  }
  return store;
}

const instalments = () => [
  instalment('i-jan', '2027-01-20'),
  instalment('i-feb', '2027-02-15'),
  instalment('i-mar', '2027-03-10'),
];
const run = (store: MemoryStore, prefix = 'r', dryRun = false) =>
  runMatch(store, 'p1', clock, ids(prefix), { dryRun });
const matches = async (store: MemoryStore) =>
  (await loadAll(store, 'match', BillMatchSchema, { includeDeleted: true })).records;
const classes = async (store: MemoryStore) =>
  (await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })).records;
const apartment = {
  ...base,
  id: 'app-a',
  name: 'A',
  locatore: 'P',
  posti: 1,
  annualitaStart: { month: 10, day: 1 },
};
const hera = (extra = {}) => ({
  ...base,
  id: 'mc-tx-hera',
  transactionId: 'tx-hera',
  kind: 'utenze',
  apartmentId: 'app-a',
  ...extra,
});

describe('runMatch (plan 3c, task 3)', () => {
  it('matches inside a statement, leaves to verify outside (B1), leaves pending without a debit', async () => {
    const store = await build({
      instalment: instalments(),
      transaction: [tx('tx-jan', '2027-01-22', -15000)],
    });
    expect(await run(store)).toEqual({
      status: 'matched',
      written: 1,
      yielded: 0,
      proposals: [],
      pending: [{ itemType: 'instalment', itemId: 'i-mar' }],
      ambiguous: [],
      unverified: [{ itemType: 'instalment', itemId: 'i-feb' }],
      invalidGroups: [],
      operationId: 'r-1',
    });
    expect(await matches(store)).toEqual([
      {
        ...base,
        id: 'm-instalment-i-jan-amount-tx-jan',
        itemType: 'instalment',
        itemId: 'i-jan',
        transactionId: 'tx-jan',
        transactionDate: '2027-01-22',
        amount: 15000,
        part: 'amount',
        confirmed: true,
        by: 'auto',
      },
    ]);
    const { operations } = await readJournal(store);
    expect(operations.map((o) => [o.kind, o.summary, o.apartmentId])).toEqual([
      ['match.reconcile', 'Abbinate le voci: 1 automatica.', 'app-a'],
    ]);
  });

  it('an excluded debit is not matched: its instalment stays pending', async () => {
    const store = await build({
      instalment: instalments(),
      transaction: [tx('tx-jan', '2027-01-22', -15000)],
    });
    await excludeMovement(
      store,
      { transactionId: 'tx-jan', reason: 'doppione' },
      'p1',
      clock,
      ids('x'),
    );
    expect(await run(store)).toMatchObject({
      written: 0,
      pending: [
        { itemType: 'instalment', itemId: 'i-jan' },
        { itemType: 'instalment', itemId: 'i-mar' },
      ],
    });
    expect(await matches(store)).toEqual([]);
  });

  it('proposals, never written: no supplier in the description, or another amount', async () => {
    const noSupplier = await build({
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO DIRETTO SDD')],
    });
    const before = await snapshot(noSupplier);
    expect(await run(noSupplier)).toMatchObject({
      written: 0,
      proposals: [
        {
          id: 'p-abb-b-hera',
          itemType: 'bill',
          itemId: 'b-hera',
          transactionId: 'tx-hera',
          reason: 'no-supplier',
        },
      ],
      pending: [],
    });
    expect(await snapshot(noSupplier)).toEqual(before);

    const other = await build({
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [tx('tx-hera', '2027-03-12', -6500, 'ADDEBITO SDD HERA COMM')],
    });
    expect(await run(other)).toMatchObject({
      written: 0,
      proposals: [{ id: 'p-abb-b-hera', transactionId: 'tx-hera', reason: 'amount-differs' }],
    });
    expect(await matches(other)).toEqual([]);
  });

  it('the summary names the proposals only when there are some', async () => {
    const store = await build({
      bill: [bill('b-hera', 6300, '2027-03-10'), bill('b-enel', 4000, '2027-03-10', 'Enel')],
      transaction: [
        tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM'),
        tx('tx-enel', '2027-03-12', -4200, 'ADDEBITO SDD ENEL ENERGIA'),
      ],
    });
    expect(await run(store)).toMatchObject({ written: 1, proposals: [{ itemId: 'b-enel' }] });
    const { operations } = await readJournal(store);
    expect(operations.map((o) => o.summary)).toEqual([
      'Abbinate le voci: 1 automatica, 1 da rivedere.',
    ]);
  });

  it('question 6: an automatic class yields to the bill in the same operation, undone together', async () => {
    const store = await build({
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM')],
      movementClass: [hera({ ruleId: 'rule-tx-old' })],
    });
    expect(await run(store)).toMatchObject({ written: 1, yielded: 1, proposals: [] });
    const [operation] = (await readJournal(store)).operations;
    expect(operation?.kind).toBe('match.reconcile');
    expect(operation?.changes.map((c) => c.path).sort()).toEqual([
      recordPath('match', 'm-bill-b-hera-amount-tx-hera'),
      recordPath('movementClass', 'mc-tx-hera'),
    ]);
    expect(await classes(store)).toMatchObject([{ id: 'mc-tx-hera', deleted: true }]);

    await undoOperation(store, 'r-1', 'p1', clock, ids('u'));
    const [cls] = await classes(store);
    expect(cls).toMatchObject({ id: 'mc-tx-hera', ruleId: 'rule-tx-old' });
    expect(cls).not.toHaveProperty('deleted');
    expect(await matches(store)).toMatchObject([
      { id: 'm-bill-b-hera-amount-tx-hera', deleted: true },
    ]);
  });

  it.each([
    ['an automatic class', { ruleId: 'rule-tx-old' }],
    ['a hand class (plan 65)', {}],
  ])('U3: %s with a recovery on its movement never yields: proposal, refusal', async (_, extra) => {
    const store = await build({
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM')],
      movementClass: [hera(extra)],
      tenantRecovery: [
        {
          ...base,
          id: 'rec-1',
          apartmentId: 'app-a',
          transactionId: 'tx-hera',
          amount: 6300,
          shares: [{ tenantId: 't-a', amount: 6300 }],
          status: 'da-recuperare',
        },
      ],
    });
    const before = await snapshot(store);
    expect(await run(store)).toMatchObject({
      written: 0,
      yielded: 0,
      proposals: [{ id: 'p-abb-b-hera', transactionId: 'tx-hera', reason: 'has-dependents' }],
    });
    expect(
      await confirmMatch(
        store,
        {
          parts: [
            {
              itemType: 'bill',
              itemId: 'b-hera',
              transactionId: 'tx-hera',
              amount: cents(6300),
              part: 'amount',
            },
          ],
        },
        'p1',
        clock,
        ids('c'),
      ),
    ).toEqual({ status: 'refused', reason: 'class-has-dependents' });
    expect(await snapshot(store)).toEqual(before);
  });

  it('question 6: a class confirmed by hand stays, the match becomes a proposal', async () => {
    const store = await build({
      apartment: [apartment],
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM')],
      movementClass: [hera()],
    });
    const before = await snapshot(store);
    expect(await run(store)).toMatchObject({
      written: 0,
      yielded: 0,
      proposals: [
        {
          id: 'p-abb-b-hera',
          itemType: 'bill',
          itemId: 'b-hera',
          transactionId: 'tx-hera',
          reason: 'classified',
          replacesClass: true,
        },
      ],
      pending: [],
    });
    expect(await snapshot(store)).toEqual(before);

    // Plan 65: confirmed by a person, the match takes its place, and gives it back when undone.
    const parts = [
      {
        itemType: 'bill' as const,
        itemId: 'b-hera',
        transactionId: 'tx-hera',
        amount: cents(6300),
        part: 'amount' as const,
      },
    ];
    expect(await confirmMatch(store, { parts }, 'p1', clock, ids('c'))).toMatchObject({
      status: 'confirmed',
    });
    expect((await classes(store))[0]?.deleted).toBe(true);
    expect(await undoBlockedBy(store, 'c-1')).toEqual([]);
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect((await classes(store))[0]?.deleted).not.toBe(true);
  });

  it('plan 65: says that a weaker proposal too would take the class away', async () => {
    const store = await build({
      bill: [
        bill('b-diff', 5000, '2027-03-10'),
        bill('b-name', 4000, '2027-03-10', 'Altro fornitore'),
      ],
      transaction: [
        tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM'),
        tx('tx-no', '2027-03-12', -4000, 'ADDEBITO'),
      ],
      movementClass: [hera(), hera({ id: 'mc-tx-no', transactionId: 'tx-no' })],
    });
    expect(await run(store)).toMatchObject({
      written: 0,
      proposals: [
        { itemId: 'b-diff', reason: 'amount-differs', replacesClass: true },
        { itemId: 'b-name', reason: 'no-supplier', replacesClass: true },
      ],
    });
  });

  it('plan 65: a commission tied since, or an apartment no longer there, holds the undo', async () => {
    const store = await build({
      apartment: [apartment],
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [
        { ...tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM'), dispCode: 'D1' },
        { ...tx('tx-fee', '2027-03-12', -100), dispCode: 'D1' },
      ],
      movementClass: [hera()],
    });
    const parts = [
      {
        itemType: 'bill' as const,
        itemId: 'b-hera',
        transactionId: 'tx-hera',
        amount: cents(6300),
        part: 'amount' as const,
      },
    ];
    await confirmMatch(store, { parts }, 'p1', clock, ids('c'));
    expect(await run(store)).toMatchObject({ written: 1 });
    expect(await undoBlockedBy(store, 'c-1')).toEqual(['m-bill-b-hera-commission-tx-fee']);
    await cancelAutomaticMatch(store, 'm-bill-b-hera-commission-tx-fee', 'p1', clock, ids('x'));
    expect(await undoBlockedBy(store, 'c-1')).toEqual([]);
    const gone = { ...apartment, deleted: true };
    await store.writeJsonAtomic(recordPath('apartment', 'app-a'), gone);
    expect(await undoBlockedBy(store, 'c-1')).toEqual(['app-a']);
  });

  it('plan 65: a class that pays a rate of the IMU never yields to a match', async () => {
    const store = await build({
      bill: [bill('b-hera', 6300, '2027-03-10')],
      transaction: [tx('tx-hera', '2027-03-12', -6300, 'ADDEBITO SDD HERA COMM')],
      movementClass: [
        hera({ kind: 'tasse', f24: true, imu: { f24Group: 'g', year: '2027', rateIndex: 1 } }),
      ],
    });
    const parts = [
      {
        itemType: 'bill' as const,
        itemId: 'b-hera',
        transactionId: 'tx-hera',
        amount: cents(6300),
        part: 'amount' as const,
      },
    ];
    const result = await run(store);
    expect(result).toMatchObject({ proposals: [{ reason: 'has-dependents' }] });
    expect(JSON.stringify(result)).not.toContain('replacesClass');
    expect(await confirmMatch(store, { parts }, 'p1', clock, ids('c'))).toEqual({
      status: 'refused',
      reason: 'class-has-dependents',
    });
  });

  it('a debit with a live payment is not matched', async () => {
    const store = await build({
      instalment: [instalment('i-jan', '2027-01-20')],
      transaction: [tx('tx-jan', '2027-01-22', -15000)],
      payment: [
        {
          ...base,
          id: 'pay-tx-jan-1',
          apartmentId: 'app-a',
          tenantId: 't1',
          date: '2027-01-22',
          amount: -15000,
          confirmed: true,
          kind: 'altro',
          forMonth: '2027-01',
          source: 'csv',
          transactionId: 'tx-jan',
        },
      ],
    });
    expect(await run(store)).toMatchObject({
      written: 0,
      pending: [{ itemType: 'instalment', itemId: 'i-jan' }],
    });
  });

  it('a second run writes nothing; dryRun writes nothing; a diverged store is refused', async () => {
    const records = {
      instalment: instalments(),
      transaction: [tx('tx-jan', '2027-01-22', -15000)],
    };
    const dry = await build(records);
    const empty = await snapshot(dry);
    expect(await run(dry, 'd', true)).toMatchObject({ status: 'matched', written: 1 });
    expect(await run(dry, 'd', true)).not.toHaveProperty('operationId');
    expect(await snapshot(dry)).toEqual(empty);

    const store = await build(records);
    await run(store);
    const once = await snapshot(store);
    expect(await run(store, 's')).toMatchObject({ written: 0, yielded: 0 });
    expect(await run(store, 's')).not.toHaveProperty('operationId');
    expect(await snapshot(store)).toEqual(once);

    const path = recordPath('match', 'm-instalment-i-jan-amount-tx-jan');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('15000', '14000'));
    const diverged = await snapshot(store);
    expect(await run(store, 'z')).toEqual({ status: 'refused', reason: 'inconsistent-store' });
    expect(await snapshot(store)).toEqual(diverged);
  });
});

describe('confirmMatch (plan 3c, task 3)', () => {
  const records = () => ({
    bill: [bill('b100', 10000, '2027-01-15')],
    transaction: [
      tx('tx-a', '2027-01-10', -6000, 'BONIFICO'),
      tx('tx-b', '2027-01-12', -4000, 'BONIFICO'),
    ],
  });
  const part = (
    transactionId: string,
    amount: number,
    itemId = 'b100',
  ): ConfirmMatchInput['parts'][number] => ({
    itemType: 'bill',
    itemId,
    transactionId,
    amount: cents(amount),
    part: 'amount',
  });
  const confirm = (store: MemoryStore, parts: ConfirmMatchInput['parts']) =>
    confirmMatch(store, { parts }, 'p1', clock, ids('c'));

  it('one bill over two debits: manual confirmed matches in one match.confirm', async () => {
    const store = await build(records());
    expect(await confirm(store, [part('tx-a', 6000), part('tx-b', 4000)])).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      matchIds: ['m-bill-b100-amount-tx-a', 'm-bill-b100-amount-tx-b'],
    });
    expect(await matches(store)).toMatchObject([
      { id: 'm-bill-b100-amount-tx-a', amount: 6000, by: 'manual', confirmed: true },
      { id: 'm-bill-b100-amount-tx-b', amount: 4000, by: 'manual', confirmed: true },
    ]);
    const { operations } = await readJournal(store);
    expect(operations.map((o) => [o.kind, o.summary])).toEqual([
      ['match.confirm', 'Confermato un abbinamento: 1 voce.'],
    ]);
    // The run after keeps them and writes nothing.
    expect(await run(store)).toMatchObject({ written: 0, pending: [], proposals: [] });
  });

  it('refuses without writing', async () => {
    const store = await build({
      ...records(),
      transaction: [...records().transaction, tx('tx-c', '2027-01-13', -4000, 'BONIFICO')],
    });
    await excludeMovement(
      store,
      { transactionId: 'tx-b', reason: 'doppione' },
      'p1',
      clock,
      ids('x'),
    );
    const before = await snapshot(store);
    expect(await confirm(store, [part('tx-a', 6000), part('tx-b', 4000)])).toEqual({
      status: 'refused',
      reason: 'transaction-used',
    });
    expect(await confirm(store, [])).toEqual({ status: 'refused', reason: 'empty-parts' });
    expect(await confirm(store, [part('tx-a', 6000, 'b-none')])).toEqual({
      status: 'refused',
      reason: 'unknown-item',
    });
    expect(await confirm(store, [part('tx-none', 6000)])).toEqual({
      status: 'refused',
      reason: 'unknown-transaction',
    });
    expect(await snapshot(store)).toEqual(before);

    const short = await build({
      bill: [bill('b100', 10000, '2027-01-15')],
      transaction: [tx('tx-a', '2027-01-10', -6000), tx('tx-b', '2027-01-12', -3000)],
    });
    const untouched = await snapshot(short);
    expect(await confirm(short, [part('tx-a', 6000), part('tx-b', 3000)])).toEqual({
      status: 'refused',
      reason: 'invalid-matches',
      errors: [{ code: 'item-under', id: 'b100' }],
    });
    expect(await snapshot(short)).toEqual(untouched);
  });

  it('an automatic class yields; a shared instalment is checked on its share of the notice', async () => {
    const shared = (id: string, apartmentId: string, weight: number) =>
      instalment(id, '2027-01-20', weight, {
        kind: 'tari',
        esercizio: '2027',
        apartmentId,
        paidFromApartmentId: 'app-a',
        shared: { groupId: 'avviso-1', groupTotal: 16500, weight },
      });
    const store = await build({
      instalment: [shared('tari-b', 'app-a', 9003), shared('tari-l', 'app-b', 7497)],
      transaction: [tx('tx-t', '2027-01-21', -16500, 'BONIFICO')],
      movementClass: [
        {
          ...base,
          id: 'mc-tx-t',
          transactionId: 'tx-t',
          kind: 'utenze',
          apartmentId: 'app-a',
          ruleId: 'rule-x',
        },
      ],
    });
    const tari = (itemId: string, amount: number): ConfirmMatchInput['parts'][number] => ({
      ...part('tx-t', amount, itemId),
      itemType: 'instalment',
    });
    expect(await confirm(store, [tari('tari-b', 9002), tari('tari-l', 7498)])).toEqual({
      status: 'refused',
      reason: 'invalid-matches',
      errors: [
        { code: 'item-over', id: 'tari-l' },
        { code: 'item-under', id: 'tari-b' },
      ],
    });
    expect(await confirm(store, [tari('tari-b', 9003), tari('tari-l', 7497)])).toMatchObject({
      status: 'confirmed',
    });
    expect(await classes(store)).toMatchObject([{ id: 'mc-tx-t', deleted: true }]);
    const [operation] = (await readJournal(store)).operations;
    expect(operation?.summary).toBe('Confermato un abbinamento: 2 voci.');
  });

  it('fix round 1: duplicate parts, a live payment, a part already saved, an invalid notice', async () => {
    const store = await build({
      bill: [bill('b100', 10000, '2027-01-15')],
      transaction: [tx('tx-a', '2027-01-10', -10000, 'BONIFICO'), tx('tx-p', '2027-01-11', -10000)],
      payment: [
        {
          ...base,
          id: 'pay-tx-p-1',
          apartmentId: 'app-a',
          tenantId: 't1',
          date: '2027-01-11',
          amount: -10000,
          confirmed: true,
          kind: 'altro',
          forMonth: '2027-01',
          source: 'csv',
          transactionId: 'tx-p',
        },
      ],
    });
    const before = await snapshot(store);
    expect(await confirm(store, [part('tx-a', 5000), part('tx-a', 5000)])).toEqual({
      status: 'refused',
      reason: 'duplicate-part',
    });
    expect(await confirm(store, [part('tx-p', 10000)])).toEqual({
      status: 'refused',
      reason: 'transaction-used',
    });
    expect(await snapshot(store)).toEqual(before);
    // A part with the id of a confirmed match already saved counts twice: refused, never replaced.
    await confirm(store, [part('tx-a', 10000)]);
    const saved = await snapshot(store);
    expect(await confirm(store, [part('tx-a', 10000)])).toEqual({
      status: 'refused',
      reason: 'invalid-matches',
      errors: [
        { code: 'item-over', id: 'b100' },
        { code: 'transaction-over', id: 'tx-a' },
      ],
    });
    expect(await snapshot(store)).toEqual(saved);

    const notice = (id: string, apartmentId: string, weight: number, groupTotal = 16500) =>
      instalment(id, '2027-01-20', weight, {
        kind: 'tari',
        esercizio: '2027',
        apartmentId,
        paidFromApartmentId: 'app-a',
        shared: { groupId: 'avviso-1', groupTotal, weight },
      });
    const tari = (itemId: string, amount: number): ConfirmMatchInput['parts'][number] => ({
      ...part('tx-t', amount, itemId),
      itemType: 'instalment',
    });
    const cases = [
      [notice('tari-b', 'app-a', 9003)],
      [notice('tari-b', 'app-a', 9003), notice('tari-l', 'app-b', 7497, 18700)],
      [notice('tari-b', 'app-a', 9003), notice('tari-l', 'app-b', 0)],
    ];
    for (const group of cases) {
      const s = await build({
        instalment: group,
        transaction: [tx('tx-t', '2027-01-21', -16500, 'BONIFICO')],
      });
      const untouched = await snapshot(s);
      // The run shows the invalid notice (its instalments stay pending), R125 and task 10.
      expect(await run(s, 'g', true)).toMatchObject({
        invalidGroups: [
          { groupId: 'avviso-1', reason: group.length === 1 ? 'incomplete' : 'inconsistent' },
        ],
      });
      expect(await confirm(s, [tari('tari-b', 16500)])).toEqual({
        status: 'refused',
        reason: 'invalid-group',
      });
      expect(await snapshot(s)).toEqual(untouched);
    }
  });

  it('refuses a diverged store', async () => {
    const store = await build(records());
    await confirm(store, [part('tx-a', 6000), part('tx-b', 4000)]);
    const path = recordPath('match', 'm-bill-b100-amount-tx-a');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('6000', '5000'));
    const diverged = await snapshot(store);
    expect(await confirm(store, [part('tx-a', 6000)])).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await snapshot(store)).toEqual(diverged);
  });

  it('I1: a bill confirmed for its whole, different debit (R2), never an instalment', async () => {
    const store = await build({
      bill: [bill('b100', 10000, '2027-01-15')],
      instalment: [instalment('i-x', '2027-01-20')],
      transaction: [
        tx('tx-a', '2027-01-16', -10500, 'ADDEBITO HERA'),
        tx('tx-c', '2027-01-20', -15500),
      ],
    });
    // Part of the debit, or more than it: still refused as before.
    expect(await confirm(store, [part('tx-a', 10400)])).toMatchObject({
      reason: 'invalid-matches',
    });
    expect(
      await confirm(store, [
        {
          itemType: 'instalment',
          itemId: 'i-x',
          transactionId: 'tx-c',
          amount: cents(15500),
          part: 'amount',
        },
      ]),
    ).toMatchObject({ reason: 'invalid-matches', errors: [{ code: 'item-over', id: 'i-x' }] });
    expect(await confirm(store, [part('tx-a', 10500)])).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      matchIds: ['m-bill-b100-amount-tx-a'],
      amountDiffers: ['b100'],
    });
    expect(await matches(store)).toMatchObject([{ amount: 10500, by: 'manual' }]);
  });
});

describe('cancelAutomaticMatch (plan 64, R-G9)', () => {
  const cancel = (store: MemoryStore, id: string, prefix = 'x') =>
    cancelAutomaticMatch(store, id, 'p1', clock, ids(prefix));
  const first = 'm-instalment-i-jan-amount-tx-jan';
  const matched = async (more: Partial<Record<RecordKind, Rec[]>> = {}) => {
    const store = await build({
      instalment: instalments(),
      transaction: [tx('tx-jan', '2027-01-22', -15000)],
      ...more,
    });
    await run(store);
    return store;
  };

  it('the item waits again and the pair is never matched again', async () => {
    const store = await matched();
    expect(await cancel(store, 'nope')).toEqual({ status: 'refused', reason: 'unknown-match' });
    expect(await cancel(store, first)).toEqual({ status: 'cancelled', operationId: 'x-1' });
    expect(await run(store, 's')).toMatchObject({
      written: 0,
      proposals: [],
      pending: [
        { itemType: 'instalment', itemId: 'i-jan' },
        { itemType: 'instalment', itemId: 'i-mar' },
      ],
    });
    // Undone, the match is back and stays.
    expect(await undoBlockedBy(store, 'x-1')).toEqual([]);
    await undoOperation(store, 'x-1', 'p1', clock, ids('u'));
    expect((await matches(store)).filter((m) => m.deleted !== true)).toHaveLength(1);
  });

  it('the movement is matched to another item only by a person, and that holds the undo', async () => {
    const store = await matched();
    await cancel(store, first);
    await store.writeJsonAtomic(
      recordPath('bill', 'b-1'),
      recordSchemas.bill.parse(bill('b-1', 15000, '2027-01-21', 'Condominio')),
    );
    expect(await run(store, 's')).toMatchObject({
      written: 0,
      proposals: [{ itemId: 'b-1', transactionId: 'tx-jan', reason: 'undone' }],
    });
    await confirmMatch(
      store,
      {
        parts: [
          {
            itemType: 'bill',
            itemId: 'b-1',
            transactionId: 'tx-jan',
            amount: cents(15000),
            part: 'amount',
          },
        ],
      },
      'p1',
      clock,
      ids('k'),
    );
    expect(await undoBlockedBy(store, 'x-1')).toEqual(['m-bill-b-1-amount-tx-jan']);
    expect(await cancel(store, 'm-bill-b-1-amount-tx-jan', 'y')).toEqual({
      status: 'refused',
      reason: 'not-automatic',
    });
  });

  it('its item matched to another movement since holds the undo too', async () => {
    const store = await matched();
    await cancel(store, first);
    await store.writeJsonAtomic(
      recordPath('transaction', 'tx-2'),
      recordSchemas.transaction.parse(tx('tx-2', '2027-01-23', -15000)),
    );
    expect(await run(store, 's')).toMatchObject({ written: 1 });
    expect(await undoBlockedBy(store, 'x-1')).toEqual(['m-instalment-i-jan-amount-tx-2']);
  });

  it('goes with the other items of its debit and with the commission', async () => {
    const shared = (weight: number) => ({
      shared: { groupId: 'g', groupTotal: 30000, weight },
    });
    const store = await build({
      instalment: [
        instalment('i-a', '2027-01-20', 15000, shared(1)),
        instalment('i-b', '2027-01-20', 15000, shared(1)),
      ],
      transaction: [
        { ...tx('tx-jan', '2027-01-22', -30000), dispCode: 'D1' },
        { ...tx('tx-fee', '2027-01-22', -100), dispCode: 'D1' },
      ],
    });
    expect(await run(store)).toMatchObject({ written: 4 });
    await cancel(store, 'm-instalment-i-a-commission-tx-fee');
    expect((await matches(store)).every((m) => m.deleted === true)).toBe(true);
    expect(await run(store, 's')).toMatchObject({ written: 0 });
  });

  it('a commission taken back is not written again, whatever is confirmed on its debit', async () => {
    const store = await build({
      instalment: [instalment('i-a', '2027-01-20')],
      transaction: [
        { ...tx('tx-jan', '2027-01-22', -15000), dispCode: 'D1' },
        { ...tx('tx-fee', '2027-01-22', -100), dispCode: 'D1' },
      ],
    });
    expect(await run(store)).toMatchObject({ written: 2 });
    await cancel(store, 'm-instalment-i-a-amount-tx-jan');
    const part = {
      itemType: 'instalment' as const,
      itemId: 'i-a',
      transactionId: 'tx-jan',
      amount: cents(15000),
      part: 'amount' as const,
    };
    // The same pair confirmed by hand: the match is back, the commission stays to review.
    expect(await confirmMatch(store, { parts: [part] }, 'p1', clock, ids('k'))).toMatchObject({
      status: 'confirmed',
    });
    expect(await run(store, 's')).toMatchObject({ written: 0 });
  });

  it('a new shared notice on a movement taken back is proposed for each instalment, never written alone', async () => {
    const store = await matched({
      instalment: [instalment('i-jan', '2027-01-20', 15000)],
    });
    await cancel(store, first);
    const shared = { shared: { groupId: 'g', groupTotal: 15000, weight: 1 } };
    for (const id of ['i-a', 'i-b']) {
      await store.writeJsonAtomic(
        recordPath('instalment', id),
        recordSchemas.instalment.parse(instalment(id, '2027-01-20', 7500, shared)),
      );
    }
    // As a bill registered again: proposed (one per instalment, BANK-2), for a person to confirm.
    expect(await run(store, 's')).toMatchObject({
      written: 0,
      ambiguous: [],
      proposals: [
        { id: 'p-abb-i-a', itemId: 'i-a', transactionId: 'tx-jan', reason: 'undone' },
        { id: 'p-abb-i-b', itemId: 'i-b', transactionId: 'tx-jan', reason: 'undone' },
      ],
    });
  });

  it('is not brought back on an item no longer there', async () => {
    const store = await matched();
    await cancel(store, first);
    const path = recordPath('instalment', 'i-jan');
    const record = recordSchemas.instalment.parse(instalment('i-jan', '2027-01-20'));
    await store.writeJsonAtomic(path, { ...record, deleted: true });
    expect(await undoBlockedBy(store, 'x-1')).toEqual(['i-jan']);
  });

  it('a payable paid by its movement holds it', async () => {
    const store = await matched();
    await store.writeJsonAtomic(
      recordPath('payable', 'scad-1'),
      recordSchemas.payable.parse({
        ...base,
        id: 'scad-1',
        apartmentId: 'app-a',
        kind: 'altro',
        dueDate: '2027-01-20',
        paid: { date: '2027-01-22', transactionId: 'tx-jan' },
      }),
    );
    expect(await cancel(store, first)).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['scad-1'],
    });
  });

  it('the movement is never classified by a rule again: it is to review', async () => {
    const store = await matched({
      instalment: [instalment('i-jan', '2027-01-20')],
      transaction: [
        { ...tx('tx-jan', '2027-01-22', -15000), counterparty: { name: 'Amministratore' } },
      ],
    });
    const key = payerKeyOf({ name: 'Amministratore' });
    await store.writeJsonAtomic(
      recordPath('movementRule', 'rule-1'),
      recordSchemas.movementRule.parse({
        ...base,
        id: 'rule-1',
        direction: 'out',
        accountId: 'acc-b',
        key,
        kind: 'condominio',
        apartmentId: 'app-a',
      }),
    );
    await cancel(store, first);
    const plan = await planOutgoing(store);
    expect(plan.proposals).toMatchObject([{ transactionId: 'tx-jan', reason: 'undone' }]);
  });
});

describe('#39 non è questa bolletta', () => {
  const reject = (store: MemoryStore, itemId: string, transactionId: string, prefix = 'j') =>
    rejectMatchProposal(
      store,
      { itemType: 'bill', itemId, transactionId },
      'p1',
      clock,
      ids(prefix),
    );
  const named = (amount: number, description = 'ADDEBITO HERA SPA') => ({
    ...tx('tx-1', '2027-01-22', amount, description),
    counterparty: { name: 'Ente' },
  });
  const proposed = (extra: Partial<Record<RecordKind, Rec[]>> = {}) =>
    build({
      bill: [bill('b-1', 4500, '2027-01-20')],
      transaction: [named(-4500, 'ADDEBITO GENERICO')],
      ...extra,
    });

  it('no-supplier: the proposal is gone, the movement is free', async () => {
    const store = await proposed();
    expect((await planMatch(store)).run.proposals).toMatchObject([
      { id: 'p-abb-b-1', reason: 'no-supplier' },
    ]);
    expect(await reject(store, 'b-1', 'tx-1')).toEqual({ status: 'rejected', operationId: 'j-1' });
    const after = await planMatch(store);
    expect(after.run.proposals).toEqual([]);
    expect(after.run.written).toBe(0);
    expect(after.run.pending).toMatchObject([{ itemId: 'b-1' }]);
    expect((await planOutgoing(store)).proposals).toMatchObject([
      { id: 'p-uscita-tx-1', reason: 'new-counterparty' },
    ]);
    const op = (await readJournal(store)).operations.find((o) => o.kind === 'match.reject');
    expect(op?.summary).toBe(
      "Tolta la proposta di una bolletta su un'uscita di € 45,00 del 2027-01-22.",
    );
    expect(op?.changes).toHaveLength(1);
    expect(op?.changes[0]?.after).toMatchObject({
      id: 'm-bill-b-1-amount-tx-1',
      deleted: true,
      confirmed: false,
      by: 'manual',
      amount: 4500,
    });
  });

  it('amount-differs: the same', async () => {
    const store = await proposed({ transaction: [named(-4700)] });
    expect((await planMatch(store)).run.proposals).toMatchObject([
      { id: 'p-abb-b-1', reason: 'amount-differs' },
    ]);
    await reject(store, 'b-1', 'tx-1');
    expect((await planMatch(store)).run.proposals).toEqual([]);
    expect((await planOutgoing(store)).proposals).toMatchObject([{ reason: 'new-counterparty' }]);
  });

  it('only the pair is set aside: another bill with the supplier in the text is matched', async () => {
    const store = await proposed({ transaction: [named(-4500)] });
    // The supplier is in the text: this would be matched by itself, so propose with another bill.
    await store.writeJsonAtomic(
      recordPath('bill', 'b-1'),
      recordSchemas.bill.parse(bill('b-1', 4500, '2027-01-20', 'Altro')),
    );
    expect((await planMatch(store)).run.proposals).toMatchObject([{ reason: 'no-supplier' }]);
    await reject(store, 'b-1', 'tx-1');
    expect(await run(store, 'r')).toMatchObject({ written: 0, proposals: [] });
    await store.writeJsonAtomic(
      recordPath('bill', 'b-2'),
      recordSchemas.bill.parse({ ...bill('b-2', 4500, '2027-01-21'), fileHash: 'h2' }),
    );
    expect(await run(store, 's')).toMatchObject({ written: 1 });
    expect((await matches(store)).filter((m) => m.deleted !== true)).toMatchObject([
      { itemId: 'b-2', transactionId: 'tx-1' },
    ]);
  });

  it('a remembered rule classifies the movement after the reject', async () => {
    const store = await proposed({
      apartment: [apartment],
    });
    await store.writeJsonAtomic(
      recordPath('movementRule', 'rule-1'),
      recordSchemas.movementRule.parse({
        ...base,
        id: 'rule-1',
        direction: 'out',
        accountId: 'acc-b',
        key: payerKeyOf({ name: 'Ente' }),
        kind: 'utenze',
        apartmentId: 'app-a',
      }),
    );
    await reject(store, 'b-1', 'tx-1');
    expect(await runOutgoing(store, 'p1', clock, ids('o'))).toMatchObject({ status: 'reconciled' });
    expect((await classes(store)).filter((c) => c.deleted !== true)).toMatchObject([
      { id: 'mc-tx-1', ruleId: 'rule-1' },
    ]);
  });

  it('a shared notice: the pair goes for both rates, the class stays', async () => {
    const shared = { shared: { groupId: 'g', groupTotal: 15000, weight: 1 } };
    const store = await build({
      instalment: [
        instalment('i-a', '2027-01-20', 7500, shared),
        instalment('i-b', '2027-01-20', 7500, shared),
      ],
      transaction: [tx('tx-1', '2027-01-22', -15000)],
      movementClass: [
        { ...base, id: 'mc-tx-1', transactionId: 'tx-1', kind: 'altro', apartmentId: 'app-a' },
      ],
    });
    expect((await planMatch(store)).run.proposals).toMatchObject([
      { id: 'p-abb-i-a', reason: 'classified' },
      { id: 'p-abb-i-b', reason: 'classified' },
    ]);
    expect(
      await rejectMatchProposal(
        store,
        { itemType: 'instalment', itemId: 'i-a', transactionId: 'tx-1' },
        'p1',
        clock,
        ids('j'),
      ),
    ).toMatchObject({ status: 'rejected' });
    expect((await planMatch(store)).run.proposals).toEqual([]);
    expect((await classes(store)).filter((c) => c.deleted !== true)).toHaveLength(1);
  });

  it('refuses what is not proposed any more, and a blocked store', async () => {
    const store = await proposed();
    expect(await reject(store, 'b-1', 'tx-nope')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await reject(store, 'b-nope', 'tx-1')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    await confirmMatch(
      store,
      {
        parts: [
          {
            itemType: 'bill',
            itemId: 'b-1',
            transactionId: 'tx-1',
            amount: cents(4500),
            part: 'amount',
          },
        ],
      },
      'p1',
      clock,
      ids('k'),
    );
    expect(await reject(store, 'b-1', 'tx-1')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect((await readJournal(store)).operations.map((o) => o.kind)).toEqual(['match.confirm']);
    const blocked = await proposed({
      instalment: [instalment('i-jan', '2027-01-20')],
      transaction: [named(-4500), tx('tx-jan', '2027-01-22', -15000)],
    });
    await run(blocked);
    const path = recordPath('match', 'm-instalment-i-jan-amount-tx-jan');
    blocked.putRaw(path, (blocked.getRaw(path) ?? '').replace('15000', '14000'));
    expect(await reject(blocked, 'b-1', 'tx-1')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });

  it('undone, the pair is proposed again with the same id and reason', async () => {
    const store = await proposed();
    await reject(store, 'b-1', 'tx-1');
    expect(await undoBlockedBy(store, 'j-1')).toEqual([]);
    await undoOperation(store, 'j-1', 'p1', clock, ids('u'));
    expect((await planMatch(store)).run.proposals).toMatchObject([
      { id: 'p-abb-b-1', transactionId: 'tx-1', reason: 'no-supplier' },
    ]);
  });
});
