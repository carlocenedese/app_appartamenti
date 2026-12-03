/**
 * «Tasse e stime» (Figma 17, plan 49; spec §34): for each taxpayer the table the core computes
 * (`loadTaxTable`): estimate, paid, still expected, difference and state of five voci. Nothing is
 * summed or decided here: the state and the difference are the core's, the view only names the
 * apartments. Read only: the writes come with the next plan.
 */
import {
  ApartmentSchema,
  ImuYearSchema,
  TaxEstimateSchema,
  UnreadableRecordsError,
  loadAll,
  loadTaxTable,
} from '@bollette/core';
import type {
  Cents,
  ISODate,
  Store,
  TaxReason,
  TaxRowState,
  TaxVoice,
  TaxYearWarning,
  TaxpayerTable,
} from '@bollette/core';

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
  proposals: { apartment: string; amount: Cents }[];
}

export interface TaxpayerView {
  /** The `locatore` of its apartments (personal data: shown, never logged). */
  taxpayer: string;
  /** The names of its apartments, in the order of the Home. */
  apartments: string[];
  rows: TaxLine[];
  /** The start-of-year warning of the core: no estimate at all in the year of today. */
  noEstimates: boolean;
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
}): TaxpayerView[] {
  const nameOf = new Map(input.apartments.map((a) => [a.id, a.name]));
  const name = (id: string): string => nameOf.get(id) ?? '';
  return input.tables.map((table) => ({
    taxpayer: table.taxpayer,
    apartments: table.apartmentIds.map(name).sort((a, b) => a.localeCompare(b, 'it')),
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
        .map((p) => ({ apartment: name(p.apartmentId), amount: p.amount }))
        .sort((a, b) => a.apartment.localeCompare(b.apartment, 'it')),
    })),
    // The warning names the apartments of one taxpayer: the same ones, the same taxpayer.
    noEstimates: input.warnings.some(
      (w) => w.apartmentIds.join('\u0000') === table.apartmentIds.join('\u0000'),
    ),
  }));
}

/** The years to choose from: the one of today and every year with an estimate or an IMU year. */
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
    return {
      status: 'loaded',
      year,
      thisYear,
      years: taxYears(thisYear, [
        year,
        ...(await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records.map((e) => e.year),
        ...(await loadAll(store, 'imuYear', ImuYearSchema)).records.map((y) => y.year),
      ]),
      tables: taxesView({
        tables: result.tables,
        warnings: result.warnings,
        apartments: (await loadAll(store, 'apartment', ApartmentSchema)).records,
      }),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}
