import { describe, expect, it } from 'vitest';
import {
  checkConsistency,
  consumptionThresholdsFor,
  isoDate,
  loadAll,
  readJournal,
  recordPath,
  recordSchemas,
  removeRecord,
  saveConsumptionSettings,
  undoBlockedBy,
  undoOperation,
  undoRefusal,
} from '../src/index';
import type { RecordKind, RemovableKind } from '../src/index';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Invented records only (plan 63).
const base = { v: 1, rev: 1 };
async function put(
  store: MemoryStore,
  kind: RecordKind,
  ...records: ({ id: string } & Record<string, unknown>)[]
) {
  for (const r of records) {
    await store.writeJsonAtomic(
      recordPath(kind, r.id),
      recordSchemas[kind].parse({ ...base, ...r }),
    );
  }
}
const rate = { f24Group: 'g', year: '2026', rateIndex: 1 };
const payable = (id: string, more: object = {}) => ({
  id,
  apartmentId: 'app-a',
  kind: 'registro',
  dueDate: '2026-11-16',
  ...more,
});
const year = (id: string, apartmentId: string, count: number, more: object = {}) => ({
  id,
  apartmentId,
  year: '2026',
  f24Group: 'g',
  rates: Array.from({ length: count }, (_, i) => ({ index: i + 1 })),
  ...more,
});
const rule = (id: string, more: object = {}) => ({
  id,
  direction: 'out',
  accountId: 'acc',
  key: 'name:fornitore',
  kind: 'utenze',
  apartmentId: 'app-a',
  ...more,
});
const imuRule = (id: string, more: object = {}) => ({
  id,
  accountId: 'acc',
  key: 'name:erario',
  f24Group: 'g',
  ...more,
});
const taxPayment = {
  id: 'taxp-t',
  transactionId: 't',
  parts: [{ voce: 'registro', year: '2026', amount: 6700 }],
};
const cls = (more: object = {}) => ({
  id: 'mc-t',
  transactionId: 't',
  kind: 'tasse',
  apartmentId: 'app-a',
  ...more,
});

async function setup() {
  const store = new MemoryStore();
  for (const id of ['app-a', 'app-b']) {
    await put(store, 'apartment', {
      id,
      name: id,
      locatore: 'Locatore fittizio',
      posti: 2,
      annualitaStart: { month: 1, day: 1 },
    });
  }
  await put(store, 'account', {
    id: 'acc',
    apartmentId: 'app-a',
    label: 'Conto',
    bankProfileId: 'bp',
  });
  await put(store, 'transaction', {
    id: 't',
    apartmentId: 'app-a',
    accountId: 'acc',
    date: '2026-11-10',
    amount: -6700,
    description: 'x',
    statementHash: 'h',
  });
  await put(store, 'movementClass', cls());
  await put(store, 'payable', payable('scad-1'));
  await put(store, 'taxEstimate', {
    id: 'tax-app-a-2026-registro',
    apartmentId: 'app-a',
    year: '2026',
    voce: 'registro',
    amount: 100,
  });
  await put(store, 'imuYear', year('imu-app-a-2026', 'app-a', 2));
  await put(store, 'taxPayment', taxPayment);
  await put(store, 'movementRule', rule('rule-1'));
  await put(store, 'imuRule', imuRule('imur-1'));
  await put(store, 'consumptionSettings', {
    id: 'soglie-consumi-app-a',
    apartmentId: 'app-a',
    giallo: { amount: 2000 },
  });
  await put(store, 'legalRate', { id: 'tasso-2026', year: '2026', rateBp: 160 });
  return store;
}

const ALL: readonly (readonly [RemovableKind, string, string])[] = [
  ['payable', 'scad-1', 'payable.remove'],
  ['taxEstimate', 'tax-app-a-2026-registro', 'tax.estimate-remove'],
  ['imuYear', 'imu-app-a-2026', 'imu.remove'],
  ['taxPayment', 'taxp-t', 'tax.assign-remove'],
  ['movementRule', 'rule-1', 'outgoing.rule-remove'],
  ['imuRule', 'imur-1', 'imu.rule-remove'],
  // Plan 85.
  ['consumptionSettings', 'soglie-consumi-app-a', 'consumption.settings-remove'],
  ['legalRate', 'tasso-2026', 'legal-rate.remove'],
];
const remove = (store: MemoryStore, kind: RemovableKind, id: string) =>
  removeRecord(store, { kind, id }, 'p1', clock, ids(`r-${id}`));
const live = async (store: MemoryStore, kind: RemovableKind) =>
  (await loadAll<{ id: string }>(store, kind, recordSchemas[kind] as never)).records.map(
    (r) => r.id,
  );
async function removed(store: MemoryStore, kind: RemovableKind, id: string): Promise<string> {
  const result = await remove(store, kind, id);
  if (result.status !== 'removed') throw new Error(JSON.stringify(result));
  return result.operationId;
}

describe('removeRecord (plan 63)', () => {
  it.each(ALL)(
    'removes a %s in one operation, and its undo brings it back',
    async (kind, id, op) => {
      const store = await setup();
      const before = await store.readJson(recordPath(kind, id));
      const operationId = await removed(store, kind, id);
      expect(await live(store, kind)).toEqual([]);
      // Never off the disk.
      expect(await store.readJson(recordPath(kind, id))).toMatchObject({ id, deleted: true });
      const { operations } = await readJournal(store);
      expect(operations).toMatchObject([{ kind: op, changes: [{ path: recordPath(kind, id) }] }]);
      expect(JSON.stringify(operations[0]?.summary)).not.toMatch(/\d/);
      expect(await remove(store, kind, id)).toEqual({
        status: 'refused',
        reason: 'unknown-record',
      });
      expect(await undoBlockedBy(store, operationId)).toEqual([]);
      await undoOperation(store, operationId, 'p1', clock, ids('u'));
      expect(await live(store, kind)).toEqual([id]);
      expect(await store.readJson(recordPath(kind, id))).toMatchObject({
        ...(before as object),
        rev: expect.any(Number),
      });
    },
  );

  it('refuses an item that is paid, and one another was repeated from', async () => {
    const store = await setup();
    await put(store, 'payable', payable('scad-paid', { paid: { date: '2026-11-16' } }));
    await put(store, 'payable', payable('scad-2', { previousId: 'scad-1' }));
    expect(await remove(store, 'payable', 'scad-paid')).toMatchObject({ reason: 'already-paid' });
    expect(await remove(store, 'payable', 'scad-1')).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['scad-2'],
    });
    expect((await readJournal(store)).operations).toEqual([]);
  });

  it('refuses the IMU of a year with an F24 on one of its rates', async () => {
    const store = await setup();
    await put(store, 'movementClass', cls({ f24: true, imu: rate }));
    expect(await remove(store, 'imuYear', 'imu-app-a-2026')).toMatchObject({
      reason: 'has-dependents',
      recordIds: ['mc-t'],
    });
  });

  it('writes nothing in a folder that is not as the journal leaves it', async () => {
    const store = await setup();
    await removed(store, 'taxEstimate', 'tax-app-a-2026-registro');
    await store.writeJsonAtomic('_app/dati/taxEstimate/tax-app-a-2026-registro.json', { x: 1 });
    expect(await remove(store, 'payable', 'scad-1')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });

  it('a removed rule leaves what it classified, and the folder writable', async () => {
    const store = await setup();
    await put(store, 'movementClass', cls({ kind: 'utenze', ruleId: 'rule-1' }));
    await put(store, 'taxPayment', { ...taxPayment, deleted: true });
    await removed(store, 'movementRule', 'rule-1');
    expect(await checkConsistency(store)).toEqual([]);
    expect((await remove(store, 'payable', 'scad-1')).status).toBe('removed');
  });
});

describe('own thresholds and legal rates (plan 85)', () => {
  it('sends an apartment back to the common thresholds', async () => {
    const store = await setup();
    await put(store, 'consumptionSettings', {
      id: 'soglie-consumi',
      giallo: { amount: 5000 },
    });
    const settings = async () =>
      consumptionThresholdsFor(
        (await loadAll(store, 'consumptionSettings', recordSchemas.consumptionSettings)).records,
        'app-a',
      );
    expect(await settings()).toEqual({ giallo: { amount: 2000 } });
    await removed(store, 'consumptionSettings', 'soglie-consumi-app-a');
    expect(await settings()).toEqual({ giallo: { amount: 5000 } });
  });

  it('waits for the apartment, and for thresholds saved again since', async () => {
    const store = await setup();
    const operationId = await removed(store, 'consumptionSettings', 'soglie-consumi-app-a');
    await saveConsumptionSettings(
      store,
      { apartmentId: 'app-a', giallo: { amount: 3000 } },
      'p1',
      clock,
      ids('s'),
    );
    expect(await undoRefusal(store, operationId)).toMatchObject({ reason: 'changed-since' });
  });
});

describe('the undo of a removal (plan 63)', () => {
  const blocked = async (
    kind: RemovableKind,
    id: string,
    then: (store: MemoryStore) => Promise<void>,
    first?: (store: MemoryStore) => Promise<void>,
  ) => {
    const store = await setup();
    await first?.(store);
    const operationId = await removed(store, kind, id);
    await then(store);
    return undoBlockedBy(store, operationId);
  };

  it('waits for the same item typed again', async () => {
    const again = (more: object) => (store: MemoryStore) =>
      put(store, 'payable', payable('scad-2', more));
    expect(await blocked('payable', 'scad-1', again({}))).toEqual(['scad-2']);
    expect(await blocked('payable', 'scad-1', again({ expected: 100 }))).toEqual([]);
  });

  it('waits for what took the place of the item', async () => {
    const two = (store: MemoryStore) =>
      put(store, 'payable', payable('scad-2', { previousId: 'scad-1' }));
    expect(
      await blocked(
        'payable',
        'scad-2',
        (store) => put(store, 'payable', payable('scad-3', { previousId: 'scad-1' })),
        two,
      ),
    ).toEqual(['scad-3']);
    expect(
      await blocked(
        'payable',
        'scad-2',
        (store) => put(store, 'payable', payable('scad-1', { deleted: true })),
        two,
      ),
    ).toEqual(['scad-1']);
  });

  it('waits for the apartment or the account it points at', async () => {
    const noFlat = (store: MemoryStore) =>
      put(store, 'apartment', {
        id: 'app-a',
        name: 'app-a',
        locatore: 'Locatore fittizio',
        posti: 2,
        annualitaStart: { month: 1, day: 1 },
        deleted: true,
      });
    // A legal rate is of no apartment (plan 85).
    const own = ALL.filter(([k]) => k !== 'taxPayment' && k !== 'imuRule' && k !== 'legalRate');
    for (const [kind, id] of own) {
      expect(await blocked(kind, id, noFlat)).toEqual(['app-a']);
    }
    const noAccount = (store: MemoryStore) =>
      put(store, 'account', {
        id: 'acc',
        apartmentId: 'app-a',
        label: 'Conto',
        bankProfileId: 'bp',
        deleted: true,
      });
    expect(await blocked('imuRule', 'imur-1', noAccount)).toEqual(['acc']);
    expect(await blocked('movementRule', 'rule-1', noAccount)).toEqual(['acc']);
  });

  it('waits when the group of the IMU changed: an F24 assigned, another number of rates', async () => {
    const id = 'imu-app-a-2026';
    expect(
      await blocked('imuYear', id, (store) =>
        put(store, 'movementClass', cls({ f24: true, imu: rate })),
      ),
    ).toEqual(['mc-t']);
    expect(
      await blocked('imuYear', id, (store) =>
        put(store, 'imuYear', year('imu-app-b-2026', 'app-b', 3)),
      ),
    ).toEqual(['imu-app-b-2026']);
  });

  it('waits when the debit is no longer the one the parts were written for', async () => {
    const id = 'taxp-t';
    expect(
      await blocked('taxPayment', id, (store) =>
        put(store, 'movementClass', cls({ deleted: true })),
      ),
    ).toEqual(['t']);
    // The whole debit on an F24 that now pays a rate too.
    expect(
      await blocked('taxPayment', id, (store) =>
        put(store, 'movementClass', cls({ f24: true, imu: rate })),
      ),
    ).toEqual(['t']);
    // An item its debit pays says what the debit is: it does not take the place of the parts.
    expect(
      await blocked('taxPayment', id, (store) =>
        put(
          store,
          'payable',
          payable('scad-9', { paid: { date: isoDate('2026-11-10'), transactionId: 't' } }),
        ),
      ),
    ).toEqual([]);
  });

  it('waits for a rule of the same days, not for one of other days', async () => {
    const other = { kind: 'condominio' };
    const after = (more: object) => (store: MemoryStore) =>
      put(store, 'movementRule', rule('rule-2', more));
    expect(await blocked('movementRule', 'rule-1', after(other))).toEqual(['rule-2']);
    expect(await blocked('movementRule', 'rule-1', after({}))).toEqual(['rule-2']);
    expect(
      await blocked(
        'movementRule',
        'rule-1',
        after({ ...other, validFrom: '2026-06-01' }),
        (store) => put(store, 'movementRule', rule('rule-1', { validTo: '2026-05-31' })),
      ),
    ).toEqual([]);
    expect(
      await blocked('imuRule', 'imur-1', (store) =>
        put(store, 'imuRule', imuRule('imur-2', { f24Group: 'h' })),
      ),
    ).toEqual(['imur-2']);
  });
});
