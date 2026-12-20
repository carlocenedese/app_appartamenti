/**
 * What the frame and the Home read from the folder of the group: the apartments, the name of who
 * is using the app and the dashboard of the core. It reads only. What stops it comes back as a
 * status for the error screen; any other failure of the folder throws, and counts as unreachable.
 */
import {
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  UnreadableRecordsError,
  bedsAt,
  isoDate,
  liveUsers,
  loadAll,
  loadAvatars,
  loadCashBalances,
  loadDashboard,
  contractPeriods,
} from '@bollette/core';
import type {
  Apartment,
  ApartmentDashboard,
  AvatarLook,
  Cents,
  Contract,
  PeriodSplit,
  SettlementStatusRow,
  Store,
  YearMonth,
} from '@bollette/core';
import { rentGrid, rentRecords } from './rent-data';
import { stayFilesToFix, unsignedStays } from './tenant-folder-data';

/** A count the Home adds to the core's: the stays whose signed deposit form is missing. */
const UNSIGNED = 'modulo:firmato-mancante';
const TO_FIX = 'modulo:file-da-sistemare';

/** What the card and the row of an apartment say about it, for the month of today (plan 35). */
export interface ApartmentFacts {
  id: string;
  locatore: string;
  /** The beds of the month (`bedsAt`: a change «valido dal» counts from its month). */
  posti: number;
  /** The tenancies that hold the month. */
  tenants: number;
  /** The type of each contract that holds the month. */
  contractTypes: Contract['type'][];
  /**
   * The settlement periods in course, as the dashboard has them (R316), with their months over
   * the contracts that give them; only the label when no contract can be read.
   */
  periods: {
    label: string;
    settlement?: Contract['settlement'];
    from?: YearMonth;
    to?: YearMonth;
    /** A part of a split period (R550), to name it in English (R595). */
    split?: PeriodSplit;
  }[];
}

export type HomeData =
  | {
      status: 'loaded';
      /** The live apartments, by name. */
      apartments: { id: string; name: string }[];
      userName?: string;
      dashboard: { apartments: ApartmentDashboard[]; settlements: SettlementStatusRow[] };
      /** In the order of `apartments`. */
      facts: ApartmentFacts[];
      /** R518: «n su m in regola» of «Affitti» (`grid.regular`), summed over the apartments. */
      rents: { n: number; of: number };
      /** #35: the cash balance of each apartment with an account, by id; none for the others. */
      cash?: Record<string, Cents>;
      /** R566: the images saved, by `avatarKey`; the others have `defaultLook`. */
      avatars?: Map<string, AvatarLook>;
    }
  /**
   * `unreachable`: no group in the folder (not synchronised, moved); `inconsistent`: an operation
   * left half done, the core refuses to count; `unreadable`: records that do not read.
   */
  | { status: 'unreachable' | 'inconsistent' | 'unreadable' };

export async function loadHomeData(
  store: Store,
  input: { today: string; userId?: string },
): Promise<HomeData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    // No `taxYear`: with it every apartment has taxes «da verificare» all year long (five rows from
    // the day it is created), so the Home would never be in order. They stay on «Tasse e stime» (R416).
    const dashboard = await loadDashboard(store, { today: isoDate(input.today) });
    if (dashboard.status === 'refused') return { status: 'inconsistent' };
    const balances = await loadCashBalances(store);
    if (balances.status === 'refused') return { status: 'inconsistent' };
    const records = (await loadAll(store, 'apartment', ApartmentSchema)).records.sort(
      (a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1),
    );
    const apartments = records.map(({ id, name }) => ({ id, name }));
    const facts = await apartmentFacts(
      store,
      records,
      dashboard.settlements,
      input.today.slice(0, 7) as YearMonth,
    );
    // The signed forms are on the disk, not in the core: counted here, in the core's words (plan 75).
    for (const stay of await unsignedStays(store, input.today.slice(0, 7) as YearMonth)) {
      const counts = dashboard.apartments.find((a) => a.apartmentId === stay.apartmentId)?.counts;
      if (counts !== undefined) counts[UNSIGNED] = (counts[UNSIGNED] ?? 0) + 1;
    }
    for (const { stay, count } of await stayFilesToFix(
      store,
      input.today.slice(0, 7) as YearMonth,
    )) {
      const counts = dashboard.apartments.find((a) => a.apartmentId === stay.apartmentId)?.counts;
      if (counts !== undefined) counts[TO_FIX] = (counts[TO_FIX] ?? 0) + count;
    }
    // R518: the «n su m in regola» of each «Affitti» (`rentGrid`), from records read once (M7).
    const rents = { n: 0, of: 0 };
    const read = await rentRecords(store);
    for (const apartment of records) {
      const { regular } = rentGrid({ apartment, today: isoDate(input.today), ...read });
      rents.n += regular.n;
      rents.of += regular.of;
    }
    const userName = (await liveUsers(store)).find((user) => user.id === input.userId)?.name;
    return {
      status: 'loaded',
      apartments,
      ...(userName === undefined ? {} : { userName }),
      dashboard: { apartments: dashboard.apartments, settlements: dashboard.settlements },
      facts,
      rents,
      cash: Object.fromEntries(balances.balances),
      avatars: await loadAvatars(store),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}

async function apartmentFacts(
  store: Store,
  apartments: readonly Apartment[],
  settlements: readonly SettlementStatusRow[],
  month: YearMonth,
): Promise<ApartmentFacts[]> {
  const contracts = (await loadAll(store, 'contract', ContractSchema)).records;
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  const holds = (from: string, to: string | undefined): boolean =>
    from <= month && (to === undefined || month <= to);
  return apartments.map((apartment) => {
    const own = contracts.filter((c) => c.apartmentId === apartment.id);
    // A contract the settlement cannot read is left out: the dashboard says it already.
    const all = contractPeriods(own, apartment.annualitaStart, tenancies, { skipUnreadable: true });
    const periods = settlements
      .filter((s) => s.apartmentId === apartment.id)
      .map(({ periodLabel }): ApartmentFacts['periods'][number] => {
        const found = all.filter((p) => p.label === periodLabel);
        const [first] = found;
        // Not reached today (the dashboard takes its labels from the same contracts): kept so a
        // label is never dropped.
        if (first === undefined) return { label: periodLabel };
        // The way of settling of a contract that holds the month, when two contracts differ.
        const inMonth = found.find((p) => p.from <= month && month <= p.to) ?? first;
        return {
          label: periodLabel,
          settlement: inMonth.settlement,
          from: found.reduce((min, p) => (p.from < min ? p.from : min), first.from),
          to: found.reduce((max, p) => (p.to > max ? p.to : max), first.to),
          ...(first.split === undefined ? {} : { split: first.split }),
        };
      });
    return {
      id: apartment.id,
      locatore: apartment.locatore,
      posti: bedsAt(apartment, month).posti,
      tenants: tenancies.filter((t) => t.apartmentId === apartment.id && holds(t.from, t.to))
        .length,
      contractTypes: own.filter((c) => holds(c.start, c.end)).map((c) => c.type),
      periods,
    };
  });
}
