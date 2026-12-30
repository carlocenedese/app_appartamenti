/**
 * «Da rivedere · Movimenti» (Figma 04), the folder side (plan 34): the automatic reconciliation
 * when Robin opens (choice of user1 of 30 November 2026), the movements still to look at with
 * Robin's proposal, and what a person confirms: a bill matched, a transfer shared over months
 * (R4, `rentParts`, plan 33), a movement excluded with its reason, a transfer between two accounts
 * (plan 47), an outgoing classified (plan 48) or paid to a tenant (plan 54). Amounts in integer cents.
 */
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  BillSchema,
  MovementClassSchema,
  ContractSchema,
  InstalmentSchema,
  PaymentSchema,
  StatementSchema,
  TenancySchema,
  TenantSchema,
  TransferSchema,
  confirmIncome,
  confirmMatch,
  confirmOutgoing,
  confirmTenantOutgoing,
  confirmTransfer,
  coveredMonths,
  excludeMovement,
  expectedDebit,
  firstPresenceDay,
  formatEuro,
  loadAll,
  loadRentExcesses,
  listMovements,
  readJournal,
  recordPath,
  rejectMatchProposal,
  proposedRentMonths,
  rentMonths,
  rentParts,
  resolveHeld,
  runReconciliation,
  splitSharedDebit,
  undecidedHeld,
  withContractEnds,
  writesBlocked,
} from '@bollette/core';
import type {
  Cents,
  DepositSettlement,
  ExcludeReason,
  ISODate,
  IncomeProposal,
  MatchProposal,
  OutgoingKind,
  OutgoingProposal,
  RentMonth,
  Statement,
  Store,
  TransferProposal,
  TransferPurpose,
  YearMonth,
} from '@bollette/core';
import { readOnce } from './read-cache';
import { monthName } from './view-util';
import { undoOf } from './settlement-data';
import { TEXT } from './movements-data.text';

export interface MovementsIo {
  store: Store;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** What the automatic reconciliation wrote, for the message at opening. */
export interface AutoReport {
  matched: number;
  paid: number;
  /** Transfers between accounts and outgoings recognised by themselves. */
  other: number;
}

/**
 * Runs every phase of the reconciliation (writes what the core decides alone). First a dry run
 * that reads each file once (read-cache.ts): most openings have nothing to write, and the phases
 * read the same records again and again (21 Dec 2026, trial folder: 2071 calls of the folder for
 * 338 files and folders). Only when it would write does the real run follow, reading afresh: each
 * phase writes exactly when its dry count is above zero.
 */
export async function autoReconcile(io: MovementsIo): Promise<AutoReport | 'refused'> {
  const run = (store: Store, dryRun: boolean): ReturnType<typeof runReconciliation> =>
    runReconciliation(store, io.profileId, io.clock, io.newId, { dryRun });
  const dry = await run(readOnce(io.store), true);
  if (dry.status === 'refused') return 'refused';
  const nothing =
    dry.match.written +
      dry.income.written +
      dry.transfers.written +
      dry.transfers.completed +
      dry.outgoing.written ===
    0;
  const result = nothing ? dry : await run(io.store, false);
  if (result.status === 'refused') return 'refused';
  return {
    matched: result.match.written,
    paid: result.income.written,
    // A transfer confirmed with one side that got its other movement is written by Robin too.
    other: result.transfers.written + result.transfers.completed + result.outgoing.written,
  };
}

/** The words at opening for what the reconciliation wrote alone, or nothing when it wrote nothing. */
export function reconcileMessage(report: AutoReport | 'refused'): string | undefined {
  if (report === 'refused') return TEXT.reconcileRefused;
  const { matched, paid, other } = report;
  return matched + paid + other === 0 ? undefined : TEXT.reconciled(matched, paid, other);
}

/** A tenant an outgoing may have been paid to (plan 54). */
export interface PaidTenant {
  id: string;
  name: string;
  /** The months of presence in the apartment, up to the one of the movement, newest first. */
  months: YearMonth[];
  /** The months with rent paid in excess still to give back, with how much, oldest first. */
  credits: { month: YearMonth; amount: Cents }[];
}

/** What an outgoing to a tenant is; `rimborso` is rent paid in excess (B5 c). */
export type TenantPaymentKind = 'caparra' | 'conguaglio' | 'insieme' | 'rimborso' | 'altro';

export interface TenantPaymentChoice {
  tenantId: string;
  kind: TenantPaymentKind;
  month?: YearMonth;
  /** Of `insieme`: deposit and settlement, adding up to the movement. */
  split?: { caparra: Cents; conguaglio: Cents };
  /** Why a refund of rent is above the credit. */
  note?: string;
}

/** An outgoing no phase used, to classify (plan 48); or a refund coming in (R-G19). */
export interface OutgoingRow {
  kind: 'outgoing';
  id: string;
  /** The profile of the bank says it is an F24: always confirmed, never from a rule. */
  f24: boolean;
  reason: OutgoingProposal['reason'];
  /** Only an order for the choice, never a choice made. */
  suggested?: OutgoingKind;
  /** The apartments of the group, by name: the expense may be of any of them. */
  apartments: { id: string; name: string }[];
  /** The core can save a rule for its counterparty (never for an F24: the panel knows). */
  canRemember: boolean;
  /** Its counterparty is the IBAN of a payer of a tenant: maybe a payment to that tenant. */
  toTenant: boolean;
  /** Who it may have been paid to, in the apartment of its account (never for an F24). */
  tenants: PaidTenant[];
}

export type Proposal =
  | {
      kind: 'income';
      id: string;
      reason: IncomeProposal['reason'];
      /** Who may have paid, with their names. */
      tenants: { id: string; name: string }[];
      /** «chi»: the payer is new, and can be remembered for the tenant. */
      newPayer: boolean;
      /** A new payer tied to no tenant by name or amount: no one is chosen beforehand (R490). */
      noGuess: boolean;
      /**
       * A new payer by IBAN: maybe a supplier giving money back, classified as an outgoing is
       * (`confirmOutgoing` takes this proposal, R-G19).
       */
      refund?: OutgoingRow;
    }
  | {
      kind: 'match';
      /** Confirmed, it takes away the class a person gave (plan 65). */
      replacesClass?: true;
      itemType: MatchProposal['itemType'];
      itemId: string;
      reason: MatchProposal['reason'];
      /** «Bolletta gas di ottobre-novembre 2026», or «Rata TARI». */
      what: string;
      expected: Cents;
    }
  | {
      /** A transfer between two accounts of the group, to confirm with its purpose (plan 47). */
      kind: 'transfer';
      id: string;
      reason: TransferProposal['reason'];
      /** «Appartamento · conto», never the IBAN. */
      from: string;
      to: string;
      /** The movements of the other account that may be its other side. */
      legs: { id: string; date: ISODate; description: string }[];
      /**
       * It gives its other movement to a transfer already there (plan 64): its id and day; with
       * `late-leg` it may be another transfer instead.
       */
      completes?: { id: string; date: ISODate };
      /** The purpose the pair already has, when it has one only. */
      purpose?: TransferPurpose;
      /** Two accounts of one apartment: no purpose makes it count in «Saldo tra conti». */
      sameFlat: boolean;
      /**
       * The days of the live repayments recorded by hand between the same accounts, the same way
       * and for the same amount: maybe this same money, which would then count twice.
       */
      manual: ISODate[];
    }
  | OutgoingRow
  | { kind: 'exclude'; suggested: ExcludeReason }
  | { kind: 'none' };

export interface MovementRow {
  transactionId: string;
  apartmentId: string;
  apartmentName: string;
  date: ISODate;
  amount: Cents;
  /** The bank's own words and the counterparty: on screen only, never in a log. */
  description: string;
  counterparty?: string;
  proposal: Proposal;
}

/**
 * An outgoing classified «Utenze» or «Condominio» with no bill or instalment matched (the core's
 * `missingDocument`, R-G19): it does not count in the settlement until the document comes.
 */
export interface MissingDocument {
  transactionId: string;
  apartmentName: string;
  date: ISODate;
  amount: Cents;
  /** The bank's own words: on screen only, never in a log. */
  description: string;
}

/**
 * A row of a statement the import set aside (`statement.held`), waiting for a person (audit
 * BANK-1): it looks like a stored movement, or the bank has not booked it yet.
 */
export interface SetAsideRow {
  statementId: string;
  /** The row of the file: with the statement, what the core's `resolveHeld` takes. */
  row: number;
  reason: Statement['held'][number]['reason'];
  apartmentName: string;
  date: ISODate;
  amount: Cents;
  /** The bank's own words: on screen only, never in a log. */
  description: string;
  /**
   * The stored movements it was held against (same account, day and amount, not rows of its
   * file), in the bank's words, on screen only; `excluded` when a person excluded that one, which
   * is stored but does not count. None for a row not booked yet.
   */
  twins: { description: string; excluded: boolean }[];
}

/** The movements of `loadMovementsPage`. */
export async function loadMovements(io: MovementsIo): Promise<MovementRow[] | 'refused'> {
  const page = await loadMovementsPage(io);
  return page === 'refused' ? page : page.rows;
}

/**
 * The movements to look at, from a dry run of the reconciliation (nothing written): the incoming
 * transfers Robin could not attribute, the debits with a bill to confirm, the pending rows a later
 * statement left out. Oldest first. `missing`: the outgoings without their document, from the
 * same run (plan 80), oldest first; they are not rows and need nothing here. `held` (R515): the
 * fee rows of bills of a closed period that the matching holds (the dry run), oldest first.
 * `setAside` (audit BANK-1): the rows the imports set aside, still to decide, oldest first.
 */
export async function loadMovementsPage(io: MovementsIo): Promise<
  | {
      rows: MovementRow[];
      missing: MissingDocument[];
      held: MissingDocument[];
      setAside: SetAsideRow[];
    }
  | 'refused'
> {
  const { store } = io;
  const dry = await runReconciliation(store, io.profileId, io.clock, io.newId, { dryRun: true });
  if (dry.status === 'refused') return 'refused';
  const transactions = (await loadAll(store, 'transaction', BankTransactionSchema)).records;
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const accounts = (await loadAll(store, 'account', AccountSchema)).records;
  const tenants = (await loadAll(store, 'tenant', TenantSchema)).records;
  const bills = (await loadAll(store, 'bill', BillSchema)).records;
  const instalments = (await loadAll(store, 'instalment', InstalmentSchema)).records;

  const byTx = new Map<string, Proposal>();
  const flats = apartments
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1));
  for (const p of dry.income.proposals) {
    byTx.set(p.transactionId, {
      kind: 'income',
      id: p.id,
      reason: p.reason,
      tenants: p.tenantIds.map((id) => ({
        id,
        name: tenants.find((t) => t.id === id)?.name ?? '',
      })),
      // The core never remembers a payer who pays for several tenants (`multi-tenant`).
      newPayer: p.step === 'chi' && p.key !== undefined && p.reason !== 'multi-tenant',
      noGuess: p.noGuess === true,
      // The core's own proposal of a refund on this «chi» (R-G19): `confirmOutgoing` takes it.
      ...(() => {
        // `confirmOutgoing` takes the «chi» of a new payer only.
        const refund =
          p.step === 'chi' && p.reason === 'new-payer'
            ? dry.outgoing.refunds?.find((r) => r.id === p.id)
            : undefined;
        return refund === undefined
          ? {}
          : {
              refund: {
                kind: 'outgoing' as const,
                id: refund.id,
                f24: false,
                reason: refund.reason,
                ...(refund.suggestedKind === undefined ? {} : { suggested: refund.suggestedKind }),
                apartments: flats,
                canRemember: refund.canRemember === true,
                toTenant: refund.toTenant === true,
                tenants: [],
              },
            };
      })(),
    });
  }
  for (const p of dry.match.proposals) {
    const item =
      p.itemType === 'bill'
        ? bills.find((b) => b.id === p.itemId)
        : instalments.find((i) => i.id === p.itemId);
    if (item === undefined) continue;
    const what =
      'supplier' in item
        ? TEXT.billOf(item.supplier, monthName(item.periodStart.slice(0, 7)))
        : item.kind === 'tari'
          ? TEXT.tariRate
          : TEXT.condoRate;
    byTx.set(p.transactionId, {
      kind: 'match',
      ...(p.replacesClass === undefined ? {} : { replacesClass: p.replacesClass }),
      itemType: p.itemType,
      itemId: p.itemId,
      reason: p.reason,
      what,
      // A shared notice has one debit for all its apartments (R611).
      expected:
        'shared' in item && item.shared !== undefined
          ? item.shared.groupTotal
          : expectedDebit(item),
    });
  }
  // An outgoing with a bill proposed keeps that row: one action for each row (R-G19).
  if (dry.outgoing.proposals.length > 0) {
    // As the settlement reads them: an open stay ends with the contract of its tenant.
    const stays = withContractEnds(
      (await loadAll(store, 'tenancy', TenancySchema)).records,
      (await loadAll(store, 'contract', ContractSchema)).records,
    );
    const excesses = await loadRentExcesses(store);
    const paidTenants = (apartmentId: string, until: YearMonth): PaidTenant[] =>
      tenants
        .flatMap((t): PaidTenant[] => {
          const mine = stays.filter((s) => s.tenantId === t.id && s.apartmentId === apartmentId);
          const first = firstPresenceDay(mine, t.id, apartmentId)?.slice(0, 7) as
            YearMonth | undefined;
          if (first === undefined) return [];
          // A settlement counts a payment only in a period the tenant is in.
          const present = (m: YearMonth): boolean =>
            mine.some((s) => s.from <= m && (s.to === undefined || m <= s.to));
          return [
            {
              id: t.id,
              name: t.name,
              months: monthsBack(until, first).filter(present),
              credits: excesses
                .filter((e) => e.apartmentId === apartmentId && e.tenantId === t.id && e.credit > 0)
                .map((e) => ({ month: e.month, amount: e.credit }))
                .sort((a, b) => (a.month < b.month ? -1 : 1)),
            },
          ];
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1));
    for (const p of dry.outgoing.proposals) {
      const tx = transactions.find((t) => t.id === p.transactionId);
      if (tx === undefined || byTx.has(p.transactionId)) continue;
      const payer = accounts.find((a) => a.id === tx.accountId)?.apartmentId;
      byTx.set(p.transactionId, {
        kind: 'outgoing',
        id: p.id,
        f24: p.step === 'f24',
        reason: p.reason,
        ...(p.suggestedKind === undefined ? {} : { suggested: p.suggestedKind }),
        apartments: flats,
        canRemember: p.canRemember === true,
        toTenant: p.toTenant === true,
        tenants:
          p.step === 'f24' || payer === undefined
            ? []
            : paidTenants(payer, tx.date.slice(0, 7) as YearMonth),
      });
    }
  }
  // The income never asks about a movement from an account of the group; should a debit to one
  // also be proposed for a bill, the transfer is the one shown. Its legs keep their own rows.
  const transfers =
    dry.transfers.proposals.length === 0
      ? []
      : (await loadAll(store, 'transfer', TransferSchema)).records;
  const byHand = transfers.filter((t) => t.source === 'manual' && t.purpose === 'saldo');
  const flatOf = (id: string): string | undefined => accounts.find((a) => a.id === id)?.apartmentId;
  const accountName = (id: string): string => {
    const account = accounts.find((a) => a.id === id);
    if (account === undefined) return TEXT.accountGone;
    const flat = apartments.find((a) => a.id === account.apartmentId)?.name;
    return `${flat ?? TEXT.apartmentGone} · ${account.label}`;
  };
  for (const p of dry.transfers.proposals) {
    const tx = transactions.find((t) => t.id === p.transactionId);
    if (tx === undefined) continue;
    const half = transfers.find((t) => t.id === p.completes);
    byTx.set(p.transactionId, {
      kind: 'transfer',
      id: p.id,
      reason: p.reason,
      from: accountName(p.fromAccountId),
      to: accountName(p.toAccountId),
      legs: p.legIds.map((id) => {
        const leg = transactions.find((t) => t.id === id);
        return { id, date: leg?.date ?? tx.date, description: leg?.description ?? '' };
      }),
      ...(half === undefined ? {} : { completes: { id: half.id, date: half.date } }),
      ...(p.purpose === undefined ? {} : { purpose: p.purpose }),
      sameFlat:
        flatOf(p.fromAccountId) !== undefined && flatOf(p.fromAccountId) === flatOf(p.toAccountId),
      manual: byHand
        .filter(
          (t) =>
            t.fromAccountId === p.fromAccountId &&
            t.toAccountId === p.toAccountId &&
            t.amount === Math.abs(tx.amount),
        )
        .map((t) => t.date)
        .sort(),
    });
  }
  for (const e of dry.exclusions)
    byTx.set(e.transactionId, { kind: 'exclude', suggested: e.suggestedReason });

  const rows: MovementRow[] = [];
  for (const [transactionId, proposal] of byTx) {
    const tx = transactions.find((t) => t.id === transactionId);
    if (tx === undefined) continue;
    const account = accounts.find((a) => a.id === tx.accountId);
    const apartmentId = account?.apartmentId ?? tx.apartmentId;
    rows.push({
      transactionId,
      apartmentId,
      apartmentName: apartments.find((a) => a.id === apartmentId)?.name ?? '',
      date: tx.date,
      amount: tx.amount,
      description: tx.description,
      ...(tx.counterparty?.name === undefined ? {} : { counterparty: tx.counterparty.name }),
      proposal,
    });
  }
  const byDate = (
    a: { date: ISODate; transactionId: string },
    b: { date: ISODate; transactionId: string },
  ): number =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.transactionId < b.transactionId ? -1 : 1;
  // Where each expense goes (`MovementClass.apartmentId`), not whose account paid it.
  // shortcut: an automatic class of this dry run is not written yet, so its movement falls back
  // to the account's apartment; the dry run would have to give the apartment of each class.
  const goesTo = new Map(
    dry.outgoing.missingDocument.length === 0
      ? []
      : (await loadAll(store, 'movementClass', MovementClassSchema)).records.flatMap((c) =>
          c.apartmentId === undefined ? [] : [[c.transactionId, c.apartmentId] as const],
        ),
  );
  const missing = dry.outgoing.missingDocument.flatMap((transactionId): MissingDocument[] => {
    const tx = transactions.find((t) => t.id === transactionId);
    // A movement with a row (a bill proposed: «Abbina») is said there, not twice.
    if (tx === undefined || byTx.has(transactionId)) return [];
    const apartmentId =
      goesTo.get(transactionId) ??
      accounts.find((a) => a.id === tx.accountId)?.apartmentId ??
      tx.apartmentId;
    return [
      {
        transactionId,
        apartmentName: apartments.find((a) => a.id === apartmentId)?.name ?? '',
        date: tx.date,
        amount: tx.amount,
        description: tx.description,
      },
    ];
  });
  // R515 (review N2): the fee rows held for a closed period, with why they are not counted.
  const held = (dry.match.heldFees ?? []).flatMap((transactionId): MissingDocument[] => {
    const tx = transactions.find((t) => t.id === transactionId);
    if (tx === undefined) return [];
    const apartmentId = accounts.find((a) => a.id === tx.accountId)?.apartmentId ?? tx.apartmentId;
    return [
      {
        transactionId,
        apartmentName: apartments.find((a) => a.id === apartmentId)?.name ?? '',
        date: tx.date,
        amount: tx.amount,
        description: tx.description,
      },
    ];
  });
  // Audit BANK-1: the rows of the live statements that still wait (`undecidedHeld`, the same
  // rows the dashboard counts).
  const liveIds = new Set(transactions.map((t) => t.id));
  const waiting = (await loadAll(store, 'statement', StatementSchema)).records.map(
    (s) => [s, undecidedHeld(s, liveIds)] as const,
  );
  // A movement a person excluded is stored but does not count: the row beside it says so.
  const excluded = new Set(
    waiting.every(([, undecided]) => undecided.length === 0)
      ? []
      : (await loadAll(store, 'movementClass', MovementClassSchema)).records.flatMap((c) =>
          c.excludeReason === undefined ? [] : [c.transactionId],
        ),
  );
  const setAside = waiting
    .flatMap(([s, undecided]) => {
      // As the import looked for them: the movements of the account that are no row of this file.
      const ownIds = new Set([...s.transactionIds, ...s.held.map((h) => h.transaction.id)]);
      const apartmentId = accounts.find((a) => a.id === s.accountId)?.apartmentId;
      return undecided.map(
        ({ row, reason, transaction: { date, amount, description } }): SetAsideRow => ({
          statementId: s.id,
          row,
          reason,
          apartmentName: apartments.find((a) => a.id === apartmentId)?.name ?? '',
          date,
          amount,
          description,
          twins:
            reason === 'pending'
              ? []
              : transactions
                  .filter(
                    (t) =>
                      t.accountId === s.accountId &&
                      t.date === date &&
                      t.amount === amount &&
                      !ownIds.has(t.id),
                  )
                  .map((t) => ({ description: t.description, excluded: excluded.has(t.id) })),
        }),
      );
    })
    .sort(
      (a, b) =>
        (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
        (a.statementId < b.statementId ? -1 : a.statementId > b.statementId ? 1 : 0) ||
        a.row - b.row,
    );
  return {
    rows: rows.sort(byDate),
    missing: missing.sort(byDate),
    held: held.sort(byDate),
    setAside,
  };
}

/**
 * «Tieni» (the row is a movement of its own: it is written) or «Escludi» (it is the stored one:
 * dropped) on a row set aside: the core's `resolveHeld`, refused as the command line refuses it
 * (`not-decidable`: decided meanwhile, or its statement undone). Its operation has no «Annulla»
 * in «Cronologia»: it goes with the undo of the import. A read-only folder is thrown to the screen.
 */
export async function decideSetAside(
  io: MovementsIo,
  row: Pick<SetAsideRow, 'statementId' | 'row'>,
  decision: 'keep' | 'exclude',
): Promise<ConfirmResult> {
  // `resolveHeld` has no gate of its own: a folder to look at is not written.
  if (await writesBlocked(io.store)) return { status: 'refused', reason: 'inconsistent-store' };
  try {
    await resolveHeld(
      io.store,
      row.statementId,
      row.row,
      decision,
      io.profileId,
      io.clock,
      io.newId,
    );
  } catch (error) {
    if (error instanceof RangeError) return { status: 'refused', reason: 'not-decidable' };
    throw error;
  }
  return { status: 'done' };
}

/** From `until` back to `first`, newest first; only `until` when `first` is later. */
function monthsBack(until: YearMonth, first: YearMonth): YearMonth[] {
  const out: YearMonth[] = [];
  let [year = 0, month = 0] = until.split('-').map(Number);
  for (;;) {
    const at = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}` as YearMonth;
    out.push(at);
    if (at <= first) return out;
    month -= 1;
    if (month === 0) [year, month] = [year - 1, 12];
  }
}

/** The months a transfer could pay for a tenant, and Robin's proposal (R4, plan 33). */
export async function monthsFor(
  io: MovementsIo,
  row: MovementRow,
  tenantId: string,
): Promise<{ months: RentMonth[]; proposed: YearMonth[] }> {
  const { store } = io;
  const months = rentMonths({
    tenancies: (await loadAll(store, 'tenancy', TenancySchema)).records,
    payments: (await loadAll(store, 'payment', PaymentSchema)).records,
    apartmentId: row.apartmentId,
    tenantId,
    date: row.date,
    covered: coveredMonths(
      {
        accounts: (await loadAll(store, 'account', AccountSchema)).records,
        statements: (await loadAll(store, 'statement', StatementSchema)).records,
      },
      row.apartmentId,
    ),
  });
  return { months, proposed: proposedRentMonths(months, row.amount) };
}

export type ConfirmResult =
  | {
      status: 'done';
      /** Months to look at (B17): outside the presence, or paid twice. */
      warnings?: { code: 'month-outside-presence' | 'month-already-paid'; month: YearMonth }[];
      /** A classification whose counterparty the core now remembers (it saved the rule). */
      remembered?: true;
      /** R518: the operation written, for «Annulla» in its message. */
      undo?: readonly string[];
      /** #31: the settlement the return of the deposit marked (or will mark at closing). */
      settlement?: DepositSettlement;
    }
  | { status: 'refused'; reason: string };

/** #31: what the toast says of the settlement marked together with the return of the deposit. */
export function settlementMessage(settlement: DepositSettlement): string {
  if ('atClosing' in settlement) return TEXT.settledAtClosing;
  const { main, supplementary } = settlement.left;
  if (main === 0 && supplementary === 0) return TEXT.settled(settlement.periodLabel);
  // Each part on its own: a debt on one and a credit on the other are never added up.
  return TEXT.settledInPart(
    settlement.periodLabel,
    main === 0 ? undefined : formatEuro(main),
    supplementary === 0 ? undefined : formatEuro(supplementary),
  );
}

/**
 * A transfer shared over the chosen months; the payer remembered when asked. The months are read
 * again here: a month paid since the screen was drawn is not paid twice by this confirmation.
 */
export async function confirmMonths(
  io: MovementsIo,
  row: MovementRow,
  input: { tenantId: string; chosen: readonly YearMonth[]; rememberPayer: boolean },
): Promise<ConfirmResult> {
  // Only a credit is shared over months (`rentParts` throws for anything else).
  if (row.proposal.kind !== 'income' || row.amount <= 0) {
    return { status: 'refused', reason: 'not-income' };
  }
  const { months } = await monthsFor(io, row, input.tenantId);
  const { parts, leftover } = rentParts(months, input.chosen, row.amount);
  if (leftover !== 0 || parts.length === 0) return { status: 'refused', reason: 'leftover' };
  const result = await confirmIncome(
    io.store,
    {
      proposalId: row.proposal.id,
      tenantId: input.tenantId,
      parts,
      rememberPayer: input.rememberPayer,
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status !== 'confirmed') return { status: 'refused', reason: result.reason };
  return result.warnings === undefined || result.warnings.length === 0
    ? { status: 'done', ...undoOf(result) }
    : { status: 'done', warnings: result.warnings, ...undoOf(result) };
}

/** R611: the parts of a whole debit of a shared notice, one for each apartment in Robin. */
async function noticeParts(store: Store, itemId: string, debit: Cents) {
  const all = (await loadAll(store, 'instalment', InstalmentSchema)).records;
  const shared = all.find((i) => i.id === itemId)?.shared;
  if (shared === undefined) return undefined;
  // `loadAll` sorts by id, as the core does when it splits.
  const members = all.filter((i) => i.shared?.groupId === shared.groupId);
  return splitSharedDebit(
    debit,
    members.map((i) => ({ itemId: i.id, weight: i.shared?.weight ?? shared.weight })),
    shared.outside,
  );
}

/**
 * A debit matched to its bill, for the amount debited (R2: «importo diverso»), or to every
 * instalment of a shared notice, each for its share.
 */
export async function confirmBill(io: MovementsIo, row: MovementRow): Promise<ConfirmResult> {
  if (row.proposal.kind !== 'match') return { status: 'refused', reason: 'not-match' };
  const { itemType, itemId } = row.proposal;
  const parts = (itemType === 'instalment'
    ? await noticeParts(io.store, itemId, row.amount)
    : undefined) ?? [
    // Negative for a credit note.
    { itemId, amount: -row.amount as Cents },
  ];
  const result = await confirmMatch(
    io.store,
    {
      parts: parts.map((p) => ({
        ...p,
        itemType,
        transactionId: row.transactionId,
        part: 'amount' as const,
      })),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  return result.status === 'confirmed'
    ? { status: 'done', ...undoOf(result) }
    : { status: 'refused', reason: result.reason };
}

/**
 * «Non è questa bolletta» (#39, R535): the bill proposed on the row is set aside for this movement
 * (the core keeps the pair out of every later proposal); a movement not yet classified comes back
 * as an outgoing to classify. `text` is the toast when `ok`, the reason otherwise.
 */
export async function rejectBill(
  io: MovementsIo,
  row: MovementRow,
): Promise<{ ok: boolean; text: string; undo?: readonly string[] }> {
  if (row.proposal.kind !== 'match') return { ok: false, text: TEXT.noBillProposed };
  const result = await rejectMatchProposal(
    io.store,
    {
      itemType: row.proposal.itemType,
      itemId: row.proposal.itemId,
      transactionId: row.transactionId,
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  return result.status === 'rejected'
    ? {
        ok: true,
        text: TEXT.billRejected(row.proposal.what),
        ...undoOf(result),
      }
    : {
        ok: false,
        text: result.reason === 'unknown-proposal' ? TEXT.proposalGone : TEXT.notSaved,
      };
}

/**
 * A transfer between two accounts confirmed with its purpose. The legs go as they were shown: a
 * proposal changed since is refused by the core (`unknown-proposal`). Without `otherLegId` the
 * core takes the only leg; with several the panel always sends one (a leg that names this account
 * by its IBAN would be tied by the core at the next run anyway, R-G18).
 */
export async function confirmGiro(
  io: MovementsIo,
  row: MovementRow,
  input: { purpose: TransferPurpose; otherLegId?: string; rememberPair: boolean; asNew?: true },
): Promise<ConfirmResult> {
  if (row.proposal.kind !== 'transfer') return { status: 'refused', reason: 'not-transfer' };
  const result = await confirmTransfer(
    io.store,
    {
      proposalId: row.proposal.id,
      purpose: input.purpose,
      ...(input.otherLegId === undefined ? {} : { otherLegId: input.otherLegId }),
      rememberPair: input.rememberPair,
      ...(input.asNew === true ? { asNew: true as const } : {}),
      ...(row.proposal.completes === undefined ? {} : { completes: row.proposal.completes.id }),
      legIds: row.proposal.legs.map((l) => l.id),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  // Nothing else is written here: with the pair remembered, the other transfers waiting between
  // the two accounts are written by the reconciliation at the next opening, as every automatic one.
  return result.status === 'confirmed'
    ? { status: 'done', ...undoOf(result) }
    : { status: 'refused', reason: result.reason };
}

/**
 * An outgoing classified: what it is and whose (plan 48). An F24 is always `tasse` and never
 * leaves a rule; `remembered` only when the core says it saved one.
 */
export async function confirmExpense(
  io: MovementsIo,
  row: MovementRow,
  input: { kind: OutgoingKind; apartmentId: string; rememberRule: boolean; f24: boolean },
): Promise<ConfirmResult> {
  if (row.proposal.kind !== 'outgoing') return { status: 'refused', reason: 'not-outgoing' };
  const result = await confirmOutgoing(
    io.store,
    {
      proposalId: row.proposal.id,
      kind: input.f24 ? 'tasse' : input.kind,
      apartmentId: input.apartmentId,
      rememberRule: input.rememberRule && !input.f24,
      f24: input.f24,
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status !== 'confirmed') return { status: 'refused', reason: result.reason };
  return result.ruleId === undefined
    ? { status: 'done', ...undoOf(result) }
    : { status: 'done', remembered: true, ...undoOf(result) };
}

/**
 * An outgoing paid to a tenant (plan 54, R130). `month` only where it counts (a settlement, a rent
 * refund); a deposit or another payment goes with the month of the movement, that the core counts
 * nowhere.
 */
export async function confirmTenantPayment(
  io: MovementsIo,
  row: MovementRow,
  input: TenantPaymentChoice,
): Promise<ConfirmResult> {
  if (row.proposal.kind !== 'outgoing') return { status: 'refused', reason: 'not-outgoing' };
  const result = await confirmTenantOutgoing(
    io.store,
    {
      proposalId: row.proposal.id,
      tenantId: input.tenantId,
      // With `rentRefund` or `split` the core does not use the kind.
      kind: input.kind === 'rimborso' || input.kind === 'insieme' ? 'altro' : input.kind,
      forMonth: input.month ?? (row.date.slice(0, 7) as YearMonth),
      ...(input.kind === 'rimborso' ? { rentRefund: true } : {}),
      ...(input.split === undefined ? {} : { split: input.split }),
      ...(input.note === undefined ? {} : { note: input.note }),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  return result.status === 'confirmed'
    ? {
        status: 'done',
        ...undoOf(result),
        ...(result.settlement === undefined ? {} : { settlement: result.settlement }),
      }
    : { status: 'refused', reason: result.reason };
}

/**
 * «Escludi con motivo», movement by movement; the ones refused are given back. `wrote` gets the
 * operations, oldest first, for «Annulla» in the message (R518).
 */
export async function excludeAll(
  io: MovementsIo,
  transactionIds: readonly string[],
  reason: ExcludeReason,
  wrote: string[] = [],
): Promise<string[]> {
  const refused: string[] = [];
  for (const transactionId of transactionIds) {
    const result = await excludeMovement(
      io.store,
      { transactionId, reason },
      io.profileId,
      io.clock,
      io.newId,
    );
    if (result.status !== 'excluded') refused.push(transactionId);
    else wrote.push(result.operationId);
  }
  return refused;
}

/** An excluded movement, as Cerca opens it (R518, answer 30, review I4): seen, and taken back. */
export interface ExcludedMovement {
  transactionId: string;
  /** Who paid or was paid, or the description of the bank. */
  title: string;
  date: ISODate;
  amount: Cents;
  apartment?: string;
  reason: ExcludeReason;
  /** The exclusion in the journal: «Riporta in Da rivedere» is its undo, as in Cronologia. */
  operationId?: string;
}

/** The movement `transactionId` when it is excluded; `undefined` otherwise. Reads only. */
export async function excludedMovement(
  io: Pick<MovementsIo, 'store'>,
  transactionId: string,
): Promise<ExcludedMovement | undefined> {
  const { store } = io;
  const reason = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
    (c) => c.transactionId === transactionId,
  )?.excludeReason;
  if (reason === undefined) return undefined;
  const m = (await listMovements(store)).find((x) => x.transactionId === transactionId);
  if (m === undefined) return undefined;
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === m.apartmentId,
  )?.name;
  const path = recordPath('movementClass', `mc-${transactionId}`);
  const operationId = (await readJournal(store)).operations
    .filter((o) => o.kind === 'movement.exclude' && o.changes.some((c) => c.path === path))
    .at(-1)?.id;
  return {
    transactionId,
    title: m.counterpartyName ?? m.description,
    date: m.date,
    amount: m.amount,
    ...(apartment === undefined ? {} : { apartment }),
    reason,
    ...(operationId === undefined ? {} : { operationId }),
  };
}
