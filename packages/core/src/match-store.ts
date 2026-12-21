/**
 * Writing the matches of bills and instalments (plan 3c, task 3): the automatic run and the
 * confirmation by hand, each one operation of the journal. Only confirmed matches are saved;
 * proposals, ambiguous items and items to verify are computed again at every run («Mie scelte» 6).
 * A new confirmed match on a movement classified by a rule takes its place in the same
 * operation (question 6); a class confirmed by hand stays and the match is a proposal, which takes
 * its place only when a person confirms it (plan 65).
 * Nothing is written while `checkConsistency` reports a problem (R113).
 */
import { commissionLinks, debitsWithFeeRow } from './commission';
import type { FeeOf } from './commission';
import { commitChange, latestOperationByPath, readJournal, writesBlocked } from './journal';
import {
  MATCH_WINDOW,
  expectedDebit,
  matchToTransactions,
  sharedGroupProblem,
  statementPeriodsOf,
  validateMatches,
  matchId,
} from './match';
import type { MatchCheckError, MatchItemRef, MatchItemType, MatchResult } from './match';
import {
  AccountSchema,
  BankProfileSchema,
  BankTransactionSchema,
  BillMatchSchema,
  BillSchema,
  HandConfirmationSchema,
  InstalmentSchema,
  MovementClassSchema,
  PayableSchema,
  PeriodCloseSchema,
  PaymentSchema,
  StatementSchema,
  TaxPaymentSchema,
  TenantRecoverySchema,
  TransferSchema,
} from './model';
import type {
  BankTransaction,
  Bill,
  BillMatch,
  HandConfirmation,
  Instalment,
  MovementClass,
} from './model';
import { recoveriesUsing } from './condo-store';
import { payablesUsing } from './payable-store';
import { taxPaymentsUsing } from './tax-store';
import { cents, formatEuro } from './money';
import type { Cents } from './money';
import { excludedIds, legsOf } from './movements';
import { parseOrThrow } from './parse';
import { splitSharedDebit } from './split';
import { dispCodeOf } from './statement-read';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { takenBack } from './taken-back';
import { compareText } from './text';

export interface MatchProposal {
  /** `p-abb-<itemId>`. */
  id: string;
  itemType: MatchItemType;
  itemId: string;
  transactionId: string;
  /** `has-dependents`: the class carries an IMU rate, a recovery, a tax payment or a payable (U3). */
  reason: 'no-supplier' | 'amount-differs' | 'classified' | 'has-dependents' | 'undone';
  /** The movement has a class given by hand: confirming the match takes it away (plan 65). */
  replacesClass?: true;
}

export type MatchRunResult =
  | {
      status: 'matched';
      /** The confirmed matches written (amounts and commissions); with `dryRun`, to be written. */
      written: number;
      /** The automatic classes the new matches take the place of. */
      yielded: number;
      proposals: MatchProposal[];
      pending: MatchItemRef[];
      ambiguous: MatchResult['ambiguous'];
      /** «Da verificare» (B1): no statement covers them, no debit found; never taken as paid. */
      unverified: MatchItemRef[];
      /** The shared notices left out (their instalments stay in `pending`). */
      invalidGroups: MatchResult['invalidGroups'];
      /**
       * The fee rows held for a closed period (R515, `feeHeldByClosedPeriod`), sorted; absent
       * when none. The later phases of `runReconciliation` take them as used: they only wait.
       */
      heldFees?: string[];
      operationId?: string;
    }
  | { status: 'refused'; reason: 'inconsistent-store' };

const refKey = ({ itemType, itemId }: MatchItemRef): string => `${itemType}\u0000${itemId}`;
const ref = ({ itemType, itemId }: MatchItemRef): MatchItemRef => ({ itemType, itemId });
const live = <T extends { deleted?: boolean }>(records: T[]): T[] =>
  records.filter((r) => r.deleted !== true);
const plural = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/** Every record the matching reads, deleted ones included (for the `before` of a write). */
async function loadMatchState(store: Store) {
  const all = { includeDeleted: true };
  const classes = (await loadAll(store, 'movementClass', MovementClassSchema, all)).records;
  const matches = (await loadAll(store, 'match', BillMatchSchema, all)).records;
  const payments = live((await loadAll(store, 'payment', PaymentSchema, all)).records);
  const transfers = live((await loadAll(store, 'transfer', TransferSchema, all)).records);
  // U3: what leans on the class of a movement; replacing that class with a match would drop it
  // in silence. Who wins (the bill or the recovery) is the owner's call: never yield.
  const dependents = new Set([
    ...(await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records.flatMap((r) =>
      r.transactionId === undefined ? [] : [r.transactionId],
    ),
    ...(await loadAll(store, 'taxPayment', TaxPaymentSchema)).records.map((t) => t.transactionId),
    ...(await loadAll(store, 'payable', PayableSchema)).records.flatMap((p) =>
      p.paid?.transactionId === undefined ? [] : [p.paid.transactionId],
    ),
  ]);
  // Item 6 (plan 25): an item confirmed by hand is paid; it is never matched or «da verificare».
  const hand = new Set(
    (await loadAll(store, 'handConfirmation', HandConfirmationSchema)).records.map(
      (c) => `${c.itemType}\u0000${c.itemId}`,
    ),
  );
  const notByHand = <T extends { id: string }>(type: string, list: T[]) =>
    list.filter((r) => !hand.has(`${type}\u0000${r.id}`));
  const accounts = (await loadAll(store, 'account', AccountSchema, all)).records;
  // R515: the bank profile of each account, for its direct-debit fee and the code in the text.
  const profiles = new Map(
    (await loadAll(store, 'bankProfile', BankProfileSchema)).records.map((p) => [p.id, p]),
  );
  const profileOf = new Map(accounts.map((a) => [a.id, profiles.get(a.bankProfileId)]));
  const profile = (t: BankTransaction) =>
    t.accountId === undefined ? undefined : profileOf.get(t.accountId);
  const directDebitFee: FeeOf = (t) => profile(t)?.directDebitFee;
  // The code read from the description, in memory only: movements are never rewritten.
  const keyed = (t: BankTransaction): BankTransaction => {
    const p = profile(t);
    const code = t.dispCode ?? (p === undefined ? undefined : dispCodeOf(p, t.description));
    return code === t.dispCode ? t : { ...t, dispCode: code };
  };
  return {
    dependents,
    directDebitFee,
    /** The closings not reopened (R515, `feeHeldByClosedPeriod`). */
    closings: (await loadAll(store, 'periodClose', PeriodCloseSchema)).records.filter(
      (c) => c.reopened === undefined,
    ),
    accounts,
    statements: (await loadAll(store, 'statement', StatementSchema, all)).records,
    bills: notByHand('bill', (await loadAll(store, 'bill', BillSchema, all)).records),
    instalments: notByHand(
      'instalment',
      (await loadAll(store, 'instalment', InstalmentSchema, all)).records,
    ),
    transactions: (await loadAll(store, 'transaction', BankTransactionSchema, all)).records.map(
      keyed,
    ),
    matches,
    /** What a person took back (plan 64). */
    takenBack: takenBack((await readJournal(store)).operations),
    classes,
    /** The live class of each movement. */
    classOf: new Map(live(classes).map((c) => [c.transactionId, c])),
    /** Excluded, paid by a tenant or a leg of a transfer: never matched to a bill. */
    used: new Set([
      ...excludedIds(classes),
      ...payments.flatMap((p) => (p.transactionId === undefined ? [] : [p.transactionId])),
      ...transfers.flatMap(legsOf),
    ]),
  };
}
type MatchState = Awaited<ReturnType<typeof loadMatchState>>;

/**
 * R515, decided by user1 on 9 December 2026 («Lasciale fuori», R517; review I3, N1): a
 * commission newly tied on an account
 * whose bank profile has `directDebitFee` is not written when its bill was counted at a closing of
 * its apartment that is not reopened (`bill/<id>` in the closing's `inputs`; a closing written
 * before `inputs` counted every bill of its months), as R492 and `confirmPastYear` leave closed
 * periods alone; the fee row stays an unmatched movement, listed by `planMatch` (`heldFees`). A
 * bill entered after the closing goes into the supplementary settlement with its fee. A bill that
 * runs past the closed months keeps its whole fee held (one movement, never split by period).
 */
function feeHeldByClosedPeriod(state: MatchState, m: BillMatch): boolean {
  if (m.part !== 'commission' || m.itemType !== 'bill') return false;
  const row = state.transactions.find((t) => t.id === m.transactionId);
  const bill = state.bills.find((b) => b.id === m.itemId);
  if (row === undefined || bill === undefined || state.directDebitFee(row) === undefined) {
    return false;
  }
  const [from, to] = [bill.periodStart.slice(0, 7), bill.periodEnd.slice(0, 7)];
  return state.closings.some(
    (c) =>
      c.apartmentId === bill.apartmentId &&
      c.from <= to &&
      c.to >= from &&
      (c.inputs?.includes(`bill/${bill.id}`) ?? true),
  );
}

/** A class confirmed by hand (no rule): it stays, a match on its movement is a proposal. */
const byHand = (c: MovementClass | undefined): boolean => c !== undefined && c.ruleId === undefined;

/** The writes of the new matches, plus the deletion of the classes they replace. */
function changesOf(state: MatchState, written: BillMatch[]) {
  const stored = new Map(state.matches.map((m) => [m.id, m]));
  const yielded = [...new Set(written.map((m) => m.transactionId))]
    .flatMap((id) => {
      const c = state.classOf.get(id);
      return c === undefined ? [] : [c];
    })
    .sort((a, b) => compareText(a.id, b.id));
  const apartments = new Set(
    written.map((m) => state.transactions.find((t) => t.id === m.transactionId)?.apartmentId),
  );
  const [apartmentId] = apartments;
  return {
    yielded: yielded.length,
    where: apartments.size === 1 && apartmentId !== undefined ? { apartmentId } : {},
    changes: [
      ...written.map((m) => ({
        path: recordPath('match', m.id),
        before: stored.get(m.id),
        after: m,
      })),
      ...yielded.map((c) => ({
        path: recordPath('movementClass', c.id),
        before: c,
        after: undefined,
      })),
    ],
  };
}

/**
 * Matches the live bills and instalments with the live movements that are not excluded, carry
 * no live payment and are no leg of a live transfer, over the periods of the statements (`statementPeriodsOf`) and the window of
 * R30, keeping the matches already saved. Writes the new confirmed automatic matches in one
 * `match.reconcile` operation; none when there are none or with `dryRun`. Running it again on
 * the same state writes nothing.
 */
export async function runMatch(
  store: Store,
  profileId: string,
  clock: () => string,
  newId: () => string,
  options: { dryRun?: boolean } = {},
): Promise<MatchRunResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const { run, written, changes, where } = await planMatch(store);
  if (options.dryRun === true || written.length === 0) return run;

  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'match.reconcile',
      ...where,
      summary: `Abbinate le voci: ${plural(written.length, 'automatica', 'automatiche')}${run.proposals.length > 0 ? `, ${String(run.proposals.length)} da rivedere` : ''}.`,
      changes,
    },
    clock,
    newId,
  );
  return { ...run, operationId: operation.id };
}

/**
 * What `runMatch` would write on the current state, without checking it or writing: its result,
 * the new confirmed matches and their changes. `runReconciliation` reads it for a dry run.
 */
export async function planMatch(store: Store) {
  const state = await loadMatchState(store);
  const result = matchToTransactions({
    bills: state.bills,
    instalments: state.instalments,
    transactions: state.transactions.filter((t) => !state.used.has(t.id)),
    window: MATCH_WINDOW,
    statementPeriods: statementPeriodsOf(state.accounts, state.statements),
    existing: state.matches,
    takenBack: state.takenBack,
    directDebitFee: state.directDebitFee,
  });
  const saved = new Set(live(state.matches).map((m) => m.id));
  const fresh = result.matches.filter((m) => !saved.has(m.id));
  const automatic = fresh.filter((m) => m.confirmed && m.by === 'auto');
  // An item with a part on a movement classified by hand is not written at all.
  const blocked = new Set(
    automatic.filter((m) => byHand(state.classOf.get(m.transactionId))).map(refKey),
  );
  const dependentItems = new Set(
    automatic
      .filter(
        (m) =>
          state.classOf.get(m.transactionId)?.imu !== undefined ||
          (state.classOf.has(m.transactionId) && state.dependents.has(m.transactionId)),
      )
      .map(refKey),
  );
  for (const key of dependentItems) blocked.add(key);
  const held = automatic.filter((m) => !blocked.has(refKey(m)) && feeHeldByClosedPeriod(state, m));
  const written = automatic.filter((m) => !blocked.has(refKey(m)) && !held.includes(m));
  // A fee inside its own debit (one row) is that debit's: it has a use, there is no row to list.
  const amounts = new Set(
    [...live(state.matches), ...written]
      .filter((m) => m.part === 'amount')
      .map((m) => m.transactionId),
  );
  /** The fee rows held by `feeHeldByClosedPeriod`: no use, and no movement to look at. */
  const heldFees = [
    ...new Set(held.map((m) => m.transactionId).filter((id) => !amounts.has(id))),
  ].sort(compareText);
  const billAmount = new Map(state.bills.map((b) => [b.id, expectedDebit(b)]));
  const proposal = (m: BillMatch, reason: MatchProposal['reason']): MatchProposal => ({
    id: `p-abb-${m.itemId}`,
    ...ref(m),
    transactionId: m.transactionId,
    reason,
    // Not with dependents: `confirmMatch` refuses those, nothing is taken away.
    ...(byHand(state.classOf.get(m.transactionId)) &&
    state.classOf.get(m.transactionId)?.imu === undefined &&
    !state.dependents.has(m.transactionId)
      ? { replacesClass: true as const }
      : {}),
  });
  const proposals = [
    ...fresh
      .filter((m) => !m.confirmed)
      .map((m) =>
        proposal(
          m,
          state.takenBack.movements.has(m.transactionId)
            ? 'undone'
            : m.amount === billAmount.get(m.itemId)
              ? 'no-supplier'
              : 'amount-differs',
        ),
      ),
    ...automatic
      .filter((m) => m.part === 'amount' && blocked.has(refKey(m)))
      .map((m) => proposal(m, dependentItems.has(refKey(m)) ? 'has-dependents' : 'classified')),
  ].sort((a, b) => compareText(a.id, b.id));
  const { yielded, changes, where } = changesOf(state, written);
  const run = {
    status: 'matched' as const,
    written: written.length,
    yielded,
    proposals,
    pending: result.pending,
    ambiguous: result.ambiguous,
    // «Da verificare» (B1): no statement covers them and no debit was found; never paid.
    unverified: result.unverified,
    invalidGroups: result.invalidGroups,
    // Only when there are: the shape of the run stays as it was otherwise.
    ...(heldFees.length === 0 ? {} : { heldFees }),
  };
  return { run, written, changes, where, heldFees };
}

export interface ConfirmMatchInput {
  parts: {
    itemType: MatchItemType;
    itemId: string;
    transactionId: string;
    amount: Cents;
    part: 'amount' | 'commission';
  }[];
}

export type ConfirmMatchResult =
  | {
      status: 'confirmed';
      operationId: string;
      matchIds: string[];
      /** Bills confirmed for the debited amount, not the document's (R2, I1). */
      amountDiffers?: string[];
    }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'empty-parts'
        | 'unknown-item'
        | 'unknown-transaction'
        | 'transaction-used'
        | 'duplicate-part'
        | 'invalid-group'
        | 'class-has-dependents';
    }
  | { status: 'refused'; reason: 'invalid-matches'; errors: MatchCheckError[] };

/** The expected amount of an item; for an instalment of a shared notice, its share of the total. */
function expectedOf(item: Bill | Instalment, instalments: Instalment[]): Cents | undefined {
  const shared = 'rata' in item ? item.shared : undefined;
  if (shared === undefined) return expectedDebit(item);
  const { groupId, groupTotal } = shared;
  const group = instalments
    .filter((i) => i.shared?.groupId === groupId)
    .sort((a, b) => compareText(a.id, b.id));
  // The same check as the automatic matching: an invalid notice has no share to confirm.
  if (sharedGroupProblem(group) !== undefined) return undefined;
  const shares = splitSharedDebit(
    cents(-groupTotal),
    group.map((i) => ({
      itemId: i.id,
      weight: (i.shared as NonNullable<Instalment['shared']>).weight,
    })),
    shared.outside,
  );
  return shares.find((s) => s.itemId === item.id)?.amount as Cents;
}

/**
 * Confirms by hand the matches of `parts` (several items, several movements), `by: 'manual'`, in
 * one `match.confirm` operation. The parts together with the confirmed matches already saved must
 * pass `validateMatches` on their items and movements (R2: the sums must add up). A movement that
 * is excluded, carries a live payment or is a leg of a live transfer is `transaction-used`; two
 * parts with the same match id are `duplicate-part`; an instalment of a shared notice that
 * `sharedGroupProblem` rejects is `invalid-group`; the class of the movement yields, by hand or
 * automatic (plan 65), but for the IMU rate of an F24 (`class-has-dependents`).
 * Refusals write nothing.
 */
export async function confirmMatch(
  store: Store,
  input: ConfirmMatchInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ConfirmMatchResult> {
  const refuse = (
    reason: Exclude<
      Extract<ConfirmMatchResult, { status: 'refused' }>['reason'],
      'invalid-matches'
    >,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  if (input.parts.length === 0) return refuse('empty-parts');
  const state = await loadMatchState(store);
  const bills = live(state.bills);
  const instalments = live(state.instalments);
  const transactions = live(state.transactions);
  const itemOf = (p: MatchItemRef) =>
    p.itemType === 'bill'
      ? bills.find((b) => b.id === p.itemId)
      : instalments.find((i) => i.id === p.itemId);
  if (input.parts.some((p) => itemOf(p) === undefined)) return refuse('unknown-item');
  const txOf = (id: string) => transactions.find((t) => t.id === id);
  if (input.parts.some((p) => txOf(p.transactionId) === undefined)) {
    return refuse('unknown-transaction');
  }
  if (input.parts.some((p) => state.used.has(p.transactionId))) return refuse('transaction-used');
  // U3: a class with a recovery, a tax payment or a payable on it never yields.
  if (
    input.parts.some(
      (p) =>
        state.classOf.get(p.transactionId)?.imu !== undefined ||
        (state.classOf.has(p.transactionId) && state.dependents.has(p.transactionId)),
    )
  ) {
    return refuse('class-has-dependents');
  }
  // R515: a bill confirmed for the whole debit, when that is the bill plus the direct-debit fee of
  // the profile, is matched for its amount and the fee is its commission, as the matching does.
  // Review M1: a debit with a fee row of its own is confirmed as it is.
  const withFeeRow = debitsWithFeeRow(state.transactions, state.directDebitFee);
  const parts = input.parts.flatMap((p) => {
    const t = txOf(p.transactionId) as BankTransaction;
    const fee = state.directDebitFee(t);
    const bill = p.itemType === 'bill' ? bills.find((b) => b.id === p.itemId) : undefined;
    const document = bill === undefined ? undefined : expectedDebit(bill);
    const alone = input.parts.every((q) => q.transactionId !== p.transactionId || q === p);
    if (
      p.part !== 'amount' ||
      fee === undefined ||
      document === undefined ||
      document <= 0 ||
      !alone ||
      withFeeRow.has(t.id) ||
      p.amount !== -t.amount ||
      p.amount !== document + fee
    ) {
      return [p];
    }
    return [
      { ...p, amount: document },
      { ...p, part: 'commission' as const, amount: fee },
    ];
  });
  const ids = parts.map((p) => matchId(p, p.part, p.transactionId));
  if (new Set(ids).size !== ids.length) return refuse('duplicate-part');
  const expected = new Map(
    parts.map((p) => [refKey(p), expectedOf(itemOf(p) as Bill | Instalment, instalments)]),
  );
  if ([...expected.values()].includes(undefined)) return refuse('invalid-group');
  // R2 «conta l'importo addebitato» (I1): a bill (never an instalment or an F24, which stay
  // pending until the document is corrected) may be confirmed for the whole debit of its one
  // movement when it differs from the document; the match keeps the debited amount.
  const amountDiffers: string[] = [];
  for (const p of parts) {
    if (p.itemType !== 'bill' || p.part !== 'amount') continue;
    const own = parts.filter((q) => q.itemType === 'bill' && q.itemId === p.itemId);
    const debit = -(txOf(p.transactionId) as BankTransaction).amount;
    const document = expected.get(refKey(p)) as Cents;
    const alone = parts.every((q) => q.transactionId !== p.transactionId || q === p);
    if (
      own.length === 1 &&
      alone &&
      p.amount === debit &&
      debit !== document &&
      Math.sign(debit) === Math.sign(document)
    ) {
      expected.set(refKey(p), cents(debit));
      amountDiffers.push(p.itemId);
    }
  }

  const matches = parts.map((p, i) =>
    parseOrThrow(
      BillMatchSchema,
      {
        id: ids[i],
        v: 1,
        rev: 1,
        ...ref(p),
        transactionId: p.transactionId,
        transactionDate: txOf(p.transactionId)?.date,
        amount: p.amount,
        part: p.part,
        confirmed: true,
        by: 'manual',
      },
      'match',
    ),
  );
  const items = new Map(
    parts.map((p) => [refKey(p), { ...ref(p), expected: expected.get(refKey(p)) as Cents }]),
  );
  const { errors } = validateMatches({
    items: [...items.values()],
    transactions: parts.map((p) => txOf(p.transactionId) as BankTransaction),
    matches: [...live(state.matches), ...matches],
  });
  if (errors.length > 0) return { status: 'refused', reason: 'invalid-matches', errors };

  const { changes, where } = changesOf(state, matches);
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'match.confirm',
      ...where,
      summary: `Confermato un abbinamento: ${plural(items.size, 'voce', 'voci')}.`,
      changes,
    },
    clock,
    newId,
  );
  return {
    status: 'confirmed',
    operationId: operation.id,
    matchIds: matches.map((m) => m.id),
    ...(amountDiffers.length > 0 ? { amountDiffers: amountDiffers.sort(compareText) } : {}),
  };
}

export type CancelMatchResult =
  | { status: 'cancelled'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-match' | 'not-automatic' }
  | { status: 'refused'; reason: 'has-dependents'; recordIds: string[] };

/**
 * Cancels an automatic match by itself (plan 64, as R121): a `match.cancel-auto` operation that
 * deletes it with the other automatic matches of its debit (the items of a shared notice) and of
 * the commissions of that debit, which `undoOperation` takes back. The pair is never matched
 * again and the movement is never automatic again: another match or a class of it is to confirm.
 * Automatic: a live match whose latest change is a `match.reconcile` (`not-automatic` otherwise).
 * A recovery, a tax payment or a payable on the debit is `has-dependents`.
 */
export async function cancelAutomaticMatch(
  store: Store,
  id: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<CancelMatchResult> {
  const refuse = (reason: 'inconsistent-store' | 'unknown-match' | 'not-automatic') =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const state = await loadMatchState(store);
  const matches = live(state.matches);
  const target = matches.find((m) => m.id === id);
  if (target === undefined) return refuse('unknown-match');
  const latest = latestOperationByPath((await readJournal(store)).operations);
  const automatic = (m: BillMatch): boolean =>
    latest.get(recordPath('match', m.id))?.kind === 'match.reconcile';
  if (!automatic(target)) return refuse('not-automatic');
  const transactions = live(state.transactions);
  // As the matching linked them.
  const links = commissionLinks(
    transactions.filter((t) => !state.used.has(t.id)),
    state.directDebitFee,
    matches,
  );
  const debitOf = (m: BillMatch): string =>
    m.part === 'commission' ? (links.get(m.transactionId)?.id ?? m.transactionId) : m.transactionId;
  const debit = debitOf(target);
  const gone = matches.filter((m) => automatic(m) && debitOf(m) === debit);
  const ids = [...new Set(gone.map((m) => m.transactionId))];
  const recordIds = [
    ...(await taxPaymentsUsing(store, ids)),
    ...(await recoveriesUsing(store, ids)),
    ...(await payablesUsing(store, ids)),
  ].sort(compareText);
  if (recordIds.length > 0) return { status: 'refused', reason: 'has-dependents', recordIds };
  const apartmentId = transactions.find((t) => t.id === debit)?.apartmentId;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'match.cancel-auto',
      ...(apartmentId === undefined ? {} : { apartmentId }),
      summary: 'Annullato un abbinamento automatico.',
      changes: gone.map((m) => ({
        path: recordPath('match', m.id),
        before: m,
        after: undefined,
      })),
    },
    clock,
    newId,
  );
  return { status: 'cancelled', operationId: operation.id };
}

export type RejectMatchResult =
  | { status: 'rejected'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-proposal' };

/**
 * #39 (R535): the proposal of `itemType/itemId` on `transactionId`, recomputed by `planMatch`
 * (gone: `unknown-proposal`), is set aside in one `match.reject` operation: the pair
 * `matchId(item, 'amount', transactionId)` written as a deleted, unconfirmed `by: 'manual'` match
 * (`before`: the stored one, if any). `takenBack` reads it: the pair is never proposed or matched
 * again. The movement is free: its outgoing proposal shows, a rule may classify it.
 */
export async function rejectMatchProposal(
  store: Store,
  input: { itemType: MatchItemType; itemId: string; transactionId: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<RejectMatchResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const { run } = await planMatch(store);
  const proposal = run.proposals.find(
    (p) =>
      p.itemType === input.itemType &&
      p.itemId === input.itemId &&
      p.transactionId === input.transactionId,
  );
  const state = await loadMatchState(store);
  const transaction = live(state.transactions).find((t) => t.id === input.transactionId);
  if (proposal === undefined || transaction === undefined) {
    return { status: 'refused', reason: 'unknown-proposal' };
  }
  const id = matchId(input, 'amount', transaction.id);
  const record = parseOrThrow(
    BillMatchSchema,
    {
      id,
      v: 1,
      rev: 1,
      ...ref(input),
      transactionId: transaction.id,
      transactionDate: transaction.date,
      amount: -transaction.amount,
      part: 'amount',
      confirmed: false,
      by: 'manual',
      deleted: true,
    },
    'match',
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'match.reject',
      ...(transaction.apartmentId === undefined ? {} : { apartmentId: transaction.apartmentId }),
      summary: `Tolta la proposta di una bolletta su un'uscita di ${formatEuro(cents(-transaction.amount))} del ${transaction.date}.`,
      changes: [
        {
          path: recordPath('match', id),
          before: state.matches.find((m) => m.id === id),
          after: record,
        },
      ],
    },
    clock,
    newId,
  );
  return { status: 'rejected', operationId: operation.id };
}

export type ConfirmPastYearResult =
  | {
      status: 'confirmed';
      operationId: string;
      count: number;
      total: Cents;
      /** The apartments left out: a period of theirs closed in the year (answer of user1). */
      skippedApartmentIds?: string[];
    }
  | { status: 'refused'; reason: 'inconsistent-store' | 'not-past-year' }
  | { status: 'refused'; reason: 'nothing-to-confirm'; skippedApartmentIds?: string[] };

/**
 * Item 6 of plan 25 (decided by user1, 19 Nov 2026): every item «da verificare» (B1: no statement
 * of its paying account covers it and no debit was found) whose reference day (due date, else the
 * end of a bill's period) falls in `year`, a year before the one of `today`, confirmed paid by
 * hand in one `match.hand-confirm` operation that `annulla-riconciliazione` undoes: a
 * `handConfirmation` each, for the expected amount (a shared notice's share as the matching
 * splits it). An item whose months touch a live closing (not reopened) of its apartment is left
 * out and its apartment listed (`skippedApartmentIds`, answer of user1, 19 Nov 2026); the others
 * are confirmed. Refused, writing nothing: `inconsistent-store`, `not-past-year`,
 * `nothing-to-confirm` (with the skipped apartments). The guard (F5) still refuses an item of a
 * closed period of another year. Returns the count and the sum of the expected amounts.
 */
export async function confirmPastYear(
  store: Store,
  input: { year: string; today: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ConfirmPastYearResult> {
  const refuse = (reason: Extract<ConfirmPastYearResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  if (!/^[0-9]{4}$/.test(input.year) || input.year >= input.today.slice(0, 4)) {
    return refuse('not-past-year');
  }
  const { run } = await planMatch(store);
  const bills = live((await loadAll(store, 'bill', BillSchema)).records);
  const instalments = live((await loadAll(store, 'instalment', InstalmentSchema)).records);
  const before = (
    await loadAll(store, 'handConfirmation', HandConfirmationSchema, { includeDeleted: true })
  ).records;
  const shareOf = (i: Instalment): Cents => {
    if (i.shared === undefined) return expectedDebit(i);
    const group = instalments.filter((m) => m.shared?.groupId === i.shared?.groupId);
    const parts = splitSharedDebit(
      cents(-i.shared.groupTotal),
      group.map((m) => ({ itemId: m.id, weight: m.shared?.weight ?? cents(0) })),
      i.shared.outside,
    );
    return cents(-(parts.find((p) => p.itemId === i.id)?.amount ?? 0));
  };
  // Round 4 of the review: an item is left out when its months touch a closed period of its
  // apartment (what the guard checks), whatever the year of that period.
  const closings = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records.filter(
    (c) => c.reopened === undefined,
  );
  const inClosed = (apartmentId: string, from: string, to: string) =>
    closings.some((c) => c.apartmentId === apartmentId && c.from <= to && c.to >= from);
  const skipped = new Set<string>();
  const records: HandConfirmation[] = [];
  for (const ref of run.unverified) {
    const bill = ref.itemType === 'bill' ? bills.find((b) => b.id === ref.itemId) : undefined;
    const inst =
      ref.itemType === 'instalment' ? instalments.find((i) => i.id === ref.itemId) : undefined;
    const date = bill !== undefined ? (bill.dueDate ?? bill.periodEnd) : inst?.dueDate;
    const item = bill ?? inst;
    if (item === undefined || date === undefined || date.slice(0, 4) !== input.year) continue;
    const [from, to] =
      bill !== undefined
        ? [bill.periodStart.slice(0, 7), bill.periodEnd.slice(0, 7)]
        : [inst?.coversFrom ?? '', inst?.coversTo ?? ''];
    if (inClosed(item.apartmentId, from, to)) {
      skipped.add(item.apartmentId);
      continue;
    }
    records.push(
      parseOrThrow(
        HandConfirmationSchema,
        {
          id: `hc-${ref.itemType}-${ref.itemId}`,
          v: 1,
          rev: 1,
          itemType: ref.itemType,
          itemId: ref.itemId,
          apartmentId: item.apartmentId,
          amount: bill !== undefined ? expectedDebit(bill) : shareOf(inst as Instalment),
          date,
          year: input.year,
        },
        'handConfirmation',
      ),
    );
  }
  const skippedApartmentIds = [...skipped].sort(compareText);
  const listed = skippedApartmentIds.length === 0 ? {} : { skippedApartmentIds };
  if (records.length === 0) return { status: 'refused', reason: 'nothing-to-confirm', ...listed };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'match.hand-confirm',
      summary: `Confermate a mano ${String(records.length)} voci da verificare del ${input.year}.`,
      changes: records.map((r) => ({
        path: recordPath('handConfirmation', r.id),
        before: before.find((b) => b.id === r.id),
        after: r,
      })),
    },
    clock,
    newId,
  );
  return {
    status: 'confirmed',
    operationId: operation.id,
    count: records.length,
    total: cents(records.reduce((sum, r) => sum + r.amount, 0)),
    ...listed,
  };
}

/**
 * Item 6: the confirmations by hand as matches for the settlement (never written): paid on their
 * day for the expected amount. Only the readers of «is it paid» get them, never the balances.
 */
export function handMatches(confirmations: readonly HandConfirmation[]): BillMatch[] {
  return confirmations
    .filter((c) => c.deleted !== true)
    .map((c) =>
      BillMatchSchema.parse({
        id: c.id,
        v: 1,
        rev: 1,
        itemType: c.itemType,
        itemId: c.itemId,
        transactionId: c.id,
        transactionDate: c.date,
        amount: c.amount,
        part: 'amount',
        confirmed: true,
        by: 'manual',
      }),
    );
}

/**
 * Item 6, G2-I2: the matches every reader of «is it paid» uses: the saved ones (deleted included,
 * as `loadAll` with `includeDeleted` when asked) and the confirmations by hand (`handMatches`).
 */
export async function loadPaidMatches(store: Store): Promise<BillMatch[]> {
  return [
    ...(await loadAll(store, 'match', BillMatchSchema)).records,
    ...handMatches((await loadAll(store, 'handConfirmation', HandConfirmationSchema)).records),
  ];
}
