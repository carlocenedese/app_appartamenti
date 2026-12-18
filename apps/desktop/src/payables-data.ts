/**
 * «Scadenze e pagamenti» (Figma 15, plan 43): the owner's payables as the core lists them
 * (`loadScadenzario`: IMU rates, condominium and TARI instalments, items typed by hand), each with
 * the names the screen writes. The state and the check are the core's; nothing is decided here.
 * The writes (plan 44) are the core's too, only for the items typed by hand.
 */
import {
  ApartmentSchema,
  ImuYearSchema,
  InstalmentSchema,
  PayableSchema,
  UnreadableRecordsError,
  assignImuF24,
  formatEuro,
  imuYearEffects,
  loadAll,
  loadImuF24sToAssign,
  loadScadenzario,
  repeatPayable,
  savePayable,
  setImuYear,
  setPayablePaid,
} from '@bollette/core';
import type {
  Cents,
  ISODate,
  ImuF24ToAssign,
  ImuYear,
  Instalment,
  Payable,
  PayableItem,
  PayableItemKind,
  PayableKind,
  PayableState,
  RepeatPayableResult,
  SavePayableResult,
  SetPayablePaidResult,
  Store,
} from '@bollette/core';
import { owing } from './taxes-data';
import { undoOf } from './settlement-data';
import type { ActionOutcome } from './settlement-data';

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
  /** Only an IMU rate: whose it is and of which year, for the panel of the IMU (plan 51). */
  imu?: { apartmentIds: string[]; year: string; group: string; index: number };
  dueDate?: ISODate;
  expected?: Cents;
  state: PayableState;
  check?: NonNullable<PayableItem['check']>;
  paidOn?: ISODate;
  /** Only an item typed by hand: what its panels show and send back (plan 44). */
  edit?: {
    apartmentId: string;
    kind: PayableKind;
    repeatYearly: boolean;
    taxVoice?: NonNullable<Payable['taxVoice']>;
    /** Marked «si ripete», and no live item was repeated from it yet. */
    repeatable: boolean;
  };
}

/** The IMU of one apartment and year as typed (plan 51); `group` is an id, never shown. */
export interface ImuYearView {
  /** Of the record, never shown. */
  id: string;
  apartmentId: string;
  year: string;
  group: string;
  annualTotal?: Cents;
  /** In the order of their index, 1 to n. */
  rates: { expected?: Cents; dueDate?: ISODate }[];
}

/** The live IMU years, as the panel reads them. */
export const imuYearsView = (records: readonly ImuYear[]): ImuYearView[] =>
  records
    .filter((y) => y.deleted !== true)
    .map((y) => ({
      id: y.id,
      apartmentId: y.apartmentId,
      year: y.year,
      group: y.f24Group,
      ...(y.annualTotal === undefined ? {} : { annualTotal: y.annualTotal }),
      rates: [...y.rates]
        .sort((a, b) => a.index - b.index)
        .map((r) => ({
          ...(r.expected === undefined ? {} : { expected: r.expected }),
          ...(r.dueDate === undefined ? {} : { dueDate: r.dueDate as ISODate }),
        })),
    }));

/** An F24 that waits for its IMU rate (plan 52): read by the core (`loadImuF24sToAssign`). */
export type F24View = ImuF24ToAssign;

/** The movements `assignImuF24` takes, as the core lists them (plan 84, R-G23). Newest first. */
async function f24sToAssign(store: Store): Promise<F24View[]> {
  const result = await loadImuF24sToAssign(store);
  // The page reads the payables first: a folder to check is refused there already.
  return result.status === 'computed' ? result.f24s : [];
}

export type PayablesData =
  // `apartments`: the ones of the group, by name, for the panel of a new item.
  | {
      status: 'loaded';
      rows: PayableRow[];
      apartments: { id: string; name: string }[];
      imuYears: ImuYearView[];
      f24s: F24View[];
    }
  | { status: 'unreachable' | 'unreadable' | 'inconsistent' };

/** The rows of the screen, in the order of the core (by due date). */
export function payableRows(input: {
  items: readonly PayableItem[];
  apartments: readonly { id: string; name: string }[];
  instalments: readonly Instalment[];
  /** The live items typed by hand. */
  payables: readonly Payable[];
}): PayableRow[] {
  const nameOf = new Map(input.apartments.map((a) => [a.id, a.name]));
  const instalmentOf = new Map(input.instalments.map((i) => [i.id, i]));
  const payableOf = new Map(input.payables.map((p) => [p.id, p]));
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
    const typed = item.source === 'payable' ? payableOf.get(item.id) : undefined;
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
      ...(item.source === 'imu'
        ? (({ group, year, index }) => ({
            imu: { apartmentIds: [...item.apartmentIds], year, group, index },
          }))(imu(item.id))
        : {}),
      ...(item.dueDate === undefined ? {} : { dueDate: item.dueDate }),
      ...(item.expected === undefined ? {} : { expected: item.expected }),
      state: item.state,
      ...(item.check === undefined ? {} : { check: item.check }),
      ...(item.paidOn === undefined ? {} : { paidOn: item.paidOn }),
      ...(typed === undefined
        ? {}
        : {
            edit: {
              apartmentId: typed.apartmentId,
              kind: typed.kind,
              repeatYearly: typed.repeatYearly === true,
              ...(typed.taxVoice === undefined ? {} : { taxVoice: typed.taxVoice }),
              // Both from the core: marked, and no live item repeated from it.
              repeatable: item.repeatYearly === true && item.repeated !== true,
            },
          }),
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
    const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
    return {
      status: 'loaded',
      rows: payableRows({
        items: list.items,
        apartments,
        instalments: (await loadAll(store, 'instalment', InstalmentSchema)).records,
        payables: (await loadAll(store, 'payable', PayableSchema)).records,
      }),
      apartments: apartments
        .map(({ id, name }) => ({ id, name }))
        // As the Home lists them.
        .sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1)),
      imuYears: imuYearsView((await loadAll(store, 'imuYear', ImuYearSchema)).records),
      f24s: await f24sToAssign(store),
    };
  } catch (error) {
    if (error instanceof UnreadableRecordsError) return { status: 'unreadable' };
    throw error;
  }
}

// --- The writes (plan 44) --------------------------------------------------------------------

export interface PayablesIo {
  store: Store;
  profileId: string;
  clock: () => string;
  newId: () => string;
}

/** What the panel of an item holds: every field, because a change sends them all. */
export interface PayableFields {
  apartmentId: string;
  kind: PayableKind;
  dueDate: ISODate;
  expected?: Cents;
  taxYear?: number;
  taxVoice?: NonNullable<Payable['taxVoice']>;
  repeatYearly: boolean;
}

export const AGAIN = 'Non è stato possibile salvare. Riprova tra poco.';
const STALE = 'I dati sono cambiati: riapri «Scadenze e pagamenti» e riprova.';
type Refusal = Extract<
  SavePayableResult | RepeatPayableResult | SetPayablePaidResult,
  { status: 'refused' }
>['reason'];
/** In words for the screen, never the core's text. `AGAIN`: what these panels cannot cause. */
const REFUSALS: Record<Refusal, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'unknown-apartment': 'Questo appartamento non è più nel gruppo: scegline un altro.',
  'unknown-payable': STALE,
  'bad-amount': 'L’importo deve essere maggiore di zero.',
  'bad-year': 'L’anno non è valido.',
  'bad-voice': AGAIN,
  'not-repeating': STALE,
  'already-repeated': 'La voce dell’anno dopo c’è già.',
  'already-paid': 'Questa voce è già segnata pagata.',
  'unknown-transaction': AGAIN,
  'transaction-not-classified': AGAIN,
  'transaction-used': AGAIN,
  'bad-date': AGAIN,
  'date-and-transaction': AGAIN,
};
const refused = (reason: Refusal): ActionOutcome => ({ ok: false, text: REFUSALS[reason] });
/** A cedolare or a registro is its own voce of the tax table (R303): none is chosen for it. */
export const ownVoice = (kind: string): boolean => kind === 'cedolare' || kind === 'registro';
const who = (io: PayablesIo) => [io.profileId, io.clock, io.newId] as const;

/** `savePayable` drops what is absent: every field goes, and a kind that is its own voce has none. */
const toInput = (fields: PayableFields) => ({
  apartmentId: fields.apartmentId,
  kind: fields.kind,
  dueDate: fields.dueDate,
  ...(fields.expected === undefined ? {} : { expected: fields.expected }),
  ...(fields.taxYear === undefined ? {} : { taxYear: fields.taxYear }),
  ...(fields.taxVoice === undefined || ownVoice(fields.kind) ? {} : { taxVoice: fields.taxVoice }),
  ...(fields.repeatYearly ? { repeatYearly: true as const } : {}),
});

const livePayable = async (io: PayablesIo, id: string): Promise<Payable | undefined> =>
  (await loadAll(io.store, 'payable', PayableSchema)).records.find((p) => p.id === id);

/** «Aggiungi voce». The same item twice is said, not written (the core answers `unchanged`). */
export async function addPayable(io: PayablesIo, fields: PayableFields): Promise<ActionOutcome> {
  const result = await savePayable(io.store, toInput(fields), ...who(io));
  if (result.status === 'refused') return refused(result.reason);
  return result.status === 'unchanged'
    ? { ok: false, text: 'Questa voce c’è già.' }
    : { ok: true, text: 'Voce aggiunta.', ...undoOf(result) };
}

/** «Modifica»: the item as the panel holds it. An id that is not live is never created here. */
export async function editPayable(
  io: PayablesIo,
  id: string,
  fields: PayableFields,
): Promise<ActionOutcome> {
  if ((await livePayable(io, id)) === undefined) return { ok: false, text: STALE };
  const result = await savePayable(io.store, { id, ...toInput(fields) }, ...who(io));
  if (result.status === 'refused') return refused(result.reason);
  return result.status === 'unchanged'
    ? { ok: false, text: 'Niente da salvare: la voce è già così.' }
    : { ok: true, text: 'Voce salvata.', ...undoOf(result) };
}

/** «Inserisci importo»: the record as it is now, with the amount typed. */
export async function setPayableAmount(
  io: PayablesIo,
  id: string,
  expected: Cents,
): Promise<ActionOutcome> {
  const now = await livePayable(io, id);
  if (now === undefined) return { ok: false, text: STALE };
  const result = await savePayable(
    io.store,
    {
      id,
      ...toInput({ ...now, repeatYearly: now.repeatYearly === true }),
      expected,
    },
    ...who(io),
  );
  if (result.status === 'refused') return refused(result.reason);
  return result.status === 'unchanged'
    ? { ok: false, text: 'Niente da salvare: la voce è già così.' }
    : { ok: true, text: 'Importo salvato.', ...undoOf(result) };
}

/** «Segna pagata» on a day: no receipt and no movement (plan 44, R-G16). */
export async function markPayablePaid(
  io: PayablesIo,
  id: string,
  on: ISODate,
): Promise<ActionOutcome> {
  const result = await setPayablePaid(io.store, { payableId: id, date: on }, ...who(io));
  return result.status === 'refused'
    ? refused(result.reason)
    : { ok: true, text: 'Voce segnata pagata. Si annulla da Cronologia.', ...undoOf(result) };
}

/** «Ripeti»: the item of the year after, with the date (and amount, year) the person typed. */
export async function repeatPayableItem(
  io: PayablesIo,
  id: string,
  next: { dueDate: ISODate; expected?: Cents; taxYear?: number },
): Promise<ActionOutcome> {
  const result = await repeatPayable(io.store, { payableId: id, ...next }, ...who(io));
  return result.status === 'refused'
    ? refused(result.reason)
    : { ok: true, text: 'Voce ripetuta: la nuova è nell’elenco.', ...undoOf(result) };
}

// --- The IMU of the year (plan 51) ---------------------------------------------------------------

/** What the panel «IMU dell'anno» holds: one apartment and one year, one operation. */
export interface ImuYearFields {
  apartmentId: string;
  /** For the answer only. */
  apartment: string;
  year: string;
  group: string;
  annualTotal?: Cents;
  rates: { expected?: Cents; dueDate?: ISODate }[];
}

const IMU_INPUT = (fields: ImuYearFields) => ({
  apartmentId: fields.apartmentId,
  year: fields.year,
  f24Group: fields.group,
  ...(fields.annualTotal === undefined ? {} : { annualTotal: fields.annualTotal }),
  rates: fields.rates.map((r, i) => ({ index: i + 1, ...r })),
});

const RATE_WORDS = {
  attesa: 'in attesa',
  'importo-mancante': 'senza importo atteso',
  pagata: 'pagata',
  'da-riconciliare': 'da riconciliare',
} as const;

/** What a save would move in rates with an F24 and in the balance, in words (#56); nothing written. */
export async function previewImuYear(io: PayablesIo, fields: ImuYearFields): Promise<string[]> {
  const { rates, balance } = await imuYearEffects(io.store, IMU_INPUT(fields));
  if (rates.length === 0 && balance.length === 0) return [];
  const names = new Map(
    (await loadAll(io.store, 'apartment', ApartmentSchema)).records.map((a) => [a.id, a.name]),
  );
  const expected = (e: Cents | undefined) => (e === undefined ? 'senza importo' : formatEuro(e));
  return [
    ...rates.map((r) => {
      const [b, a] = [r.before, r.after];
      const moved =
        b.expected === a.expected
          ? []
          : [`l’atteso passa da ${expected(b.expected)} a ${expected(a.expected)}`];
      const state =
        b.status === a.status
          ? `la rata resta «${RATE_WORDS[a.status]}»`
          : `la rata diventa «${RATE_WORDS[a.status]}» (prima «${RATE_WORDS[b.status]}»)`;
      return `La rata ${String(r.rateIndex)} del ${r.year} ha già il suo F24 (${formatEuro(r.paid)}): ${[...moved, state].join(' e ')}.`;
    }),
    ...balance.map(
      (c) =>
        `Saldo tra conti: ${owing(names, c.first, c.second, c.after)} (prima ${owing(names, c.first, c.second, c.before)}).`,
    ),
  ];
}

/**
 * «Salva» of «IMU dell'anno». The fields have checked year, dates and amounts: the core does not
 * refuse them all by name.
 */
export async function saveImuYear(io: PayablesIo, fields: ImuYearFields): Promise<ActionOutcome> {
  const result = await setImuYear(io.store, IMU_INPUT(fields), ...who(io));
  if (result.status === 'saved') {
    // With an F24 on a rate the core refuses an undo that changes group or rates, but accepts one
    // of what it just moved (#56, D5): `changed` is only there then.
    return {
      ok: true,
      text: `IMU del ${fields.year} salvata per ${fields.apartment}.${result.changed === undefined ? '' : ' Si annulla da Cronologia.'}`,
      ...(result.changed === undefined ? {} : undoOf(result)),
    };
  }
  if (result.status === 'unchanged') {
    return { ok: false, text: 'Niente da salvare: l’IMU è già così.' };
  }
  const texts: Record<typeof result.reason, string> = {
    'inconsistent-store': REFUSALS['inconsistent-store'],
    'unknown-apartment': REFUSALS['unknown-apartment'],
    'bad-rates': 'Gli importi devono essere maggiori di zero.',
    // The panel holds the rates to those of the group: only a page read before a change gets here.
    'rates-mismatch': STALE,
    'mixed-taxpayers':
      'Un F24 è di un solo contribuente: scegli un appartamento dello stesso locatore o un F24 a parte.',
    // The ids of the records are never shown.
    'has-dependents':
      'Una rata di quest’anno ha già il suo F24: si cambiano importi e scadenze, non il numero di rate né con chi è pagata.',
  };
  return { ok: false, text: texts[result.reason] };
}

// --- The F24 of an IMU rate (plan 52) -------------------------------------------------------------

/** «Assegna» of «Assegna F24»: one movement to one rate, one operation. */
export async function assignF24(
  io: PayablesIo,
  input: {
    transactionId: string;
    group: string;
    year: string;
    index: number;
    remember: boolean;
  },
): Promise<ActionOutcome> {
  const result = await assignImuF24(
    io.store,
    {
      transactionId: input.transactionId,
      f24Group: input.group,
      year: input.year,
      rateIndex: input.index,
      rememberRule: input.remember,
    },
    ...who(io),
  );
  if (result.status === 'assigned') {
    return {
      ok: true,
      text: 'F24 assegnato alla rata. Si annulla da Cronologia.',
      ...undoOf(result),
    };
  }
  // True, and the page that offered it is old: it rereads.
  if (result.status === 'unchanged') {
    return { ok: true, text: 'Questo F24 è già assegnato a questa rata.' };
  }
  const used = 'Questo movimento paga già un’altra voce.';
  const texts: Record<typeof result.reason, string> = {
    'inconsistent-store': REFUSALS['inconsistent-store'],
    // The list is of the page as it was read: someone assigned or classified it since.
    'not-imu-candidate': STALE,
    'unknown-rate': STALE,
    'payer-not-in-group': STALE,
    'rate-already-paid': 'Questa rata ha già il suo F24: riapri «Scadenze e pagamenti».',
    'payable-linked': used,
    'tax-assigned': used,
    'rule-conflict-dates':
      'Per questo conto è già ricordato un altro gruppo da una data uguale o successiva: togli la spunta «Ricorda» e assegna solo questo F24.',
  };
  return { ok: false, text: texts[result.reason] };
}
