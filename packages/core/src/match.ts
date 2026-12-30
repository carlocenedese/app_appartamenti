/**
 * Matching of bills and instalments (condominium, TARI) with the debits of the bank statements
 * (section 42, R2, R3 and R7). A cost counts only once its debit is in the CSV, so every item
 * ends up matched, proposed for a person to confirm, ambiguous, pending or to verify.
 *
 * - Exact match: the paying account (`paidFromApartmentId`, else `apartmentId`), the amount to
 *   the cent with the opposite sign, the debit date inside the window around the due date (for a
 *   bill without one, the end of its period). Only one-to-one is assigned automatically: the
 *   candidates form a graph and only its connected components with one item and one debit are
 *   matched; every other component is reported as `ambiguous` and left to a person (R15). One
 *   exception (user1, 30 Dec 2026): a component of bills that the supplier names alone pair
 *   one-to-one (`pairsByName`, the name as whole words) is matched that way. Its guard: a debit a
 *   person took back from another item, that names another open bill and not its own, is not
 *   offered to this one.
 *   Section 42, R2 also asks for the supplier in the description of the debit: a bill whose
 *   one-to-one debit does not name its supplier (compared with `foldText`) is still paired, but
 *   as an unconfirmed proposal (`confirmed: false`, `by: 'auto'`) for a person to confirm by
 *   hand. It is not pending, as with every other proposal. Instalments and shared notices have no
 *   supplier and keep being confirmed.
 * - A shared notice (the TARI of Appartamento A and Appartamento B) is one item: its instalments are matched
 *   together to one debit of `groupTotal` and the debit is split by their `weight`. A notice with
 *   one instalment only (the others not entered yet) or whose instalments disagree on paying
 *   account, due date or total, or carry a weight that is not positive, is reported in
 *   `invalidGroups`: its instalments stay pending, never matched nor to verify.
 * - Proposal: besides the exact pairs without the supplier, a bill whose debit has another amount
 *   but the supplier in the description gets an unconfirmed match, one-to-one only; with several
 *   possible debits it stays pending.
 * - A period no statement covers: its items are never taken as paid; they are `unverified`, «da
 *   verificare» (B1, decided by user1 on 18 Nov 2026). No `by: 'assumed'` match is made any more.
 * - Commission (R7): the debit row tied to a matched debit by the disposition code follows the
 *   items of that debit with the same split (see `commission.ts`).
 *
 * The result never depends on the order of the input: everything is sorted by id.
 */
import { BillMatchSchema } from './model';
import type { Account, BankTransaction, Bill, BillMatch, Instalment, Statement } from './model';
import { commissionLinks, commissionParts, debitsWithFeeRow, isFeeRow } from './commission';
import type { FeeOf } from './commission';
import { cents } from './money';
import type { Cents } from './money';
import { daysBetween } from './period';
import type { ISODate } from './period';
import { splitSharedDebit } from './split';
import type { TakenBack } from './taken-back';
import { compareText as byText, foldText } from './text';

export type MatchItemType = BillMatch['itemType'];

export interface MatchItemRef {
  itemType: MatchItemType;
  itemId: string;
}

export interface MatchInput {
  bills: Bill[];
  instalments: Instalment[];
  transactions: BankTransaction[];
  /** Days the debit may come before and after the reference date, both ends included. */
  window: { daysBefore: number; daysAfter: number };
  /**
   * Periods covered by a bank statement, each of one account (`apartmentId`). An item is covered
   * only by a period of its paying account; due outside all of them it is to verify (B1).
   */
  statementPeriods: { apartmentId: string; from: ISODate; to: ISODate }[];
  /**
   * Matches already recorded. Confirmed ones (manual or automatic) are kept unchanged and their
   * movements and items are not matched again; unconfirmed ones and `assumed` ones stored before
   * B1 are dropped and computed again.
   */
  existing: BillMatch[];
  /**
   * What a person took back (plan 64): those matches are never made again, and those movements
   * are matched to another item only as a proposal (a commission, or a shared notice, not at all).
   */
  takenBack?: TakenBack;
  /**
   * R515: the direct-debit fee of the bank profile of a movement's account. A row of exactly the
   * fee is never an item's debit and goes with its debit (`commissionParts`); a debit of a bill
   * plus the fee is matched to it, the fee its commission. Absent: today's matching.
   */
  directDebitFee?: FeeOf;
}

export interface MatchResult {
  /** Confirmed existing matches unchanged, plus the new ones; sorted by id. */
  matches: BillMatch[];
  /** Items without any match, ambiguous ones included: they stay out of the settlement. */
  pending: MatchItemRef[];
  /**
   * Items whose reference day no statement of their paying account covers, with no candidate
   * debit: «da verificare» (B1), never taken as paid. Without a match like `pending`, but not in
   * it; sorted.
   */
  unverified: MatchItemRef[];
  /**
   * One entry per item of a component that is not one-to-one and that the supplier names do not
   * pair (`pairsByName`); a shared notice by its group id.
   */
  ambiguous: { itemId: string; transactionIds: string[] }[];
  /** Transactions no match uses. */
  unmatchedTransactions: string[];
  /**
   * Shared notices that cannot be matched, sorted by group id: `incomplete` with a single
   * instalment present, `inconsistent` when the instalments disagree on paying account, due date
   * or total, or a weight is not positive. All their instalments are in `pending`.
   */
  invalidGroups: InvalidGroup[];
}

export interface InvalidGroup {
  groupId: string;
  reason: 'incomplete' | 'inconsistent';
}

/** True when the description of the movement names the supplier, both folded by `foldText`. */
const namesSupplier = (supplier: string, transaction: BankTransaction): boolean =>
  foldText(transaction.description).includes(foldText(supplier));

const WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * `namesSupplier` with the name as whole words: «Tim» is not named by «OTTIMO BAR». Only for the
 * pairing by name (`pairsByName`) and its guard, where a name alone decides a pair.
 */
function namesWholeSupplier(supplier: string, transaction: BankTransaction): boolean {
  const name = foldText(supplier);
  const words = foldText(transaction.description);
  if (name === '') return false;
  for (let at = words.indexOf(name); at !== -1; at = words.indexOf(name, at + 1)) {
    const before = words[at - 1] ?? '';
    const after = words[at + name.length] ?? '';
    if (!WORD_CHARACTER.test(before) && !WORD_CHARACTER.test(after)) return true;
  }
  return false;
}

/** One node of the candidate graph: a bill, an instalment or all instalments of one notice. */
interface ItemNode {
  /** Unique among nodes and the sort order. */
  key: string;
  /** What `ambiguous` reports: the item id, or the group id for a shared notice. */
  reportId: string;
  account: string;
  ref: ISODate;
  expected: Cents;
  /** Each item with its expected part, sorted by id. */
  members: (MatchItemRef & { amount: Cents })[];
  /** Bills only: instalments have no supplier to look for in the description. */
  supplier?: string;
}

const refKey = ({ itemType, itemId }: MatchItemRef): string => `${itemType}\u0000${itemId}`;

/**
 * The debit a bill or an instalment is expected to cause on the bank statement, as a positive
 * cost (negative for a credit note): a bill's `amount`; for a condominium instalment the whole
 * `rata` plus last year's settlement `conguaglioPrec` (the owner's share is a split of the cost,
 * not a smaller debit); for a TARI instalment its `rata`. A shared notice is matched on its
 * `groupTotal` instead, one debit for all its instalments.
 */
export function expectedDebit(item: Bill | Instalment): Cents {
  if (!('rata' in item)) return item.amount;
  if (item.kind === 'condominio') return cents(item.rata + item.conguaglioPrec);
  return item.rata;
}

const payingAccount = (instalment: Instalment): string =>
  instalment.paidFromApartmentId ?? instalment.apartmentId;

const shared = (instalment: Instalment) => instalment.shared as NonNullable<Instalment['shared']>;

/**
 * Why the instalments of one shared notice (all live, same `groupId`) cannot be matched:
 * `incomplete` with fewer than two and no utility known to be out of Robin (R611), `inconsistent` when they disagree on paying account, due date
 * or total, or a weight is not positive; `undefined` when the notice is valid.
 */
export function sharedGroupProblem(group: Instalment[]): InvalidGroup['reason'] | undefined {
  const [first] = group;
  if (first === undefined) return 'incomplete';
  const { outside } = shared(first);
  // R611: one apartment is a whole notice when the other utilities are known not to be in Robin.
  if (group.length < 2 && outside === undefined) return 'incomplete';
  const consistent = group.every(
    (member) =>
      payingAccount(member) === payingAccount(first) &&
      member.dueDate === first.dueDate &&
      shared(member).groupTotal === shared(first).groupTotal &&
      JSON.stringify(shared(member).outside) === JSON.stringify(outside) &&
      shared(member).weight > 0 &&
      (outside ?? []).every((o) => o.amount > 0),
  );
  return consistent ? undefined : 'inconsistent';
}

/**
 * The expected amount of an item; for an instalment of a shared notice, its share of the total,
 * `undefined` when the notice is invalid. `rata` is not it: the second and third notice of a year give
 * each supply its amount since January (R338). `instalments`: the live ones.
 */
export function expectedOf(item: Bill | Instalment, instalments: Instalment[]): Cents | undefined {
  const shared = 'rata' in item ? item.shared : undefined;
  if (shared === undefined) return expectedDebit(item);
  const { groupId, groupTotal } = shared;
  const group = instalments
    .filter((i) => i.shared?.groupId === groupId)
    .sort((a, b) => byText(a.id, b.id));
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

function groupNode(groupId: string, group: Instalment[]): ItemNode | InvalidGroup {
  const members = [...group].sort((a, b) => byText(a.id, b.id));
  const first = members[0] as Instalment;
  const reason = sharedGroupProblem(members);
  if (reason !== undefined) return { groupId, reason };
  const total = shared(first).groupTotal;
  const parts = splitSharedDebit(
    cents(-total),
    members.map((member) => ({ itemId: member.id, weight: shared(member).weight })),
    shared(first).outside,
  );
  return {
    key: `group\u0000${groupId}`,
    reportId: groupId,
    account: payingAccount(first),
    ref: first.dueDate,
    expected: total,
    members: parts.map(({ itemId, amount }) => ({ itemType: 'instalment', itemId, amount })),
  };
}

function buildNodes(
  bills: Bill[],
  instalments: Instalment[],
): { nodes: ItemNode[]; invalidGroups: InvalidGroup[] } {
  const nodes: ItemNode[] = bills.map((bill) => ({
    key: `bill\u0000${bill.id}`,
    reportId: bill.id,
    account: bill.apartmentId,
    ref: bill.dueDate ?? bill.periodEnd,
    expected: expectedDebit(bill),
    members: [{ itemType: 'bill', itemId: bill.id, amount: expectedDebit(bill) }],
    supplier: bill.supplier,
  }));
  const groups = new Map<string, Instalment[]>();
  for (const instalment of instalments) {
    if (instalment.shared === undefined) {
      const expected = expectedDebit(instalment);
      nodes.push({
        key: `instalment\u0000${instalment.id}`,
        reportId: instalment.id,
        account: payingAccount(instalment),
        ref: instalment.dueDate,
        expected,
        members: [{ itemType: 'instalment', itemId: instalment.id, amount: expected }],
      });
    } else {
      const group = groups.get(instalment.shared.groupId) ?? [];
      group.push(instalment);
      groups.set(instalment.shared.groupId, group);
    }
  }
  const invalidGroups: InvalidGroup[] = [];
  for (const [groupId, group] of groups) {
    const node = groupNode(groupId, group);
    if ('reason' in node) invalidGroups.push(node);
    else nodes.push(node);
  }
  return {
    nodes: nodes.sort((a, b) => byText(a.key, b.key)),
    invalidGroups: invalidGroups.sort((a, b) => byText(a.groupId, b.groupId)),
  };
}

/** One record per id (overlapping statements repeat a movement), sorted by id. */
function uniqueTransactions(transactions: BankTransaction[]): BankTransaction[] {
  const byId = new Map<string, BankTransaction>();
  for (const transaction of transactions) {
    if (transaction.deleted === true) continue;
    const known = byId.get(transaction.id);
    // The same movement read twice: keep one of them, whatever the order they came in.
    if (known === undefined || transaction.statementHash < known.statementHash) {
      byId.set(transaction.id, transaction);
    }
  }
  return [...byId.values()].sort((a, b) => byText(a.id, b.id));
}

interface Solution {
  pairs: [ItemNode, BankTransaction][];
  ambiguous: { itemId: string; transactionIds: string[] }[];
  touchedNodes: Set<string>;
  touchedTransactions: Set<string>;
}

/**
 * Exception to R15 (user1, 30 Dec 2026): the pairs of a component that the supplier names alone
 * give. As many debits as items; every item is a bill named by exactly one debit of the
 * component, which is one of its candidates; every debit names exactly one item. A name counts
 * as whole words of the bank's words (`namesWholeSupplier`). `undefined` in every other case: a
 * debit that names no supplier or two, two debits naming one supplier, an instalment, an item
 * that only elimination would pair.
 */
function pairsByName(
  nodes: ItemNode[],
  transactions: BankTransaction[],
  candidates: Map<string, BankTransaction[]>,
): [ItemNode, BankTransaction][] | undefined {
  if (nodes.length !== transactions.length) return undefined;
  const pairs: [ItemNode, BankTransaction][] = [];
  for (const node of nodes) {
    const { supplier } = node;
    const named =
      supplier === undefined ? [] : transactions.filter((t) => namesWholeSupplier(supplier, t));
    const [only] = named;
    if (only === undefined || named.length > 1) return undefined;
    if (candidates.get(node.key)?.includes(only) !== true) return undefined;
    pairs.push([node, only]);
  }
  // As many debits as items, each item named by one: all different, each debit names one item.
  return new Set(pairs.map(([, t]) => t.id)).size === nodes.length ? pairs : undefined;
}

/**
 * The connected components of the candidate graph: a component with one item and one transaction
 * is a pair, every other one is ambiguous (even when only one pairing would fit: that is a
 * choice), unless `byName` and the supplier names pair the whole component (`pairsByName`).
 */
function solve(
  nodes: ItemNode[],
  transactions: BankTransaction[],
  isCandidate: (node: ItemNode, transaction: BankTransaction) => boolean,
  byName = false,
): Solution {
  const candidates = new Map<string, BankTransaction[]>();
  const nodesOf = new Map<string, ItemNode[]>();
  for (const node of nodes) {
    const found = transactions.filter((transaction) => isCandidate(node, transaction));
    candidates.set(node.key, found);
    for (const transaction of found) {
      nodesOf.set(transaction.id, [...(nodesOf.get(transaction.id) ?? []), node]);
    }
  }
  const solution: Solution = {
    pairs: [],
    ambiguous: [],
    touchedNodes: new Set(),
    touchedTransactions: new Set(),
  };
  for (const start of nodes) {
    if (solution.touchedNodes.has(start.key) || candidates.get(start.key)?.length === 0) continue;
    const componentNodes: ItemNode[] = [];
    const componentTransactions = new Map<string, BankTransaction>();
    const queue = [start];
    solution.touchedNodes.add(start.key);
    for (let node = queue.shift(); node !== undefined; node = queue.shift()) {
      componentNodes.push(node);
      for (const transaction of candidates.get(node.key) ?? []) {
        if (componentTransactions.has(transaction.id)) continue;
        componentTransactions.set(transaction.id, transaction);
        solution.touchedTransactions.add(transaction.id);
        for (const next of nodesOf.get(transaction.id) ?? []) {
          if (solution.touchedNodes.has(next.key)) continue;
          solution.touchedNodes.add(next.key);
          queue.push(next);
        }
      }
    }
    const [onlyTransaction] = componentTransactions.values();
    if (componentNodes.length === 1 && componentTransactions.size === 1 && onlyTransaction) {
      solution.pairs.push([start, onlyTransaction]);
      continue;
    }
    const named = byName
      ? pairsByName(componentNodes, [...componentTransactions.values()], candidates)
      : undefined;
    if (named !== undefined) {
      solution.pairs.push(...named);
      continue;
    }
    for (const node of componentNodes) {
      const ids = (candidates.get(node.key) ?? []).map(({ id }) => id);
      solution.ambiguous.push({ itemId: node.reportId, transactionIds: ids });
    }
  }
  return solution;
}

/** The id of a match: one per item, part and movement. */
export const matchId = (
  item: MatchItemRef,
  part: BillMatch['part'],
  transactionId: string,
): string => `m-${item.itemType}-${item.itemId}-${part}-${transactionId}`;

/** Days a debit may come before and after the due date (R30). */
export const MATCH_WINDOW = { daysBefore: 5, daysAfter: 10 } as const;

/**
 * One period per live statement of a live account, in the apartment of the account (R106),
 * sorted by apartment, `from` and `to`. Never merged: a gap between two statements stays
 * uncovered, so its items are to verify (B1).
 */
export function statementPeriodsOf(
  accounts: Account[],
  statements: Statement[],
): MatchInput['statementPeriods'] {
  const apartmentOf = new Map(
    accounts.filter((a) => a.deleted !== true).map((a) => [a.id, a.apartmentId]),
  );
  return statements
    .filter((s) => s.deleted !== true)
    .flatMap((s) => {
      const apartmentId = apartmentOf.get(s.accountId);
      return apartmentId === undefined ? [] : [{ apartmentId, from: s.from, to: s.to }];
    })
    .sort(
      (a, b) =>
        byText(a.apartmentId, b.apartmentId) || byText(a.from, b.from) || byText(a.to, b.to),
    );
}

function makeMatch(
  item: MatchItemRef,
  part: BillMatch['part'],
  transaction: { id: string; date: ISODate },
  amount: Cents,
  confirmed: boolean,
  by: BillMatch['by'],
): BillMatch {
  return BillMatchSchema.parse({
    id: matchId(item, part, transaction.id),
    v: 1,
    rev: 1,
    itemType: item.itemType,
    itemId: item.itemId,
    transactionId: transaction.id,
    transactionDate: transaction.date,
    amount,
    part,
    confirmed,
    by,
  });
}

function assertWindow({ daysBefore, daysAfter }: MatchInput['window']): void {
  if (!Number.isSafeInteger(daysBefore) || !Number.isSafeInteger(daysAfter)) {
    throw new RangeError('The date window must be a whole number of days');
  }
  if (daysBefore < 0 || daysAfter < 0) throw new RangeError('The date window cannot be negative');
}

/**
 * Matches bills and instalments with the movements of the bank statements (see the module
 * comment for the rules and `MatchInput.existing` for the matches already recorded).
 * A shared notice that is incomplete or inconsistent never throws: it is reported in
 * `invalidGroups` and its instalments stay pending.
 */
export function matchToTransactions(input: MatchInput): MatchResult {
  assertWindow(input.window);
  const { daysBefore, daysAfter } = input.window;
  const bills = input.bills.filter((bill) => bill.deleted !== true);
  const instalments = input.instalments.filter((instalment) => instalment.deleted !== true);
  const transactions = uniqueTransactions(input.transactions);
  // Assumed matches stored before B1 are dropped: the item is matched again or to verify.
  const kept = input.existing.filter(
    (match) => match.confirmed && match.by !== 'assumed' && match.deleted !== true,
  );
  const consumed = new Set(kept.map((match) => match.transactionId));
  // An item with a confirmed part is settled by hand or already matched: a whole debit on top of
  // a partial cover would pay it twice.
  const covered = new Set(kept.filter((m) => m.part === 'amount').map(refKey));

  const created: BillMatch[] = [];
  const open: ItemNode[] = [];
  // Items whose reference day no statement covers: to verify (B1), unless C1 below.
  const gap: ItemNode[] = [];
  const { nodes, invalidGroups } = buildNodes(bills, instalments);
  for (const node of nodes) {
    if (node.members.some((member) => covered.has(refKey(member)))) continue;
    const inStatement = input.statementPeriods.some(
      (p) => p.apartmentId === node.account && p.from <= node.ref && node.ref <= p.to,
    );
    (inStatement ? open : gap).push(node);
  }

  const fee = input.directDebitFee;
  const commissions = commissionLinks(transactions, fee);
  const withFeeRow = fee === undefined ? new Set<string>() : debitsWithFeeRow(transactions, fee);
  const free = transactions.filter(
    (t) =>
      !consumed.has(t.id) && !commissions.has(t.id) && (fee === undefined || !isFeeRow(t, fee)),
  );
  const inWindow = (node: ItemNode, t: BankTransaction): boolean => {
    const days = daysBetween(t.date, node.ref);
    return t.apartmentId === node.account && -daysBefore <= days && days <= daysAfter;
  };
  const reviewed = (id: string): boolean => input.takenBack?.movements.has(id) === true;
  const isCancelled = (node: ItemNode, t: BankTransaction): boolean =>
    node.members.some(
      (member) => input.takenBack?.matchIds.has(matchId(member, 'amount', t.id)) === true,
    );
  const isExact = (node: ItemNode, t: BankTransaction): boolean =>
    node.expected !== 0 &&
    t.amount === -node.expected &&
    inWindow(node, t) &&
    !isCancelled(node, t);
  // R515: one debit of a single bill plus the fee of the profile, accepted as the bill's amount.
  const isWithFee = (node: ItemNode, t: BankTransaction): boolean => {
    const amount = fee?.(t);
    return (
      amount !== undefined &&
      node.members.length === 1 &&
      node.members[0]?.itemType === 'bill' &&
      node.expected > 0 &&
      t.amount === -(node.expected + amount) &&
      !withFeeRow.has(t.id) &&
      inWindow(node, t) &&
      !isCancelled(node, t)
    );
  };
  // Another amount: bills only (a supplier to look for).
  const isOther = (node: ItemNode, t: BankTransaction): boolean =>
    node.supplier !== undefined &&
    Math.sign(t.amount) === -Math.sign(node.expected) &&
    t.amount !== -node.expected &&
    namesSupplier(node.supplier, t) &&
    inWindow(node, t) &&
    !isCancelled(node, t);

  const ambiguous: Solution['ambiguous'] = [];
  /** Exact matches, then proposals of another amount; the movements and items it touched. */
  const matchPass = (items: ItemNode[], pool: BankTransaction[]) => {
    // Same amount to the cent: the only pass where the names may pair a component (R15 exception).
    const exact = solve(items, pool, isExact, true);
    for (const [node, t] of exact.pairs) {
      const { supplier } = node;
      // Guard of the pairing by name: a debit a person took back from another item, that names
      // another open bill and not this one, is not this one's. Offered here it would be the two
      // bills crossed: the bill waits and the debit stays free.
      if (
        supplier !== undefined &&
        reviewed(t.id) &&
        nodes.some((other) => other !== node && isCancelled(other, t)) &&
        !namesSupplier(supplier, t) &&
        items.some(
          (other) =>
            other !== node && other.supplier !== undefined && namesWholeSupplier(other.supplier, t),
        )
      ) {
        continue;
      }
      // R2: the supplier must be in the description. Without it (a bill only) the pair is a
      // proposal for a person to confirm, not an automatic match.
      const confirmed = !reviewed(t.id) && (supplier === undefined || namesSupplier(supplier, t));
      for (const member of node.members) {
        created.push(makeMatch(member, 'amount', t, member.amount, confirmed, 'auto'));
      }
    }
    ambiguous.push(...exact.ambiguous);
    // R515: among those the exact pass did not touch, a debit of the bill plus the fee is the
    // bill's, as an exact one; its fee follows from `commissionParts` once it is confirmed.
    const withFee = solve(
      items.filter((node) => !exact.touchedNodes.has(node.key)),
      pool.filter((t) => !exact.touchedTransactions.has(t.id)),
      isWithFee,
    );
    for (const [node, t] of withFee.pairs) {
      const member = node.members[0] as MatchItemRef & { amount: Cents };
      const confirmed = !reviewed(t.id) && namesSupplier(node.supplier ?? '', t);
      created.push(makeMatch(member, 'amount', t, member.amount, confirmed, 'auto'));
    }
    ambiguous.push(...withFee.ambiguous);
    const touchedNodes = new Set([...exact.touchedNodes, ...withFee.touchedNodes]);
    const touchedTransactions = new Set([
      ...exact.touchedTransactions,
      ...withFee.touchedTransactions,
    ]);
    // Among the items and movements the exact passes did not touch.
    const proposals = solve(
      items.filter((node) => !touchedNodes.has(node.key)),
      pool.filter((t) => !touchedTransactions.has(t.id)),
      isOther,
    );
    for (const [node, t] of proposals.pairs) {
      const member = node.members[0] as MatchItemRef;
      created.push(makeMatch(member, 'amount', t, cents(-t.amount), false, 'auto'));
    }
    return {
      transactions: new Set([...touchedTransactions, ...proposals.touchedTransactions]),
      nodes: new Set([...touchedNodes, ...proposals.touchedNodes]),
    };
  };
  const touched = matchPass(open, free).transactions;

  // C1: an item of a gap is to verify (B1), unless a movement of a statement in its window, left
  // by the items the statements cover, is a candidate for it (same amount, or another amount with
  // the supplier named): then it is matched or proposed, R2 «conta l'addebitato».
  const left = free.filter((t) => !touched.has(t.id));
  const seen = gap.filter((node) =>
    left.some((t) => isExact(node, t) || isWithFee(node, t) || isOther(node, t)),
  );
  // An item whose only candidate another gap item took is matched, proposed or ambiguous with
  // nothing: it is to verify, as without a candidate (B1).
  const reached = matchPass(seen, left).nodes;
  const toVerify = new Set(
    gap.filter((node) => !reached.has(node.key)).flatMap((node) => node.members.map(refKey)),
  );

  const sharedById = new Map(instalments.map((i) => [i.id, i.shared]));
  const sharedOf = (item: MatchItemRef) =>
    item.itemType === 'instalment' ? sharedById.get(item.itemId) : undefined;
  for (const { item, row, amount } of commissionParts(
    [...kept, ...created],
    transactions,
    sharedOf,
    fee,
  )) {
    if (reviewed(row.id)) continue;
    created.push(makeMatch(item, 'commission', row, amount, true, 'auto'));
  }
  const matches = [...kept, ...created].sort((a, b) => byText(a.id, b.id));

  const withMatch = new Set(matches.filter((m) => m.part === 'amount').map(refKey));
  const items: MatchItemRef[] = [
    ...bills.map((bill) => ({ itemType: 'bill' as const, itemId: bill.id })),
    ...instalments.map((instalment) => ({
      itemType: 'instalment' as const,
      itemId: instalment.id,
    })),
  ];
  const unmatched = items
    .filter((item) => !withMatch.has(refKey(item)))
    .sort((a, b) => byText(refKey(a), refKey(b)));
  const pending = unmatched.filter((item) => !toVerify.has(refKey(item)));
  const unverified = unmatched.filter((item) => toVerify.has(refKey(item)));
  const used = new Set(matches.map((m) => m.transactionId));
  return {
    matches,
    pending,
    unverified,
    ambiguous: ambiguous.sort((a, b) => byText(a.itemId, b.itemId)),
    unmatchedTransactions: transactions.filter((t) => !used.has(t.id)).map((t) => t.id),
    invalidGroups,
  };
}

export interface MatchCheckError {
  code: 'item-over' | 'item-under' | 'transaction-over';
  id: string;
}

const ERROR_ORDER: MatchCheckError['code'][] = ['item-over', 'item-under', 'transaction-over'];

/**
 * Checks matches made by hand, which may split a debit over several items or cover an item with
 * several debits: only confirmed matches count. The `amount` parts of an item must sum to its
 * expected amount (for an instalment of a shared notice, its share from `splitSharedDebit`); the
 * parts of a movement, commissions included, must not exceed its absolute value.
 */
export function validateMatches(input: {
  items: (MatchItemRef & { expected: Cents })[];
  transactions: BankTransaction[];
  matches: BillMatch[];
}): { errors: MatchCheckError[] } {
  const confirmed = input.matches.filter((m) => m.confirmed && m.deleted !== true);
  const errors: MatchCheckError[] = [];
  const items = new Map<string, MatchItemRef & { expected: Cents }>();
  for (const item of input.items) {
    const known = items.get(refKey(item));
    if (known !== undefined && known.expected !== item.expected) {
      throw new RangeError(`Item ${item.itemId} is listed twice with different amounts`);
    }
    items.set(refKey(item), item);
  }
  for (const item of items.values()) {
    const sum = confirmed
      .filter((m) => m.part === 'amount' && refKey(m) === refKey(item))
      .reduce((total, m) => total + m.amount, 0);
    // Compare in the item's direction, so that a credit note is checked by its magnitude.
    const direction = item.expected < 0 ? -1 : 1;
    const got = sum * direction;
    const wanted = Math.abs(item.expected);
    if (got > wanted) errors.push({ code: 'item-over', id: item.itemId });
    if (got < wanted) errors.push({ code: 'item-under', id: item.itemId });
  }
  for (const t of uniqueTransactions(input.transactions)) {
    // By absolute value: a part with the wrong sign must not make room on the movement.
    const sum = confirmed
      .filter((m) => m.transactionId === t.id)
      .reduce((total, m) => total + Math.abs(m.amount), 0);
    if (sum > Math.abs(t.amount)) errors.push({ code: 'transaction-over', id: t.id });
  }
  errors.sort(
    (a, b) => ERROR_ORDER.indexOf(a.code) - ERROR_ORDER.indexOf(b.code) || byText(a.id, b.id),
  );
  return { errors };
}
