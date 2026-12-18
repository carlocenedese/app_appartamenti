/**
 * «Saldo tra conti» (Figma 16, plan 46; spec §24): for each pair of apartments who owes whom, as
 * the core computes it (`loadAccountBalances`), with the words the screen writes for each item.
 * Nothing is summed or filtered here: an item only takes the sign of who owes in its pair. The
 * one write is a repayment recorded by hand (`recordManualTransfer`).
 */
import {
  AccountSchema,
  ApartmentSchema,
  BillSchema,
  ImuYearSchema,
  InstalmentSchema,
  MovementClassSchema,
  TransferSchema,
  UnreadableRecordsError,
  billPdf,
  loadAccountBalances,
  lastEven,
  loadAll,
  recordManualTransfer,
  waitingItems,
} from '@bollette/core';
import type {
  Account,
  AccountBalances,
  BalanceItem,
  Bill,
  Cents,
  ISODate,
  ImuYear,
  Instalment,
  ManualTransferResult,
  MovementClass,
  Store,
  Transfer,
} from '@bollette/core';
import { AGAIN } from './payables-data';
import type { FiledDocument } from './open-file';
import { undoOf } from './settlement-data';
import type { ActionOutcome } from './settlement-data';

export interface BalanceLine {
  date: ISODate;
  title: string;
  note?: string;
  /** What the debtor of the card owes for it; negative when it goes the other way. */
  amount: Cents;
  /** Plan 79: the PDF Robin filed for a bill; other items have no filed document. */
  document?: FiledDocument;
}

export interface BalanceCard {
  creditorId: string;
  debtorId: string;
  /** The names; at zero nobody owes, and the two are in the order of their names. */
  creditor: string;
  debtor: string;
  amount: Cents;
  /** Every item is an expense the creditor's account paid for the debtor (never so at zero). */
  oneWay: boolean;
  /**
   * Every item of the pair, newest first: they add up to `amount`. At zero the sign is the one
   * of the core's pair, whatever the order of the names: the screen lists none then.
   */
  lines: BalanceLine[];
  /** #47: the last «pareggio» (D3); the screen lists the lines dated after it. */
  evenOn?: ISODate;
  /** What the items up to `evenOn` leave (always 0 with D3). */
  carried?: Cents;
  /** The latest transfer between the two («ultimo giroconto»). */
  last?: { amount: Cents; date: ISODate; manual: boolean };
}

/** An account a repayment can go from or to: of an apartment in the group. */
export interface BalanceAccount {
  id: string;
  apartmentId: string;
  /** «Appartamento · conto»: never the IBAN nor the holder. */
  name: string;
}

export interface BalancesView {
  cards: BalanceCard[];
  accounts: BalanceAccount[];
  /** What the core keeps out of the balance until it is cleared (F24 to split, items to verify). */
  pending: number;
}

export type BalancesData =
  ({ status: 'loaded' } & BalancesView) | { status: 'unreachable' | 'unreadable' | 'inconsistent' };

export interface BalancesInput {
  balances: AccountBalances;
  /** Deleted ones too: money may still be owed to or by an apartment that left the group. */
  apartments: readonly { id: string; name: string; deleted?: boolean }[];
  accounts: readonly Account[];
  instalments: readonly Instalment[];
  bills: readonly Bill[];
  transfers: readonly Transfer[];
  classes: readonly MovementClass[];
  imuYears: readonly ImuYear[];
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'it');

/** The cards of the screen, the accounts of its panel and the count of what is to clear. */
export function balancesView(input: BalancesInput): BalancesView {
  const nameOf = new Map(input.apartments.map((a) => [a.id, a.name]));
  const name = (id: string): string => nameOf.get(id) ?? 'Appartamento non più nel gruppo';
  const instalmentOf = new Map(input.instalments.map((i) => [i.id, i]));
  const billOf = new Map(input.bills.map((b) => [b.id, b]));
  const transferOf = new Map(input.transfers.map((t) => [t.id, t]));
  const classOf = new Map(input.classes.map((c) => [c.transactionId, c]));
  const apartmentOf = new Map(input.apartments.map((a) => [a.id, a]));

  /** Where the PDF of a bill was filed (`billFileMove`), when its apartment is known. */
  const documentOf = (item: BalanceItem): FiledDocument | undefined => {
    const bill = item.kind === 'bolletta' ? billOf.get(item.refId) : undefined;
    const apartment = bill === undefined ? undefined : apartmentOf.get(bill.apartmentId);
    if (bill === undefined || apartment === undefined) return undefined;
    // Plan 87: a bill without a PDF has nothing to open.
    const pdf = billPdf(apartment, bill);
    return pdf === undefined ? undefined : { path: pdf.filed, fileHash: pdf.fileHash };
  };

  /** The words of the other screens («Bollette», «Scadenze»); a record gone leaves its kind. */
  const titleOf = (item: BalanceItem): [title: string, share?: boolean] => {
    if (item.kind === 'rata') {
      const i = instalmentOf.get(item.refId);
      if (i === undefined) return ['Rata'];
      const what = i.kind === 'tari' ? 'TARI · avviso' : 'Condominio · rata';
      return [
        `${what} ${String(i.rateIndex)}/${String(i.rateCount)} ${i.esercizio}`,
        i.shared !== undefined,
      ];
    }
    if (item.kind === 'bolletta') {
      const b = billOf.get(item.refId);
      if (b === undefined) return ['Bolletta'];
      return [b.number === undefined ? b.supplier : `${b.supplier} · N. ${b.number}`];
    }
    if (item.kind === 'imu') {
      const imu = classOf.get(item.refId)?.imu;
      if (imu === undefined) return ['IMU', true];
      const count = input.imuYears.find((y) => y.f24Group === imu.f24Group && y.year === imu.year)
        ?.rates.length;
      const rate =
        count === undefined ? String(imu.rateIndex) : `${String(imu.rateIndex)}/${String(count)}`;
      return [`IMU · rata ${rate} ${imu.year}`, true];
    }
    if (item.kind === 'giroconto') {
      return [
        transferOf.get(item.refId)?.source === 'manual'
          ? 'Restituzione registrata a mano'
          : 'Giroconto',
      ];
    }
    // The core gives a refund as an outgoing below zero: it lowers what is owed.
    if (item.kind === 'uscita' && item.amount < 0) return ['Rimborso ricevuto sul conto'];
    if (item.kind === 'f24' && classOf.get(item.refId)?.imu !== undefined) {
      return ['F24 · parte non IMU', true];
    }
    return [
      { commissione: 'Commissione bancaria', uscita: 'Spesa pagata dal conto', f24: 'F24' }[
        item.kind
      ],
    ];
  };

  const cards = input.balances.pairs.map((pair): BalanceCard => {
    const [creditorId, debtorId] = [pair.creditorApartmentId, pair.debtorApartmentId];
    // At zero the core puts first the smaller id: the screen writes the names in their order.
    const swap = pair.amount === 0 && byName(name(creditorId), name(debtorId)) > 0;
    const even = lastEven(pair);
    const transfer = [...pair.items].reverse().find((i) => i.kind === 'giroconto');
    return {
      creditorId: swap ? debtorId : creditorId,
      debtorId: swap ? creditorId : debtorId,
      creditor: name(swap ? debtorId : creditorId),
      debtor: name(swap ? creditorId : debtorId),
      amount: pair.amount,
      oneWay: pair.items.every((i) => i.forApartmentId === debtorId && i.amount > 0),
      ...(even === undefined ? {} : { evenOn: even.on, carried: even.carried }),
      // The core lists them oldest first.
      lines: pair.items
        .map((i): BalanceLine => {
          const [title, share] = titleOf(i);
          const document = documentOf(i);
          return {
            ...(document === undefined ? {} : { document }),
            date: i.date,
            title,
            ...(share === true ? { note: `quota di ${name(i.forApartmentId)}` } : {}),
            // The sign of who owes in this pair: no sum, the total is the core's.
            amount: (i.forApartmentId === debtorId ? i.amount : -i.amount) as Cents,
          };
        })
        .reverse(),
      ...(transfer === undefined
        ? {}
        : {
            last: {
              amount: Math.abs(transfer.amount) as Cents,
              date: transfer.date,
              manual: transferOf.get(transfer.refId)?.source === 'manual',
            },
          }),
    };
  });

  // The pairs the core does not list: nothing between the two (Figma shows them at zero).
  const group = input.apartments
    .filter((a) => a.deleted !== true)
    .sort((a, b) => byName(a.name, b.name) || (a.id < b.id ? -1 : 1));
  const listed = new Set(cards.map((c) => `${c.creditorId}\u0000${c.debtorId}`));
  for (const [n, first] of group.entries()) {
    for (const second of group.slice(n + 1)) {
      if (
        listed.has(`${first.id}\u0000${second.id}`) ||
        listed.has(`${second.id}\u0000${first.id}`)
      ) {
        continue;
      }
      cards.push({
        creditorId: first.id,
        debtorId: second.id,
        creditor: first.name,
        debtor: second.name,
        amount: 0 as Cents,
        oneWay: false,
        lines: [],
      });
    }
  }
  cards.sort(
    (a, b) =>
      Number(a.amount === 0) - Number(b.amount === 0) ||
      byName(a.creditor, b.creditor) ||
      byName(a.debtor, b.debtor),
  );

  const inGroup = new Set(group.map((a) => a.id));
  return {
    cards,
    accounts: input.accounts
      .filter((a) => inGroup.has(a.apartmentId))
      .map((a) => ({
        id: a.id,
        apartmentId: a.apartmentId,
        name: `${name(a.apartmentId)} · ${a.label}`,
      }))
      .sort((a, b) => byName(a.name, b.name) || (a.id < b.id ? -1 : 1)),
    pending: waitingItems(input.balances).length,
  };
}

/** Reads the balance from the folder. Writes nothing. */
export async function loadBalances(store: Store): Promise<BalancesData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const balances = await loadAccountBalances(store);
    if (balances.status === 'refused') return { status: 'inconsistent' };
    return {
      status: 'loaded',
      ...balancesView({
        balances,
        apartments: (await loadAll(store, 'apartment', ApartmentSchema, { includeDeleted: true }))
          .records,
        accounts: (await loadAll(store, 'account', AccountSchema)).records,
        instalments: (await loadAll(store, 'instalment', InstalmentSchema)).records,
        bills: (await loadAll(store, 'bill', BillSchema)).records,
        transfers: (await loadAll(store, 'transfer', TransferSchema)).records,
        classes: (await loadAll(store, 'movementClass', MovementClassSchema)).records,
        imuYears: (await loadAll(store, 'imuYear', ImuYearSchema)).records,
      }),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}

// --- The write -------------------------------------------------------------------------------

export interface BalancesIo {
  store: Store;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** What the panel holds: from the account of who gives back to the one of who waits. */
export interface RepaymentFields {
  fromAccountId: string;
  toAccountId: string;
  amount: Cents;
  date: ISODate;
}

export const SAME_ACCOUNT = 'Scegli due conti diversi.';
type Refusal = Extract<ManualTransferResult, { status: 'refused' }>['reason'];
/** In words for the screen, never the core's text. `AGAIN`: what the panel cannot cause. */
const REFUSALS: Record<Refusal, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'unknown-account': 'I conti sono cambiati: riapri «Saldo tra conti» e riprova.',
  'same-account': SAME_ACCOUNT,
  'invalid-amount': 'L’importo deve essere maggiore di zero.',
  'id-in-use': AGAIN,
};

/**
 * «Registra restituzione». Always a `saldo`: the other purposes of a transfer never touch the
 * balance. The same repayment twice is said, not written (the core answers `unchanged`).
 */
export async function recordRepayment(
  io: BalancesIo,
  fields: RepaymentFields,
): Promise<ActionOutcome> {
  const result = await recordManualTransfer(
    io.store,
    { ...fields, purpose: 'saldo' },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status === 'refused') return { ok: false, text: REFUSALS[result.reason] };
  return result.status === 'unchanged'
    ? { ok: false, text: 'Questa restituzione c’è già.' }
    : { ok: true, text: 'Restituzione registrata. Si annulla da Cronologia.', ...undoOf(result) };
}
