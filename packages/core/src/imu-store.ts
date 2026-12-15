/**
 * Writing the IMU (plan 3d): the expected amounts of an apartment and year (`setImuYear`) and the
 * assignment of an F24 to a rate by hand (`assignImuF24`), each write one operation of the journal, nothing written while `checkConsistency` reports a problem
 * (R113), and nothing for the same request on the same state. No amount or name in a summary.
 */
import { imuDependents, imuRateKey, imuRates } from './imu';
import type { ImuRateChange } from './imu';
import { accountBalances, balanceChanges, loadBalanceInput } from './balances';
import type { PairChange } from './balances';
import { commitChange, writesBlocked } from './journal';
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  ImuRuleSchema,
  ImuYearSchema,
  MovementClassSchema,
  PayableSchema,
  TaxPaymentSchema,
} from './model';
import { cents } from './money';
import type { Cents } from './money';
import { payablesUsing } from './payable-store';
import { taxPaymentsUsing } from './tax-store';
import { payerKeyOf } from './payers';
import { imuSuggestionOf } from './outgoing';
import { planOutgoing } from './outgoing-store';
import { addDays } from './period';
import { parseOrThrow } from './parse';
import type { ISODate } from './period';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { taxpayerOf } from './taxes';
import { compareText } from './text';

export interface SetImuYearInput {
  apartmentId: string;
  /** `AAAA`. */
  year: string;
  f24Group: string;
  annualTotal?: Cents;
  rates: { index: number; expected?: Cents; dueDate?: ISODate }[];
}

export type SetImuYearResult =
  | {
      status: 'saved';
      operationId: string;
      imuYearId: string;
      /** #56: what the save moved in rates with their F24 and in the balance; only when not empty. */
      changed?: { rates: ImuRateChange[]; balance: PairChange[] };
    }
  | { status: 'unchanged'; imuYearId: string }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'unknown-apartment'
        | 'bad-rates'
        | 'rates-mismatch'
        | 'mixed-taxpayers';
    }
  | { status: 'refused'; reason: 'has-dependents'; recordIds: string[] };

/**
 * Creates or updates `imu-<apartmentId>-<year>` (a new `rev`; a deleted one comes back) in one
 * `imu.expected` operation. Refused without writing: the apartment is not live
 * (`unknown-apartment`); the indices are not 1 to n or an amount is not positive (`bad-rates`);
 * another live year of the same `f24Group` and `year` has another number of rates
 * (`rates-mismatch`: one F24 pays the same rate of all of them), or one of them is of an apartment
 * of another taxpayer (`mixed-taxpayers`). The same content already
 * stored is `unchanged`. A live record whose group and year have an assigned F24 changes group or
 * number of rates only after that assignment is undone (`has-dependents`, `imuDependents`).
 */
export async function setImuYear(
  store: Store,
  input: SetImuYearInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<SetImuYearResult> {
  const refuse = (
    reason: Exclude<Extract<SetImuYearResult, { status: 'refused' }>['reason'], 'has-dependents'>,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const apartment = apartments.find((a) => a.id === input.apartmentId);
  if (apartment === undefined) return refuse('unknown-apartment');
  const { rates, annualTotal } = input;
  if (
    rates.length === 0 ||
    rates.some((r, i) => r.index !== i + 1 || (r.expected !== undefined && r.expected <= 0)) ||
    (annualTotal !== undefined && annualTotal <= 0)
  ) {
    return refuse('bad-rates');
  }
  const id = `imu-${input.apartmentId}-${input.year}`;
  const years = (await loadAll(store, 'imuYear', ImuYearSchema, { includeDeleted: true })).records;
  const others = years.filter(
    (y) =>
      y.id !== id && y.deleted !== true && y.f24Group === input.f24Group && y.year === input.year,
  );
  if (others.some((y) => y.rates.length !== rates.length)) return refuse('rates-mismatch');

  const before = years.find((y) => y.id === id);
  const classes = (
    await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })
  ).records;
  const recordIds = imuDependents(classes, before, input);
  if (recordIds.length > 0) return { status: 'refused', reason: 'has-dependents', recordIds };
  const record = (rev: number) =>
    parseOrThrow(
      ImuYearSchema,
      {
        id,
        v: 1,
        rev,
        apartmentId: input.apartmentId,
        year: input.year,
        f24Group: input.f24Group,
        ...(annualTotal === undefined ? {} : { annualTotal }),
        rates: rates.map((r) => ({
          index: r.index,
          ...(r.expected === undefined ? {} : { expected: r.expected }),
          ...(r.dueDate === undefined ? {} : { dueDate: r.dueDate }),
        })),
      },
      'imuYear',
    );
  // Both parsed by the same schema: same keys in the same order when the content is the same.
  if (
    before !== undefined &&
    before.deleted !== true &&
    JSON.stringify(record(before.rev)) === JSON.stringify(before)
  ) {
    return { status: 'unchanged', imuYearId: id };
  }
  // One F24 is of one taxpayer (user1, 4 Dec 2026, answer 12).
  const taxpayers = others.flatMap((y) => apartments.filter((a) => a.id === y.apartmentId));
  if (taxpayers.some((a) => taxpayerOf(a) !== taxpayerOf(apartment))) {
    return refuse('mixed-taxpayers');
  }
  const changed = await imuYearEffects(store, input);
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'imu.expected',
      apartmentId: input.apartmentId,
      summary: 'Aggiornati gli importi IMU attesi.',
      changes: [
        {
          path: recordPath('imuYear', id),
          before,
          after: record((before?.rev ?? 0) + 1),
        },
      ],
    },
    clock,
    newId,
  );
  return {
    status: 'saved',
    operationId: operation.id,
    imuYearId: id,
    ...(changed.rates.length === 0 && changed.balance.length === 0 ? {} : { changed }),
  };
}

/**
 * #56: what `setImuYear(input)` would change in the rates that have their F24 (expected or
 * status) and in Saldo tra conti (`balanceChanges`), computed with the year replaced in memory.
 * Writes nothing; both empty when nothing changes or when `setImuYear` would refuse the input
 * (`unknown-apartment`, `rates-mismatch`, `mixed-taxpayers`, `has-dependents`).
 */
export async function imuYearEffects(
  store: Store,
  input: SetImuYearInput,
): Promise<{ rates: ImuRateChange[]; balance: PairChange[] }> {
  const none = { rates: [], balance: [] };
  const { rates, annualTotal } = input;
  if (rates.length === 0 || (await writesBlocked(store))) return none;
  const balanceInput = await loadBalanceInput(store);
  const id = `imu-${input.apartmentId}-${input.year}`;
  // What setImuYear refuses moves nothing: no warning before its refusal.
  const years = (await loadAll(store, 'imuYear', ImuYearSchema, { includeDeleted: true })).records;
  const others = years.filter(
    (y) =>
      y.id !== id && y.deleted !== true && y.f24Group === input.f24Group && y.year === input.year,
  );
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const taxpayer = (apartmentId: string) =>
    apartments.filter((a) => a.id === apartmentId).map((a) => taxpayerOf(a));
  const own = taxpayer(input.apartmentId)[0];
  const mismatch =
    own === undefined ||
    others.some((y) => y.rates.length !== rates.length) ||
    others.some((y) => taxpayer(y.apartmentId).some((t) => t !== own));
  const classes = (
    await loadAll(store, 'movementClass', MovementClassSchema, { includeDeleted: true })
  ).records;
  const before = years.find((y) => y.id === id);
  if (mismatch || imuDependents(classes, before, input).length > 0) return none;
  const now = balanceInput.imuYears.find((y) => y.id === id);
  const next = ImuYearSchema.safeParse({
    id,
    v: 1,
    rev: (now?.rev ?? 0) + 1,
    apartmentId: input.apartmentId,
    year: input.year,
    f24Group: input.f24Group,
    ...(annualTotal === undefined ? {} : { annualTotal }),
    rates: rates.map(({ index, expected, dueDate }) => ({
      index,
      ...(expected === undefined ? {} : { expected }),
      ...(dueDate === undefined ? {} : { dueDate }),
    })),
  });
  if (!next.success) return none;
  const replaced = {
    ...balanceInput,
    imuYears: [...balanceInput.imuYears.filter((y) => y.id !== id), next.data],
  };
  const rateInput = (b: typeof balanceInput) => ({
    years: b.imuYears,
    classes: b.classes,
    transactions: b.transactions,
    taxPayments: b.taxPayments,
    toleranceBp: b.imuToleranceBp,
  });
  const after = new Map(imuRates(rateInput(replaced)).map((r) => [imuRateKey(r), r]));
  const changedRates = imuRates(rateInput(balanceInput)).flatMap((was) => {
    const is = after.get(imuRateKey(was));
    // A rate on one side only is skipped: leaving a group or changing its rates with an F24 is refused upstream.
    if (was.paid === undefined || is === undefined) return [];
    if (is.status === was.status && is.expected === was.expected) return [];
    return [
      {
        f24Group: was.f24Group,
        year: was.year,
        rateIndex: was.rateIndex,
        paid: was.paid,
        before: {
          status: was.status,
          ...(was.expected === undefined ? {} : { expected: was.expected }),
        },
        after: {
          status: is.status,
          ...(is.expected === undefined ? {} : { expected: is.expected }),
        },
      },
    ];
  });
  return {
    rates: changedRates,
    balance: balanceChanges(accountBalances(balanceInput), accountBalances(replaced)),
  };
}

/**
 * An F24 confirmed «da ripartire» for the apartment of its account: a live class `f24` of that
 * apartment, written by hand (no `ruleId`). Without `imu` it waits for its rate.
 */
const confirmedF24 = (
  c: { deleted?: boolean; f24?: boolean; ruleId?: string; apartmentId?: string },
  payer: string | undefined,
): boolean =>
  c.deleted !== true && c.f24 === true && c.ruleId === undefined && c.apartmentId === payer;

/** An F24 that `assignImuF24` takes (plan 84, R-G23): said by day, amount and account. */
export interface ImuF24ToAssign {
  transactionId: string;
  date: ISODate;
  /** What was paid: the debit without its sign. */
  amount: Cents;
  /** The apartment of the account it left from: only a rate of its group takes it. */
  apartmentId: string;
  /** The words of the bank. */
  description: string;
  /** #58: the group (and open rate) a learnt IMU rule suggests (`imuSuggestionOf`). */
  suggested?: { f24Group: string; year?: string; rateIndex?: number };
}

export type LoadImuF24sToAssignResult =
  | { status: 'computed'; f24s: ImuF24ToAssign[] }
  | { status: 'refused'; reason: 'inconsistent-store' };

/**
 * The movements `assignImuF24` takes, with the same conditions: an F24 proposed (`p-f24-`) and not
 * confirmed, or one confirmed for the apartment of its account, by hand and without a rate; not
 * one that pays a payable or has a tax payment (refused there). Newest first. Read only.
 */
export async function loadImuF24sToAssign(store: Store): Promise<LoadImuF24sToAssignResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  // Deleted accounts too, as in `assignImuF24`: the money did move.
  const accounts = (await loadAll(store, 'account', AccountSchema, { includeDeleted: true }))
    .records;
  const payerOf = (accountId: string | undefined) =>
    accounts.find((a) => a.id === accountId)?.apartmentId;
  // By id, as `assignImuF24`: the class of a movement is `mc-<movement>`.
  const classOf = new Map(
    (await loadAll(store, 'movementClass', MovementClassSchema)).records.map((c) => [c.id, c]),
  );
  const proposed = new Set(
    (await planOutgoing(store)).proposals.filter((p) => p.step === 'f24').map((p) => p.id),
  );
  const transactions = (await loadAll(store, 'transaction', BankTransactionSchema)).records;
  const imuRules = (await loadAll(store, 'imuRule', ImuRuleSchema)).records;
  const imuYears = (await loadAll(store, 'imuYear', ImuYearSchema)).records;
  const classes = [...classOf.values()];
  // The same uses `assignImuF24` refuses (`payable-linked`, `tax-assigned`).
  const used = new Set([
    ...(await loadAll(store, 'payable', PayableSchema)).records.flatMap(
      (p) => p.paid?.transactionId ?? [],
    ),
    ...(await loadAll(store, 'taxPayment', TaxPaymentSchema)).records.map((p) => p.transactionId),
  ]);
  return {
    status: 'computed',
    f24s: transactions
      .flatMap((t): ImuF24ToAssign[] => {
        const apartmentId = payerOf(t.accountId);
        const cls = classOf.get(`mc-${t.id}`);
        const waiting =
          proposed.has(`p-f24-${t.id}`) ||
          (cls !== undefined && cls.imu === undefined && confirmedF24(cls, apartmentId));
        if (apartmentId === undefined || used.has(t.id) || !waiting) return [];
        const suggested = imuSuggestionOf(t, payerKeyOf(t.counterparty), {
          imuRules,
          imuYears,
          classes,
          transactions,
        });
        return [
          {
            transactionId: t.id,
            date: t.date as ISODate,
            amount: cents(-t.amount),
            apartmentId,
            description: t.description,
            ...(suggested === undefined ? {} : { suggested }),
          },
        ];
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
  };
}

export interface AssignImuF24Input {
  transactionId: string;
  f24Group: string;
  /** `AAAA`. */
  year: string;
  rateIndex: number;
  /** Learn the group for the next F24s of the account (task 5); false: «solo questa volta». */
  rememberRule?: boolean;
}

export type AssignImuF24Result =
  | { status: 'assigned'; operationId: string; classId: string; ruleId?: string }
  | { status: 'unchanged'; classId: string }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'not-imu-candidate'
        | 'unknown-rate'
        | 'payer-not-in-group'
        | 'rate-already-paid'
        | 'rule-conflict-dates'
        | 'payable-linked'
        | 'tax-assigned';
    };

/**
 * Assigns the F24 `transactionId` to the rate `(f24Group, year, rateIndex)`, always by hand
 * (decision 6: no run writes it), in one `imu.assign` operation. The movement is either a
 * `p-f24-` proposal recomputed on the current state (writes `mc-<id>` `tasse`, `f24`, the
 * apartment of its account, with `imu`) or an F24 confirmed «da ripartire» (a live class `f24`
 * of the apartment of its account, without `imu` or `ruleId`: rewritten with `imu`); anything
 * else is `not-imu-candidate` (an F24 confirmed for another apartment, an excluded, deleted or
 * already assigned movement). `unknown-rate`: no live year of the group and year has that rate;
 * `payer-not-in-group`: the apartment of the account has no live year in it;
 * `rate-already-paid`: another live class has the same rate (question 9: one F24 per rate).
 * `payable-linked` (plan 9, first): a live payable is paid by the movement; `tax-assigned`
 * (plan 10, next): a live `taxPayment` is on it.
 * The same assignment already stored is `unchanged`, nothing written. With `rememberRule`, unless
 * a valid rule of the account and counterparty key already suggests that group, the rule
 * `imur-<transactionId>` (question 8) is written last in the same operation; the valid rules
 * with another group end the day before the movement and the new one starts on it, as the
 * rules of plan 3c (R128). `rule-conflict-dates`: such a rule starts on or after the movement.
 */
export async function assignImuF24(
  store: Store,
  input: AssignImuF24Input,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<AssignImuF24Result> {
  const refuse = (reason: Extract<AssignImuF24Result, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const all = { includeDeleted: true };
  const tx = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
    (t) => t.id === input.transactionId,
  );
  // Deleted accounts too, as in the balance: the money did move.
  const payer = (await loadAll(store, 'account', AccountSchema, all)).records.find(
    (a) => a.id === tx?.accountId,
  )?.apartmentId;
  const classes = (await loadAll(store, 'movementClass', MovementClassSchema, all)).records;
  const id = `mc-${input.transactionId}`;
  const before = classes.find((c) => c.id === id);
  // Plan 9: the movement already pays a payable typed by hand (one use per movement).
  if ((await payablesUsing(store, [input.transactionId])).length > 0) {
    return refuse('payable-linked');
  }
  // Plan 10: the movement is already assigned to cedolare or registro.
  if ((await taxPaymentsUsing(store, [input.transactionId])).length > 0) {
    return refuse('tax-assigned');
  }
  if (tx === undefined || payer === undefined) return refuse('not-imu-candidate');
  const ownF24 = before !== undefined && confirmedF24(before, payer);
  if (
    ownF24 &&
    before.imu?.f24Group === input.f24Group &&
    before.imu.year === input.year &&
    before.imu.rateIndex === input.rateIndex
  ) {
    return { status: 'unchanged', classId: id };
  }
  const toSplit = ownF24 && before.imu === undefined;
  const proposed =
    !toSplit &&
    (await planOutgoing(store)).proposals.some(
      (p) => p.id === `p-f24-${input.transactionId}` && p.step === 'f24',
    );
  if (!(proposed || toSplit)) {
    return refuse('not-imu-candidate');
  }
  const group = (await loadAll(store, 'imuYear', ImuYearSchema)).records.filter(
    (y) => y.f24Group === input.f24Group && y.year === input.year,
  );
  if (!group.some((y) => y.rates.some((r) => r.index === input.rateIndex))) {
    return refuse('unknown-rate');
  }
  if (!group.some((y) => y.apartmentId === payer)) return refuse('payer-not-in-group');
  const imu = { f24Group: input.f24Group, year: input.year, rateIndex: input.rateIndex };
  // As `imuRates`: a class whose movement is no longer there pays no rate (plan 84, R-G23).
  const movements = new Set(
    (await loadAll(store, 'transaction', BankTransactionSchema)).records.map((t) => t.id),
  );
  const paid = classes.some(
    (c) =>
      c.id !== id &&
      c.deleted !== true &&
      movements.has(c.transactionId) &&
      c.imu?.f24Group === imu.f24Group &&
      c.imu.year === imu.year &&
      c.imu.rateIndex === imu.rateIndex,
  );
  if (paid) return refuse('rate-already-paid');

  const after = parseOrThrow(
    MovementClassSchema,
    toSplit
      ? { ...before, imu }
      : {
          id,
          v: 1,
          rev: 1,
          transactionId: tx.id,
          kind: 'tasse',
          apartmentId: payer,
          f24: true,
          imu,
        },
    'movementClass',
  );
  const changes: { path: string; before: unknown; after: unknown }[] = [
    { path: recordPath('movementClass', id), before, after },
  ];
  let ruleId: string | undefined;
  if (input.rememberRule === true) {
    const key = payerKeyOf(tx.counterparty);
    const rules = (await loadAll(store, 'imuRule', ImuRuleSchema, all)).records;
    const valid = rules.filter(
      (r) =>
        r.deleted !== true &&
        r.accountId === tx.accountId &&
        r.key === key &&
        (r.validFrom === undefined || r.validFrom <= tx.date) &&
        (r.validTo === undefined || r.validTo >= tx.date),
    );
    const closed = valid.filter((r) => r.f24Group !== input.f24Group);
    const dayBefore = addDays(tx.date as ISODate, -1);
    if (closed.some((r) => r.validFrom !== undefined && r.validFrom > dayBefore)) {
      return refuse('rule-conflict-dates');
    }
    if (closed.length > 0 || valid.length === 0) {
      for (const r of closed) {
        changes.push({
          path: recordPath('imuRule', r.id),
          before: r,
          after: parseOrThrow(ImuRuleSchema, { ...r, validTo: dayBefore }, 'imuRule'),
        });
      }
      // As in `confirmOutgoing`: a rule that ended before holds its own days, and the new one
      // ends before the nearest one that starts later.
      const next = rules
        .filter(
          (r): r is typeof r & { validFrom: ISODate } =>
            r.deleted !== true &&
            r.accountId === tx.accountId &&
            r.key === key &&
            r.validFrom !== undefined &&
            r.validFrom > tx.date,
        )
        .sort((a, b) => compareText(a.validFrom, b.validFrom))[0];
      const ended = rules.some(
        (r) =>
          r.deleted !== true &&
          r.accountId === tx.accountId &&
          r.key === key &&
          r.validTo !== undefined &&
          r.validTo < tx.date,
      );
      ruleId = `imur-${tx.id}`;
      // The rule last: an interrupted assignment never leaves a rule without its class.
      changes.push({
        path: recordPath('imuRule', ruleId),
        before: rules.find((r) => r.id === ruleId),
        after: parseOrThrow(
          ImuRuleSchema,
          {
            id: ruleId,
            v: 1,
            rev: 1,
            accountId: tx.accountId,
            ...(key === undefined ? {} : { key }),
            f24Group: input.f24Group,
            ...(closed.length > 0 || next !== undefined || ended ? { validFrom: tx.date } : {}),
            ...(next === undefined ? {} : { validTo: addDays(next.validFrom, -1) }),
          },
          'imuRule',
        ),
      });
    }
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'imu.assign',
      apartmentId: payer,
      summary: 'Assegnato un F24 a una rata IMU.',
      changes,
    },
    clock,
    newId,
  );
  return {
    status: 'assigned',
    operationId: operation.id,
    classId: id,
    ...(ruleId === undefined ? {} : { ruleId }),
  };
}
