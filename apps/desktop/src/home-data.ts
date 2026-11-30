/**
 * What the frame and the Home read from the folder of the group: the apartments, the name of who
 * is using the app and the dashboard of the core. It reads only. What stops it comes back as a
 * status for the error screen; any other failure of the folder throws, and counts as unreachable.
 */
import {
  ApartmentSchema,
  UnreadableRecordsError,
  isoDate,
  liveUsers,
  loadAll,
  loadDashboard,
} from '@bollette/core';
import type { ApartmentDashboard, SettlementStatusRow, Store } from '@bollette/core';

export type HomeData =
  | {
      status: 'loaded';
      /** The live apartments, by name. */
      apartments: { id: string; name: string }[];
      userName?: string;
      dashboard: { apartments: ApartmentDashboard[]; settlements: SettlementStatusRow[] };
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
    const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1));
    const userName = (await liveUsers(store)).find((user) => user.id === input.userId)?.name;
    return {
      status: 'loaded',
      apartments,
      ...(userName === undefined ? {} : { userName }),
      dashboard: { apartments: dashboard.apartments, settlements: dashboard.settlements },
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}
