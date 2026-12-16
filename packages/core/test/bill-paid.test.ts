// R547 (user1, 16 Dec 2026): a bill marked paid by hand, with an optional note, counts in the
// settlement for its amount until a debit is matched to it. Invented data only.
import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  calcConguaglio,
  cents,
  commitChange,
  excelItems,
  isoDate,
  loadAll,
  markBillPaid,
  readJournal,
  recordPath,
  undoOperation,
} from '../src/index';
import type { BillMatch, ConguaglioInput } from '../src/index';
import { fixtureInput } from './helpers/excel-fixture';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const handPaid = (input: ConguaglioInput, id: string, date = '2027-07-18', note?: string) => {
  input.bills = input.bills.map((b) =>
    b.id === id
      ? { ...b, paidByHand: { date: isoDate(date), ...(note === undefined ? {} : { note }) } }
      : b,
  );
  return input;
};
const item = (input: ConguaglioInput, id: string) =>
  excelItems(input, calcConguaglio(input)).find((i) => i.itemId === id);
const pendingIds = (input: ConguaglioInput) => calcConguaglio(input).pending.map((p) => p.itemId);

describe('a bill paid by hand in the settlement', () => {
  it('counts for its amount, no commission, debited on the day of the mark', () => {
    const before = fixtureInput();
    expect(pendingIds(before)).toContain('bill-acqua');
    const input = handPaid(fixtureInput(), 'bill-acqua');
    expect(pendingIds(input)).not.toContain('bill-acqua');
    expect(item(input, 'bill-acqua')).toMatchObject({
      debitDates: ['2027-07-18'],
      amount: 4500,
      commission: 0,
      inPeriod: 4500,
    });
    const spese = (i: ConguaglioInput) => {
      const result = calcConguaglio(i);
      return result.tenants.reduce<number>(
        (sum, t) => sum + t.spese,
        result.unassignedByBucket.spese,
      );
    };
    expect(spese(input) - spese(before)).toBe(4500);
  });

  it('is not «da verificare» when no statement covers it', () => {
    const input = handPaid(fixtureInput(), 'bill-gas', '2027-02-10');
    expect(calcConguaglio(input).pending.find((p) => p.itemId === 'bill-gas')).toBeUndefined();
    expect(item(input, 'bill-gas')?.debitDates).toEqual(['2027-02-10']);
  });

  it('a confirmed debit wins over the mark: counted once, with the debit', () => {
    const plain = fixtureInput();
    const input = handPaid(fixtureInput(), 'bill-internet', '2026-12-01');
    expect(item(input, 'bill-internet')).toEqual(item(plain, 'bill-internet'));
    expect(calcConguaglio(input)).toEqual(calcConguaglio(plain));
  });

  it('takes no commission, even one matched without the amount', () => {
    const plain = handPaid(fixtureInput(), 'bill-acqua');
    const input = handPaid(fixtureInput(), 'bill-acqua');
    input.matches.push({
      id: 'm-comm',
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'bill-acqua',
      transactionId: 'tx-comm',
      transactionDate: isoDate('2027-07-20'),
      amount: cents(80),
      part: 'commission',
      confirmed: true,
      by: 'manual',
    });
    expect(item(input, 'bill-acqua')?.commission).toBe(0);
    expect(calcConguaglio(input)).toEqual(calcConguaglio(plain));
  });

  it('an assumed match (before B1) does not stop the mark', () => {
    const input = handPaid(fixtureInput(), 'bill-acqua');
    const assumed: BillMatch = {
      id: 'm-assumed',
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'bill-acqua',
      transactionId: 'assumed-bill-acqua',
      transactionDate: isoDate('2027-07-20'),
      amount: cents(4500),
      part: 'amount',
      confirmed: true,
      by: 'assumed',
    };
    input.matches.push(assumed);
    expect(item(input, 'bill-acqua')?.debitDates).toEqual(['2027-07-18']);
  });
});

const bill = (id: string, extra: object = {}) =>
  BillSchema.parse({
    id,
    v: 1,
    rev: 1,
    apartmentId: 'app-c',
    category: 'acqua',
    supplier: 'Acqua Esempio',
    periodStart: '2026-07-01',
    periodEnd: '2026-09-30',
    amount: 4500,
    includedInConguaglio: true,
    sharedWithTenants: true,
    ...extra,
  });

async function setup(records: object[] = [bill('b1')], matches: object[] = []) {
  const store = new MemoryStore();
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'Dati di prova.',
      changes: [
        ...(records as { id: string }[]).map((r) => ({
          path: recordPath('bill', r.id),
          after: r,
        })),
        ...(matches as { id: string }[]).map((m) => ({
          path: recordPath('match', m.id),
          after: m,
        })),
      ],
    },
    clock,
    ids('seed'),
  );
  return store;
}
const today = isoDate('2026-11-20');
const bills = async (store: MemoryStore) => (await loadAll(store, 'bill', BillSchema)).records;

describe('markBillPaid', () => {
  it('writes the mark in one bill.paid operation; the undo takes it back', async () => {
    const store = await setup();
    const done = await markBillPaid(
      store,
      { billId: 'b1', date: isoDate('2026-11-12'), today },
      'user1',
      clock,
      ids('p'),
    );
    expect(done).toEqual({ status: 'saved', operationId: expect.any(String), billId: 'b1' });
    expect((await bills(store))[0]).toMatchObject({ rev: 2, paidByHand: { date: '2026-11-12' } });
    const op = (await readJournal(store)).operations.find((o) => o.kind === 'bill.paid');
    expect(op).toMatchObject({
      kind: 'bill.paid',
      apartmentId: 'app-c',
      summary: 'Bolletta segnata pagata a mano.',
    });
    if (done.status !== 'saved') throw new Error('not saved');
    await undoOperation(store, done.operationId, 'user1', clock, ids('u'));
    expect((await bills(store))[0]?.paidByHand).toBeUndefined();
  });

  it('keeps the note, trimmed, in the record and in the summary', async () => {
    const store = await setup();
    await markBillPaid(
      store,
      { billId: 'b1', date: today, note: '  pagata in posta ', today },
      'user1',
      clock,
      ids('p'),
    );
    expect((await bills(store))[0]?.paidByHand).toEqual({ date: today, note: 'pagata in posta' });
    expect((await readJournal(store)).operations.find((o) => o.kind === 'bill.paid')?.summary).toBe(
      'Bolletta segnata pagata a mano: pagata in posta',
    );
  });

  it('a blank note is no note', async () => {
    const store = await setup();
    await markBillPaid(
      store,
      { billId: 'b1', date: today, note: ' ', today },
      'u',
      clock,
      ids('x'),
    );
    expect((await bills(store))[0]?.paidByHand).toEqual({ date: today });
  });

  it('refuses an unknown bill, a future date, a bill paid already, writing nothing', async () => {
    const debit = {
      id: 'm-b2',
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'b2',
      transactionId: 'tx-1',
      transactionDate: '2026-10-01',
      amount: 4500,
      part: 'amount',
      confirmed: true,
      by: 'auto',
    };
    const store = await setup(
      [bill('b1', { paidByHand: { date: '2026-10-01' } }), bill('b2'), bill('b3')],
      [debit],
    );
    const before = (await readJournal(store)).operations.length;
    const mark = (billId: string, date = today) =>
      markBillPaid(store, { billId, date, today }, 'u', clock, ids('x'));
    expect(await mark('nessuna')).toEqual({ status: 'refused', reason: 'unknown-bill' });
    expect(await mark('b1')).toEqual({ status: 'refused', reason: 'already-paid' });
    expect(await mark('b2')).toEqual({ status: 'refused', reason: 'already-paid' });
    expect(await mark('b3', isoDate('2026-11-21'))).toEqual({
      status: 'refused',
      reason: 'future-date',
    });
    expect((await readJournal(store)).operations).toHaveLength(before);
  });

  it('refuses while the folder is inconsistent', async () => {
    const store = await setup();
    await store.writeJsonAtomic(recordPath('bill', 'b1'), { broken: true });
    expect(
      await markBillPaid(store, { billId: 'b1', date: today, today }, 'u', clock, ids('x')),
    ).toEqual({ status: 'refused', reason: 'inconsistent-store' });
  });
});
