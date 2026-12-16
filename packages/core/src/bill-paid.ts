/**
 * R547 (user1, 16 Dec 2026): «Segna pagata» on a bill, by hand, with an optional note. One
 * `bill.paid` operation of the journal, undone with `undoOperation`; the settlement counts the bill
 * for its amount until a debit is matched to it. A closed period refuses it (`ClosedPeriodError`
 * from `commitChange`), as any change of what it counted.
 */
import { commitChange, writesBlocked } from './journal';
import { BillMatchSchema, BillSchema } from './model';
import type { ISODate } from './period';
import { parseOrThrow } from './parse';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';

export type MarkBillPaidResult =
  | { status: 'saved'; operationId: string; billId: string }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'unknown-bill' | 'already-paid' | 'future-date';
    };

/**
 * Marks the live bill `billId` paid by hand on `date` (not after `today`, the caller's day).
 * Refused without writing: `inconsistent-store`, `unknown-bill`, `already-paid` (marked already,
 * or a confirmed debit of its amount: an assumed match before B1 is none), `future-date`.
 */
export async function markBillPaid(
  store: Store,
  input: { billId: string; date: ISODate; note?: string; today: ISODate },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<MarkBillPaidResult> {
  const refuse = (reason: Extract<MarkBillPaidResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const before = (await loadAll(store, 'bill', BillSchema)).records.find(
    (b) => b.id === input.billId,
  );
  if (before === undefined) return refuse('unknown-bill');
  const debited = (await loadAll(store, 'match', BillMatchSchema)).records.some(
    (m) =>
      m.itemType === 'bill' &&
      m.itemId === before.id &&
      m.confirmed &&
      m.part === 'amount' &&
      m.by !== 'assumed',
  );
  if (before.paidByHand !== undefined || debited) return refuse('already-paid');
  if (input.date > input.today) return refuse('future-date');
  const note = input.note?.trim() ?? '';
  const after = parseOrThrow(
    BillSchema,
    {
      ...before,
      rev: before.rev + 1,
      paidByHand: { date: input.date, ...(note === '' ? {} : { note }) },
    },
    'bill',
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'bill.paid',
      apartmentId: after.apartmentId,
      summary:
        note === '' ? 'Bolletta segnata pagata a mano.' : `Bolletta segnata pagata a mano: ${note}`,
      changes: [{ path: recordPath('bill', after.id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id, billId: after.id };
}
