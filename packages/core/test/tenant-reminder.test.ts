import { describe, expect, it } from 'vitest';
import { recordPath, recordSchemas, runReconciliation, tenantReminder } from '../src/index';
import type { RecordKind } from '../src/index';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const base = { v: 1, rev: 1 };
const statement = (id: string, accountId: string) => ({
  ...base,
  id,
  accountId,
  bankProfileId: 'bp-1',
  fileName: `${id}.csv`,
  suggestedPath: `estratti/${id}.csv`,
  from: '2026-09-01',
  to: '2026-11-30',
  periodSource: 'manual',
  rowCount: 0,
  transactionIds: [],
  held: [],
});
const stay = (
  id: string,
  apartmentId: string,
  tenantId: string,
  rent: number,
  forfait: number,
) => ({
  ...base,
  id,
  apartmentId,
  tenantId,
  from: '2026-09',
  monthlyRent: rent,
  monthlyForfait: forfait,
});
const canone = (id: string, forMonth: string, amount: number) => ({
  ...base,
  id,
  apartmentId: 'app-a',
  tenantId: 't1',
  date: `${forMonth}-03`,
  amount,
  confirmed: true,
  kind: 'canone',
  forMonth,
  source: 'manual',
});
const credit = (id: string, accountId: string, date: string, amount: number, name: string) => ({
  ...base,
  id,
  apartmentId: 'app-a',
  accountId,
  date,
  amount,
  description: 'BONIFICO',
  statementHash: 'st-a',
  counterparty: { name },
});

/**
 * Two apartments, each with a statement covering September to November 2026. user1 lives in both
 * (A: 400,00 + 80,00; B: 300,00 + 50,00), user2 in A. In A user1 paid September in full and
 * October in part (200,00), November not at all. Three credits without a known payer: one on A
 * naming user1, one on A that names nobody (no guess), one on B's account (the transaction says A).
 */
const records: Partial<Record<RecordKind, object[]>> = {
  account: [
    { ...base, id: 'acc-a', apartmentId: 'app-a', label: 'Conto A', bankProfileId: 'bp-1' },
    { ...base, id: 'acc-b', apartmentId: 'app-b', label: 'Conto B', bankProfileId: 'bp-1' },
  ],
  statement: [statement('st-a', 'acc-a'), statement('st-b', 'acc-b')],
  tenant: [
    { ...base, id: 't1', name: 'user1' },
    { ...base, id: 't2', name: 'user2' },
  ],
  tenancy: [
    stay('ten-1', 'app-a', 't1', 40000, 8000),
    stay('ten-2', 'app-a', 't2', 35000, 5000),
    stay('ten-3', 'app-b', 't1', 30000, 5000),
  ],
  payment: [canone('pay-09', '2026-09', 48000), canone('pay-10', '2026-10', 20000)],
  transaction: [
    credit('tx-a1', 'acc-a', '2026-11-05', 48000, 'user1'),
    credit('tx-a2', 'acc-a', '2026-11-06', 12345, 'Mittente Ignoto'),
    credit('tx-b1', 'acc-b', '2026-11-07', 35000, 'user1'),
  ],
};

async function smallStore(): Promise<MemoryStore> {
  const store = new MemoryStore();
  for (const [kind, list] of Object.entries(records) as [RecordKind, { id: string }[]][]) {
    for (const r of list) {
      await store.writeJsonAtomic(recordPath(kind, r.id), recordSchemas[kind].parse(r));
    }
  }
  return store;
}

describe('tenantReminder (plan 82, #22 and #23)', () => {
  it('the fixture has the cases the reminder must leave out', async () => {
    const dry = await runReconciliation(await smallStore(), 'p1', clock, ids('d'), {
      dryRun: true,
    });
    if (dry.status !== 'reconciled') throw new Error('refused');
    expect(dry.income.proposals.map((p) => [p.transactionId, p.tenantIds, p.noGuess])).toEqual([
      ['tx-a1', ['t1', 't2'], undefined],
      ['tx-a2', ['t1', 't2'], true],
      ['tx-b1', ['t1'], undefined],
    ]);
  });

  it('gives the unpaid months with rent plus flat charge and the proposals of the apartment', async () => {
    const store = await smallStore();
    const before = await snapshot(store);
    // October, paid in part, is left out; so are tx-a2 (no guess) and tx-b1 (account of B).
    expect(await tenantReminder(store, { apartmentId: 'app-a', tenantId: 't1' })).toEqual({
      months: [{ month: '2026-11', amount: 48000 }],
      proposals: [{ transactionId: 'tx-a1', date: '2026-11-05', amount: 48000, others: true }],
    });
    expect(await tenantReminder(store, { apartmentId: 'app-b', tenantId: 't1' })).toEqual({
      months: [
        { month: '2026-09', amount: 35000 },
        { month: '2026-10', amount: 35000 },
        { month: '2026-11', amount: 35000 },
      ],
      proposals: [{ transactionId: 'tx-b1', date: '2026-11-07', amount: 35000 }],
    });
    expect(await tenantReminder(store, { apartmentId: 'app-a', tenantId: 't2' })).toEqual({
      months: [
        { month: '2026-09', amount: 40000 },
        { month: '2026-10', amount: 40000 },
        { month: '2026-11', amount: 40000 },
      ],
      proposals: [{ transactionId: 'tx-a1', date: '2026-11-05', amount: 48000, others: true }],
    });
    expect(await tenantReminder(store, { apartmentId: 'none', tenantId: 'none' })).toEqual({
      months: [],
      proposals: [],
    });
    expect(await snapshot(store)).toEqual(before);
  });
});
