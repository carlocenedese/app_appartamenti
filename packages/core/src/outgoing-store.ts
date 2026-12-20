/**
 * Writing the outgoings (plan 3c, task 6): the automatic run, the confirmation of a proposal with
 * its rule and the cancellation of one automatic class, each one operation of the journal.
 * Nothing is written while `checkConsistency` reports a problem (R113). Summaries carry counts.
 */
import { z } from 'zod';
import { depositReturnMark } from './period-close';
import { planIncome } from './income-store';
import { commitChange, latestOperationByPath, readJournal, writesBlocked } from './journal';
import {
  AccountSchema,
  ApartmentSchema,
  BankProfileSchema,
  BankTransactionSchema,
  BillMatchSchema,
  BillSchema,
  ImuRuleSchema,
  ImuYearSchema,
  MovementClassSchema,
  MovementRuleSchema,
  OutgoingKindSchema,
  PayerSchema,
  PaymentSchema,
  SupplierProfileSchema,
  TenancySchema,
  TenantSchema,
  TransferSchema,
} from './model';
import type { MovementClass, OutgoingKind, Payment } from './model';
import { cents, formatEuro } from './money';
import type { Cents } from './money';
import { movementUses } from './movements';
import { accountBalances, balanceChanges, loadBalanceInput } from './balances';
import type { PairChange } from './balances';
import { recoveriesUsing } from './condo-store';
import { payablesUsing } from './payable-store';
import { taxPaymentsUsing } from './tax-store';
import {
  isPayerIban,
  nameOnlyIncoming,
  outgoingCandidate,
  reconcileOutgoing,
  validRules,
} from './outgoing';
import type { MovementClassDraft, OutgoingProposal } from './outgoing';
import { loadRentExcesses } from './income-store';
import { parseOrThrow } from './parse';
import { firstPresenceDay } from './payers';
import { addDays, isoDate } from './period';
import type { ISODate, YearMonth } from './period';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { compareText } from './text';

const plural = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/**
 * Every record the outgoings read, deleted ones included, and the journal; `used` are the
 * movements with a use (`movementUses`), plus `alsoUsed` (what a phase before would take).
 */
async function loadOutgoingState(store: Store, alsoUsed: ReadonlySet<string> = new Set()) {
  const all = { includeDeleted: true };
  const classes = (await loadAll(store, 'movementClass', MovementClassSchema, all)).records;
  const matches = (await loadAll(store, 'match', BillMatchSchema, all)).records;
  const uses = movementUses({
    classes,
    payments: (await loadAll(store, 'payment', PaymentSchema, all)).records,
    matches,
    transfers: (await loadAll(store, 'transfer', TransferSchema, all)).records,
  });
  const state = {
    accounts: (await loadAll(store, 'account', AccountSchema, all)).records,
    transactions: (await loadAll(store, 'transaction', BankTransactionSchema, all)).records,
    classes,
    rules: (await loadAll(store, 'movementRule', MovementRuleSchema, all)).records,
    payers: (await loadAll(store, 'payer', PayerSchema, all)).records,
    tenants: (await loadAll(store, 'tenant', TenantSchema, all)).records,
    bills: (await loadAll(store, 'bill', BillSchema, all)).records,
    supplierProfiles: (await loadAll(store, 'supplierProfile', SupplierProfileSchema, all)).records,
    matches,
    used: new Set([...alsoUsed, ...uses.keys()]),
    operations: (await readJournal(store)).operations,
    bankProfiles: (await loadAll(store, 'bankProfile', BankProfileSchema, all)).records,
    imuRules: (await loadAll(store, 'imuRule', ImuRuleSchema, all)).records,
    imuYears: (await loadAll(store, 'imuYear', ImuYearSchema, all)).records,
  };
  return { ...state, result: reconcileOutgoing(state) };
}
type OutgoingState = Awaited<ReturnType<typeof loadOutgoingState>>;

/**
 * What `runOutgoing` would write on the current state, without checking it or writing, and the
 * movements of those classes that are incoming (`runReconciliation` keeps them from the income).
 */
export async function planOutgoing(store: Store, alsoUsed?: ReadonlySet<string>) {
  const state = await loadOutgoingState(store, alsoUsed);
  const incoming = state.result.classes
    .filter((c) => (state.transactions.find((t) => t.id === c.transactionId)?.amount ?? 0) > 0)
    .map((c) => c.transactionId);
  return { ...state.result, incoming };
}

const classChange = (state: OutgoingState, draft: MovementClassDraft) => {
  const after = parseOrThrow(MovementClassSchema, { ...draft, v: 1, rev: 1 }, 'movementClass');
  return {
    path: recordPath('movementClass', after.id),
    before: state.classes.find((c) => c.id === after.id),
    after,
  };
};

/** The apartment of the account of each movement, when they are all one. */
function apartmentOf(state: OutgoingState, transactionIds: string[]) {
  const apartments = new Set(
    transactionIds.map((id) => {
      const tx = state.transactions.find((t) => t.id === id);
      return state.accounts.find((a) => a.id === tx?.accountId)?.apartmentId;
    }),
  );
  const [apartmentId] = apartments;
  return apartments.size === 1 && apartmentId !== undefined ? { apartmentId } : {};
}

export type OutgoingRunResult =
  | {
      status: 'reconciled';
      /** The automatic classes written; with `dryRun`, the ones that would be written. */
      written: number;
      /** Their movements, sorted. */
      classified: string[];
      proposals: OutgoingProposal[];
      missingDocument: string[];
      /** The incoming movements to classify as refunds (`reconcileOutgoing`); absent when none. */
      refunds?: OutgoingProposal[];
      operationId?: string;
    }
  | { status: 'refused'; reason: 'inconsistent-store' };

/**
 * Writes the automatic classes of `reconcileOutgoing` in one `outgoing.reconcile` operation; none
 * when there are none or with `dryRun`. Running it again on the same state writes nothing.
 * `alsoUsed`: movements to skip as well (what a dry run of `runReconciliation` would write).
 */
export async function runOutgoing(
  store: Store,
  profileId: string,
  clock: () => string,
  newId: () => string,
  options: { dryRun?: boolean; alsoUsed?: ReadonlySet<string> } = {},
): Promise<OutgoingRunResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const state = await loadOutgoingState(store, options.alsoUsed);
  const { classes, proposals, missingDocument, refunds } = state.result;
  const classified = classes.map((c) => c.transactionId);
  const result = {
    status: 'reconciled' as const,
    written: classes.length,
    classified,
    proposals,
    missingDocument,
    ...(refunds === undefined ? {} : { refunds }),
  };
  if (options.dryRun === true || classes.length === 0) return result;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'outgoing.reconcile',
      ...apartmentOf(state, classified),
      summary: `Classificate le uscite: ${plural(classes.length, 'automatica', 'automatiche')}, ${String(proposals.length)} da rivedere.`,
      changes: classes.map((c) => classChange(state, c)),
    },
    clock,
    newId,
  );
  return { ...result, operationId: operation.id };
}

/** The kinds as the journal says them. */
const KIND_WORDS: Record<OutgoingKind, string> = {
  utenze: 'Utenze',
  tasse: 'Tasse',
  condominio: 'Condominio',
  mutuo: 'Mutuo',
  altro: 'Altro',
};

export interface ConfirmOutgoingInput {
  /** A `p-uscita-` or `p-f24-` proposal, or the `p-chi-` `new-payer` of an incoming one. */
  proposalId: string;
  kind: OutgoingKind;
  apartmentId: string;
  /** False for «solo questa volta» («Mie scelte» 8): no rule is saved. */
  rememberRule: boolean;
  /**
   * An F24 (decision 5): `kind` must be `tasse`, the class has `f24: true` and no rule is saved.
   * False on a `p-f24-` proposal: an ordinary outgoing (the pattern was wrong).
   */
  f24?: boolean;
}

export type ConfirmOutgoingResult =
  | { status: 'confirmed'; operationId: string; classId: string; ruleId?: string }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'unknown-proposal'
        | 'unknown-apartment'
        | 'rule-conflict-dates'
        | 'f24-not-tasse'
        | 'f24-not-outgoing';
    };

/**
 * Confirms the proposal `proposalId` as recomputed on the current state (gone since:
 * `unknown-proposal`): a `p-uscita-` of the outgoings, or a «chi» `new-payer` of the income for
 * an incoming candidate (`outgoingCandidate`, so a key without a valid payer). Writes
 * `mc-<transactionId>` without `ruleId` and, with `rememberRule` and a key (never a name alone
 * on an incoming one, R517), the rule
 * `rule-<transactionId>` last, in one `outgoing.confirm` operation. `apartmentId` must be a live
 * apartment (`unknown-apartment`), any of them, also for an F24 (question 5). With `f24` the
 * class is `tasse` (`f24-not-tasse` otherwise) with `f24: true`, and never gets a rule; an incoming
 * movement is never an F24 (`f24-not-outgoing`). The new rule closes the valid rules in conflict
 * with it (another category or apartment) with `validTo` the day before the movement and starts
 * itself on the movement (`validFrom`), in the same operation; one of them starting on or after
 * the movement is `rule-conflict-dates` (user1, 15 Nov 2026). On an older movement the new rule
 * also ends (`validTo`) the day before the nearest live rule of the same key, account and
 * direction that starts after the movement. No rule on the IBAN of a valid payer (R130): the
 * confirmation then classifies that movement only.
 */
export async function confirmOutgoing(
  store: Store,
  input: ConfirmOutgoingInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ConfirmOutgoingResult> {
  const refuse = (reason: Extract<ConfirmOutgoingResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const state = await loadOutgoingState(store);
  let transactionId = state.result.proposals.find((p) => p.id === input.proposalId)?.transactionId;
  if (transactionId === undefined && input.proposalId.startsWith('p-chi-')) {
    const chi = (await planIncome(store)).result.proposals.find(
      (p) => p.id === input.proposalId && p.step === 'chi' && p.reason === 'new-payer',
    );
    transactionId = chi?.transactionId;
  }
  const tx = state.transactions.find((t) => t.id === transactionId);
  const candidate = tx === undefined ? undefined : outgoingCandidate(tx, state);
  if (tx === undefined || candidate === undefined) return refuse('unknown-proposal');
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  if (!apartments.some((a) => a.id === input.apartmentId)) return refuse('unknown-apartment');

  const kind = OutgoingKindSchema.parse(input.kind);
  const f24 = input.f24 === true;
  if (f24 && kind !== 'tasse') return refuse('f24-not-tasse');
  if (f24 && candidate.direction !== 'out') return refuse('f24-not-outgoing'); // R129
  const changes: { path: string; before: unknown; after: unknown }[] = [
    classChange(state, {
      id: `mc-${tx.id}`,
      transactionId: tx.id,
      kind,
      apartmentId: input.apartmentId,
      ...(f24 ? { f24: true as const } : {}),
    }),
  ];
  const { key } = candidate;
  const remember =
    input.rememberRule &&
    !f24 &&
    key !== undefined &&
    !isPayerIban(tx, key, state) &&
    !nameOnlyIncoming(candidate);
  // A new rule closes the live rules in conflict with it (same key, account and direction,
  // another category or apartment) the day before the movement (user1, 15 Nov 2026): from then
  // on the newer rule holds. One that starts on or after the movement is not decided here.
  const dayBefore = addDays(tx.date as ISODate, -1);
  const closed = remember
    ? validRules(state.rules, tx, candidate.direction, key).filter(
        (r) => r.kind !== kind || r.apartmentId !== input.apartmentId,
      )
    : [];
  if (closed.some((r) => r.validFrom !== undefined && r.validFrom > dayBefore)) {
    return refuse('rule-conflict-dates');
  }
  // An older movement (user1, 15 Nov 2026, «the most recent» by the date of the movement): the
  // new rule ends the day before the nearest live rule of the same key that starts after it.
  const next = remember
    ? state.rules
        .filter(
          (r): r is typeof r & { validFrom: ISODate } =>
            r.deleted !== true &&
            r.accountId === tx.accountId &&
            r.direction === candidate.direction &&
            r.key === key &&
            r.validFrom !== undefined &&
            r.validFrom > tx.date,
        )
        .sort((a, b) => compareText(a.validFrom, b.validFrom))[0]
    : undefined;
  // A rule that ended before the movement holds its own days (the one after it was removed,
  // plan 63): the new rule starts on the movement.
  const ended =
    remember &&
    state.rules.some(
      (r) =>
        r.deleted !== true &&
        r.accountId === tx.accountId &&
        r.direction === candidate.direction &&
        r.key === key &&
        r.validTo !== undefined &&
        r.validTo < tx.date,
    );
  for (const r of closed) {
    changes.push({
      path: recordPath('movementRule', r.id),
      before: r,
      after: parseOrThrow(MovementRuleSchema, { ...r, validTo: dayBefore }, 'movementRule'),
    });
  }
  const rule = remember
    ? parseOrThrow(
        MovementRuleSchema,
        {
          id: `rule-${tx.id}`,
          v: 1,
          rev: 1,
          direction: candidate.direction,
          accountId: tx.accountId,
          key,
          kind,
          apartmentId: input.apartmentId,
          ...(closed.length > 0 || next !== undefined || ended ? { validFrom: tx.date } : {}),
          ...(next === undefined ? {} : { validTo: addDays(next.validFrom, -1) }),
        },
        'movementRule',
      )
    : undefined;
  // The rule last: an interrupted confirmation never leaves a rule without its class.
  if (rule !== undefined) {
    changes.push({
      path: recordPath('movementRule', rule.id),
      before: state.rules.find((r) => r.id === rule.id),
      after: rule,
    });
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'outgoing.confirm',
      ...apartmentOf(state, [tx.id]),
      // Two classifications of «Cronologia» told apart (R-G19): never the bank's words or a name.
      summary: `Classificata ${tx.amount < 0 ? "un'uscita" : "un'entrata"} di ${formatEuro(cents(Math.abs(tx.amount)))} del ${tx.date} come ${KIND_WORDS[kind]}${f24 ? ' (F24)' : ''} per ${apartments.find((a) => a.id === input.apartmentId)?.name ?? ''}.`,
      changes,
    },
    clock,
    newId,
  );
  return {
    status: 'confirmed',
    operationId: operation.id,
    classId: `mc-${tx.id}`,
    ...(rule === undefined ? {} : { ruleId: rule.id }),
  };
}

export interface ConfirmTenantOutgoingInput {
  /** A `p-uscita-` proposal of an outgoing movement. */
  proposalId: string;
  tenantId: string;
  /** Never `canone`: the rent is an income. */
  kind: 'caparra' | 'conguaglio' | 'altro';
  forMonth: YearMonth;
  /**
   * B5 (c), decided by user1 on 19 Nov 2026: the refund of rent paid in excess in `forMonth`
   * (`uscita-inquilino --rimborso-canone`): written as a negative `canone` of that month, so it
   * takes the excess, and with it the credit «da rimborsare», away. `kind` is then not used.
   */
  rentRefund?: boolean;
  /** Why a rent refund above the credit is right (user1, 4 December 2026); else not used. */
  note?: string;
  /**
   * The transfer gives back deposit and settlement together (user1, 4 December 2026): two typed
   * amounts, both above zero, adding up to it. `kind` is then not used; `forMonth` is of the
   * settlement.
   */
  split?: { caparra: Cents; conguaglio: Cents };
  /** The day for the exit of a stay without end (`depositParts`); the clock's date when absent. */
  today?: ISODate;
}

/** #31: the settlement mark written with the return, see `depositReturnMark`. */
export type DepositSettlement =
  | { periodLabel: string; left: { main: Cents; supplementary: Cents } }
  /** E7: the exit period is not closed; Task 7 writes the mark when it closes. */
  | { periodLabel: string; atClosing: true };

export type ConfirmTenantOutgoingResult =
  | {
      status: 'confirmed';
      operationId: string;
      paymentId: string;
      /** #31: only a first return of the deposit; `left` 0 and 0 is settled. */
      settlement?: DepositSettlement;
    }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'invalid-kind'
        | 'unknown-proposal'
        | 'tenant-not-allowed'
        | 'split-mismatch';
    }
  /**
   * G4-I1: a rent refund (`rentRefund`) for a month with no open credit of the tenant there;
   * `months` are the months that have one (empty when none).
   */
  | { status: 'refused'; reason: 'no-rent-credit'; months: YearMonth[] }
  /** A rent refund above the credit of its month, without a note. */
  | { status: 'refused'; reason: 'refund-over-credit'; credit: Cents };

/** The kinds of an outgoing to a tenant: never `canone`, the rent is an income (R130). */
const TenantOutgoingKindSchema = z.enum(['caparra', 'conguaglio', 'altro']);

/**
 * Registers the outgoing `proposalId` (a `p-uscita-` recomputed on the current state, gone since:
 * `unknown-proposal`) as a payment to a tenant (question 9, R130): `pay-<transactionId>-1` with
 * the negative amount of the movement, the apartment of its account, `confirmed` and `source`
 * `csv`, in one `outgoing.tenant` operation. Always by hand, never from a rule, and no rule is
 * saved. The tenant must be live with a presence in that apartment (`tenant-not-allowed`); a
 * `kind` outside `caparra`, `conguaglio`, `altro` is `invalid-kind`. With `rentRefund` (B5 c) the
 * payment is a negative `canone` of `forMonth`: the only outgoing that closes a credit of rent paid
 * in excess; above that credit it needs a `note` (`refund-over-credit`). With `split` it is two
 * payments, `-1` the deposit and `-2` the settlement, adding up to the movement (`split-mismatch`).
 */
export async function confirmTenantOutgoing(
  store: Store,
  input: ConfirmTenantOutgoingInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ConfirmTenantOutgoingResult> {
  const refuse = (
    reason: Exclude<
      Extract<ConfirmTenantOutgoingResult, { status: 'refused' }>['reason'],
      'no-rent-credit' | 'refund-over-credit'
    >,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  // The type says it already; a caller in plain JavaScript could still pass `canone`.
  if (!TenantOutgoingKindSchema.safeParse(input.kind).success) return refuse('invalid-kind');
  const { split } = input;
  if (split !== undefined && input.rentRefund === true) return refuse('invalid-kind');
  const state = await loadOutgoingState(store);
  const proposal = state.result.proposals.find(
    (p) => p.id === input.proposalId && p.step === 'uscita',
  );
  const tx = state.transactions.find((t) => t.id === proposal?.transactionId);
  const apartmentId = state.accounts.find((a) => a.id === tx?.accountId)?.apartmentId;
  if (tx === undefined || apartmentId === undefined) return refuse('unknown-proposal');
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema, { includeDeleted: true }))
    .records;
  const live = state.tenants.some((t) => t.id === input.tenantId && t.deleted !== true);
  if (!live || firstPresenceDay(tenancies, input.tenantId, apartmentId) === undefined) {
    return refuse('tenant-not-allowed');
  }
  if (
    split !== undefined &&
    !(
      split.caparra > 0 &&
      split.conguaglio > 0 &&
      Number.isSafeInteger(split.caparra) &&
      split.caparra + split.conguaglio === -tx.amount
    )
  ) {
    return refuse('split-mismatch');
  }
  const note = input.note?.trim() === '' ? undefined : input.note?.trim();
  let kept: string | undefined;
  if (input.rentRefund === true) {
    // G4-I1: a refund is the one of an open credit, in its month; otherwise it would count nowhere
    // and the deposit would pay the credit again.
    const credits = (await loadRentExcesses(store)).filter(
      (e) => e.apartmentId === apartmentId && e.tenantId === input.tenantId && e.credit > 0,
    );
    const months = credits.map((e) => e.month).sort();
    if (!months.includes(input.forMonth)) {
      return { status: 'refused', reason: 'no-rent-credit', months: [...new Set(months)] };
    }
    const credit = cents(
      credits.filter((e) => e.month === input.forMonth).reduce((sum, e) => sum + e.credit, 0),
    );
    if (-tx.amount > credit && note === undefined) {
      return { status: 'refused', reason: 'refund-over-credit', credit };
    }
    if (-tx.amount > credit) kept = note;
  }
  const parts: { kind: Payment['kind']; amount: number }[] =
    split !== undefined
      ? [
          { kind: 'caparra', amount: -split.caparra },
          { kind: 'conguaglio', amount: -split.conguaglio },
        ]
      : [{ kind: input.rentRefund === true ? 'canone' : input.kind, amount: tx.amount }];
  const payments = parts.map(({ kind, amount }, i) =>
    parseOrThrow(
      PaymentSchema,
      {
        id: `pay-${tx.id}-${String(i + 1)}`,
        v: 1,
        rev: 1,
        apartmentId,
        tenantId: input.tenantId,
        date: tx.date,
        amount,
        confirmed: true,
        kind,
        forMonth: input.forMonth,
        source: 'csv',
        transactionId: tx.id,
        ...(kept === undefined ? {} : { note: kept }),
      },
      'payment',
    ),
  );
  const stored = (await loadAll(store, 'payment', PaymentSchema, { includeDeleted: true })).records;
  // #31: a first return of the deposit marks the settlement it covers, in the same operation.
  const gives = split !== undefined || (input.kind === 'caparra' && input.rentRefund !== true);
  const mark = gives
    ? await depositReturnMark(store, {
        apartmentId,
        tenantId: input.tenantId,
        today: input.today ?? isoDate(clock().slice(0, 10)),
        on: tx.date as ISODate,
        transferred: cents(split === undefined ? -tx.amount : split.caparra),
        written: payments,
      })
    : undefined;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'outgoing.tenant',
      apartmentId,
      summary: "Registrata un'uscita verso un inquilino.",
      changes: [
        ...payments.map((after) => ({
          path: recordPath('payment', after.id),
          before: stored.find((p) => p.id === after.id) as unknown,
          after: after as unknown,
        })),
        ...(mark !== undefined && 'change' in mark ? [mark.change] : []),
      ],
    },
    clock,
    newId,
  );
  return {
    status: 'confirmed',
    operationId: operation.id,
    paymentId: `pay-${tx.id}-1`,
    ...(mark === undefined
      ? {}
      : {
          settlement:
            'atClosing' in mark ? mark : { periodLabel: mark.periodLabel, left: mark.left },
        }),
  };
}

export type CancelClassResult =
  | { status: 'cancelled'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-class' | 'not-automatic' }
  | { status: 'refused'; reason: 'has-dependents'; recordIds: string[] };

/**
 * Cancels the automatic class of `transactionId` by itself (as R121): an `outgoing.cancel-auto`
 * operation that deletes it, which `undoOperation` takes back. The movement is then `undone` and
 * never automatic again. Automatic: a live class with `ruleId` whose latest change is an
 * `outgoing.reconcile` (`not-automatic` otherwise); none live is `unknown-class`; a live
 * `taxPayment` on the movement is `has-dependents` with its id (plan 10).
 */
export async function cancelAutomaticClass(
  store: Store,
  transactionId: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<CancelClassResult> {
  const refuse = (reason: 'inconsistent-store' | 'unknown-class' | 'not-automatic') =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const id = `mc-${transactionId}`;
  const cls = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
    (c) => c.id === id,
  );
  if (cls === undefined) return refuse('unknown-class');
  const path = recordPath('movementClass', id);
  const by = latestOperationByPath((await readJournal(store)).operations).get(path);
  if (cls.ruleId === undefined || by?.kind !== 'outgoing.reconcile') return refuse('not-automatic');
  // Plan 10: the movement is assigned to a tax; undo that first.
  const recordIds = [
    ...(await taxPaymentsUsing(store, [transactionId])),
    ...(await recoveriesUsing(store, [transactionId])), // plan 17
  ];
  if (recordIds.length > 0) return { status: 'refused', reason: 'has-dependents', recordIds };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'outgoing.cancel-auto',
      ...(cls.apartmentId === undefined ? {} : { apartmentId: cls.apartmentId }),
      summary: 'Annullata una classificazione automatica.',
      changes: [{ path, before: cls, after: undefined }],
    },
    clock,
    newId,
  );
  return { status: 'cancelled', operationId: operation.id };
}

/**
 * #41 (R535): the live classes written by itself (latest change on their path an
 * `outgoing.reconcile`) with the `ruleId` of a rule the `outgoing.confirm` `operationId` created
 * (`after` live, `before` absent or deleted); sorted by id. [] for any other operation.
 */
export async function ruleClassesOf(store: Store, operationId: string): Promise<MovementClass[]> {
  const { operations } = await readJournal(store);
  const operation = operations.find((o) => o.id === operationId);
  if (operation?.kind !== 'outgoing.confirm') return [];
  const live = (r: unknown) => r !== undefined && (r as { deleted?: unknown }).deleted !== true;
  const ruleIds = new Set(
    operation.changes.flatMap(({ path, before, after }) => {
      const rule = path.includes('/movementRule/')
        ? MovementRuleSchema.safeParse(after)
        : undefined;
      return rule?.success === true && live(after) && !live(before) ? [rule.data.id] : [];
    }),
  );
  if (ruleIds.size === 0) return [];
  const latest = latestOperationByPath(operations);
  return (await loadAll(store, 'movementClass', MovementClassSchema)).records
    .filter(
      (c) =>
        c.ruleId !== undefined &&
        ruleIds.has(c.ruleId) &&
        latest.get(recordPath('movementClass', c.id))?.kind === 'outgoing.reconcile',
    )
    .sort((a, b) => compareText(a.id, b.id));
}

export interface F24Reassign {
  /** The apartments of the class, before and after. */
  from: string;
  to: string;
  /** `accountBalances` with the class changed in memory. */
  balance: PairChange[];
  /** It is then the payer's own: `assignImuF24` takes it. */
  imuAssignable: boolean;
}

export type F24Refusal =
  | 'inconsistent-store'
  | 'unknown-f24'
  | 'unknown-apartment'
  | 'imu-assigned'
  | 'tax-assigned'
  | 'payable-linked'
  | 'recovery-linked';

type F24ReassignInput = { transactionId: string; apartmentId: string };

/** Everything `previewF24Reassign` and `reassignF24` share; nothing is written. */
async function planF24Reassign(store: Store, input: F24ReassignInput) {
  const refuse = (reason: F24Refusal) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const before = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
    (c) => c.id === `mc-${input.transactionId}`,
  );
  const balanceInput = await loadBalanceInput(store);
  const tx = balanceInput.transactions.find(
    (t) => t.id === input.transactionId && t.deleted !== true,
  );
  if (before?.f24 !== true || tx === undefined) return refuse('unknown-f24');
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  if (!apartments.some((a) => a.id === input.apartmentId)) return refuse('unknown-apartment');
  if (before.apartmentId === input.apartmentId) return { status: 'unchanged' } as const;
  const ids = [input.transactionId];
  if (before.imu !== undefined) return refuse('imu-assigned');
  if ((await taxPaymentsUsing(store, ids)).length > 0) return refuse('tax-assigned');
  if ((await payablesUsing(store, ids)).length > 0) return refuse('payable-linked');
  if ((await recoveriesUsing(store, ids)).length > 0) return refuse('recovery-linked');
  const after = parseOrThrow(
    MovementClassSchema,
    { ...before, apartmentId: input.apartmentId },
    'movementClass',
  );
  const payer =
    balanceInput.accounts.find((a) => a.id === tx.accountId)?.apartmentId ?? tx.apartmentId;
  const changes: F24Reassign = {
    from: before.apartmentId ?? '',
    to: input.apartmentId,
    balance: balanceChanges(
      accountBalances(balanceInput),
      accountBalances({
        ...balanceInput,
        classes: balanceInput.classes.map((c) => (c.id === after.id ? after : c)),
      }),
    ),
    imuAssignable: input.apartmentId === payer,
  };
  const name = (id: string) => apartments.find((a) => a.id === id)?.name ?? id;
  return { status: 'planned', before, after, tx, changes, name } as const;
}

/** #63: what `reassignF24` would change, nothing written. */
export async function previewF24Reassign(
  store: Store,
  input: F24ReassignInput,
): Promise<
  | { status: 'preview'; changes: F24Reassign }
  | { status: 'unchanged' }
  | { status: 'refused'; reason: F24Refusal }
> {
  const plan = await planF24Reassign(store, input);
  return plan.status === 'planned' ? { status: 'preview', changes: plan.changes } : plan;
}

/**
 * #63: `mc-<transactionId>` (a live class `f24`) with `apartmentId`, in one `f24.reassign`
 * operation, which `undoOperation` takes back. Refused, nothing written, when the class is on an
 * IMU rate, a tax payment, a payable or a recovery (undo those first).
 */
export async function reassignF24(
  store: Store,
  input: F24ReassignInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<
  | { status: 'reassigned'; operationId: string; changes: F24Reassign }
  | { status: 'unchanged' }
  | { status: 'refused'; reason: F24Refusal }
> {
  const plan = await planF24Reassign(store, input);
  if (plan.status !== 'planned') return plan;
  const { before, after, tx, changes, name } = plan;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'f24.reassign',
      apartmentId: input.apartmentId,
      summary: `Riassegnato un F24 di ${formatEuro(cents(-tx.amount))} del ${tx.date} da ${name(changes.from)} a ${name(changes.to)}.`,
      changes: [{ path: recordPath('movementClass', before.id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'reassigned', operationId: operation.id, changes };
}
