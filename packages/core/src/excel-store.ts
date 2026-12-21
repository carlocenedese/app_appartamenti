/**
 * The data of the Excel of one apartment and one period, read from the store (plan 5, R155).
 * The period comes from the apartment's contracts (`contractPeriods`); the matches are the
 * saved ones: an item with no statement is never taken as paid, the items `planMatch` leaves to
 * verify are pending «da verificare» (B1). Writes nothing.
 */
import type { ZodType } from 'zod';
import type { ExcelInput } from './excel';
import { loadFreeDebits } from './condo-store';
import { recoverableMovements } from './condominio';
import { latestOperationByPath, readJournal, writesBlocked } from './journal';
import { expectedOf } from './match';
import { handMatches, planMatch } from './match-store';
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  MovementClassSchema,
  BillMatchSchema,
  BillSchema,
  HandConfirmationSchema,
  ContractSchema,
  InstalmentSchema,
  PaymentSchema,
  PeriodCloseSchema,
  TenancySchema,
  TenantRecoverySchema,
  TenantSchema,
} from './model';
import { isLiveClose, periodCloseId } from './closing';
import { splitOfClosing, stayEndsOfClosing } from './conguaglio';
import { contractPeriods, withContractEnds } from './contract';
import type { Payment } from './model';
import type { Cents } from './money';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { tariDebits } from './tari-note';
import { compareText } from './text';

export type LoadExcelInputResult =
  | { status: 'ok'; input: ExcelInput }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'unknown-apartment' | 'unknown-period' | 'ambiguous-period';
    };

/**
 * The `ExcelInput` of `query.apartmentId` and the period labelled `query.periodLabel` among the
 * settlement periods of its live contracts (`contractPeriods`, R550). Refused while
 * `checkConsistency` reports a problem, for an apartment that is not live, for a label of no
 * period, and for one label with two different spans of months (overlapping contracts, or two
 * contracts settled differently).
 */
export async function loadExcelInput(
  store: Store,
  query: { apartmentId: string; periodLabel: string },
): Promise<LoadExcelInputResult> {
  const refuse = (reason: Extract<LoadExcelInputResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const records = async <T extends { id: string }>(kind: string, schema: ZodType<T>) =>
    (await loadAll(store, kind, schema)).records;
  const apartments = await records('apartment', ApartmentSchema);
  const apartment = apartments.find((a) => a.id === query.apartmentId);
  if (apartment === undefined) return refuse('unknown-apartment');
  const own = <T extends { apartmentId: string }>(list: T[]) =>
    list.filter((r) => r.apartmentId === apartment.id);

  const contracts = own(await records('contract', ContractSchema));
  const tenancies = own(await records('tenancy', TenancySchema));
  // R550: a period cut by a change of contract is one, unless the tenants change there.
  const all = contractPeriods(contracts, apartment.annualitaStart, tenancies);
  const periods = all.filter((p) => p.label === query.periodLabel);
  const [period] = periods;
  if (period === undefined) return refuse('unknown-period');
  if (periods.some((p) => p.from !== period.from || p.to !== period.to)) {
    return refuse('ambiguous-period');
  }

  const matches = await records('match', BillMatchSchema);
  // Item 6 (plan 25): the items confirmed by hand count as paid in the settlement.
  const hand = handMatches(await records('handConfirmation', HandConfirmationSchema));
  // Every settlement period, once and in order (R177).
  const spans = [
    ...new Map(all.map((p) => [`${p.from}/${p.to}`, { from: p.from, to: p.to }])).values(),
  ].sort((a, b) => compareText(a.from, b.from) || compareText(a.to, b.to));
  // R5: the live closing of the period, if it is closed (a reopened one is open again, F3).
  const closing = (await records('periodClose', PeriodCloseSchema)).find(
    (c) => c.id === periodCloseId(apartment.id, period.label) && isLiveClose(c),
  );
  // B5 (a): payments moved into the closed months by `income.excess` after the closing.
  const payments = own(await records('payment', PaymentSchema));
  const moved =
    closing?.inputs === undefined
      ? []
      : await excessMovedInto(store, payments, closing as typeof closing & { inputs: string[] });
  const instalments = await records('instalment', InstalmentSchema);
  const transactions = await records('transaction', BankTransactionSchema);
  // Deleted accounts too, as `accountBalances`: the money did move.
  const accounts = (await loadAll(store, 'account', AccountSchema, { includeDeleted: true }))
    .records;
  const movedIds = new Set(moved.map((m) => m.paymentId));
  return {
    status: 'ok',
    input: {
      apartment,
      period: { label: period.label, from: period.from, to: period.to },
      periods: spans,
      tenants: await records('tenant', TenantSchema),
      // F9 a: a stay without end lasts until the end of the tenant's latest contract, except in a
      // period closed before F9 a (`stayEndsOfClosing`).
      tenancies:
        stayEndsOfClosing(closing) === 'raw' ? tenancies : withContractEnds(tenancies, contracts),
      bills: own(await records('bill', BillSchema)),
      instalments: own(instalments),
      payments: payments.filter((p) => !movedIds.has(p.id)),
      ...(moved.length === 0 ? {} : { excessMoved: moved }),
      contracts,
      recoveries: own(await records('tenantRecovery', TenantRecoverySchema)),
      recoverableMovements: recoverableMovements({
        apartmentId: apartment.id,
        transactions,
        classes: await records('movementClass', MovementClassSchema),
      }),
      matches: [...matches, ...hand],
      tari: tariDebits({ instalments, matches, transactions, accounts, apartments }),
      shares: new Map(
        own(instalments).flatMap((i) => {
          const share = i.shared === undefined ? undefined : expectedOf(i, instalments);
          return share === undefined ? [] : [[i.id, share] as const];
        }),
      ),
      unverified: (await planMatch(store)).run.unverified,
      freeDebits: await loadFreeDebits(store, matches),
      ...(closing === undefined ? {} : { closing }),
      // R363: a period closed before plan 21 is recomputed with the split over the beds.
      split: splitOfClosing(closing),
    },
  };
}

/**
 * B5 (a): the live `canone` payments of the closed months whose latest change is an
 * `income.excess` and that the closing did not count (`inputs`): rent paid in excess moved there
 * after the closing.
 */
async function excessMovedInto(
  store: Store,
  payments: readonly Payment[],
  closing: { from: string; to: string; inputs: string[] },
): Promise<{ paymentId: string; tenantId: string; amount: Cents }[]> {
  const inside = payments.filter(
    (p) =>
      p.kind === 'canone' &&
      p.forMonth !== undefined &&
      closing.from <= p.forMonth &&
      p.forMonth <= closing.to &&
      !closing.inputs.includes(`payment/${p.id}`),
  );
  if (inside.length === 0) return [];
  const latest = latestOperationByPath((await readJournal(store)).operations);
  return inside
    .filter((p) => latest.get(recordPath('payment', p.id))?.kind === 'income.excess')
    .map((p) => ({ paymentId: p.id, tenantId: p.tenantId, amount: p.amount }));
}
