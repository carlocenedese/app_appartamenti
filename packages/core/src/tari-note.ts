/**
 * The note written next to every TARI notice (section 42, R3): it explains which months the notice
 * is assigned to, which debit paid it and, for the common notice of Appartamento A and Appartamento B, how the
 * debit is split between the supplies and what one account owes the other. The text is Italian.
 */
import { sharedGroupProblem } from './match';
import type { Account, Apartment, BankTransaction, BillMatch, Instalment } from './model';
import type { Cents } from './money';
import { MONTH_NAMES } from './period';
import type { ISODate, YearMonth } from './period';
import { compareText } from './text';

export { MONTH_NAMES };

/** `186,00 €`, `1.234,56 €`: the way the notes write amounts (the tables use `formatEuro`). */
function noteEuro(amount: Cents): string {
  const absolute = Math.abs(amount);
  const fraction = absolute % 100;
  const units = String((absolute - fraction) / 100).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 ? '-' : ''}${units},${String(fraction).padStart(2, '0')} €`;
}

/** `16/03/2026`. */
function noteDate(date: ISODate): string {
  const [year, month, day] = date.split('-');
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`;
}

function monthName(month: YearMonth): { name: string; year: string } {
  const [year = '', number = ''] = month.split('-');
  return { name: MONTH_NAMES[Number(number) - 1] ?? '', year };
}

/** `gennaio–aprile 2026`, `dicembre 2025–gennaio 2026`, `maggio 2026`. */
export function monthRangeLabel(from: YearMonth, to: YearMonth): string {
  if (to < from) throw new RangeError('The assigned months end before they start');
  const start = monthName(from);
  const end = monthName(to);
  if (from === to) return `${start.name} ${start.year}`;
  if (start.year === end.year) return `${start.name}–${end.name} ${end.year}`;
  return `${start.name} ${start.year}–${end.name} ${end.year}`;
}

export interface TariNotePart {
  apartmentName: string;
  /** Total of this supply on the notice. */
  utenzaTotal: Cents;
  /** This apartment's share of the debit, from `splitSharedDebit`. */
  share: Cents;
  /** True when the debit left another apartment's account, which this one must pay back. */
  paidFromOtherAccount: boolean;
}

/**
 * The Italian note of a TARI notice: number, date of issue when known, declared period, assigned months, the debit with its
 * date and account; with more than one part, the supply totals, the shares of the debit and one
 * "Storno" sentence for each apartment that owes its share to the paying account.
 * Throws a `RangeError` unless exactly one part is paid from its own account and the shares sum
 * to the debit.
 */
export function tariNote(input: {
  avviso: { number: string; periodLabel: string; dueDate: ISODate; issueDate?: ISODate };
  months: { from: YearMonth; to: YearMonth };
  transaction: BankTransaction;
  parts: TariNotePart[];
}): string {
  const { avviso, months, transaction, parts } = input;
  const payers = parts.filter((part) => !part.paidFromOtherAccount);
  const [payer] = payers;
  if (payers.length !== 1 || payer === undefined) {
    throw new RangeError('A TARI notice is paid from exactly one account');
  }
  const debit = Math.abs(transaction.amount) as Cents;
  if (parts.reduce((sum, part) => sum + part.share, 0) !== debit) {
    throw new RangeError('The shares of a TARI notice must sum to its debit');
  }

  const sentences = [
    `Avviso ${avviso.number}${avviso.issueDate === undefined ? '' : ` del ${noteDate(avviso.issueDate)}`}, periodo ${avviso.periodLabel}, mesi assegnati ${monthRangeLabel(months.from, months.to)}.`,
    `Addebito ${noteEuro(debit)} il ${noteDate(transaction.date)} sul conto di ${payer.apartmentName}.`,
  ];
  const list = (amountOf: (part: TariNotePart) => Cents): string =>
    parts.map((part) => `${part.apartmentName} ${noteEuro(amountOf(part))}`).join(', ');
  if (parts.length === 1) {
    sentences.push(`Utenze: ${list((part) => part.utenzaTotal)}.`);
  } else {
    sentences.push(
      `Utenze: ${list((part) => part.utenzaTotal)}; riparto dell'addebito in proporzione: ` +
        `${list((part) => part.share)}.`,
    );
    for (const part of parts.filter((p) => p.paidFromOtherAccount)) {
      sentences.push(
        `Storno: ${part.apartmentName} deve ${noteEuro(part.share)} a ${payer.apartmentName}.`,
      );
    }
  }
  return sentences.join(' ');
}

/** What is known of the debit of one TARI instalment (R609); the notice number is not stored. */
export interface TariDebit {
  issueDate?: ISODate;
  /** The assigned months of this instalment. */
  from: YearMonth;
  to: YearMonth;
  /** The whole debit, positive. */
  total: Cents;
  date: ISODate;
  /** This instalment's share of the debit. */
  share: Cents;
  /** The apartment whose account paid. */
  payer: { id: string; name: string };
  /** Every instalment of the notice, those of the payer first. */
  parts: {
    apartmentId: string;
    apartmentName: string;
    from: YearMonth;
    to: YearMonth;
    /** Its part of the total written on the notice. */
    inNotice: Cents;
    share: Cents;
  }[];
  /** What each other apartment owes the payer for this notice, as `accountBalances` counts it. */
  debts: {
    apartmentId: string;
    apartmentName: string;
    /** Its shares and its part of the bank commission. */
    amount: Cents;
    commission: Cents;
  }[];
}

/**
 * The debit of each TARI instalment by its id (R609), from the confirmed matches: nothing is
 * computed again. An instalment is left out, never guessed, unless each one of its notice has one
 * match, all on the same live movement, and the matches make up the whole debit. The payer is the
 * apartment of the movement's account, as in `accountBalances`.
 */
export function tariDebits(input: {
  /** Of every apartment: a shared notice has instalments of others. */
  instalments: readonly Instalment[];
  matches: readonly BillMatch[];
  transactions: readonly BankTransaction[];
  accounts: readonly Pick<Account, 'id' | 'apartmentId'>[];
  apartments: readonly Pick<Apartment, 'id' | 'name'>[];
}): Map<string, TariDebit> {
  const names = new Map(input.apartments.map((a) => [a.id, a.name]));
  const accounts = new Map(input.accounts.map((a) => [a.id, a.apartmentId]));
  const transactions = new Map(
    input.transactions.filter((t) => t.deleted !== true).map((t) => [t.id, t]),
  );
  const payerOf = (tx: BankTransaction): string =>
    (tx.accountId === undefined ? undefined : accounts.get(tx.accountId)) ?? tx.apartmentId;
  const matches = new Map<string, BillMatch[]>();
  const commissions = new Map<string, BillMatch[]>();
  for (const m of input.matches) {
    if (m.deleted === true || !m.confirmed || m.by === 'assumed') continue;
    if (m.itemType !== 'instalment') continue;
    const of = m.part === 'commission' ? commissions : matches;
    of.set(m.itemId, [...(of.get(m.itemId) ?? []), m]);
  }
  const notices = new Map<string, Instalment[]>();
  for (const i of input.instalments) {
    if (i.deleted === true || i.kind !== 'tari') continue;
    const key = i.shared === undefined ? `i\u0000${i.id}` : `g\u0000${i.shared.groupId}`;
    notices.set(key, [...(notices.get(key) ?? []), i]);
  }

  const out = new Map<string, TariDebit>();
  for (const notice of notices.values()) {
    if (notice[0]?.shared !== undefined && sharedGroupProblem(notice) !== undefined) continue;
    const paid = notice.flatMap((i) => matches.get(i.id) ?? []);
    const tx = transactions.get(paid[0]?.transactionId ?? '');
    if (
      tx === undefined ||
      tx.amount >= 0 ||
      notice.some((i) => matches.get(i.id)?.length !== 1) ||
      paid.some((m) => m.transactionId !== tx.id) ||
      paid.reduce((sum, m) => sum + m.amount, 0) !== -tx.amount
    ) {
      continue;
    }
    const payerId = payerOf(tx);
    const payerName = names.get(payerId);
    if (payerName === undefined || notice.some((i) => !names.has(i.apartmentId))) continue;
    const shareOf = (i: Instalment) => matches.get(i.id)?.[0]?.amount as Cents;
    const parts = notice
      .map((i) => ({
        apartmentId: i.apartmentId,
        apartmentName: names.get(i.apartmentId) as string,
        from: i.coversFrom,
        to: i.coversTo,
        inNotice: i.shared?.weight ?? i.rata,
        share: shareOf(i),
      }))
      .sort(
        (a, b) =>
          Number(b.apartmentId === payerId) - Number(a.apartmentId === payerId) ||
          compareText(a.apartmentName, b.apartmentName) ||
          compareText(a.apartmentId, b.apartmentId) ||
          compareText(a.from, b.from),
      );
    const debts = new Map<string, TariDebit['debts'][number]>();
    for (const i of notice) {
      if (i.apartmentId === payerId) continue;
      const commission = (commissions.get(i.id) ?? [])
        .filter((m) => {
          const row = transactions.get(m.transactionId);
          return row !== undefined && payerOf(row) === payerId;
        })
        .reduce((sum, m) => sum + m.amount, 0);
      const known = debts.get(i.apartmentId);
      debts.set(i.apartmentId, {
        apartmentId: i.apartmentId,
        apartmentName: names.get(i.apartmentId) as string,
        amount: ((known?.amount ?? 0) + shareOf(i) + commission) as Cents,
        commission: ((known?.commission ?? 0) + commission) as Cents,
      });
    }
    const debtRows = [...debts.values()].sort(
      (a, b) =>
        compareText(a.apartmentName, b.apartmentName) || compareText(a.apartmentId, b.apartmentId),
    );
    for (const i of notice) {
      out.set(i.id, {
        ...(i.issueDate === undefined ? {} : { issueDate: i.issueDate }),
        from: i.coversFrom,
        to: i.coversTo,
        total: -tx.amount as Cents,
        date: tx.date,
        share: shareOf(i),
        payer: { id: payerId, name: payerName },
        parts,
        debts: debtRows,
      });
    }
  }
  return out;
}

/**
 * The note of a TARI row in the tenants' Excel (R609): the notice, the assigned months, the debit
 * and this apartment's share. The file goes to the tenants: no other apartment, no account, no
 * debt between accounts.
 */
export function tariTenantNote(debit: TariDebit): string {
  const issued = debit.issueDate === undefined ? '' : ` del ${noteDate(debit.issueDate)}`;
  const share =
    debit.parts.length === 1
      ? ''
      : ` per l'intero avviso; quota di questo appartamento per questi mesi ${noteEuro(debit.share)}`;
  return (
    `Avviso TARI${issued}, mesi assegnati ${monthRangeLabel(debit.from, debit.to)}. ` +
    `Addebito ${noteEuro(debit.total)} il ${noteDate(debit.date)}${share}.`
  );
}
