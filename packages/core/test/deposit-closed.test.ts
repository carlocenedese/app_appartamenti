// B4, F10 (decided by user1 on 18 Nov 2026): the deposit statement keeps, one labelled line each,
// the settlement of an older closed period not marked settled and the supplementary settlement of
// a closed period; a deposit already returned flags them «da richiedere». Invented data: a one-bed
// apartment, flat charge 30,00 a month (360,00 a year), deposit 500,00.
import { describe, expect, it } from 'vitest';
import {
  LegalRateSchema,
  PaymentSchema,
  PeriodCloseSchema,
  TenancySchema,
  buildOwnersWorkbook,
  calcConguaglio,
  closePeriod,
  confirmTenantOutgoing,
  depositMarks,
  depositChecks,
  depositParts,
  keepDeposit,
  commitChange,
  loadAll,
  loadDashboard,
  loadDepositReturn,
  loadExcelInput,
  loadPeriodClosing,
  markFlatChecked,
  markPeriodSent,
  markRentMissing,
  markTenantSettled,
  recordPath,
  reopenPeriod,
  saveLegalRate,
  readJournal,
  tenantBalance,
  tenantNow,
  undoOperation,
  yearMonth,
} from '../src/index';
import type { DepositParts, PeriodClose, RecordKind } from '../src/index';
import { cents } from '../src/money';
import { isoDate } from '../src/period';
import { apartment, bill, match, payment, tenancy } from './helpers/conguaglio-builders';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const later = () => '2027-05-02T09:00:00.000Z';
const QUERY = { apartmentId: 'apt', periodLabel: '2025-26' };
const depositBack = (date: string) => ({
  id: 'dep-back',
  v: 1,
  rev: 1,
  apartmentId: 'apt',
  tenantId: 't-a',
  date,
  amount: -50000,
  confirmed: true,
  kind: 'caparra',
  source: 'manual',
});

const months = (from: string, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const [y, m] = from.split('-').map(Number) as [number, number];
    const n = y * 12 + m - 1 + i;
    return `${String(Math.floor(n / 12))}-${String((n % 12) + 1).padStart(2, '0')}`;
  });

async function put(
  store: MemoryStore,
  kind: RecordKind,
  record: { id: string } & Record<string, unknown>,
  when: () => string = clock,
) {
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'x',
      changes: [{ path: recordPath(kind, record.id), after: record }],
    },
    when,
    ids(`seed-${kind}-${record.id}`),
  );
}

/** Tenant t-a from October 2025 to `exit`; the 2025-26 bill gives a debt of `debt` cents. */
async function setUp(
  exit: string,
  debt: number,
  contractEnd = '2027-09',
  close = true,
  tenancyEnds = true,
) {
  const store = new MemoryStore();
  await put(store, 'apartment', apartment({ posti: 1 }));
  await put(store, 'contract', {
    id: 'ctr',
    v: 1,
    rev: 1,
    apartmentId: 'apt',
    type: '1+1',
    start: '2025-10',
    end: contractEnd,
    settlement: 'annuale',
    ...(tenancyEnds ? {} : { tenancyIds: ['tcy-t-a-2025-10'] }),
  });
  await put(store, 'tenancy', tenancy('t-a', '2025-10', tenancyEnds ? exit : undefined));
  await put(store, 'tenant', { id: 't-a', v: 1, rev: 1, name: 'Nome Inventato' });
  const presentIn2025 = months('2025-10', 12).filter((m) => m <= exit);
  const year = bill('b-anno', '2025-10-01', '2026-06-30', presentIn2025.length * 3000 + debt);
  await put(store, 'bill', year);
  await put(store, 'match', match(year, year.amount));
  for (const m of months('2025-10', 18).filter((x) => x <= exit)) {
    await put(store, 'payment', payment('t-a', m, 48000));
  }
  await put(store, 'payment', {
    id: 'dep',
    v: 1,
    rev: 1,
    apartmentId: 'apt',
    tenantId: 't-a',
    date: '2025-09-25',
    amount: 50000,
    confirmed: true,
    kind: 'caparra',
    source: 'manual',
  });
  for (const y of ['2025', '2026', '2027']) {
    await saveLegalRate(store, { year: y, rateBp: 200 }, 'p1', clock, ids(`rate-${y}`));
  }
  if (!close) return store;
  expect(
    (
      await closePeriod(
        store,
        { apartmentId: 'apt', periodLabel: '2025-26' },
        'p1',
        clock,
        ids('c'),
      )
    ).status,
  ).toBe('closed');
  return store;
}

const statement = async (store: MemoryStore) => {
  const r = await loadDepositReturn(store, {
    apartmentId: 'apt',
    tenantId: 't-a',
    extraCharges: [],
  });
  if (r.status !== 'computed') throw new Error(r.reason);
  return r.statement.lines;
};

/** Fourth round: closing 2 of a reopened period, with 30,00 of the May flat charge missing. */
const reclosed = async () => {
  const store = await setUp('2026-08', 0, '2026-09');
  await reopenPeriod(
    store,
    { ...QUERY, on: '2026-11-20', reason: 'Forfait di maggio' },
    'p1',
    later,
    ids('r'),
  );
  const may = (await loadAll(store, 'payment', PaymentSchema)).records.find(
    (p) => p.forMonth === '2026-05',
  );
  if (may === undefined) throw new Error('payment');
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'x',
      changes: [
        { path: recordPath('payment', may.id), before: may, after: { ...may, amount: 45000 } },
      ],
    },
    later,
    ids('fix'),
  );
  expect((await closePeriod(store, QUERY, 'p1', later, ids('c2'))).status).toBe('closed');
  return store;
};
const paysLate = (store: MemoryStore, amount = 3000) =>
  put(
    store,
    'payment',
    payment('t-a', '2026-05', amount, { id: 'pay-late', date: isoDate('2026-12-05') }),
    later,
  );

/** Plan 22, decision 1: reopened, the May transfer of 480,00 bounced (rent too), closed again. */
const bounced = async () => {
  const store = await setUp('2026-08', 0, '2026-09');
  await reopenPeriod(
    store,
    { ...QUERY, on: '2026-11-20', reason: 'Bonifico di maggio respinto' },
    'p1',
    later,
    ids('r'),
  );
  const may = (await loadAll(store, 'payment', PaymentSchema)).records.find(
    (p) => p.forMonth === '2026-05',
  );
  if (may === undefined) throw new Error('payment');
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'x',
      changes: [
        {
          path: recordPath('payment', may.id),
          before: may,
          after: { ...may, rev: 2, deleted: true },
        },
      ],
    },
    later,
    ids('del'),
  );
  expect(await closePeriod(store, QUERY, 'p1', later, ids('c2'))).toMatchObject({
    status: 'closed',
    rentMissing: [{ tenantId: 't-a', month: '2026-05', amount: 45000 }],
  });
  return store;
};

describe('plan 22: rent not collected after a reopening (decision 1 of user1)', () => {
  it('the deposit still held keeps «Canone non incassato» and «Forfait non incassato», once each', async () => {
    const store = await bounced();
    const lines = await statement(store);
    expect(lines.filter((l) => l.label.includes('non incassato'))).toEqual([
      { label: 'Forfait non incassato 2025-26', amount: -3000 },
      { label: 'Canone non incassato 2025-26', amount: -45000 },
    ]);
    // The rent paid since: only the flat charge line is left.
    await put(store, 'payment', payment('t-a', '2026-05', 45000, { id: 'pay-rent' }), later);
    expect((await statement(store)).map((l) => l.label)).not.toContain(
      'Canone non incassato 2025-26',
    );
  });

  it('the deposit already returned: the rent is «da richiedere»', async () => {
    const store = await bounced();
    await put(store, 'payment', depositBack('2026-09-10'), later);
    const r = await loadDepositReturn(store, {
      apartmentId: 'apt',
      tenantId: 't-a',
      extraCharges: [],
    });
    expect(r).toMatchObject({ status: 'refused', reason: 'already-returned' });
    expect(
      r.status === 'refused' && r.reason === 'already-returned' ? r.toRequest : [],
    ).toContainEqual({ label: 'Canone non incassato 2025-26', amount: -45000 });
  });
});

describe('plan 22: the rent not collected marked by user1 (answer 2)', () => {
  const mark = (
    store: MemoryStore,
    outcome: 'richiesto' | 'saldato' | 'non-recuperabile',
    n: string,
  ) =>
    markRentMissing(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-10', outcome },
      'p1',
      later,
      ids(`rent-${n}`),
    );
  const row = async (store: MemoryStore) => {
    const c = await loadPeriodClosing(store, QUERY, isoDate('2027-05-02'));
    if (c.status !== 'closed') throw new Error(c.status);
    return c.tenants[0];
  };
  const rentLine = async (store: MemoryStore) =>
    (await statement(store)).find((l) => l.label === 'Canone non incassato 2025-26');
  const count = async (store: MemoryStore) => {
    const d = await loadDashboard(store, { today: isoDate('2027-05-02'), settlements: [QUERY] });
    return d.status === 'computed'
      ? d.apartments[0]?.counts['conguaglio:canone-non-incassato']
      : undefined;
  };
  const firstRow = async (store: MemoryStore) => {
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    return buildOwnersWorkbook(loaded.input).sheets[0]?.rows[0]?.[0];
  };

  it('«richiesto» only says it was asked: still open, withheld and counted', async () => {
    const store = await bounced();
    expect(await count(store)).toBe(1);
    expect(await firstRow(store)).toMatchObject({
      value: expect.stringMatching(/canone non incassato 1/) as unknown,
    });
    expect((await mark(store, 'richiesto', 'a')).status).toBe('saved');
    expect(await row(store)).toMatchObject({ rentMissing: 45000, rentAsked: 45000, rentLost: 0 });
    expect(await rentLine(store)).toEqual({
      label: 'Canone non incassato 2025-26',
      amount: -45000,
    });
    expect(await count(store)).toBe(1);
    expect(await mark(store, 'richiesto', 'b')).toEqual({
      status: 'refused',
      reason: 'nothing-to-mark',
    });
  });

  it('«saldato» closes the row: not withheld, not counted; the undo puts it back', async () => {
    const store = await bounced();
    const saved = await mark(store, 'saldato', 'a');
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect(await row(store)).toMatchObject({ rentMissing: 0, rentLost: 0 });
    expect(await rentLine(store)).toBeUndefined();
    expect(await count(store)).toBeUndefined();
    expect(await firstRow(store)).not.toMatchObject({
      value: expect.stringMatching(/canone non incassato/) as unknown,
    });
    expect(await mark(store, 'saldato', 'b')).toEqual({
      status: 'refused',
      reason: 'nothing-to-mark',
    });
    await undoOperation(store, saved.operationId, 'p1', later, ids('u'));
    expect((await row(store))?.rentMissing).toBe(45000);
  });

  it('«non recuperabile» leaves it with the owner: not withheld, not asked, shown as lost', async () => {
    const store = await bounced();
    expect((await mark(store, 'non-recuperabile', 'a')).status).toBe('saved');
    expect(await row(store)).toMatchObject({ rentMissing: 0, rentLost: 45000 });
    expect(await rentLine(store)).toBeUndefined();
    // Kept in the history when the period is reopened and closed again.
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-12-11', reason: 'Prova' },
      'p1',
      later,
      ids('r3'),
    );
    expect((await closePeriod(store, QUERY, 'p1', later, ids('c3'))).status).toBe('closed');
    expect(await row(store)).toMatchObject({ rentMissing: 0, rentLost: 45000 });
  });

  it('refuses a tenant not in the snapshot, an unknown movement and a period not closed', async () => {
    const store = await bounced();
    expect(
      await markRentMissing(
        store,
        { ...QUERY, tenantId: 't-no', on: '2026-12-10', outcome: 'saldato' },
        'p1',
        later,
        ids('x'),
      ),
    ).toEqual({ status: 'refused', reason: 'unknown-tenant' });
    expect(
      await markRentMissing(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-12-10', outcome: 'saldato', transactionId: 'tx-no' },
        'p1',
        later,
        ids('y'),
      ),
    ).toEqual({ status: 'refused', reason: 'unknown-movement' });
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-12-11', reason: 'Prova' },
      'p1',
      later,
      ids('r4'),
    );
    expect(await mark(store, 'saldato', 'z')).toEqual({ status: 'refused', reason: 'not-closed' });
  });
});

describe('plan 22: «forfait verificato» (decision 3 of user1)', () => {
  /** Closing 2 settled, then the 30,00 of May paid again: 30,00 «da verificare» (R358). */
  const extra = async () => {
    const store = await reclosed();
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('s'),
    );
    await paysLate(store);
    return store;
  };
  const row = async (store: MemoryStore) => {
    const c = await loadPeriodClosing(store, QUERY, isoDate('2027-05-02'));
    if (c.status !== 'closed') throw new Error(c.status);
    const t = c.tenants[0];
    if (t === undefined) throw new Error('row');
    return t;
  };
  const deposit = async (store: MemoryStore) => {
    const r = await loadDepositReturn(store, {
      apartmentId: 'apt',
      tenantId: 't-a',
      extraCharges: [],
    });
    if (r.status !== 'computed') throw new Error(r.reason);
    return { total: r.statement.total, toCheck: r.toCheck };
  };
  let checks = 0;
  const check = (
    store: MemoryStore,
    outcome: 'rimborso' | 'credito' | 'stessi-soldi',
    extraFields: { transactionId?: string } = {},
  ) =>
    markFlatChecked(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-10', outcome, ...extraFields },
      'p1',
      later,
      ids(`f-${outcome}-${String(++checks)}`),
    );

  for (const outcome of ['stessi-soldi', 'rimborso'] as const) {
    it(`«${outcome}»: nothing left to check; what is owed and withheld does not change`, async () => {
      const store = await extra();
      const before = await row(store);
      const held = await deposit(store);
      expect([before.toCheck, before.action]).toEqual([3000, 'da-verificare']);
      expect(held.toCheck).toEqual([
        { label: 'Forfait incassato in più 2025-26 (da verificare)', amount: 3000 },
      ]);
      expect((await check(store, outcome)).status).toBe('saved');
      const after = await row(store);
      expect([after.toCheck, after.action]).toEqual([0, 'nessuna']);
      expect([after.remaining, after.mainRemaining, after.total]).toEqual([
        before.remaining,
        before.mainRemaining,
        before.total,
      ]);
      expect(await deposit(store)).toEqual({ total: held.total, toCheck: [] });
      const [record] = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records;
      expect(record?.flatChecked).toMatchObject([
        { tenantId: 't-a', on: '2026-12-10', outcome, amount: 3000 },
      ]);
      // Answer 7: tied to the tenant's flat-charge payments of the period, the late one included.
      expect(record?.flatChecked?.[0]?.payments).toContainEqual({ id: 'pay-late', amount: 3000 });
      // Nothing left: refused.
      expect(await check(store, outcome)).toEqual({
        status: 'refused',
        reason: 'nothing-to-check',
      });
    });
  }

  it('«credito» (answer 5): a credit of the tenant in the supplementary, back with the deposit', async () => {
    const store = await extra();
    const before = await row(store);
    const held = await deposit(store);
    expect((await check(store, 'credito')).status).toBe('saved');
    const after = await row(store);
    expect([after.toCheck, after.action, after.flatCredit]).toEqual([0, 'da-rimborsare', 3000]);
    expect(after.remaining).toBe(before.remaining - 3000);
    expect(after.total).toBe(before.total - 3000);
    expect(after.mainRemaining).toBe(before.mainRemaining);
    // The statement gives the 30,00 back to the tenant.
    expect(await deposit(store)).toEqual({ total: held.total + 3000, toCheck: [] });
    expect(await check(store, 'credito')).toEqual({
      status: 'refused',
      reason: 'nothing-to-check',
    });
    // Refunded and marked: nothing left.
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-20', supplementary: true },
      'p1',
      later,
      ids('sup'),
    );
    expect((await row(store)).remaining).toBe(0);
  });

  it('answer 7: the payment taken away and a new one of the same amount is to check again', async () => {
    const store = await extra();
    await check(store, 'rimborso');
    expect((await row(store)).toCheck).toBe(0);
    const late = (await loadAll(store, 'payment', PaymentSchema)).records.find(
      (p) => p.id === 'pay-late',
    );
    if (late === undefined) throw new Error('payment');
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.seed',
        summary: 'x',
        changes: [
          {
            path: recordPath('payment', late.id),
            before: late,
            after: { ...late, rev: 2, deleted: true },
          },
        ],
      },
      later,
      ids('drop-late'),
    );
    await put(
      store,
      'payment',
      payment('t-a', '2026-05', 3000, { id: 'pay-later', date: isoDate('2027-02-05') }),
      later,
    );
    expect((await row(store)).toCheck).toBe(3000);
  });

  it('refuses without anything to check, an unknown tenant or movement, a period not closed', async () => {
    const store = await reclosed();
    expect(await check(store, 'rimborso')).toEqual({
      status: 'refused',
      reason: 'nothing-to-check',
    });
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('s'),
    );
    await paysLate(store);
    expect(await check(store, 'rimborso', { transactionId: 'tx-nessuno' })).toEqual({
      status: 'refused',
      reason: 'unknown-movement',
    });
    expect(
      await markFlatChecked(
        store,
        { ...QUERY, tenantId: 't-no', on: '2026-12-10', outcome: 'rimborso' },
        'p1',
        later,
        ids('x'),
      ),
    ).toEqual({ status: 'refused', reason: 'unknown-tenant' });
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-12-11', reason: 'Prova' },
      'p1',
      later,
      ids('r2'),
    );
    expect(await check(store, 'rimborso')).toEqual({ status: 'refused', reason: 'not-closed' });
  });

  it('the payment can still be corrected by hand: the check is capped, no phantom credit', async () => {
    const store = await extra();
    await check(store, 'stessi-soldi');
    const settled = await row(store);
    const late = (await loadAll(store, 'payment', PaymentSchema)).records.find(
      (p) => p.id === 'pay-late',
    );
    if (late === undefined) throw new Error('payment');
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.seed',
        summary: 'x',
        changes: [
          {
            path: recordPath('payment', late.id),
            before: late,
            after: { ...late, rev: 2, deleted: true },
          },
        ],
      },
      later,
      ids('fix-late'),
    );
    const fixed = await row(store);
    expect(fixed.toCheck).toBe(0);
    // The payment taken away: the 30,00 is owed again, never a credit of the tenant.
    expect(fixed.remaining).toBe(settled.remaining);
  });

  it('the undo takes the check back; reopened and closed again it is kept in the history', async () => {
    const store = await extra();
    const saved = await check(store, 'rimborso');
    if (saved.status !== 'saved') throw new Error(saved.status);
    await undoOperation(store, saved.operationId, 'p1', later, ids('u'));
    expect((await row(store)).toCheck).toBe(3000);
    await check(store, 'rimborso');
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-12-11', reason: 'Prova' },
      'p1',
      later,
      ids('r2'),
    );
    expect((await closePeriod(store, QUERY, 'p1', later, ids('c3'))).status).toBe('closed');
    const [record] = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records;
    expect(record?.history?.at(-1)?.flatChecked).toHaveLength(1);
    expect((await row(store)).toCheck).toBe(0);
    expect((await readJournal(store)).operations.map((o) => o.kind)).toContain('period.flat-check');
  });
});

describe('deposit statement and closed periods (B4, F10)', () => {
  it('an older closed period not marked settled is withheld on its own line', async () => {
    // The tenant leaves in March 2027 with 120,00 of the 2025-26 settlement unpaid.
    const store = await setUp('2027-03', 12000);
    const lines = await statement(store);
    expect(lines).toContainEqual({ label: 'Conguaglio 2025-26 non saldato', amount: -12000 });
    // Marked settled by user1: no line any more.
    await markTenantSettled(
      store,
      { apartmentId: 'apt', periodLabel: '2025-26', tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('s'),
    );
    expect((await statement(store)).map((l) => l.label)).not.toContain(
      'Conguaglio 2025-26 non saldato',
    );
  });

  it('finding 6: a closing written without inputs (an older app) still gives the statement', async () => {
    const store = await setUp('2027-03', 12000);
    const close = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records[0];
    if (close === undefined) throw new Error('close');
    // Through the journal, so the folder stays consistent.
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.seed',
        summary: 'x',
        changes: [
          {
            path: recordPath('periodClose', close.id),
            before: close,
            after: { ...close, inputs: undefined },
          },
        ],
      },
      later,
      ids('old'),
    );
    expect(
      (await loadAll(store, 'periodClose', PeriodCloseSchema)).records[0]?.inputs,
    ).toBeUndefined();
    expect(await statement(store)).toContainEqual({
      label: 'Conguaglio 2025-26 non saldato',
      amount: -12000,
    });
  });

  it('#29: a partial mark leaves only what is left on the line, of an older and of the exit period', async () => {
    const partial = (store: MemoryStore) =>
      markTenantSettled(
        store,
        {
          apartmentId: 'apt',
          periodLabel: '2025-26',
          tenantId: 't-a',
          on: '2026-12-01',
          amount: 30000 as never,
        },
        'p1',
        later,
        ids('p'),
      );
    const older = await setUp('2027-03', 55000);
    await partial(older);
    expect(await statement(older)).toContainEqual({
      label: 'Conguaglio 2025-26 non saldato',
      amount: -25000,
    });
    const exit = await setUp('2026-08', 55000, '2026-09');
    expect(await statement(exit)).toContainEqual({ label: 'Conguaglio bollette', amount: -55000 });
    await partial(exit);
    expect(await statement(exit)).toContainEqual({ label: 'Conguaglio bollette', amount: -25000 });
  });

  it('C: the whole due is withheld until marked settled, payments do not offset it; a credit is added', async () => {
    const store = await setUp('2027-03', 12000);
    await put(
      store,
      'payment',
      payment('t-a', '2026-09', 4000, { kind: 'conguaglio', date: isoDate('2026-11-15') }),
      later,
    );
    const lines = await statement(store);
    expect(lines).toContainEqual({ label: 'Conguaglio 2025-26 non saldato', amount: -12000 });
    expect(lines.map((l) => l.label)).not.toContain('Conguaglio 2025-26 già versato');
    const credit = await setUp('2027-03', -5000);
    expect(await statement(credit)).toContainEqual({
      label: 'Conguaglio 2025-26 non saldato',
      amount: 5000,
    });
  });

  it('the supplementary of the closed exit period is one line of its own, also when settled', async () => {
    // The tenant left in August 2026, the period is closed; a late bill of 12,00 for July.
    const store = await setUp('2026-08', 0, '2026-09');
    const late = bill('b-tardiva', '2026-07-01', '2026-07-31', 1200, {
      dueDate: isoDate('2026-11-10'),
    });
    await put(store, 'bill', late, later);
    await put(store, 'match', match(late, 1200), later);
    const supplementary = { label: 'Conguaglio supplementare 2025-26', amount: -1200 };
    const before = await statement(store);
    expect(before.filter((l) => l.label.includes('supplementare'))).toEqual([supplementary]);
    // Nothing was due at the closing; the conguaglio line is that, never today's 12,00 again.
    expect(before).toContainEqual({ label: 'Conguaglio bollette', amount: 0 });
    await markTenantSettled(
      store,
      { apartmentId: 'apt', periodLabel: '2025-26', tenantId: 't-a', on: '2026-10-20' },
      'p1',
      later,
      ids('s'),
    );
    const after = await statement(store);
    expect(after.filter((l) => l.amount === -1200)).toEqual([supplementary]);
  });

  it('a deposit already returned is not changed: the lines are «da richiedere», debts negative', async () => {
    const store = await setUp('2027-03', 12000);
    await put(store, 'payment', depositBack('2027-04-10'), later);
    expect(
      await loadDepositReturn(store, { apartmentId: 'apt', tenantId: 't-a', extraCharges: [] }),
    ).toEqual({
      status: 'refused',
      reason: 'already-returned',
      toRequest: [{ label: 'Conguaglio 2025-26 non saldato', amount: -12000 }],
    });
  });

  it('I: returned on an open calculation, the exit period closed later: its due is «da verificare»', async () => {
    // The tenant left in August 2026; the deposit went back while the period was open (due
    // 100,00), then a bill of 30,00 arrived and the period closed with 130,00 due.
    const store = await setUp('2026-08', 10000, '2026-09', false);
    await put(store, 'payment', depositBack('2026-09-20'), clock);
    const late = bill('b-30', '2026-06-01', '2026-06-30', 3000, { dueDate: isoDate('2026-10-10') });
    await put(store, 'bill', late);
    await put(store, 'match', match(late, 3000));
    expect((await closePeriod(store, QUERY, 'p1', clock, ids('c'))).status).toBe('closed');
    const r = await loadDepositReturn(store, {
      apartmentId: 'apt',
      tenantId: 't-a',
      extraCharges: [],
    });
    expect(r).toEqual({
      status: 'refused',
      reason: 'already-returned',
      // E7: the 9,17 of interest Robin kept (the transfer was the 500,00) mark the closing.
      toRequest: [{ label: 'Conguaglio 2025-26 alla chiusura (da verificare)', amount: -12083 }],
    });
  });

  it('G: settled on the first closing, reopened, 10,00 more, closed again: only 10,00 is withheld', async () => {
    const store = await setUp('2027-03', 12000);
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('s'),
    );
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-12-10', reason: 'Bolletta tardiva' },
      'p1',
      later,
      ids('r'),
    );
    const late = bill('b-10', '2026-03-01', '2026-03-31', 1000, { dueDate: isoDate('2026-12-05') });
    await put(store, 'bill', late, later);
    await put(store, 'match', match(late, 1000), later);
    expect((await closePeriod(store, QUERY, 'p1', later, ids('c2'))).status).toBe('closed');
    const close = (await loadAll(store, 'periodClose', PeriodCloseSchema))
      .records[0] as PeriodClose;
    expect(tenantBalance(close, 't-a', { due: 13000, forfaitIncassato: 30000 })).toMatchObject({
      status: 'differenza',
      due: 13000,
      remaining: 1000,
    });
    const lines = await statement(store);
    expect(lines.filter((l) => l.label.startsWith('Conguaglio 2025-26'))).toEqual([
      { label: 'Conguaglio 2025-26 non saldato', amount: -1000 },
    ]);
    // The files and the dashboard say it, not «da saldare» from zero.
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    expect(buildOwnersWorkbook(loaded.input).sheets[0]?.rows[0]?.[0]).toMatchObject({
      value: expect.stringContaining(
        'saldato fino alla chiusura precedente, differenza da saldare 1',
      ) as unknown,
    });
    const board = await loadDashboard(store, {
      today: isoDate('2027-05-02'),
      settlements: [QUERY],
    });
    expect(board.status === 'computed' && board.apartments[0]?.counts).toMatchObject({
      'conguaglio:differenza-da-saldare': 1,
    });
    // Finding 5: sent, the tenant with only a difference is counted once, not also «da saldare».
    await markPeriodSent(store, { ...QUERY, on: '2027-01-05' }, 'p1', later, ids('sent'));
    const sentInput = await loadExcelInput(store, QUERY);
    if (sentInput.status !== 'ok') throw new Error(sentInput.reason);
    expect(buildOwnersWorkbook(sentInput.input).sheets[0]?.rows[0]?.[0]).toMatchObject({
      value: expect.stringMatching(
        /, inviato il 05\/01\/2027, saldato fino alla chiusura precedente, differenza da saldare 1$/,
      ) as unknown,
    });
    const sentBoard = await loadDashboard(store, {
      today: isoDate('2027-05-02'),
      settlements: [QUERY],
    });
    const counts = sentBoard.status === 'computed' ? sentBoard.apartments[0]?.counts : undefined;
    expect(counts?.['conguaglio:differenza-da-saldare']).toBe(1);
    expect(counts?.['conguaglio:da-saldare']).toBeUndefined();
    // Marking it settled again settles the difference.
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2027-01-10' },
      'p1',
      later,
      ids('s2'),
    );
    expect((await statement(store)).map((l) => l.label)).not.toContain(
      'Conguaglio 2025-26 non saldato',
    );
  });

  it('H: reopened for a flat charge no longer collected, closed again; the statement shows it', async () => {
    // The tenant left in August 2026; the period is closed, then a payment turns out to be 30,00
    // short (the flat charge of May).
    const store = await setUp('2026-08', 0, '2026-09');
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-11-20', reason: 'Forfait di maggio respinto' },
      'p1',
      later,
      ids('r'),
    );
    expect(
      await loadDepositReturn(store, { apartmentId: 'apt', tenantId: 't-a', extraCharges: [] }),
    ).toEqual({ status: 'refused', reason: 'period-reopened' });
    const may = (await loadAll(store, 'payment', PaymentSchema)).records.find(
      (p) => p.forMonth === '2026-05',
    );
    if (may === undefined) throw new Error('payment');
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.seed',
        summary: 'x',
        changes: [
          { path: recordPath('payment', may.id), before: may, after: { ...may, amount: 45000 } },
        ],
      },
      later,
      ids('fix'),
    );
    // A period never closed would refuse; this one closes, with the flat charge on its own line.
    expect((await closePeriod(store, QUERY, 'p1', later, ids('c2'))).status).toBe('closed');
    const close = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records[0];
    expect(close?.snapshot.tenants[0]).toMatchObject({ forfaitNonIncassato: 3000 });
    const lines = await statement(store);
    expect(lines).toContainEqual({ label: 'Forfait non incassato 2025-26', amount: -3000 });
    expect(lines).toContainEqual({ label: 'Conguaglio bollette', amount: 0 });
  });

  it('finding 3: the missing flat charge paid after the new closing is nothing to refund; settled first, da verificare', async () => {
    const store = await reclosed();
    // Before the payment: the missing flat charge is in the main due, not in the supplementary.
    expect(await loadPeriodClosing(store, QUERY, isoDate('2026-12-01'))).toMatchObject({
      tenants: [{ tenantId: 't-a', forfaitDelta: 0, action: 'nessuna' }],
    });
    await paysLate(store);
    expect(await loadPeriodClosing(store, QUERY, isoDate('2026-12-10'))).toMatchObject({
      tenants: [{ tenantId: 't-a', forfaitDelta: -3000, action: 'nessuna' }],
    });
    expect(
      (await statement(store)).filter((l) => l.amount !== 0 && l.label.includes('2025-26')),
    ).toEqual([]);
    // Settled with the flat charge in it, then paid again: more than due, «da verificare» (answer
    // F; fourth round A replaced «da-rimborsare»).
    const settled = await reclosed();
    await markTenantSettled(
      settled,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('s'),
    );
    await paysLate(settled);
    expect(await loadPeriodClosing(settled, QUERY, isoDate('2026-12-10'))).toMatchObject({
      tenants: [{ tenantId: 't-a', forfaitDelta: -3000, action: 'da-verificare', toCheck: 3000 }],
    });
  });

  it('#29 D5 = A: the due drops after a partial mark: the main stays open with the rest to give back', async () => {
    const store = await reclosed();
    const row = async () => {
      const c = await loadPeriodClosing(store, QUERY, isoDate('2026-12-10'));
      if (!('tenants' in c)) throw new Error(c.status);
      return { t: c.tenants[0], unsettled: c.unsettled };
    };
    expect((await row()).t).toMatchObject({ mainRemaining: 3000, mainMarked: 0 });
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01', amount: 2000 as never },
      'p1',
      later,
      ids('p'),
    );
    expect((await row()).t).toMatchObject({ mainRemaining: 1000, mainMarked: 2000 });
    await paysLate(store);
    const after = await row();
    expect(after.t).toMatchObject({ mainRemaining: -2000, mainMarked: 2000 });
    expect(after.unsettled).toEqual(['t-a']);
    // Marked: the 20,00 to give back are settled and the period is saldato.
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-02' },
      'p1',
      later,
      ids('q'),
    );
    expect((await row()).unsettled).toEqual([]);
  });

  it('#29 D4 = A: a partial mark counts as «già versato»: the conguaglio payments stop being subtracted', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    await put(
      store,
      'payment',
      payment('t-a', '2026-09', 30000, { kind: 'conguaglio', date: isoDate('2026-11-15') }),
      later,
    );
    const before = await statement(store);
    expect(before.map((l) => l.label)).toContain('Conguaglio già versato');
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01', amount: 30000 as never },
      'p1',
      later,
      ids('p'),
    );
    const after = await statement(store);
    expect(after).toContainEqual({ label: 'Conguaglio bollette', amount: -25000 });
    expect(after.map((l) => l.label)).not.toContain('Conguaglio già versato');
  });

  it('D: a supplementary marked settled is not withheld; a later difference is', async () => {
    const store = await setUp('2026-08', 0, '2026-09');
    const late = bill('b-tardiva', '2026-07-01', '2026-07-31', 1200, {
      dueDate: isoDate('2026-11-10'),
    });
    await put(store, 'bill', late, later);
    await put(store, 'match', match(late, 1200), later);
    expect(
      await markTenantSettled(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-11-25', supplementary: true },
        'p1',
        later,
        ids('sup'),
      ),
    ).toMatchObject({ status: 'saved' });
    expect((await statement(store)).filter((l) => l.label.includes('supplementare'))).toEqual([]);
    const more = bill('b-tardiva-2', '2026-06-01', '2026-06-30', 500, {
      dueDate: isoDate('2026-11-12'),
    });
    await put(store, 'bill', more, later);
    await put(store, 'match', match(more, 500), later);
    expect((await statement(store)).filter((l) => l.label.includes('supplementare'))).toEqual([
      { label: 'Conguaglio supplementare 2025-26 da saldare', amount: -500 },
    ]);
  });

  it('a reopened period of the tenant refuses the statement (prudent)', async () => {
    const store = await setUp('2027-03', 12000);
    await reopenPeriod(
      store,
      { apartmentId: 'apt', periodLabel: '2025-26', on: '2027-05-01', reason: 'Correzione' },
      'p1',
      later,
      ids('r'),
    );
    expect(
      await loadDepositReturn(store, { apartmentId: 'apt', tenantId: 't-a', extraCharges: [] }),
    ).toEqual({ status: 'refused', reason: 'period-reopened' });
  });

  // Fourth round, findings A and B: what the closing says and what the deposit withholds agree.
  // Columns: main settled, flat charge paid after closing 2 (cents), closing action and amount
  // «da verificare», deposit lines of the period, deposit «da verificare» amount.
  const matrix: [boolean, number, string, number, { label: string; amount: number }[], number][] = [
    [false, 0, 'nessuna', 0, [{ label: 'Forfait non incassato 2025-26', amount: -3000 }], 0],
    [false, 1500, 'nessuna', 0, [{ label: 'Forfait non incassato 2025-26', amount: -1500 }], 0],
    [false, 3000, 'nessuna', 0, [], 0],
    // Only 30,00 of a 40,00 payment is flat charge (the month's due): as 30,00; the other 10,00
    // cover no month and are a credit to give back (B5 c).
    [
      false,
      4000,
      'nessuna',
      0,
      [{ label: 'Canone versato in più 2025-26 (da rimborsare)', amount: 1000 }],
      0,
    ],
    [true, 0, 'nessuna', 0, [], 0],
    [true, 1500, 'da-verificare', 1500, [], 1500],
    [true, 3000, 'da-verificare', 3000, [], 3000],
    [
      true,
      4000,
      'da-verificare',
      3000,
      [{ label: 'Canone versato in più 2025-26 (da rimborsare)', amount: 1000 }],
      3000,
    ],
  ];
  for (const [settledMain, paid, action, toCheck, lines, depositToCheck] of matrix) {
    it(`A, B: main ${settledMain ? 'settled' : 'not settled'}, ${String(paid / 100)} paid after: closing and deposit agree`, async () => {
      const store = await reclosed();
      if (settledMain) {
        await markTenantSettled(
          store,
          { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
          'p1',
          later,
          ids('s'),
        );
      }
      if (paid > 0) await paysLate(store, paid);
      const closing = await loadPeriodClosing(store, QUERY, isoDate('2026-12-10'));
      expect(closing).toMatchObject({ tenants: [{ action, toCheck, total: 0 }] });
      const r = await loadDepositReturn(store, {
        apartmentId: 'apt',
        tenantId: 't-a',
        extraCharges: [],
      });
      if (r.status !== 'computed') throw new Error(r.reason);
      expect(
        r.statement.lines.filter((l) => l.label.includes('2025-26') || l.label.includes('Forfait')),
      ).toEqual(lines);
      expect(r.toCheck.reduce((sum, l) => sum + l.amount, 0)).toBe(depositToCheck);
    });
  }

  it('A: the files say «da verificare» for the flat charge collected beyond what was due', async () => {
    const store = await reclosed();
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('s'),
    );
    await paysLate(store);
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    expect(buildOwnersWorkbook(loaded.input).sheets[0]?.rows[0]?.[0]).toMatchObject({
      value: expect.stringContaining('forfait incassato in più, da verificare') as unknown,
    });
  });

  it('B: 30,00 paid, nothing to settle: the supplementary mark is refused and nothing is withheld', async () => {
    const store = await reclosed();
    await paysLate(store);
    expect(
      await markTenantSettled(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-12-10', supplementary: true },
        'p1',
        later,
        ids('sup'),
      ),
    ).toEqual({ status: 'refused', reason: 'no-supplementary' });
    expect((await statement(store)).filter((l) => l.label.includes('Forfait'))).toEqual([]);
  });

  it("fifth round: the reviewer's mixed scenario S0–S6 (one computation, no automatic credit)", async () => {
    const store = await reclosed();
    const step = async () => {
      const closing = await loadPeriodClosing(store, QUERY, isoDate('2026-12-10'));
      const row = closing.status === 'closed' ? closing.tenants[0] : undefined;
      const r = await loadDepositReturn(store, {
        apartmentId: 'apt',
        tenantId: 't-a',
        extraCharges: [],
      });
      if (r.status !== 'computed') throw new Error(r.reason);
      const lines = r.statement.lines.filter(
        (l) => l.label !== 'Caparra' && l.label !== 'Interessi legali' && l.amount !== 0,
      );
      return {
        action: row?.action,
        remaining: row?.remaining,
        toCheck: r.toCheck.reduce((sum, l) => sum + l.amount, 0),
        lines,
      };
    };
    const seen = [];
    seen.push(await step()); // S0: closing 2 with 30,00 of the May flat charge missing
    const late = (id: string, amount: number, month: string) => [
      bill(id, `${month}-01`, `${month}-28`, amount, { dueDate: isoDate('2026-11-10') }),
    ];
    for (const b of late('b-12', 1200, '2026-07')) {
      await put(store, 'bill', b, later);
      await put(store, 'match', match(b, 1200, { transactionId: 'tx-12' }), later);
    }
    seen.push(await step()); // S1: late bill 12,00
    await paysLate(store);
    seen.push(await step()); // S2: the tenant pays the missing 30,00
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('m'),
    );
    seen.push(await step()); // S3: main marked settled
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-02', supplementary: true },
      'p1',
      later,
      ids('s'),
    );
    seen.push(await step()); // S4: supplementary marked settled (12,00)
    for (const b of late('b-5', 500, '2026-06')) {
      await put(store, 'bill', b, later);
      await put(store, 'match', match(b, 500, { transactionId: 'tx-5' }), later);
    }
    seen.push(await step()); // S5: late bill 5,00
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-12-20', reason: 'Prova' },
      'p1',
      later,
      ids('r-s6'),
    );
    expect((await closePeriod(store, QUERY, 'p1', later, ids('c3'))).status).toBe('closed');
    seen.push(await step()); // S6: reopened and closed again, nothing changed
    console.log(seen.map((x, i) => `S${String(i)} ${JSON.stringify(x)}`).join('\n'));
    expect(seen.map((x) => [x.remaining, x.toCheck])).toEqual([
      [3000, 0],
      [4200, 0],
      [1200, 0],
      [1200, 0],
      [0, 0],
      [500, 0],
      [500, 0],
    ]);
    expect(seen[6]?.lines).toEqual([{ label: 'Conguaglio bollette', amount: -500 }]);
  });

  it('final review: with flat charge to check, the owner can still mark the supplementary and the main settled', async () => {
    const store = await reclosed();
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('m'),
    );
    await paysLate(store); // the missing 30,00 again: «da verificare»
    const b = bill('b-10', '2026-07-01', '2026-07-28', 1000, { dueDate: isoDate('2026-11-10') });
    await put(store, 'bill', b, later);
    await put(store, 'match', match(b, 1000, { transactionId: 'tx-10' }), later);
    const row = async () => {
      const c = await loadPeriodClosing(store, QUERY, isoDate('2026-12-10'));
      return c.status === 'closed' ? c.tenants[0] : undefined;
    };
    expect(await row()).toMatchObject({ remaining: 1000, toCheck: 3000 });
    // The tenant pays the 10,00; the owner marks the supplementary settled.
    expect(
      await markTenantSettled(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-12-12', supplementary: true },
        'p1',
        later,
        ids('s'),
      ),
    ).toMatchObject({ status: 'saved' });
    expect(await row()).toMatchObject({ remaining: 0, toCheck: 3000 });
    // A main mark again is allowed too, and the extra stays to check (never folded in).
    expect(
      await markTenantSettled(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-12-13' },
        'p1',
        later,
        ids('m2'),
      ),
    ).toMatchObject({ status: 'saved' });
    expect(await row()).toMatchObject({ remaining: 0, toCheck: 3000 });
    const r = await loadDepositReturn(store, {
      apartmentId: 'apt',
      tenantId: 't-a',
      extraCharges: [],
    });
    if (r.status !== 'computed') throw new Error(r.reason);
    expect(r.statement.lines.filter((l) => l.label.includes('2025-26') && l.amount !== 0)).toEqual(
      [],
    );
    expect(r.toCheck.reduce((sum, l) => sum + l.amount, 0)).toBe(3000);
  });

  it('a main mark again while a supplementary is left is refused: use --supplementare', async () => {
    const store = await setUp('2026-08', 0, '2026-09');
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-11-25' },
      'p1',
      later,
      ids('m'),
    );
    const b = bill('b-10', '2026-07-01', '2026-07-28', 1000, { dueDate: isoDate('2026-11-10') });
    await put(store, 'bill', b, later);
    await put(store, 'match', match(b, 1000, { transactionId: 'tx-10' }), later);
    expect(
      await markTenantSettled(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-12-10' },
        'p1',
        later,
        ids('m2'),
      ),
    ).toEqual({ status: 'refused', reason: 'use-supplementary', amount: 1000 });
    // Nothing left of the supplementary: the date of the mark can still change.
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-10', supplementary: true },
      'p1',
      later,
      ids('s'),
    );
    expect(
      await markTenantSettled(
        store,
        { ...QUERY, tenantId: 't-a', on: '2026-12-11' },
        'p1',
        later,
        ids('m3'),
      ),
    ).toMatchObject({ status: 'saved' });
  });
});

describe('#31: the marks the return of the deposit writes (E5, E8, D1 = A, D3 = B, D4 = A)', () => {
  const lateBill = async (store: MemoryStore, amount: number) => {
    const late = bill('b-tardiva', '2026-07-01', '2026-07-31', amount, {
      dueDate: isoDate('2026-11-10'),
    });
    await put(store, 'bill', late, later);
    await put(store, 'match', match(late, amount), later);
  };
  const parts = (pool: number, transferred = 0, others = 0): DepositParts => ({
    pool: cents(pool),
    others: cents(others),
    transferred: cents(transferred),
    kept: false,
    exit: { label: '2025-26', from: yearMonth('2025-10'), to: yearMonth('2026-09') },
  });
  /** The exit closing and today's calculation of t-a, as the return would read them. */
  const seen = async (store: MemoryStore) => {
    const close = (await loadAll(store, 'periodClose', PeriodCloseSchema))
      .records[0] as PeriodClose;
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    return { close, now: tenantNow(loaded.input, calcConguaglio(loaded.input), close, 't-a') };
  };
  const marks = async (
    store: MemoryStore,
    pool: number,
    extra: { transferred?: number; paid?: number; excessMoved?: number; others?: number } = {},
  ) => {
    const { close, now } = await seen(store);
    return depositMarks(close, 't-a', {
      now: { ...now, excessMoved: now.excessMoved + (extra.excessMoved ?? 0) },
      paid: cents(extra.paid ?? 0),
      parts: parts(pool, extra.transferred, extra.others),
      on: isoDate('2026-12-01'),
    });
  };
  const entry = { tenantId: 't-a', on: isoDate('2026-12-01'), deposit: true as const };

  it('E5: 502 of 550 is a partial mark of the main; 48 are left', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    const result = await marks(store, 50200);
    expect(result?.fields.settled).toEqual([{ ...entry, amount: 50200, partial: true }]);
    expect(result?.left).toEqual({ main: 4800, supplementary: 0 });
  });

  it('the deposit covers all: the full mark is the one markTenantSettled writes', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    const result = await marks(store, 100200, { transferred: 42200 });
    expect(result?.left).toEqual({ main: 0, supplementary: 0 });
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('m'),
    );
    const written = (await seen(store)).close.settled;
    expect(result?.fields.settled).toEqual([
      { ...entry, amount: 55000, flatCollected: expect.any(Number) },
    ]);
    expect(result?.fields.settled?.[0]?.flatCollected).toBe(written?.[0]?.flatCollected);
  });

  it('D4 = A: 100,00 paid before count with the deposit: 400,00 marked, 150,00 left', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    const result = await marks(store, 30000, { paid: 10000 });
    expect(result?.fields.settled).toEqual([{ ...entry, amount: 40000, partial: true }]);
    expect(result?.left).toEqual({ main: 15000, supplementary: 0 });
    // The deposit covers the 450 owed net: the mark is the whole of it.
    const all = await marks(store, 45000, { paid: 10000 });
    expect(all?.fields.settled).toEqual([
      { ...entry, amount: 55000, flatCollected: expect.any(Number) },
    ]);
  });

  it('opposite signs with payments counted: the credit is marked whole, the main by cover plus offset (final review, minor 9)', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    const part = await marks(store, 30000, { paid: 10000, excessMoved: 2000 });
    expect(part?.fields.settled).toEqual([{ ...entry, amount: 42000, partial: true }]);
    expect(part?.fields.supplementarySettled).toEqual([{ ...entry, amount: -2000 }]);
    expect(part?.left).toEqual({ main: 13000, supplementary: 0 });
    const all = await marks(store, 43000, { paid: 10000, excessMoved: 2000 });
    expect(all?.fields.settled).toEqual([
      { ...entry, amount: 55000, flatCollected: expect.any(Number) },
    ]);
    expect(all?.left).toEqual({ main: 0, supplementary: 0 });
  });

  it('I1: once a supplementary mark exists the payments stop counting, as in the statement', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    await lateBill(store, 5000);
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-11-30', supplementary: true },
      'p1',
      later,
      ids('s'),
    );
    const result = await marks(store, 30000, { paid: 10000 });
    expect(result?.fields.settled).toEqual([{ ...entry, amount: 30000, partial: true }]);
    expect(result?.left).toEqual({ main: 25000, supplementary: 0 });
  });

  it('E2 (round 2): a payment for main and supplementary together marks both, never more than the total', async () => {
    const whole = (amount: number) => [{ ...entry, amount, flatCollected: expect.any(Number) }];
    const debt = await setUp('2026-08', 30000, '2026-09');
    await lateBill(debt, 5000);
    for (const paid of [35000, 40000]) {
      const result = await marks(debt, 0, { paid });
      expect(result?.fields.settled).toEqual(whole(30000));
      expect(result?.fields.supplementarySettled).toEqual([{ ...entry, amount: 5000 }]);
      expect(result?.left).toEqual({ main: 0, supplementary: 0 });
    }
    const credit = await setUp('2026-08', -20000, '2026-09');
    const both = await marks(credit, 0, { paid: -25000, excessMoved: 5000 });
    expect(both?.fields.settled).toEqual(whole(-20000));
    expect(both?.fields.supplementarySettled).toEqual([{ ...entry, amount: -5000 }]);
    expect(both?.left).toEqual({ main: 0, supplementary: 0 });
    // M6: no supplementary, 250 given back on a credit of 200: the whole credit, the rest a payment.
    const only = await marks(credit, 0, { paid: -25000 });
    expect(only?.fields.settled).toEqual(whole(-20000));
    expect(only?.fields.supplementarySettled).toBeUndefined();
    expect(only?.left).toEqual({ main: 0, supplementary: 0 });
  });

  it('D3 = B: the main first, then the supplementary of the exit period', async () => {
    const store = await setUp('2026-08', 40000, '2026-09');
    await lateBill(store, 5000);
    const both = await marks(store, 50000);
    expect(both?.fields.settled).toEqual([
      { ...entry, amount: 40000, flatCollected: expect.any(Number) },
    ]);
    expect(both?.fields.supplementarySettled).toEqual([{ ...entry, amount: 5000 }]);
    expect(both?.left).toEqual({ main: 0, supplementary: 0 });
    const some = await marks(store, 42000);
    expect(some?.fields.supplementarySettled).toEqual([{ ...entry, amount: 2000 }]);
    expect(some?.left).toEqual({ main: 0, supplementary: 3000 });
  });

  it('a credit of the tenant: never more than was transferred', async () => {
    const store = await setUp('2026-08', -20000, '2026-09');
    const half = await marks(store, 100000, { transferred: 107000 });
    expect(half?.fields.settled).toEqual([{ ...entry, amount: -7000, partial: true }]);
    expect(half?.left).toEqual({ main: -13000, supplementary: 0 });
    expect(await marks(store, 100000, { transferred: 100000 })).toBeUndefined();
  });

  it('C1: a credit in the main and one in the supplementary share the one transfer', async () => {
    const store = await setUp('2026-08', -20000, '2026-09');
    // The supplementary credit of 50,00 (rent excess moved into the closed months).
    const result = await marks(store, 100000, { transferred: 120000, excessMoved: 5000 });
    expect(result?.fields.settled).toEqual([
      { ...entry, amount: -20000, flatCollected: expect.any(Number) },
    ]);
    expect(result?.fields.supplementarySettled).toBeUndefined();
    expect(result?.left).toEqual({ main: 0, supplementary: -5000 });
    const more = await marks(store, 100000, { transferred: 125000, excessMoved: 5000 });
    expect(more?.fields.supplementarySettled).toEqual([{ ...entry, amount: -5000 }]);
  });

  it('I2: a debt and a credit net as the statement total: covered together, both are marked', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    // Main 550,00 owed, supplementary 50,00 credit, caparra 500,00: the statement total is 0.
    const all = await marks(store, 50000, { excessMoved: 5000 });
    expect(all?.fields.settled).toEqual([
      { ...entry, amount: 55000, flatCollected: expect.any(Number) },
    ]);
    expect(all?.fields.supplementarySettled).toEqual([{ ...entry, amount: -5000 }]);
    expect(all?.left).toEqual({ main: 0, supplementary: 0 });
    // Not covered: the kept money covers the net 500 first; the credit is marked whole and
    // adds to the main: 400 + 50.
    const less = await marks(store, 40000, { excessMoved: 5000 });
    expect(less?.fields.settled).toEqual([{ ...entry, amount: 45000, partial: true }]);
    expect(less?.fields.supplementarySettled).toEqual([{ ...entry, amount: -5000 }]);
    expect(less?.left).toEqual({ main: 10000, supplementary: 0 });
  });

  it('M1: a main with nothing left, not marked yet, gets its full mark of 0', async () => {
    const store = await setUp('2026-08', 0, '2026-09');
    const result = await marks(store, 50000);
    expect(result?.fields.settled).toEqual([
      { ...entry, amount: 0, flatCollected: expect.any(Number) },
    ]);
  });

  it('undefined: nothing covered, nothing left, or a deposit mark already there (history too)', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    expect(await marks(store, 0)).toBeUndefined();
    expect(await marks(store, 50000, { transferred: 50000 })).toBeUndefined();
    const { close, now } = await seen(store);
    const input = {
      now,
      paid: cents(0),
      parts: parts(50200),
      on: isoDate('2026-12-01'),
    };
    const done = { ...entry, amount: cents(50200), partial: true as const };
    expect(depositMarks({ ...close, settled: [done] }, 't-a', input)).toBeUndefined();
    expect(
      depositMarks(
        {
          ...close,
          history: [
            {
              closedAt: close.closedAt,
              engineVersion: close.engineVersion,
              snapshot: close.snapshot,
              settled: [done],
              reopened: { on: isoDate('2026-12-02'), reason: 'x' },
            },
          ],
        },
        't-a',
        input,
      ),
    ).toBeUndefined();
    // A closing with nothing left to mark: marked all by user1.
    await markTenantSettled(
      store,
      { ...QUERY, tenantId: 't-a', on: '2026-12-01' },
      'p1',
      later,
      ids('m'),
    );
    expect(await marks(store, 50200)).toBeUndefined();
  });

  it('I3: `others` leaves out the conguaglio payments and the exit supplementary, from the data', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    await put(
      store,
      'payment',
      payment('t-a', '2026-09', 30000, { kind: 'conguaglio', date: isoDate('2026-11-15') }),
      later,
    );
    await lateBill(store, 1200);
    const ask = () =>
      depositParts(store, { apartmentId: 'apt', tenantId: 't-a', today: isoDate('2026-12-01') });
    // The statement does carry both lines; neither is an «altro».
    const lines = await statement(store);
    expect(lines.map((l) => l.label)).toEqual(
      expect.arrayContaining(['Conguaglio già versato', 'Conguaglio supplementare 2025-26']),
    );
    expect(await ask()).toMatchObject({ others: 0, transferred: 0 });
  });

  it('R2-2: the credit offsets the debt: marked whole, the debt by what is covered plus it', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    // Main 550,00, supplementary -50,00, caparra 400,00, charges 30,00 still to ask.
    const a = await marks(store, 40000, { excessMoved: 5000, others: 3000 });
    expect(a?.fields.settled).toEqual([{ ...entry, amount: 45000, partial: true }]);
    expect(a?.fields.supplementarySettled).toEqual([{ ...entry, amount: -5000 }]);
    expect(a?.left).toEqual({ main: 10000, supplementary: 0 });
    // Kept money is 40,00 of a net 50,00.
    const small = await setUp('2026-08', 10000, '2026-09');
    const b = await marks(small, 100000, { excessMoved: 5000, transferred: 96000, others: 3000 });
    expect(b?.fields.settled).toEqual([{ ...entry, amount: 9000, partial: true }]);
    expect(b?.fields.supplementarySettled).toEqual([{ ...entry, amount: -5000 }]);
    expect(b?.left).toEqual({ main: 1000, supplementary: 0 });
    // The mirror: a credit in the main, a debt in the supplementary.
    const mirror = await setUp('2026-08', -5000, '2026-09');
    const c = await marks(mirror, 100000, {
      excessMoved: -10000,
      transferred: 96000,
      others: 3000,
    });
    expect(c?.fields.settled).toEqual([
      { ...entry, amount: -5000, flatCollected: expect.any(Number) },
    ]);
    expect(c?.fields.supplementarySettled).toEqual([{ ...entry, amount: 9000 }]);
    expect(c?.left).toEqual({ main: 0, supplementary: 1000 });
  });

  it('R2-1: a short transfer is not marked; the flat charge missing is not in `others`', async () => {
    // Main -200,00, supplementary +50,00, caparra 1.000,00, transfer 1.120,00 (30,00 short of net).
    const credit = await setUp('2026-08', -20000, '2026-09');
    const a = await marks(credit, 100000, { excessMoved: -5000, transferred: 112000 });
    expect(a?.fields.settled).toEqual([{ ...entry, amount: -17000, partial: true }]);
    expect(a?.fields.supplementarySettled).toEqual([{ ...entry, amount: 5000 }]);
    expect(a?.left).toEqual({ main: -3000, supplementary: 0 });
    // Main 550,00, supplementary -600,00: the statement is 1.050,00, 20,00 are transferred short.
    const debt = await setUp('2026-08', 55000, '2026-09');
    const b = await marks(debt, 100000, { excessMoved: 60000, transferred: 102000 });
    expect(b?.fields.settled).toEqual([
      { ...entry, amount: 55000, flatCollected: expect.any(Number) },
    ]);
    expect(b?.fields.supplementarySettled).toEqual([{ ...entry, amount: -57000 }]);
    expect(b?.left).toEqual({ main: 0, supplementary: -3000 });
    // From a store: the statement shows «Forfait non incassato», yet `others` is 0.
    const store = await reclosed();
    expect((await statement(store)).map((l) => l.label)).toContain('Forfait non incassato 2025-26');
    expect(
      await depositParts(store, {
        apartmentId: 'apt',
        tenantId: 't-a',
        today: isoDate('2026-12-01'),
      }),
    ).toMatchObject({ others: 0 });
  });

  it('R3: a net credit with `others`: the debt part is offset, the credit part is paid by the transfer', async () => {
    const credit = await setUp('2026-08', -20000, '2026-09');
    const short = await marks(credit, 100000, {
      excessMoved: -5000,
      transferred: 111900,
      others: 3000,
    });
    expect(short?.fields.supplementarySettled).toEqual([{ ...entry, amount: 5000 }]);
    expect(short?.fields.settled).toEqual([{ ...entry, amount: -19900, partial: true }]);
    expect(short?.left).toEqual({ main: -100, supplementary: 0 });
    const paid = await marks(credit, 100000, {
      excessMoved: -5000,
      transferred: 112000,
      others: 3000,
    });
    expect(paid?.fields.supplementarySettled).toEqual([{ ...entry, amount: 5000 }]);
    expect(paid?.fields.settled).toEqual([
      { ...entry, amount: -20000, flatCollected: expect.any(Number) },
    ]);
    expect(paid?.left).toEqual({ main: 0, supplementary: 0 });
    // The mirror: a debt in the main, a credit in the supplementary.
    const mirror = await setUp('2026-08', 5000, '2026-09');
    const m = await marks(mirror, 100000, {
      excessMoved: 20000,
      transferred: 111900,
      others: 3000,
    });
    expect(m?.fields.settled).toEqual([
      { ...entry, amount: 5000, flatCollected: expect.any(Number) },
    ]);
    expect(m?.fields.supplementarySettled).toEqual([{ ...entry, amount: -19900 }]);
    expect(m?.left).toEqual({ main: 0, supplementary: -100 });
    const mAll = await marks(mirror, 100000, {
      excessMoved: 20000,
      transferred: 112000,
      others: 3000,
    });
    expect(mAll?.fields.supplementarySettled).toEqual([{ ...entry, amount: -20000 }]);
    expect(mAll?.left).toEqual({ main: 0, supplementary: 0 });
  });
});

describe('#31: the return from the bank writes the mark in the same operation (Task 5)', () => {
  const give = async (
    store: MemoryStore,
    id: string,
    amount: number,
    extra: {
      kind?: 'caparra' | 'altro' | 'conguaglio';
      split?: { caparra: number; conguaglio: number };
      forMonth?: string;
      date?: string;
    } = {},
  ) => {
    await put(store, 'transaction', {
      id,
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      accountId: 'acc-apt',
      date: extra.date ?? '2026-12-01',
      amount,
      description: 'BONIFICO INVENTATO',
      statementHash: 's',
      counterparty: { name: 'Nome Inventato' },
    });
    const split = extra.split;
    return confirmTenantOutgoing(
      store,
      {
        proposalId: `p-uscita-${id}`,
        tenantId: 't-a',
        kind: extra.kind ?? 'caparra',
        forMonth: yearMonth(extra.forMonth ?? '2026-08'),
        ...(split === undefined
          ? {}
          : { split: { caparra: cents(split.caparra), conguaglio: cents(split.conguaglio) } }),
      },
      'p1',
      later,
      ids(`o-${id}`),
    );
  };
  const withAccount = async (debt: number, close = true) => {
    const store = await setUp('2026-08', debt, '2026-09', close);
    await put(store, 'account', {
      id: 'acc-apt',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      label: 'Conto',
      bankProfileId: 'bp',
    });
    return { store };
  };
  // Caparra 500,00 and legal interest 9,17: the pool of the fixture is 50917.
  const stateOf = async (store: MemoryStore) =>
    ((await loadPeriodClosing(store, QUERY, isoDate('2026-12-02'))) as { state: string }).state;
  const closeOf = async (store: MemoryStore) =>
    (await loadAll(store, 'periodClose', PeriodCloseSchema)).records[0] as PeriodClose;

  it('the deposit covers all: the whole mark with the payment, two changes; the undo takes both', async () => {
    const { store } = await withAccount(30000);
    await markPeriodSent(store, { ...QUERY, on: '2026-11-30' }, 'p1', later, ids('sent'));
    const before = await closeOf(store);
    const result = await give(store, 'x', -20917);
    expect(result).toMatchObject({
      status: 'confirmed',
      settlement: { periodLabel: '2025-26', left: { main: 0, supplementary: 0 } },
    });
    expect(await stateOf(store)).toBe('saldato');
    if (result.status !== 'confirmed') throw new Error('refused');
    const op = (await readJournal(store)).operations.find((o) => o.id === result.operationId);
    expect(op?.changes).toHaveLength(2);
    expect((await closeOf(store)).settled).toEqual([
      {
        tenantId: 't-a',
        on: '2026-12-01',
        deposit: true,
        amount: 30000,
        flatCollected: expect.any(Number) as number,
      },
    ]);
    await undoOperation(store, result.operationId, 'p1', later, ids('u'));
    expect(await closeOf(store)).toEqual({ ...before, rev: expect.any(Number) as number });
    expect(await stateOf(store)).toBe('inviato');
    expect(
      (await loadAll(store, 'payment', PaymentSchema)).records.some((p) => p.id === 'pay-x-1'),
    ).toBe(false);
  });

  it('the deposit does not cover: a partial mark; a second transfer or another kind marks nothing', async () => {
    const { store } = await withAccount(55000);
    await markPeriodSent(store, { ...QUERY, on: '2026-11-30' }, 'p1', later, ids('sent'));
    const result = await give(store, 'x', -100);
    expect(result).toMatchObject({
      status: 'confirmed',
      settlement: {
        periodLabel: '2025-26',
        left: { main: 4183, supplementary: 0 },
      },
    });
    expect((await closeOf(store)).settled).toEqual([
      { tenantId: 't-a', on: '2026-12-01', deposit: true, amount: 50817, partial: true },
    ]);
    expect(await stateOf(store)).toBe('inviato');
    const again = await give(store, 'y', -200);
    expect(again.status === 'confirmed' && again.settlement).toBeUndefined();
    const other = await withAccount(55000);
    const altro = await give(other.store, 'z', -100, { kind: 'altro' });
    expect(altro.status === 'confirmed' && altro.settlement).toBeUndefined();
    expect((await closeOf(other.store)).settled).toBeUndefined();
    const congu = await give(other.store, 'w', -100, { kind: 'conguaglio' });
    expect(congu.status === 'confirmed' && congu.settlement).toBeUndefined();
  });

  it('a credit paid with a split: the whole credit is marked with the deposit flag', async () => {
    const { store } = await withAccount(-20000);
    const before = await closeOf(store);
    const result = await give(store, 'x', -70000, { split: { caparra: 50000, conguaglio: 20000 } });
    expect(result).toMatchObject({ status: 'confirmed', settlement: { left: { main: 0 } } });
    expect((await closeOf(store)).settled).toMatchObject([{ amount: -20000, deposit: true }]);
    if (result.status !== 'confirmed') throw new Error('refused');
    await undoOperation(store, result.operationId, 'p1', later, ids('u'));
    expect(await closeOf(store)).toEqual({ ...before, rev: expect.any(Number) as number });
  });

  it('the exit period not closed: no mark, settlement.atClosing (E7, Task 7)', async () => {
    const { store } = await withAccount(30000, false);
    const result = await give(store, 'x', -40000);
    expect(result).toMatchObject({
      status: 'confirmed',
      settlement: { periodLabel: '2025-26', atClosing: true },
    });
    if (result.status !== 'confirmed') throw new Error('refused');
    const op = (await readJournal(store)).operations.find((o) => o.id === result.operationId);
    expect(op?.changes).toHaveLength(1);
  });

  it('a later operation on the closing is a dependent; with cascade both go', async () => {
    const { store } = await withAccount(30000);
    const result = await give(store, 'x', -20917);
    if (result.status !== 'confirmed') throw new Error('refused');
    await markPeriodSent(store, { ...QUERY, on: '2026-12-02' }, 'p1', later, ids('s'));
    await expect(
      undoOperation(store, result.operationId, 'p1', later, ids('u')),
    ).rejects.toMatchObject({ reason: 'has-dependents' });
    await undoOperation(store, result.operationId, 'p1', later, ids('u2'), { cascade: true });
    const close = await closeOf(store);
    expect(close.settled).toBeUndefined();
    expect(close.sentOn).toBeUndefined();
  });

  it('I2: a split whose conguaglio counts in another period does not pay the credit here', async () => {
    const { store } = await withAccount(-20000);
    const result = await give(store, 'x', -70000, {
      split: { caparra: 50000, conguaglio: 20000 },
      forMonth: '2026-11',
    });
    expect(result.status === 'confirmed' && result.settlement).toBeUndefined();
    expect((await closeOf(store)).settled).toBeUndefined();
  });

  it('M6: a conguaglio payment above the credit is a payment, the mark is the whole credit', async () => {
    const { store } = await withAccount(-20000);
    const result = await give(store, 'x', -75000, { split: { caparra: 50000, conguaglio: 25000 } });
    expect(result).toMatchObject({
      status: 'confirmed',
      settlement: { left: { main: 0, supplementary: 0 } },
    });
    expect((await closeOf(store)).settled).toEqual([
      {
        tenantId: 't-a',
        on: '2026-12-01',
        deposit: true,
        amount: -20000,
        flatCollected: expect.any(Number) as number,
      },
    ]);
  });

  it('I1: a stay without end whose contract ended: the mark is written with the clock date', async () => {
    const store = await setUp('2026-08', 30000, '2026-08', true, false);
    await put(store, 'account', {
      id: 'acc-apt',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      label: 'Conto',
      bankProfileId: 'bp',
    });
    const result = await give(store, 'x', -20000, { date: '2026-08-20' });
    expect(result).toMatchObject({ status: 'confirmed', settlement: { left: { main: 0 } } });
    expect((await closeOf(store)).settled).toMatchObject([{ amount: 30000, deposit: true }]);
  });

  it('a tenant who is not leaving: no mark, no settlement', async () => {
    const store = await setUp('2026-08', 30000, '2030-09', false, false);
    await put(store, 'account', {
      id: 'acc-apt',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      label: 'Conto',
      bankProfileId: 'bp',
    });
    const result = await give(store, 'x', -20000);
    expect(result.status === 'confirmed' && result.settlement).toBeUndefined();
  });
});

describe('#31: «Caparra trattenuta» records the return at 0 and the mark (E6, Task 6)', () => {
  const keep = (store: MemoryStore, on = '2026-12-01', today = '2026-12-02') =>
    keepDeposit(
      store,
      { apartmentId: 'apt', tenantId: 't-a', on: isoDate(on), today: isoDate(today) },
      'p1',
      later,
      ids('keep'),
    );
  const closeOf = async (store: MemoryStore) =>
    (await loadAll(store, 'periodClose', PeriodCloseSchema)).records[0] as PeriodClose;
  const paymentsOf = async (store: MemoryStore) =>
    (await loadAll(store, 'payment', PaymentSchema)).records;
  const checkOf = async (store: MemoryStore) =>
    depositChecks({
      tenancies: (await loadAll(store, 'tenancy', TenancySchema)).records,
      payments: await paymentsOf(store),
    })[0];

  it('a debt above the deposit: a partial mark of the pool, the rest left; one undo takes both', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    const before = await closeOf(store);
    const result = await keep(store);
    expect(result).toMatchObject({
      status: 'kept',
      paymentId: 'pay-trattenuta-apt-t-a',
      settlement: { periodLabel: '2025-26', left: { main: 4083, supplementary: 0 } },
    });
    if (result.status !== 'kept') throw new Error('refused');
    expect((await paymentsOf(store)).find((p) => p.id === 'pay-trattenuta-apt-t-a')).toMatchObject({
      amount: 0,
      kind: 'caparra',
      source: 'manual',
      confirmed: true,
      date: '2026-12-01',
      note: 'Caparra trattenuta',
    });
    expect((await closeOf(store)).settled).toEqual([
      { tenantId: 't-a', on: '2026-12-01', deposit: true, amount: 50917, partial: true },
    ]);
    const op = (await readJournal(store)).operations.find((o) => o.id === result.operationId);
    expect(op).toMatchObject({ kind: 'deposit.keep' });
    expect(op?.changes).toHaveLength(2);
    // Recognised as returned: kept, and the statement says so.
    expect(await checkOf(store)).toMatchObject({ kept: true, returned: 0 });
    expect(
      await loadDepositReturn(store, {
        apartmentId: 'apt',
        tenantId: 't-a',
        extraCharges: [],
        today: isoDate('2026-12-02'),
      }),
    ).toMatchObject({ status: 'refused', reason: 'already-returned' });
    await undoOperation(store, result.operationId, 'p1', later, ids('u'));
    expect(await closeOf(store)).toEqual({ ...before, rev: expect.any(Number) as number });
    expect((await paymentsOf(store)).some((p) => p.id === 'pay-trattenuta-apt-t-a')).toBe(false);
    expect((await checkOf(store))?.kept).toBe(false);
    const again = await loadDepositReturn(store, {
      apartmentId: 'apt',
      tenantId: 't-a',
      extraCharges: [],
      today: isoDate('2026-12-02'),
    });
    expect(again.status).toBe('computed');
  });

  it('a debt the deposit covers: the whole mark, nothing left', async () => {
    const store = await setUp('2026-08', 30000, '2026-09');
    const result = await keep(store);
    expect(result).toMatchObject({
      status: 'kept',
      settlement: { left: { main: 0, supplementary: 0 } },
    });
    expect((await closeOf(store)).settled).toMatchObject([{ amount: 30000, deposit: true }]);
  });

  it('refuses a second time, after a transfer, a future date and a tenant without deposit', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    await keep(store);
    expect(await keep(store)).toEqual({ status: 'refused', reason: 'already-returned' });
    const other = await setUp('2026-08', 55000, '2026-09');
    await put(other, 'payment', depositBack('2026-12-01'));
    expect(await keep(other)).toEqual({ status: 'refused', reason: 'already-returned' });
    const fresh = await setUp('2026-08', 55000, '2026-09');
    expect(await keep(fresh, '2026-12-03', '2026-12-02')).toEqual({
      status: 'refused',
      reason: 'future-date',
    });
    expect(
      await keepDeposit(
        fresh,
        {
          apartmentId: 'apt',
          tenantId: 't-zz',
          on: isoDate('2026-12-01'),
          today: isoDate('2026-12-02'),
        },
        'p1',
        later,
        ids('none'),
      ),
    ).toEqual({ status: 'refused', reason: 'no-deposit' });
  });

  it('the same tenant with a deposit in two apartments: both keeps stay (the id has the apartment)', async () => {
    const store = await setUp('2026-08', 30000, '2026-09');
    await put(store, 'tenancy', {
      ...tenancy('t-a', '2025-10', '2026-08'),
      id: 'tcy-b',
      apartmentId: 'apt-b',
    });
    await put(store, 'payment', {
      ...depositBack('2025-09-25'),
      id: 'dep-b',
      apartmentId: 'apt-b',
      amount: 50000,
    });
    const input = (apartmentId: string) => ({
      apartmentId,
      tenantId: 't-a',
      on: isoDate('2026-12-01'),
      today: isoDate('2026-12-02'),
    });
    expect((await keepDeposit(store, input('apt'), 'p1', later, ids('ka'))).status).toBe('kept');
    expect((await keepDeposit(store, input('apt-b'), 'p1', later, ids('kb'))).status).toBe('kept');
    const checks = depositChecks({
      tenancies: (await loadAll(store, 'tenancy', TenancySchema)).records,
      payments: await paymentsOf(store),
    });
    expect(checks.map((c) => [c.apartmentId, c.kept])).toEqual([
      ['apt', true],
      ['apt-b', true],
    ]);
  });

  it('the exit period not closed: the return at 0 is recorded, no mark (E7, Task 7)', async () => {
    const store = await setUp('2026-08', 30000, '2026-09', false);
    const result = await keep(store);
    expect(result).toMatchObject({
      status: 'kept',
      settlement: { periodLabel: '2025-26', atClosing: true },
    });
    if (result.status !== 'kept') throw new Error('refused');
    const op = (await readJournal(store)).operations.find((o) => o.id === result.operationId);
    expect(op?.changes).toHaveLength(1);
    expect((await checkOf(store))?.kept).toBe(true);
  });
});

describe('#31: the returned deposit marks the settlement at the closing (E7, Task 7)', () => {
  const give = async (store: MemoryStore, id: string, amount: number, when = later) => {
    await put(store, 'transaction', {
      id,
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      accountId: 'acc-apt',
      date: '2026-12-01',
      amount,
      description: 'BONIFICO INVENTATO',
      statementHash: 's',
      counterparty: { name: 'Nome Inventato' },
    });
    return confirmTenantOutgoing(
      store,
      {
        proposalId: `p-uscita-${id}`,
        tenantId: 't-a',
        kind: 'caparra',
        forMonth: yearMonth('2026-08'),
      },
      'p1',
      when,
      ids(`o-${id}`),
    );
  };
  // The journal orders by time: the closing comes after the first return, before the later one.
  const afterwards = () => '2027-05-03T09:00:00.000Z';
  const open = async (debt: number) => {
    const store = await setUp('2026-08', debt, '2026-09', false);
    await put(store, 'account', {
      id: 'acc-apt',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      label: 'Conto',
      bankProfileId: 'bp',
    });
    return store;
  };
  const close = (store: MemoryStore, tag = 'cl') =>
    closePeriod(store, QUERY, 'p1', afterwards, ids(tag));
  const closeOf = async (store: MemoryStore) =>
    (await loadAll(store, 'periodClose', PeriodCloseSchema)).records[0] as PeriodClose;
  const keep = (store: MemoryStore) =>
    keepDeposit(
      store,
      {
        apartmentId: 'apt',
        tenantId: 't-a',
        on: isoDate('2026-12-01'),
        today: isoDate('2026-12-02'),
      },
      'p1',
      later,
      ids('keep'),
    );

  it('a transfer at an open period: the closing writes the partial mark in its own change; one undo takes both', async () => {
    const store = await open(55000);
    const sent = await give(store, 'x', -100);
    expect(sent.status === 'confirmed' && sent.settlement).toMatchObject({ atClosing: true });
    const result = await close(store);
    expect(result).toMatchObject({ status: 'closed', depositSettled: ['t-a'] });
    if (result.status !== 'closed') throw new Error('refused');
    expect((await closeOf(store)).settled).toEqual([
      { tenantId: 't-a', on: '2026-12-01', deposit: true, amount: 50817, partial: true },
    ]);
    const op = (await readJournal(store)).operations.find((o) => o.id === result.operationId);
    expect(op?.kind).toBe('period.close');
    expect(op?.changes).toHaveLength(1);
    await undoOperation(store, result.operationId, 'p1', later, ids('u'));
    expect((await loadAll(store, 'periodClose', PeriodCloseSchema)).records).toHaveLength(0);
    // Closing again brings the mark back.
    expect(await close(store, 'cl2')).toMatchObject({ status: 'closed', depositSettled: ['t-a'] });
    expect((await closeOf(store)).settled).toMatchObject([{ amount: 50817, deposit: true }]);
  });

  it('a transfer that covers all: the whole mark', async () => {
    const store = await open(30000);
    await give(store, 'x', -20917);
    expect(await close(store)).toMatchObject({ status: 'closed', depositSettled: ['t-a'] });
    expect((await closeOf(store)).settled).toMatchObject([
      {
        tenantId: 't-a',
        amount: 30000,
        deposit: true,
        flatCollected: expect.any(Number) as number,
      },
    ]);
  });

  it('«Caparra trattenuta» at an open period: the closing marks the pool', async () => {
    const store = await open(55000);
    await keep(store);
    expect(await close(store)).toMatchObject({ status: 'closed', depositSettled: ['t-a'] });
    expect((await closeOf(store)).settled).toEqual([
      { tenantId: 't-a', on: '2026-12-01', deposit: true, amount: 50917, partial: true },
    ]);
  });

  it('no return, or a return that is not the deposit: no mark, no depositSettled', async () => {
    const store = await open(55000);
    const result = await close(store);
    expect(result.status === 'closed' && result.depositSettled).toBeUndefined();
    expect((await closeOf(store)).settled).toBeUndefined();
  });

  it('a return made while the period is reopened: the closing after the reopening writes the mark once', async () => {
    const store = await setUp('2026-08', 55000, '2026-09');
    await put(store, 'account', {
      id: 'acc-apt',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      label: 'Conto',
      bankProfileId: 'bp',
    });
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-11-20', reason: 'Prova' },
      'p1',
      later,
      ids('r'),
    );
    await give(store, 'x', -100);
    expect((await closeOf(store)).settled).toBeUndefined();
    expect(await close(store, 'cl2')).toMatchObject({ status: 'closed', depositSettled: ['t-a'] });
    expect((await closeOf(store)).settled).toMatchObject([{ amount: 50817, deposit: true }]);
    // Reopened and closed again: the mark is not written twice.
    await reopenPeriod(
      store,
      { ...QUERY, on: '2026-11-21', reason: 'Ancora' },
      'p1',
      later,
      ids('r2'),
    );
    const again = await close(store, 'cl3');
    expect(again.status === 'closed' && again.depositSettled).toBeUndefined();
    expect((await closeOf(store)).settled ?? []).toHaveLength(0);
    expect((await closeOf(store)).history?.at(-1)?.settled).toHaveLength(1);
  });

  it('the undo of the return is refused once the closing marked from it; without the closing it passes', async () => {
    const store = await open(55000);
    const sent = await give(store, 'x', -100);
    if (sent.status !== 'confirmed') throw new Error('refused');
    const result = await close(store);
    if (result.status !== 'closed') throw new Error('refused');
    await expect(
      undoOperation(store, sent.operationId, 'p1', later, ids('u')),
    ).rejects.toMatchObject({
      name: 'ClosingUndoError',
      reason: 'deposit-marked',
    });
    // The closing undone first: the return goes back.
    await undoOperation(store, result.operationId, 'p1', later, ids('u2'));
    await undoOperation(store, sent.operationId, 'p1', later, ids('u3'));
    expect(
      (await loadAll(store, 'payment', PaymentSchema)).records.some((p) => p.id.includes('x')),
    ).toBe(false);

    const other = await open(55000);
    const kept = await keep(other);
    if (kept.status !== 'kept') throw new Error('refused');
    const closed = await close(other);
    if (closed.status !== 'closed') throw new Error('refused');
    await expect(
      undoOperation(other, kept.operationId, 'p1', later, ids('uk')),
    ).rejects.toMatchObject({
      reason: 'deposit-marked',
    });
    const free = await open(55000);
    const freeKept = await keep(free);
    if (freeKept.status !== 'kept') throw new Error('refused');
    await undoOperation(free, freeKept.operationId, 'p1', later, ids('uf'));
  });

  it('Q1 A: the closing and what came after it are undone newest first, then the return', async () => {
    const store = await open(55000);
    const sent = await give(store, 'x', -100);
    if (sent.status !== 'confirmed') throw new Error('refused');
    const result = await close(store);
    if (result.status !== 'closed') throw new Error('refused');
    const mark = await markPeriodSent(store, { ...QUERY, on: '2026-12-02' }, 'p1', later, ids('s'));
    if (mark.status !== 'saved') throw new Error('refused');
    await expect(
      undoOperation(store, sent.operationId, 'p1', later, ids('u1')),
    ).rejects.toMatchObject({ reason: 'deposit-marked' });
    await expect(
      undoOperation(store, result.operationId, 'p1', later, ids('u2')),
    ).rejects.toMatchObject({ reason: 'has-dependents' });
    await undoOperation(store, mark.operationId, 'p1', later, ids('u3'));
    await undoOperation(store, result.operationId, 'p1', later, ids('u4'));
    await undoOperation(store, sent.operationId, 'p1', later, ids('u5'));
    expect((await loadAll(store, 'periodClose', PeriodCloseSchema)).records).toHaveLength(0);
    expect(
      (await loadAll(store, 'payment', PaymentSchema)).records.some((p) => p.id.includes('x')),
    ).toBe(false);
  });

  it('a return made after the closing is undone: only the return the closing marked from is refused (probe C)', async () => {
    const store = await open(55000);
    const first = await give(store, 'x', -100);
    if (first.status !== 'confirmed') throw new Error('refused');
    expect(await close(store)).toMatchObject({ depositSettled: ['t-a'] });
    const second = await give(store, 'y', -20000, () => '2027-05-04T09:00:00.000Z');
    if (second.status !== 'confirmed') throw new Error('refused');
    expect(second.settlement).toBeUndefined();
    await undoOperation(store, second.operationId, 'p1', later, ids('u2'));
    await expect(
      undoOperation(store, first.operationId, 'p1', later, ids('u1')),
    ).rejects.toMatchObject({ reason: 'deposit-marked' });
  });

  it('a statement that cannot be computed at the closing: no mark, the closing succeeds', async () => {
    const store = await open(55000);
    await give(store, 'x', -100);
    // No legal rate: the interest of the statement cannot be computed.
    for (const r of (await loadAll(store, 'legalRate', LegalRateSchema)).records) {
      await commitChange(
        store,
        {
          profileId: 'p1',
          kind: 'test.seed',
          summary: 'x',
          changes: [
            {
              path: recordPath('legalRate', r.id),
              before: r,
              after: { ...r, rev: r.rev + 1, deleted: true },
            },
          ],
        },
        clock,
        ids(`norate-${r.id}`),
      );
    }
    const result = await close(store);
    expect(result.status).toBe('closed');
    expect(result.status === 'closed' && result.depositSettled).toBeUndefined();
    expect((await closeOf(store)).settled).toBeUndefined();
  });
});
