/**
 * The closing of a settlement period (review of 18 Nov 2026, I2, R5): `closePeriod` writes the
 * snapshot when `canClosePeriod` allows it, `loadPeriodClosing` compares the current calculation
 * with it (`calcConguaglioSupplementare`). One `period.close` operation, undone with the
 * reconciliation undo. No amount or name in a summary.
 */
import {
  closingOf,
  flatPaymentsOf,
  isLiveClose,
  paymentsStillCount,
  periodCloseId,
  rentOf,
  snapshotOf,
  tenantBalance,
} from './closing';
import { ClosingUndoError, periodInputs } from './closed-period-guard';
import type { PeriodClosed } from './closing';
import { SettlementInputError, calcConguaglio, canClosePeriod } from './conguaglio';
import type { CloseMissing, ConguaglioResult, SettlementInputErrorCode } from './conguaglio';
import { loadExcelInput } from './excel-store';
import { rentCredits } from './income';
import { loadRentExcesses } from './income-store';
import { inSettlement } from './excel';
import type { ExcelInput } from './excel';
import { commitChange, operationsInForce, writesBlocked } from './journal';
import type { Operation } from './journal';
import { BankTransactionSchema, PaymentSchema, PeriodCloseSchema, SupplySchema } from './model';
import type { PeriodClose, Payment } from './model';
import { isoDate, monthsInPeriod } from './period';
import type { ISODate } from './period';
import { depositCovers } from './caparra';
import { depositParts } from './deposit';
import type { DepositParts } from './deposit';
import { cents } from './money';
import type { Cents } from './money';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import { weightsAt } from './valid-from';
import type { Store } from './store/store';

type Query = { apartmentId: string; periodLabel: string };
type LoadRefusal =
  'inconsistent-store' | 'unknown-apartment' | 'unknown-period' | 'ambiguous-period';

/** Plan 22: a rent of a reopened period closed again without it (decision 1 of user1). */
export type RentMissing = { tenantId: string; month: string; amount: Cents };

export type ClosePeriodResult =
  | {
      status: 'closed';
      operationId: string;
      closeId: string;
      /** The warning: rents not collected, each a row «Canone non incassato» (plan 22). */
      rentMissing?: RentMissing[];
      /**
       * B5 (d), decided by user1 on 19 Nov 2026: a warning, never a block: the open proposals of
       * rent paid in excess (`p-eccedenza-…`) whose month or a month they would cover is here.
       */
      rentExcesses?: string[];
      /** E7: tenants whose settlement the returned deposit marked in this closing. */
      depositSettled?: string[];
    }
  | { status: 'refused'; reason: LoadRefusal | 'already-closed' }
  /** R3: the December TARI notice (`month`) of an apartment of the shared notice is not debited. */
  | { status: 'refused'; reason: 'tari-december-missing'; month: string }
  | { status: 'refused'; reason: 'settlement-error'; code: SettlementInputErrorCode }
  /** What is not collected or still waiting (`canClosePeriod`). */
  | { status: 'refused'; reason: 'cannot-close'; missing: CloseMissing[] };

async function computed(
  store: Store,
  query: Query,
): Promise<
  | { status: 'ok'; input: ExcelInput; result: ConguaglioResult }
  | { status: 'refused'; reason: LoadRefusal }
  | { status: 'refused'; reason: 'settlement-error'; code: SettlementInputErrorCode }
> {
  const loaded = await loadExcelInput(store, query);
  if (loaded.status === 'refused') return loaded;
  try {
    return { status: 'ok', input: loaded.input, result: calcConguaglio(loaded.input) };
  } catch (error) {
    if (!(error instanceof SettlementInputError)) throw error;
    return { status: 'refused', reason: 'settlement-error', code: error.code };
  }
}

/** The closing record of the period, not deleted, reopened or not (F3). */
async function currentClose(store: Store, query: Query): Promise<PeriodClose | undefined> {
  const id = periodCloseId(query.apartmentId, query.periodLabel);
  return (await loadAll(store, 'periodClose', PeriodCloseSchema)).records.find((c) => c.id === id);
}

/** The live closing of the period (closed, not reopened), if any. */
async function liveClose(store: Store, query: Query): Promise<PeriodClose | undefined> {
  const close = await currentClose(store, query);
  return close !== undefined && isLiveClose(close) ? close : undefined;
}

/**
 * The Decembers whose TARI debit a closing waits for (R3, F4): the Decembers inside the period,
 * sorted. A period of several years waits for every one of them; a period without a December
 * waits for none (answers of user1, 18 Nov 2026, R339).
 */
export function tariDecembers(from: string, to: string): string[] {
  return monthsInPeriod(isoDate(`${from}-01`), isoDate(`${to}-01`)).filter((m) =>
    m.endsWith('-12'),
  );
}

/**
 * Closes the period with the snapshot of its calculation (R5) when every rent and flat charge of
 * its months is collected and no item of the period is waiting for its debit (`canClosePeriod`,
 * `cannot-close` with what is missing). Refused too: the refusals of `loadExcelInput`, an input
 * the settlement cannot compute (`settlement-error`), a period already closed. That the
 * settlement was sent to the tenants is user1's word: the command itself (question in the review
 * document).
 */
export async function closePeriod(
  store: Store,
  query: Query,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ClosePeriodResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const calc = await computed(store, query);
  if (calc.status === 'refused') return calc;
  if ((await liveClose(store, query)) !== undefined) {
    return { status: 'refused', reason: 'already-closed' };
  }
  const { input, result } = calc;
  const id = periodCloseId(query.apartmentId, query.periodLabel);
  const before = (
    await loadAll(store, 'periodClose', PeriodCloseSchema, { includeDeleted: true })
  ).records.find((c) => c.id === id);
  const reopened = before !== undefined && before.deleted !== true ? before.reopened : undefined;
  const months = monthsInPeriod(
    isoDate(`${input.period.from}-01`),
    isoDate(`${input.period.to}-01`),
  );
  const check = canClosePeriod({
    tenancies: input.tenancies,
    payments: input.payments,
    months,
    // `calcConguaglio` lists only the items that touch the period: each one holds it open.
    pending: result.pending.map((p) => ({
      itemType: p.itemType,
      itemId: p.itemId,
      months,
      ...(p.reason === undefined ? {} : { reason: p.reason }),
    })),
  });
  // H (answer of user1, 18 Nov 2026): closing a reopened period again, the flat charge counted
  // at the previous closing and no longer collected does not hold it open: it becomes the line
  // «Forfait non incassato» (`forfaitNonIncassato`). Only up to what the previous snapshot had
  // collected more than today; a period never closed keeps the refusal.
  const allowance = new Map<string, number>();
  if (reopened !== undefined && before !== undefined) {
    for (const t of before.snapshot.tenants) {
      const now = result.tenants.find((r) => r.tenantId === t.tenantId)?.forfaitIncassato ?? 0;
      allowance.set(t.tenantId, t.forfaitIncassato + (t.forfaitNonIncassato ?? 0) - now);
    }
  }
  const forfaitMissing = new Map<string, number>();
  // Plan 22, decision 1 of user1 (19 Nov 2026): a rent not collected after a reopening (a bounced
  // transfer) does not hold a reopened period open; the closing warns and shows the row
  // «Canone non incassato». Never closed: refused as before.
  const rentMissing: RentMissing[] = [];
  const missing = check.missing.filter((m) => {
    if (m.kind === 'rent' && reopened !== undefined) {
      rentMissing.push({ tenantId: m.tenantId, month: m.month, amount: m.amount });
      return false;
    }
    if (m.kind !== 'forfait') return true;
    const used = (forfaitMissing.get(m.tenantId) ?? 0) + m.amount;
    if (used > (allowance.get(m.tenantId) ?? 0)) return true;
    forfaitMissing.set(m.tenantId, used);
    return false;
  });
  if (missing.length > 0) return { status: 'refused', reason: 'cannot-close', missing };
  // R3: an apartment with a supply of the shared TARI notice closes only after the December
  // notice inside the period is debited (a real match, not assumed), so that the September share
  // of that notice does not open the period again (F4, decided by user1 on 18 Nov 2026).
  // Plan 22 (review I3): each December of the period is waited for only when the apartment is in
  // a shared supply in that December («valido dal»), so leaving before it never blocks.
  const supplies = (await loadAll(store, 'supply', SupplySchema)).records;
  const sharedIn = (december: string) =>
    supplies.some((supply) =>
      weightsAt(supply, december).some((a) => a.apartmentId === query.apartmentId),
    );
  const decembers = tariDecembers(input.period.from, input.period.to).filter(sharedIn);
  if (decembers.length > 0) {
    const debited = new Set(
      input.matches
        .filter((m) => m.itemType === 'instalment' && m.part === 'amount' && m.by !== 'assumed')
        .map((m) => m.itemId),
    );
    const missing = decembers.find(
      (december) =>
        !input.instalments.some(
          (i) =>
            i.deleted !== true && i.kind === 'tari' && i.coversTo === december && debited.has(i.id),
        ),
    );
    if (missing !== undefined) {
      return { status: 'refused', reason: 'tari-december-missing', month: missing };
    }
  }
  // F3: a closing after a reopening keeps the one before in `history`, never deleted.
  const earlier =
    before !== undefined && reopened !== undefined
      ? [
          ...(before.history ?? []),
          {
            closedAt: before.closedAt,
            engineVersion: before.engineVersion,
            snapshot: before.snapshot,
            ...(before.sentOn === undefined ? {} : { sentOn: before.sentOn }),
            ...(before.settled === undefined ? {} : { settled: before.settled }),
            ...(before.supplementarySettled === undefined
              ? {}
              : { supplementarySettled: before.supplementarySettled }),
            ...(before.flatChecked === undefined ? {} : { flatChecked: before.flatChecked }),
            ...(before.rentMarks === undefined ? {} : { rentMarks: before.rentMarks }),
            reopened,
          },
        ]
      : (before?.history ?? []);
  const closed = PeriodCloseSchema.parse({
    id,
    v: 1,
    rev: (before?.rev ?? 0) + 1,
    apartmentId: query.apartmentId,
    periodLabel: query.periodLabel,
    from: input.period.from,
    to: input.period.to,
    closedAt: clock(),
    engineVersion: result.engineVersion,
    snapshot: {
      ...snapshotOf(result),
      tenants: snapshotOf(result).tenants.map((t) => {
        const fni = forfaitMissing.get(t.tenantId);
        return fni === undefined ? t : { ...t, forfaitNonIncassato: fni };
      }),
    },
    ...(earlier.length === 0 ? {} : { history: earlier }),
    // Finding 4: what the snapshot counted, read from the folder (F5 guard).
    inputs: await periodInputs(store, {
      apartmentId: query.apartmentId,
      periodLabel: query.periodLabel,
      from: input.period.from,
      to: input.period.to,
    }),
  });
  // E7: the deposit returned while the period was open marks the settlement here, in this change.
  const { close: after, settled: depositSettled } = await withDepositMarks(
    store,
    calc,
    closed,
    isoDate(clock().slice(0, 10)),
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'period.close',
      apartmentId: query.apartmentId,
      summary: 'Periodo di conguaglio chiuso.',
      changes: [{ path: recordPath('periodClose', id), before, after }],
    },
    clock,
    newId,
  );
  const open = (await loadRentExcesses(store))
    .filter(
      (e) =>
        e.apartmentId === query.apartmentId &&
        e.targets.length > 0 &&
        [e.month, ...e.targets.map((t) => t.month)].some(
          (m) => input.period.from <= m && m <= input.period.to,
        ),
    )
    .map((e) => e.id);
  return {
    status: 'closed',
    operationId: operation.id,
    closeId: id,
    ...(rentMissing.length === 0 ? {} : { rentMissing }),
    ...(open.length === 0 ? {} : { rentExcesses: open }),
    ...(depositSettled.length === 0 ? {} : { depositSettled }),
  };
}

export type PeriodClosingResult =
  | { status: 'open' }
  | PeriodClosed
  | { status: 'refused'; reason: LoadRefusal }
  | { status: 'refused'; reason: 'settlement-error'; code: SettlementInputErrorCode };

/**
 * Whether the period is closed and, if it is, the supplementary settlement of what changed since
 * the snapshot (R5): `calcConguaglioSupplementare` of the current calculation, departures as of
 * `asOf`. Read only.
 */
export async function loadPeriodClosing(
  store: Store,
  query: Query,
  asOf: ISODate,
): Promise<PeriodClosingResult> {
  const calc = await computed(store, query);
  if (calc.status === 'refused') return calc;
  const close = await currentClose(store, query);
  if (close === undefined) return { status: 'open' };
  const credits = rentCredits(
    await loadRentExcesses(store),
    query.apartmentId,
    close.from,
    close.to,
  );
  return closingOf(close, calc.result, calc.input, asOf, credits);
}

export type MarkCloseResult =
  | { status: 'saved'; operationId: string; closeId: string }
  | { status: 'unchanged'; closeId: string }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'not-closed'
        | 'unknown-tenant'
        | 'unknown-movement'
        | 'missing-reason'
        | 'no-supplementary'
        /** Plan 22: no flat charge «da verificare» left. */
        | 'nothing-to-check'
        /** Plan 22: no rent not collected left for that outcome. */
        | 'nothing-to-mark'
        | 'invalid-input'
        /** Plan 99 (#29): the amount is not a safe integer above 0. */
        | 'invalid-amount';
    }
  /** Plan 99 (E2): more than what is left to mark (`left`, signed). */
  | { status: 'refused'; reason: 'over-remaining'; left: Cents }
  /**
   * The main settlement of this closing is already marked and a supplementary is left (`amount`,
   * positive owed by the tenant): marking the main again would settle nothing, so it is refused.
   */
  | { status: 'refused'; reason: 'use-supplementary'; amount: Cents };

/**
 * One change of the live closing of the period (F1, F3), in one operation of `kind`: `change`
 * gives the new fields, or a refusal. `not-closed` without a live closing; `unchanged` when the
 * record would stay the same.
 */
async function changeClose(
  store: Store,
  query: Query,
  kind: string,
  summary: string,
  change: (
    close: PeriodClose,
  ) => Promise<
    { fields: Record<string, unknown> } | Extract<MarkCloseResult, { status: 'refused' }>
  >,
  profileId: string,
  clock: () => string,
  newId: () => string,
  reason?: string,
): Promise<MarkCloseResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const before = await liveClose(store, query);
  if (before === undefined) return { status: 'refused', reason: 'not-closed' };
  const changed = await change(before);
  if (!('fields' in changed)) return changed;
  const parsed = PeriodCloseSchema.safeParse({ ...before, ...changed.fields });
  if (!parsed.success) return { status: 'refused', reason: 'invalid-input' };
  if (JSON.stringify(parsed.data) === JSON.stringify(before)) {
    return { status: 'unchanged', closeId: before.id };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind,
      apartmentId: query.apartmentId,
      summary,
      ...(reason === undefined ? {} : { reason }),
      changes: [{ path: recordPath('periodClose', before.id), before, after: parsed.data }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id, closeId: before.id };
}

/** F1: the settlement of the closed period was sent to the tenants on `on` (user1's word). */
export function markPeriodSent(
  store: Store,
  input: Query & { on: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<MarkCloseResult> {
  return changeClose(
    store,
    input,
    'period.send',
    'Conguaglio segnato come inviato.',
    () => Promise.resolve({ fields: { sentOn: input.on } }),
    profileId,
    clock,
    newId,
  );
}

const byTenant = (a: { tenantId: string }, b: { tenantId: string }) =>
  a.tenantId < b.tenantId ? -1 : a.tenantId > b.tenantId ? 1 : 0;

/**
 * What `tenantBalance` needs of today's calculation for one tenant: the one source of the marks
 * (`markTenantSettled`, `depositMarks`). Plan 99 (#28, E1): the rent excess moved into the closed
 * months is a credit of the supplementary, as `closingOf` counts it.
 */
export function tenantNow(
  input: ExcelInput,
  result: ConguaglioResult,
  close: PeriodClose,
  tenantId: string,
) {
  const today = result.tenants.find((t) => t.tenantId === tenantId);
  return {
    due: today?.due ?? 0,
    forfaitIncassato: today?.forfaitIncassato ?? 0,
    payments: flatPaymentsOf(input.payments, tenantId, close.from, close.to),
    excessMoved: (input.excessMoved ?? [])
      .filter((m) => m.tenantId === tenantId)
      .reduce((sum, m) => sum + m.amount, 0),
  };
}

/**
 * The one place that writes a mark into its list (pure, nothing stored): `kind` main or
 * supplementary, `list` the marks before it, `amount` what it settles (signed). A main mark is
 * either `partial` or the whole, with the flat charge collected now (`flatCollected`, fifth round:
 * the flat charge to check before user1's checks, plan 22, so they stay valid).
 */
type MarkEntry = {
  tenantId: string;
  on: string;
  transactionId?: string;
  deposit?: true;
};

function markFields(
  kind: 'main',
  list: NonNullable<PeriodClose['settled']>,
  entry: MarkEntry,
  amount: Cents,
  main: { partial: true } | { flatCollected: Cents },
): { settled: NonNullable<PeriodClose['settled']> };
function markFields(
  kind: 'supplementary',
  list: NonNullable<PeriodClose['supplementarySettled']>,
  entry: MarkEntry,
  amount: Cents,
): { supplementarySettled: NonNullable<PeriodClose['supplementarySettled']> };
function markFields(
  kind: 'main' | 'supplementary',
  list: readonly { tenantId: string }[],
  entry: MarkEntry,
  amount: Cents,
  main?: { partial: true } | { flatCollected: Cents },
) {
  const next = [...list, { ...entry, amount, ...main }].sort(byTenant);
  return kind === 'main' ? { settled: next } : { supplementarySettled: next };
}

/**
 * The one way a return of the deposit becomes marks, at the return and at the closing (E7): the
 * conguaglio payments of the tenant in the settlement (`written`: those written with the return,
 * I2) are what is already paid (D4), then `depositMarks`.
 */
function marksOfReturn(
  calc: { input: ExcelInput; result: ConguaglioResult },
  close: PeriodClose,
  tenantId: string,
  input: { parts: DepositParts; on: ISODate; written: readonly Payment[] },
) {
  const paid = [...calc.input.payments, ...input.written]
    .filter(
      (p) =>
        p.deleted !== true &&
        p.confirmed &&
        p.kind === 'conguaglio' &&
        p.tenantId === tenantId &&
        inSettlement(p, close, calc.input.periods ?? [close]),
    )
    .reduce((sum, p) => sum + p.amount, 0);
  return depositMarks(close, tenantId, {
    now: tenantNow(calc.input, calc.result, close, tenantId),
    paid: cents(paid),
    parts: input.parts,
    on: input.on,
  });
}

/**
 * E7: the closing `after` of the period with the marks the returned deposit writes, for every
 * tenant whose exit is in this period and who got a return (a transfer, or «Caparra trattenuta»).
 * The date of the mark is that of the latest return payment. A statement that cannot be computed
 * marks nothing: the closing goes on.
 */
async function withDepositMarks(
  store: Store,
  calc: { input: ExcelInput; result: ConguaglioResult },
  after: PeriodClose,
  today: ISODate,
): Promise<{ close: PeriodClose; settled: string[] }> {
  const payments = (await loadAll(store, 'payment', PaymentSchema)).records;
  let close = after;
  const settled: string[] = [];
  for (const { tenantId } of after.snapshot.tenants) {
    const returns = payments.filter(
      (p) =>
        p.apartmentId === after.apartmentId &&
        p.tenantId === tenantId &&
        p.kind === 'caparra' &&
        p.confirmed &&
        p.amount <= 0,
    );
    const on = returns
      .map((p) => p.date)
      .sort()
      .at(-1);
    // Most closings have no return: the statement is computed only for who has one.
    if (on === undefined) continue;
    const parts = await depositParts(
      store,
      { apartmentId: after.apartmentId, tenantId, today },
      close,
    );
    if (parts === undefined || parts.exit.label !== after.periodLabel) continue;
    if (parts.transferred === 0 && !parts.kept) continue;
    const marks = marksOfReturn(calc, close, tenantId, { parts, on, written: [] });
    const next = PeriodCloseSchema.safeParse({ ...close, ...marks?.fields });
    if (marks === undefined || !next.success) continue;
    close = next.data;
    settled.push(tenantId);
  }
  return { close, settled };
}

/**
 * Refuses (`ClosingUndoError` `deposit-marked`) the undo of a deposit return whose cover a later
 * closing marked (E7): the closing, not the return, wrote that mark. The undo of the closing
 * itself, or of a return whose mark is in its own operation, passes. Called by `undoOperation`.
 */
export function refuseDepositUndo(
  toUndo: readonly Operation[],
  journal: readonly Operation[],
): void {
  const returns = toUndo.filter((o) => o.kind === 'outgoing.tenant' || o.kind === 'deposit.keep');
  if (returns.length === 0) return;
  const going = new Set(toUndo.map((o) => o.id));
  const inForce = new Set(operationsInForce(journal).map((o) => o.id));
  // Only a closing written after the return can have marked from it.
  const closingsAfter = (returned: Operation) =>
    journal
      .slice(journal.findIndex((o) => o.id === returned.id) + 1)
      .filter((o) => o.kind === 'period.close' && inForce.has(o.id) && !going.has(o.id));
  const marked = (c: PeriodClose | undefined, tenantId: string) =>
    [c, ...(c?.history ?? [])].some((x) =>
      [...(x?.settled ?? []), ...(x?.supplementarySettled ?? [])].some(
        (e) => e.tenantId === tenantId && e.deposit === true,
      ),
    );
  for (const operation of returns) {
    for (const change of operation.changes) {
      const payment = PaymentSchema.safeParse(change.after);
      if (!payment.success || payment.data.kind !== 'caparra' || payment.data.amount > 0) continue;
      for (const closing of closingsAfter(operation)) {
        const c = closing.changes[0];
        const after = PeriodCloseSchema.safeParse(c?.after);
        if (!after.success || after.data.apartmentId !== payment.data.apartmentId) continue;
        const before = PeriodCloseSchema.safeParse(c?.before);
        const tenantId = payment.data.tenantId;
        if (
          marked(after.data, tenantId) &&
          !marked(before.success ? before.data : undefined, tenantId)
        ) {
          throw new ClosingUndoError(
            'deposit-marked',
            after.data.apartmentId,
            after.data.periodLabel,
          );
        }
      }
    }
  }
}

/**
 * #31 (E5, E8): the change of the exit closing that a first return of the deposit writes, to go
 * in the SAME operation as the return so that one undo takes both. `transferred` is the money
 * of this return, `extraPaid` a conguaglio payment written with it (a `split`, D4). `undefined`
 * when nothing is to mark (statement refused, a return or a retention before, a mark already
 * there, or nothing owed); `atClosing`: the exit period is not closed, so no mark is written here
 * (E7, Task 7 writes it when the period closes).
 */
export async function depositReturnMark(
  store: Store,
  input: {
    apartmentId: string;
    tenantId: string;
    today: ISODate;
    on: ISODate;
    transferred: Cents;
    /** The payments written with the return: the conguaglio ones count like the stored ones (I2). */
    written?: readonly Payment[];
  },
): Promise<
  | {
      change: { path: string; before: PeriodClose; after: PeriodClose };
      periodLabel: string;
      left: { main: Cents; supplementary: Cents };
    }
  | { atClosing: true; periodLabel: string }
  | undefined
> {
  const parts = await depositParts(store, input);
  if (parts === undefined || parts.transferred !== 0 || parts.kept) return undefined;
  const query = { apartmentId: input.apartmentId, periodLabel: parts.exit.label };
  const close = await liveClose(store, query);
  if (close === undefined) return { atClosing: true, periodLabel: query.periodLabel };
  const calc = await computed(store, query);
  if (calc.status === 'refused') return undefined;
  const marks = marksOfReturn(calc, close, input.tenantId, {
    parts: { ...parts, transferred: input.transferred },
    on: input.on,
    written: input.written ?? [],
  });
  if (marks === undefined) return undefined;
  const after = PeriodCloseSchema.safeParse({ ...close, ...marks.fields });
  if (!after.success) return undefined;
  return {
    change: { path: recordPath('periodClose', close.id), before: close, after: after.data },
    periodLabel: query.periodLabel,
    left: marks.left,
  };
}

/**
 * F1: user1 marks the settlement of `tenantId` as settled on `on`, with the bank movement that
 * paid it if he gives one. Never set by the app on its own. Refused: a tenant who is not in the
 * snapshot (`unknown-tenant`), a movement that is not a live one (`unknown-movement`).
 */
export function markTenantSettled(
  store: Store,
  input: Query & {
    tenantId: string;
    on: string;
    transactionId?: string;
    /** D: the supplementary settlement of the tenant, as it is today, instead of the closing's. */
    supplementary?: boolean;
    /** #29: what was received or given back, positive; absent: all that is left. */
    amount?: Cents;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<MarkCloseResult> {
  return changeClose(
    store,
    input,
    'period.settle',
    input.supplementary === true
      ? 'Conguaglio supplementare di un inquilino segnato come saldato.'
      : 'Conguaglio di un inquilino segnato come saldato.',
    async (close) => {
      if (!close.snapshot.tenants.some((t) => t.tenantId === input.tenantId)) {
        return { status: 'refused', reason: 'unknown-tenant' } as const;
      }
      if (
        input.transactionId !== undefined &&
        !(await loadAll(store, 'transaction', BankTransactionSchema)).records.some(
          (t) => t.id === input.transactionId,
        )
      ) {
        return { status: 'refused', reason: 'unknown-movement' } as const;
      }
      const entry = {
        tenantId: input.tenantId,
        on: input.on,
        ...(input.transactionId === undefined ? {} : { transactionId: input.transactionId }),
      };
      // Fifth round: the mark stores what it declares settled (`amount`) and, for the main, the
      // flat charge collected now (`flatCollected`), from the one computation (`tenantBalance`).
      const calc = await computed(store, input);
      if (calc.status === 'refused') return { status: 'refused', reason: 'invalid-input' } as const;
      const now = tenantNow(calc.input, calc.result, close, input.tenantId);
      // Flat charge «da verificare» never blocks a mark (final review) and no mark changes it: the
      // supplementary already leaves the extra out, and a main mark keeps the flat charge of the
      // last main mark, so the extra stays to check, never credited nor folded in.
      const ledger = tenantBalance(close, input.tenantId, now);
      // Plan 99 (#29, E2): a partial amount, positive; more than what is left is refused.
      const asked = input.amount;
      if (asked !== undefined && !(Number.isSafeInteger(asked) && asked > 0)) {
        return { status: 'refused', reason: 'invalid-amount' } as const;
      }
      /** What a mark of `asked` settles out of `left` (signed); `partial` when it is not all. */
      const part = (left: number) =>
        asked === undefined || asked === Math.abs(left)
          ? { amount: left, partial: false }
          : { amount: Math.sign(left) * asked, partial: true };
      if (input.supplementary === true) {
        const left = ledger.supplementary - ledger.supplementarySettled;
        if (left === 0) return { status: 'refused', reason: 'no-supplementary' } as const;
        if (asked !== undefined && asked > Math.abs(left)) {
          return { status: 'refused', reason: 'over-remaining', left: cents(left) } as const;
        }
        // Each mark adds what it settled (never `partial`: the supplementary decides no state).
        return {
          fields: markFields(
            'supplementary',
            close.supplementarySettled ?? [],
            entry,
            cents(part(left).amount),
          ),
        };
      }
      const mine = (close.settled ?? []).filter((s) => s.tenantId === input.tenantId);
      const again = mine.find((s) => s.partial !== true);
      const keep = (close.settled ?? []).filter((s) => s !== again);
      // Marked again with something left of the supplementary: the owner would believe he settled
      // it, but this mark changes no amount (final review): refused, pointing at --supplementare.
      const supLeft = ledger.supplementary - ledger.supplementarySettled;
      const complete = again?.amount !== undefined && again.flatCollected !== undefined;
      if (complete && supLeft !== 0) {
        return { status: 'refused', reason: 'use-supplementary', amount: cents(supLeft) } as const;
      }
      if (complete && asked !== undefined) {
        return { status: 'refused', reason: 'over-remaining', left: cents(0) } as const;
      }
      if (complete) {
        // Marked again on this closing: the date and movement change, never what it declared.
        return {
          fields: markFields('main', keep, entry, again.amount as Cents, {
            flatCollected: again.flatCollected as Cents,
          }),
        };
      }
      // A mark of the fifth round's first commits (no amount) is declared again from the snapshot.
      const left =
        again === undefined
          ? ledger.mainRemaining
          : tenantBalance({ ...close, settled: keep }, input.tenantId, now).mainRemaining;
      if (asked !== undefined && (left === 0 || asked > Math.abs(left))) {
        return { status: 'refused', reason: 'over-remaining', left: cents(left) } as const;
      }
      const { amount, partial } = part(left);
      return {
        fields: markFields(
          'main',
          again === undefined ? (close.settled ?? []) : keep,
          entry,
          cents(amount),
          partial
            ? { partial: true }
            : { flatCollected: cents(now.forfaitIncassato - ledger.toCheck - ledger.flatCleared) },
        ),
      };
    },
    profileId,
    clock,
    newId,
  );
}

/**
 * #31 (E5, E8, D1 to D5 = A, D3 = B): the marks the return of the deposit writes on the exit
 * closing for `tenantId`, each `deposit: true`: the main first, then the supplementary. `now` is
 * `tenantNow` of today's calculation, so the ledger and the flat charge are the ones
 * `markTenantSettled` uses. `paid` are the conguaglio payments of the period, counted as already
 * paid under the rule of the statement (`paymentsStillCount`, D4). A part the deposit covers is
 * marked whole (0 included, M1: a main with nothing left still gets its mark), else the main gets
 * a partial mark of what is covered plus those payments. When the main and the supplementary have
 * opposite signs they net, as the statement does (R535): the kept money covers the net first (E5),
 * the credit part is marked whole and the debt part by what is covered plus that credit. A net
 * credit is paid by the transfer (E8, never more, D2): the debt part is marked whole, the credit
 * part by what was paid plus that debt. A credit uses up the money transferred (D2). `left` is what
 * stays to mark, per part (signed). `undefined`: nothing to mark, or a deposit mark already on the
 * period (history included). Pure; writes nothing.
 */
export function depositMarks(
  close: PeriodClose,
  tenantId: string,
  input: {
    now: ReturnType<typeof tenantNow>;
    paid: Cents;
    parts: DepositParts;
    on: ISODate;
  },
):
  | {
      fields: Pick<PeriodClose, 'settled' | 'supplementarySettled'>;
      left: { main: Cents; supplementary: Cents };
    }
  | undefined {
  const { parts } = input;
  const own = (e: { tenantId: string; deposit?: true }) =>
    e.tenantId === tenantId && e.deposit === true;
  if (
    [close, ...(close.history ?? [])].some(
      (c) => (c.settled ?? []).some(own) || (c.supplementarySettled ?? []).some(own),
    )
  ) {
    return undefined;
  }
  const ledger = tenantBalance(close, tenantId, input.now);
  const flatCollected = cents(input.now.forfaitIncassato - ledger.toCheck - ledger.flatCleared);
  const entry = { tenantId, on: input.on, deposit: true as const };
  const covers = (pool: number, owed: number) =>
    depositCovers({
      pool: cents(pool),
      others: parts.others,
      transferred: parts.transferred,
      owed: cents(owed),
    });
  // E2: a mark never goes beyond what remains in all (main and supplementary, as the statement
  // nets them): a payment past that stays a payment (M6).
  const total = ledger.mainRemaining + (ledger.supplementary - ledger.supplementarySettled);
  const paid = paymentsStillCount(close, tenantId, ledger)
    ? total < 0
      ? Math.max(input.paid, total)
      : Math.min(input.paid, total)
    : 0;
  const mainOpen = ledger.status !== 'saldato';
  const mainOwed = mainOpen ? ledger.mainRemaining - paid : 0;
  const supLeft = ledger.supplementary - ledger.supplementarySettled;
  const net = mainOwed + supLeft;
  const mixed = mainOwed * supLeft < 0;
  // What the main mark declares (`partial` or whole) and what the supplementary mark adds.
  let main: { amount: number; partial: boolean } | undefined;
  let sup: number;
  if (mixed) {
    // The statement nets the credit of one part against the debt of the other. The kept money
    // covers a net debt (E5); a net credit is paid by the transfer, never more (D2, E8). The part
    // that offsets is marked whole; the other by what is covered plus what offset it.
    const covered = covers(parts.pool, net);
    const full = covered === net;
    const debtMain = mainOwed > 0;
    const mainWhole = full || (debtMain ? net <= 0 : net > 0);
    const supWhole = full || (debtMain ? net > 0 : net <= 0);
    main = mainWhole
      ? { amount: ledger.mainRemaining, partial: false }
      : { amount: covered - supLeft + paid, partial: true };
    sup = supWhole ? supLeft : covered - mainOwed;
  } else {
    let pool: number = parts.pool;
    if (mainOpen) {
      const covered = covers(pool, mainOwed);
      if (covered === mainOwed) main = { amount: ledger.mainRemaining, partial: false };
      else if (covered !== 0) main = { amount: covered + paid, partial: true };
      pool -= covered;
    }
    sup = supLeft === 0 ? 0 : covers(pool, supLeft);
  }
  const fields = {
    ...(main === undefined
      ? {}
      : markFields(
          'main',
          close.settled ?? [],
          entry,
          cents(main.amount),
          main.partial ? { partial: true } : { flatCollected },
        )),
    ...(sup === 0
      ? {}
      : markFields('supplementary', close.supplementarySettled ?? [], entry, cents(sup))),
  };
  if (main === undefined && sup === 0) return undefined;
  return {
    fields,
    left: {
      main: cents(mainOpen ? ledger.mainRemaining - (main?.amount ?? 0) : 0),
      supplementary: cents(supLeft - sup),
    },
  };
}

/**
 * Plan 22 (decision 3 of user1, 19 Nov 2026): user1 checked the flat charge «da verificare» of
 * `tenantId` on `on`, with its outcome, in one `period.flat-check` (undone with the reconciliation
 * undo). Every outcome takes the amount (all that is to check now) out of what is to check;
 * `rimborso` (refunded on `on`) and `stessi-soldi` leave what is owed and withheld as it is,
 * `credito` puts it in the supplementary settlement as a credit of the tenant (answers 5, 6). The
 * check is tied to the tenant's flat-charge payments of the period (answer 7): if one of them goes
 * or changes, the amount is to check again. The payment can still be corrected by hand. Refused:
 * `not-closed`, `unknown-tenant`, `unknown-movement`, `nothing-to-check`.
 */
export function markFlatChecked(
  store: Store,
  input: Query & {
    tenantId: string;
    on: string;
    outcome: 'rimborso' | 'credito' | 'stessi-soldi';
    transactionId?: string;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<MarkCloseResult> {
  return changeClose(
    store,
    input,
    'period.flat-check',
    'Forfait da verificare di un inquilino verificato.',
    async (close) => {
      if (!close.snapshot.tenants.some((t) => t.tenantId === input.tenantId)) {
        return { status: 'refused', reason: 'unknown-tenant' } as const;
      }
      if (
        input.transactionId !== undefined &&
        !(await loadAll(store, 'transaction', BankTransactionSchema)).records.some(
          (t) => t.id === input.transactionId,
        )
      ) {
        return { status: 'refused', reason: 'unknown-movement' } as const;
      }
      const calc = await computed(store, input);
      if (calc.status === 'refused') return { status: 'refused', reason: 'invalid-input' } as const;
      const today = calc.result.tenants.find((t) => t.tenantId === input.tenantId);
      const payments = flatPaymentsOf(calc.input.payments, input.tenantId, close.from, close.to);
      const ledger = tenantBalance(close, input.tenantId, {
        due: today?.due ?? 0,
        forfaitIncassato: today?.forfaitIncassato ?? 0,
        payments,
      });
      const amount = ledger.toCheck;
      if (amount <= 0) return { status: 'refused', reason: 'nothing-to-check' } as const;
      return {
        fields: {
          flatChecked: [
            ...(close.flatChecked ?? []),
            {
              tenantId: input.tenantId,
              on: input.on,
              outcome: input.outcome,
              amount: cents(amount),
              ...(input.transactionId === undefined ? {} : { transactionId: input.transactionId }),
              // Answer 7: tied to the payments it was made on.
              payments,
            },
          ],
        },
      };
    },
    profileId,
    clock,
    newId,
  );
}

/**
 * Plan 22 (answer 2 of user1, 19 Nov 2026): user1 marks the rent not collected of `tenantId` on the
 * live closing, in one `period.rent-mark` (undone with the reconciliation undo), recording what is
 * open now month by month. `richiesto`: asked from the tenant, nothing else changes. `saldato`:
 * paid outside the payments recorded, no longer open, withheld or asked. `non-recuperabile`: left
 * with the owner (R5), no longer open, withheld or asked. Refused: `not-closed`, `unknown-tenant`,
 * `unknown-movement`, `nothing-to-mark` (nothing open, or for `richiesto` all of it already asked).
 */
export function markRentMissing(
  store: Store,
  input: Query & {
    tenantId: string;
    on: string;
    outcome: 'richiesto' | 'saldato' | 'non-recuperabile';
    transactionId?: string;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<MarkCloseResult> {
  return changeClose(
    store,
    input,
    'period.rent-mark',
    'Canone non incassato di un inquilino segnato.',
    async (close) => {
      if (!close.snapshot.tenants.some((t) => t.tenantId === input.tenantId)) {
        return { status: 'refused', reason: 'unknown-tenant' } as const;
      }
      if (
        input.transactionId !== undefined &&
        !(await loadAll(store, 'transaction', BankTransactionSchema)).records.some(
          (t) => t.id === input.transactionId,
        )
      ) {
        return { status: 'refused', reason: 'unknown-movement' } as const;
      }
      const calc = await computed(store, input);
      if (calc.status === 'refused') return { status: 'refused', reason: 'invalid-input' } as const;
      const rent = rentOf(close, calc.input).get(input.tenantId);
      if (
        rent === undefined ||
        rent.open === 0 ||
        (input.outcome === 'richiesto' && rent.asked === rent.open)
      ) {
        return { status: 'refused', reason: 'nothing-to-mark' } as const;
      }
      return {
        fields: {
          rentMarks: [
            ...(close.rentMarks ?? []),
            {
              tenantId: input.tenantId,
              on: input.on,
              outcome: input.outcome,
              months: rent.months,
              ...(input.transactionId === undefined ? {} : { transactionId: input.transactionId }),
            },
          ],
        },
      };
    },
    profileId,
    clock,
    newId,
  );
}

/**
 * F3: reopens the closed period on `on` for `reason` (not empty). The snapshot stays, with the
 * marks of F1, and a later `closePeriod` moves it into `history`: nothing is deleted. Until then
 * the period is open (`loadPeriodClosing` says `reopened`, compared with that snapshot).
 */
export function reopenPeriod(
  store: Store,
  input: Query & { on: string; reason: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<MarkCloseResult> {
  const reason = input.reason.trim();
  return changeClose(
    store,
    input,
    'period.reopen',
    'Periodo di conguaglio riaperto.',
    () =>
      Promise.resolve(
        reason === ''
          ? ({ status: 'refused', reason: 'missing-reason' } as const)
          : { fields: { reopened: { on: input.on, reason } } },
      ),
    profileId,
    clock,
    newId,
    reason,
  );
}

/** R554: `change` makes the closing `back` live under another label, same months and snapshot. */
function renamedTo(back: PeriodClose, change: { path: string; after?: unknown }): boolean {
  const other = PeriodCloseSchema.safeParse(change.after);
  return (
    other.success &&
    isLiveClose(other.data) &&
    other.data.id !== back.id &&
    other.data.apartmentId === back.apartmentId &&
    other.data.from === back.from &&
    other.data.to === back.to &&
    JSON.stringify(other.data.snapshot) === JSON.stringify(back.snapshot)
  );
}

/**
 * Finding 9: an undo that would close a period without a new snapshot is refused in the core,
 * whoever calls `undoOperation`: undoing a closing (`closing-changed`) or a reopening
 * (`reopen-changed`) after the costs or the data of the period changed, or when the settlement
 * cannot be computed now (`closing-unknown`). Called by `undoOperation` before it writes.
 */
export async function refuseClosingUndo(
  store: Store,
  toUndo: readonly {
    kind: string;
    changes: readonly { path: string; before?: unknown; after?: unknown }[];
  }[],
  asOf: ISODate,
): Promise<void> {
  for (const operation of toUndo) {
    // Finding 4 (third review): any undo that puts back a live closing (the undo of an undo of a
    // closing, at any depth) is checked against that closing's snapshot.
    for (const change of operation.changes) {
      if (!change.path.startsWith('_app/dati/periodClose/')) continue;
      const back = PeriodCloseSchema.safeParse(change.before);
      if (!back.success || !isLiveClose(back.data)) continue;
      // Already closed now (the undo of a mark, sent or settled): nothing closes again.
      const now = PeriodCloseSchema.safeParse(await store.readJson(change.path));
      if (now.success && isLiveClose(now.data)) continue;
      // R554: the undo of a rename gives back the label of a closing live now under the other,
      // same months and snapshot; its label does not exist yet before the undo.
      if (operation.changes.some((c) => renamedTo(back.data, c))) continue;
      const query = { apartmentId: back.data.apartmentId, periodLabel: back.data.periodLabel };
      const calc = await computed(store, query);
      if (calc.status === 'refused') {
        throw new ClosingUndoError('closing-unknown', query.apartmentId, query.periodLabel);
      }
      const since = closingOf(back.data, calc.result, calc.input, asOf);
      if (since.changed || since.dataChanged) {
        // Fourth round, C: the period is reopened now (whatever the operation): its message.
        throw new ClosingUndoError(
          operation.kind === 'period.reopen' || (now.success && now.data.reopened !== undefined)
            ? 'reopen-changed'
            : 'closing-changed',
          query.apartmentId,
          query.periodLabel,
        );
      }
    }
    if (operation.kind !== 'period.close' && operation.kind !== 'period.reopen') continue;
    const parsed = PeriodCloseSchema.safeParse(operation.changes[0]?.after);
    if (!parsed.success || parsed.data.deleted === true) continue;
    const query = { apartmentId: parsed.data.apartmentId, periodLabel: parsed.data.periodLabel };
    const closing = await loadPeriodClosing(store, query, asOf);
    if (closing.status === 'refused') {
      throw new ClosingUndoError('closing-unknown', query.apartmentId, query.periodLabel);
    }
    if (closing.status !== 'open' && (closing.changed || closing.dataChanged)) {
      throw new ClosingUndoError(
        operation.kind === 'period.reopen' ? 'reopen-changed' : 'closing-changed',
        query.apartmentId,
        query.periodLabel,
      );
    }
  }
}
