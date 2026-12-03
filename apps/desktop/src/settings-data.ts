/**
 * «Impostazioni» (Figma 18, plan 55): the group, its people, and the numbers the controls use
 * (IMU tolerance, consumption thresholds, legal rates). All typed by the person: no default here.
 * Percentages are basis points.
 */
import {
  ApartmentSchema,
  ConsumptionSettingsSchema,
  LegalRateSchema,
  MalformedJsonError,
  NewerDataError,
  UnreadableRecordsError,
  WorkspaceSchema,
  isFileAccessError,
  liveUsers,
  loadAll,
  loadSettings,
  readJournal,
  saveConsumptionSettings,
  saveLegalRate,
  saveSettings,
} from '@bollette/core';
import type { ConsumptionSettings, Store } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';

export interface Person {
  id: string;
  name: string;
  you: boolean;
  /** When the last operation signed by this person was made; none yet: absent. */
  lastAt?: string;
}

/** The thresholds of one level, in basis points; a metric absent has none. */
export type MetricLimits = NonNullable<ConsumptionSettings['giallo']>;
export interface ThresholdRow {
  /** Absent: the thresholds common to every apartment. */
  apartmentId?: string;
  name: string;
  /** Absent: nothing saved (an apartment then follows the common ones). */
  limits?: { giallo: MetricLimits; rosso: MetricLimits };
}

export interface SettingsView {
  groupName: string;
  dataFormat: number;
  people: Person[];
  imuTolerance: { bp: number; isDefault: boolean };
  /** The common ones first, then one row for each apartment, by name. */
  thresholds: ThresholdRow[];
  /** Newest year first. */
  rates: { year: string; bp: number }[];
}

export type SettingsData =
  ({ status: 'loaded' } & SettingsView) | { status: 'unreachable' | 'unreadable' };

export async function loadSettingsPage(store: Store, userId?: string): Promise<SettingsData> {
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const workspace = WorkspaceSchema.safeParse(await store.readJson('_app/workspace.json'));
    if (!workspace.success) return { status: 'unreadable' };
    const { operations } = await readJournal(store);
    const last = new Map<string, string>();
    for (const { profileId, at } of operations) {
      if (at > (last.get(profileId) ?? '')) last.set(profileId, at);
    }
    const people = (await liveUsers(store))
      .map((user): Person => {
        const lastAt = last.get(user.id);
        return {
          id: user.id,
          name: user.name,
          you: user.id === userId,
          ...(lastAt === undefined ? {} : { lastAt }),
        };
      })
      .sort(
        (a, b) =>
          Number(b.you) - Number(a.you) ||
          a.name.localeCompare(b.name, 'it') ||
          (a.id < b.id ? -1 : 1),
      );
    const saved = (await loadAll(store, 'consumptionSettings', ConsumptionSettingsSchema)).records;
    const limitsOf = (apartmentId?: string): Pick<ThresholdRow, 'limits'> => {
      const one = saved.find((s) => s.apartmentId === apartmentId);
      return one === undefined
        ? {}
        : { limits: { giallo: one.giallo ?? {}, rosso: one.rosso ?? {} } };
    };
    const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records.sort(
      (a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1),
    );
    const { imuToleranceBp } = await loadSettings(store);
    return {
      status: 'loaded',
      groupName: workspace.data.name,
      dataFormat: workspace.data.schemaVersion,
      people,
      imuTolerance: { bp: imuToleranceBp.value, isDefault: imuToleranceBp.isDefault },
      thresholds: [
        { name: 'Tutti gli appartamenti', ...limitsOf() },
        ...apartments.map(({ id, name }) => ({ apartmentId: id, name, ...limitsOf(id) })),
      ],
      rates: (await loadAll(store, 'legalRate', LegalRateSchema)).records
        .map((r) => ({ year: r.year, bp: r.rateBp }))
        .sort((a, b) => (a.year < b.year ? 1 : -1)),
    };
  } catch (error) {
    if (
      error instanceof UnreadableRecordsError ||
      error instanceof MalformedJsonError ||
      isFileAccessError(error)
    )
      return { status: 'unreadable' };
    throw error;
  }
}

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';
const NOTHING: ActionOutcome = { ok: true, text: 'Nessun cambiamento da salvare.' };

/** A folder written by a newer Robin refuses every write: trying again would not help. */
const orNewer = (write: Promise<ActionOutcome>): Promise<ActionOutcome> =>
  write.catch((error: unknown) => {
    if (error instanceof NewerDataError) return { ok: false, text: CHECK };
    throw error;
  });

const said = (
  result: { status: 'saved' } | { status: 'unchanged' } | { status: 'refused'; reason: string },
  done: string,
): ActionOutcome => {
  if (result.status === 'saved') return { ok: true, text: `${done} Si annulla da Notifiche.` };
  if (result.status === 'unchanged') return NOTHING;
  return {
    ok: false,
    text:
      result.reason === 'inconsistent-store'
        ? CHECK
        : result.reason === 'unknown-apartment'
          ? 'Questo appartamento non è più nel gruppo: ricarica la pagina.'
          : 'Controlla i valori: Robin non può salvarli.',
  };
};

/** `null`: back to the value of the start. */
export async function saveImuTolerance(
  io: SettlementIo,
  bp: number | null,
): Promise<ActionOutcome> {
  // Nothing typed over nothing saved: no record of it.
  if (bp === null && (await loadSettings(io.store)).imuToleranceBp.isDefault) return NOTHING;
  return orNewer(
    saveSettings(io.store, { imuToleranceBp: bp }, io.profileId, io.clock, io.newId).then((r) =>
      said(r, 'Tolleranza salvata.'),
    ),
  );
}

/** Replaces both levels of the row: a level with no threshold is not written. */
export async function saveThresholds(
  io: SettlementIo,
  input: { apartmentId?: string; giallo: MetricLimits; rosso: MetricLimits },
): Promise<ActionOutcome> {
  const empty = [input.giallo, input.rosso].every((level) => Object.keys(level).length === 0);
  // An apartment with no threshold is a choice (it leaves the common ones); the common ones are not.
  if (empty && input.apartmentId === undefined) {
    const { records } = await loadAll(io.store, 'consumptionSettings', ConsumptionSettingsSchema);
    if (!records.some((r) => r.apartmentId === undefined)) return NOTHING;
  }
  return orNewer(
    saveConsumptionSettings(
      io.store,
      {
        ...(input.apartmentId === undefined ? {} : { apartmentId: input.apartmentId }),
        ...(Object.keys(input.giallo).length === 0 ? {} : { giallo: input.giallo }),
        ...(Object.keys(input.rosso).length === 0 ? {} : { rosso: input.rosso }),
      },
      io.profileId,
      io.clock,
      io.newId,
    ).then((r) => said(r, 'Soglie salvate.')),
  );
}

export async function saveRate(
  io: SettlementIo,
  input: { year: string; bp: number },
): Promise<ActionOutcome> {
  return orNewer(
    saveLegalRate(
      io.store,
      { year: input.year, rateBp: input.bp },
      io.profileId,
      io.clock,
      io.newId,
    ).then((r) => said(r, 'Tasso legale salvato.')),
  );
}
