import { describe, expect, it } from 'vitest';
import {
  ImuRuleSchema,
  ImuYearSchema,
  MovementClassSchema,
  assignImuF24,
  commitChange,
  confirmOutgoing,
  imuYearEffects,
  excludeMovement,
  loadAll,
  loadImuF24sToAssign,
  loadImuRates,
  planOutgoing,
  readJournal,
  recordPath,
  recordSchemas,
  runReconciliation,
  setImuYear,
  undoBlockedBy,
  undoOperation,
} from '../src/index';
import type { RecordKind, SetImuYearInput } from '../src/index';
import { cents } from '../src/money';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Invented amounts only (plan 3d, decision 1): the real IMU totals never enter the repository.
const base = { v: 1, rev: 1 };
const apartment = (id: string) => ({
  ...base,
  id,
  name: id,
  locatore: 'Locatore fittizio',
  posti: 2,
  annualitaStart: { month: 1, day: 1 },
});

async function put(
  store: MemoryStore,
  kind: RecordKind,
  records: ({ id: string } & Record<string, unknown>)[],
) {
  for (const r of records) {
    await store.writeJsonAtomic(recordPath(kind, r.id), recordSchemas[kind].parse(r));
  }
}
async function apartments() {
  const store = new MemoryStore();
  await put(store, 'apartment', [apartment('app-a'), apartment('app-b')]);
  return store;
}
const aptA = (extra: Partial<SetImuYearInput> = {}): SetImuYearInput => ({
  apartmentId: 'app-a',
  year: '2026',
  f24Group: 'app-a-app-b',
  rates: [{ index: 1 }, { index: 2 }],
  ...extra,
});
const save = (store: MemoryStore, input: SetImuYearInput, prefix = 'e') =>
  setImuYear(store, input, 'p1', clock, ids(prefix));
const years = async (store: MemoryStore) =>
  (await loadAll(store, 'imuYear', ImuYearSchema, { includeDeleted: true })).records;

describe('setImuYear (plan 3d, task 1)', () => {
  it('saves, updates with a new rev, and writes nothing for the same request again', async () => {
    const store = await apartments();
    expect(await save(store, aptA())).toEqual({
      status: 'saved',
      operationId: 'e-1',
      imuYearId: 'imu-app-a-2026',
    });
    const [op] = (await readJournal(store)).operations;
    expect(op).toMatchObject({
      kind: 'imu.expected',
      apartmentId: 'app-a',
      summary: 'Aggiornati gli importi IMU attesi.',
    });
    const update = aptA({ rates: [{ index: 1, expected: cents(60000) }, { index: 2 }] });
    expect(await save(store, update, 'f')).toMatchObject({ status: 'saved', operationId: 'f-1' });
    expect(await years(store)).toEqual([
      {
        ...base,
        rev: 2,
        id: 'imu-app-a-2026',
        apartmentId: 'app-a',
        year: '2026',
        f24Group: 'app-a-app-b',
        rates: [{ index: 1, expected: 60000 }, { index: 2 }],
      },
    ]);
    const before = await snapshot(store);
    expect(await save(store, update, 'g')).toEqual({
      status: 'unchanged',
      imuYearId: 'imu-app-a-2026',
    });
    expect(await snapshot(store)).toEqual(before);
  });

  it('a deleted record comes back with a new rev', async () => {
    const store = await apartments();
    await put(store, 'imuYear', [
      {
        ...base,
        rev: 3,
        deleted: true,
        id: 'imu-app-a-2026',
        apartmentId: 'app-a',
        year: '2026',
        f24Group: 'app-a-app-b',
        rates: [{ index: 1 }, { index: 2 }],
      },
    ]);
    expect(await save(store, aptA())).toMatchObject({ status: 'saved' });
    const [saved] = await years(store);
    expect(saved).toMatchObject({ rev: 4 });
    expect(saved).not.toHaveProperty('deleted');
  });

  it('an annual total without amounts per rate is saved (question 10, data only)', async () => {
    const store = await apartments();
    expect(await save(store, aptA({ annualTotal: cents(130000) }))).toMatchObject({
      status: 'saved',
    });
    expect((await years(store))[0]).toMatchObject({ annualTotal: 130000 });
  });

  it('one F24 is of one taxpayer (answer 12 of 4 Dec 2026); a typing difference is no other', async () => {
    const store = await apartments();
    await put(store, 'apartment', [
      { ...apartment('app-b'), locatore: ' Locatore fittizio ' },
      { ...apartment('app-c'), locatore: 'Altro locatore' },
    ]);
    await save(store, aptA());
    expect(await save(store, aptA({ apartmentId: 'app-b' }), 'b')).toMatchObject({
      status: 'saved',
    });
    expect(await save(store, aptA({ apartmentId: 'app-c' }), 'c')).toEqual({
      status: 'refused',
      reason: 'mixed-taxpayers',
    });
    expect(await save(store, aptA({ apartmentId: 'app-c', f24Group: 'app-c' }), 'd')).toMatchObject(
      { status: 'saved' },
    );
  });

  it('refusals write nothing', async () => {
    const store = await apartments();
    await save(store, aptA());
    const before = await snapshot(store);
    const refused = (reason: string) => ({ status: 'refused', reason });
    const three = { index: 3 };
    expect(
      await save(store, {
        ...aptA({ rates: [{ index: 1 }, { index: 2 }, three] }),
        apartmentId: 'app-b',
      }),
    ).toEqual(refused('rates-mismatch'));
    expect(await save(store, aptA({ apartmentId: 'nessuno' }))).toEqual(
      refused('unknown-apartment'),
    );
    expect(await save(store, aptA({ rates: [{ index: 1 }, three] }))).toEqual(refused('bad-rates'));
    expect(await save(store, aptA({ rates: [] }))).toEqual(refused('bad-rates'));
    expect(await save(store, aptA({ rates: [{ index: 1, expected: cents(0) }] }))).toEqual(
      refused('bad-rates'),
    );
    expect(await save(store, aptA({ annualTotal: cents(-1) }))).toEqual(refused('bad-rates'));
    expect(await snapshot(store)).toEqual(before);

    // Another year or another group: no mismatch.
    expect(
      await save(store, { ...aptA({ year: '2027', rates: [three] }), apartmentId: 'app-b' }),
    ).toEqual(refused('bad-rates'));
    expect(
      await save(
        store,
        {
          ...aptA({ f24Group: 'solo-app-b', rates: [{ index: 1 }] }),
          apartmentId: 'app-b',
        },
        'x',
      ),
    ).toMatchObject({ status: 'saved' });
  });

  it('a diverged store is inconsistent-store, nothing written', async () => {
    const store = await apartments();
    await save(store, aptA());
    const path = recordPath('imuYear', 'imu-app-a-2026');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('app-a-app-b', 'altro-gruppo'));
    const before = await snapshot(store);
    expect(await save(store, aptA({ annualTotal: cents(1000) }), 'h')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await snapshot(store)).toEqual(before);
  });
});

describe('assignImuF24 (plan 3d, task 2)', () => {
  // Own accounts of fixtures/README.md; an invented F24 description and invented amounts.
  const account = (id: string, iban: string) => ({
    ...base,
    id: `acc-${id}`,
    apartmentId: id,
    label: 'Conto',
    bankProfileId: 'bp',
    iban,
  });
  const profile = {
    ...base,
    id: 'bp',
    bank: 'Banca inventata',
    validFrom: '2020-01-01',
    container: 'csv',
    header: { allOf: ['Data'] },
    columns: { date: 'Data', description: ['Descrizione'], amount: 'Importo' },
    dateFormat: 'DD/MM/YYYY',
    f24Pattern: '^PAGAMENTO F24\\b',
  };
  const f24 = (id: string, date: string, amount: number, where = 'app-a') => ({
    ...base,
    id,
    apartmentId: where,
    accountId: `acc-${where}`,
    date,
    amount,
    description: 'PAGAMENTO F24 DELEGA 0001',
    statementHash: 's',
  });
  const imuYear = (apartmentId: string, f24Group = 'app-a-app-b') => ({
    ...base,
    id: `imu-${apartmentId}-2026`,
    apartmentId,
    year: '2026',
    f24Group,
    rates: [{ index: 1 }, { index: 2 }],
  });
  async function f24Store() {
    const store = new MemoryStore();
    await put(store, 'apartment', ['app-a', 'app-b', 'app-c'].map(apartment));
    await put(store, 'account', [
      account('app-a', 'IT85X0542811101000000000301'),
      account('app-b', 'IT09X0542811101000000000311'),
    ]);
    await put(store, 'bankProfile', [profile]);
    await put(store, 'imuYear', [imuYear('app-a'), imuYear('app-b'), imuYear('app-c', 'app-c')]);
    await put(store, 'transaction', [
      f24('f', '2026-06-14', -100000),
      f24('g', '2026-06-20', -100000),
    ]);
    return store;
  }
  const rate1 = { f24Group: 'app-a-app-b', year: '2026', rateIndex: 1 };
  const assign = (
    store: MemoryStore,
    extra: Partial<typeof rate1> & { transactionId?: string } = {},
    prefix = 'a',
  ) => assignImuF24(store, { transactionId: 'f', ...rate1, ...extra }, 'p1', clock, ids(prefix));
  const classes = async (store: MemoryStore) =>
    (await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })).records;
  const proposalIds = async (store: MemoryStore) =>
    (await planOutgoing(store)).proposals.map((p) => p.id);
  const confirmF24 = (store: MemoryStore, apartmentId: string, transactionId = 'f') =>
    confirmOutgoing(
      store,
      {
        proposalId: `p-f24-${transactionId}`,
        kind: 'tasse',
        apartmentId,
        rememberRule: true,
        f24: true,
      },
      'p1',
      clock,
      ids('c'),
    );
  const refused = (reason: string) => ({ status: 'refused', reason });

  it('from the p-f24- proposal: the class tasse, f24, the apartment of the account, the rate', async () => {
    const store = await f24Store();
    expect(await proposalIds(store)).toEqual(['p-f24-f', 'p-f24-g']);
    expect(await assign(store)).toEqual({
      status: 'assigned',
      operationId: 'a-1',
      classId: 'mc-f',
    });
    expect(await classes(store)).toEqual([
      {
        ...base,
        id: 'mc-f',
        transactionId: 'f',
        kind: 'tasse',
        apartmentId: 'app-a',
        f24: true,
        imu: rate1,
      },
    ]);
    const [op] = (await readJournal(store)).operations;
    expect(op).toMatchObject({
      kind: 'imu.assign',
      apartmentId: 'app-a',
      summary: 'Assegnato un F24 a una rata IMU.',
    });
    expect(await proposalIds(store)).toEqual(['p-f24-g']);

    // Undone: the class is deleted and the proposal comes back.
    await undoOperation(store, 'a-1', 'p1', clock, ids('u'));
    expect(await classes(store)).toMatchObject([{ id: 'mc-f', deleted: true }]);
    expect(await proposalIds(store)).toEqual(['p-f24-f', 'p-f24-g']);
  });

  it('from an F24 confirmed «da ripartire»: the same class with rev + 1; undone, without imu', async () => {
    const store = await f24Store();
    expect(await confirmF24(store, 'app-a')).toMatchObject({ status: 'confirmed' });
    expect(await assign(store)).toEqual({
      status: 'assigned',
      operationId: 'a-1',
      classId: 'mc-f',
    });
    expect(await classes(store)).toEqual([
      expect.objectContaining({
        id: 'mc-f',
        rev: 2,
        f24: true,
        apartmentId: 'app-a',
        imu: rate1,
      }),
    ]);
    // The confirmation under the assignment is not undone without cascade (same path).
    await expect(undoOperation(store, 'c-1', 'p1', clock, ids('u'))).rejects.toThrow(
      /depend on it/,
    );
    await undoOperation(store, 'a-1', 'p1', clock, ids('v'));
    const [back] = await classes(store);
    expect(back).toMatchObject({ id: 'mc-f', rev: 3, f24: true, apartmentId: 'app-a' });
    expect(back).not.toHaveProperty('imu');
  });

  it('refusals write nothing (Review Focus 2)', async () => {
    const store = await f24Store();
    // F24 confirmed in full for Appartamento B (question 5 of 3c): no IMU candidate.
    await confirmF24(store, 'app-b', 'g');
    await put(store, 'transaction', [
      { ...f24('gone', '2026-06-21', -100000), deleted: true },
      { ...f24('plain', '2026-06-22', -100000), description: 'BONIFICO INVENTATO' },
    ]);
    const before = await snapshot(store);
    for (const transactionId of ['g', 'gone', 'plain', 'nessuno']) {
      expect([transactionId, await assign(store, { transactionId })]).toEqual([
        transactionId,
        refused('not-imu-candidate'),
      ]);
    }
    expect(await assign(store, { rateIndex: 3 })).toEqual(refused('unknown-rate'));
    expect(await assign(store, { year: '2027' })).toEqual(refused('unknown-rate'));
    expect(await assign(store, { f24Group: 'app-c' })).toEqual(refused('payer-not-in-group'));
    expect(await snapshot(store)).toEqual(before);

    // A second F24 on the same rate (question 9), and one already assigned.
    await assign(store, {}, 'b');
    await put(store, 'transaction', [f24('h', '2026-06-25', -100000)]);
    const after = await snapshot(store);
    expect(await assign(store, { transactionId: 'h' })).toEqual(refused('rate-already-paid'));
    expect(await assign(store, { rateIndex: 2 })).toEqual(refused('not-imu-candidate'));
    // The same assignment again: unchanged, nothing written.
    expect(await assign(store, {}, 'z')).toEqual({ status: 'unchanged', classId: 'mc-f' });
    expect(await snapshot(store)).toEqual(after);
  });

  it('lists the F24s assignImuF24 takes, from the core (plan 84, R-G23)', async () => {
    const store = await f24Store();
    const waiting = async () => {
      const result = await loadImuF24sToAssign(store);
      return result.status === 'computed' ? result.f24s : [];
    };
    // The newest first.
    expect(await waiting()).toEqual([
      {
        transactionId: 'g',
        date: '2026-06-20',
        amount: 100000,
        apartmentId: 'app-a',
        description: 'PAGAMENTO F24 DELEGA 0001',
      },
      {
        transactionId: 'f',
        date: '2026-06-14',
        amount: 100000,
        apartmentId: 'app-a',
        description: 'PAGAMENTO F24 DELEGA 0001',
      },
    ]);
    // M2: a confirmed F24 is read by its class `mc-<movement>`, as the command reads it (the
    // schema refuses any other id for a class, so a second class of a movement never loads).
    await put(store, 'movementClass', [
      { ...base, id: 'mc-g', transactionId: 'g', kind: 'tasse', apartmentId: 'app-a', f24: true },
    ]);
    expect((await waiting()).map((f) => f.transactionId)).toEqual(['g', 'f']);
    await assign(store);
    expect((await waiting()).map((f) => f.transactionId)).toEqual(['g']);
  });

  it('a learnt rule suggests its group and open rate for the next F24 of the account; the undo takes it back (#58)', async () => {
    const store = await f24Store();
    await put(store, 'transaction', [f24('h', '2026-12-16', -100000)]);
    const suggestedOf = async (id: string) => {
      const result = await loadImuF24sToAssign(store);
      return result.status === 'computed'
        ? result.f24s.find((f) => f.transactionId === id)
        : undefined;
    };
    // No rule: nothing suggested.
    expect(await suggestedOf('h')).not.toHaveProperty('suggested');
    expect(await assign(store, { transactionId: 'f', rememberRule: true } as never)).toMatchObject({
      status: 'assigned',
      ruleId: 'imur-f',
    });
    expect((await suggestedOf('h'))?.suggested).toEqual({
      f24Group: 'app-a-app-b',
      year: '2026',
      rateIndex: 2,
    });
    await undoOperation(store, 'a-1', 'p1', clock, ids('u'));
    expect(await suggestedOf('h')).not.toHaveProperty('suggested');
    expect((await classes(store)).find((c) => c.id === 'mc-f')?.deleted).toBe(true);
    const rules = await loadAll(store, 'imuRule', ImuRuleSchema, { includeDeleted: true });
    expect(rules.records.find((r) => r.id === 'imur-f')?.deleted).toBe(true);
  });

  it('a rate whose F24 movement is gone is no longer paid: another F24 goes on it (plan 84, R-G23)', async () => {
    const store = await f24Store();
    await assign(store);
    await put(store, 'transaction', [{ ...f24('f', '2026-06-14', -100000), deleted: true }]);
    const rate = async () => {
      const result = await loadImuRates(store, { year: '2026' });
      return result.status === 'computed' ? result.rates[0] : undefined;
    };
    expect(await rate()).toMatchObject({ rateIndex: 1, status: 'attesa' });
    expect(await assign(store, { transactionId: 'g' }, 'b')).toEqual({
      status: 'assigned',
      operationId: 'b-1',
      classId: 'mc-g',
    });
    expect(await rate()).toMatchObject({ rateIndex: 1, transactionId: 'g' });
  });

  it('F9 b: a personal movement is excluded as «privato»; the undo takes it back', async () => {
    const store = await f24Store();
    const done = await excludeMovement(
      store,
      { transactionId: 'g', reason: 'privato' },
      'p1',
      clock,
      ids('x'),
    );
    expect(done).toMatchObject({ status: 'excluded' });
    const cls = async () =>
      (
        await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })
      ).records.find((c) => c.id === 'mc-g');
    expect(await cls()).toMatchObject({ kind: 'escluso', excludeReason: 'privato' });
    expect(await assign(store, { transactionId: 'g' })).toEqual(refused('not-imu-candidate'));
    await undoOperation(store, 'x-1', 'p1', clock, ids('u'));
    expect(await cls()).toMatchObject({ deleted: true });
  });

  it('an excluded movement is no candidate; an assigned one is not excluded', async () => {
    const store = await f24Store();
    await excludeMovement(store, { transactionId: 'g', reason: 'doppione' }, 'p1', clock, ids('x'));
    expect(await assign(store, { transactionId: 'g' })).toEqual(refused('not-imu-candidate'));
    await assign(store);
    expect(
      await excludeMovement(
        store,
        { transactionId: 'f', reason: 'doppione' },
        'p1',
        clock,
        ids('y'),
      ),
    ).toEqual(refused('already-classified'));
  });

  it('a diverged store is inconsistent-store, nothing written', async () => {
    const store = await f24Store();
    await confirmF24(store, 'app-a', 'g');
    const path = recordPath('movementClass', 'mc-g');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('app-a', 'app-b'));
    const before = await snapshot(store);
    expect(await assign(store)).toEqual(refused('inconsistent-store'));
    expect(await snapshot(store)).toEqual(before);
  });

  it('no run of the reconciliation writes an IMU rate (decision 6)', async () => {
    const store = await f24Store();
    await assign(store);
    await runReconciliation(store, 'p1', clock, ids('r'));
    const withImu = (await classes(store)).filter((c) => c.imu !== undefined);
    expect(withImu.map((c) => c.id)).toEqual(['mc-f']);
    expect(
      (await readJournal(store)).operations
        .filter((o) => o.kind !== 'imu.assign')
        .flatMap((o) => o.changes)
        .some((c) => JSON.stringify(c.after).includes('"imu"')),
    ).toBe(false);
  });

  describe('the learnt rule (plan 3d, task 5; answers of user1 to questions 7 and 8)', () => {
    const rules = async (store: MemoryStore) =>
      (await loadAll(store, 'imuRule', ImuRuleSchema, { includeDeleted: true })).records;
    const remember = (
      store: MemoryStore,
      extra: Partial<typeof rate1> & { transactionId?: string } = {},
      prefix = 'a',
    ) =>
      assignImuF24(
        store,
        { transactionId: 'f', ...rate1, ...extra, rememberRule: true },
        'p1',
        clock,
        ids(prefix),
      );
    const suggestionOf = async (store: MemoryStore, transactionId: string) =>
      (await planOutgoing(store)).proposals.find((p) => p.transactionId === transactionId)
        ?.imuSuggestion;

    it('saves the rule last in the same operation; it suggests, never writes; undone with it', async () => {
      const store = await f24Store();
      expect(await remember(store)).toEqual({
        status: 'assigned',
        operationId: 'a-1',
        classId: 'mc-f',
        ruleId: 'imur-f',
      });
      expect(await rules(store)).toEqual([
        { ...base, id: 'imur-f', accountId: 'acc-app-a', f24Group: 'app-a-app-b' },
      ]);
      const [op] = (await readJournal(store)).operations;
      expect(op?.changes.map((c) => c.path)).toEqual([
        recordPath('movementClass', 'mc-f'),
        recordPath('imuRule', 'imur-f'),
      ]);
      // The second F24 of the account: the group, its year, the lowest open rate.
      expect(await suggestionOf(store, 'g')).toEqual({
        f24Group: 'app-a-app-b',
        year: '2026',
        rateIndex: 2,
      });
      await runReconciliation(store, 'p1', clock, ids('r'));
      expect((await classes(store)).map((c) => c.id)).toEqual(['mc-f']);
      // The same group again: no second rule.
      expect(await remember(store, { transactionId: 'g', rateIndex: 2 }, 'b')).toEqual({
        status: 'assigned',
        operationId: 'b-1',
        classId: 'mc-g',
      });
      expect((await rules(store)).map((r) => r.id)).toEqual(['imur-f']);
      await undoOperation(store, 'b-1', 'p1', clock, ids('u'));
      await undoOperation(store, 'a-1', 'p1', clock, ids('v'));
      expect(await rules(store)).toMatchObject([{ id: 'imur-f', deleted: true }]);
      expect(await suggestionOf(store, 'g')).toBeUndefined();
    });

    it('«solo questa volta» saves none; another group ends the rule the day before', async () => {
      const store = await f24Store();
      expect(await assign(store)).toEqual({
        status: 'assigned',
        operationId: 'a-1',
        classId: 'mc-f',
      });
      expect(await rules(store)).toEqual([]);
      await undoOperation(store, 'a-1', 'p1', clock, ids('u'));
      await remember(store, {}, 'b');
      await put(store, 'imuYear', [
        { ...imuYear('app-a', 'app-a-solo'), id: 'imu-app-a-2027', year: '2027' },
      ]);
      await put(store, 'transaction', [f24('k', '2027-06-14', -50000)]);
      expect(await suggestionOf(store, 'k')).toEqual({
        f24Group: 'app-a-app-b',
      });
      expect(
        await remember(store, { transactionId: 'k', f24Group: 'app-a-solo', year: '2027' }, 'c'),
      ).toMatchObject({ status: 'assigned', ruleId: 'imur-k' });
      expect(await rules(store)).toEqual([
        {
          ...base,
          rev: 2,
          id: 'imur-f',
          accountId: 'acc-app-a',
          f24Group: 'app-a-app-b',
          validTo: '2027-06-13',
        },
        {
          ...base,
          id: 'imur-k',
          accountId: 'acc-app-a',
          f24Group: 'app-a-solo',
          validFrom: '2027-06-14',
        },
      ]);
      // The older F24 still falls under the older rule.
      expect(await suggestionOf(store, 'g')).toMatchObject({ f24Group: 'app-a-app-b' });
      // The first assignment is undone only after the later one that closed its rule.
      await expect(undoOperation(store, 'b-1', 'p1', clock, ids('u'))).rejects.toThrow(
        /depend on it/,
      );
    });

    it('a rule that ended before holds its days: the next one starts on the movement (plan 63)', async () => {
      const store = await f24Store();
      await put(store, 'imuRule', [
        {
          ...base,
          id: 'imur-old',
          accountId: 'acc-app-a',
          f24Group: 'app-c',
          validTo: '2026-01-31',
        },
      ]);
      await remember(store, {}, 'b');
      expect((await rules(store)).find((r) => r.id === 'imur-f')?.validFrom).toBe('2026-06-14');
    });

    it('a rule that starts later ends the new one the day before', async () => {
      const store = await f24Store();
      await put(store, 'imuRule', [
        {
          ...base,
          id: 'imur-later',
          accountId: 'acc-app-a',
          f24Group: 'app-c',
          validFrom: '2026-06-20',
        },
      ]);
      await remember(store, {}, 'b');
      expect((await rules(store)).find((r) => r.id === 'imur-f')).toMatchObject({
        validFrom: '2026-06-14',
        validTo: '2026-06-19',
      });
    });

    it('a rule of another group starting on the movement is rule-conflict-dates, nothing written', async () => {
      const store = await f24Store();
      await put(store, 'imuRule', [
        {
          ...base,
          id: 'imur-old',
          accountId: 'acc-app-a',
          f24Group: 'app-c',
          validFrom: '2026-06-14',
        },
      ]);
      const before = await snapshot(store);
      expect(await remember(store)).toEqual(refused('rule-conflict-dates'));
      expect(await snapshot(store)).toEqual(before);
      // «solo questa volta»: no rule, so no conflict.
      expect(await assign(store)).toMatchObject({ status: 'assigned' });
    });
  });

  describe('the expected under an assignment (answer of user1, 16 Nov 2026, R136 question (a))', () => {
    const aptB = (extra: Partial<SetImuYearInput> = {}): SetImuYearInput => ({
      ...aptA(),
      apartmentId: 'app-b',
      ...extra,
    });
    const blocked = { status: 'refused', reason: 'has-dependents', recordIds: ['mc-f'] };

    it('setImuYear refuses another group or number of rates of a year with an assigned F24', async () => {
      const store = await f24Store();
      await assign(store);
      const before = await snapshot(store);
      expect(await save(store, aptB({ f24Group: 'altro' }))).toEqual(blocked);
      expect(await save(store, aptA({ f24Group: 'altro' }))).toEqual(blocked);
      await put(store, 'imuYear', [{ ...imuYear('app-b'), deleted: true }]);
      const alone = await snapshot(store);
      expect(await save(store, aptA({ rates: [{ index: 1 }] }))).toEqual(blocked);
      expect(await snapshot(store)).toEqual(alone);
      await put(store, 'imuYear', [{ ...imuYear('app-b'), rev: 1 }]);
      expect(await snapshot(store)).toEqual(before);
      // The amounts only: saved; another year or group: not concerned.
      expect(
        await save(store, aptB({ rates: [{ index: 1, expected: cents(40000) }, { index: 2 }] })),
      ).toMatchObject({ status: 'saved' });
      expect(await save(store, aptB({ year: '2027', f24Group: 'altro' }), 'k')).toMatchObject({
        status: 'saved',
      });
    });

    it('undoBlockedBy names the assignments an undo of imu.expected would change', async () => {
      const store = await f24Store();
      // Appartamento B leaves and comes back with amounts: two imu.expected on its year.
      expect(await save(store, aptB({ f24Group: 'solo-app-b' }), 'x')).toMatchObject({
        operationId: 'x-1',
      });
      expect(
        await save(
          store,
          aptB({ rates: [{ index: 1, expected: cents(40000) }, { index: 2 }] }),
          'y',
        ),
      ).toMatchObject({ operationId: 'y-1' });
      const created = await save(store, { ...aptA({ year: '2027', rates: [{ index: 1 }] }) }, 'z');
      expect(created).toMatchObject({ operationId: 'z-1' });
      await assign(store);
      // Back to solo-app-b: the rate of the F24 loses an apartment.
      expect(await undoBlockedBy(store, 'y-1')).toEqual(['mc-f']);
      // Another year: nothing assigned there.
      expect(await undoBlockedBy(store, 'z-1')).toEqual([]);
      await undoOperation(store, 'a-1', 'p1', clock, ids('u'));
      expect(await undoBlockedBy(store, 'y-1')).toEqual([]);
    });
  });

  describe('an apartment joins a group with a rate paid (#56, R-G22)', () => {
    const rated = (apartmentId: string, expected: number, f24Group = 'app-a-app-b') => ({
      ...imuYear(apartmentId, f24Group),
      rates: [{ index: 1, expected }],
    });
    const joinC = (expected = 20000): SetImuYearInput => ({
      apartmentId: 'app-c',
      year: '2026',
      f24Group: 'app-a-app-b',
      rates: [{ index: 1, expected: cents(expected) }],
    });
    async function paidStore(amount = -80000) {
      const store = await f24Store();
      await put(store, 'imuYear', [rated('app-a', 50000), rated('app-b', 30000)]);
      await put(store, 'imuYear', [{ ...imuYear('app-c', 'app-c'), deleted: true }]);
      await put(store, 'transaction', [f24('f', '2026-06-14', amount)]);
      expect(
        await assignImuF24(store, { transactionId: 'f', ...rate1 }, 'p1', later, ids('a')),
      ).toMatchObject({ status: 'assigned' });
      return store;
    }
    const rate = (status: string, expected: number) => ({ status, expected });
    // A later instant for each write: the journal tells what came before what by time.
    let tick = 0;
    const later = () => new Date(Date.UTC(2026, 10, 14, 9, 0, 0, tick++)).toISOString();
    const saveLater = (store: MemoryStore, input: SetImuYearInput, prefix: string) =>
      setImuYear(store, input, 'p1', later, ids(prefix));

    it('says what changes in the rate and in the balance; setImuYear saves with the same', async () => {
      const store = await paidStore();
      const changed = {
        rates: [
          {
            ...rate1,
            paid: 80000,
            before: rate('pagata', 80000),
            after: rate('da-riconciliare', 100000),
          },
        ],
        balance: [{ first: 'app-a', second: 'app-b', before: 30000, after: 0 }],
      };
      const snap = await snapshot(store);
      expect(await imuYearEffects(store, joinC())).toEqual(changed);
      expect(await snapshot(store)).toEqual(snap);
      expect(await saveLater(store, joinC(), 'j')).toEqual({
        status: 'saved',
        operationId: 'j-1',
        imuYearId: 'imu-app-c-2026',
        changed,
      });
    });

    it('an F24 that paid for C too: the rate becomes pagata and C owes', async () => {
      const store = await paidStore(-100000);
      expect(await imuYearEffects(store, joinC())).toEqual({
        rates: [
          {
            ...rate1,
            paid: 100000,
            before: rate('da-riconciliare', 80000),
            after: rate('pagata', 100000),
          },
        ],
        balance: [
          { first: 'app-a', second: 'app-b', before: 0, after: 30000 },
          { first: 'app-a', second: 'app-c', before: 0, after: 20000 },
        ],
      });
    });

    it('the 1% of R135: 80800 against 80000 is pagata before the entry, 80801 is not', async () => {
      const before = async (amount: number) =>
        (await imuYearEffects(await paidStore(-amount), joinC())).rates[0]?.before.status;
      expect(await before(80800)).toBe('pagata');
      expect(await before(80801)).toBe('da-riconciliare');
    });

    it('no F24 on the rate: nothing changed; a changed amount on a rate with its F24 is said', async () => {
      const store = await f24Store();
      await put(store, 'imuYear', [rated('app-a', 50000), rated('app-b', 30000)]);
      expect(await imuYearEffects(store, joinC())).toEqual({ rates: [], balance: [] });
      expect(await save(store, joinC(), 'j')).not.toHaveProperty('changed');
      const paid = await paidStore();
      const more = aptA({ rates: [{ index: 1, expected: cents(60000) }] });
      expect((await imuYearEffects(paid, more)).rates).toEqual([
        {
          ...rate1,
          paid: 80000,
          before: rate('pagata', 80000),
          after: rate('da-riconciliare', 90000),
        },
      ]);
    });

    it('a change setImuYear refuses says nothing: no warning before a refusal', async () => {
      const store = await paidStore();
      const leave = aptA({ f24Group: 'altro', rates: [{ index: 1, expected: cents(60000) }] });
      const twoRates = aptA({
        rates: [{ index: 1, expected: cents(60000) }, { index: 2 }],
      });
      await put(store, 'apartment', [{ ...apartment('app-c'), locatore: 'Altro locatore' }]);
      const unknown = { ...joinC(), apartmentId: 'app-x' };
      for (const input of [leave, twoRates, joinC(), unknown]) {
        expect(await save(store, input, 'r')).toMatchObject({ status: 'refused' });
        expect(await imuYearEffects(store, input)).toEqual({ rates: [], balance: [] });
      }
    });

    it('the undo of the entry is accepted when the F24 was on the rate before (D5 A)', async () => {
      const store = await paidStore();
      expect(await saveLater(store, joinC(), 'j')).toMatchObject({ operationId: 'j-1' });
      expect(await undoBlockedBy(store, 'j-1')).toEqual([]);
      await undoOperation(store, 'j-1', 'p1', later, ids('u'));
      const rates = await loadImuRates(store);
      expect(rates).toMatchObject({
        status: 'computed',
        rates: [{ rateIndex: 1, status: 'pagata', expected: 80000, paid: 80000 }],
      });
    });

    it('refused when the F24 came after the entry', async () => {
      const store = await f24Store();
      await put(store, 'imuYear', [rated('app-a', 50000), rated('app-b', 30000)]);
      await put(store, 'transaction', [f24('f', '2026-06-14', -100000)]);
      expect(await saveLater(store, joinC(), 'j')).toMatchObject({ operationId: 'j-1' });
      expect(
        await assignImuF24(store, { transactionId: 'f', ...rate1 }, 'p1', later, ids('k')),
      ).toMatchObject({ status: 'assigned' });
      expect(await undoBlockedBy(store, 'j-1')).toEqual(['mc-f']);
    });

    it('the undo of a change in the number of rates stays refused with an F24 on the group', async () => {
      const store = await f24Store();
      await put(store, 'imuYear', [{ ...imuYear('app-b'), deleted: true }]);
      expect(await saveLater(store, aptA({ rates: [{ index: 1 }] }), 'n')).toMatchObject({
        operationId: 'n-1',
      });
      expect(
        await assignImuF24(store, { transactionId: 'f', ...rate1 }, 'p1', later, ids('o')),
      ).toMatchObject({ status: 'assigned' });
      expect(await undoBlockedBy(store, 'n-1')).toEqual(['mc-f']);
    });

    it('in the same group, the undo of a change in the number of rates stays refused, even for an F24 put on the rate before (plan Task 6)', async () => {
      const store = await paidStore();
      // Written past setImuYear, which refuses it with an F24 on the rate: the undo must still say no.
      const path = recordPath('imuYear', 'imu-app-a-2026');
      const before = ImuYearSchema.parse(await store.readJson(path));
      const after = {
        ...before,
        rev: before.rev + 1,
        rates: [
          { index: 1, expected: 25000 },
          { index: 2, expected: 25000 },
        ],
      };
      await commitChange(
        store,
        { profileId: 'p1', kind: 'imu.expected', summary: 'x', changes: [{ path, before, after }] },
        later,
        ids('n'),
      );
      expect(await undoBlockedBy(store, 'n-1')).toEqual(['mc-f']);
    });
  });
});
