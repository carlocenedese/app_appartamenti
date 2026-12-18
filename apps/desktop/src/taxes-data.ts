/**
 * «Tasse e stime» (Figma 17, plan 49; spec §34): for each taxpayer the table the core computes
 * (`loadTaxTable`): estimate, paid, still expected, difference and state of five voci. Nothing is
 * summed or decided here: the state and the difference are the core's, the view only names the
 * apartments. The writes (plan 50): the estimates, the copy of the year before, the confirmation of
 * a discrepancy, the file for the commercialista; each answers in words, never the core's text.
 * The «Tasse» debits of the year and their parts (plan 53): read by the core since plan 84.
 */
import type { TaxActions } from './taxes';
import {
  ApartmentSchema,
  TaxEstimateSchema,
  UnreadableRecordsError,
  assignTaxPayment,
  commitChange,
  confirmTaxDiscrepancy,
  copyPreviousTaxYear,
  estimateSources,
  formatEuro,
  loadAll,
  previewF24Reassign,
  reassignF24,
  loadTaxTable,
  readJournal,
  TAX_VOICES,
  setTaxEstimates,
  taxTotals,
} from '@bollette/core';
import type {
  Cents,
  EstimateSource,
  F24Reassign,
  F24Refusal,
  ISODate,
  LoadedTaxpayerTable,
  Store,
  TaxDiscrepancyCause,
  TaxDebit as CoreTaxDebit,
  TaxPayment,
  TaxReason,
  TaxRowState,
  TaxTotals,
  TaxVoice,
} from '@bollette/core';
import { writeTaxExcel } from './documents';
import { undoOf } from './settlement-data';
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
  /** Of a discrepancy, confirmed or not: the comparisons of the core above the threshold. */
  causes?: TaxDiscrepancyCause[];
  /** The note of a confirmed difference (plan 84, #55). */
  note?: string;
  /** The cedolare the contracts suggest (R182): to be confirmed, never in the other amounts. */
  proposals: { apartmentId: string; apartment: string; amount: Cents }[];
  /** The estimate each apartment has for the voce and year, by apartment id. */
  estimates: Record<string, Cents>;
  /** #52: where the estimate comes from; `mixed` when the apartments differ. Absent: unknown. */
  source?: 'typed' | 'copied' | 'mixed';
}

/** A part of a «Tasse» debit: the voce and the year it pays (`TaxPayment.parts`). */
export type TaxPart = TaxPayment['parts'][number];

/** Whose the non-IMU part of an F24 is (`TaxPayment.shares`). */
export type TaxShare = NonNullable<TaxPayment['shares']>[number];

/** A «Tasse» debit of the core (`taxDebits`, plan 84), with the name of its apartment. */
export interface TaxDebit extends CoreTaxDebit {
  apartment: string;
}

export interface TaxpayerView {
  /** The `locatore` of its apartments (personal data: shown, never logged). */
  taxpayer: string;
  /** Its apartments, by name as the Home lists them. */
  apartments: { id: string; name: string }[];
  rows: TaxLine[];
  /** The «Totale» row (#51): each column over the rows that have it. Absent: no row. */
  totals?: TaxTotals;
  /** The start-of-year warning of the core: no estimate at all in the year of today. */
  noEstimates: boolean;
  /** With that warning: the year before has estimates to copy (the core says so). */
  canCopy: boolean;
  /** The year before the one shown has estimates of its apartments: «Copia» is offered (R518). */
  copyFrom: boolean;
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
  /** With the start-of-year warning of each taxpayer, always about the year of today. */
  tables: readonly LoadedTaxpayerTable[];
  apartments: readonly { id: string; name: string }[];
  /** The year of the tables, and the live estimates (of any year). */
  year: string;
  estimates: readonly { apartmentId: string; year: string; voce: TaxVoice; amount: Cents }[];
  /** #52: the source of each estimate by id (`estimateSources`); absent: no label. */
  sources?: ReadonlyMap<string, EstimateSource>;
}): TaxpayerView[] {
  const nameOf = new Map(input.apartments.map((a) => [a.id, a.name]));
  const name = (id: string): string => nameOf.get(id) ?? '';
  const sourceOf = (table: LoadedTaxpayerTable, voce: TaxVoice): TaxLine['source'] => {
    const found = input.estimates
      .filter(
        (e) =>
          e.year === input.year && e.voce === voce && table.apartmentIds.includes(e.apartmentId),
      )
      .map((e) => input.sources?.get(`tax-${e.apartmentId}-${e.year}-${e.voce}`));
    // One apartment without a source (unreadable journal) leaves the whole row without a label.
    const [first] = found;
    if (first === undefined || found.some((f) => f === undefined)) return undefined;
    return found.every((f) => f === first) ? first : 'mixed';
  };
  return input.tables.map((table) => ({
    taxpayer: table.taxpayer,
    apartments: table.apartmentIds
      .map((id) => ({ id, name: name(id) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it')),
    totals: taxTotals(table.rows),
    rows: table.rows.map((row): TaxLine => {
      const source = row.estimate === undefined ? undefined : sourceOf(table, row.voce);
      return {
        voce: row.voce,
        state: row.state,
        reasons: row.reasons,
        ...(row.estimate === undefined ? {} : { estimate: row.estimate }),
        ...(source === undefined ? {} : { source }),
        ...(row.paid === undefined ? {} : { paid: row.paid }),
        ...(row.expected === undefined ? {} : { expected: row.expected }),
        ...(row.difference === undefined ? {} : { difference: row.difference }),
        ...(row.annualDifference === undefined ? {} : { annualDifference: row.annualDifference }),
        ...(row.discrepancyCauses === undefined ? {} : { causes: row.discrepancyCauses }),
        ...(row.confirmationNote === undefined ? {} : { note: row.confirmationNote }),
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
      };
    }),
    noEstimates: table.startOfYear !== undefined,
    canCopy: table.startOfYear?.canCopy === true,
    copyFrom: input.estimates.some(
      (e) =>
        e.year === String(Number(input.year) - 1).padStart(4, '0') &&
        table.apartmentIds.includes(e.apartmentId),
    ),
    debits: (table.debits ?? []).map((d) => ({ ...d, apartment: name(d.apartmentId) })),
  }));
}

/** The years to choose from: the one of today, the one shown and the years with data of the core. */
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
    // A journal with a file that cannot be used gives no label, never an error (#52).
    const journal = await readJournal(store).catch(() => undefined);
    const sources =
      journal === undefined || journal.problems.length > 0
        ? undefined
        : estimateSources(journal.operations, estimates);
    return {
      status: 'loaded',
      year,
      thisYear,
      years: taxYears(thisYear, [year, ...result.years]),
      tables: taxesView({
        tables: result.tables,
        apartments: (await loadAll(store, 'apartment', ApartmentSchema)).records,
        year,
        estimates,
        sources,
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
 * «Salva» of the panel of a voce: the apartments given (the panel gives only the changed ones),
 * an emptied one taken away, in one operation of the core (`setTaxEstimates`, plan 84): all or
 * nothing, and one «Annulla» in Cronologia.
 */
export async function saveEstimates(
  io: SettlementIo,
  input: { year: string; voce: TaxVoice; changes: readonly EstimateChange[] },
): Promise<ActionOutcome> {
  const none: ActionOutcome = { ok: false, text: 'Nessuna stima cambiata.' };
  if (input.changes.length === 0) return none;
  const result = await setTaxEstimates(
    io.store,
    {
      year: input.year,
      voce: input.voce,
      estimates: input.changes.map((c) => ({
        apartmentId: c.apartmentId,
        ...(c.amount === undefined ? {} : { amount: c.amount }),
      })),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status === 'unchanged') return none;
  if (result.status === 'refused') {
    return {
      ok: false,
      text:
        result.reason === 'inconsistent-store'
          ? BLOCKED
          : result.reason === 'unknown-apartment'
            ? GONE
            : 'Non è stato possibile salvare.',
    };
  }
  const changed = input.changes.filter((c) =>
    result.estimateIds.includes(`tax-${c.apartmentId}-${input.year}-${input.voce}`),
  );
  return {
    ok: true,
    text:
      changed.length === 1
        ? `Stima ${changed.every((c) => c.amount === undefined) ? 'tolta' : 'salvata'}. Si annulla da Cronologia.`
        : `Stime cambiate: ${String(changed.length)}. Si annullano insieme da Cronologia.`,
    ...undoOf(result),
  };
}

/** A copy over estimates already there waits for a «yes»: the apartments that have them, by name. */
export type CopyOutcome = ActionOutcome & { replaces?: string[] };

/**
 * «Copia le stime dell'anno prima» for the apartments of one taxpayer: one operation of the core
 * for the taxpayer of the first one (`taxpayerOf`, plan 84), values as they are. With an estimate
 * of the year on one of them nothing is copied (`year-not-empty`) and the apartments are named
 * (`replaces`), to ask; `replace` (R518, answer 23) writes the copies in their place.
 */
export async function copyEstimates(
  io: SettlementIo,
  input: {
    year: string;
    apartments: readonly { id: string; name: string }[];
    replace?: boolean;
  },
): Promise<CopyOutcome> {
  const before = String(Number(input.year) - 1);
  const nothing: ActionOutcome = { ok: false, text: `Nel ${before} non ci sono stime da copiare.` };
  const [first] = input.apartments;
  if (first === undefined) return nothing;
  const result = await copyPreviousTaxYear(
    io.store,
    {
      year: input.year,
      taxpayerOf: first.id,
      ...(input.replace === true ? { replace: true } : {}),
    },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status === 'unchanged') {
    return { ok: true, text: `Le stime del ${before} erano già copiate: la pagina è aggiornata.` };
  }
  const nameOf = async () =>
    new Map(
      (await loadAll(io.store, 'apartment', ApartmentSchema)).records.map((a) => [a.id, a.name]),
    );
  if (result.status === 'refused') {
    switch (result.reason) {
      case 'nothing-to-copy':
        return nothing;
      case 'year-not-empty': {
        const names = await nameOf();
        const replaces = result.apartmentIds.map((id) => names.get(id) ?? 'un appartamento');
        return {
          ok: false,
          text: `${list(replaces)} ${replaces.length === 1 ? 'ha' : 'hanno'} già delle stime nel ${input.year}: non è stato copiato nulla.`,
          replaces,
        };
      }
      case 'inconsistent-store':
        return { ok: false, text: BLOCKED };
      default:
        return { ok: false, text: GONE };
    }
  }
  // Named from what the core wrote: the taxpayer is resolved at the write (M4).
  const written = [
    ...new Set(
      result.estimateIds.flatMap((id) => {
        const voce = TAX_VOICES.find((v) => id.endsWith(`-${input.year}-${v}`));
        return voce === undefined
          ? []
          : [id.slice('tax-'.length, -`-${input.year}-${voce}`.length)];
      }),
    ),
  ];
  const names = await nameOf();
  const copied = written.map((id) => names.get(id) ?? 'un appartamento');
  const missing = input.apartments.filter((a) => !written.includes(a.id)).map((a) => a.name);
  return {
    ok: true,
    text: `Copiate le stime del ${before} per ${list(copied)}: controllale. Si annullano da Cronologia.${
      missing.length === 0 ? '' : ` Nel ${before} non c’erano stime per ${list(missing)}.`
    }`,
    ...undoOf(result),
  };
}

/**
 * «Conferma la differenza»: a note on a row in «Discrepanza»; with `change`, «Cambia la nota» of a
 * confirmed row (the same write: the core keeps the id and replaces the note). A row that is no
 * longer one is said and read again (`ok`): the page showed what is not true any more.
 */
export async function confirmDifference(
  io: SettlementIo,
  input: { apartmentId: string; year: string; voce: TaxVoice; note: string; change?: boolean },
): Promise<ActionOutcome> {
  const { change, ...asked } = input;
  const result = await confirmTaxDiscrepancy(
    io.store,
    { ...asked, ...(change === true ? { noteOnly: true } : {}) },
    io.profileId,
    io.clock,
    io.newId,
  );
  if (result.status !== 'refused') {
    if (change !== true)
      return {
        ok: true,
        text: 'Differenza confermata. Si annulla da Cronologia.',
        ...undoOf(result),
      };
    return result.status === 'unchanged'
      ? { ok: true, text: 'La nota è già questa.' }
      : { ok: true, text: 'Nota cambiata. Si annulla da Cronologia.', ...undoOf(result) };
  }
  if (result.reason === 'not-confirmed') {
    return { ok: true, text: 'Questa differenza è cambiata: la pagina è aggiornata.' };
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
    return { ok: true, text: 'Uscita assegnata. Si annulla da Cronologia.', ...undoOf(result) };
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

const REASSIGN_REFUSALS: Record<F24Refusal, string> = {
  'inconsistent-store': BLOCKED,
  'unknown-f24': 'Questa uscita non è più un F24 confermato: la pagina è aggiornata.',
  'unknown-apartment': 'Questo appartamento non c’è più: la pagina è aggiornata.',
  'imu-assigned': 'Questo F24 è su una rata dell’IMU: toglilo prima dalla rata (Cronologia).',
  'tax-assigned': 'Questo F24 è assegnato a una tassa: togli prima l’assegnazione in «Tasse».',
  'payable-linked': 'Questo F24 paga una voce di «Scadenze e pagamenti»: toglilo prima da lì.',
  'recovery-linked': 'Questo F24 è nel recupero dagli inquilini: annulla prima il recupero.',
};

export type Names = ReadonlyMap<string, string>;
const nameOf = (names: Names, id: string): string => names.get(id) ?? id;
const to = (name: string): string => (/^[aeiou]/i.test(name) ? `ad ${name}` : `a ${name}`);

/** Who owes whom for a pair, as the balance says it (`second` owes `first` when positive). */
export function owing(names: Names, first: string, second: string, signed: Cents): string {
  const [a, b] = [nameOf(names, first), nameOf(names, second)];
  return signed === 0
    ? `${a} e ${b} sono pari`
    : signed > 0
      ? `${b} deve ${formatEuro(signed)} ${to(a)}`
      : `${a} deve ${formatEuro(-signed as Cents)} ${to(b)}`;
}

/** What `reassignF24` changes, in the words of the panel: one line for each thing. */
const changeLines = (changes: F24Reassign, names: Names): string[] => [
  ...changes.balance.map(
    (c) =>
      `Saldo tra conti: ${owing(names, c.first, c.second, c.after)} (prima ${
        c.before === 0 ? formatEuro(c.before) : owing(names, c.first, c.second, c.before)
      }).`,
  ),
  `L’F24 passa nelle tasse di ${nameOf(names, changes.to)}.`,
  ...(changes.imuAssignable
    ? ['Potrà essere assegnato a una rata dell’IMU in «Scadenze e pagamenti».']
    : []),
];

/** «Che cosa cambia» of the panel «Cambia appartamento», read from the core; nothing written. */
export async function previewReassign(
  io: SettlementIo,
  input: { transactionId: string; apartmentId: string; names: Names },
): Promise<{ ok: true; lines: string[] } | { ok: false; text: string }> {
  const result = await previewF24Reassign(io.store, input);
  if (result.status === 'refused') return { ok: false, text: REASSIGN_REFUSALS[result.reason] };
  return {
    ok: true,
    lines: result.status === 'preview' ? changeLines(result.changes, input.names) : [],
  };
}

/** «Cambia» of the panel: the F24 goes to another apartment, in one operation Cronologia undoes. */
export async function reassignF24Debit(
  io: SettlementIo,
  input: { transactionId: string; apartmentId: string; names: Names },
): Promise<ActionOutcome> {
  const result = await reassignF24(
    io.store,
    { transactionId: input.transactionId, apartmentId: input.apartmentId },
    io.profileId,
    io.clock,
    io.newId,
  );
  const name = nameOf(input.names, input.apartmentId);
  if (result.status === 'refused') return { ok: false, text: REASSIGN_REFUSALS[result.reason] };
  if (result.status === 'unchanged') return { ok: true, text: `Questo F24 è già di ${name}.` };
  return {
    ok: true,
    text: `F24 passato ${to(name)}. Si annulla da Cronologia.`,
    ...undoOf(result),
  };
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

/** The writes of «Tasse e stime» for `year`, as the app wires them (review C1, M11: tested whole). */
export const taxActions = (
  io: SettlementIo,
  year: string,
): Pick<TaxActions, 'estimate' | 'copy' | 'confirm'> => ({
  estimate: (voce, changes) => saveEstimates(io, { year, voce, changes }),
  copy: (apartments, replace) =>
    copyEstimates(io, { year, apartments, ...(replace === true ? { replace } : {}) }),
  confirm: (apartmentId, voce, note, change) =>
    confirmDifference(io, {
      apartmentId,
      year,
      voce,
      note,
      ...(change === true ? { change } : {}),
    }),
});
