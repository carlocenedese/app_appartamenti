import { describe, expect, it } from 'vitest';
import {
  MovementClassSchema,
  MovementRuleSchema,
  PaymentSchema,
  cancelAutomaticClass,
  commitChange,
  confirmOutgoing,
  confirmTenantOutgoing,
  dependentsOf,
  excludeMovement,
  loadAccountBalances,
  loadAll,
  loadRentExcesses,
  planIncome,
  planOutgoing,
  previewF24Reassign,
  reassignF24,
  assignImuF24,
  readJournal,
  recordPath,
  recordSchemas,
  runOutgoing,
  ruleClassesOf,
  runReconciliation,
  undoBlockedBy,
  undoDependents,
  undoOperation,
} from '../src/index';
import type { OutgoingKind, RecordKind } from '../src/index';
import type { YearMonth } from '../src/period';
import { addDays } from '../src/period';
import type { ISODate } from '../src/period';
import { cents } from '../src/money';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Synthetic records only: the own accounts and the invented supplier of fixtures/README.md.
const APT_A = 'IT85X0542811101000000000301';
const APT_C = 'IT52A9999999999000000000001';
const SUPPLIER = 'IT04X0542811101000000000401';
const TENANT = 'IT09X0542811101000000000311';
const base = { v: 1, rev: 1 };
const apartment = (id: string) => ({
  ...base,
  id,
  name: id,
  locatore: 'Locatore fittizio',
  posti: 2,
  annualitaStart: { month: 1, day: 1 },
});
const account = (id: string, iban: string) => ({
  ...base,
  id: `acc-${id}`,
  apartmentId: id,
  label: 'Conto',
  bankProfileId: 'bp',
  iban,
});
const tx = (
  id: string,
  date: string,
  amount: number,
  counterparty?: { name?: string; iban?: string },
  where = 'app-a',
) => ({
  ...base,
  id,
  apartmentId: where,
  accountId: `acc-${where}`,
  date,
  amount,
  description: 'ADDEBITO FORNITORE INVENTATO',
  statementHash: 's',
  ...(counterparty === undefined ? {} : { counterparty }),
});
const supplier = { name: 'Fornitore Inventato', iban: SUPPLIER };
const addDaysText = (date: string, days: number): string => addDays(date as ISODate, days);

async function put(
  store: MemoryStore,
  kind: RecordKind,
  records: ({ id: string } & Record<string, unknown>)[],
) {
  for (const r of records) {
    await store.writeJsonAtomic(recordPath(kind, r.id), recordSchemas[kind].parse(r));
  }
}
async function storeWith(...transactions: ReturnType<typeof tx>[]) {
  const store = new MemoryStore();
  await put(store, 'apartment', [apartment('app-a'), apartment('app-c')]);
  await put(store, 'account', [account('app-a', APT_A), account('app-c', APT_C)]);
  await put(store, 'transaction', transactions);
  return store;
}

const runRaw = (store: MemoryStore, prefix = 'r', dryRun = false) =>
  runOutgoing(store, 'p1', clock, ids(prefix), { dryRun });
async function run(store: MemoryStore, prefix = 'r', dryRun = false) {
  const result = await runRaw(store, prefix, dryRun);
  if (result.status !== 'reconciled') throw new Error('refused');
  return result;
}
const confirm = (
  store: MemoryStore,
  proposalId: string,
  kind: OutgoingKind = 'altro',
  extra: { apartmentId?: string; rememberRule?: boolean; f24?: boolean } = {},
  prefix = 'c',
) =>
  confirmOutgoing(
    store,
    { proposalId, kind, apartmentId: 'app-a', rememberRule: true, ...extra },
    'p1',
    clock,
    ids(prefix),
  );
const classes = async (store: MemoryStore) =>
  (await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })).records;
const rules = async (store: MemoryStore) =>
  (await loadAll(store, 'movementRule', MovementRuleSchema, { includeDeleted: true })).records;
/** A store the journal no longer explains: a class edited by hand after its confirmation. */
async function diverge(store: MemoryStore, transactionId: string) {
  await confirm(store, `p-uscita-${transactionId}`, 'altro', { rememberRule: false }, 'd');
  const path = recordPath('movementClass', `mc-${transactionId}`);
  store.putRaw(path, (store.getRaw(path) ?? '').replace('altro', 'tasse'));
}
/** No name, IBAN, description or amount in what a run or a confirmation says (R107). */
function expectNoPersonalData(value: unknown) {
  const text = JSON.stringify(value);
  for (const word of ['Fornitore', 'FORNITORE', SUPPLIER, '0401', '4000', '4200', '40,00']) {
    expect(text).not.toContain(word);
  }
}

describe('runOutgoing and confirmOutgoing (plan 3c, task 6, question 1)', () => {
  it('confirmed once with its rule, the next year automatic; on another account a proposal', async () => {
    const store = await storeWith(tx('x', '2027-02-10', -4000, supplier));
    const empty = await snapshot(store);
    const first = await run(store);
    expect(first).toEqual({
      status: 'reconciled',
      written: 0,
      classified: [],
      proposals: [
        {
          id: 'p-uscita-x',
          transactionId: 'x',
          step: 'uscita',
          reason: 'new-counterparty',
          canRemember: true,
        },
      ],
      missingDocument: [],
    });
    expect(await snapshot(store)).toEqual(empty);

    const confirmed = await confirm(store, 'p-uscita-x');
    expect(confirmed).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      classId: 'mc-x',
      ruleId: 'rule-x',
    });
    expectNoPersonalData(confirmed);
    expect(await classes(store)).toEqual([
      { ...base, id: 'mc-x', transactionId: 'x', kind: 'altro', apartmentId: 'app-a' },
    ]);
    expect(await rules(store)).toEqual([
      {
        ...base,
        id: 'rule-x',
        direction: 'out',
        accountId: 'acc-app-a',
        key: `iban:${SUPPLIER}`,
        kind: 'altro',
        apartmentId: 'app-a',
      },
    ]);
    const [op] = (await readJournal(store)).operations;
    expect(op).toMatchObject({
      kind: 'outgoing.confirm',
      summary: "Classificata un'uscita di € 40,00 del 2027-02-10 come Altro per app-a.",
    });
    // The rule last: an interrupted confirmation never leaves a rule without its class.
    expect(op?.changes.map((c) => c.path)).toEqual([
      recordPath('movementClass', 'mc-x'),
      recordPath('movementRule', 'rule-x'),
    ]);

    await put(store, 'transaction', [
      tx('y', '2028-02-10', -4200, supplier),
      tx('z', '2028-02-10', -4200, supplier, 'app-c'),
    ]);
    const second = await run(store);
    expect(second).toEqual({
      status: 'reconciled',
      written: 1,
      classified: ['y'],
      proposals: [
        {
          id: 'p-uscita-z',
          transactionId: 'z',
          step: 'uscita',
          reason: 'new-counterparty',
          canRemember: true,
        },
      ],
      missingDocument: [],
      operationId: 'r-1',
    });
    expectNoPersonalData(second);
    expect((await classes(store)).find((c) => c.id === 'mc-y')).toEqual({
      ...base,
      id: 'mc-y',
      transactionId: 'y',
      kind: 'altro',
      apartmentId: 'app-a',
      ruleId: 'rule-x',
    });
    const ops = (await readJournal(store)).operations;
    expect(ops.find((o) => o.id === 'r-1')).toMatchObject({
      kind: 'outgoing.reconcile',
      apartmentId: 'app-a',
      summary: 'Classificate le uscite: 1 automatica, 1 da rivedere.',
    });
    // A classification by hand says its amount and day (R-G19), never a name, IBAN or the bank's words.
    expectNoPersonalData(ops.filter((o) => o.kind !== 'outgoing.confirm').map((o) => o.summary));
    const said = JSON.stringify(ops.map((o) => o.summary));
    for (const word of ['Fornitore', 'FORNITORE', SUPPLIER, '0401'])
      expect(said).not.toContain(word);

    const once = await snapshot(store);
    expect(await run(store, 's')).not.toHaveProperty('operationId');
    expect(await snapshot(store)).toEqual(once);
  });

  it('a dry run writes nothing and says what the run writes', async () => {
    const store = await storeWith(tx('x', '2027-02-10', -4000, supplier));
    await confirm(store, 'p-uscita-x');
    await put(store, 'transaction', [tx('y', '2028-02-10', -4200, supplier)]);
    const before = await snapshot(store);
    const dry = await run(store, 'd', true);
    expect(await snapshot(store)).toEqual(before);
    const real = await run(store);
    expect({ ...dry, operationId: 'r-1' }).toEqual(real);
  });

  it('«solo questa volta» saves no rule; no counterparty never saves one (review focus 4)', async () => {
    const store = await storeWith(
      tx('x', '2027-02-10', -4000, supplier),
      tx('none', '2027-02-11', -4000),
      tx('blank', '2027-02-12', -4000, { name: '   ', iban: ' ' }),
    );
    expect((await run(store)).proposals.map((p) => [p.id, p.reason])).toEqual([
      ['p-uscita-blank', 'no-counterparty'],
      ['p-uscita-none', 'no-counterparty'],
      ['p-uscita-x', 'new-counterparty'],
    ]);
    expect(await confirm(store, 'p-uscita-x', 'altro', { rememberRule: false })).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      classId: 'mc-x',
    });
    expect(await confirm(store, 'p-uscita-none', 'utenze', {}, 'n')).toEqual({
      status: 'confirmed',
      operationId: 'n-1',
      classId: 'mc-none',
    });
    expect(await confirm(store, 'p-uscita-blank', 'utenze', {}, 'b')).toEqual({
      status: 'confirmed',
      operationId: 'b-1',
      classId: 'mc-blank',
    });
    expect(await rules(store)).toEqual([]);
    await put(store, 'transaction', [tx('y', '2028-02-10', -4200, supplier)]);
    expect((await run(store)).proposals.map((p) => p.id)).toEqual(['p-uscita-y']);
  });

  it('an undone movement confirmed with another category closes the old rule (user1, 6-bis)', async () => {
    const store = await storeWith(
      tx('x', '2027-02-10', -4000, supplier),
      tx('w', '2027-03-10', -4000, supplier),
    );
    await confirm(store, 'p-uscita-x', 'altro');
    // The rule of x classifies w; cancelled by itself, w is confirmed with another category.
    expect(await run(store, 'a')).toMatchObject({ written: 1, classified: ['w'] });
    await cancelAutomaticClass(store, 'w', 'p1', clock, ids('k'));
    expect(await confirm(store, 'p-uscita-w', 'utenze', {}, 'h')).toEqual({
      status: 'confirmed',
      operationId: 'h-1',
      classId: 'mc-w',
      ruleId: 'rule-w',
    });
    const saved = await rules(store);
    expect(saved.find((r) => r.id === 'rule-x')).toMatchObject({ rev: 2, validTo: '2027-03-09' });
    expect(saved.find((r) => r.id === 'rule-w')).toMatchObject({
      kind: 'utenze',
      validFrom: '2027-03-10',
    });
    // From then on the newer rule holds alone.
    await put(store, 'transaction', [tx('y', '2028-02-10', -4200, supplier)]);
    expect(await run(store)).toMatchObject({ written: 1, classified: ['y'] });
    expect((await classes(store)).find((c) => c.id === 'mc-y')).toMatchObject({
      kind: 'utenze',
      ruleId: 'rule-w',
    });
  });

  describe('a rule-conflict confirmed (user1, 15 Nov 2026, task 6-bis)', () => {
    const rule = (id: string, kind: OutgoingKind, extra: Record<string, unknown> = {}) => ({
      ...base,
      id,
      direction: 'out',
      accountId: 'acc-app-a',
      key: `iban:${SUPPLIER}`,
      kind,
      apartmentId: 'app-a',
      ...extra,
    });
    async function conflicted(date = '2028-02-10', extra: Record<string, unknown> = {}) {
      const store = await storeWith(tx('y', date, -4200, supplier));
      await put(store, 'movementRule', [rule('rule-a', 'altro'), rule('rule-b', 'utenze', extra)]);
      expect(await run(store, 'q')).toMatchObject({
        written: 0,
        proposals: [{ id: 'p-uscita-y', reason: 'rule-conflict' }],
      });
      return store;
    }

    it('with rememberRule: the old rules in conflict close the day before, the next run is automatic', async () => {
      const store = await conflicted();
      expect(await confirm(store, 'p-uscita-y', 'condominio')).toEqual({
        status: 'confirmed',
        operationId: 'c-1',
        classId: 'mc-y',
        ruleId: 'rule-y',
      });
      expect((await rules(store)).map((r) => [r.id, r.rev, r.validFrom, r.validTo])).toEqual([
        ['rule-a', 2, undefined, '2028-02-09'],
        ['rule-b', 2, undefined, '2028-02-09'],
        ['rule-y', 1, '2028-02-10', undefined],
      ]);
      const [op] = (await readJournal(store)).operations;
      // The class first, the closed rules, the new rule last.
      expect(op?.changes.map((c) => c.path)).toEqual([
        recordPath('movementClass', 'mc-y'),
        recordPath('movementRule', 'rule-a'),
        recordPath('movementRule', 'rule-b'),
        recordPath('movementRule', 'rule-y'),
      ]);
      await put(store, 'transaction', [tx('z', '2028-03-10', -4200, supplier)]);
      expect(await run(store)).toMatchObject({ written: 1, classified: ['z'], proposals: [] });
      expect((await classes(store)).find((c) => c.id === 'mc-z')).toMatchObject({
        kind: 'condominio',
        ruleId: 'rule-y',
      });
      // An older movement imported later: the old rules still hold for it (still a conflict).
      await put(store, 'transaction', [tx('old', '2028-01-10', -4200, supplier)]);
      expect((await run(store, 's')).proposals).toEqual([
        {
          id: 'p-uscita-old',
          transactionId: 'old',
          step: 'uscita',
          reason: 'rule-conflict',
          canRemember: true,
        },
      ]);
      const once = await snapshot(store);
      await run(store, 't');
      expect(await snapshot(store)).toEqual(once);
    });

    it('a rule with the same category and apartment stays as it is', async () => {
      const store = await conflicted();
      await confirm(store, 'p-uscita-y', 'utenze');
      expect((await rules(store)).map((r) => [r.id, r.rev, r.validTo])).toEqual([
        ['rule-a', 2, '2028-02-09'],
        ['rule-b', 1, undefined],
        ['rule-y', 1, undefined],
      ]);
    });

    it('undone, the old rules open again and the conflict is back', async () => {
      const store = await conflicted();
      await confirm(store, 'p-uscita-y', 'condominio');
      await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
      const after = await rules(store);
      expect(after.map((r) => [r.id, r.deleted === true, r.validTo])).toEqual([
        ['rule-a', false, undefined],
        ['rule-b', false, undefined],
        ['rule-y', true, undefined],
      ]);
      expect((await run(store)).proposals.map((p) => [p.id, p.reason])).toEqual([
        ['p-uscita-y', 'rule-conflict'],
      ]);
    });

    it('without rememberRule nothing changes but the class', async () => {
      const store = await conflicted();
      expect(await confirm(store, 'p-uscita-y', 'condominio', { rememberRule: false })).toEqual({
        status: 'confirmed',
        operationId: 'c-1',
        classId: 'mc-y',
      });
      expect((await rules(store)).map((r) => [r.id, r.rev, r.validTo])).toEqual([
        ['rule-a', 1, undefined],
        ['rule-b', 1, undefined],
      ]);
      await put(store, 'transaction', [tx('z', '2028-03-10', -4200, supplier)]);
      expect((await run(store)).proposals.map((p) => p.reason)).toEqual(['rule-conflict']);
    });

    it('a movement on or before the validFrom of an old rule: rule-conflict-dates, nothing written', async () => {
      const store = await conflicted('2028-02-10', { validFrom: '2028-02-10' });
      const before = await snapshot(store);
      expect(await confirm(store, 'p-uscita-y', 'condominio')).toEqual({
        status: 'refused',
        reason: 'rule-conflict-dates',
      });
      expect(await snapshot(store)).toEqual(before);
      // «Solo questa volta» closes nothing, so it is never refused for the dates.
      expect(
        await confirm(store, 'p-uscita-y', 'condominio', { rememberRule: false }),
      ).toMatchObject({ status: 'confirmed' });

      // The day after the validFrom: the old rule closes on its validFrom.
      const next = await conflicted('2028-02-11', { validFrom: '2028-02-10' });
      expect(await confirm(next, 'p-uscita-y', 'condominio')).toMatchObject({
        status: 'confirmed',
        ruleId: 'rule-y',
      });
      expect((await rules(next)).find((r) => r.id === 'rule-b')).toMatchObject({
        validFrom: '2028-02-10',
        validTo: '2028-02-10',
      });
    });

    it('an older movement confirmed later: its rule ends the day before the next rule (user1, 15 Nov 2026)', async () => {
      const store = await conflicted();
      await confirm(store, 'p-uscita-y', 'condominio');
      await put(store, 'transaction', [tx('old', '2028-01-10', -4200, supplier)]);
      const dates = async () =>
        (await rules(store))
          .filter((r) => r.deleted !== true)
          .map((r) => [r.id, r.validFrom, r.validTo]);
      const before = await dates();
      expect(await confirm(store, 'p-uscita-old', 'tasse', {}, 'o')).toEqual({
        status: 'confirmed',
        operationId: 'o-1',
        classId: 'mc-old',
        ruleId: 'rule-old',
      });
      expect((await rules(store)).map((r) => [r.id, r.validFrom, r.validTo])).toEqual([
        ['rule-a', undefined, '2028-01-09'],
        ['rule-b', undefined, '2028-01-09'],
        ['rule-old', '2028-01-10', '2028-02-09'],
        ['rule-y', '2028-02-10', undefined],
      ]);
      await put(store, 'transaction', [
        tx('jan', '2028-01-20', -4200, supplier),
        tx('feb', '2028-02-10', -4200, supplier),
      ]);
      const next = await run(store, 's');
      expect(next).toMatchObject({ written: 2, classified: ['feb', 'jan'], proposals: [] });
      const byTx = new Map((await classes(store)).map((c) => [c.transactionId, c.ruleId]));
      expect([byTx.get('jan'), byTx.get('feb')]).toEqual(['rule-old', 'rule-y']);
      // Undone (the run first), everything is as before the confirmation.
      await undoOperation(store, 's-1', 'p1', clock, ids('u'));
      await undoOperation(store, 'o-1', 'p1', clock, ids('v'));
      expect(await dates()).toEqual(before);
      expect(before.map(([id]) => id)).toEqual(['rule-a', 'rule-b', 'rule-y']);
    });

    it.each([
      ['2027-03-01', '2027-02-28'],
      ['2028-01-01', '2027-12-31'],
    ])('closes on a month or year boundary: from %s the old rules end on %s', async (date, end) => {
      const store = await conflicted(date);
      await confirm(store, 'p-uscita-y', 'condominio');
      expect((await rules(store)).map((r) => [r.id, r.validFrom, r.validTo])).toEqual([
        ['rule-a', undefined, end],
        ['rule-b', undefined, end],
        ['rule-y', date, undefined],
      ]);
      // An older movement with no conflict: its new rule ends the day before the next one.
      const fresh = await storeWith(tx('old', addDaysText(date, -20), -4200, supplier));
      await put(fresh, 'movementRule', [rule('rule-n', 'altro', { validFrom: date })]);
      expect(await confirm(fresh, 'p-uscita-old', 'utenze')).toMatchObject({ ruleId: 'rule-old' });
      expect((await rules(fresh)).find((r) => r.id === 'rule-old')).toMatchObject({
        validFrom: addDaysText(date, -20),
        validTo: end,
      });
    });

    it('a rule that ended before holds its days: the next one starts on the movement (plan 63)', async () => {
      const store = await storeWith(tx('n', '2028-03-10', -4200, supplier));
      await put(store, 'movementRule', [rule('rule-a', 'altro', { validTo: '2028-02-09' })]);
      await confirm(store, 'p-uscita-n', 'utenze');
      expect((await rules(store)).find((r) => r.id === 'rule-n')).toMatchObject({
        validFrom: '2028-03-10',
      });
    });

    it('older movement imported later: a rule valid from after its date does not count', async () => {
      const store = await storeWith(tx('old', '2028-01-10', -4200, supplier));
      await put(store, 'movementRule', [
        rule('rule-a', 'altro', { validTo: '2028-02-09' }),
        rule('rule-y', 'condominio', { validFrom: '2028-02-10' }),
      ]);
      expect(await run(store)).toMatchObject({ written: 1, classified: ['old'], proposals: [] });
      expect((await classes(store)).find((c) => c.id === 'mc-old')).toMatchObject({
        kind: 'altro',
        ruleId: 'rule-a',
      });
    });
  });

  it('refuses a changed state, an unknown apartment and a diverged store, writing nothing', async () => {
    const store = await storeWith(
      tx('x', '2027-02-10', -4000, supplier),
      tx('e', '2027-02-11', -4000, supplier),
    );
    expect(await run(store)).toMatchObject({
      proposals: [{ id: 'p-uscita-e' }, { id: 'p-uscita-x' }],
    });
    // Excluded after the proposal (review focus 2).
    await excludeMovement(store, { transactionId: 'e', reason: 'doppione' }, 'p1', clock, ids('x'));
    const before = await snapshot(store);
    expect(await confirm(store, 'p-uscita-e')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await confirm(store, 'p-uscita-nessuno')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await confirm(store, 'p-uscita-x', 'altro', { apartmentId: 'nessuno' })).toEqual({
      status: 'refused',
      reason: 'unknown-apartment',
    });
    expect(await snapshot(store)).toEqual(before);
    // Classified since: the proposal is gone.
    await confirm(store, 'p-uscita-x');
    expect(await confirm(store, 'p-uscita-x', 'utenze', {}, 'again')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });

    const diverged = await storeWith(
      tx('x', '2027-02-10', -4000, supplier),
      tx('v', '2027-02-11', -4000, supplier),
    );
    await diverge(diverged, 'v');
    const broken = await snapshot(diverged);
    const refused = { status: 'refused', reason: 'inconsistent-store' };
    expect(await runRaw(diverged)).toEqual(refused);
    expect(await confirm(diverged, 'p-uscita-x')).toEqual(refused);
    expect(await cancelAutomaticClass(diverged, 'v', 'p1', clock, ids('k'))).toEqual(refused);
    expect(await snapshot(diverged)).toEqual(broken);
  });

  it('a class utenze without its bill is missingDocument and changes no other record (question 8)', async () => {
    const store = await storeWith(tx('x', '2027-02-10', -4000, supplier));
    const files = async () => (await snapshot(store)).map((s) => s.split('\n')[0] ?? '');
    const before = await files();
    await confirm(store, 'p-uscita-x', 'utenze');
    const added = (await files()).filter((f) => !before.includes(f));
    expect(added.filter((f) => !f.startsWith('_app/journal/'))).toEqual([
      '_app/dati/movementClass/mc-x.json',
      '_app/dati/movementRule/rule-x.json',
    ]);
    expect((await run(store)).missingDocument).toEqual(['x']);
  });

  it('a mortgage instalment needs no document and its rule classifies the next one (R590)', async () => {
    const store = await storeWith(tx('x', '2027-02-10', -60000, supplier));
    await confirm(store, 'p-uscita-x', 'mutuo');
    expect((await run(store)).missingDocument).toEqual([]);
    await put(store, 'transaction', [tx('y', '2027-03-10', -60000, supplier)]);
    expect(await run(store)).toMatchObject({ written: 1, missingDocument: [] });
    expect((await classes(store)).map((c) => [c.id, c.kind, c.ruleId])).toEqual([
      ['mc-x', 'mutuo', undefined],
      ['mc-y', 'mutuo', 'rule-x'],
    ]);
  });
});

describe('cancelAutomaticClass and the undo chain (plan 3c, task 6, review focus 5)', () => {
  async function classified() {
    const store = await storeWith(tx('x', '2027-02-10', -4000, supplier));
    await confirm(store, 'p-uscita-x');
    await put(store, 'transaction', [tx('y', '2028-02-10', -4200, supplier)]);
    expect(await run(store)).toMatchObject({ written: 1, operationId: 'r-1' });
    return store;
  }

  it('a tax payment on the movement blocks the cancel (plan 10)', async () => {
    const store = await classified();
    await put(store, 'taxPayment', [
      {
        ...base,
        id: 'taxp-y',
        transactionId: 'y',
        parts: [{ voce: 'registro', year: '2028', amount: 4200 }],
      },
    ]);
    const before = await snapshot(store);
    expect(await cancelAutomaticClass(store, 'y', 'p1', clock, ids('k'))).toEqual({
      status: 'refused',
      reason: 'has-dependents',
      recordIds: ['taxp-y'],
    });
    expect(await snapshot(store)).toEqual(before);
  });

  it('cancelled by itself: undone, never automatic again; refusals', async () => {
    const store = await classified();
    expect(await cancelAutomaticClass(store, 'y', 'p1', clock, ids('k'))).toEqual({
      status: 'cancelled',
      operationId: 'k-1',
    });
    expect((await readJournal(store)).operations.find((o) => o.id === 'k-1')).toMatchObject({
      kind: 'outgoing.cancel-auto',
      summary: 'Annullata una classificazione automatica.',
    });
    const proposals = (await run(store, 's')).proposals;
    expect(proposals).toEqual([
      { id: 'p-uscita-y', transactionId: 'y', step: 'uscita', reason: 'undone', canRemember: true },
    ]);
    expect(await cancelAutomaticClass(store, 'y', 'p1', clock, ids('k2'))).toEqual({
      status: 'refused',
      reason: 'unknown-class',
    });
    expect(await cancelAutomaticClass(store, 'nessuno', 'p1', clock, ids('k2'))).toEqual({
      status: 'refused',
      reason: 'unknown-class',
    });
    // Confirmed by hand: not automatic.
    expect(await cancelAutomaticClass(store, 'x', 'p1', clock, ids('k2'))).toEqual({
      status: 'refused',
      reason: 'not-automatic',
    });
    // Confirmed by hand from the undone proposal: fine, and no second rule is needed.
    expect(await confirm(store, 'p-uscita-y', 'altro', { rememberRule: false }, 'h')).toMatchObject(
      {
        status: 'confirmed',
      },
    );
  });

  it('cancel-auto undone: the class is live again and not undone', async () => {
    const store = await classified();
    await cancelAutomaticClass(store, 'y', 'p1', clock, ids('k'));
    await undoOperation(store, 'k-1', 'p1', clock, ids('u'));
    expect((await classes(store)).find((c) => c.id === 'mc-y')).toMatchObject({
      ruleId: 'rule-x',
    });
    expect((await classes(store)).find((c) => c.id === 'mc-y')).not.toHaveProperty('deleted');
    expect(await run(store, 's')).toMatchObject({ written: 0, proposals: [] });
    // As R121: the latest change is an undo, so it is no longer automatic for cancel-auto.
    expect(await cancelAutomaticClass(store, 'y', 'p1', clock, ids('k2'))).toEqual({
      status: 'refused',
      reason: 'not-automatic',
    });
  });

  it('the whole run undone: automatic again at the next run', async () => {
    const store = await classified();
    await undoOperation(store, 'r-1', 'p1', clock, ids('u'));
    expect(await run(store, 's')).toMatchObject({ written: 1, classified: ['y'], proposals: [] });
  });

  it('a confirmation undone takes its rule away as well', async () => {
    const store = await storeWith(tx('x', '2027-02-10', -4000, supplier));
    await confirm(store, 'p-uscita-x');
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect((await rules(store)).map((r) => [r.id, r.deleted])).toEqual([['rule-x', true]]);
    await put(store, 'transaction', [tx('y', '2028-02-10', -4200, supplier)]);
    expect((await run(store)).proposals.map((p) => [p.id, p.reason])).toEqual([
      ['p-uscita-x', 'new-counterparty'],
      ['p-uscita-y', 'new-counterparty'],
    ]);
  });
});

describe('incoming movements without a payer (plan 3c, task 6, question 2)', () => {
  async function refunds() {
    const store = await storeWith(
      tx('r1', '2027-02-10', 1230, supplier, 'app-c'),
      tx('rent', '2027-02-05', 50000, { name: 'Inquilino Inventato', iban: TENANT }, 'app-c'),
      tx('n1', '2027-02-11', 700, { name: 'Genitore Inventato' }, 'app-c'),
    );
    await put(store, 'tenant', [{ ...base, id: 't-mario', name: 'Mario Inventato' }]);
    await put(store, 'payer', [
      {
        ...base,
        id: 'pr-mario',
        key: `iban:${TENANT}`,
        tenantId: 't-mario',
        validFrom: '2027-01-01',
        source: 'confirmed',
      },
    ]);
    return store;
  }
  const reconcile = (store: MemoryStore, prefix = 'r') =>
    runReconciliation(store, 'p1', clock, ids(prefix));

  it('confirmed from the «chi» of the income, the next refund is automatic and no «chi»', async () => {
    const store = await refunds();
    const first = await reconcile(store);
    if (first.status !== 'reconciled') throw new Error('refused');
    expect(first.income.proposals.map((p) => [p.id, p.reason])).toContainEqual([
      'p-chi-r1',
      'new-payer',
    ]);
    expect(first.outgoing).toMatchObject({ written: 0, proposals: [] });

    expect(await confirm(store, 'p-cosa-rent', 'altro', { apartmentId: 'app-c' })).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await confirm(store, 'p-chi-r1', 'utenze', { apartmentId: 'app-c' })).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      classId: 'mc-r1',
      ruleId: 'rule-r1',
    });
    expect((await rules(store))[0]).toMatchObject({
      direction: 'in',
      accountId: 'acc-app-c',
      key: `iban:${SUPPLIER}`,
      kind: 'utenze',
      apartmentId: 'app-c',
    });

    await put(store, 'transaction', [tx('r2', '2027-03-10', 810, supplier, 'app-c')]);
    const second = await reconcile(store, 's');
    if (second.status !== 'reconciled') throw new Error('refused');
    expect(second.outgoing).toMatchObject({ written: 1, classified: ['r2'] });
    const ids2 = second.income.proposals.map((p) => p.transactionId);
    expect(ids2).not.toContain('r2');
    expect(ids2).not.toContain('r1');
    expect((await classes(store)).find((c) => c.id === 'mc-r2')).toMatchObject({
      kind: 'utenze',
      apartmentId: 'app-c',
      ruleId: 'rule-r1',
    });
    // The rent of the tenant is never classified.
    expect((await classes(store)).map((c) => c.transactionId)).not.toContain('rent');
    expectNoPersonalData(second.outgoing);
  });

  it('a «chi» with a name only: classified when confirmed, no rule, the next one asked (R517)', async () => {
    const store = await refunds();
    const first = await reconcile(store);
    if (first.status !== 'reconciled') throw new Error('refused');
    expect(first.outgoing.refunds).toContainEqual({
      id: 'p-chi-n1',
      transactionId: 'n1',
      step: 'uscita',
      reason: 'new-counterparty',
    });
    expect(await confirm(store, 'p-chi-n1', 'altro', { apartmentId: 'app-c' }, 'k')).toEqual({
      status: 'confirmed',
      operationId: 'k-1',
      classId: 'mc-n1',
    });
    expect(await rules(store)).toEqual([]);
    await put(store, 'transaction', [
      tx('n2', '2027-03-11', 700, { name: 'Genitore Inventato' }, 'app-c'),
    ]);
    const second = await reconcile(store, 's');
    if (second.status !== 'reconciled') throw new Error('refused');
    expect(second.outgoing.classified).not.toContain('n2');
    expect(second.outgoing.refunds?.map((p) => p.id)).toContain('p-chi-n2');
    expectNoPersonalData(second.outgoing);
  });

  it('the «chi» changed since (a payer saved with that key): unknown-proposal', async () => {
    const store = await refunds();
    await put(store, 'payer', [
      {
        ...base,
        id: 'pr-fornitore',
        key: `iban:${SUPPLIER}`,
        tenantId: 't-mario',
        validFrom: '2027-01-01',
        source: 'manual',
      },
    ]);
    expect(await confirm(store, 'p-chi-r1', 'utenze', { apartmentId: 'app-c' })).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
  });

  it('an incoming movement is never an F24: f24-not-outgoing, nothing written (R129)', async () => {
    const store = await refunds();
    await reconcile(store);
    const before = await snapshot(store);
    expect(await confirm(store, 'p-chi-r1', 'tasse', { apartmentId: 'app-c', f24: true })).toEqual({
      status: 'refused',
      reason: 'f24-not-outgoing',
    });
    expect(await snapshot(store)).toEqual(before);
  });
});

describe('F24 (plan 3c, task 7, decision 5, question 5)', () => {
  // An invented description: the real text of an F24 at the bank is not verified yet (R129).
  const profile = (f24Pattern?: string) => ({
    ...base,
    id: 'bp',
    bank: 'Banca inventata',
    validFrom: '2020-01-01',
    container: 'csv',
    header: { allOf: ['Data'] },
    columns: { date: 'Data', description: ['Descrizione'], amount: 'Importo' },
    dateFormat: 'DD/MM/YYYY',
    ...(f24Pattern === undefined ? {} : { f24Pattern }),
  });
  async function f24Store(f24Pattern?: string) {
    const store = await storeWith({
      ...tx('f', '2028-02-10', -6700, supplier),
      description: 'PAGAMENTO F24 DELEGA 0001',
    });
    await put(store, 'apartment', [apartment('app-b')]);
    await put(store, 'bankProfile', [profile(f24Pattern)]);
    return store;
  }
  const f24 = (store: MemoryStore, proposalId: string, kind: OutgoingKind, isF24: boolean) =>
    confirmOutgoing(
      store,
      { proposalId, kind, apartmentId: 'app-b', rememberRule: true, f24: isF24 },
      'p1',
      clock,
      ids('c'),
    );

  it('a p-f24- proposal, even with a valid rule: the run writes nothing', async () => {
    const store = await f24Store('^PAGAMENTO F24\\b');
    await put(store, 'movementRule', [
      {
        ...base,
        id: 'rule-old',
        direction: 'out',
        accountId: 'acc-app-a',
        key: `iban:${SUPPLIER}`,
        kind: 'tasse',
        apartmentId: 'app-a',
      },
    ]);
    const before = await snapshot(store);
    expect(await run(store)).toEqual({
      status: 'reconciled',
      written: 0,
      classified: [],
      proposals: [
        {
          id: 'p-f24-f',
          transactionId: 'f',
          step: 'f24',
          reason: 'f24',
          suggestedKind: 'tasse',
          canRemember: true,
        },
      ],
      missingDocument: [],
    });
    expect(await snapshot(store)).toEqual(before);
  });

  it('confirmed tasse for Appartamento B on the account of Appartamento A: f24 true, no rule', async () => {
    const store = await f24Store('^PAGAMENTO F24\\b');
    const confirmed = await f24(store, 'p-f24-f', 'tasse', true);
    expect(confirmed).toEqual({ status: 'confirmed', operationId: 'c-1', classId: 'mc-f' });
    expectNoPersonalData(confirmed);
    expect(await classes(store)).toEqual([
      {
        ...base,
        id: 'mc-f',
        transactionId: 'f',
        kind: 'tasse',
        apartmentId: 'app-b',
        f24: true,
      },
    ]);
    expect(await rules(store)).toEqual([]);
    expect((await run(store)).proposals).toEqual([]);
  });

  it('f24 with another category is f24-not-tasse, nothing written', async () => {
    const store = await f24Store('^PAGAMENTO F24\\b');
    const before = await snapshot(store);
    expect(await f24(store, 'p-f24-f', 'altro', true)).toEqual({
      status: 'refused',
      reason: 'f24-not-tasse',
    });
    expect(await snapshot(store)).toEqual(before);
  });

  it('a p-uscita- confirmed by hand as F24 is one; a p-f24- confirmed with f24 false is not', async () => {
    const plain = await f24Store();
    expect((await run(plain)).proposals.map((p) => p.id)).toEqual(['p-uscita-f']);
    expect(await f24(plain, 'p-uscita-f', 'tasse', true)).toMatchObject({ status: 'confirmed' });
    expect(await classes(plain)).toMatchObject([{ id: 'mc-f', kind: 'tasse', f24: true }]);
    expect(await rules(plain)).toEqual([]);

    // A wrong pattern: an ordinary outgoing, with its rule.
    const wrong = await f24Store('^PAGAMENTO F24\\b');
    expect(await f24(wrong, 'p-f24-f', 'altro', false)).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      classId: 'mc-f',
      ruleId: 'rule-f',
    });
    const [cls] = await classes(wrong);
    expect(cls).toMatchObject({ kind: 'altro', apartmentId: 'app-b' });
    expect(cls).not.toHaveProperty('f24');
  });

  it('an F24 confirmed for its own apartment is no item to clear; the undo makes it a proposal again (#46)', async () => {
    const store = await f24Store('^PAGAMENTO F24\\b');
    const own = await confirmOutgoing(
      store,
      {
        proposalId: 'p-f24-f',
        kind: 'tasse',
        apartmentId: 'app-a',
        rememberRule: false,
        f24: true,
      },
      'p1',
      clock,
      ids('c'),
    );
    expect(own).toMatchObject({ status: 'confirmed', classId: 'mc-f' });
    expect(await loadAccountBalances(store)).toMatchObject({ status: 'computed', toSplit: [] });
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect((await classes(store)).map((c) => c.deleted)).toEqual([true]);
    expect((await run(store, 'r2')).proposals).toMatchObject([{ id: 'p-f24-f' }]);
    expect(await loadAccountBalances(store)).toMatchObject({ status: 'computed', toSplit: [] });
  });

  it('an undone movement recognised later as an F24 is a p-f24- proposal', async () => {
    const store = await f24Store();
    await put(store, 'movementRule', [
      {
        ...base,
        id: 'rule-old',
        direction: 'out',
        accountId: 'acc-app-a',
        key: `iban:${SUPPLIER}`,
        kind: 'altro',
        apartmentId: 'app-a',
      },
    ]);
    expect((await run(store)).classified).toEqual(['f']);
    expect(await cancelAutomaticClass(store, 'f', 'p1', clock, ids('x'))).toMatchObject({
      status: 'cancelled',
    });
    expect((await run(store, 'r2')).proposals).toMatchObject([
      { id: 'p-uscita-f', reason: 'undone' },
    ]);
    await put(store, 'bankProfile', [profile('^PAGAMENTO F24\\b')]);
    expect((await run(store, 'r3')).proposals).toEqual([
      {
        id: 'p-f24-f',
        transactionId: 'f',
        step: 'f24',
        reason: 'f24',
        suggestedKind: 'tasse',
        canRemember: true,
      },
    ]);
  });
});

describe('uscite verso gli inquilini (plan 3c, task 8, question 9)', () => {
  const tenant = (id: string, extra: Record<string, unknown> = {}) => ({
    ...base,
    id,
    name: 'Inquilino Inventato',
    ...extra,
  });
  const tenancy = (id: string, tenantId: string) => ({
    ...base,
    id,
    apartmentId: 'app-a',
    tenantId,
    from: '2026-01',
    monthlyRent: 50000,
    monthlyForfait: 0,
  });
  async function withTenants(...transactions: ReturnType<typeof tx>[]) {
    const store = await storeWith(...transactions);
    await put(store, 'tenant', [tenant('t1'), tenant('t2'), tenant('t3', { deleted: true })]);
    await put(store, 'tenancy', [tenancy('n1', 't1'), tenancy('n3', 't3')]);
    return store;
  }
  const give = (
    store: MemoryStore,
    proposalId: string,
    tenantId = 't1',
    kind: 'caparra' | 'conguaglio' | 'altro' = 'caparra',
  ) =>
    confirmTenantOutgoing(
      store,
      { proposalId, tenantId, kind, forMonth: '2027-03' as YearMonth },
      'p1',
      clock,
      ids('t'),
    );
  const payments = async (store: MemoryStore) =>
    (await loadAll(store, 'payment', PaymentSchema, { includeDeleted: true })).records;

  it('caparra 600,00 + 5,40 - 67,00: a -538,40 payment, one use, nothing left to propose', async () => {
    const store = await withTenants(tx('x', '2027-03-05', -53840, { name: 'Inquilino Inventato' }));
    const result = await give(store, 'p-uscita-x');
    expect(result).toEqual({ status: 'confirmed', operationId: 't-1', paymentId: 'pay-x-1' });
    expect(await payments(store)).toMatchObject([
      {
        id: 'pay-x-1',
        apartmentId: 'app-a',
        tenantId: 't1',
        date: '2027-03-05',
        amount: -53840,
        confirmed: true,
        kind: 'caparra',
        forMonth: '2027-03',
        source: 'csv',
        transactionId: 'x',
      },
    ]);
    const op = (await readJournal(store)).operations.find((o) => o.id === 't-1');
    expect(op).toMatchObject({
      kind: 'outgoing.tenant',
      apartmentId: 'app-a',
      summary: "Registrata un'uscita verso un inquilino.",
    });
    const again = await run(store);
    expect(again.proposals).toEqual([]);
    expect(again.written).toBe(0);
    expect((await planIncome(store)).result.proposals).toEqual([]);
    expect(await give(store, 'p-uscita-x')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(await confirm(store, 'p-uscita-x')).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    expect(
      await excludeMovement(
        store,
        { transactionId: 'x', reason: 'doppione' },
        'p1',
        clock,
        ids('e'),
      ),
    ).toEqual({ status: 'refused', reason: 'has-dependents', recordIds: ['pay-x-1'] });
  });

  it('B5 (c): --rimborso-canone writes a negative canone of a month with a credit, else refuses', async () => {
    const store = await withTenants(tx('x', '2027-03-25', -4000));
    // Paid 540,00 for February 2027, the last month of the stay (its contract ends then): a
    // credit of 40,00, with no month to cover.
    await put(store, 'contract', [
      {
        ...base,
        id: 'ctr-n1',
        apartmentId: 'app-a',
        type: '1+1',
        start: '2026-01',
        end: '2027-02',
        settlement: 'annuale',
        tenancyIds: ['n1'],
      },
    ]);
    const months = Array.from({ length: 14 }, (_, i) => {
      const n = 2026 * 12 + i;
      return `${String(Math.floor(n / 12))}-${String((n % 12) + 1).padStart(2, '0')}`;
    });
    await put(
      store,
      'payment',
      months.map((m) => ({
        ...base,
        id: `pay-${m}`,
        apartmentId: 'app-a',
        tenantId: 't1',
        date: `${m}-05`,
        amount: m === '2027-02' ? 54000 : 50000,
        confirmed: true,
        kind: 'canone',
        forMonth: m,
        source: 'manual',
      })),
    );
    const refund = (forMonth: string, proposalId = 'p-uscita-x', note?: string) =>
      confirmTenantOutgoing(
        store,
        {
          proposalId,
          tenantId: 't1',
          kind: 'altro',
          forMonth: forMonth as YearMonth,
          rentRefund: true,
          ...(note === undefined ? {} : { note }),
        },
        'p1',
        clock,
        ids(`t-${proposalId}`),
      );
    // Above the credit (user1, 4 December 2026): only with a note.
    await put(store, 'transaction', [tx('y', '2027-03-26', -4001)]);
    const clean = await snapshot(store);
    for (const note of [undefined, ' ']) {
      expect(await refund('2027-02', 'p-uscita-y', note)).toEqual({
        status: 'refused',
        reason: 'refund-over-credit',
        credit: 4000,
      });
    }
    expect(await snapshot(store)).toEqual(clean);
    expect(await refund('2027-02', 'p-uscita-y', ' accordo ')).toMatchObject({
      status: 'confirmed',
    });
    expect((await payments(store)).find((p) => p.id === 'pay-y-1')).toMatchObject({
      amount: -4001,
      note: 'accordo',
    });
    await undoOperation(store, 't-p-uscita-y-1', 'p1', clock, ids('u'));
    // G4-I1: the month of the payment that refunds it is not the month of the credit.
    const before = await snapshot(store);
    expect(await refund('2027-03')).toEqual({
      status: 'refused',
      reason: 'no-rent-credit',
      months: ['2027-02'],
    });
    expect(await snapshot(store)).toEqual(before);
    expect(await refund('2027-02')).toMatchObject({ status: 'confirmed', paymentId: 'pay-x-1' });
    expect((await payments(store)).find((p) => p.id === 'pay-x-1')).toMatchObject({
      amount: -4000,
      kind: 'canone',
      forMonth: '2027-02',
    });
    expect(await loadRentExcesses(store)).toEqual([]);
  });

  it('gives back deposit and settlement with one transfer, two typed amounts (plan 67)', async () => {
    const store = await withTenants(tx('x', '2027-03-05', -53840));
    const split = (caparra: number, conguaglio: number) =>
      confirmTenantOutgoing(
        store,
        {
          proposalId: 'p-uscita-x',
          tenantId: 't1',
          kind: 'altro',
          forMonth: '2027-03' as YearMonth,
          split: { caparra: cents(caparra), conguaglio: cents(conguaglio) },
        },
        'p1',
        clock,
        ids('t'),
      );
    const before = await snapshot(store);
    for (const [a, b] of [
      [50000, 3839],
      [53840, 0],
      [60000, -6160],
    ] as const) {
      expect(await split(a, b)).toEqual({ status: 'refused', reason: 'split-mismatch' });
    }
    expect(await snapshot(store)).toEqual(before);
    expect(await split(50000, 3840)).toMatchObject({ status: 'confirmed' });
    expect((await payments(store)).map((p) => [p.id, p.kind, p.amount, p.transactionId])).toEqual([
      ['pay-x-1', 'caparra', -50000, 'x'],
      ['pay-x-2', 'conguaglio', -3840, 'x'],
    ]);
    expect((await run(store)).proposals).toEqual([]);
    await undoOperation(store, 't-1', 'p1', clock, ids('u'));
    expect(
      (await loadAll(store, 'payment', PaymentSchema)).records.filter((p) => p.kind !== 'canone'),
    ).toEqual([]);
  });

  it('refusals write nothing: tenant without presence or deleted, unknown proposal, F24, income', async () => {
    const store = await withTenants(
      tx('x', '2027-03-05', -53840),
      tx('i', '2027-03-06', 1000, { iban: SUPPLIER }),
    );
    const before = await snapshot(store);
    for (const tenantId of ['t2', 't3', 'nessuno']) {
      expect(await give(store, 'p-uscita-x', tenantId)).toEqual({
        status: 'refused',
        reason: 'tenant-not-allowed',
      });
    }
    for (const id of ['p-uscita-nessuno', 'p-uscita-i', 'p-f24-x', 'p-chi-i']) {
      expect(await give(store, id)).toEqual({ status: 'refused', reason: 'unknown-proposal' });
    }
    expect(await snapshot(store)).toEqual(before);
  });

  it('never from a rule: no out rule on the IBAN of a valid payer, applied or saved (R130)', async () => {
    const tenantIban = { name: 'Inquilino Inventato', iban: TENANT };
    const store = await withTenants(
      tx('a', '2027-01-10', -1000, tenantIban),
      tx('b', '2027-02-10', -1000, tenantIban),
    );
    await put(store, 'payer', [
      {
        ...base,
        id: 'pr-t1',
        key: `iban:${TENANT}`,
        tenantId: 't1',
        validFrom: '2026-01-01',
        source: 'confirmed',
      },
    ]);
    // The confirmation classifies that movement only: no rule, even with rememberRule.
    expect(await confirm(store, 'p-uscita-a')).toEqual({
      status: 'confirmed',
      operationId: 'c-1',
      classId: 'mc-a',
    });
    expect(await rules(store)).toEqual([]);
    // A rule saved before on that key (by hand here) is never applied while the payer is valid.
    await put(store, 'movementRule', [
      {
        ...base,
        id: 'rule-t',
        direction: 'out',
        accountId: 'acc-app-a',
        key: `iban:${TENANT}`,
        kind: 'altro',
        apartmentId: 'app-a',
      },
    ]);
    const after = await run(store, 'r2');
    expect(after).toMatchObject({ written: 0, classified: [] });
    expect(after.proposals.map((p) => p.id)).toEqual(['p-uscita-b']);
    expect(await payments(store)).toEqual([]);
    expect((await classes(store)).map((c) => c.id)).toEqual(['mc-a']);
    // It stays a proposal to confirm, here as an outgoing to the tenant.
    expect(await give(store, 'p-uscita-b')).toMatchObject({ status: 'confirmed' });
    // Before the payer is valid the rule holds as any other.
    const early = await withTenants(tx('e', '2025-12-10', -1000, tenantIban));
    await put(early, 'payer', [
      {
        ...base,
        id: 'pr-t1',
        key: `iban:${TENANT}`,
        tenantId: 't1',
        validFrom: '2026-01-01',
        source: 'confirmed',
      },
    ]);
    expect(await confirm(early, 'p-uscita-e')).toMatchObject({ ruleId: 'rule-e' });
  });

  it('inconsistent store: refused, and kind canone is no type', async () => {
    const store = await diverged();
    expect(await give(store, 'p-uscita-x')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    const input = { proposalId: 'p-uscita-x', tenantId: 't1', forMonth: '2027-03' as YearMonth };
    const rent = { ...input, kind: 'canone' } as const;
    const fresh = await withTenants(tx('x', '2027-03-05', -53840));
    const before = await snapshot(fresh);
    // canone is the rent, not an outgoing to a tenant: refused at run time too (no cast needed).
    expect(
      // @ts-expect-error not assignable to the kinds of an outgoing
      await confirmTenantOutgoing(fresh, rent, 'p1', clock, ids('k')),
    ).toEqual({ status: 'refused', reason: 'invalid-kind' });
    expect(await snapshot(fresh)).toEqual(before);
  });
  async function diverged() {
    const store = await withTenants(tx('x', '2027-03-05', -53840));
    await diverge(store, 'x');
    return store;
  }
});

describe('one undo for a remembered confirmation and the classes of its rule (#41, R535)', () => {
  const OTHER = TENANT;
  const other = { name: 'Altro Fornitore Inventato', iban: OTHER };
  const otherRule = {
    ...base,
    id: 'rule-other',
    direction: 'out',
    accountId: 'acc-app-a',
    key: `iban:${OTHER}`,
    kind: 'utenze',
    apartmentId: 'app-a',
    validFrom: '2027-01-01',
  };
  /** t1 confirmed with «Ricorda» (c-1); one run (r-1) classifies t2, t3 (rule-t1) and t9 (rule-other). */
  async function remembered(remember = true) {
    const store = await storeWith(tx('t1', '2027-02-10', -4000, supplier));
    await put(store, 'movementRule', [otherRule]);
    await confirm(store, 'p-uscita-t1', 'altro', { rememberRule: remember });
    await put(store, 'transaction', [
      tx('t2', '2027-03-10', -4100, supplier),
      tx('t3', '2027-04-10', -4200, supplier),
      tx('t9', '2027-03-12', -900, other),
    ]);
    await run(store, 'r');
    return store;
  }
  const liveIds = async (store: MemoryStore) =>
    (await loadAll(store, 'movementClass', MovementClassSchema)).records.map((c) => c.id);

  it('ruleClassesOf, undoBlockedBy and undoDependents: the classes of the rule only, not blockers', async () => {
    const store = await remembered();
    expect((await ruleClassesOf(store, 'c-1')).map((c) => c.id)).toEqual(['mc-t2', 'mc-t3']);
    expect(await undoBlockedBy(store, 'c-1')).toEqual([]);
    expect(await undoDependents(store, 'c-1')).toEqual([]);
    expect(await ruleClassesOf(store, 'r-1')).toEqual([]);
  });

  it('one undo takes back the confirmation, the rule and its classes; mc-t9 stays', async () => {
    const store = await remembered();
    const undo = await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect(undo.changes.map((c) => c.path.split('/').at(-1)).sort()).toEqual([
      'mc-t1.json',
      'mc-t2.json',
      'mc-t3.json',
      'rule-t1.json',
    ]);
    expect(undo.summary).toMatch(/ Tornano da classificare 2 uscite della sua regola\.$/);
    expect(await liveIds(store)).toEqual(['mc-t9']);
    const plan = await planOutgoing(store);
    expect(plan.proposals.map((p) => [p.id, p.reason])).toEqual([
      ['p-uscita-t1', 'new-counterparty'],
      ['p-uscita-t2', 'new-counterparty'],
      ['p-uscita-t3', 'new-counterparty'],
    ]);
    expect(await run(store, 'again')).toMatchObject({ written: 0 });
  });

  it('the undo of the undo puts all of them back', async () => {
    const store = await remembered();
    const undo = await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    await undoOperation(store, undo.id, 'p1', clock, ids('v'));
    expect(await liveIds(store)).toEqual(['mc-t1', 'mc-t2', 'mc-t3', 'mc-t9']);
  });

  it('afterwards the run is still undone by itself: the undo is no dependent of it', async () => {
    const store = await remembered();
    await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect(await dependentsOf(store, 'r-1')).toEqual([]);
    await undoOperation(store, 'r-1', 'p1', clock, ids('w'));
    expect(await liveIds(store)).toEqual([]);
  });

  it('a rule closed by the confirmation is back as it was in the same undo', async () => {
    const store = await storeWith(
      tx('x', '2027-02-10', -4000, supplier),
      tx('w', '2027-03-10', -4000, supplier),
    );
    await confirm(store, 'p-uscita-x', 'altro');
    await run(store, 'a');
    await cancelAutomaticClass(store, 'w', 'p1', clock, ids('k'));
    await confirm(store, 'p-uscita-w', 'utenze', {}, 'h');
    expect((await rules(store)).find((r) => r.id === 'rule-x')?.validTo).toBe('2027-03-09');
    const undo = await undoOperation(store, 'h-1', 'p1', clock, ids('u'));
    expect(undo.summary).not.toContain('Tornano');
    const back = (await rules(store)).find((r) => r.id === 'rule-x');
    expect(back?.validTo).toBeUndefined();
  });

  it('a voice paid by the movement of mc-t2 blocks all, with its id; a tax payment on t3 too', async () => {
    const store = await remembered();
    await put(store, 'payable', [
      {
        ...base,
        id: 'scad-1',
        apartmentId: 'app-a',
        kind: 'registro',
        dueDate: '2027-03-15',
        paid: { date: '2027-03-10', transactionId: 't2' },
      },
    ]);
    expect(await undoBlockedBy(store, 'c-1')).toEqual(['scad-1']);
    const store2 = await remembered();
    await put(store2, 'taxPayment', [
      {
        ...base,
        id: 'taxp-t3',
        transactionId: 't3',
        parts: [{ voce: 'registro', year: '2027', amount: 4200 }],
      },
    ]);
    expect(await undoBlockedBy(store2, 'c-1')).toEqual(['taxp-t3']);
  });

  it('a rule class changed by hand after the run is not taken and still blocks', async () => {
    const store = await remembered();
    const cls = (await classes(store)).find((c) => c.id === 'mc-t2');
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'x',
        summary: 'Cambiata a mano.',
        changes: [
          {
            path: recordPath('movementClass', 'mc-t2'),
            before: cls,
            after: { ...cls, kind: 'tasse' },
          },
        ],
      },
      clock,
      ids('h'),
    );
    expect((await ruleClassesOf(store, 'c-1')).map((c) => c.id)).toEqual(['mc-t3']);
    expect(await undoBlockedBy(store, 'c-1')).toEqual(['mc-t2']);
  });

  it('a class cancelled by itself is not taken again and stays cancelled', async () => {
    const store = await remembered();
    await cancelAutomaticClass(store, 't2', 'p1', clock, ids('k'));
    expect((await ruleClassesOf(store, 'c-1')).map((c) => c.id)).toEqual(['mc-t3']);
    const undo = await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect(undo.summary).toContain('Torna da classificare 1 uscita della sua regola');
    expect(undo.changes.map((c) => c.path.split('/').at(-1))).not.toContain('mc-t2.json');
    expect((await classes(store)).find((c) => c.id === 'mc-t2')?.deleted).toBe(true);
  });

  it('without «Ricorda» nothing changes; another kind of operation neither', async () => {
    const store = await remembered(false);
    expect(await ruleClassesOf(store, 'c-1')).toEqual([]);
    const undo = await undoOperation(store, 'c-1', 'p1', clock, ids('u'));
    expect(undo.summary).not.toContain('Tornano');
    expect(undo.changes).toHaveLength(1);
    expect(await ruleClassesOf(store, 'nessuna')).toEqual([]);
  });
});

describe('reassignF24 (#63, R540)', () => {
  const IBAN_B = 'IT09X0542811101000000000311';
  const f24 = (id: string, where = 'app-a') => ({
    ...tx(id, '2026-06-16', -60000, undefined, where),
    description: 'PAGAMENTO F24 DELEGA 0001',
  });
  const cls = (transactionId: string, apartmentId: string, extra = {}) => ({
    ...base,
    id: `mc-${transactionId}`,
    transactionId,
    kind: 'tasse',
    apartmentId,
    f24: true,
    ...extra,
  });
  const imuYear = (apartmentId: string) => ({
    ...base,
    id: `imu-${apartmentId}-2026`,
    apartmentId,
    year: '2026',
    f24Group: 'g',
    rates: [{ index: 1 }],
  });
  async function f24Store(confirmedFor = 'app-a', extra = {}) {
    const store = new MemoryStore();
    await put(store, 'apartment', [
      { ...apartment('app-a'), name: 'Appartamento A' },
      { ...apartment('app-b'), name: 'Appartamento B' },
    ]);
    await put(store, 'account', [account('app-a', APT_A), account('app-b', IBAN_B)]);
    await put(store, 'imuYear', [imuYear('app-a'), imuYear('app-b')]);
    await put(store, 'transaction', [f24('f'), f24('free', 'app-b')]);
    await put(store, 'movementClass', [cls('f', confirmedFor, extra)]);
    return store;
  }
  const input = (apartmentId: string, transactionId = 'f') => ({ transactionId, apartmentId });
  const reassign = (store: MemoryStore, apartmentId: string, transactionId = 'f') =>
    reassignF24(store, input(apartmentId, transactionId), 'p1', clock, ids('r'));
  const pairsOf = async (store: MemoryStore) => {
    const b = await loadAccountBalances(store);
    return b.status === 'computed'
      ? b.pairs.map((p) => [p.creditorApartmentId, p.debtorApartmentId, p.amount])
      : [];
  };
  const classOf = async (store: MemoryStore, id = 'mc-f') =>
    (await loadAll(store, 'movementClass', MovementClassSchema)).records.find((c) => c.id === id);

  it('shows what changes, writes nothing, then writes the same in one operation', async () => {
    const store = await f24Store();
    const before = await snapshot(store);
    const changes = {
      from: 'app-a',
      to: 'app-b',
      balance: [{ first: 'app-a', second: 'app-b', before: 0, after: 60000 }],
      imuAssignable: false,
    };
    expect(await previewF24Reassign(store, input('app-b'))).toEqual({
      status: 'preview',
      changes,
    });
    expect(await snapshot(store)).toEqual(before);
    expect(await reassign(store, 'app-b')).toEqual({
      status: 'reassigned',
      operationId: 'r-1',
      changes,
    });
    expect(await classOf(store)).toMatchObject({ kind: 'tasse', f24: true, apartmentId: 'app-b' });
    expect(await pairsOf(store)).toEqual([['app-a', 'app-b', 60000]]);
    const ops = (await readJournal(store)).operations;
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({
      kind: 'f24.reassign',
      summary: 'Riassegnato un F24 di € 600,00 del 2026-06-16 da Appartamento A a Appartamento B.',
    });
  });

  it('back to the payer: the debt goes, and it can take an IMU rate', async () => {
    const store = await f24Store('app-b');
    expect(await pairsOf(store)).toEqual([['app-a', 'app-b', 60000]]);
    const assignBefore = await assignImuF24(
      store,
      { transactionId: 'f', f24Group: 'g', year: '2026', rateIndex: 1 },
      'p1',
      clock,
      ids('x'),
    );
    expect(assignBefore).toEqual({ status: 'refused', reason: 'not-imu-candidate' });
    expect(await previewF24Reassign(store, input('app-a'))).toMatchObject({
      status: 'preview',
      changes: {
        from: 'app-b',
        to: 'app-a',
        balance: [{ first: 'app-a', second: 'app-b', before: 60000, after: 0 }],
        imuAssignable: true,
      },
    });
    await reassign(store, 'app-a');
    expect(await pairsOf(store)).toEqual([]);
    expect(
      await assignImuF24(
        store,
        { transactionId: 'f', f24Group: 'g', year: '2026', rateIndex: 1 },
        'p1',
        clock,
        ids('y'),
      ),
    ).toMatchObject({ status: 'assigned' });
  });

  it('refuses without writing, and says unchanged for the same apartment', async () => {
    const refused = (reason: string) => ({ status: 'refused', reason });
    const imuStore = await f24Store('app-a', {
      imu: { f24Group: 'g', year: '2026', rateIndex: 1 },
    });
    const plain = await f24Store();
    await put(plain, 'taxPayment', [
      {
        ...base,
        id: 'taxp-f',
        transactionId: 'f',
        parts: [{ voce: 'cedolare', year: '2026', amount: 60000 }],
      },
    ]);
    const cases: [MemoryStore, string, string, string][] = [
      [imuStore, 'f', 'app-b', 'imu-assigned'],
      [plain, 'f', 'app-b', 'tax-assigned'],
      [plain, 'nothing', 'app-b', 'unknown-f24'],
      [plain, 'free', 'app-a', 'unknown-f24'],
      [await f24Store(), 'f', 'app-zz', 'unknown-apartment'],
    ];
    for (const [store, transactionId, apartmentId, reason] of cases) {
      const snap = await snapshot(store);
      expect([reason, await reassign(store, apartmentId, transactionId)]).toEqual([
        reason,
        refused(reason),
      ]);
      expect(await previewF24Reassign(store, input(apartmentId, transactionId))).toEqual(
        refused(reason),
      );
      expect(await snapshot(store)).toEqual(snap);
    }
    // A class that is no F24.
    const notF24 = await f24Store('app-a', { f24: undefined });
    expect(await reassign(notF24, 'app-b')).toEqual(refused('unknown-f24'));
    const store = await f24Store();
    const snap = await snapshot(store);
    expect(await reassign(store, 'app-a')).toEqual({ status: 'unchanged' });
    expect(await snapshot(store)).toEqual(snap);
  });

  it('refuses a recovery from tenants on the movement', async () => {
    const store = await f24Store();
    await put(store, 'tenantRecovery', [
      {
        ...base,
        id: 'rec-1',
        apartmentId: 'app-a',
        transactionId: 'f',
        amount: 60000,
        shares: [{ tenantId: 't-1', amount: 60000 }],
        status: 'da-recuperare',
      },
    ]);
    const snap = await snapshot(store);
    expect(await reassign(store, 'app-b')).toEqual({
      status: 'refused',
      reason: 'recovery-linked',
    });
    expect(await snapshot(store)).toEqual(snap);
  });

  it('refuses a payable that the movement pays', async () => {
    const store = await f24Store();
    await put(store, 'payable', [
      {
        ...base,
        id: 'scad-1',
        apartmentId: 'app-a',
        kind: 'altro',
        expected: 60000,
        dueDate: '2026-06-16',
        paid: { transactionId: 'f', date: '2026-06-16' },
      },
    ]);
    expect(await reassign(store, 'app-b')).toEqual({
      status: 'refused',
      reason: 'payable-linked',
    });
  });

  it('undo puts the apartment back; after an IMU assignment it has dependents', async () => {
    const store = await f24Store('app-b');
    await reassign(store, 'app-a');
    await undoOperation(store, 'r-1', 'p1', clock, ids('u'));
    expect(await classOf(store)).toMatchObject({ apartmentId: 'app-b' });
    expect(await pairsOf(store)).toEqual([['app-a', 'app-b', 60000]]);

    await reassignF24(store, input('app-a'), 'p1', clock, ids('s'));
    await assignImuF24(
      store,
      { transactionId: 'f', f24Group: 'g', year: '2026', rateIndex: 1 },
      'p1',
      clock,
      ids('x'),
    );
    await expect(undoOperation(store, 's-1', 'p1', clock, ids('v'))).rejects.toThrow(
      /depend on it/,
    );
  });
});
