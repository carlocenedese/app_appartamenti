/**
 * «Tasse e stime» (Figma 17, plan 49; spec §34): for each taxpayer the table the core computes
 * (`loadTaxTable`): estimate, paid, still expected, difference and state of five voci. Nothing is
 * summed or decided here: the state and the difference are the core's, the view only names the
 * apartments. The writes (plan 50): the estimates, the copy of the year before, the confirmation of
 * a discrepancy, the file for the commercialista; each answers in words, never the core's text.
 * The «Tasse» debits of the year and their parts (plan 53): the list the core has no reader for.
 */
import {
  ApartmentSchema,
  BankTransactionSchema,
  ImuYearSchema,
  MovementClassSchema,
  PayableSchema,
  TaxEstimateSchema,
  TaxPaymentSchema,
  UnreadableRecordsError,
  assignTaxPayment,
  commitChange,
  confirmTaxDiscrepancy,
  copyPreviousTaxYear,
  formatEuro,
  loadAll,
  loadTaxTable,
  payableExpectedItems,
  removeRecord,
  setTaxEstimate,
} from '@bollette/core';
import type {
  BankTransaction,
  Cents,
  ISODate,
  MovementClass,
  Payable,
  Store,
  TaxPayment,
  TaxReason,
  TaxRowState,
  TaxVoice,
  TaxYearWarning,
  TaxpayerTable,
} from '@bollette/core';
import { writeTaxExcel } from './documents';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { list } from './view-util';

export interface TaxLine {
  voce: TaxVoice;
  state: TaxRowState;
  /** Why it is «da verificare», as the core lists them. */
  reasons: TaxReason[];
  /** Only when every apartment of the taxpayer has one for the voce and year. */
  estimate?: Cents;
  paid?: Cents;
  expected?: Cents;
  /** paid + expected − estimate, only without reasons. */
  difference?: Cents;
  /** IMU known by its annual total: its F24s against that total. */
  annualDifference?: Cents;
  /** The cedolare the contracts suggest (R182): to be confirmed, never in the other amounts. */
  proposals: { apartmentId: string; apartment: string; amount: Cents }[];
  /** The estimate each apartment has for the voce and year, by apartment id. */
  estimates: Record<string, Cents>;
}

/** A part of a «Tasse» debit: the voce and the year it pays (`TaxPayment.parts`). */
export type TaxPart = TaxPayment['parts'][number];

/** Whose the non-IMU part of an F24 is (`TaxPayment.shares`). */
export type TaxShare = NonNullable<TaxPayment['shares']>[number];

/** A «Tasse» debit of a taxpayer, with the parts written on it (plan 53). */
export interface TaxDebit {
  transactionId: string;
  date: ISODate;
  /** What left the account, positive. */
  amount: Cents;
  /** The apartment it was classified for, by name. */
  apartment: string;
  /** The words of the bank. */
  description: string;
  /** An F24 on an IMU rate: its parts must leave something to the rate (R307). */
  imu: boolean;
  /** An F24 with no rate: once it has parts it cannot go on one. */
  f24: boolean;
  parts: TaxPart[];
  /** It pays something else: why (no parts). */
  other?: string;
  /** Of an F24 on an IMU rate: whose its parts are, as typed. */
  shares: TaxShare[];
  /** The core no longer counts the parts (`stale-assignment`). */
  stale: boolean;
  /** No longer a booked «Tasse» debit: the core takes no parts for it. */
  gone: boolean;
}

/** The records the debits are read from, deleted ones too (they are skipped here). */
export interface TaxMovements {
  classes: readonly MovementClass[];
  transactions: readonly BankTransaction[];
  taxPayments: readonly TaxPayment[];
  payables: readonly Payable[];
}

const live = <T extends { deleted?: boolean | undefined }>(records: readonly T[]): T[] =>
  records.filter((r) => r.deleted !== true);

/**
 * The «Tasse» debits of `year` for the apartments of one taxpayer, newest first. The core has no
 * reader for them (R-G24), so its conditions are repeated: the ones without parts are those
 * `taxTable` flags as `unassigned-tax-movement`, plus the F24s on an IMU rate (which may be split);
 * the ones with parts are those whose parts it counts or calls stale, by the day of the debit or
 * the year of a part.
 */
export function taxDebits(
  movements: TaxMovements,
  apartments: readonly { id: string; name: string }[],
  year: string,
): TaxDebit[] {
  const nameOf = new Map(apartments.map((a) => [a.id, a.name]));
  const transactions = new Map(live(movements.transactions).map((t) => [t.id, t]));
  const classOf = new Map(live(movements.classes).map((c) => [c.transactionId, c]));
  const paymentOf = new Map(live(movements.taxPayments).map((p) => [p.transactionId, p]));
  const byPayable = new Set(
    payableExpectedItems({
      payables: [...movements.payables],
      transactions: [...movements.transactions],
      classes: [...movements.classes],
    }).flatMap((i) =>
      i.paid?.transactionId !== undefined && nameOf.has(i.apartmentId)
        ? [i.paid.transactionId]
        : [],
    ),
  );
  const ids = new Set([
    ...paymentOf.keys(),
    ...[...classOf.values()].filter((c) => c.kind === 'tasse').map((c) => c.transactionId),
  ]);
  return [...ids]
    .flatMap((id): TaxDebit[] => {
      const tx = transactions.get(id);
      if (tx === undefined) return [];
      const cls = classOf.get(id);
      const payment = paymentOf.get(id);
      const parts = payment?.parts ?? [];
      const other = payment?.other;
      const valid = tx.booked !== false && tx.amount < 0 && cls?.kind === 'tasse';
      const inYear = tx.date.startsWith(`${year}-`);
      const apartmentId =
        payment !== undefined ? (cls?.apartmentId ?? tx.apartmentId) : cls?.apartmentId;
      if (apartmentId === undefined || !nameOf.has(apartmentId)) return [];
      if (!inYear && !parts.some((p) => p.year === year)) return [];
      const imu = cls?.imu !== undefined;
      // A payable marked paid with it says what it is. An F24 on a rate is the rate's anyway
      // (the core refuses a payable paid with one: only data edited by hand could hold both).
      if (payment === undefined && (!valid || (!imu && byPayable.has(id)))) return [];
      const sum = parts.reduce((total, p) => total + p.amount, 0);
      return [
        {
          transactionId: id,
          date: tx.date as ISODate,
          amount: Math.abs(tx.amount) as Cents,
          apartment: nameOf.get(apartmentId) ?? '',
          description: tx.description,
          imu,
          f24: cls?.f24 === true && !imu,
          parts: [...parts],
          ...(other === undefined ? {} : { other }),
          shares: [...(payment?.shares ?? [])],
          stale:
            payment !== undefined &&
            !(valid && (other !== undefined ? !imu : imu ? sum < -tx.amount : sum === -tx.amount)),
          gone: !valid,
        },
      ];
    })
    .sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.transactionId < b.transactionId ? -1 : 1,
    );
}

export interface TaxpayerView {
  /** The `locatore` of its apartments (personal data: shown, never logged). */
  taxpayer: string;
  /** Its apartments, by name as the Home lists them. */
  apartments: { id: string; name: string }[];
  rows: TaxLine[];
  /** The start-of-year warning of the core: no estimate at all in the year of today. */
  noEstimates: boolean;
  /** With that warning: the year before has estimates to copy (the core says so). */
  canCopy: boolean;
  /** Its «Tasse» debits of the year, and the ones with a part of the year (plan 53). */
  debits: TaxDebit[];
}

export type TaxesData =
  | {
      status: 'loaded';
      /** The year shown, the year of today, and the years to choose from, newest first. */
      year: string;
      thisYear: string;
      years: string[];
      tables: TaxpayerView[];
    }
  | { status: 'unreachable' | 'unreadable' | 'inconsistent' };

/** The tables of the screen from the tables of the core, in its order (by taxpayer). */
export function taxesView(input: {
  tables: readonly TaxpayerTable[];
  /** Always about the year of today, whatever year the tables are of. */
  warnings: readonly TaxYearWarning[];
  apartments: readonly { id: string; name: string }[];
  /** The year of the tables, and the live estimates (of any year). */
  year: string;
  estimates: readonly { apartmentId: string; year: string; voce: TaxVoice; amount: Cents }[];
  /** Absent: no debit is listed. */
  movements?: TaxMovements;
}): TaxpayerView[] {
  const nameOf = new Map(input.apartments.map((a) => [a.id, a.name]));
  const name = (id: string): string => nameOf.get(id) ?? '';
  const same = (ids: readonly string[], other: readonly string[]): boolean =>
    ids.join('\u0000') === other.join('\u0000');
  return input.tables.map((table) => ({
    taxpayer: table.taxpayer,
    apartments: table.apartmentIds
      .map((id) => ({ id, name: name(id) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it')),
    rows: table.rows.map((row): TaxLine => ({
      voce: row.voce,
      state: row.state,
      reasons: row.reasons,
      ...(row.estimate === undefined ? {} : { estimate: row.estimate }),
      ...(row.paid === undefined ? {} : { paid: row.paid }),
      ...(row.expected === undefined ? {} : { expected: row.expected }),
      ...(row.difference === undefined ? {} : { difference: row.difference }),
      ...(row.annualDifference === undefined ? {} : { annualDifference: row.annualDifference }),
      proposals: (row.cedolareProposals ?? [])
        .map((p) => ({
          apartmentId: p.apartmentId,
          apartment: name(p.apartmentId),
          amount: p.amount,
        }))
        .sort((a, b) => a.apartment.localeCompare(b.apartment, 'it')),
      estimates: Object.fromEntries(
        input.estimates
          .filter(
            (e) =>
              e.year === input.year &&
              e.voce === row.voce &&
              table.apartmentIds.includes(e.apartmentId),
          )
          .map((e) => [e.apartmentId, e.amount]),
      ),
    })),
    // The warning names the apartments of one taxpayer: the same ones, the same taxpayer.
    noEstimates: input.warnings.some((w) => same(w.apartmentIds, table.apartmentIds)),
    canCopy: input.warnings.some((w) => w.canCopy && same(w.apartmentIds, table.apartmentIds)),
    debits:
      input.movements === undefined
        ? []
        : taxDebits(
            input.movements,
            table.apartmentIds.map((id) => ({ id, name: name(id) })),
            input.year,
          ),
  }));
}

/**
 * The years to choose from: the one of today and every year with an estimate, an IMU year or a
 * part of a «Tasse» debit.
 */
export const taxYears = (thisYear: string, others: readonly string[]): string[] =>
  [...new Set([thisYear, ...others])].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

/** Reads the tables of `year` (the year of `today` when absent). Writes nothing. */
export async function loadTaxes(
  store: Store,
  query: { today: ISODate; year?: string },
): Promise<TaxesData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  const thisYear = query.today.slice(0, 4);
  const year = query.year ?? thisYear;
  try {
    const result = await loadTaxTable(store, { year, today: query.today });
    // A year that is no year is never asked from the screen: the years come from the list.
    if (result.status === 'refused') return { status: 'inconsistent' };
    const estimates = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records;
    const movements: TaxMovements = {
      classes: (await loadAll(store, 'movementClass', MovementClassSchema)).records,
      transactions: (await loadAll(store, 'transaction', BankTransactionSchema)).records,
      taxPayments: (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records,
      payables: (await loadAll(store, 'payable', PayableSchema)).records,
    };
    return {
      status: 'loaded',
      year,
      thisYear,
      years: taxYears(thisYear, [
        year,
        ...estimates.map((e) => e.year),
        ...(await loadAll(store, 'imuYear', ImuYearSchema)).records.map((y) => y.year),
        ...movements.taxPayments.flatMap((p) => p.parts.map((part) => part.year)),
      ]),
      tables: taxesView({
        tables: result.tables,
        warnings: result.warnings,
        apartments: (await loadAll(store, 'apartment', ApartmentSchema)).records,
        year,
        estimates,
        movements,
      }),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}

// --- The writes (plan 50) ------------------------------------------------------------------------

const BLOCKED = 'La cartella va controllata: per ora non si può scrivere.';
const GONE = 'Un appartamento non c’è più: ricarica la pagina.';

/** One apartment of a write, with the name the answer says. */
export interface EstimateChange {
  apartmentId: string;
  apartment: string;
  /** Absent: the estimate is taken away (plan 63). */
  amount?: Cents;
}

/**
 * «Salva» of the panel of a voce: one `setTaxEstimate` (or the removal of an emptied one) for each apartment given (the panel gives
 * only the changed ones), in turn. The core has no write for several estimates: at the first
 * refusal or failure it stops, and what was saved before is said and read again (`ok`).
 */
export async function saveEstimates(
  io: SettlementIo,
  input: { year: string; voce: TaxVoice; changes: readonly EstimateChange[] },
): Promise<ActionOutcome> {
  const saved: string[] = [];
  for (const [index, change] of input.changes.entries()) {
    let why = 'Non è stato possibile salvare.';
    try {
      const result =
        change.amount === undefined
          ? await removeRecord(
              io.store,
              {
                kind: 'taxEstimate',
                id: `tax-${change.apartmentId}-${input.year}-${input.voce}`,
              },
              io.profileId,
              io.clock,
              io.newId,
            )
          : await setTaxEstimate(
              io.store,
              {
                apartmentId: change.apartmentId,
                year: input.year,
                voce: input.voce,
                amount: change.amount,
              },
              io.profileId,
              io.clock,
              io.newId,
            );
      if (result.status !== 'refused') {
        if (result.status !== 'unchanged') saved.push(change.apartment);
        continue;
      }
      // Taken away by someone else meanwhile: what was asked is true.
      if (result.reason === 'unknown-record') continue;
      if (result.reason === 'inconsistent-store') why = BLOCKED;
      if (result.reason === 'unknown-apartment') why = GONE;
    } catch (error) {
      // Nothing written yet: the panel says to try again. After a write the page must be read.
      if (saved.length === 0) throw error;
    }
    if (saved.length === 0) return { ok: false, text: why };
    // The ones after the refused one were not tried: said too, the page is read again.
    const rest = input.changes.slice(index).map((c) => c.apartment);
    return {
      ok: true,
      text: `Cambiata la stima di ${list(saved)}; ${rest.length === 1 ? 'quella' : 'quelle'} di ${list(rest)} no. ${why}`,
    };
  }
  if (saved.length === 0) return { ok: false, text: 'Nessuna stima cambiata.' };
  return {
    ok: true,
    text:
      saved.length === 1
        ? `Stima ${input.changes.every((c) => c.amount === undefined) ? 'tolta' : 'salvata'}. Si annulla da Notifiche.`
        : `Stime cambiate: ${String(saved.length)}. Si annullano da Notifiche, una per una.`,
  };
}

/**
 * «Copia le stime dell'anno prima» for the apartments of one taxpayer: the core copies one
 * apartment or all of them, and «all» would touch the other taxpayer, so one call for each.
 * Nothing is ever overwritten (`year-not-empty`).
 */
export async function copyEstimates(
  io: SettlementIo,
  input: { year: string; apartments: readonly { id: string; name: string }[] },
): Promise<ActionOutcome> {
  const before = String(Number(input.year) - 1);
  const copied: string[] = [];
  const none: string[] = [];
  // An estimate typed since the page was drawn (the button is there only without any).
  const full: string[] = [];
  // Copied already, or an estimate in the way: the page showed what is no longer true.
  let stale = false;
  const end = (stop?: string): ActionOutcome => {
    const rest = [
      none.length === 0 || copied.length === 0
        ? ''
        : `Nel ${before} non c’erano stime per ${list(none)}.`,
      full.length === 0
        ? ''
        : `${list(full)}: c’è già una stima nel ${input.year}, non si sovrascrive nulla.`,
      stop ?? '',
    ]
      .filter((text) => text !== '')
      .join(' ');
    if (copied.length === 0) {
      return rest !== ''
        ? { ok: stale, text: rest }
        : stale
          ? { ok: true, text: `Le stime del ${before} erano già copiate: la pagina è aggiornata.` }
          : { ok: false, text: `Nel ${before} non ci sono stime da copiare.` };
    }
    const undo =
      copied.length === 1
        ? 'Si annullano da Notifiche.'
        : 'Si annullano da Notifiche, un appartamento alla volta.';
    return {
      ok: true,
      text: `Copiate le stime del ${before} per ${list(copied)}: controllale. ${undo}${rest === '' ? '' : ` ${rest}`}`,
    };
  };
  for (const [index, flat] of input.apartments.entries()) {
    // What stops the copy names the apartments not tried, as `saveEstimates`.
    const left = list(input.apartments.slice(index).map((a) => a.name));
    let result;
    try {
      result = await copyPreviousTaxYear(
        io.store,
        { year: input.year, apartmentId: flat.id },
        io.profileId,
        io.clock,
        io.newId,
      );
    } catch (error) {
      if (copied.length === 0) throw error;
      return end(`Per ${left} non è stato possibile copiarle.`);
    }
    if (result.status === 'copied') copied.push(flat.name);
    else if (result.status === 'unchanged') stale = true;
    else if (result.reason === 'nothing-to-copy') none.push(flat.name);
    else if (result.reason === 'year-not-empty') {
      stale = true;
      full.push(flat.name);
    } else {
      return end(
        `${copied.length === 0 ? '' : `Per ${left} no. `}${result.reason === 'inconsistent-store' ? BLOCKED : GONE}`,
      );
    }
  }
  return end();
}

/**
 * «Conferma la differenza»: a note on a row in «Discrepanza». A row that is no longer one is said
 * and read again (`ok`): the page showed what is not true any more.
 */
export async function confirmDifference(
  io: SettlementIo,
  input: { apartmentId: string; year: string; voce: TaxVoice; note: string },
): Promise<ActionOutcome> {
  const result = await confirmTaxDiscrepancy(io.store, input, io.profileId, io.clock, io.newId);
  if (result.status !== 'refused') {
    return { ok: true, text: 'Differenza confermata. Si annulla da Notifiche.' };
  }
  if (result.reason === 'no-discrepancy') {
    return { ok: true, text: 'Questa voce non è più una discrepanza: la pagina è aggiornata.' };
  }
  return {
    ok: false,
    text:
      result.reason === 'inconsistent-store'
        ? BLOCKED
        : result.reason === 'bad-note'
          ? 'Scrivi una nota.'
          : 'Non è stato possibile confermare la differenza.',
  };
}

/**
 * «Salva» of the panel of a «Tasse» debit: its parts, in place of the ones before. `amount` and
 * `imu` are the debit's as the page showed it, for the words of a wrong sum.
 */
export async function assignTaxParts(
  io: SettlementIo,
  input: {
    transactionId: string;
    parts: readonly TaxPart[];
    other?: string;
    shares?: readonly TaxShare[];
    amount: Cents;
    imu: boolean;
  },
): Promise<ActionOutcome> {
  const result = await assignTaxPayment(
    io.store,
    {
      transactionId: input.transactionId,
      parts: [...input.parts],
      ...(input.other === undefined ? {} : { other: input.other }),
      ...(input.shares === undefined ? {} : { shares: [...input.shares] }),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status === 'assigned') {
    return { ok: true, text: 'Uscita assegnata. Si annulla da Notifiche.' };
  }
  if (result.status === 'unchanged') {
    return { ok: true, text: 'Questa uscita è già assegnata così.' };
  }
  switch (result.reason) {
    case 'inconsistent-store':
      return { ok: false, text: BLOCKED };
    case 'bad-parts':
      return {
        ok: false,
        text: 'Le parti non vanno: ogni voce e anno una volta sola, con un importo maggiore di zero.',
      };
    case 'bad-apartment-shares':
      return {
        ok: false,
        text: 'Gli importi per appartamento devono fare insieme le parti, per appartamenti di questo contribuente.',
      };
    case 'sum-mismatch':
      return {
        ok: false,
        text: input.imu
          ? `Le parti devono fare meno di ${formatEuro(input.amount)}: il resto dell’F24 paga la rata dell’IMU.`
          : `Le parti devono fare insieme ${formatEuro(input.amount)}, l’importo dell’uscita.`,
      };
    case 'unknown-transaction':
    case 'not-tax-debit':
      // The page showed what is no longer true: it is read again.
      return {
        ok: true,
        text: 'Questa uscita non è più un’uscita «Tasse» da assegnare: la pagina è aggiornata.',
      };
  }
}

/** «Esporta per il commercialista»: the file of `year`, never over an existing one. */
export async function exportTaxes(
  io: SettlementIo,
  input: { year: string; today: ISODate },
): Promise<ActionOutcome> {
  const result = await writeTaxExcel(io.store, input);
  if (result.status === 'written') {
    const text = `File per il commercialista salvato in ${result.path}.`;
    try {
      // §34: the export stays in the journal; it changes no record.
      await commitChange(
        io.store,
        {
          profileId: io.profileId,
          kind: 'tax.export',
          summary: `Esportato il file per il commercialista del ${input.year}.`,
          changes: [],
        },
        io.clock,
        io.newId,
      );
    } catch {
      return { ok: true, text: `${text} Non è stato possibile scriverlo nel registro.` };
    }
    return { ok: true, text };
  }
  const reason = result.status === 'failed' ? undefined : result.reason;
  return {
    ok: false,
    text:
      reason === 'file-exists'
        ? `Il file del ${input.year} c’è già: spostalo o rinominalo per farne uno nuovo.`
        : reason === 'newer-data'
          ? 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.'
          : reason === 'inconsistent-store'
            ? BLOCKED
            : reason === 'bad-default-folder'
              ? 'La cartella del file non si può usare: controlla che non ci sia un file con lo stesso nome.'
              : reason === 'write-interrupted'
                ? 'La scrittura si è interrotta: cancella il file a metà e riprova.'
                : 'Non è stato possibile creare il file.',
  };
}
