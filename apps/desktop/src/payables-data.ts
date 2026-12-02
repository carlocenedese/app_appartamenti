/**
 * «Scadenze e pagamenti» (Figma 15, plan 43): the owner's payables as the core lists them
 * (`loadScadenzario`: IMU rates, condominium and TARI instalments, items typed by hand), each with
 * the names the screen writes. The state and the check are the core's; nothing is decided here.
 */
import {
  ApartmentSchema,
  InstalmentSchema,
  UnreadableRecordsError,
  loadAll,
  loadScadenzario,
} from '@bollette/core';
import type {
  Cents,
  ISODate,
  Instalment,
  PayableItem,
  PayableItemKind,
  PayableState,
  Store,
} from '@bollette/core';

export interface PayableRow {
  /** `<source>:<id>`: one row, whatever its source. */
  key: string;
  /** With `id`, what the core's writes take (only an item typed by hand is written). */
  source: PayableItem['source'];
  id: string;
  kind: PayableItemKind;
  /** Which rate of how many, and of which year («2026», «2026-27»). */
  rate?: { index: number; count: number; label: string };
  /** The year chosen for an item typed by hand. */
  taxYear?: number;
  /** The names of its apartments still in the group, in the order of the core. */
  apartments: string[];
  /** The `locatore` of those apartments (personal data: shown, never logged). */
  taxpayers: string[];
  /** One notice for several apartments. */
  shared: boolean;
  dueDate?: ISODate;
  expected?: Cents;
  state: PayableState;
  check?: NonNullable<PayableItem['check']>;
  paidOn?: ISODate;
}

export type PayablesData =
  | { status: 'loaded'; rows: PayableRow[] }
  | { status: 'unreachable' | 'unreadable' | 'inconsistent' };

/** The rows of the screen, in the order of the core (by due date). */
export function payableRows(input: {
  items: readonly PayableItem[];
  apartments: readonly { id: string; name: string }[];
  instalments: readonly Instalment[];
}): PayableRow[] {
  const nameOf = new Map(input.apartments.map((a) => [a.id, a.name]));
  const instalmentOf = new Map(input.instalments.map((i) => [i.id, i]));
  // `<f24Group>/<year>/<rateIndex>`: the group may hold a slash, year and rate never do.
  const imu = (id: string): { group: string; year: string; index: number } => {
    const parts = id.split('/');
    return {
      group: parts.slice(0, -2).join('/'),
      year: parts.at(-2) ?? '',
      index: Number(parts.at(-1)),
    };
  };
  const ratesOf = new Map<string, number>();
  for (const item of input.items) {
    if (item.source !== 'imu') continue;
    const { group, year } = imu(item.id);
    const key = `${group}\u0000${year}`;
    ratesOf.set(key, (ratesOf.get(key) ?? 0) + 1);
  }
  return input.items.map((item): PayableRow => {
    const record = item.source === 'instalment' ? instalmentOf.get(item.id) : undefined;
    const rate =
      item.source === 'imu'
        ? (({ group, year, index }) => ({
            index,
            count: ratesOf.get(`${group}\u0000${year}`) ?? 1,
            label: year,
          }))(imu(item.id))
        : record === undefined
          ? undefined
          : { index: record.rateIndex, count: record.rateCount, label: record.esercizio };
    return {
      key: `${item.source}:${item.id}`,
      source: item.source,
      id: item.id,
      kind: item.kind,
      ...(rate === undefined ? {} : { rate }),
      ...(item.taxYear === undefined ? {} : { taxYear: item.taxYear }),
      apartments: item.apartmentIds.flatMap((id) => nameOf.get(id) ?? []),
      taxpayers: item.taxpayers,
      shared: record?.shared !== undefined,
      ...(item.dueDate === undefined ? {} : { dueDate: item.dueDate }),
      ...(item.expected === undefined ? {} : { expected: item.expected }),
      state: item.state,
      ...(item.check === undefined ? {} : { check: item.check }),
      ...(item.paidOn === undefined ? {} : { paidOn: item.paidOn }),
    };
  });
}

/** Reads the list from the folder. Writes nothing. */
export async function loadPayables(store: Store, query: { today: ISODate }): Promise<PayablesData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    // The «in scadenza» window is the core's own default: no number of days here.
    const list = await loadScadenzario(store, query);
    if (list.status === 'refused') return { status: 'inconsistent' };
    return {
      status: 'loaded',
      rows: payableRows({
        items: list.items,
        apartments: (await loadAll(store, 'apartment', ApartmentSchema)).records,
        instalments: (await loadAll(store, 'instalment', InstalmentSchema)).records,
      }),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}
