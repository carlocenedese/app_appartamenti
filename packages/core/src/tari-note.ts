/**
 * The note written next to every TARI notice (section 42, R3): it explains which months the notice
 * is assigned to, which debit paid it and, for the common notice of Appartamento A and Appartamento B, how the
 * debit is split between the supplies and what one account owes the other. The text is Italian.
 */
import { sharedGroupProblem } from './match';
import type { Account, Apartment, BankTransaction, BillMatch, Instalment } from './model';
import { cents } from './money';
import type { Cents } from './money';
import { MONTH_NAMES, lastDayOfMonth } from './period';
import type { ISODate, YearMonth } from './period';
import { splitSharedDebit } from './split';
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

/** `periodo gennaio–aprile 2026`, or its days when it is not whole months. */
function periodText({ start, end }: { start: ISODate; end: ISODate }): string {
  const from = start.slice(0, 7) as YearMonth;
  const to = end.slice(0, 7) as YearMonth;
  const whole = start.endsWith('-01') && end === lastDayOfMonth(to) && from <= to;
  return `periodo ${whole ? monthRangeLabel(from, to) : `dal ${noteDate(start)} al ${noteDate(end)}`}`;
}

/** The assigned months of the whole notice, and what each apartment has in it over its stretches. */
export function tariNotice({ parts, from, to }: TariDebit): {
  from: YearMonth;
  to: YearMonth;
  apartments: { id: string; name: string; inNotice: Cents; share: Cents }[];
} {
  const apartments = new Map<string, { id: string; name: string; inNotice: Cents; share: Cents }>();
  for (const p of parts) {
    const known = apartments.get(p.apartmentId);
    apartments.set(p.apartmentId, {
      id: p.apartmentId,
      name: p.apartmentName,
      inNotice: ((known?.inNotice ?? 0) + p.inNotice) as Cents,
      share: ((known?.share ?? 0) + p.share) as Cents,
    });
  }
  return {
    from: parts.reduce((min, p) => (p.from < min ? p.from : min), from),
    to: parts.reduce((max, p) => (p.to > max ? p.to : max), to),
    apartments: [...apartments.values()],
  };
}

/**
 * The whole Italian note of a TARI notice, for the owners: number, date of issue and declared
 * period when known, assigned months, the debit with its date and account, the part of each
 * apartment; with more than one, the shares of the debit; one "Storno" sentence for each apartment
 * that owes the paying account, with the commission it includes, as the screen says it.
 */
export function tariNote(debit: TariDebit): string {
  const { from, to, apartments } = tariNotice(debit);
  const rows = [
    ...apartments,
    ...(debit.outside === undefined ? [] : [{ name: 'non in Robin', ...debit.outside }]),
  ];
  const list = (of: 'inNotice' | 'share'): string =>
    rows.map((a) => `${a.name} ${noteEuro(a[of])}`).join(', ');
  const issued = debit.issueDate === undefined ? '' : ` del ${noteDate(debit.issueDate)}`;
  const period = debit.period === undefined ? '' : `, ${periodText(debit.period)}`;
  const split = rows.length === 1 ? '' : `; riparto dell'addebito in proporzione: ${list('share')}`;
  return [
    `Avviso ${debit.number ?? 'TARI'}${issued}${period}, mesi assegnati ${monthRangeLabel(from, to)}.`,
    `Addebito ${noteEuro(debit.total)} il ${noteDate(debit.date)} sul conto di ${debit.payer.name}.`,
    `Utenze: ${list('inNotice')}${split}.`,
    ...debit.debts.map(({ apartmentName, amount, commission }) => {
      const fee = commission === 0 ? '' : ` (di cui ${noteEuro(commission)} di commissione)`;
      return `Storno: ${apartmentName} deve ${noteEuro(amount)} a ${debit.payer.name}${fee}.`;
    }),
  ].join(' ');
}

/** What is known of the debit of one TARI instalment (R609). */
export interface TariDebit {
  /** The number and the declared period of the notice, when they were read. */
  number?: string;
  period?: { start: ISODate; end: ISODate };
  issueDate?: ISODate;
  /** The assigned months of this instalment. */
  from: YearMonth;
  to: YearMonth;
  /** The whole debit, positive. */
  total: Cents;
  /** The bank commission of the whole notice, on the same account; no part of `total`. */
  commission: Cents;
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
  /** R611: the utilities not in Robin: their part of the notice and of the debit, of nobody here. */
  outside?: { inNotice: Cents; share: Cents };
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
 * match, all on the same live movement, and the matches make up the whole debit, less the part of
 * the utilities not in Robin (R611). The payer is the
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
    const outside = notice[0]?.shared?.outside;
    const mine = splitSharedDebit(
      tx?.amount ?? cents(0),
      notice.map((i) => ({ itemId: i.id, weight: i.shared?.weight ?? cents(1) })),
      outside,
    ).reduce((sum, p) => sum + p.amount, 0);
    if (
      tx === undefined ||
      tx.amount >= 0 ||
      notice.some((i) => matches.get(i.id)?.length !== 1) ||
      paid.some((m) => m.transactionId !== tx.id) ||
      paid.reduce((sum, m) => sum + m.amount, 0) !== mine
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
    let allCommission = 0;
    for (const i of notice) {
      const commission = (commissions.get(i.id) ?? [])
        .filter((m) => {
          const row = transactions.get(m.transactionId);
          return row !== undefined && payerOf(row) === payerId;
        })
        .reduce((sum, m) => sum + m.amount, 0);
      allCommission += commission;
      if (i.apartmentId === payerId) continue;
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
        ...(i.noticeNumber === undefined ? {} : { number: i.noticeNumber }),
        ...(i.declaredPeriod === undefined ? {} : { period: i.declaredPeriod }),
        ...(i.issueDate === undefined ? {} : { issueDate: i.issueDate }),
        from: i.coversFrom,
        to: i.coversTo,
        total: -tx.amount as Cents,
        commission: allCommission as Cents,
        date: tx.date,
        share: shareOf(i),
        payer: { id: payerId, name: payerName },
        parts,
        ...(outside === undefined
          ? {}
          : {
              outside: {
                inNotice: cents(outside.reduce((sum, o) => sum + o.amount, 0)),
                share: cents(-tx.amount - mine),
              },
            }),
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
  const number = debit.number === undefined ? '' : ` ${debit.number}`;
  const issued = debit.issueDate === undefined ? '' : ` del ${noteDate(debit.issueDate)}`;
  const share =
    debit.parts.length === 1 && debit.outside === undefined
      ? ''
      : ` per l'intero avviso; quota di questo appartamento per questi mesi ${noteEuro(debit.share)}`;
  return (
    `Avviso TARI${number}${issued}, mesi assegnati ${monthRangeLabel(debit.from, debit.to)}. ` +
    `Addebito ${noteEuro(debit.total)} il ${noteDate(debit.date)}${share}.`
  );
}
