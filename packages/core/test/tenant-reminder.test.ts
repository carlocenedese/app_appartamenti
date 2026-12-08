import { describe, expect, it } from 'vitest';
import {
  BankTransactionSchema,
  TenancySchema,
  loadAll,
  runReconciliation,
  tenantReminder,
  withContractEnds,
  ContractSchema,
} from '../src/index';
import { clock, ids, snapshot, yearStore } from './helpers/income-year';

describe('tenantReminder (plan 82, #22 and #23)', () => {
  it('gives the arrears with rent plus flat charge and the open proposals that name the tenant', async () => {
    const store = await yearStore();
    const before = await snapshot(store);
    const dry = await runReconciliation(store, 'p1', clock, ids('d'), { dryRun: true });
    if (dry.status !== 'reconciled') throw new Error('refused');
    const stays = withContractEnds(
      (await loadAll(store, 'tenancy', TenancySchema)).records,
      (await loadAll(store, 'contract', ContractSchema)).records,
    );
    const transactions = (await loadAll(store, 'transaction', BankTransactionSchema)).records;
    const pairs = [
      ...new Set(dry.income.arrears.map((a) => `${a.apartmentId}/${a.tenantId}`)),
      ...new Set(
        dry.income.proposals.flatMap((p) => {
          const t = transactions.find((x) => x.id === p.transactionId);
          return p.tenantIds.map((id) => `${t?.apartmentId ?? ''}/${id}`);
        }),
      ),
    ];
    expect(pairs.length).toBeGreaterThan(0);
    let withMonths = 0;
    let withProposals = 0;
    for (const pair of new Set(pairs)) {
      const [apartmentId = '', tenantId = ''] = pair.split('/');
      const got = await tenantReminder(store, { apartmentId, tenantId });
      if (got === 'refused') throw new Error('refused');
      const arrears = dry.income.arrears.filter(
        (a) => a.apartmentId === apartmentId && a.tenantId === tenantId,
      );
      expect(got.months.map((m) => m.month)).toEqual(arrears.map((a) => a.month));
      for (const m of got.months) {
        const stay = stays.find(
          (t) =>
            t.tenantId === tenantId &&
            t.apartmentId === apartmentId &&
            t.from <= m.month &&
            (t.to === undefined || t.to >= m.month),
        );
        expect(m.amount).toBe((stay?.monthlyRent ?? NaN) + (stay?.monthlyForfait ?? NaN));
      }
      for (const p of got.proposals) {
        const proposal = dry.income.proposals.find((x) => x.transactionId === p.transactionId);
        expect(proposal?.tenantIds).toContain(tenantId);
        expect(proposal?.noGuess).toBeUndefined();
        const t = transactions.find((x) => x.id === p.transactionId);
        expect(p).toMatchObject({ date: t?.date, amount: t?.amount });
      }
      withMonths += got.months.length;
      withProposals += got.proposals.length;
    }
    expect(withMonths).toBeGreaterThan(0);
    expect(withProposals).toBeGreaterThan(0);
    expect(await tenantReminder(store, { apartmentId: 'none', tenantId: 'none' })).toEqual({
      months: [],
      proposals: [],
    });
    expect(await snapshot(store)).toEqual(before);
  });
});
