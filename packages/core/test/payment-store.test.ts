// Rents by hand (plan 66), on the synthetic year of the rents.
import { describe, expect, it } from 'vitest';
import {
  PaymentSchema,
  addMonths,
  TenancySchema,
  closePeriod,
  correctPayment,
  depositChecks,
  detachPayment,
  loadAll,
  readJournal,
  recordManualPayment,
  recordPath,
  runReconcile,
  undoBlockedBy,
  undoOperation,
} from '../src/index';
import { takenBack } from '../src/taken-back';
import type { Cents, ISODate, RecordKind, YearMonth } from '../src/index';
import { apartment, bill, match, payment, tenancy } from './helpers/conguaglio-builders';
import { clock, ids, yearStore } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const euro = (n: number) => n as Cents;
const month = (m: string) => m as YearMonth;
const PAY = 'pay-tx-anna-2026-01';
const TX = 'tx-anna-2026-01';
const payments = async (store: MemoryStore) =>
  (await loadAll(store, 'payment', PaymentSchema)).records;
const matched = async () => {
  const store = await yearStore();
  await runReconcile(store, 'p1', clock, ids('r'));
  const first = (await payments(store)).find((p) => p.id === PAY);
  if (first === undefined) throw new Error('no payment');
  return { store, first };
};
const at = (p: { tenantId: string }) => ({ tenantId: p.tenantId, month: month('2026-01') });
const manual = {
  apartmentId: 'a1',
  tenantId: 't-anna',
  date: '2026-03-04' as ISODate,
  amount: euro(1000),
  forMonth: month('2026-03'),
  today: '2026-11-14' as ISODate,
};

describe('recordManualPayment', () => {
  it('records a confirmed rent, and its undo takes it away', async () => {
    const store = await yearStore();
    const result = await recordManualPayment(
      store,
      { ...manual, note: ' contanti ' },
      'p1',
      clock,
      ids('m'),
    );
    if (result.status !== 'recorded') throw new Error(result.reason);
    expect((await payments(store)).find((p) => p.id === result.paymentId)).toMatchObject({
      kind: 'canone',
      confirmed: true,
      source: 'manual',
      amount: 1000,
      forMonth: '2026-03',
      note: 'contanti',
    });
    const made = (await payments(store)).find((p) => p.id === result.paymentId);
    const refund = { ...made, id: 'pay-back', amount: -999999 };
    await store.writeJsonAtomic(recordPath('payment', 'pay-back'), refund);
    expect(await undoBlockedBy(store, result.operationId)).toEqual([result.paymentId]);
    await store.writeJsonAtomic(recordPath('payment', 'pay-back'), { ...refund, deleted: true });
    expect(await undoBlockedBy(store, result.operationId)).toEqual([]);
    await undoOperation(store, result.operationId, 'p1', clock, ids('u'));
    expect((await payments(store)).some((p) => p.id === result.paymentId)).toBe(false);
  });

  it.each([
    ['invalid-amount', { amount: euro(0) }],
    ['invalid-amount', { amount: euro(-100) }],
    ['future-date', { date: '2026-11-15' as ISODate }],
    ['unknown-apartment', { apartmentId: 'no' }],
    ['unknown-tenant', { tenantId: 'no' }],
  ])('refuses: %s', async (reason, over) => {
    const store = await yearStore();
    expect(await recordManualPayment(store, { ...manual, ...over }, 'p1', clock, ids('m'))).toEqual(
      { status: 'refused', reason },
    );
  });

  it('refuses the same one twice, and a tenant never in the apartment', async () => {
    const store = await yearStore();
    await recordManualPayment(store, manual, 'p1', clock, ids('m'));
    expect(await recordManualPayment(store, manual, 'p1', clock, ids('n'))).toEqual({
      status: 'refused',
      reason: 'already-recorded',
    });
    await store.writeJsonAtomic(recordPath('tenant', 't-new'), {
      id: 't-new',
      v: 1,
      rev: 1,
      name: 'Nome Inventato',
    });
    expect(
      await recordManualPayment(store, { ...manual, tenantId: 't-new' }, 'p1', clock, ids('o')),
    ).toEqual({ status: 'refused', reason: 'no-presence' });
  });
});

describe('recordManualPayment of a deposit (R548)', () => {
  const deposit = { ...manual, kind: 'caparra' as const, amount: euro(150000) };

  it('records a confirmed deposit of the month of its day, read as paid; its undo takes it away', async () => {
    const store = await yearStore();
    // Without a month: a deposit takes the one of its day.
    const result = await recordManualPayment(
      store,
      { ...deposit, forMonth: undefined },
      'p1',
      clock,
      ids('m'),
    );
    if (result.status !== 'recorded') throw new Error(result.reason);
    const made = (await payments(store)).find((p) => p.id === result.paymentId);
    expect(made).toMatchObject({
      kind: 'caparra',
      confirmed: true,
      source: 'manual',
      amount: 150000,
      forMonth: '2026-03',
    });
    expect(made?.transactionId).toBeUndefined();
    const operation = (await readJournal(store)).operations.find(
      (o) => o.id === result.operationId,
    );
    expect(operation).toMatchObject({
      kind: 'payment.manual',
      summary: 'Registrata una caparra a mano.',
    });
    const check = depositChecks({
      tenancies: (await loadAll(store, 'tenancy', TenancySchema)).records,
      payments: await payments(store),
    }).find((c) => c.tenantId === 't-anna');
    expect(check?.paid).toBe(150000);
    expect(await undoBlockedBy(store, result.operationId)).toEqual([]);
    await undoOperation(store, result.operationId, 'p1', clock, ids('u'));
    expect((await payments(store)).some((p) => p.id === result.paymentId)).toBe(false);
  });

  it('refuses a second deposit of the tenant, by hand or not', async () => {
    const store = await yearStore();
    await recordManualPayment(store, deposit, 'p1', clock, ids('m'));
    expect(
      await recordManualPayment(
        store,
        { ...deposit, amount: euro(10), date: '2026-04-01' as ISODate },
        'p1',
        clock,
        ids('n'),
      ),
    ).toEqual({ status: 'refused', reason: 'deposit-recorded' });
    // A rent by hand of the same day and amount is still another thing.
    const rent = await recordManualPayment(
      store,
      { ...deposit, kind: 'canone' },
      'p1',
      clock,
      ids('o'),
    );
    expect(rent.status).toBe('recorded');
  });
});

describe('correctPayment', () => {
  it('splits a rent on two months with its reason; its undo brings it back', async () => {
    const { store, first } = await matched();
    const result = await correctPayment(
      store,
      {
        paymentId: PAY,
        tenantId: first.tenantId,
        parts: [
          { forMonth: month('2026-01'), amount: euro(first.amount - 500) },
          { forMonth: month('2026-02'), amount: euro(500) },
        ],
        reason: ' due mesi ',
        from: at(first),
      },
      'p1',
      clock,
      ids('c'),
    );
    if (result.status !== 'corrected') throw new Error(result.reason);
    const after = (await payments(store)).filter((p) => result.paymentIds.includes(p.id));
    expect(after.map((p) => [p.forMonth, p.transactionId]).sort()).toEqual([
      ['2026-01', TX],
      ['2026-02', TX],
    ]);
    expect(after.reduce((sum, p) => sum + p.amount, 0)).toBe(first.amount);
    expect(
      (await readJournal(store)).operations.find((o) => o.id === result.operationId),
    ).toMatchObject({
      kind: 'payment.correct',
      reason: 'due mesi',
    });
    // No phase writes over it.
    expect(await runReconcile(store, 'p1', clock, ids('r2'))).toMatchObject({ written: 0 });
    expect(await undoBlockedBy(store, result.operationId)).toEqual([]);
    await undoOperation(store, result.operationId, 'p1', clock, ids('u'));
    const back = (await payments(store)).filter((p) => p.transactionId === TX);
    expect(back).toMatchObject([{ id: PAY, amount: first.amount, forMonth: first.forMonth }]);
  });

  it('refuses what is not a correction', async () => {
    const { store, first } = await matched();
    const good = {
      paymentId: PAY,
      tenantId: first.tenantId,
      parts: [{ forMonth: month('2026-02'), amount: first.amount }],
      reason: 'x',
      from: at(first),
    };
    const refused = async (over: Partial<typeof good>) =>
      correctPayment(store, { ...good, ...over }, 'p1', clock, ids('c'));
    const is = (reason: string) => ({ status: 'refused', reason });
    expect(await refused({ paymentId: 'no' })).toEqual(is('unknown-payment'));
    expect(await refused({ from: { tenantId: first.tenantId, month: month('2025-12') } })).toEqual(
      is('unknown-payment'),
    );
    expect(await refused({ reason: ' ' })).toEqual(is('empty-reason'));
    expect(await refused({ parts: [] })).toEqual(is('empty-parts'));
    expect(await refused({ tenantId: 'no' })).toEqual(is('unknown-tenant'));
    expect(await refused({ parts: [{ forMonth: month('2026-02'), amount: euro(1) }] })).toEqual(
      is('sum-mismatch'),
    );
    expect(
      await refused({
        parts: [
          { forMonth: month('2026-02'), amount: euro(first.amount - 1) },
          { forMonth: month('2026-02'), amount: euro(1) },
        ],
      }),
    ).toEqual(is('duplicate-month'));
    expect(
      await refused({ parts: [{ forMonth: month('2026-01'), amount: first.amount }] }),
    ).toEqual(is('unchanged'));
  });

  it('its undo waits for a tenant no longer there', async () => {
    const { store, first } = await matched();
    const result = await correctPayment(
      store,
      {
        paymentId: PAY,
        tenantId: first.tenantId,
        parts: [{ forMonth: month('2026-02'), amount: first.amount }],
        reason: 'x',
        from: at(first),
      },
      'p1',
      clock,
      ids('c'),
    );
    if (result.status !== 'corrected') throw new Error(result.reason);
    const path = recordPath('tenant', first.tenantId);
    const tenant = (await store.readJson(path)) as Record<string, unknown>;
    await store.writeJsonAtomic(path, { ...tenant, deleted: true });
    expect(await undoBlockedBy(store, result.operationId)).toEqual([first.tenantId]);
  });
});

describe('detachPayment', () => {
  it('sends the movement back to review, never automatic again; its undo waits for a new use', async () => {
    const { store, first } = await matched();
    const result = await detachPayment(
      store,
      { paymentId: PAY, reason: 'altro inquilino', from: at(first) },
      'p1',
      clock,
      ids('d'),
    );
    expect(result).toEqual({ status: 'detached', operationId: 'd-1', paymentIds: [PAY] });
    expect(await runReconcile(store, 'p1', clock, ids('r2'))).toMatchObject({ written: 0 });
    const dry = await runReconcile(store, 'p1', clock, ids('x'), { dryRun: true });
    expect(dry.status === 'reconciled' ? dry.proposals : []).toContainEqual(
      expect.objectContaining({ transactionId: TX, reason: 'undone' }),
    );
    // Every phase sees the movement as taken back, until the undo.
    const back = async () => takenBack((await readJournal(store)).operations).movements.has(TX);
    expect(await back()).toBe(true);
    expect(await undoBlockedBy(store, 'd-1')).toEqual([]);
    const again = { ...first, id: 'pay-again', rev: 1 };
    await store.writeJsonAtomic(recordPath('payment', again.id), again);
    expect(await undoBlockedBy(store, 'd-1')).toEqual(['pay-again']);
    await store.writeJsonAtomic(recordPath('payment', again.id), { ...again, deleted: true });
    await undoOperation(store, 'd-1', 'p1', clock, ids('u'));
    expect((await payments(store)).some((p) => p.id === PAY)).toBe(true);
    expect(await back()).toBe(false);
  });

  it('takes away one by hand, with a reason', async () => {
    const store = await yearStore();
    const made = await recordManualPayment(store, manual, 'p1', clock, ids('m'));
    if (made.status !== 'recorded') throw new Error(made.reason);
    const detach = (reason: string) =>
      detachPayment(
        store,
        {
          paymentId: made.paymentId,
          reason,
          from: { tenantId: 't-anna', month: month('2026-03') },
        },
        'p1',
        clock,
        ids('d'),
      );
    expect(await detach('')).toEqual({ status: 'refused', reason: 'empty-reason' });
    expect(await detach('x')).toMatchObject({ status: 'detached', paymentIds: [made.paymentId] });
  });

  it('takes off every rent of the movement, not one that also paid a deposit', async () => {
    const { store, first } = await matched();
    const split = await correctPayment(
      store,
      {
        paymentId: PAY,
        tenantId: first.tenantId,
        parts: [
          { forMonth: month('2026-01'), amount: euro(first.amount - 500) },
          { forMonth: month('2026-02'), amount: euro(500) },
        ],
        reason: 'x',
        from: at(first),
      },
      'p1',
      clock,
      ids('c'),
    );
    if (split.status !== 'corrected') throw new Error(split.reason);
    const extra = { ...first, id: 'pay-cap', rev: 1, kind: 'caparra' };
    const path = recordPath('payment', 'pay-cap');
    await store.writeJsonAtomic(path, extra);
    const detach = () =>
      detachPayment(store, { paymentId: PAY, reason: 'x', from: at(first) }, 'p1', clock, ids('d'));
    expect(await detach()).toEqual({ status: 'refused', reason: 'has-other-parts' });
    await store.writeJsonAtomic(path, { ...extra, deleted: true });
    expect(await detach()).toMatchObject({ status: 'detached', paymentIds: split.paymentIds });
    expect((await payments(store)).some((p) => p.transactionId === TX)).toBe(false);
  });

  it('gives a rent to another tenant; a refund never stays alone in a month', async () => {
    const { store, first } = await matched();
    const other = (await loadAll(store, 'tenancy', TenancySchema)).records.find(
      (t) => t.apartmentId === first.apartmentId && t.tenantId !== first.tenantId,
    );
    const give = () =>
      correctPayment(
        store,
        {
          paymentId: PAY,
          tenantId: other?.tenantId ?? '',
          parts: [{ forMonth: month('2026-01'), amount: first.amount }],
          reason: 'x',
          from: at(first),
        },
        'p1',
        clock,
        ids('c'),
      );
    const refund = { ...first, id: 'pay-back', rev: 1, amount: -100, transactionId: 'tx-back' };
    const path = recordPath('payment', 'pay-back');
    await store.writeJsonAtomic(path, refund);
    expect(await give()).toEqual({ status: 'refused', reason: 'has-refund' });
    expect(
      await detachPayment(
        store,
        { paymentId: PAY, reason: 'x', from: at(first) },
        'p1',
        clock,
        ids('d'),
      ),
    ).toEqual({ status: 'refused', reason: 'has-refund' });
    await store.writeJsonAtomic(path, { ...refund, deleted: true });
    expect(await give()).toMatchObject({ status: 'corrected' });
    expect((await payments(store)).find((p) => p.id === PAY)?.tenantId).toBe(other?.tenantId);
    // Its undo waits for a stay of who had it.
    for (const t of (await loadAll(store, 'tenancy', TenancySchema)).records) {
      if (t.tenantId !== first.tenantId) continue;
      await store.writeJsonAtomic(recordPath('tenancy', t.id), { ...t, deleted: true });
    }
    expect(await undoBlockedBy(store, 'c-1')).toEqual([first.tenantId]);
  });

  it('a closed period keeps its rents', async () => {
    const store = new MemoryStore();
    const put = (kind: RecordKind, r: { id: string }) =>
      store.writeJsonAtomic(recordPath(kind, r.id), r);
    await put('apartment', apartment({ posti: 1 }));
    await put('contract', {
      id: 'ctr',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
      rent: [{ from: '2025-10', monthlyRent: 45000, monthlyAdvance: 3000 }],
    } as { id: string });
    await put('tenancy', tenancy('t-a', '2025-10', undefined));
    await put('tenant', { id: 't-a', v: 1, rev: 1, name: 'Nome Inventato' } as { id: string });
    const luglio = bill('b-lug', '2026-07-01', '2026-09-30', 9000, {
      dueDate: '2026-10-10' as ISODate,
    });
    await put('bill', luglio);
    await put('match', match(luglio, 9000));
    const rents = Array.from({ length: 12 }, (_, i) =>
      payment('t-a', addMonths(month('2025-10'), i), 48000),
    );
    for (const r of rents) await put('payment', r);
    const query = { apartmentId: 'apt', periodLabel: '2025-26' };
    // Corrected out of a month of it before the closing: the undo would put it back there.
    const extra = payment('t-a', month('2026-09'), 1000, { id: 'pay-extra' });
    await put('payment', extra);
    const moved = await correctPayment(
      store,
      {
        paymentId: extra.id,
        tenantId: 't-a',
        parts: [{ forMonth: month('2026-11'), amount: euro(1000) }],
        reason: 'x',
        from: { tenantId: 't-a', month: month('2026-09') },
      },
      'p1',
      clock,
      ids('mv'),
    );
    expect(moved.status).toBe('corrected');
    expect(await undoBlockedBy(store, 'mv-1')).toEqual([]);
    expect((await closePeriod(store, query, 'p1', clock, ids('c'))).status).toBe('closed');
    expect(await undoBlockedBy(store, 'mv-1')).toEqual(['pay-extra']);
    const closedMonth = { status: 'refused', reason: 'closed-period' };
    // Into it, from a month after it.
    const after = payment('t-a', month('2026-10'), 48000);
    await put('payment', after);
    expect(
      await correctPayment(
        store,
        {
          paymentId: after.id,
          tenantId: 't-a',
          parts: [{ forMonth: month('2026-09'), amount: euro(48000) }],
          reason: 'x',
          from: { tenantId: 't-a', month: month('2026-10') },
        },
        'p1',
        clock,
        ids('k'),
      ),
    ).toEqual(closedMonth);
    expect(
      await detachPayment(
        store,
        {
          paymentId: rents[0]?.id ?? '',
          reason: 'x',
          from: { tenantId: 't-a', month: month('2025-10') },
        },
        'p1',
        clock,
        ids('d'),
      ),
    ).toEqual(closedMonth);
  });
});
