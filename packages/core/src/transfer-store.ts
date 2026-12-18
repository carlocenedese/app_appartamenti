/**
 * Writing transfers (plan 3c, task 5): the automatic run, the confirmation of a proposal and a
 * repayment recorded by hand, each one operation of the journal. Proposals are computed again at
 * every run. Nothing is written while `checkConsistency` reports a problem (R113).
 */
import {
  commitChange,
  latestOperationByPath,
  readJournal,
  undoTargetOf,
  writesBlocked,
} from './journal';
import type { Operation } from './journal';
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  BillMatchSchema,
  MovementClassSchema,
  PaymentSchema,
  TransferPurposeSchema,
  TransferSchema,
} from './model';
import type { Account, BankTransaction, Transfer, TransferPurpose } from './model';
import { formatEuro } from './money';
import type { Cents } from './money';
import { movementUses } from './movements';
import { parseOrThrow } from './parse';
import type { ISODate } from './period';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { takenBack } from './taken-back';
import { compareText } from './text';
import { draftOf, reconcileTransfers } from './transfers';
import type { TransferDraft, TransferProposal } from './transfers';

const plural = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/**
 * Every record the transfers read, deleted ones included; `used` are the movements with a use
 * (`movementUses`), plus `alsoUsed` (what a phase before would take in a dry run).
 */
async function loadTransferState(store: Store, alsoUsed: ReadonlySet<string> = new Set()) {
  const all = { includeDeleted: true };
  const transfers = (await loadAll(store, 'transfer', TransferSchema, all)).records;
  const { operations } = await readJournal(store);
  const uses = movementUses({
    classes: (await loadAll(store, 'movementClass', MovementClassSchema, all)).records,
    payments: (await loadAll(store, 'payment', PaymentSchema, all)).records,
    matches: (await loadAll(store, 'match', BillMatchSchema, all)).records,
    transfers,
  });
  const state = {
    accounts: (await loadAll(store, 'account', AccountSchema, all)).records,
    apartments: (await loadAll(store, 'apartment', ApartmentSchema)).records,
    transactions: (await loadAll(store, 'transaction', BankTransactionSchema, all)).records,
    transfers,
    used: new Set([...alsoUsed, ...uses.keys()]),
    undone: takenBack(operations).movements,
    pairPurposes: changedPurposes(operations, transfers),
    byHand: byHandIds(operations),
  };
  return { ...state, result: reconcileTransfers(state) };
}

/**
 * The transfers whose path a `transfer.manual` in force created: «scritte a mano», linked to their
 * statement movements or not (#43). Never read from `source`: a linked one is `auto`.
 */
export function byHandIds(operations: readonly Operation[]): Set<string> {
  const ids = new Set<string>();
  for (const o of operations) {
    if (o.kind !== 'transfer.manual' || undoTargetOf(operations, o) === undefined) continue;
    for (const c of o.changes) {
      const id = (c.after as { id?: string } | undefined)?.id;
      if (c.before === undefined && id !== undefined && c.path === recordPath('transfer', id)) {
        ids.add(id);
      }
    }
  }
  return ids;
}

/**
 * R517 (user1, 9 December 2026, answer 12): a pair whose latest confirmation or change of purpose
 * in force, on its confirmed transfers that are not one-off, is a change of purpose (or a
 * confirmation with that same purpose after it, review I2) takes that purpose for its next
 * transfers, whatever the others have. Undone, the change no longer speaks.
 */
function changedPurposes(
  operations: readonly Operation[],
  transfers: Transfer[],
): Map<string, TransferPurpose> {
  const remembered = new Map(
    transfers
      .filter((t) => t.deleted !== true && t.source === 'confirmed' && t.oneOff === undefined)
      .map((t) => [recordPath('transfer', t.id), t]),
  );
  const changed = new Map<string, TransferPurpose>();
  for (const o of operations) {
    if (o.kind !== 'transfer.confirm' && o.kind !== 'transfer.purpose') continue;
    if (undoTargetOf(operations, o) === undefined) continue;
    for (const { path, after } of o.changes) {
      const t = remembered.get(path);
      const written = TransferPurposeSchema.safeParse(
        (after as { purpose?: unknown } | undefined)?.purpose,
      );
      if (t === undefined || !written.success) continue;
      const pair = `${t.fromAccountId}\u0000${t.toAccountId}`;
      if (o.kind === 'transfer.purpose') changed.set(pair, written.data);
      // A confirmation with the same purpose keeps the change (review I2), another one ends it.
      else if (changed.get(pair) !== written.data) changed.delete(pair);
    }
  }
  return changed;
}

/**
 * What `runTransfers` would write on the current state, without checking it or writing (the
 * automatic transfers and the completed ones). `runReconciliation` reads it for a dry run.
 */
export async function planTransfers(store: Store, alsoUsed?: ReadonlySet<string>) {
  return (await loadTransferState(store, alsoUsed)).result;
}

const changeOf = (stored: { id: string }[], draft: TransferDraft) => {
  const after = parseOrThrow(TransferSchema, { ...draft, v: 1, rev: 1 }, 'transfer');
  return {
    path: recordPath('transfer', after.id),
    before: stored.find((t) => t.id === after.id),
    after,
  };
};

export type TransferRunResult =
  | {
      status: 'reconciled';
      /** The automatic transfers written; with `dryRun`, the ones that would be written. */
      written: number;
      /** The transfers with one leg that got their other leg (a new `rev`, never a new record). */
      completed: number;
      proposals: TransferProposal[];
      operationId?: string;
    }
  | { status: 'refused'; reason: 'inconsistent-store' };

/**
 * Writes the automatic transfers of `reconcileTransfers`, and the other leg of the transfers it
 * completes, in one `transfer.reconcile` operation (both count as automatic in the summary); none
 * when there is nothing to write or with `dryRun`. Running it again on the same state writes
 * nothing.
 */
export async function runTransfers(
  store: Store,
  profileId: string,
  clock: () => string,
  newId: () => string,
  options: { dryRun?: boolean; alsoUsed?: ReadonlySet<string> } = {},
): Promise<TransferRunResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const state = await loadTransferState(store, options.alsoUsed);
  const { transfers, completed, proposals, dropped } = state.result;
  const writes = [...transfers, ...completed];
  const result = {
    status: 'reconciled' as const,
    written: transfers.length,
    completed: completed.length,
    proposals,
  };
  if (options.dryRun === true || writes.length === 0) return result;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'transfer.reconcile',
      summary: `Riconciliati i giroconti: ${plural(writes.length, 'automatico', 'automatici')}, ${String(proposals.length)} da rivedere.`,
      // D2 B: the doubles a repayment by hand took the legs of go in the same operation.
      changes: [
        ...writes.map((t) => changeOf(state.transfers, t)),
        ...dropped.map((t) => ({
          path: recordPath('transfer', t.id),
          before: t,
          after: undefined,
        })),
      ],
    },
    clock,
    newId,
  );
  return { ...result, operationId: operation.id };
}

export interface ConfirmTransferInput {
  proposalId: string;
  purpose: TransferPurpose;
  /** One of the `legIds` of the proposal; absent with one leg, that one. */
  otherLegId?: string;
  /** False for «solo questa volta» («Mie scelte» 8): the transfer is `oneOff`. */
  rememberPair: boolean;
  /** Of a `late-leg` proposal: it is another transfer, it completes none. */
  asNew?: true;
  /** The transfer it was shown to complete: when it differs now, `unknown-proposal`. */
  completes?: string;
  /** The legs of the proposal as shown: when they differ now, `unknown-proposal`. */
  legIds?: string[];
}

export type ConfirmTransferResult =
  | { status: 'confirmed'; operationId: string; transferId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-proposal' | 'leg-not-allowed' };

/**
 * Confirms the proposal `proposalId` as recomputed on the current state with its purpose, in one
 * `transfer.confirm` operation. The state changed is `unknown-proposal`: the proposal is gone, its
 * legs differ from `legIds` (when given), or `otherLegId` is a movement that is no leg any more
 * (used since, or deleted). `otherLegId` must be one of its legs (`leg-not-allowed` for any other
 * id); absent, the only leg, or no other leg when there are none or several. A proposal that
 * `completes` a transfer gives it its other leg and this purpose: no new transfer (plan 64), unless `asNew`.
 */
export async function confirmTransfer(
  store: Store,
  input: ConfirmTransferInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ConfirmTransferResult> {
  const refuse = (reason: Extract<ConfirmTransferResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const state = await loadTransferState(store);
  const proposal = state.result.proposals.find((p) => p.id === input.proposalId);
  if (proposal === undefined) return refuse('unknown-proposal');
  const shown = input.legIds === undefined ? undefined : [...input.legIds].sort(compareText);
  if (shown !== undefined && shown.join('\u0000') !== proposal.legIds.join('\u0000')) {
    return refuse('unknown-proposal');
  }
  if (input.completes !== undefined && input.completes !== proposal.completes) {
    return refuse('unknown-proposal');
  }
  if (input.asNew === true && proposal.reason !== 'late-leg') return refuse('unknown-proposal');
  const { otherLegId } = input;
  if (otherLegId !== undefined && !proposal.legIds.includes(otherLegId)) {
    const known = state.transactions.find((t) => t.id === otherLegId);
    const gone = known !== undefined && (known.deleted === true || state.used.has(otherLegId));
    return refuse(gone ? 'unknown-proposal' : 'leg-not-allowed');
  }
  const legId = input.otherLegId ?? (proposal.legIds.length === 1 ? proposal.legIds[0] : undefined);
  const tx = state.transactions.find((t) => t.id === proposal.transactionId) as BankTransaction;
  const { fromAccountId, toAccountId } = proposal;
  const what = {
    purpose: input.purpose,
    source: 'confirmed' as const,
    ...(input.rememberPair ? {} : { oneOff: true as const }),
  };
  const half =
    input.asNew === true ? undefined : state.transfers.find((t) => t.id === proposal.completes);
  let draft: TransferDraft;
  if (half === undefined) {
    draft = draftOf(tx, legId, state.transactions, { fromAccountId, toAccountId }, what);
  } else {
    const kept = { ...half };
    delete kept.oneOff;
    draft = {
      ...kept,
      [tx.amount < 0 ? 'outTransactionId' : 'inTransactionId']: tx.id,
      ...what,
    };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'transfer.confirm',
      summary: 'Confermato un giroconto.',
      changes: [changeOf(state.transfers, draft)],
    },
    clock,
    newId,
  );
  return { status: 'confirmed', operationId: operation.id, transferId: draft.id };
}

export type CancelTransferResult =
  | { status: 'cancelled'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-transfer' | 'not-automatic' };

/**
 * Cancels what the latest `transfer.reconcile` wrote on a live transfer (plan 64, as R121), in one
 * `transfer.cancel-auto` operation that `undoOperation` takes back: an automatic transfer is
 * deleted; a confirmed one keeps its purpose and only loses the leg tied to it. The movements are
 * then proposals to confirm, never automatic again. Any other latest change is `not-automatic`.
 */
export async function cancelAutomaticTransfer(
  store: Store,
  id: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<CancelTransferResult> {
  const refuse = (reason: Extract<CancelTransferResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const transfer = (await loadAll(store, 'transfer', TransferSchema)).records.find(
    (t) => t.id === id,
  );
  if (transfer === undefined) return refuse('unknown-transfer');
  const path = recordPath('transfer', id);
  const { operations } = await readJournal(store);
  const by = latestOperationByPath(operations).get(path);
  if (by?.kind !== 'transfer.reconcile') return refuse('not-automatic');
  let after: Transfer | undefined;
  const restored: { path: string; before: Transfer; after: Transfer }[] = [];
  const byHand = byHandIds(operations).has(id);
  if (byHand) {
    // #43: written by hand, it only loses the movements, whatever run tied them.
    const rest: Transfer = { ...transfer, source: 'manual' };
    delete rest.outTransactionId;
    delete rest.inTransactionId;
    after = parseOrThrow(TransferSchema, rest, 'transfer');
    // M3 (D2 B): the doubles a run deleted to give their legs to it come back, still deleted.
    const latest = latestOperationByPath(operations);
    const legs = [transfer.outTransactionId, transfer.inTransactionId];
    const stored = (await loadAll(store, 'transfer', TransferSchema, { includeDeleted: true }))
      .records;
    for (const o of operations) {
      if (o.kind !== 'transfer.reconcile' || !o.changes.some((c) => c.path === path)) continue;
      for (const c of o.changes) {
        const double = TransferSchema.safeParse(c.before);
        const now = stored.find((t) => t.id === double.data?.id);
        if (
          // The journal keeps a deletion as the record marked `deleted`.
          (c.after as { deleted?: boolean } | undefined)?.deleted !== true ||
          !double.success ||
          latest.get(c.path) !== o ||
          now?.deleted !== true ||
          ![double.data.outTransactionId, double.data.inTransactionId].every(
            (leg) => leg === undefined || legs.includes(leg),
          )
        ) {
          continue;
        }
        restored.push({ path: c.path, before: now, after: double.data });
      }
    }
  } else if (transfer.source === 'confirmed') {
    const was = TransferSchema.parse(by.changes.find((c) => c.path === path)?.before);
    const rest = { ...transfer };
    delete rest.outTransactionId;
    delete rest.inTransactionId;
    after = parseOrThrow(
      TransferSchema,
      {
        ...rest,
        ...(was.outTransactionId === undefined ? {} : { outTransactionId: was.outTransactionId }),
        ...(was.inTransactionId === undefined ? {} : { inTransactionId: was.inTransactionId }),
      },
      'transfer',
    );
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'transfer.cancel-auto',
      summary: byHand
        ? "Scollegata una restituzione a mano dai movimenti dell'estratto."
        : after === undefined
          ? 'Annullato un giroconto automatico.'
          : 'Scollegato il secondo movimento di un giroconto.',
      changes: [{ path, before: transfer, after }, ...restored],
    },
    clock,
    newId,
  );
  return { status: 'cancelled', operationId: operation.id };
}

export type SetTransferPurposeResult =
  | {
      status: 'changed';
      operationId: string;
      /**
       * What the pair does next: `one-off`, nothing; `follows`, its next transfers this way are
       * written by themselves with this purpose, whatever its other confirmed transfers have
       * (R517, `changedPurposes`).
       */
      pair: 'one-off' | 'follows';
    }
  | { status: 'unchanged' }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-transfer' | 'not-confirmed' };

/**
 * The purpose of a live transfer confirmed by a person, changed in one `transfer.purpose`
 * operation (R-G9), also after Robin tied its other movement to it: the same as undoing the
 * confirmation and confirming again with `purpose`, without losing the leg. When the pair is
 * remembered (not `oneOff`), its next automatic transfers take this purpose, also when another
 * confirmed transfer of the pair has another one (R517, user1: answer 12). The transfers already
 * written keep theirs (answer 11). An automatic or manual transfer is `not-confirmed`.
 */
export async function setTransferPurpose(
  store: Store,
  input: { transferId: string; purpose: TransferPurpose },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<SetTransferPurposeResult> {
  const refuse = (reason: Extract<SetTransferPurposeResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const transfers = (await loadAll(store, 'transfer', TransferSchema)).records;
  const before = transfers.find((t) => t.id === input.transferId);
  if (before === undefined) return refuse('unknown-transfer');
  if (before.source !== 'confirmed') return refuse('not-confirmed');
  if (before.purpose === input.purpose) return { status: 'unchanged' };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'transfer.purpose',
      summary: `Cambiato lo scopo di un giroconto di ${formatEuro(before.amount)} del ${before.date}: da ${PURPOSE_WORDS[before.purpose]} a ${PURPOSE_WORDS[input.purpose]}.`,
      changes: [changeOf(transfers, { ...before, purpose: input.purpose })],
    },
    clock,
    newId,
  );
  return {
    status: 'changed',
    operationId: operation.id,
    pair: before.oneOff === true ? 'one-off' : 'follows',
  };
}

/** The purposes as the journal says them. */
const PURPOSE_WORDS: Record<TransferPurpose, string> = {
  saldo: 'Restituzione tra conti',
  mutuo: 'Mutuo',
  altro: 'Altro',
};

/** «Appartamento · conto», as «Da rivedere · Movimenti» says an account. */
async function accountName(store: Store, account: Account): Promise<string> {
  const flat = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === account.apartmentId,
  );
  return `${flat?.name ?? 'Appartamento non più nel gruppo'} · ${account.label}`;
}

export type ManualTransferResult =
  | { status: 'recorded'; operationId: string; transferId: string }
  | { status: 'unchanged'; transferId: string }
  | {
      status: 'refused';
      reason:
        'inconsistent-store' | 'unknown-account' | 'same-account' | 'invalid-amount' | 'id-in-use';
    };

/**
 * Records by hand a repayment between two live accounts without movements (section 24):
 * `tr-<newId()>` (or `id`), `source: 'manual'`, in one `transfer.manual` operation. A rerun is
 * `unchanged` (E2): without `id`, a live transfer written by hand (linked to its movements too,
 * #43) with the same accounts, amount, date and purpose; with `id`, the same transfer under that id. An `id` already used otherwise (deleted
 * records included) is `id-in-use`. Two identical transfers on one day need an `id` each.
 */
export async function recordManualTransfer(
  store: Store,
  input: {
    id?: string;
    fromAccountId: string;
    toAccountId: string;
    amount: Cents;
    date: ISODate;
    purpose: TransferPurpose;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ManualTransferResult> {
  const refuse = (reason: Extract<ManualTransferResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const accounts = (await loadAll(store, 'account', AccountSchema)).records;
  const from = accounts.find((a) => a.id === input.fromAccountId);
  const to = accounts.find((a) => a.id === input.toAccountId);
  if (from === undefined || to === undefined) return refuse('unknown-account');
  if (input.fromAccountId === input.toAccountId) return refuse('same-account');
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return refuse('invalid-amount');
  const transfers = (await loadAll(store, 'transfer', TransferSchema, { includeDeleted: true }))
    .records;
  // Linked to its statement movements it is `auto`, still the one written by hand (#43).
  const byHand = byHandIds((await readJournal(store)).operations);
  const sameAs = (t: (typeof transfers)[number]) =>
    t.deleted !== true &&
    (t.source === 'manual' || byHand.has(t.id)) &&
    t.fromAccountId === input.fromAccountId &&
    t.toAccountId === input.toAccountId &&
    t.amount === input.amount &&
    t.date === input.date &&
    t.purpose === input.purpose;
  if (input.id !== undefined) {
    const taken = transfers.find((t) => t.id === input.id);
    if (taken !== undefined) {
      return sameAs(taken) ? { status: 'unchanged', transferId: taken.id } : refuse('id-in-use');
    }
  } else {
    const same = transfers.find(sameAs);
    if (same !== undefined) return { status: 'unchanged', transferId: same.id };
  }
  const { id, ...fields } = input;
  const change = changeOf([], {
    id: id ?? `tr-${newId()}`,
    ...fields,
    source: 'manual',
  });
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'transfer.manual',
      // Two repayments of «Cronologia» told apart (R-G18): never an IBAN, only names and labels.
      summary: `Registrata una restituzione a mano di ${formatEuro(input.amount)} il ${input.date} da ${await accountName(store, from)} a ${await accountName(store, to)}.`,
      changes: [change],
    },
    clock,
    newId,
  );
  return { status: 'recorded', operationId: operation.id, transferId: change.after.id };
}
