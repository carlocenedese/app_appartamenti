/**
 * The class of a movement (plan 3c): its exclusion, by hand and with a confirmation only (the
 * call is the confirmation: no exclusion is born anywhere else), undone with `undoOperation`.
 */
import { periodUndoBlockers } from './period-change';
import { removalUndoBlockers } from './removals';
import { tenancyUndoBlockers } from './tenancy-store';
import { imuDependents } from './imu';
import { ClosedPeriodError, ClosingUndoError } from './closed-period-guard';
import {
  UndoRefusedError,
  commitChange,
  dependentsOf,
  latestOperationByPath,
  readJournal,
  undoOperation,
  undoTargetOf,
  writesBlocked,
} from './journal';
import type { Operation } from './journal';
import { bedsConflictOf } from './apartment-store';
import {
  AccountSchema,
  ApartmentSchema,
  SupplySchema,
  BankTransactionSchema,
  BillMatchSchema,
  BillSchema,
  HandConfirmationSchema,
  InstalmentSchema,
  ImuYearSchema,
  MovementClassSchema,
  PayerSchema,
  PaymentSchema,
  TenantSchema,
  StatementSchema,
  TenancySchema,
  TransferSchema,
  recordSchemas,
} from './model';
import type {
  Account,
  BankTransaction,
  BillMatch,
  ExcludeReason,
  MovementClass,
  Payment,
  RecordKind,
  Statement,
  Transfer,
} from './model';
import { payablesUsing } from './payable-store';
import { payerKeyOf, validPayers } from './payers';
import { recoveriesUsing } from './condo-store';
import { legsTakenOff } from './taken-back';
import { taxPaymentsUsing } from './tax-store';
import { PAYMENT_KINDS, paymentUndoBlockers } from './payment-store';
import { recordDependents } from './references';
import type { RecordRef } from './references';
import { parseOrThrow } from './parse';
import { UnreadableRecordsError, loadAll } from './store/load';
import { recordPath } from './store/records';
import { DATA_DIR } from './store/store';
import type { Store } from './store/store';
import { compareText } from './text';
import { compareByTime, compareTimestamps } from './time';
import { cents } from './money';
import type { Cents } from './money';

/** A movement as the statement gave it, with the apartment of its account (`listMovements`). */
export interface MovementListItem {
  transactionId: string;
  apartmentId: string;
  date: BankTransaction['date'];
  amount: BankTransaction['amount'];
  /** The bank's own words: on screen only, never in a log. */
  description: string;
  counterpartyName?: string;
  /** False for a pending row. */
  booked: boolean;
}

/**
 * The live movements, newest first (R-G28): the apartment of their account (deleted accounts
 * too: the money did move), else their own. A plain read: no reconciliation, nothing written.
 */
export async function listMovements(store: Store): Promise<MovementListItem[]> {
  const accounts = (await loadAll(store, 'account', AccountSchema, { includeDeleted: true }))
    .records;
  return (await loadAll(store, 'transaction', BankTransactionSchema)).records
    .map((tx) => ({
      transactionId: tx.id,
      apartmentId: accounts.find((a) => a.id === tx.accountId)?.apartmentId ?? tx.apartmentId,
      date: tx.date,
      amount: tx.amount,
      description: tx.description,
      ...(tx.counterparty?.name === undefined ? {} : { counterpartyName: tx.counterparty.name }),
      booked: tx.booked !== false,
    }))
    .sort((a, b) => compareText(b.date, a.date) || compareText(a.transactionId, b.transactionId));
}

/** The movements of the live exclusions: every phase of the reconciliation skips them. */
export function excludedIds(classes: MovementClass[]): Set<string> {
  return new Set(
    classes.filter((c) => c.deleted !== true && c.kind === 'escluso').map((c) => c.transactionId),
  );
}

/** The movements of a transfer: its outgoing and incoming legs, when there. */
export const legsOf = (t: Pick<Transfer, 'outTransactionId' | 'inTransactionId'>): string[] =>
  [t.outTransactionId, t.inTransactionId].filter((id) => id !== undefined);

/** What a movement is used for: one use at most per movement (plan 3c, «Mie scelte» 1, D2). */
export type MovementUse = 'escluso' | 'abbinato' | 'pagamento' | 'classificato' | 'giroconto';

/**
 * The uses of each movement from the live records: a class (`escluso` or `classificato`), a
 * confirmed `BillMatch` that is not `assumed` (`abbinato`), a payment (`pagamento`), a leg of a
 * transfer (`giroconto`); each use once per movement, in that order.
 */
export function movementUses(state: {
  classes: MovementClass[];
  payments: Payment[];
  matches: BillMatch[];
  transfers: Transfer[];
}): Map<string, MovementUse[]> {
  const uses = new Map<string, MovementUse[]>();
  const add = (id: string, use: MovementUse) => {
    const list = uses.get(id) ?? [];
    if (!list.includes(use)) uses.set(id, [...list, use]);
  };
  for (const c of state.classes.filter((r) => r.deleted !== true)) {
    add(c.transactionId, c.kind === 'escluso' ? 'escluso' : 'classificato');
  }
  for (const m of state.matches) {
    if (m.deleted !== true && m.confirmed && m.by !== 'assumed') add(m.transactionId, 'abbinato');
  }
  for (const p of state.payments) {
    if (p.deleted !== true && p.transactionId !== undefined) add(p.transactionId, 'pagamento');
  }
  for (const t of state.transfers.filter((r) => r.deleted !== true)) {
    for (const id of legsOf(t)) add(id, 'giroconto');
  }
  return uses;
}

/**
 * The live records that give the movements `transactionIds` a use: their class, payments,
 * confirmed matches that are not `assumed` and transfers; ids sorted.
 */
async function liveUsesOf(store: Store, transactionIds: readonly string[]): Promise<string[]> {
  const of = (id: string | undefined) => id !== undefined && transactionIds.includes(id);
  return [
    ...(await loadAll(store, 'movementClass', MovementClassSchema)).records.filter((c) =>
      of(c.transactionId),
    ),
    ...(await loadAll(store, 'payment', PaymentSchema)).records.filter((p) => of(p.transactionId)),
    ...(await loadAll(store, 'match', BillMatchSchema)).records.filter(
      (m) => of(m.transactionId) && m.confirmed && m.by !== 'assumed',
    ),
    ...(await loadAll(store, 'transfer', TransferSchema)).records.filter((t) => legsOf(t).some(of)),
  ]
    .map((r) => r.id)
    .sort(compareText);
}

/** The operations whose undo brings back the use of a movement they took away by itself. */
const CANCEL_KINDS = [
  'income.cancel-payment',
  'outgoing.cancel-auto',
  'match.cancel-auto',
  'transfer.cancel-auto',
  'payment.detach',
];

/**
 * What stops the undo of the operation `operationId` (I2 of the final review of plan 3c): for an
 * `income.cancel-payment`, `outgoing.cancel-auto`, `match.cancel-auto` or `transfer.cancel-auto`,
 * the live records that give its movements (or, for a match, its items) another use since (sorted ids: undo those first, as `has-dependents`); empty otherwise, and
 * for an unknown operation (`undoOperation` says so). The journal only sees paths, so these
 * records on other paths are no dependents of it: every undo of such an operation asks here.
 * For a `match.confirm` (plan 65), `matchUndoBlockers`. For a rent
 * by hand (plan 66), `paymentUndoBlockers`, then for a detached one the uses of its movement.
 * For an `imu.expected` (plan 3d), the live classes assigned to a rate of its year that the undo
 * would take away or change in group or number of rates (`imuDependents`). For any operation
 * that wrote a live class (plan 9), the live payables paid by its movement, then (plan 10) the live
 * tax payments on it; for one that created a payable, the live payables repeated from it. For one
 * that wrote tenancies (plan 11), `tenancyUndoBlockers`. For one that created records, the live
 * records on other paths that point at one of them (`undoDependents`: plan 9 the payables repeated
 * from a payable, plan 14 the contacts of an apartment, and since the review of 18 Nov 2026 every
 * record of an apartment, the classes of a rule, the contracts of a stay or a deposit).
 */
/** The stays that no longer fit an apartment whose `rooms` or `posti` an undo of `changes` puts back. */
async function bedsUndoBlockers(store: Store, changes: Operation['changes']): Promise<string[]> {
  const restored = changes.flatMap(({ path, before, after }) => {
    const was = path.includes('/apartment/') ? ApartmentSchema.safeParse(before) : undefined;
    const is = ApartmentSchema.safeParse(after);
    return was?.success === true &&
      was.data.deleted !== true &&
      is.success &&
      (was.data.posti !== is.data.posti ||
        JSON.stringify(was.data.rooms) !== JSON.stringify(is.data.rooms) ||
        JSON.stringify(was.data.earlierBeds) !== JSON.stringify(is.data.earlierBeds))
      ? [was.data]
      : [];
  });
  if (restored.length === 0) return [];
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  return restored
    .flatMap((a) => {
      const conflict = bedsConflictOf(a, tenancies);
      return conflict === undefined
        ? []
        : conflict.tenancyIds.length > 0
          ? conflict.tenancyIds
          : [a.id];
    })
    .sort(compareText);
}

/**
 * F12 (plan 25, minor of the second review): the live supplies whose code an undo of `changes`
 * would leave out of the codes of one of their apartments (an apartment's codes put back without
 * it, or a supply's codes put back with one its apartments lack). Sorted supply ids.
 */
async function codesUndoBlockers(store: Store, changes: Operation['changes']): Promise<string[]> {
  const restored = new Map<string, unknown>();
  for (const { path, before } of changes) {
    if (path.includes('/apartment/') || path.includes('/supply/')) restored.set(path, before);
  }
  if (restored.size === 0) return [];
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records.map((a) => {
    const back = restored.get(recordPath('apartment', a.id));
    const parsed = back === undefined ? undefined : ApartmentSchema.safeParse(back);
    return parsed?.success === true ? parsed.data : a;
  });
  const supplies = (await loadAll(store, 'supply', SupplySchema)).records.map((x) => {
    const back = restored.get(recordPath('supply', x.id));
    const parsed = back === undefined ? undefined : SupplySchema.safeParse(back);
    return parsed?.success === true ? parsed.data : x;
  });
  const fold = (c: string) => c.replace(/\s+/g, '').toUpperCase();
  return supplies
    .filter((x) => x.deleted !== true)
    .filter((x) =>
      x.apartments.some((row) => {
        const own = apartments.find((a) => a.id === row.apartmentId);
        const codes = new Set((own?.supplyCodes ?? []).map(fold));
        return (x.supplyCodes ?? []).some((c) => !codes.has(fold(c)));
      }),
    )
    .map((x) => x.id)
    .sort(compareText);
}

/** The records `changes` creates: not live before, live after (a deleted one brought back counts). */
function createdRecords(changes: Operation['changes']): RecordRef[] {
  const live = (r: unknown) =>
    typeof r === 'object' && r !== null && (r as { deleted?: unknown }).deleted !== true;
  return changes.flatMap(({ path, before, after }) => {
    const [kind, file] = path.startsWith(`${DATA_DIR}/`)
      ? path.slice(DATA_DIR.length + 1).split('/')
      : [];
    return kind !== undefined &&
      kind in recordSchemas &&
      file?.endsWith('.json') === true &&
      live(after) &&
      !live(before)
      ? [{ type: kind as RecordKind, id: file.slice(0, -'.json'.length) }]
      : [];
  });
}

/** The live records on other paths pointing at a record `operation` created (see `undoDependents`). */
async function createdDependents(store: Store, operation: Operation): Promise<RecordRef[]> {
  const own = new Set(operation.changes.map((c) => c.path));
  // #41: the classes its rule wrote by itself go with the confirmation's undo, they do not block it.
  const { ruleClassesOf } = await import('./outgoing-store');
  for (const c of await ruleClassesOf(store, operation.id))
    own.add(recordPath('movementClass', c.id));
  return (await recordDependents(store, createdRecords(operation.changes))).filter(
    (r) => !own.has(recordPath(r.type, r.id)),
  );
}

/**
 * The live records that point at a record the operation `operationId` created, outside the
 * operation itself (review of 18 Nov 2026, U1): its undo would leave them dangling. By kind then
 * id, for a message with the counts by kind (`countByType`); `undoBlockedBy` refuses on them.
 * Empty for an unknown operation.
 */
export async function undoDependents(store: Store, operationId: string): Promise<RecordRef[]> {
  const operation = (await readJournal(store)).operations.find((o) => o.id === operationId);
  return operation === undefined ? [] : createdDependents(store, operation);
}

/**
 * What stops the undo of a `match.confirm` (plan 65): a commission tied since to an item it
 * matched (by any debit: on the safe side), another use of a movement whose class it brings back,
 * or the apartment of that class no longer there; sorted ids.
 */
async function matchUndoBlockers(store: Store, operation: Operation): Promise<string[]> {
  const own = new Set<string>();
  const items = new Set<string>();
  const restored: string[] = [];
  const apartments: string[] = [];
  for (const { before, after } of operation.changes) {
    const match = BillMatchSchema.safeParse(after);
    if (match.success) {
      own.add(match.data.id);
      items.add(`${match.data.itemType} ${match.data.itemId}`);
    }
    const cls = MovementClassSchema.safeParse(before);
    if (cls.success && cls.data.deleted !== true) {
      restored.push(cls.data.transactionId);
      if (cls.data.apartmentId !== undefined) apartments.push(cls.data.apartmentId);
    }
  }
  const commissions = (await loadAll(store, 'match', BillMatchSchema)).records.filter(
    (m) => m.part === 'commission' && m.by === 'auto' && items.has(`${m.itemType} ${m.itemId}`),
  );
  const has = new Set(
    (await loadAll(store, 'apartment', ApartmentSchema)).records.map((a) => a.id),
  );
  const ids = [
    ...commissions.map((m) => m.id),
    ...(await liveUsesOf(store, restored)),
    ...apartments.filter((id) => !has.has(id)),
  ];
  return [...new Set(ids)].filter((id) => !own.has(id)).sort(compareText);
}

/**
 * R487: a confirmed income that remembered a payer is not undone while live payments of other
 * movements, written after it by the automatic run or a later confirmation, rest on that payer and
 * would rest on no payer once it is gone (or back as it was before the confirmation).
 */
async function payerUndoBlockers(store: Store, operation: Operation): Promise<string[]> {
  const change = operation.changes.find((c) => c.path.includes('/payer/'));
  const parsed = PayerSchema.safeParse(change?.after);
  if (!parsed.success) return [];
  const payer = parsed.data;
  const before = PayerSchema.safeParse(change?.before);
  const own = new Set(
    operation.changes.map(
      (c) => (c.after as { transactionId?: string } | undefined)?.transactionId,
    ),
  );
  const tenants = (await loadAll(store, 'tenant', TenantSchema)).records;
  const payers = (await loadAll(store, 'payer', PayerSchema)).records;
  const undone = [
    ...payers.filter((p) => p.id !== payer.id),
    ...(before.success && before.data.deleted !== true ? [before.data] : []),
  ];
  const txs = new Map(
    (await loadAll(store, 'transaction', BankTransactionSchema)).records.map((t) => [t.id, t]),
  );
  const { operations } = await readJournal(store);
  const later = new Set(
    operations
      .filter((o) => compareByTime(o, operation) > 0)
      .flatMap((o) => o.changes.map((c) => c.path)),
  );
  return (await loadAll(store, 'payment', PaymentSchema)).records
    .filter((p) => {
      const tx = p.transactionId === undefined ? undefined : txs.get(p.transactionId);
      if (tx === undefined || own.has(tx.id) || p.tenantId !== payer.tenantId) return false;
      if (payerKeyOf(tx.counterparty) !== payer.key) return false;
      if (!later.has(recordPath('payment', p.id))) return false;
      const rests = validPayers(payers, payer.key, tx.date, tenants).some((v) => v.id === payer.id);
      const kept = validPayers(undone, payer.key, tx.date, tenants).some(
        (v) => v.tenantId === payer.tenantId,
      );
      return rests && !kept;
    })
    .map((p) => p.id)
    .sort(compareText);
}

export async function undoBlockedBy(store: Store, operationId: string): Promise<string[]> {
  const { operations } = await readJournal(store);
  const operation = operations.find((o) => o.id === operationId);
  // Plan 11: an undo that would take away the only stay of a tenant with payments or recoveries.
  const stays = await tenancyUndoBlockers(store, operation?.changes ?? []);
  if (stays.length > 0) return stays;
  // R550: an undo of stays or contracts that would split, merge or change a period a closing or a
  // recovery names, as the write itself would be refused.
  const periods = await periodUndoBlockers(store, operation?.changes ?? []);
  if (periods.length > 0) return periods;
  // F12: an undo that would break the codes of a supply against its apartments.
  const codes = await codesUndoBlockers(store, operation?.changes ?? []);
  if (codes.length > 0) return codes;
  // Review of 18 Nov 2026 (U13): an undo that puts back beds the live stays no longer fit.
  const beds = await bedsUndoBlockers(store, operation?.changes ?? []);
  if (beds.length > 0) return beds;
  // Plan 63: a record taken away comes back only where its place is still free.
  const replaced = operation === undefined ? [] : await removalUndoBlockers(store, operation);
  if (replaced.length > 0) return replaced;
  if (operation?.kind === 'imu.expected') {
    // The undo puts `before` back in place of `after` (plan 3d, answer of user1, 16 Nov 2026).
    const classes = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
    const year = (r: unknown) => (r === undefined ? undefined : ImuYearSchema.parse(r));
    const latest = latestOperationByPath(operations);
    return operation.changes
      .flatMap((c) => {
        const [now, was] = [year(c.after), year(c.before)];
        // #56 (D5 A): an entry into a group (another group or year, or a record that was not
        // there) blocks only for an F24 put on the group's rates after it; the state before the
        // entry had the F24 paid and comes back as it was.
        const entered =
          now !== undefined &&
          now.deleted !== true &&
          (was === undefined ||
            was.deleted === true ||
            was.f24Group !== now.f24Group ||
            was.year !== now.year);
        const all = imuDependents(classes, now, was);
        return entered
          ? all.filter((id) => {
              const last = latest.get(recordPath('movementClass', id));
              // The same instant counts as after, and so does no touch at all: when in doubt the
              // undo stays refused. shortcut: clock order across computers, upgrade to recorded
              // class revs if skew shows up (R540).
              return (
                last === undefined ||
                (last.id !== operation.id && compareTimestamps(last.at, operation.at) >= 0)
              );
            })
          : all;
      })
      .sort(compareText);
  }
  // Plan 9: an undo that would take away or change a class whose movement pays a payable.
  const classed = (operation?.changes ?? []).flatMap(({ path, after }) => {
    const parsed = path.includes('/movementClass/')
      ? MovementClassSchema.safeParse(after)
      : undefined;
    return parsed?.success === true && parsed.data.deleted !== true
      ? [parsed.data.transactionId]
      : [];
  });
  // #41: the undo of a confirmation also takes back the classes of its rule: what rests on them blocks.
  const { ruleClassesOf } = await import('./outgoing-store');
  classed.push(...(await ruleClassesOf(store, operationId)).map((c) => c.transactionId));
  const linked = await payablesUsing(store, classed);
  if (linked.length > 0) return linked;
  // Plan 10: a class whose movement is assigned to a tax (`taxPayment`).
  const taxed = await taxPaymentsUsing(store, classed);
  if (taxed.length > 0) return taxed;
  // Plan 17: a class whose movement a recovery from tenants recovers.
  const recovered = await recoveriesUsing(store, classed);
  if (recovered.length > 0) return recovered;
  // Plan 9, plan 14, review of 18 Nov 2026 (U1, U2, U7): a record the undo would take away that a
  // live record on another path points at (a payable repeated from it, the contacts, contracts,
  // stays... of an apartment, the classes of a rule, the contract of a stay or a deposit).
  const dependents = operation === undefined ? [] : await createdDependents(store, operation);
  if (dependents.length > 0) return dependents.map((r) => r.id).sort(compareText);
  if (operation !== undefined && PAYMENT_KINDS.includes(operation.kind)) {
    const blockers = await paymentUndoBlockers(store, operation);
    if (blockers.length > 0) return blockers;
  }
  if (operation?.kind === 'match.confirm') return matchUndoBlockers(store, operation);
  if (operation?.kind === 'income.confirm') return payerUndoBlockers(store, operation);
  if (operation === undefined || !CANCEL_KINDS.includes(operation.kind)) return [];
  const movements = operation.changes.flatMap((change) => {
    const { before } = change;
    return typeof before === 'object' &&
      before !== null &&
      'transactionId' in before &&
      typeof before.transactionId === 'string'
      ? [before.transactionId]
      : legsTakenOff(change);
  });
  const uses = await liveUsesOf(store, movements);
  const auto = ['match.cancel-auto', 'transfer.cancel-auto'].includes(operation.kind);
  if (!auto) return uses;
  // Plan 64: nor if what it brings back would point at a record no longer there,
  const has = new Set(
    [
      ...(await loadAll(store, 'transaction', BankTransactionSchema)).records,
      ...(await loadAll(store, 'account', AccountSchema)).records,
      ...(await loadAll(store, 'bill', BillSchema)).records,
      ...(await loadAll(store, 'instalment', InstalmentSchema)).records,
    ].map((r) => r.id),
  );
  const gone = operation.changes
    .flatMap(({ before }) => {
      const t = TransferSchema.safeParse(before);
      const m = BillMatchSchema.safeParse(before);
      if (m.success) return [m.data.itemId, m.data.transactionId];
      return t.success ? [t.data.fromAccountId, t.data.toAccountId, ...legsOf(t.data)] : [];
    })
    .filter((id) => !has.has(id));
  // nor if its item was matched, or confirmed by hand, otherwise since.
  const items = operation.changes.flatMap(({ before }) => {
    const m = BillMatchSchema.safeParse(before);
    return m.success && m.data.part === 'amount' ? [`${m.data.itemType} ${m.data.itemId}`] : [];
  });
  const paid = [
    ...(await loadAll(store, 'match', BillMatchSchema)).records.filter(
      (m) => m.part === 'amount' && m.confirmed && m.by !== 'assumed',
    ),
    ...(await loadAll(store, 'handConfirmation', HandConfirmationSchema)).records,
  ].filter((r) => items.includes(`${r.itemType} ${r.itemId}`));
  return [...new Set([...uses, ...gone, ...paid.map((r) => r.id)])].sort(compareText);
}

/** Why an operation done by hand is not undone (R-G17), for a sentence of its own. */
export interface UndoRefusal {
  reason:
    | 'unknown-operation'
    | 'already-undone'
    /** Undone and brought back by a redo: it is the redo that is undone. */
    | 'redone'
    /** Live records point at what it wrote: `blockers`, their ids and kinds. */
    | 'blocked'
    /** Changed since: later operations depend on it. */
    | 'changed-since'
    /** A record that cannot be read, a folder not as the journal leaves it. */
    | 'folder-to-check'
    /** It would change what a closed period counted (F5). */
    | 'closed-period'
    /** It would close a period without a new snapshot (finding 9). */
    | 'period-closing'
    /** A closing marked the settlement with this deposit return (E7). */
    | 'deposit-marked';
  /** `period-closing`: which of the three refusals of the closing guard (finding 9). */
  closing?: ClosingUndoError['reason'];
  /** The kind of a blocker is absent when no record folder, or more than one, holds its id. */
  blockers?: { id: string; type?: RecordKind }[];
}

/**
 * Each id with the kind of the record folder that holds a file of it, deleted records too (plan
 * 84, R-G24): the guards of `undoBlockedBy` mix kinds and give ids only. No kind when no folder,
 * or more than one, holds it (ids are chosen by the writes, apartments by user1).
 */
async function kindsOf(store: Store, ids: readonly string[]): Promise<UndoRefusal['blockers']> {
  const folders = await Promise.all(
    (Object.keys(recordSchemas) as RecordKind[]).map(
      async (kind) => [kind, new Set(await store.list(`${DATA_DIR}/${kind}`))] as const,
    ),
  );
  return ids.map((id) => {
    const holders = folders.filter(([, files]) => files.has(`${id}.json`));
    const [only] = holders;
    return holders.length === 1 && only !== undefined ? { id, type: only[0] } : { id };
  });
}

/**
 * Why `operationId` cannot be undone now, as far as it is known without writing, or `undefined`.
 * The guards of `annulla-riconciliazione`, in its order: what points at what it wrote
 * (`undoBlockedBy`), then undone already, then the operations that depend on it.
 */
export async function undoRefusal(
  store: Store,
  operationId: string,
): Promise<UndoRefusal | undefined> {
  try {
    const { operations } = await readJournal(store);
    const operation = operations.find((o) => o.id === operationId);
    if (operation === undefined) return { reason: 'unknown-operation' };
    const blockers = await undoBlockedBy(store, operationId);
    if (blockers.length > 0) return { reason: 'blocked', blockers: await kindsOf(store, blockers) };
    const target = undoTargetOf(operations, operation);
    if (target === undefined) return { reason: 'already-undone' };
    // Undone and brought back: in force, taken back by undoing the redo (`undoOperation`).
    if (target.id !== operationId) return { reason: 'redone' };
    if ((await dependentsOf(store, operationId)).length > 0) return { reason: 'changed-since' };
    return undefined;
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { reason: 'folder-to-check' };
    throw error;
  }
}

export type UndoByHandResult =
  { status: 'undone'; operationId: string } | ({ status: 'refused' } & UndoRefusal);

/**
 * Undoes an operation done by hand (R-G17): `undoRefusal`, then `undoOperation`, whose refusals
 * come back typed. Nothing is written when it refuses. Any other error is thrown.
 */
export async function undoByHand(
  store: Store,
  operationId: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<UndoByHandResult> {
  const refused = await undoRefusal(store, operationId);
  if (refused !== undefined) return { status: 'refused', ...refused };
  const refuse = (reason: UndoRefusal['reason']) => ({ status: 'refused', reason }) as const;
  try {
    const undo = await undoOperation(store, operationId, profileId, clock, newId);
    return { status: 'undone', operationId: undo.id };
  } catch (error) {
    if (error instanceof UndoRefusedError) {
      return refuse(
        error.reason === 'already-undone'
          ? 'already-undone'
          : error.reason === 'has-dependents'
            ? 'changed-since'
            : 'folder-to-check',
      );
    }
    if (error instanceof ClosedPeriodError) return refuse('closed-period');
    if (error instanceof ClosingUndoError) {
      return error.reason === 'deposit-marked'
        ? refuse('deposit-marked')
        : ({ ...refuse('period-closing'), closing: error.reason } as const);
    }
    if (error instanceof UnreadableRecordsError) return refuse('folder-to-check');
    throw error;
  }
}

export type ExcludeMovementResult =
  | { status: 'excluded'; operationId: string }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'unknown-transaction' | 'already-classified';
    }
  | { status: 'refused'; reason: 'has-dependents'; recordIds: string[] };

/**
 * Excludes the live movement `transactionId` in one `movement.exclude` operation, which writes
 * `mc-<transactionId>` (a deleted one comes back). Refused without writing when the store is not
 * as the journal leaves it, the movement is unknown or deleted, it already has a live class (undo
 * that first), or a live payment, a live confirmed match that is not `assumed` or a live transfer
 * points to it (`has-dependents`, their ids sorted: undo those first, no cascade).
 */
export async function excludeMovement(
  store: Store,
  input: { transactionId: string; reason: ExcludeReason },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ExcludeMovementResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const tx = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
    (t) => t.id === input.transactionId,
  );
  if (tx === undefined) return { status: 'refused', reason: 'unknown-transaction' };
  const id = `mc-${tx.id}`;
  const stored = (
    await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })
  ).records.find((c) => c.id === id);
  if (stored !== undefined && stored.deleted !== true) {
    return { status: 'refused', reason: 'already-classified' };
  }
  const recordIds = await liveUsesOf(store, [tx.id]);
  if (recordIds.length > 0) return { status: 'refused', reason: 'has-dependents', recordIds };

  const after = parseOrThrow(
    MovementClassSchema,
    { id, v: 1, rev: 1, transactionId: tx.id, kind: 'escluso', excludeReason: input.reason },
    'movementClass',
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'movement.exclude',
      apartmentId: tx.apartmentId,
      summary: 'Movimento escluso.',
      changes: [{ path: recordPath('movementClass', id), before: stored, after }],
    },
    clock,
    newId,
  );
  return { status: 'excluded', operationId: operation.id };
}

/** A proposal to exclude a pending movement a later statement left out: never written by itself. */
export interface ExclusionProposal {
  id: string;
  transactionId: string;
  reason: 'pending-superseded';
  suggestedReason: 'non-contabilizzato';
}

/**
 * The live not-booked movements, of a live account and without a live class, that a newer live
 * statement of the same account covers (`from <= date <= to`) without listing them: "newer" means
 * its `to` is after the `to` of every live statement that lists it (at least one must). Sorted by `id`.
 */
export function supersededPending(input: {
  accounts: Account[];
  statements: Statement[];
  transactions: BankTransaction[];
  classes: MovementClass[];
}): ExclusionProposal[] {
  const accounts = new Set(input.accounts.filter((a) => a.deleted !== true).map((a) => a.id));
  const statements = input.statements.filter((s) => s.deleted !== true);
  const classified = new Set(
    input.classes.filter((c) => c.deleted !== true).map((c) => c.transactionId),
  );
  return input.transactions
    .filter(
      (t) =>
        t.deleted !== true &&
        t.booked === false &&
        t.accountId !== undefined &&
        accounts.has(t.accountId) &&
        !classified.has(t.id),
    )
    .filter((t) => {
      const same = statements.filter((s) => s.accountId === t.accountId);
      const listing = same.filter((s) => s.transactionIds.includes(t.id));
      return (
        listing.length > 0 &&
        same.some(
          (s) =>
            !s.transactionIds.includes(t.id) &&
            s.from <= t.date &&
            t.date <= s.to &&
            listing.every((l) => s.to > l.to),
        )
      );
    })
    .map((t) => ({
      id: `p-escl-${t.id}`,
      transactionId: t.id,
      reason: 'pending-superseded' as const,
      suggestedReason: 'non-contabilizzato' as const,
    }))
    .sort((a, b) => compareText(a.id, b.id));
}

/** The exclusion proposals of the store, read only. */
export async function listExclusionProposals(store: Store): Promise<ExclusionProposal[]> {
  return supersededPending({
    accounts: (await loadAll(store, 'account', AccountSchema)).records,
    statements: (await loadAll(store, 'statement', StatementSchema)).records,
    transactions: (await loadAll(store, 'transaction', BankTransactionSchema)).records,
    classes: (await loadAll(store, 'movementClass', MovementClassSchema)).records,
  });
}

/**
 * #35 (R535, D2 = A): incomes less outgoings of the booked movements of each apartment's
 * accounts (deleted ones too) that have a confirmed use other than `escluso`, all time. Hand
 * payments with no movement, movements without a use and rows still pending at the bank (the
 * plan's proposal: not counted until booked, so as not to count them twice) never count. The
 * apartment is that of the account, whatever apartment a class names. Every apartment with an
 * account is there; rows with no `accountId` belong to no account and are skipped.
 */
export function cashBalances(input: {
  accounts: readonly Account[];
  transactions: readonly BankTransaction[];
  classes: readonly MovementClass[];
  payments: readonly Payment[];
  matches: readonly BillMatch[];
  transfers: readonly Transfer[];
}): Map<string, Cents> {
  const uses = movementUses({
    classes: [...input.classes],
    // D2: only confirmed uses count; `movementUses` alone also takes an unconfirmed payment.
    payments: input.payments.filter((p) => p.confirmed),
    matches: [...input.matches],
    transfers: [...input.transfers],
  });
  const apartmentOf = new Map(input.accounts.map((a) => [a.id, a.apartmentId]));
  const totals = new Map<string, number>([...apartmentOf.values()].map((id) => [id, 0]));
  for (const t of input.transactions) {
    const apartmentId = t.accountId === undefined ? undefined : apartmentOf.get(t.accountId);
    const own = uses.get(t.id);
    if (apartmentId === undefined || t.deleted === true || t.booked === false) continue;
    if (own === undefined || own.includes('escluso')) continue;
    totals.set(apartmentId, (totals.get(apartmentId) ?? 0) + t.amount);
  }
  return new Map([...totals].map(([id, sum]) => [id, cents(sum)]));
}

export type LoadCashBalancesResult =
  | { status: 'computed'; balances: Map<string, Cents> }
  | { status: 'refused'; reason: 'inconsistent-store' };

/** `cashBalances` on the records of the store; refused while `checkConsistency` reports a problem. */
export async function loadCashBalances(store: Store): Promise<LoadCashBalancesResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const all = { includeDeleted: true };
  const balances = cashBalances({
    accounts: (await loadAll(store, 'account', AccountSchema, all)).records,
    transactions: (await loadAll(store, 'transaction', BankTransactionSchema)).records,
    classes: (await loadAll(store, 'movementClass', MovementClassSchema)).records,
    payments: (await loadAll(store, 'payment', PaymentSchema)).records,
    matches: (await loadAll(store, 'match', BillMatchSchema)).records,
    transfers: (await loadAll(store, 'transfer', TransferSchema)).records,
  });
  return { status: 'computed', balances };
}
