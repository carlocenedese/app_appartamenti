import { describe, expect, it } from 'vitest';
import {
  TaxEstimateSchema,
  TaxPaymentSchema,
  assignImuF24,
  assignTaxPayment,
  commitChange,
  confirmTaxDiscrepancy,
  copyPreviousTaxYear,
  estimateSources,
  isoDate,
  loadAll,
  loadTaxTable,
  savePayable,
  readJournal,
  removeRecord,
  recordPath,
  recordSchemas,
  setTaxEstimate,
  setTaxEstimates,
  undoBlockedBy,
  undoOperation,
} from '../src/index';
import type { RecordKind } from '../src/index';
import { cents } from '../src/money';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Invented apartments, taxpayers and amounts only (plan 10).
const base = { v: 1, rev: 1 };
const apartment = (id: string, locatore = 'user1') => ({
  ...base,
  id,
  name: id,
  locatore,
  posti: 4,
  annualitaStart: { month: 10, day: 1 },
});
const tx = (id: string, amount: number, extra: Record<string, unknown> = {}) => ({
  ...base,
  id,
  apartmentId: 'nord',
  accountId: 'acc-nord',
  date: '2026-06-16',
  amount,
  description: 'F24',
  statementHash: 'h1',
  ...extra,
});
const cls = (transactionId: string, extra: Record<string, unknown> = {}) => ({
  ...base,
  id: `mc-${transactionId}`,
  transactionId,
  kind: 'tasse',
  apartmentId: 'nord',
  f24: true,
  ...extra,
});

async function seed(
  store: MemoryStore,
  kind: RecordKind,
  records: ({ id: string } & Record<string, unknown>)[],
  prefix: string,
) {
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'Dati di prova.',
      changes: records.map((r) => ({
        path: recordPath(kind, r.id),
        after: recordSchemas[kind].parse(r),
      })),
    },
    clock,
    ids(prefix),
  );
}

async function fixtureStore() {
  const store = new MemoryStore();
  await seed(store, 'apartment', [apartment('nord'), apartment('sud', 'user2')], 's1');
  await seed(
    store,
    'transaction',
    [
      tx('tx-ced', -100000),
      tx('tx-in', 5000),
      tx('tx-imu', -60000),
      tx('tx-util', -3000),
      tx('tx-pend', -100, { booked: false }),
    ],
    's2',
  );
  await seed(
    store,
    'movementClass',
    [
      cls('tx-ced'),
      cls('tx-in'),
      cls('tx-imu', { imu: { f24Group: 'g', year: '2026', rateIndex: 1 } }),
      cls('tx-util', { kind: 'utenze', f24: undefined }),
      cls('tx-pend'),
    ],
    's3',
  );
  return store;
}

const refused = (reason: string) => ({ status: 'refused', reason });

describe('setTaxEstimate (plan 10, task 2)', () => {
  const write = (
    store: MemoryStore,
    amount: number,
    extra: Partial<{ apartmentId: string; year: string; voce: string }> = {},
    prefix = 'e',
  ) =>
    setTaxEstimate(
      store,
      {
        apartmentId: 'nord',
        year: '2026',
        voce: 'cedolare',
        amount: Number.isSafeInteger(amount) ? cents(amount) : amount,
        ...extra,
      } as Parameters<typeof setTaxEstimate>[1],
      'p1',
      clock,
      ids(prefix),
    );

  it('saves the amount typed by user1, then writes nothing for the same amount', async () => {
    const store = await fixtureStore();
    expect(await write(store, 180000)).toEqual({
      status: 'saved',
      operationId: 'e-1',
      estimateId: 'tax-nord-2026-cedolare',
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'e-1');
    expect(op).toMatchObject({ kind: 'tax.estimate', apartmentId: 'nord' });
    expect(op?.summary).toBe('Aggiornata una stima delle tasse.');
    const before = await snapshot(store);
    expect(await write(store, 180000, {}, 'z')).toEqual({
      status: 'unchanged',
      estimateId: 'tax-nord-2026-cedolare',
    });
    expect(await snapshot(store)).toEqual(before);
  });

  it('takes zero, replaces with a new rev, comes back after an undo', async () => {
    const store = await fixtureStore();
    await write(store, 0);
    await write(store, 6700, {}, 'w');
    const [record] = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records;
    expect(record).toMatchObject({ amount: 6700, rev: 2 });
    await undoOperation(store, 'w-1', 'p1', clock, ids('u'));
    await undoOperation(store, 'e-1', 'p1', clock, ids('v'));
    expect((await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records).toEqual([]);
    expect(await write(store, 100, {}, 'x')).toMatchObject({ status: 'saved' });
  });

  it('refuses without writing', async () => {
    const store = await fixtureStore();
    const before = await snapshot(store);
    expect(await write(store, 1, { apartmentId: 'est' })).toEqual(refused('unknown-apartment'));
    expect(await write(store, 1, { year: '26' })).toEqual(refused('bad-year'));
    expect(await write(store, 1, { voce: 'irpef' })).toEqual(refused('bad-voce'));
    expect(await write(store, -1)).toEqual(refused('bad-amount'));
    expect(await write(store, 1.5)).toEqual(refused('bad-amount'));
    expect(await snapshot(store)).toEqual(before);
    const path = recordPath('apartment', 'nord');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('user1', 'user9'));
    expect(await write(store, 1)).toEqual(refused('inconsistent-store'));
  });
});

describe('copyPreviousTaxYear (plan 10, task 2)', () => {
  const estimate = (apartmentId: string, voce: string, year = '2025', amount = 1000) => ({
    ...base,
    id: `tax-${apartmentId}-${year}-${voce}`,
    apartmentId,
    year,
    voce,
    amount,
  });

  it('copies the live estimates of the year before in one operation, never on its own', async () => {
    const store = await fixtureStore();
    await seed(
      store,
      'taxEstimate',
      [
        estimate('nord', 'cedolare'),
        estimate('nord', 'imu', '2025', 0),
        estimate('sud', 'tari'),
        estimate('nord', 'tari', '2025', 5),
      ].map((e, i) => (i === 3 ? { ...e, deleted: true } : e)),
      's4',
    );
    expect(await copyPreviousTaxYear(store, { year: '2026' }, 'p1', clock, ids('c'))).toEqual({
      status: 'copied',
      operationId: 'c-1',
      estimateIds: ['tax-nord-2026-cedolare', 'tax-nord-2026-imu', 'tax-sud-2026-tari'],
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'c-1');
    expect(op).toMatchObject({ kind: 'tax.copy', summary: 'Copiate le stime dell’anno prima.' });
    const copied = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records.filter(
      (e) => e.year === '2026',
    );
    expect(copied.map((e) => [e.id, e.amount, e.rev])).toEqual([
      ['tax-nord-2026-cedolare', 1000, 1],
      ['tax-nord-2026-imu', 0, 1],
      ['tax-sud-2026-tari', 1000, 1],
    ]);
    // The same copy again writes nothing; after a change it would overwrite: refused.
    const same = await snapshot(store);
    expect(await copyPreviousTaxYear(store, { year: '2026' }, 'p1', clock, ids('d'))).toEqual({
      status: 'unchanged',
      estimateIds: ['tax-nord-2026-cedolare', 'tax-nord-2026-imu', 'tax-sud-2026-tari'],
    });
    expect(await snapshot(store)).toEqual(same);
    await setTaxEstimate(
      store,
      { apartmentId: 'nord', year: '2026', voce: 'imu', amount: cents(5) },
      'p1',
      clock,
      ids('g'),
    );
    expect(await copyPreviousTaxYear(store, { year: '2026' }, 'p1', clock, ids('h'))).toEqual({
      ...refused('year-not-empty'),
      apartmentIds: ['nord', 'sud'],
    });
    await undoOperation(store, 'g-1', 'p1', clock, ids('k'));
    // After the undo the records come back with a new rev.
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect(
      await copyPreviousTaxYear(store, { year: '2026', apartmentId: 'sud' }, 'p1', clock, ids('f')),
    ).toMatchObject({ status: 'copied', estimateIds: ['tax-sud-2026-tari'] });
    const sud = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records.find(
      (e) => e.id === 'tax-sud-2026-tari',
    );
    expect(sud?.rev).toBe(3);
  });

  it('refuses without writing', async () => {
    const store = await fixtureStore();
    await seed(store, 'taxEstimate', [estimate('nord', 'cedolare', '2026')], 's4');
    const before = await snapshot(store);
    const copy = (input: { year: string; apartmentId?: string }) =>
      copyPreviousTaxYear(store, input, 'p1', clock, ids('c'));
    expect(await copy({ year: '2026' })).toEqual({
      ...refused('year-not-empty'),
      apartmentIds: ['nord'],
    });
    expect(await copy({ year: '2026', apartmentId: 'sud' })).toEqual(refused('nothing-to-copy'));
    expect(await copy({ year: '2027', apartmentId: 'est' })).toEqual(refused('unknown-apartment'));
    expect(await copy({ year: 'x' })).toEqual(refused('bad-year'));
    expect(await copy({ year: '0000' })).toEqual(refused('bad-year'));
    expect(await snapshot(store)).toEqual(before);
  });
});

describe('R518 (answer 23): the copy replaces the estimates there, when asked', () => {
  const estimate = (apartmentId: string, voce: string, year: string, amount: number) => ({
    id: `tax-${apartmentId}-${year}-${voce}`,
    v: 1,
    rev: 1,
    apartmentId,
    year,
    voce,
    amount,
  });
  it('writes the copies over the estimates of the year, keeps the others, undone at once', async () => {
    const store = await fixtureStore();
    await seed(
      store,
      'taxEstimate',
      [
        estimate('nord', 'cedolare', '2025', 1000),
        estimate('nord', 'imu', '2025', 2000),
        estimate('nord', 'cedolare', '2026', 1500),
        estimate('nord', 'tari', '2026', 300),
      ],
      's6',
    );
    expect(
      await copyPreviousTaxYear(
        store,
        { year: '2026', apartmentId: 'nord', replace: true },
        'p1',
        clock,
        ids('r'),
      ),
    ).toEqual({
      status: 'copied',
      operationId: 'r-1',
      estimateIds: ['tax-nord-2026-cedolare', 'tax-nord-2026-imu'],
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'r-1');
    expect(op).toMatchObject({
      kind: 'tax.copy',
      summary: 'Copiate le stime dell’anno prima, al posto di quelle che c’erano.',
    });
    // The replaced one is in the journal as it was.
    expect(
      op?.changes.find((c) => c.path.endsWith('tax-nord-2026-cedolare.json'))?.before,
    ).toMatchObject({ amount: 1500 });
    const now = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records.filter(
      (e) => e.year === '2026',
    );
    // An estimate of the year with nothing to copy over it stays.
    expect(now.map((e) => [e.id, e.amount])).toEqual([
      ['tax-nord-2026-cedolare', 1000],
      ['tax-nord-2026-imu', 2000],
      ['tax-nord-2026-tari', 300],
    ]);
    // Again: nothing to change.
    expect(
      await copyPreviousTaxYear(
        store,
        { year: '2026', apartmentId: 'nord', replace: true },
        'p1',
        clock,
        ids('s'),
      ),
    ).toEqual({
      status: 'unchanged',
      estimateIds: ['tax-nord-2026-cedolare', 'tax-nord-2026-imu'],
    });
    await undoOperation(store, 'r-1', 'p1', clock, ids('u'));
    const back = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records.filter(
      (e) => e.year === '2026',
    );
    expect(back.map((e) => [e.id, e.amount])).toEqual([
      ['tax-nord-2026-cedolare', 1500],
      ['tax-nord-2026-tari', 300],
    ]);
  });
});

describe('plan 84 (R-G21): several estimates, the copy of one taxpayer', () => {
  const user1Store = async () => {
    const store = await fixtureStore();
    await seed(store, 'apartment', [apartment('est')], 's5');
    return store;
  };
  const write = (
    store: MemoryStore,
    estimates: { apartmentId: string; amount?: number }[],
    prefix: string,
    extra: Record<string, string> = {},
  ) =>
    setTaxEstimates(
      store,
      { year: '2026', voce: 'cedolare', estimates, ...extra } as Parameters<
        typeof setTaxEstimates
      >[1],
      'p1',
      clock,
      ids(prefix),
    );
  const amounts = async (store: MemoryStore) =>
    (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records.map((e) => [e.id, e.amount]);

  it('writes and takes away the estimates of a voce in one operation, undone at once', async () => {
    const store = await user1Store();
    expect(
      await write(
        store,
        [
          { apartmentId: 'nord', amount: 100000 },
          { apartmentId: 'est', amount: 20000 },
        ],
        'e',
      ),
    ).toEqual({
      status: 'saved',
      operationId: 'e-1',
      estimateIds: ['tax-nord-2026-cedolare', 'tax-est-2026-cedolare'],
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'e-1');
    expect(op).toMatchObject({ kind: 'tax.estimate', summary: 'Aggiornate le stime delle tasse.' });
    expect(op?.changes).toHaveLength(2);
    expect(op).not.toHaveProperty('apartmentId');
    // The same amount is no change; an empty one takes the estimate away, in the same operation.
    expect(
      await write(store, [{ apartmentId: 'nord', amount: 100000 }, { apartmentId: 'est' }], 'f'),
    ).toEqual({ status: 'saved', operationId: 'f-1', estimateIds: ['tax-est-2026-cedolare'] });
    expect(await amounts(store)).toEqual([['tax-nord-2026-cedolare', 100000]]);
    const same = await snapshot(store);
    expect(
      await write(store, [{ apartmentId: 'est' }, { apartmentId: 'nord', amount: 100000 }], 'g'),
    ).toEqual({
      status: 'unchanged',
    });
    expect(await snapshot(store)).toEqual(same);
    await undoOperation(store, 'f-1', 'p1', clock, ids('u'));
    expect(await amounts(store)).toEqual([
      ['tax-est-2026-cedolare', 20000],
      ['tax-nord-2026-cedolare', 100000],
    ]);
    await undoOperation(store, 'e-1', 'p1', clock, ids('w'));
    expect(await amounts(store)).toEqual([]);
  });

  it('refuses without writing anything', async () => {
    const store = await user1Store();
    const before = await snapshot(store);
    expect(await write(store, [], 'e')).toEqual(refused('bad-estimates'));
    expect(
      await write(
        store,
        [
          { apartmentId: 'nord', amount: 1 },
          { apartmentId: 'nord', amount: 2 },
        ],
        'e',
      ),
    ).toEqual(refused('bad-estimates'));
    // A good one beside a refused one: neither is written.
    expect(
      await write(
        store,
        [
          { apartmentId: 'nord', amount: 1 },
          { apartmentId: 'ovest', amount: 2 },
        ],
        'e',
      ),
    ).toEqual(refused('unknown-apartment'));
    expect(await write(store, [{ apartmentId: 'nord', amount: 1 }], 'e', { year: '26' })).toEqual(
      refused('bad-year'),
    );
    expect(
      await write(store, [{ apartmentId: 'nord', amount: 1 }], 'e', { voce: 'altro' }),
    ).toEqual(refused('bad-voce'));
    expect(
      await write(
        store,
        [
          { apartmentId: 'nord', amount: 1 },
          { apartmentId: 'est', amount: -1 },
        ],
        'e',
      ),
    ).toEqual(refused('bad-amount'));
    expect(await snapshot(store)).toEqual(before);
  });

  it('copies the year before for the apartments of one taxpayer only, in one operation', async () => {
    const store = await user1Store();
    await seed(
      store,
      'taxEstimate',
      [
        {
          ...base,
          id: 'tax-nord-2025-cedolare',
          apartmentId: 'nord',
          year: '2025',
          voce: 'cedolare',
          amount: 1000,
        },
        {
          ...base,
          id: 'tax-est-2025-imu',
          apartmentId: 'est',
          year: '2025',
          voce: 'imu',
          amount: 2000,
        },
        {
          ...base,
          id: 'tax-sud-2025-tari',
          apartmentId: 'sud',
          year: '2025',
          voce: 'tari',
          amount: 3000,
        },
      ],
      's6',
    );
    const copy = (taxpayerOf: string, prefix: string) =>
      copyPreviousTaxYear(store, { year: '2026', taxpayerOf }, 'p1', clock, ids(prefix));
    expect(await copy('ovest', 'x')).toEqual(refused('unknown-apartment'));
    expect(await copy('est', 'c')).toEqual({
      status: 'copied',
      operationId: 'c-1',
      estimateIds: ['tax-est-2026-imu', 'tax-nord-2026-cedolare'],
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'c-1');
    expect(op).toMatchObject({ kind: 'tax.copy' });
    expect(op).not.toHaveProperty('apartmentId');
    // The values as they are; the other taxpayer is not touched.
    expect((await amounts(store)).filter(([id]) => String(id).includes('2026'))).toEqual([
      ['tax-est-2026-imu', 2000],
      ['tax-nord-2026-cedolare', 1000],
    ]);
    expect(await copy('nord', 'd')).toEqual({
      status: 'unchanged',
      estimateIds: ['tax-est-2026-imu', 'tax-nord-2026-cedolare'],
    });
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect((await amounts(store)).filter(([id]) => String(id).includes('2026'))).toEqual([]);
  });
});

describe('assignTaxPayment (plan 10, task 2)', () => {
  const assign = (
    store: MemoryStore,
    transactionId: string,
    parts: { voce: string; year: string; amount: number }[],
    prefix = 'a',
  ) =>
    assignTaxPayment(
      store,
      {
        transactionId,
        parts: parts.map((p) => ({ ...p, amount: cents(p.amount) })),
      } as Parameters<typeof assignTaxPayment>[1],
      'p1',
      clock,
      ids(prefix),
    );

  it('assigns a «tasse» debit to tax years in parts that add up to the debit', async () => {
    const store = await fixtureStore();
    const parts = [
      { voce: 'cedolare', year: '2025', amount: 60000 },
      { voce: 'cedolare', year: '2026', amount: 40000 },
    ];
    expect(await assign(store, 'tx-ced', parts)).toEqual({
      status: 'assigned',
      operationId: 'a-1',
      taxPaymentId: 'taxp-tx-ced',
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'a-1');
    expect(op).toMatchObject({
      kind: 'tax.assign',
      apartmentId: 'nord',
      summary: 'Assegnato un movimento a una tassa.',
    });
    const before = await snapshot(store);
    expect(await assign(store, 'tx-ced', parts, 'z')).toEqual({
      status: 'unchanged',
      taxPaymentId: 'taxp-tx-ced',
    });
    // Same parts in another order: the same assignment.
    expect(await assign(store, 'tx-ced', [...parts].reverse(), 'z')).toEqual({
      status: 'unchanged',
      taxPaymentId: 'taxp-tx-ced',
    });
    // The class cannot be undone, nor the movement assigned to an IMU rate, while it is there.
    expect(await undoBlockedBy(store, 's3-1')).toEqual(['taxp-tx-ced']);
    expect(
      await assignImuF24(
        store,
        { transactionId: 'tx-ced', f24Group: 'g', year: '2026', rateIndex: 1 },
        'p1',
        clock,
        ids('i'),
      ),
    ).toEqual(refused('tax-assigned'));
    expect(await snapshot(store)).toEqual(before);
    expect(
      await assign(store, 'tx-ced', [{ voce: 'registro', year: '2026', amount: 100000 }], 'r'),
    ).toMatchObject({ status: 'assigned' });
    const [record] = (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records;
    expect(record).toMatchObject({ rev: 2, parts: [{ voce: 'registro' }] });
  });

  it('refuses without writing', async () => {
    const store = await fixtureStore();
    const before = await snapshot(store);
    const one = (amount: number, voce = 'cedolare', year = '2026') => [{ voce, year, amount }];
    expect(await assign(store, 'tx-ced', one(99999))).toEqual(refused('sum-mismatch'));
    expect(await assign(store, 'tx-ced', [])).toEqual(refused('bad-parts'));
    expect(await assign(store, 'tx-ced', one(100000, 'imu'))).toEqual(refused('bad-parts'));
    expect(await assign(store, 'tx-ced', one(100000, 'cedolare', '26'))).toEqual(
      refused('bad-parts'),
    );
    expect(await assign(store, 'tx-ced', [...one(50000), ...one(50000)])).toEqual(
      refused('bad-parts'),
    );
    expect(await assign(store, 'tx-nessuno', one(1))).toEqual(refused('unknown-transaction'));
    expect(await assign(store, 'tx-in', one(5000))).toEqual(refused('not-tax-debit'));
    expect(await assign(store, 'tx-pend', one(100))).toEqual(refused('not-tax-debit'));
    expect(await assign(store, 'tx-util', one(3000))).toEqual(refused('not-tax-debit'));
    // An F24 that pays an IMU rate keeps a positive IMU part (R307).
    expect(await assign(store, 'tx-imu', one(60000))).toEqual(refused('sum-mismatch'));
    expect(await snapshot(store)).toEqual(before);
  });
});

describe('a «tasse» debit that pays something else (plan 67, user1 4 December 2026)', () => {
  const other = (store: MemoryStore, transactionId: string, why: string, parts: unknown[] = []) =>
    assignTaxPayment(
      store,
      { transactionId, parts, other: why } as Parameters<typeof assignTaxPayment>[1],
      'p1',
      clock,
      ids('o'),
    );
  it('takes the reason, no longer makes the voci to verify, can be changed and undone', async () => {
    const store = await fixtureStore();
    const flagged = async () => {
      const result = await loadTaxTable(store, { year: '2026', today: isoDate('2026-07-01') });
      if (result.status !== 'computed') throw new Error(result.reason);
      return result.tables.some((t) =>
        t.rows.some((r) => r.reasons.includes('unassigned-tax-movement')),
      );
    };
    expect(await flagged()).toBe(true);
    expect(await other(store, 'tx-ced', ' bollo ')).toMatchObject({ status: 'assigned' });
    expect(await flagged()).toBe(false);
    const [record] = (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records;
    expect(record).toMatchObject({ parts: [], other: 'bollo' });
    expect(await other(store, 'tx-ced', 'bollo')).toMatchObject({ status: 'unchanged' });
    expect(await undoBlockedBy(store, 's3-1')).toEqual(['taxp-tx-ced']);
    const gone = await removeRecord(
      store,
      { kind: 'taxPayment', id: 'taxp-tx-ced' },
      'p1',
      clock,
      ids('g'),
    );
    expect(gone).toMatchObject({ status: 'removed' });
    expect(await flagged()).toBe(true);
    expect(await undoBlockedBy(store, 'g-1')).toEqual([]);
  });
  it('refuses without writing', async () => {
    const store = await fixtureStore();
    const before = await snapshot(store);
    expect(await other(store, 'tx-ced', '  ')).toEqual(refused('bad-parts'));
    const part = { voce: 'registro', year: '2026', amount: 100000 };
    expect(await other(store, 'tx-ced', 'bollo', [part])).toEqual(refused('bad-parts'));
    expect(await other(store, 'tx-imu', 'bollo')).toEqual(refused('not-tax-debit'));
    expect(await other(store, 'tx-in', 'bollo')).toEqual(refused('not-tax-debit'));
    expect(await snapshot(store)).toEqual(before);
  });
});

describe('whose the non-IMU part of an F24 is (plan 67, user1 4 December 2026)', () => {
  it('is typed, on an F24 with an IMU rate, for apartments of its taxpayer', async () => {
    const store = await fixtureStore();
    await seed(store, 'apartment', [apartment('est')], 's9');
    const share = (transactionId: string, amount: number, ...of: [string, number][]) =>
      assignTaxPayment(
        store,
        {
          transactionId,
          parts: [{ voce: 'registro', year: '2026', amount }],
          shares: of.map(([apartmentId, part]) => ({ apartmentId, amount: part })),
        } as Parameters<typeof assignTaxPayment>[1],
        'p1',
        clock,
        ids('q'),
      );
    for (const bad of [
      share('tx-imu', 10000, ['nord', 9999]),
      share('tx-imu', 10000, ['nord', 5000], ['nord', 5000]),
      // Another taxpayer, an apartment that is not there, an F24 without a rate.
      share('tx-imu', 10000, ['sud', 10000]),
      share('tx-imu', 10000, ['ovest', 10000]),
      share('tx-ced', 100000, ['nord', 100000]),
    ]) {
      expect(await bad).toEqual(refused('bad-apartment-shares'));
    }
    expect(await share('tx-imu', 10000, ['nord', 4000], ['est', 6000])).toMatchObject({
      status: 'assigned',
    });
    const [record] = (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records;
    expect(record?.shares?.map((s) => s.apartmentId)).toEqual(['est', 'nord']);
    // The same parts without shares (the command line) keep those typed; an empty list takes them off.
    const again = (more: object) =>
      assignTaxPayment(
        store,
        {
          transactionId: 'tx-imu',
          parts: [{ voce: 'registro', year: '2026', amount: cents(10000) }],
          ...more,
        },
        'p1',
        clock,
        ids(`r${String(Object.keys(more).length)}`),
      );
    expect(await again({})).toMatchObject({ status: 'unchanged' });
    expect(await again({ shares: [] })).toMatchObject({ status: 'assigned' });
    const [bare] = (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records;
    expect(bare?.shares).toBeUndefined();
  });
});

describe('loadTaxTable (plan 10, task 3)', () => {
  it('reads the tables of the year and the January warnings, with the payables source', async () => {
    const store = await fixtureStore();
    // Plan 13: the payables with a reference year are the expected of cedolare and registro.
    await savePayable(
      store,
      {
        apartmentId: 'nord',
        kind: 'registro',
        dueDate: isoDate('2026-12-16'),
        expected: cents(6700),
        taxYear: 2026,
      },
      'p1',
      clock,
      ids('scad'),
    );
    await savePayable(
      store,
      { apartmentId: 'sud', kind: 'cedolare', dueDate: isoDate('2026-11-30') },
      'p1',
      clock,
      ids('scad2'),
    );
    await setTaxEstimate(
      store,
      { apartmentId: 'nord', year: '2026', voce: 'registro', amount: cents(0) },
      'p1',
      clock,
      ids('e'),
    );
    await assignTaxPayment(
      store,
      {
        transactionId: 'tx-ced',
        parts: [{ voce: 'registro', year: '2026', amount: cents(100000) }],
      },
      'p1',
      clock,
      ids('a'),
    );
    // Plan 84 (#53): the years with data, of any kind.
    await setTaxEstimate(
      store,
      { apartmentId: 'sud', year: '2024', voce: 'cedolare', amount: cents(100) },
      'p1',
      clock,
      ids('e24'),
    );
    await seed(
      store,
      'imuYear',
      [
        {
          ...base,
          id: 'imu-nord-2023',
          apartmentId: 'nord',
          year: '2023',
          f24Group: 'g',
          rates: [{ index: 1 }],
        },
      ],
      's9',
    );
    const result = await loadTaxTable(store, { year: '2026', today: isoDate('2026-01-10') });
    expect(result.status).toBe('computed');
    if (result.status !== 'computed') return;
    expect(result.tables.map((t) => [t.taxpayer, t.apartmentIds])).toEqual([
      ['user1', ['nord']],
      ['user2', ['sud']],
    ]);
    expect(result.years).toEqual(['2026', '2024', '2023']);
    // The start-of-year warning on the table of its taxpayer (the year of today, R308).
    expect(result.tables[0]).not.toHaveProperty('startOfYear');
    expect(result.tables[1]?.startOfYear).toEqual({ year: '2026', canCopy: false });
    // The «Tasse» debits of each taxpayer (R-G24): the assigned one, the F24 of an IMU rate.
    expect(
      result.tables[0]?.debits?.map((d) => [d.transactionId, d.parts.length, d.imu, d.stale]),
    ).toEqual([
      ['tx-ced', 1, false, false],
      ['tx-imu', 0, true, false],
    ]);
    expect(result.tables[1]?.debits).toEqual([]);
    expect(result.tables[0]?.rows.find((r) => r.voce === 'registro')).toEqual({
      voce: 'registro',
      // The payable still to pay beside the assigned payment: never linked by itself (R246).
      state: 'da-verificare',
      reasons: ['payable-and-payment'],
      estimate: 0,
      paid: 100000,
      expected: 6700,
    });
    // No payable for the voce and year: the expected is unknown, never zero (R243).
    expect(result.tables[0]?.rows.find((r) => r.voce === 'cedolare')?.reasons).toEqual([
      'missing-estimate',
      'no-expected-source',
    ]);
    expect(result.tables[1]?.rows.find((r) => r.voce === 'cedolare')?.reasons).toEqual([
      'missing-estimate',
      'no-expected-source',
    ]);
    expect(result.warnings).toEqual([{ apartmentIds: ['sud'], year: '2026', canCopy: false }]);
    expect(await loadTaxTable(store, { year: '26', today: isoDate('2026-01-10') })).toEqual(
      refused('bad-year'),
    );
    const path = recordPath('apartment', 'nord');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('user1', 'user9'));
    expect(await loadTaxTable(store, { year: '2026', today: isoDate('2026-01-10') })).toEqual(
      refused('inconsistent-store'),
    );
  });
});

describe('plan 17: confirmed discrepancies (R304) and mixed F24 (R307)', () => {
  it('confirms a discrepancy with a note, once; a row without one is refused; undone', async () => {
    const store = await fixtureStore();
    await setTaxEstimate(
      store,
      { apartmentId: 'nord', year: '2026', voce: 'tari', amount: cents(5000) },
      'p1',
      clock,
      ids('e'),
    );
    const confirm = (voce: string, note = 'Arrotondamento della TARI', p = 'c') =>
      confirmTaxDiscrepancy(
        store,
        { apartmentId: 'nord', year: '2026', voce, note },
        'p1',
        clock,
        ids(p),
      );
    expect(await confirm('imu')).toEqual(refused('no-discrepancy'));
    expect(await confirm('tari', '  ')).toEqual(refused('bad-note'));
    expect(await confirm('altro')).toEqual(refused('bad-voce'));
    // Plan 84 (M1): a change of the note only on a confirmed row, never a new confirmation.
    expect(
      await confirmTaxDiscrepancy(
        store,
        { apartmentId: 'nord', year: '2026', voce: 'tari', note: 'Nota', noteOnly: true },
        'p1',
        clock,
        ids('n'),
      ),
    ).toEqual(refused('not-confirmed'));
    const done = await confirm('tari');
    expect(done).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      confirmationId: 'taxc-nord-2026-tari',
    });
    expect(await confirm('tari', undefined, 'd')).toEqual({
      status: 'unchanged',
      confirmationId: 'taxc-nord-2026-tari',
    });
    // A new note replaces the old one, same id.
    expect(await confirm('tari', 'Nota nuova', 'x')).toMatchObject({
      status: 'confirmed',
      confirmationId: 'taxc-nord-2026-tari',
    });
    const table = await loadTaxTable(store, { year: '2026', today: isoDate('2026-03-01') });
    const row =
      table.status === 'computed'
        ? table.tables[0]?.rows.find((r) => r.voce === 'tari')
        : undefined;
    // Plan 84 (#55): the row carries the note, the new one.
    expect(row).toMatchObject({
      state: 'confermata',
      difference: -5000,
      confirmationNote: 'Nota nuova',
    });
    await undoOperation(store, 'x-1', 'p1', clock, ids('u'));
    await undoOperation(store, 'c-1', 'p1', clock, ids('w'));
    const after = await loadTaxTable(store, { year: '2026', today: isoDate('2026-03-01') });
    expect(
      after.status === 'computed' && after.tables[0]?.rows.find((r) => r.voce === 'tari')?.state,
    ).toBe('discrepanza');
  });

  it('assigns the other voci of an F24 that pays an IMU rate, leaving the IMU a part', async () => {
    const store = await fixtureStore();
    const result = await assignTaxPayment(
      store,
      {
        transactionId: 'tx-imu',
        parts: [{ voce: 'cedolare', year: '2026', amount: cents(10000) }],
      },
      'p1',
      clock,
      ids('a'),
    );
    expect(result).toMatchObject({ status: 'assigned', taxPaymentId: 'taxp-tx-imu' });
  });
});

describe('estimateSources (#52)', () => {
  const sourcesOf = async (store: Awaited<ReturnType<typeof fixtureStore>>) =>
    Object.fromEntries(
      estimateSources(
        (await readJournal(store)).operations,
        (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records,
      ),
    );
  const set = (store: Awaited<ReturnType<typeof fixtureStore>>, amount: number, tag: string) =>
    setTaxEstimate(
      store,
      { apartmentId: 'nord', year: '2026', voce: 'imu', amount: cents(amount) },
      'p1',
      clock,
      ids(tag),
    );

  it('typed, copied, copied then changed, and the change undone', async () => {
    const store = await fixtureStore();
    await set(store, 7, 'a');
    await seed(
      store,
      'taxEstimate',
      [
        {
          ...base,
          id: 'tax-sud-2025-tari',
          apartmentId: 'sud',
          year: '2025',
          voce: 'tari',
          amount: 9,
        },
      ],
      's5',
    );
    await copyPreviousTaxYear(store, { year: '2026', apartmentId: 'sud' }, 'p1', clock, ids('c'));
    expect(await sourcesOf(store)).toMatchObject({
      'tax-nord-2026-imu': 'typed',
      'tax-sud-2026-tari': 'copied',
    });
    await setTaxEstimate(
      store,
      { apartmentId: 'sud', year: '2026', voce: 'tari', amount: cents(11) },
      'p1',
      clock,
      ids('d'),
    );
    expect((await sourcesOf(store))['tax-sud-2026-tari']).toBe('typed');
    await undoOperation(store, 'd-1', 'p1', clock, ids('u'));
    expect((await sourcesOf(store))['tax-sud-2026-tari']).toBe('copied');
  });

  it('has no source for an estimate no operation wrote (unreadable journal)', async () => {
    const store = await fixtureStore();
    await set(store, 7, 'a');
    const records = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records;
    expect(estimateSources([], records).size).toBe(0);
  });
});
