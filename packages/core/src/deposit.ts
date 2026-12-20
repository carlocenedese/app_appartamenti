/**
 * Deposits (plan 11, plan 17): the check of the deposit paid against the one expected, the legal
 * rates typed by user1 (`saveLegalRate`) and the return statement (`caparraReturn` with
 * `legalInterest`). The expected deposit, the rates and the extra charges are data typed by user1,
 * never in the code; the interest dates come from the stay, the conguaglio from the settlement.
 */
import { caparraReturn } from './caparra';
import type { CaparraReturn } from './caparra';
import { SettlementInputError, calcConguaglio, isPresent, settlementPeriodOf } from './conguaglio';
import { flatPaymentsOf, paymentsStillCount, rentOf, tenantBalance } from './closing';
import { recoverableMovements } from './condominio';
import { contractPeriods, withContractEnds } from './contract';
import { inSettlement } from './excel';
import { loadExcelInput } from './excel-store';
import { coveredMonths, paidKeys, rentCredits } from './income';
import { loadRentExcesses } from './income-store';
import { legalInterestOnMonths } from './interest';
import { commitChange, writesBlocked } from './journal';
import {
  ApartmentSchema,
  BillCategorySchema,
  BankTransactionSchema,
  MovementClassSchema,
  ContractSchema,
  PeriodCloseSchema,
  LegalRateSchema,
  PaymentSchema,
  AccountSchema,
  StatementSchema,
  TenancySchema,
  TenantRecoverySchema,
} from './model';
import type { Bill, Contract, Payment, PeriodClose, Tenancy, TenantRecovery } from './model';
import { cents } from './money';
import type { Cents } from './money';
import { addMonths, isoDate, monthsInPeriod } from './period';
import type { ISODate, YearMonth } from './period';
import { loadPaidMatches } from './match-store';
import { parseOrThrow } from './parse';
import { depositReturnMark } from './period-close';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { compareText } from './text';

export type DepositStatus = 'non-impostata' | 'mancante' | 'diversa' | 'versata';

export interface DepositCheck {
  apartmentId: string;
  tenantId: string;
  /** The expected deposit of the latest live tenancy (by `from`) that has one. */
  expected?: Cents;
  /** Live confirmed `caparra` payments with a positive amount. */
  paid: Cents;
  /** The returns: live confirmed `caparra` payments with a negative amount, as a positive sum. */
  returned: Cents;
  /** #31 (E6): a live confirmed `caparra` payment of 0: the deposit was kept, nothing transferred. */
  kept: boolean;
  status: DepositStatus;
}

/**
 * The deposit of each tenant with a live tenancy, per apartment (a renewal does not ask for a
 * second deposit), sorted by apartment and tenant. A warning only: never a correction.
 */
export function depositChecks(input: {
  tenancies: readonly Tenancy[];
  payments: readonly Payment[];
}): DepositCheck[] {
  const tenancies = input.tenancies
    .filter((t) => t.deleted !== true)
    .sort((a, b) => compareText(a.from, b.from));
  const pairs = new Map(tenancies.map((t) => [`${t.apartmentId}\u0000${t.tenantId}`, t]));
  return [...pairs.values()]
    .map(({ apartmentId, tenantId }): DepositCheck => {
      const expected = tenancies
        .filter((t) => t.apartmentId === apartmentId && t.tenantId === tenantId)
        .map((t) => t.expectedDeposit)
        .filter((d) => d !== undefined)
        .at(-1);
      const amounts = input.payments
        .filter(
          (p) =>
            p.deleted !== true &&
            p.confirmed &&
            p.kind === 'caparra' &&
            p.apartmentId === apartmentId &&
            p.tenantId === tenantId,
        )
        .map((p) => p.amount);
      const kept = amounts.some((a) => a === 0);
      const paid = cents(amounts.filter((a) => a > 0).reduce((s, a) => s + a, 0));
      const returned = cents(-amounts.filter((a) => a < 0).reduce((s, a) => s + a, 0));
      const status: DepositStatus =
        expected === undefined
          ? // R551 (user1, 16 Dec 2026): a deposit paid with none expected is paid.
            paid > 0
            ? 'versata'
            : 'non-impostata'
          : paid === 0
            ? 'mancante'
            : paid === expected
              ? 'versata'
              : 'diversa';
      return {
        apartmentId,
        tenantId,
        ...(expected === undefined ? {} : { expected }),
        paid,
        returned,
        kept,
        status,
      };
    })
    .sort(
      (a, b) => compareText(a.apartmentId, b.apartmentId) || compareText(a.tenantId, b.tenantId),
    );
}

export type SaveLegalRateResult =
  | { status: 'saved'; operationId: string; rateId: string }
  | { status: 'unchanged'; rateId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'invalid-rate' };

/**
 * Creates or replaces the legal rate of `input.year` (plan 17, R301) in one `legal-rate.save`
 * operation. Refused without writing: `inconsistent-store`; `invalid-rate` (fields the schema
 * refuses).
 */
export async function saveLegalRate(
  store: Store,
  input: { year: string; rateBp: number },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<SaveLegalRateResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const id = `tasso-${input.year}`;
  const before = (
    await loadAll(store, 'legalRate', LegalRateSchema, { includeDeleted: true })
  ).records.find((r) => r.id === id);
  const record = (rev: number) =>
    LegalRateSchema.safeParse({ id, v: 1, rev, year: input.year, rateBp: input.rateBp });
  const parsed = record((before?.rev ?? 0) + 1);
  if (!parsed.success) return { status: 'refused', reason: 'invalid-rate' };
  if (
    before !== undefined &&
    before.deleted !== true &&
    JSON.stringify(record(before.rev).data) === JSON.stringify(before)
  ) {
    return { status: 'unchanged', rateId: id };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'legal-rate.save',
      summary: 'Tasso legale salvato.',
      changes: [{ path: recordPath('legalRate', id), before, after: parsed.data }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id, rateId: id };
}

/**
 * The continuous stays of one tenant in one apartment (plan 17, R302): the live tenancies sorted by
 * `from`, joined when one starts the month after the other ends. The deposit follows the stay, not
 * the contract. R554: given the contracts, also joined when no live contract of the apartment
 * covers a month between them (the apartment stood empty, no other tenancy came in between).
 */
export function continuousStays(
  tenancies: readonly Tenancy[],
  contracts?: readonly Contract[],
): { from: YearMonth; to?: YearMonth }[] {
  const stays: { from: YearMonth; to?: YearMonth }[] = [];
  // No contract covers a month after `to` and before `t.from`.
  const emptyGap = (to: YearMonth, t: Tenancy) =>
    contracts !== undefined &&
    !contracts.some(
      (c) =>
        c.deleted !== true && c.apartmentId === t.apartmentId && c.start < t.from && c.end > to,
    );
  for (const t of [...tenancies]
    .filter((t) => t.deleted !== true)
    .sort((a, b) => compareText(a.from, b.from))) {
    const last = stays.at(-1);
    if (
      last !== undefined &&
      (last.to === undefined || addMonths(last.to, 1) >= t.from || emptyGap(last.to, t))
    ) {
      if (last.to !== undefined && (t.to === undefined || t.to > last.to)) {
        if (t.to === undefined) delete last.to;
        else last.to = t.to;
      }
      continue;
    }
    stays.push({ from: t.from, ...(t.to === undefined ? {} : { to: t.to }) });
  }
  return stays;
}

export interface DepositReturnInput {
  apartmentId: string;
  tenantId: string;
  /** The tenant's conguaglio typed by user1 (positive is a debt), instead of the computed one. */
  conguaglio?: Cents;
  extraCharges: readonly { label: string; amount: Cents }[];
  /**
   * F9 a (round 4): today. The end of the tenant's contract is the exit of a stay without end only
   * once that month is over; without `today` it never is (`no-exit`, as before).
   */
  today?: ISODate;
}

export interface MissingBills {
  category: Bill['category'];
  months: YearMonth[];
}

/**
 * The months among `months` that no bill of a category covers: one in the settlement and `paid`,
 * or one left out of it on purpose. A category is expected from the first month one of its bills
 * in the settlement covers; `altro` never, its bills do not come each month.
 * shortcut: by category, so a second supplier of the same one or a supply that ended is not told
 * apart; until the app knows which bills to expect (R-G6).
 */
function missingBills(
  bills: readonly Bill[],
  paid: (bill: Bill) => boolean,
  months: readonly YearMonth[],
): MissingBills[] {
  const charged = (b: Bill) => b.includedInConguaglio && b.sharedWithTenants;
  const monthsOf = (b: Bill) => monthsInPeriod(b.periodStart, b.periodEnd);
  return BillCategorySchema.options.flatMap((category) => {
    const own = bills.filter((b) => b.category === category);
    const first = own.filter(charged).flatMap(monthsOf).sort(compareText)[0];
    if (first === undefined || category === 'altro') return [];
    const covered = new Set(own.filter((b) => !charged(b) || paid(b)).flatMap(monthsOf));
    const missing = months.filter((m) => m >= first && !covered.has(m));
    return missing.length === 0 ? [] : [{ category, months: missing }];
  });
}

export type DepositReturnResult =
  | {
      status: 'computed';
      statement: CaparraReturn;
      /** Recoveries kept from the deposit once their expense is paid: not in yet (RECOVERY_WAITING). */
      recoveriesWaiting: number;
      /**
       * The recoveries kept (lines «Recupero <id>»): the lines right before the extra charges of
       * the input. Absent when there are none.
       */
      recoveryLines?: number;
      /**
       * Flat charge collected beyond what was due in a closed period (answer F): «da verificare»,
       * shown apart and never in the total.
       */
      toCheck: { label: string; amount: Cents }[];
      /**
       * Rule 5 of 4 Dec 2026: the months of the stay without a bill in the computed conguaglio, by
       * category; nothing is estimated for them. Empty when the exit period is closed or typed.
       */
      missing: MissingBills[];
    }
  /**
   * B4, F10, I: the deposit is already returned, so its statement does not change: the lines of
   * the closed periods are «da richiedere», with the signs of a statement (a debt of the tenant is
   * negative, a credit positive); the exit period's due and payments are «da verificare».
   */
  | { status: 'refused'; reason: 'already-returned'; toRequest: { label: string; amount: Cents }[] }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'no-deposit'
        /** A period of the tenant was reopened (F3): its settlement is being changed. */
        | 'period-reopened'
        | 'partial-return'
        | 'several-stays'
        | 'no-exit'
        | 'missing-rate'
        | 'no-period'
        | 'ambiguous-period'
        | 'settlement-error';
    };

/**
 * The return statement of the deposit of `tenantId` in `apartmentId` (plan 11; plan 17, R302).
 * Capital: the deposit paid. Refused, prudently until user1 answers, when a return already exists
 * (`already-returned` if nothing is left, else `partial-return`) or the tenant had several separate
 * stays in the apartment (`several-stays`). Interest (`legalInterest`, whole months, R7: user1 said
 * days, question open) on all of it from the first month of the stay to its last, with the rates of
 * the `legalRate` records. Conguaglio: the tenant's `due` in the settlement period of the last month
 * (pending items do not count) and, on a line of its own, what is already paid on it;
 * `input.conguaglio` replaces both and then no period is needed. Then a line «Recupero» for each
 * share of a live recovery without a period whose tenant is not in the period of the expense
 * (R300), once the expense is paid (`recoveriesWaiting` counts the others), and the extra charges.
 * Read only. Other refusals: `inconsistent-store`, `no-deposit`, `no-exit`, `missing-rate`,
 * `no-period`, `ambiguous-period`, `settlement-error`.
 */
export function loadDepositReturn(
  store: Store,
  input: DepositReturnInput,
): Promise<DepositReturnResult> {
  return depositReturn(store, input, false, {});
}

/**
 * The statement as before any return (`whole`: the deposit paid, not what is held) and the parts
 * `depositParts` reads, left in `out`.
 */
async function depositReturn(
  store: Store,
  input: DepositReturnInput,
  whole: boolean,
  out: {
    check?: DepositCheck;
    exit?: DepositParts['exit'];
    others?: Cents;
    /** E7: the closing being written, read in place of the stored record of its period. */
    closing?: PeriodClose;
  },
): Promise<DepositReturnResult> {
  const refuse = (
    reason: Exclude<
      Extract<DepositReturnResult, { status: 'refused' }>['reason'],
      'already-returned'
    >,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  // F9 a (decided by user1 on 19 Nov 2026): a stay without end ends with the tenant's latest
  // contract, and that end is the exit of the deposit once it is over (round 4: a contract still
  // running is no exit yet).
  const written = (await loadAll(store, 'tenancy', TenancySchema)).records;
  const now = input.today?.slice(0, 7);
  const contracts = (await loadAll(store, 'contract', ContractSchema)).records;
  const tenancies = withContractEnds(written, contracts)
    .map((t, i) =>
      written[i]?.to === undefined && t.to !== undefined && (now === undefined || t.to >= now)
        ? (written[i] as Tenancy)
        : t,
    )
    .filter((t) => t.apartmentId === input.apartmentId);
  const payments = (await loadAll(store, 'payment', PaymentSchema)).records;
  const check = depositChecks({
    tenancies,
    payments,
  }).find((c) => c.tenantId === input.tenantId);
  if (check === undefined || check.paid === 0) return refuse('no-deposit');
  out.check = check;
  const held = cents(whole ? check.paid : check.paid - check.returned);
  const stays = continuousStays(
    tenancies.filter((t) => t.tenantId === input.tenantId),
    contracts,
  );
  const stay = stays.at(-1);

  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === input.apartmentId,
  );
  // A contract without settlement periods is left out (its checks say so).
  const periods =
    apartment === undefined
      ? []
      : contractPeriods(
          contracts.filter((c) => c.apartmentId === input.apartmentId),
          apartment.annualitaStart,
          written,
          { skipUnreadable: true },
        );
  const spans = [...new Map(periods.map((p) => [`${p.from}/${p.to}`, p])).values()];
  const holding = (month: YearMonth) => spans.filter((p) => p.from <= month && month <= p.to);
  const exitHome = stay?.to === undefined ? [] : holding(stay.to);
  const home = exitHome.length === 1 ? exitHome[0] : undefined;
  if (home !== undefined) out.exit = { label: home.label, from: home.from, to: home.to };
  const closed = await closedPeriodLines(store, {
    apartmentId: input.apartmentId,
    tenantId: input.tenantId,
    exitLabel: exitHome.length === 1 ? exitHome[0]?.label : undefined,
    spans,
    closing: out.closing,
  });
  if (typeof closed === 'string') return refuse(closed);
  // B5 (c), decided by user1 on 19 Nov 2026: rent paid in excess that covers no month is a credit
  // to give back, one line per period (negative: a credit of the tenant).
  const excesses = await loadRentExcesses(store);
  const credits: Line[] = spans.flatMap((p) => {
    const credit = rentCredits(excesses, input.apartmentId, p.from, p.to).get(input.tenantId) ?? 0;
    return credit > 0
      ? [{ label: `Canone versato in più ${p.label} (da rimborsare)`, amount: cents(-credit) }]
      : [];
  });
  if (!whole && (held <= 0 || check.kept)) {
    // The statement is already made: what the closed periods add is asked apart (F10).
    // I: the past statement is not stored, so the exit period's due at the closing and what is
    // paid on it are listed «da verificare» for user1 to compare. Signs as in a statement (8):
    // a debt of the tenant is negative.
    const exit = closed.exit;
    const toCheck: Line[] =
      exit === undefined
        ? []
        : [
            ...(exit.due === 0
              ? []
              : [
                  {
                    label: `Conguaglio ${exit.label} alla chiusura (da verificare)`,
                    amount: exit.due,
                  },
                ]),
            ...(exit.paid === 0
              ? []
              : [
                  {
                    label: `Conguaglio ${exit.label} già versato (da verificare)`,
                    amount: cents(-exit.paid),
                  },
                ]),
          ];
    return {
      status: 'refused',
      reason: 'already-returned',
      toRequest: [...toCheck, ...(exit?.lines ?? []), ...closed.lines, ...credits].map((l) => ({
        label: l.label,
        amount: cents(-l.amount),
      })),
    };
  }
  // Prudent until user1 answers (R302): which deposit belongs to which stay, and what a partial
  // return leaves, are not decided.
  if (!whole && check.returned > 0) return refuse('partial-return');
  if (stays.length > 1) return refuse('several-stays');
  if (stay?.to === undefined) return refuse('no-exit');
  const exit = stay.to;
  const rates = (await loadAll(store, 'legalRate', LegalRateSchema)).records.map((r) => ({
    year: Number(r.year),
    rateBp: r.rateBp,
  }));
  // R555 (user1, 17 Dec 2026): interest only on the months of a running contract in which the
  // rent was paid. A month the statements cover with no rent paid (an arrear, R117) is left
  // out; a month the statements do not cover counts (payment unknown, presumed paid).
  const covered = coveredMonths(
    {
      accounts: (await loadAll(store, 'account', AccountSchema)).records,
      statements: (await loadAll(store, 'statement', StatementSchema)).records,
    },
    input.apartmentId,
  );
  const paid = paidKeys(payments, input.apartmentId);
  const mine = tenancies.filter((t) => t.tenantId === input.tenantId && t.deleted !== true);
  const months = monthsInPeriod(isoDate(`${stay.from}-01`), isoDate(`${exit}-01`)).filter(
    (m) =>
      mine.some((t) => isPresent(t, m)) &&
      !(covered.has(m) && !paid.has(`${input.tenantId}\u0000${m}`)),
  );
  let interest: Cents;
  try {
    interest = legalInterestOnMonths(held, rates, months);
  } catch (error) {
    if (error instanceof RangeError) return refuse('missing-rate');
    throw error;
  }

  // The conguaglio of the exit period, unless user1 typed it.
  let conguaglio = input.conguaglio;
  const settled: { label: string; amount: Cents }[] = [];
  let missing: MissingBills[] = [];
  if (conguaglio === undefined && closed.exit !== undefined) {
    // B4, F10: the exit period is closed: what was due at the closing (nothing when user1 marked
    // it settled), what is already paid on it, then the supplementary on lines of their own.
    conguaglio = closed.exit.due;
    if (closed.exit.paid !== 0) {
      settled.push({ label: 'Conguaglio già versato', amount: cents(-closed.exit.paid) });
    }
    settled.push(...closed.exit.lines);
  } else if (conguaglio === undefined) {
    if (exitHome.length === 0) return refuse('no-period');
    if (exitHome.length > 1) return refuse('ambiguous-period');
    const period = exitHome[0] as (typeof exitHome)[number];
    const loaded = await loadExcelInput(store, {
      apartmentId: input.apartmentId,
      periodLabel: period.label,
    });
    if (loaded.status !== 'ok') {
      return refuse(loaded.reason === 'ambiguous-period' ? 'ambiguous-period' : 'no-period');
    }
    let settlement;
    try {
      settlement = calcConguaglio(loaded.input);
    } catch (error) {
      if (error instanceof SettlementInputError) return refuse('settlement-error');
      throw error;
    }
    const waiting = new Set(
      settlement.pending.filter((p) => p.itemType === 'bill').map((p) => p.itemId),
    );
    const from = [stay.from, period.from].sort(compareText)[1] as YearMonth;
    missing = missingBills(
      loaded.input.bills.filter((b) => b.deleted !== true && b.apartmentId === input.apartmentId),
      (b) => !waiting.has(b.id),
      monthsInPeriod(isoDate(`${from}-01`), isoDate(`${exit}-01`)),
    );
    const due = settlement.tenants.find((t) => t.tenantId === input.tenantId)?.due ?? 0;
    const paid = loaded.input.payments
      .filter(
        (p) =>
          p.deleted !== true &&
          p.confirmed &&
          p.kind === 'conguaglio' &&
          p.tenantId === input.tenantId &&
          inSettlement(p, period, loaded.input.periods ?? [period]),
      )
      .reduce((sum, p) => sum + p.amount, 0);
    // The amount due and what is already paid on it as two lines (R302): nothing subtracted unseen.
    conguaglio = cents(due);
    if (paid !== 0) settled.push({ label: 'Conguaglio già versato', amount: cents(-paid) });
  } else if (closed.exit !== undefined) {
    // The conguaglio typed by user1 replaces the exit period; its supplementary stays apart.
    settled.push(...closed.exit.lines);
  }

  // Item 6 (G2-I2): the items confirmed by hand are paid.
  const matches = await loadPaidMatches(store);
  const transactions = (await loadAll(store, 'transaction', BankTransactionSchema)).records;
  const classes = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
  const recoveries = withheldRecoveries({
    recoveries: (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records.filter(
      (r) => r.apartmentId === input.apartmentId,
    ),
    tenantId: input.tenantId,
    tenancies,
    periods: spans,
    recoverableMovements: recoverableMovements({
      apartmentId: input.apartmentId,
      transactions,
      classes,
    }),
    paidInstalments: new Set(
      matches
        // An `assumed` match stored before B1 is no debit seen.
        .filter(
          (m) => m.deleted !== true && m.confirmed && m.by !== 'assumed' && m.part === 'amount',
        )
        .map((m) => m.itemId),
    ),
  });
  // #31: the deductions Robin computes, less the exit period's conguaglio, what is paid on it and
  // its supplementary (those three are settled by D3, not "others").
  out.others = cents(
    [
      ...(closed.exit?.lines.filter((l) => l.part === undefined) ?? []),
      ...closed.lines,
      ...credits,
      ...recoveries.withheld,
    ].reduce((sum, l) => sum + l.amount, 0),
  );
  return {
    status: 'computed',
    statement: caparraReturn({
      caparra: held,
      interest,
      conguaglio,
      extraCharges: [
        ...settled,
        ...closed.lines,
        ...credits,
        ...recoveries.withheld,
        ...input.extraCharges,
      ],
    }),
    recoveriesWaiting: recoveries.waiting,
    ...(recoveries.withheld.length === 0 ? {} : { recoveryLines: recoveries.withheld.length }),
    toCheck: closed.toCheck,
    missing,
  };
}

/** The statement before any return, for the marks of #31: see `depositMarks`. */
export interface DepositParts {
  /** Caparra paid plus legal interest (lines 1 and 2), as before any return. */
  pool: Cents;
  /**
   * Every other line Robin computes (closed periods, recoveries, rent credits), less the
   * conguaglio of the exit period, its supplementary and «Conguaglio già versato»: deductions
   * positive. The charges typed in the prospetto are not stored, so not here (R535 #20, D2).
   */
  others: Cents;
  /** The negative `caparra` payments, as a positive sum. */
  transferred: Cents;
  kept: boolean;
  exit: { label: string; from: YearMonth; to: YearMonth };
}

/**
 * #31: what the marks of the return need, from the statement as before any return. `undefined`
 * when it is refused (no deposit, several stays, no exit, missing rate, a reopened period, no
 * single exit period, …): then nothing is marked automatically.
 */
export async function depositParts(
  store: Store,
  input: { apartmentId: string; tenantId: string; today: ISODate },
  closing?: PeriodClose,
): Promise<DepositParts | undefined> {
  const out: Parameters<typeof depositReturn>[3] = {
    ...(closing === undefined ? {} : { closing }),
  };
  const result = await depositReturn(store, { ...input, extraCharges: [] }, true, out);
  if (result.status !== 'computed' || out.check === undefined || out.exit === undefined) {
    return undefined;
  }
  const [caparra, interest] = result.statement.lines;
  return {
    pool: cents((caparra?.amount ?? 0) + (interest?.amount ?? 0)),
    others: out.others ?? cents(0),
    transferred: out.check.returned,
    kept: out.check.kept,
    exit: out.exit,
  };
}

/** `part`: the line only shows what the ledger already holds: the supplementary settlement (D3), or
 * the flat charge missing (`fniLeft` of the main plus `lost` of the supplementary). */
type Line = { label: string; amount: Cents; part?: 'supplementary' | 'forfait' };

/**
 * B4, F10 and the answers C, D, G, H of user1 (18 Nov 2026): what the closed periods of the
 * apartment add to the deposit statement of `tenantId`, one labelled line each (positive is a
 * debt of the tenant, as `extraCharges`).
 * - Every amount comes from `tenantBalance` (fifth round, R359), so the lines add up to what is
 *   left. What is left of the closing (the whole due, or only the difference after a
 *   closing settled before, G; nothing once marked settled): «Conguaglio <periodo> non saldato»
 *   for a period other than the exit one, never offset by payments (C); for the exit period it is
 *   the «Conguaglio bollette» line (`exit.due`, with what is already paid on it apart, R302).
 * - The flat charge missing at the closing (H) and since (F11): «Forfait non incassato <periodo>».
 * - The rent not collected of a period closed again after a reopening (plan 22): «Canone non
 *   incassato <periodo>», outside the settlement.
 * - The supplementary (costs since the snapshot, K included): «Conguaglio supplementare
 *   <periodo>», or, once marked settled (D), only a later difference «… da saldare».
 * A reopened period of the tenant refuses (`period-reopened`, prudent: it can be closed again,
 * H), one that cannot be computed too.
 */
async function closedPeriodLines(
  store: Store,
  input: {
    apartmentId: string;
    tenantId: string;
    exitLabel: string | undefined;
    spans: readonly { label: string; from: YearMonth; to: YearMonth }[];
    closing?: PeriodClose | undefined;
  },
): Promise<
  | {
      lines: Line[];
      /** Flat charge collected beyond what was due, per period: «da verificare», no effect. */
      toCheck: Line[];
      exit?: { label: string; due: Cents; paid: Cents; lines: Line[] };
    }
  | 'period-reopened'
  | 'settlement-error'
> {
  const stored = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records;
  const closes = [
    ...stored.filter((c) => c.id !== input.closing?.id),
    ...(input.closing ? [input.closing] : []),
  ]
    .filter((c) => c.apartmentId === input.apartmentId)
    .filter((c) => c.snapshot.tenants.some((t) => t.tenantId === input.tenantId))
    .sort((a, b) => compareText(a.from, b.from));
  const lines: Line[] = [];
  const toCheck: Line[] = [];
  let exit: { label: string; due: Cents; paid: Cents; lines: Line[] } | undefined;
  for (const close of closes) {
    if (close.reopened !== undefined) return 'period-reopened';
    const loaded = await loadExcelInput(store, {
      apartmentId: input.apartmentId,
      periodLabel: close.periodLabel,
    });
    if (loaded.status !== 'ok') return 'settlement-error';
    let today;
    try {
      today = calcConguaglio(loaded.input).tenants.find((t) => t.tenantId === input.tenantId);
    } catch (error) {
      if (error instanceof SettlementInputError) return 'settlement-error';
      throw error;
    }
    const label = close.periodLabel;
    // The one computation of the settlement (fifth round, `tenantBalance`): the lines are its
    // parts, so they add up to `remaining`; `toCheck` is apart and never a credit (answer F).
    const balance = tenantBalance(close, input.tenantId, {
      due: today?.due ?? 0,
      forfaitIncassato: today?.forfaitIncassato ?? 0,
      payments: flatPaymentsOf(loaded.input.payments, input.tenantId, close.from, close.to),
      // B5 (a): rent paid in excess moved into the closed months, in the supplementary.
      excessMoved: (loaded.input.excessMoved ?? [])
        .filter((m) => m.tenantId === input.tenantId)
        .reduce((sum, m) => sum + m.amount, 0),
    });
    if (balance.toCheck > 0) {
      toCheck.push({
        label: `Forfait incassato in più ${label} (da verificare)`,
        amount: balance.toCheck,
      });
    }
    const marked =
      balance.supplementarySettled !== 0 ||
      (close.supplementarySettled ?? []).some((s) => s.tenantId === input.tenantId);
    const supLeft = balance.supplementary - balance.supplementarySettled;
    const lost = marked ? 0 : Math.min(balance.lostFlat, Math.max(0, supLeft));
    const forfait = balance.fniLeft + lost;
    // Plan 22, decision 1: the rent not collected of a period closed again (outside the
    // settlement), less what user1 marked `saldato` or `non-recuperabile` (answer 2).
    const rent = rentOf(close, loaded.input).get(input.tenantId)?.open ?? 0;
    const later: Line[] = [
      ...(forfait > 0
        ? [
            {
              label: `Forfait non incassato ${label}`,
              amount: cents(forfait),
              part: 'forfait' as const,
            },
          ]
        : []),
      ...(rent > 0 ? [{ label: `Canone non incassato ${label}`, amount: cents(rent) }] : []),
      ...(supLeft - lost !== 0
        ? [
            {
              label: marked
                ? `Conguaglio supplementare ${label} da saldare`
                : `Conguaglio supplementare ${label}`,
              amount: cents(supLeft - lost),
              part: 'supplementary' as const,
            },
          ]
        : []),
    ];
    const left = cents(balance.mainRemaining - balance.fniLeft);
    if (label === input.exitLabel) {
      const paid = !paymentsStillCount(close, input.tenantId, balance)
        ? 0
        : loaded.input.payments
            .filter(
              (p) =>
                p.deleted !== true &&
                p.confirmed &&
                p.kind === 'conguaglio' &&
                p.tenantId === input.tenantId &&
                inSettlement(p, close, loaded.input.periods ?? input.spans),
            )
            .reduce((sum, p) => sum + p.amount, 0);
      exit = { label, due: left, paid: cents(paid), lines: later };
      continue;
    }
    // C: the whole due until user1 marks it settled; payments do not offset it.
    if (left !== 0) lines.push({ label: `Conguaglio ${label} non saldato`, amount: left });
    lines.push(...later);
  }
  return exit === undefined ? { lines, toCheck } : { lines, toCheck, exit };
}

/**
 * The shares of `tenantId` kept from the deposit (plan 17, R300): live recoveries `da-recuperare`
 * without a period, with a date, whose tenant has no month in the settlement period of that date
 * (or there is none), once the expense is paid (an instalment with a confirmed amount match; a
 * movement or no expense always). Sorted by id; label «Recupero <id>».
 */
export function withheldRecoveries(input: {
  recoveries: readonly TenantRecovery[];
  tenantId: string;
  tenancies: readonly Tenancy[];
  periods: readonly { from: YearMonth; to: YearMonth }[];
  paidInstalments: ReadonlySet<string>;
  recoverableMovements: ReadonlySet<string>;
}): { withheld: { label: string; amount: Cents }[]; waiting: number } {
  const own = input.tenancies.filter((t) => t.deleted !== true && t.tenantId === input.tenantId);
  const candidates = [...input.recoveries]
    .filter((r) => r.deleted !== true && r.status === 'da-recuperare')
    .filter((r) => r.periodLabel === undefined && r.date !== undefined)
    .filter((r) => r.shares.some((s) => s.tenantId === input.tenantId))
    .filter((r) => r.transactionId === undefined || input.recoverableMovements.has(r.transactionId))
    .filter((r) => {
      // The one period of the date, as the settlement (`settlementPeriodOf`, R177).
      const home = settlementPeriodOf((r.date as ISODate).slice(0, 7) as YearMonth, input.periods);
      return (
        home === undefined ||
        !monthsInPeriod(isoDate(`${home.from}-01`), isoDate(`${home.to}-01`)).some((m) =>
          own.some((t) => isPresent(t, m)),
        )
      );
    })
    .sort((a, b) => compareText(a.id, b.id));
  const paid = (r: TenantRecovery) =>
    r.instalmentId === undefined || input.paidInstalments.has(r.instalmentId);
  return {
    withheld: candidates
      .filter(paid)
      .flatMap((r) =>
        r.shares
          .filter((s) => s.tenantId === input.tenantId)
          .map((s) => ({ label: `Recupero ${r.id}`, amount: s.amount })),
      ),
    waiting: candidates.filter((r) => !paid(r)).length,
  };
}

export type KeepDepositResult =
  | {
      status: 'kept';
      operationId: string;
      paymentId: string;
      /** The mark the deposit covers; `left` is a pair, never summed. Absent: nothing to mark. */
      settlement?:
        | { periodLabel: string; left: { main: Cents; supplementary: Cents } }
        | { periodLabel: string; atClosing: true };
    }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'no-deposit' | 'already-returned' | 'future-date';
    };

/**
 * #31 (E6): the deposit of `tenantId` kept whole: a `caparra` payment of 0 (`pay-trattenuta-<id>`,
 * `source` `manual`, note «Caparra trattenuta», the id with the apartment: a tenant can have a deposit
 * in two) on `on`, and the marks it covers (`transferred` 0,
 * as `depositReturnMark`; none while the exit period is open, E7), in one `deposit.keep`
 * operation: one undo takes both. The caller offers it only on a computed statement with nothing
 * owed to the tenant: the core does not check the total, because the trattenute typed in the
 * prospetto are not saved (R535 #20).
 */
export async function keepDeposit(
  store: Store,
  input: { apartmentId: string; tenantId: string; on: ISODate; today: ISODate },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<KeepDepositResult> {
  const refuse = (reason: Extract<KeepDepositResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  if (input.on > input.today) return refuse('future-date');
  const stored = (await loadAll(store, 'payment', PaymentSchema, { includeDeleted: true })).records;
  const check = depositChecks({
    tenancies: (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
      (t) => t.apartmentId === input.apartmentId,
    ),
    payments: stored,
  }).find((c) => c.tenantId === input.tenantId);
  if (check === undefined || check.paid === 0) return refuse('no-deposit');
  if (check.kept || check.returned > 0) return refuse('already-returned');
  const id = `pay-trattenuta-${input.apartmentId}-${input.tenantId}`;
  const payment = parseOrThrow(
    PaymentSchema,
    {
      id,
      v: 1,
      rev: (stored.find((p) => p.id === id)?.rev ?? 0) + 1,
      apartmentId: input.apartmentId,
      tenantId: input.tenantId,
      date: input.on,
      amount: 0,
      confirmed: true,
      kind: 'caparra',
      source: 'manual',
      note: 'Caparra trattenuta',
    },
    'payment',
  );
  const mark = await depositReturnMark(store, {
    ...input,
    transferred: cents(0),
    written: [payment],
  });
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'deposit.keep',
      apartmentId: input.apartmentId,
      summary: 'Caparra trattenuta: restituzione registrata a € 0,00.',
      changes: [
        {
          path: recordPath('payment', id),
          before: stored.find((p) => p.id === id) as unknown,
          after: payment as unknown,
        },
        ...(mark !== undefined && 'change' in mark ? [mark.change] : []),
      ],
    },
    clock,
    newId,
  );
  return {
    status: 'kept',
    operationId: operation.id,
    paymentId: id,
    ...(mark === undefined
      ? {}
      : {
          settlement:
            'atClosing' in mark ? mark : { periodLabel: mark.periodLabel, left: mark.left },
        }),
  };
}
