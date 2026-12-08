// Plan 87 (choices of user1, 8 December 2026): a bill without a PDF, a PDF linked later, and the
// warning for a bill of the same type and period.
import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  cents,
  hashBytes,
  isoDate,
  linkBillFile,
  loadAll,
  readJournal,
  recordPath,
  registerBill,
  samePeriodBills,
} from '../src/index';
import type { Bill } from '../src/index';
import { MemoryStore } from './helpers/memory-store';

const clock = () => '2026-12-08T09:00:00.000Z';
function ids(prefix = 'op'): () => string {
  let n = 0;
  return () => `${prefix}-${String(++n)}`;
}
const pdf = (text: string) => new TextEncoder().encode(text);

type NewBill = Omit<Bill, 'fileHash' | 'rev' | 'v'>;
function manual(id: string, extra: Partial<NewBill> = {}): NewBill {
  return {
    id,
    apartmentId: 'apt-1',
    category: 'elettricita',
    supplier: 'Fornitore Luce',
    periodStart: isoDate('2026-01-01'),
    periodEnd: isoDate('2026-02-28'),
    amount: cents(9846),
    includedInConguaglio: true,
    sharedWithTenants: true,
    ...extra,
  };
}

describe('a bill without a PDF', () => {
  it('is valid without fileHash and filePath, but not with only one of them', () => {
    const base = { ...manual('b1'), v: 1, rev: 1 };
    expect(BillSchema.safeParse(base).success).toBe(true);
    expect(BillSchema.safeParse({ ...base, fileHash: 'h' }).success).toBe(false);
    expect(BillSchema.safeParse({ ...base, filePath: 'a.pdf' }).success).toBe(false);
    expect(BillSchema.safeParse({ ...base, fileHash: 'h', filePath: 'a.pdf' }).success).toBe(true);
  });

  it('is registered without bytes, with the kind given', async () => {
    const store = new MemoryStore();
    const result = await registerBill(store, manual('b1'), undefined, 'user1', clock, ids(), {
      kind: 'bill.manual',
    });
    expect(result.status).toBe('registered');
    const stored = (await store.readJson(recordPath('bill', 'b1'))) as Bill;
    expect(stored.fileHash).toBeUndefined();
    expect(stored.filePath).toBeUndefined();
    expect((await readJournal(store)).operations.map((o) => o.kind)).toEqual(['bill.manual']);
  });

  it('is not the duplicate of another bill without a PDF that says something else', async () => {
    const store = new MemoryStore();
    await registerBill(store, manual('b1'), undefined, 'user1', clock, ids('a'));
    const other = await registerBill(
      store,
      manual('b2', { number: '7', amount: cents(100) }),
      undefined,
      'user1',
      clock,
      ids('b'),
    );
    expect(other.status).toBe('registered');
  });

  it('is a possible duplicate of a bill that says the same, with or without a PDF', async () => {
    const store = new MemoryStore();
    await registerBill(
      store,
      manual('b1', { filePath: 'Bollette/a.pdf' }),
      pdf('one'),
      'user1',
      clock,
      ids('a'),
    );
    expect(await registerBill(store, manual('b2'), undefined, 'user1', clock, ids('b'))).toEqual({
      status: 'possible-duplicate',
      existingId: 'b1',
    });
  });
});

describe('linkBillFile', () => {
  it('links a PDF to a bill without one, as a new revision', async () => {
    const store = new MemoryStore();
    await registerBill(store, manual('b1'), undefined, 'user1', clock, ids('a'));
    const bytes = pdf('the pdf');
    const result = await linkBillFile(
      store,
      'b1',
      { bytes, filePath: '2026-2027/Luce/a.pdf', folder: 'Bollette proprietari' },
      'user1',
      clock,
      ids('b'),
    );
    expect(result.status).toBe('linked');
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    expect(bill).toMatchObject({
      rev: 2,
      fileHash: await hashBytes(bytes),
      filePath: '2026-2027/Luce/a.pdf',
      folder: 'Bollette proprietari',
    });
    expect((await readJournal(store)).operations.at(-1)?.kind).toBe('bill.link-file');
  });

  it('refuses a bill that has a PDF, one that is not there, and a PDF of another bill', async () => {
    const store = new MemoryStore();
    await registerBill(
      store,
      manual('b1', { filePath: 'a.pdf' }),
      pdf('one'),
      'user1',
      clock,
      ids('a'),
    );
    await registerBill(
      store,
      manual('b2', { category: 'gas', supplier: 'Fornitore Gas', amount: cents(500) }),
      undefined,
      'user1',
      clock,
      ids('b'),
    );
    const link = (id: string, text: string) =>
      linkBillFile(store, id, { bytes: pdf(text), filePath: 'x.pdf' }, 'user1', clock, ids('c'));
    expect((await link('b1', 'two')).status).toBe('has-file');
    expect((await link('nope', 'two')).status).toBe('unknown');
    expect(await link('b2', 'one')).toEqual({ status: 'duplicate', existingId: 'b1' });
    expect((await readJournal(store)).operations).toHaveLength(2);
  });
});

describe('samePeriodBills', () => {
  const bill = (id: string, extra: Partial<Bill> = {}): Bill => ({
    ...manual(id),
    v: 1,
    rev: 1,
    ...extra,
  });
  const candidate = bill('new');

  it('finds a live bill of the same apartment, type and months', () => {
    const same = bill('b1', { supplier: 'Altro', amount: cents(1) });
    expect(samePeriodBills([same], candidate).map((b) => b.id)).toEqual(['b1']);
  });

  it('leaves out another type, other months, another apartment, itself and deleted bills', () => {
    const others = [
      bill('gas', { category: 'gas' }),
      bill('months', { periodEnd: isoDate('2026-03-31') }),
      bill('flat', { apartmentId: 'apt-2' }),
      bill('new'),
      bill('gone', { deleted: true }),
    ];
    expect(samePeriodBills(others, candidate)).toEqual([]);
  });

  it('leaves out a bill that covers a strictly longer period containing the other', () => {
    const longer = bill('b1', { periodStart: isoDate('2026-01-01') });
    const shorter = bill('new', { periodStart: isoDate('2026-01-15') });
    expect(samePeriodBills([longer], shorter)).toEqual([]);
    expect(samePeriodBills([shorter], longer)).toEqual([]);
    // Overlapping in the same months, neither containing the other: a warning.
    const late = bill('b2', {
      periodStart: isoDate('2026-01-15'),
      periodEnd: isoDate('2026-02-28'),
    });
    const early = bill('new', {
      periodStart: isoDate('2026-01-01'),
      periodEnd: isoDate('2026-02-20'),
    });
    expect(samePeriodBills([late], early).map((b) => b.id)).toEqual(['b2']);
  });
});
