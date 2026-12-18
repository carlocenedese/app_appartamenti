/**
 * Transfers between own accounts (plan 3c, task 5): a movement whose counterparty has the IBAN of
 * another live account, with the movement of opposite sign on that account as its other leg.
 * A pair confirmed once, same accounts and direction, is automatic afterwards (question 4).
 */
import { normaliseIban } from './iban';
import type { Account, Apartment, BankTransaction, Transfer, TransferPurpose } from './model';
import { cents } from './money';
import { nameInText } from './payers';
import { daysBetween } from './period';
import type { ISODate } from './period';
import { compareText } from './text';

const legsOf = (t: Transfer): string[] =>
  [t.outTransactionId, t.inTransactionId].filter((id) => id !== undefined);

/** The two legs of a transfer are at most this many days apart, either way. */
export const TRANSFER_LEG_DAYS = 5;

/**
 * Without the IBAN (R517) the legs are at most this many days apart: the next working day after
 * a weekend and a holiday (Friday to Tuesday).
 */
export const NAME_LEG_DAYS = 4;

/** A transfer to confirm (`p-giro-<transactionId>`): never written by itself. */
export interface TransferProposal {
  id: string;
  transactionId: string;
  fromAccountId: string;
  toAccountId: string;
  /** The candidate other legs, sorted. */
  legIds: string[];
  reason: 'new-pair' | 'several-legs' | 'purpose-conflict' | 'undone' | 'late-leg';
  /**
   * The live transfer whose other leg the movement is, taken back by hand (plan 64), or may be,
   * come late (plan 67).
   */
  completes?: string;
  /** The purpose of the pair, when it has only one (several legs on a known pair). */
  purpose?: TransferPurpose;
}

export type TransferDraft = Omit<Transfer, 'v' | 'rev'>;

/**
 * The automatic transfers and the proposals on the live movements of live accounts that no use
 * has taken (`used`). A candidate names another live account by a valid IBAN (never by its
 * text); outgoings first, then by `date` and `id`. Its legs are the live unused movements of the
 * other account with the opposite amount within `TRANSFER_LEG_DAYS`; a movement taken as a leg
 * (or by a proposal) is no candidate any more. Automatic when the pair (from, to) has live
 * confirmed transfers that are not one-off, all with one purpose, and at most one leg.
 * Before all that, a candidate completes a live transfer of the same pair and direction that
 * lacks exactly its side, with the same amount and its leg within `TRANSFER_LEG_DAYS` (the
 * first by `id`; each one once): the same money never makes a second transfer (`completed`).
 * Later than that, and without a leg of its own, it is a `late-leg` proposal to complete the
 * nearest one, never an automatic transfer (user1, 4 December 2026).
 *
 * A movement without any IBAN (R517, user1, 9 December 2026) is a candidate by its name legs:
 * the free movements of another live account with the opposite amount within `NAME_LEG_DAYS`,
 * with no IBAN either, where each name the two give is an owner of the group (the `locatore` of
 * a live apartment or the `holder` of a live account, either contained in the other; at least
 * one name). All of them on one account, and that account's name legs all on the movement's own
 * one; otherwise Robin cannot tell where the money went and it is no transfer. Such a movement
 * with no leg left is skipped. A leg with several name legs of its own is never automatic
 * (`several-legs`, review I1).
 *
 * #43 (R535): a candidate with at most one leg, none taken back, is the money of a live repayment
 * written by hand without movements (`source: 'manual'`) of the same pair, direction and amount
 * within `TRANSFER_LEG_DAYS` of its date (D1 A; the nearest, then by `id`): that repayment takes
 * the movement and its leg in `completed`, as `source: 'auto'`, with its own date and purpose
 * (D3 A). Before all that, an automatic transfer not in `byHand` takes the same way its legs to
 * such a repayment, and goes in `dropped` (D2 B: the doubles recorded before).
 */
export function reconcileTransfers(input: {
  accounts: Account[];
  /** Their `locatore` are owners of the group (R517): the names a transfer by name may give. */
  apartments?: Pick<Apartment, 'id' | 'locatore'>[];
  transactions: BankTransaction[];
  transfers: Transfer[];
  used: ReadonlySet<string>;
  /** The movements of what a person took back: never automatic again (plan 64). */
  undone?: ReadonlySet<string>;
  /**
   * The purpose of a pair (`<from>\u0000<to>`) whose latest word was a change of purpose (R517):
   * it holds over the purposes of its confirmed transfers.
   */
  pairPurposes?: ReadonlyMap<string, TransferPurpose>;
  /** The transfers a `transfer.manual` created (`byHandIds`): written by hand, linked or not. */
  byHand: ReadonlySet<string>;
}): {
  transfers: TransferDraft[];
  completed: Transfer[];
  proposals: TransferProposal[];
  /** D2 B: automatic transfers whose money a repayment written by hand now holds: deleted. */
  dropped: Transfer[];
} {
  const accounts = input.accounts.filter((a) => a.deleted !== true);
  const ids = new Set(accounts.map((a) => a.id));
  const taken = new Set(input.used);
  const free = (t: BankTransaction) =>
    t.deleted !== true && !taken.has(t.id) && t.accountId !== undefined && ids.has(t.accountId);
  const byIban = (t: BankTransaction): Account | undefined => {
    const iban =
      t.counterparty?.iban === undefined ? undefined : normaliseIban(t.counterparty.iban);
    return iban === undefined
      ? undefined
      : accounts.find((a) => a.iban === iban && a.id !== t.accountId);
  };
  // The owners of the group (review C1): every landlord and every account holder.
  const owners = [
    ...(input.apartments ?? []).map((a) => a.locatore),
    ...accounts.flatMap((a) => a.holder ?? []),
  ].filter((o) => o.trim() !== '');
  // Either way round: one co-owner of «A e B», or a name with a middle name.
  const isOwner = (name: string): boolean =>
    owners.some((o) => nameInText(o, [name]) || nameInText(name, [o]));
  // The leg is the evidence; a name that is no owner (a tenant, a supplier) rules it out.
  const namesFit = (t: BankTransaction, l: BankTransaction): boolean => {
    const said = [t.counterparty?.name, l.counterparty?.name].filter(
      (name): name is string => (name ?? '').trim() !== '',
    );
    return said.length > 0 && said.every(isOwner);
  };
  // By amount, so that looking for name legs stays quick on years of movements.
  const byAmount = new Map<number, BankTransaction[]>();
  for (const t of input.transactions) {
    const same = byAmount.get(t.amount);
    if (same === undefined) byAmount.set(t.amount, [t]);
    else same.push(t);
  }
  const nameLegs = (t: BankTransaction): BankTransaction[] =>
    t.counterparty?.iban !== undefined
      ? []
      : (byAmount.get(-t.amount) ?? []).filter(
          (l) =>
            free(l) &&
            l.accountId !== t.accountId &&
            l.counterparty?.iban === undefined &&
            Math.abs(daysBetween(l.date, t.date)) <= NAME_LEG_DAYS &&
            namesFit(t, l),
        );
  const onlyAccount = (legs: BankTransaction[]): string | undefined => {
    const where = new Set(legs.map((l) => l.accountId));
    return where.size === 1 ? [...where][0] : undefined;
  };
  const byName = (t: BankTransaction): Account | undefined => {
    const legs = nameLegs(t);
    const id = onlyAccount(legs);
    if (id === undefined || legs.some((l) => onlyAccount(nameLegs(l)) !== t.accountId)) {
      return undefined;
    }
    return accounts.find((a) => a.id === id);
  };
  const otherOf = (t: BankTransaction): Account | undefined => byIban(t) ?? byName(t);
  const confirmed = input.transfers.filter(
    (t) => t.deleted !== true && t.source === 'confirmed' && t.oneOff === undefined,
  );
  const candidates = input.transactions
    .filter((t) => t.amount !== 0 && free(t) && otherOf(t) !== undefined)
    .sort(
      (a, b) =>
        Number(a.amount > 0) - Number(b.amount > 0) ||
        compareText(a.date, b.date) ||
        compareText(a.id, b.id),
    );

  const transfers: TransferDraft[] = [];
  const completed: Transfer[] = [];
  const proposals: TransferProposal[] = [];
  const dropped: Transfer[] = [];
  const deferred = new Set<string>();

  // #43: the repayments written by hand without movements, each taken once.
  const unlinked = input.transfers.filter((t) => t.deleted !== true && t.source === 'manual');
  const linkedIds = new Set<string>();
  /** The nearest repayment of the pair and amount within `TRANSFER_LEG_DAYS` (D1 A), then by id. */
  const repaymentFor = (
    pair: { fromAccountId: string; toAccountId: string },
    amount: number,
    date: ISODate,
  ): Transfer | undefined =>
    unlinked
      .filter(
        (t) =>
          !linkedIds.has(t.id) &&
          t.fromAccountId === pair.fromAccountId &&
          t.toAccountId === pair.toAccountId &&
          t.amount === amount &&
          Math.abs(daysBetween(t.date, date)) <= TRANSFER_LEG_DAYS,
      )
      .sort(
        (a, b) =>
          Math.abs(daysBetween(a.date, date)) - Math.abs(daysBetween(b.date, date)) ||
          compareText(a.id, b.id),
      )[0];
  /** The repayment with these legs: its own date and purpose (D3 A), never a remembered pair. */
  const take = (
    repayment: Transfer,
    legs: Pick<Transfer, 'outTransactionId' | 'inTransactionId'>,
  ) => {
    linkedIds.add(repayment.id);
    completed.push({ ...repayment, ...legs, source: 'auto' });
  };

  // D2 B: a double recorded before, written by Robin, gives its legs to the repayment; never one
  // whose legs a person took back (the merge undone from «Cronologia», M3).
  const doubles = input.transfers
    .filter(
      (t) =>
        t.deleted !== true &&
        t.source === 'auto' &&
        !input.byHand.has(t.id) &&
        !legsOf(t).some((id) => input.undone?.has(id) === true),
    )
    .sort((a, b) => compareText(a.date, b.date) || compareText(a.id, b.id));
  for (const double of doubles) {
    const legs = {
      ...(double.outTransactionId === undefined
        ? {}
        : { outTransactionId: double.outTransactionId }),
      ...(double.inTransactionId === undefined ? {} : { inTransactionId: double.inTransactionId }),
    };
    // M5: the other half of the same money completes a repayment this pass gave one leg.
    const at = completed.findIndex(
      (t) =>
        t.fromAccountId === double.fromAccountId &&
        t.toAccountId === double.toAccountId &&
        t.amount === double.amount &&
        Math.abs(daysBetween(t.date, double.date)) <= TRANSFER_LEG_DAYS &&
        (Object.keys(legs) as (keyof typeof legs)[]).every((side) => t[side] === undefined),
    );
    const repayment = at === -1 ? repaymentFor(double, double.amount, double.date) : undefined;
    if (at !== -1) completed[at] = { ...(completed[at] as Transfer), ...legs };
    else if (repayment !== undefined) take(repayment, legs);
    else continue;
    dropped.push(double);
  }

  // A transfer with one leg only (never a manual one): the other statement may come in later.
  const halves = input.transfers
    .filter((t) => t.deleted !== true && t.source !== 'manual' && !dropped.includes(t))
    .filter((t) => t.outTransactionId === undefined || t.inTransactionId === undefined)
    .sort((a, b) => compareText(a.id, b.id));
  for (const tx of candidates) {
    if (!free(tx)) continue;
    const named = byIban(tx) === undefined;
    // By name, its legs may have gone to a movement before: then it is no transfer.
    const other = otherOf(tx);
    if (other === undefined) continue;
    const outgoing = tx.amount < 0;
    const fromAccountId = outgoing ? (tx.accountId as string) : other.id;
    const toAccountId = outgoing ? other.id : (tx.accountId as string);
    const side = outgoing ? 'outTransactionId' : 'inTransactionId';
    const open = halves.filter(
      (t) =>
        !completed.some((c) => c.id === t.id) &&
        t.fromAccountId === fromAccountId &&
        t.toAccountId === toAccountId &&
        t[side] === undefined &&
        t.amount === Math.abs(tx.amount),
    );
    const daysOff = (t: Transfer) => Math.abs(daysBetween(t.date, tx.date));
    // #43: a repayment taken earlier in this run with this side missing is a half too.
    const linkedHalf =
      input.undone?.has(tx.id) === true
        ? undefined
        : completed.find(
            (t) =>
              linkedIds.has(t.id) &&
              t.fromAccountId === fromAccountId &&
              t.toAccountId === toAccountId &&
              t[side] === undefined &&
              t.amount === Math.abs(tx.amount) &&
              daysOff(t) <= TRANSFER_LEG_DAYS,
          );
    const half = open.find((t) => daysOff(t) <= TRANSFER_LEG_DAYS) ?? linkedHalf;
    if (half !== undefined && input.undone?.has(tx.id) === true) {
      // Taken off by hand: to confirm again, never a second transfer.
      proposals.push({
        id: `p-giro-${tx.id}`,
        transactionId: tx.id,
        fromAccountId,
        toAccountId,
        legIds: [],
        reason: 'undone',
        purpose: half.purpose,
        completes: half.id,
      });
      taken.add(tx.id);
      continue;
    }
    if (half !== undefined) {
      // The stored record with its other leg; the write gives it the next rev.
      const at = completed.indexOf(half);
      if (at === -1) completed.push({ ...half, [side]: tx.id });
      else completed[at] = { ...half, [side]: tx.id };
      taken.add(tx.id);
      continue;
    }
    const legIds = (
      named
        ? nameLegs(tx).filter((l) => l.accountId === other.id)
        : input.transactions.filter(
            (l) =>
              free(l) &&
              l.accountId === other.id &&
              l.amount === -tx.amount &&
              Math.abs(daysBetween(l.date, tx.date)) <= TRANSFER_LEG_DAYS,
          )
    )
      .map((l) => l.id)
      .sort(compareText);
    // By name nothing says which movement a leg answers: when it could answer another one too,
    // the person chooses (review I1).
    const crowded =
      named && nameLegs(tx).some((l) => legIds.includes(l.id) && nameLegs(l).length > 1);
    // #43: a repayment written by hand is this money: it takes the movement and its one leg.
    const repayment =
      legIds.length <= 1 &&
      !crowded &&
      ![tx.id, ...legIds].some((id) => input.undone?.has(id) === true)
        ? repaymentFor({ fromAccountId, toAccountId }, Math.abs(tx.amount), tx.date)
        : undefined;
    if (repayment !== undefined) {
      const [legId] = legIds;
      const other = outgoing ? 'inTransactionId' : 'outTransactionId';
      take(repayment, { [side]: tx.id, ...(legId === undefined ? {} : { [other]: legId }) });
      taken.add(tx.id);
      if (legId !== undefined) taken.add(legId);
      continue;
    }
    // Its own leg is there: it is no other leg.
    const [late] = legIds.length > 0 ? [] : [...open].sort((a, b) => daysOff(a) - daysOff(b));
    // Looked at last: a movement in time may complete that half first.
    if (late !== undefined && !deferred.has(tx.id)) {
      deferred.add(tx.id);
      candidates.push(tx);
      continue;
    }
    taken.add(tx.id);
    if (late !== undefined) {
      proposals.push({
        id: `p-giro-${tx.id}`,
        transactionId: tx.id,
        fromAccountId,
        toAccountId,
        legIds,
        reason: 'late-leg',
        purpose: late.purpose,
        completes: late.id,
      });
      continue;
    }
    for (const id of legIds) taken.add(id);
    const changed = input.pairPurposes?.get(`${fromAccountId}\u0000${toAccountId}`);
    const purposes =
      changed !== undefined
        ? [changed]
        : [
            ...new Set(
              confirmed
                .filter((t) => t.fromAccountId === fromAccountId && t.toAccountId === toAccountId)
                .map((t) => t.purpose),
            ),
          ];
    const [purpose] = purposes;
    const undone = [tx.id, ...legIds].some((id) => input.undone?.has(id) === true);
    if (
      purposes.length === 1 &&
      purpose !== undefined &&
      legIds.length <= 1 &&
      !crowded &&
      !undone
    ) {
      transfers.push(
        draftOf(
          tx,
          legIds[0],
          input.transactions,
          { fromAccountId, toAccountId },
          {
            purpose,
            source: 'auto',
          },
        ),
      );
      continue;
    }
    proposals.push({
      id: `p-giro-${tx.id}`,
      transactionId: tx.id,
      fromAccountId,
      toAccountId,
      legIds,
      reason:
        purposes.length > 1
          ? 'purpose-conflict'
          : legIds.length > 1 || crowded
            ? 'several-legs'
            : undone
              ? 'undone'
              : 'new-pair',
      ...(purposes.length === 1 && purpose !== undefined ? { purpose } : {}),
    });
  }
  return { transfers, completed, proposals, dropped };
}

/**
 * The transfer of the movement `tx` and its other leg `legId` (if any): `tr-<outgoing ?? incoming>`,
 * dated on the outgoing when there is one.
 */
export function draftOf(
  tx: BankTransaction,
  legId: string | undefined,
  transactions: BankTransaction[],
  accounts: { fromAccountId: string; toAccountId: string },
  what: { purpose: TransferPurpose; source: 'confirmed' | 'auto'; oneOff?: true },
): TransferDraft {
  const leg = transactions.find((t) => t.id === legId);
  const [out, inn] = tx.amount < 0 ? [tx, leg] : [leg, tx];
  return {
    id: `tr-${(out ?? tx).id}`,
    ...accounts,
    amount: cents(Math.abs(tx.amount)),
    date: (out ?? tx).date,
    ...(out === undefined ? {} : { outTransactionId: out.id }),
    ...(inn === undefined ? {} : { inTransactionId: inn.id }),
    purpose: what.purpose,
    source: what.source,
    ...(what.oneOff === undefined ? {} : { oneOff: what.oneOff }),
  };
}
