/**
 * «Da rivedere · Movimenti» (Figma 04), the folder side (plan 34): the automatic reconciliation
 * when Robin opens (choice of user1 of 30 November 2026), the movements still to look at with
 * Robin's proposal, and what a person confirms: a bill matched, a transfer shared over months
 * (R4, `rentParts`, plan 33), a movement excluded with its reason. Amounts in integer cents.
 */
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  BillSchema,
  InstalmentSchema,
  PaymentSchema,
  StatementSchema,
  TenancySchema,
  TenantSchema,
  confirmIncome,
  confirmMatch,
  coveredMonths,
  excludeMovement,
  expectedDebit,
  loadAll,
  proposedRentMonths,
  rentMonths,
  rentParts,
  runReconciliation,
} from '@bollette/core';
import type {
  Cents,
  ExcludeReason,
  ISODate,
  IncomeProposal,
  MatchProposal,
  RentMonth,
  Store,
  YearMonth,
} from '@bollette/core';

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
}

/** Runs every phase of the reconciliation (writes what the core decides alone). */
export async function autoReconcile(io: MovementsIo): Promise<AutoReport | 'refused'> {
  const result = await runReconciliation(io.store, io.profileId, io.clock, io.newId);
  if (result.status === 'refused') return 'refused';
  return { matched: result.match.written, paid: result.income.written };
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
    }
  | {
      kind: 'match';
      itemType: MatchProposal['itemType'];
      itemId: string;
      reason: MatchProposal['reason'];
      /** «Bolletta gas di ottobre-novembre 2026», or «Rata TARI». */
      what: string;
      expected: Cents;
    }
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

const MONTHS = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];
export const monthName = (m: string): string =>
  `${MONTHS[Number(m.slice(5, 7)) - 1] ?? m} ${m.slice(0, 4)}`;

/**
 * The movements to look at, from a dry run of the reconciliation (nothing written): the incoming
 * transfers Robin could not attribute, the debits with a bill to confirm, the pending rows a later
 * statement left out. Oldest first.
 */
export async function loadMovements(io: MovementsIo): Promise<MovementRow[] | 'refused'> {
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
  for (const p of dry.income.proposals) {
    byTx.set(p.transactionId, {
      kind: 'income',
      id: p.id,
      reason: p.reason,
      tenants: p.tenantIds.map((id) => ({
        id,
        name: tenants.find((t) => t.id === id)?.name ?? '',
      })),
      newPayer: p.step === 'chi' && p.key !== undefined,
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
        ? `Bolletta ${item.supplier} · ${monthName(item.periodStart.slice(0, 7))}`
        : 'Rata TARI';
    byTx.set(p.transactionId, {
      kind: 'match',
      itemType: p.itemType,
      itemId: p.itemId,
      reason: p.reason,
      what,
      expected: expectedDebit(item),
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
  return rows.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.transactionId < b.transactionId ? -1 : 1,
  );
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

export type ConfirmResult = { status: 'done' } | { status: 'refused'; reason: string };

/** A transfer shared over the chosen months; the payer remembered when asked. */
export async function confirmMonths(
  io: MovementsIo,
  row: MovementRow,
  input: {
    tenantId: string;
    months: readonly RentMonth[];
    chosen: readonly YearMonth[];
    rememberPayer: boolean;
  },
): Promise<ConfirmResult> {
  if (row.proposal.kind !== 'income') return { status: 'refused', reason: 'not-income' };
  const { parts, leftover } = rentParts(input.months, input.chosen, row.amount);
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
  return result.status === 'confirmed'
    ? { status: 'done' }
    : { status: 'refused', reason: result.reason };
}

/** A debit matched to its bill, for the amount debited (R2: «importo diverso»). */
export async function confirmBill(io: MovementsIo, row: MovementRow): Promise<ConfirmResult> {
  if (row.proposal.kind !== 'match') return { status: 'refused', reason: 'not-match' };
  const result = await confirmMatch(
    io.store,
    {
      parts: [
        {
          itemType: row.proposal.itemType,
          itemId: row.proposal.itemId,
          transactionId: row.transactionId,
          amount: Math.abs(row.amount) as Cents,
          part: 'amount',
        },
      ],
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  return result.status === 'confirmed'
    ? { status: 'done' }
    : { status: 'refused', reason: result.reason };
}

/** «Escludi con motivo», movement by movement; the ones refused are given back. */
export async function excludeAll(
  io: MovementsIo,
  transactionIds: readonly string[],
  reason: ExcludeReason,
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
  }
  return refused;
}
