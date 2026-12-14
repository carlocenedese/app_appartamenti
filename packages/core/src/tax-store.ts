/**
 * Writing «Tasse e stime» (plan 10): the start-of-year estimate typed by user1 (`setTaxEstimate`),
 * the copy of the year before on an explicit command (`copyPreviousTaxYear`), and a «tasse» debit
 * assigned to cedolare or registro (`assignTaxPayment`). Each write is one operation of the
 * journal, nothing written while `checkConsistency` reports a problem (R113), nothing for the
 * same request on the same state, no amount or name in a summary.
 */
import { commitChange, operationsInForce, writesBlocked } from './journal';
import type { Operation } from './journal';
import { payableExpectedItems } from './payables';
import { compareText } from './text';
import {
  TAX_DISCREPANCY_TOLERANCE,
  taxDebits,
  taxTable,
  taxYearWarnings,
  taxpayerOf,
  withStartOfYear,
} from './taxes';
import type { LoadedTaxpayerTable, TaxYearWarning } from './taxes';
import {
  ApartmentSchema,
  BankTransactionSchema,
  ContractSchema,
  ImuYearSchema,
  InstalmentSchema,
  MovementClassSchema,
  PayableSchema,
  RentYearSchema,
  TaxConfirmationSchema,
  TaxEstimateSchema,
  TaxPaymentSchema,
  TaxVoiceSchema,
  TenantRecoverySchema,
  YearSchema,
} from './model';
import type { Apartment, Contract, TaxEstimate, TaxPayment, TaxVoice } from './model';
import type { Cents } from './money';
import { parseOrThrow } from './parse';
import type { ISODate } from './period';
import { loadPaidMatches } from './match-store';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { loadSettings } from './settings-store';

/** The live `taxPayment`s on these movements, sorted ids (as `payablesUsing`, plan 9). */
export async function taxPaymentsUsing(
  store: Store,
  transactionIds: readonly string[],
): Promise<string[]> {
  return (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records
    .filter((p) => transactionIds.includes(p.transactionId))
    .map((p) => p.id)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export type EstimateSource = 'typed' | 'copied';

/**
 * #52: for each live estimate id, the kind of the last operation on its file (highest `rev`) that
 * is no undo and is not undone: `tax.copy` is `copied` (from the year before), any other `typed`;
 * none found (unreadable journal): absent. Read-only, nothing is written.
 */
export function estimateSources(
  operations: readonly Operation[],
  estimates: readonly TaxEstimate[],
): Map<string, EstimateSource> {
  const sources = new Map<string, EstimateSource>();
  const top = new Map<string, number>();
  const idOf = new Map(estimates.map((e) => [recordPath('taxEstimate', e.id), e.id]));
  for (const operation of operationsInForce(operations)) {
    for (const change of operation.changes) {
      const id = idOf.get(change.path);
      const rev = id === undefined ? undefined : TaxEstimateSchema.safeParse(change.after);
      if (id !== undefined && rev?.success === true && rev.data.rev > (top.get(id) ?? 0)) {
        top.set(id, rev.data.rev);
        sources.set(id, operation.kind === 'tax.copy' ? 'copied' : 'typed');
      }
    }
  }
  return sources;
}

export interface SetTaxEstimateInput {
  apartmentId: string;
  year: string;
  voce: TaxVoice;
  amount: Cents;
}

export type SetTaxEstimateResult =
  | { status: 'saved'; operationId: string; estimateId: string }
  | { status: 'unchanged'; estimateId: string }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'unknown-apartment' | 'bad-year' | 'bad-voce' | 'bad-amount';
    };

const liveApartment = async (store: Store, id: string): Promise<boolean> =>
  (await loadAll(store, 'apartment', ApartmentSchema)).records.some((a) => a.id === id);

const withDeleted = { includeDeleted: true };

/**
 * Creates or updates `tax-<apartmentId>-<year>-<voce>` (a new `rev`; a deleted one comes back) in
 * one `tax.estimate` operation (R211). Refused without writing, in this order:
 * `inconsistent-store`; `unknown-apartment` (absent or deleted); `bad-year` (not `AAAA`);
 * `bad-voce`; `bad-amount` (not a whole number of cents ≥ 0). The same amount is `unchanged`.
 */
export async function setTaxEstimate(
  store: Store,
  input: SetTaxEstimateInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<SetTaxEstimateResult> {
  const refuse = (reason: Extract<SetTaxEstimateResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  if (!(await liveApartment(store, input.apartmentId))) return refuse('unknown-apartment');
  if (!YearSchema.safeParse(input.year).success) return refuse('bad-year');
  if (!TaxVoiceSchema.safeParse(input.voce).success) return refuse('bad-voce');
  if (!Number.isSafeInteger(input.amount) || input.amount < 0) return refuse('bad-amount');
  const id = `tax-${input.apartmentId}-${input.year}-${input.voce}`;
  const before = (await loadAll(store, 'taxEstimate', TaxEstimateSchema, withDeleted)).records.find(
    (e) => e.id === id,
  );
  const record = (rev: number) =>
    parseOrThrow(TaxEstimateSchema, { id, v: 1, rev, ...input }, 'taxEstimate');
  if (
    before !== undefined &&
    before.deleted !== true &&
    JSON.stringify(record(before.rev)) === JSON.stringify(before)
  ) {
    return { status: 'unchanged', estimateId: id };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'tax.estimate',
      apartmentId: input.apartmentId,
      summary: 'Aggiornata una stima delle tasse.',
      changes: [
        {
          path: recordPath('taxEstimate', id),
          before,
          after: record((before?.rev ?? 0) + 1),
        },
      ],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id, estimateId: id };
}

export interface SetTaxEstimatesInput {
  year: string;
  voce: TaxVoice;
  /** One for each apartment; without `amount` its estimate is taken away (plan 63). */
  estimates: { apartmentId: string; amount?: Cents }[];
}

export type SetTaxEstimatesResult =
  | { status: 'saved'; operationId: string; estimateIds: string[] }
  | { status: 'unchanged' }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'bad-estimates'
        | 'unknown-apartment'
        | 'bad-year'
        | 'bad-voce'
        | 'bad-amount';
    };

/**
 * The estimates of one voce and year for several apartments (plan 84, R-G21), in one
 * `tax.estimate` operation: undone together. Each is written as `setTaxEstimate` writes it, and
 * one without `amount` is marked `deleted` (as `removeRecord`); the same amount, or taking away an
 * estimate that is not there, is no change. Refused without writing, in this order:
 * `inconsistent-store`; `bad-estimates` (none, or an apartment twice); `unknown-apartment`;
 * `bad-year`; `bad-voce`; `bad-amount`. Nothing to change is `unchanged`; `estimateIds` are the
 * changed ones, in the order given.
 */
export async function setTaxEstimates(
  store: Store,
  input: SetTaxEstimatesInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<SetTaxEstimatesResult> {
  const refuse = (reason: Extract<SetTaxEstimatesResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const flats = input.estimates.map((e) => e.apartmentId);
  if (flats.length === 0 || new Set(flats).size !== flats.length) return refuse('bad-estimates');
  const apartments = new Set(
    (await loadAll(store, 'apartment', ApartmentSchema)).records.map((a) => a.id),
  );
  if (flats.some((id) => !apartments.has(id))) return refuse('unknown-apartment');
  if (!YearSchema.safeParse(input.year).success) return refuse('bad-year');
  if (!TaxVoiceSchema.safeParse(input.voce).success) return refuse('bad-voce');
  if (
    input.estimates.some(
      (e) => e.amount !== undefined && !(Number.isSafeInteger(e.amount) && e.amount >= 0),
    )
  ) {
    return refuse('bad-amount');
  }
  const all = (await loadAll(store, 'taxEstimate', TaxEstimateSchema, withDeleted)).records;
  type Change = { id: string; path: string; before: unknown; after: unknown };
  const changes = input.estimates.flatMap(({ apartmentId, amount }): Change[] => {
    const id = `tax-${apartmentId}-${input.year}-${input.voce}`;
    const before = all.find((e) => e.id === id);
    const live = before !== undefined && before.deleted !== true ? before : undefined;
    if (amount === undefined) {
      return live === undefined
        ? []
        : [{ id, path: recordPath('taxEstimate', id), before, after: undefined }];
    }
    if (live?.amount === amount) return [];
    const after = parseOrThrow(
      TaxEstimateSchema,
      {
        id,
        v: 1,
        rev: (before?.rev ?? 0) + 1,
        apartmentId,
        year: input.year,
        voce: input.voce,
        amount,
      },
      'taxEstimate',
    );
    return [{ id, path: recordPath('taxEstimate', id), before, after }];
  });
  if (changes.length === 0) return { status: 'unchanged' };
  const [only] = flats;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'tax.estimate',
      ...(flats.length === 1 && only !== undefined ? { apartmentId: only } : {}),
      summary:
        changes.length === 1
          ? 'Aggiornata una stima delle tasse.'
          : 'Aggiornate le stime delle tasse.',
      changes: changes.map(({ path, before, after }) => ({ path, before, after })),
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id, estimateIds: changes.map((c) => c.id) };
}

export type CopyPreviousTaxYearResult =
  | { status: 'copied'; operationId: string; estimateIds: string[] }
  | { status: 'unchanged'; estimateIds: string[] }
  | {
      status: 'refused';
      reason: 'inconsistent-store' | 'bad-year' | 'unknown-apartment' | 'nothing-to-copy';
    }
  /** The apartments that have a live estimate in the year already, sorted (R518). */
  | { status: 'refused'; reason: 'year-not-empty'; apartmentIds: string[] };

/**
 * Copies into `year` the live estimates of `year − 1` of `apartmentId`, of every live apartment of
 * the taxpayer of `taxpayerOf` (an apartment id, plan 84: never a name), or of every live
 * apartment, in one `tax.copy` operation; values as they are, nothing computed (section 34:
 * proposed, never automatic; R211). Refused without writing: `inconsistent-store`; `bad-year`
 * (not `AAAA`, or `0000`); `unknown-apartment`; `year-not-empty` (one of those apartments already
 * has a live estimate in `year`, with their ids: nothing is overwritten unless asked);
 * `nothing-to-copy`. Run again on the same state (the live estimates of `year` of those apartments
 * are exactly the copies) it is `unchanged`. A copied record deleted by an undo comes back with a
 * new `rev`. With `replace` (R518, answer 23 of user1: «se decido di copiare una stima usa
 * effettivamente la copia») each copy takes the place of the estimate of its apartment and voce in
 * `year`, kept in the journal and undone with the copy; an estimate of `year` with nothing to copy
 * over it stays; copies equal to what is there are no change (`unchanged` when none changes).
 */
export async function copyPreviousTaxYear(
  store: Store,
  input: { year: string; apartmentId?: string; taxpayerOf?: string; replace?: boolean },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<CopyPreviousTaxYearResult> {
  const refuse = (
    reason: Exclude<
      Extract<CopyPreviousTaxYearResult, { status: 'refused' }>['reason'],
      'year-not-empty'
    >,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  if (!YearSchema.safeParse(input.year).success || input.year === '0000') {
    return refuse('bad-year');
  }
  const live = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const apartments = live.map((a) => a.id);
  const asked = input.apartmentId ?? input.taxpayerOf;
  if (asked !== undefined && !apartments.includes(asked)) return refuse('unknown-apartment');
  const taxpayer = live.find((a) => a.id === input.taxpayerOf);
  const targets = new Set(
    input.apartmentId !== undefined
      ? [input.apartmentId]
      : taxpayer !== undefined
        ? live.filter((a) => taxpayerOf(a) === taxpayerOf(taxpayer)).map((a) => a.id)
        : apartments,
  );
  const previous = String(Number(input.year) - 1).padStart(4, '0');
  const all = (await loadAll(store, 'taxEstimate', TaxEstimateSchema, withDeleted)).records;
  const own = all.filter((e) => e.deleted !== true && targets.has(e.apartmentId));
  const sources = own.filter((e) => e.year === previous).sort((a, b) => (a.id < b.id ? -1 : 1));
  const present = own.filter((e) => e.year === input.year).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (present.length > 0 && input.replace !== true) {
    const key = (e: { apartmentId: string; voce: string; amount: number }) =>
      `${e.apartmentId}\u0000${e.voce}\u0000${String(e.amount)}`;
    const same =
      present.length === sources.length &&
      present.every((e, i) => sources[i] !== undefined && key(e) === key(sources[i]));
    return same
      ? { status: 'unchanged', estimateIds: present.map((e) => e.id) }
      : {
          status: 'refused',
          reason: 'year-not-empty',
          apartmentIds: [...new Set(present.map((e) => e.apartmentId))].sort(compareText),
        };
  }
  if (sources.length === 0) return refuse('nothing-to-copy');
  const copies = sources.map((source) => {
    const id = `tax-${source.apartmentId}-${input.year}-${source.voce}`;
    const before = all.find((e) => e.id === id);
    const after = parseOrThrow(
      TaxEstimateSchema,
      { ...source, id, year: input.year, rev: (before?.rev ?? 0) + 1 },
      'taxEstimate',
    );
    return { path: recordPath('taxEstimate', id), before, after };
  });
  // With `replace`: an estimate already equal to its copy is no change.
  const changes = copies.filter(
    (c) =>
      c.before === undefined || c.before.deleted === true || c.before.amount !== c.after.amount,
  );
  if (changes.length === 0) {
    return { status: 'unchanged', estimateIds: copies.map((c) => c.after.id) };
  }
  const replaced = changes.some((c) => c.before !== undefined && c.before.deleted !== true);
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'tax.copy',
      ...(input.apartmentId === undefined ? {} : { apartmentId: input.apartmentId }),
      summary: replaced
        ? 'Copiate le stime dell’anno prima, al posto di quelle che c’erano.'
        : 'Copiate le stime dell’anno prima.',
      changes,
    },
    clock,
    newId,
  );
  return {
    status: 'copied',
    operationId: operation.id,
    estimateIds: changes.map((c) => c.after.id),
  };
}

export interface AssignTaxPaymentInput {
  transactionId: string;
  parts: TaxPayment['parts'];
  /** It is no cedolare and no registro: what it pays. With no parts. */
  other?: string;
  /** Of an F24 on an IMU rate: whose its parts are, adding up to them; absent: not said. */
  shares?: NonNullable<TaxPayment['shares']>;
}

export type AssignTaxPaymentResult =
  | { status: 'assigned'; operationId: string; taxPaymentId: string }
  | { status: 'unchanged'; taxPaymentId: string }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'bad-parts'
        | 'unknown-transaction'
        | 'not-tax-debit'
        | 'sum-mismatch'
        | 'bad-apartment-shares';
    };

/**
 * Writes `taxp-<transactionId>` (a new `rev` over a live or deleted one) in one `tax.assign`
 * operation (R211). Refused without writing, in this order: `inconsistent-store`; `bad-parts`
 * (the schema refuses them: none, a voce other than cedolare or registro, a year not `AAAA`, an
 * amount not positive, a voce and year twice); `unknown-transaction` (absent or deleted);
 * `not-tax-debit` (not booked, not a debit, or its live class is not `tasse` for an apartment);
 * `sum-mismatch` (the parts do not add up to the debit, R2; on an F24 that also pays an IMU rate,
 * R134, they must leave a positive IMU part: the F24 is split, answer of user1 of 17 November
 * 2026, R307). The same parts are `unchanged`. With `other` and no parts the whole debit pays
 * something else (user1, 4 December 2026): refused (`not-tax-debit`) on an F24 that pays an IMU rate.
 * `shares` only on such an F24, of the live apartments of its taxpayer, adding up to the parts:
 * else `bad-apartment-shares`. Without `shares`, those already typed stay while the parts are the
 * same; an empty list takes them off.
 */
export async function assignTaxPayment(
  store: Store,
  input: AssignTaxPaymentInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<AssignTaxPaymentResult> {
  const refuse = (reason: Extract<AssignTaxPaymentResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const id = `taxp-${input.transactionId}`;
  // By voce and year: the same parts in another order are the same assignment.
  const parts = [...input.parts].sort((a, b) =>
    a.voce !== b.voce ? (a.voce < b.voce ? -1 : 1) : a.year < b.year ? -1 : a.year > b.year ? 1 : 0,
  );
  const other = input.other?.trim();
  const parsed = TaxPaymentSchema.safeParse({
    id,
    v: 1,
    rev: 1,
    transactionId: input.transactionId,
    parts,
    ...(other === undefined ? {} : { other }),
    ...(input.shares === undefined || input.shares.length === 0
      ? {}
      : { shares: [...input.shares].sort((a, b) => (a.apartmentId < b.apartmentId ? -1 : 1)) }),
  });
  if (!parsed.success) {
    return refuse(
      parsed.error.issues.every((i) => i.path[0] === 'shares')
        ? 'bad-apartment-shares'
        : 'bad-parts',
    );
  }
  const tx = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
    (t) => t.id === input.transactionId,
  );
  if (tx === undefined) return refuse('unknown-transaction');
  const cls = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
    (c) => c.transactionId === tx.id,
  );
  if (tx.booked === false || tx.amount >= 0 || cls?.kind !== 'tasse') {
    return refuse('not-tax-debit');
  }
  const sum = parsed.data.parts.reduce((total, p) => total + p.amount, 0);
  if (other !== undefined) {
    if (cls.imu !== undefined) return refuse('not-tax-debit');
  } else if (cls.imu === undefined ? sum !== -tx.amount : sum >= -tx.amount) {
    return refuse('sum-mismatch');
  }
  if (parsed.data.shares !== undefined) {
    const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
    const of = (apartmentId: string | undefined) => {
      const a = apartments.find((x) => x.id === apartmentId);
      return a === undefined ? undefined : taxpayerOf(a);
    };
    const taxpayer = of(cls.apartmentId);
    if (
      cls.imu === undefined ||
      taxpayer === undefined ||
      parsed.data.shares.some((s) => of(s.apartmentId) !== taxpayer)
    ) {
      return refuse('bad-apartment-shares');
    }
  }
  const before = (await loadAll(store, 'taxPayment', TaxPaymentSchema, withDeleted)).records.find(
    (p) => p.id === id,
  );
  const after = { ...parsed.data, rev: (before?.rev ?? 0) + 1 };
  if (
    before !== undefined &&
    before.deleted !== true &&
    JSON.stringify({
      ...after,
      rev: before.rev,
      ...(input.shares === undefined && before.shares !== undefined
        ? { shares: before.shares }
        : {}),
    }) === JSON.stringify(before)
  ) {
    return { status: 'unchanged', taxPaymentId: id };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'tax.assign',
      ...(cls.apartmentId === undefined ? {} : { apartmentId: cls.apartmentId }),
      summary: 'Assegnato un movimento a una tassa.',
      changes: [{ path: recordPath('taxPayment', id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'assigned', operationId: operation.id, taxPaymentId: id };
}

export type ConfirmTaxDiscrepancyResult =
  | { status: 'confirmed'; operationId: string; confirmationId: string }
  | { status: 'unchanged'; confirmationId: string }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'bad-year'
        | 'bad-voce'
        | 'bad-note'
        | 'no-discrepancy'
        | 'not-confirmed';
    };

/**
 * Confirms with a note the discrepancy of the row `voce` of `year` of the taxpayer of
 * `apartmentId` (plan 17, R304): `taxc-<apartmentId>-<year>-<voce>` (a confirmed row keeps its id,
 * and a new note replaces the old one) keeps the difference of today, so a new difference warns
 * again. One `tax.confirm` operation, undone with
 * the journal. Refused without writing: `inconsistent-store`; `bad-year`; `bad-voce`; `bad-note`
 * (empty); `no-discrepancy` (the row is not a discrepancy now, or the apartment is in no table).
 * With `noteOnly` (plan 84, «Cambia la nota») only the note of a row confirmed now changes: a row
 * no longer confirmed (its figures changed) is `not-confirmed`, never confirmed again unseen.
 */
export async function confirmTaxDiscrepancy(
  store: Store,
  input: { apartmentId: string; year: string; voce: string; note: string; noteOnly?: boolean },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ConfirmTaxDiscrepancyResult> {
  const refuse = (reason: Extract<ConfirmTaxDiscrepancyResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  const table = await loadTaxTable(store, {
    year: input.year,
    today: `${input.year}-01-01` as ISODate,
  });
  if (table.status === 'refused') return refuse(table.reason);
  const voce = TaxVoiceSchema.safeParse(input.voce);
  if (!voce.success) return refuse('bad-voce');
  if (input.note.trim() === '') return refuse('bad-note');
  const own = table.tables.find((t) => t.apartmentIds.includes(input.apartmentId));
  const row = own?.rows.find((r) => r.voce === voce.data);
  if (input.noteOnly === true && row?.state !== 'confermata') return refuse('not-confirmed');
  if (row === undefined || row.difference === undefined) return refuse('no-discrepancy');
  // A confirmed row keeps the id it has (its note can be changed); else the apartment given.
  const id = row.confirmationId ?? `taxc-${input.apartmentId}-${input.year}-${voce.data}`;
  if (row.state !== 'discrepanza' && row.state !== 'confermata') return refuse('no-discrepancy');
  const before = (
    await loadAll(store, 'taxConfirmation', TaxConfirmationSchema, withDeleted)
  ).records.find((c) => c.id === id);
  const first = before?.apartmentId ?? input.apartmentId;
  if (
    row.state === 'confermata' &&
    before !== undefined &&
    before.deleted !== true &&
    before.note === input.note.trim()
  ) {
    return { status: 'unchanged', confirmationId: id };
  }
  const after = parseOrThrow(
    TaxConfirmationSchema,
    {
      id,
      v: 1,
      rev: (before?.rev ?? 0) + 1,
      apartmentId: first,
      year: input.year,
      voce: voce.data,
      difference: row.difference,
      ...(row.annualDifference === undefined ? {} : { annualDifference: row.annualDifference }),
      note: input.note.trim(),
    },
    'taxConfirmation',
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'tax.confirm',
      apartmentId: first,
      summary: 'Confermata una differenza delle tasse.',
      changes: [{ path: recordPath('taxConfirmation', id), before, after }],
    },
    clock,
    newId,
  );
  return { status: 'confirmed', operationId: operation.id, confirmationId: id };
}

export type LoadTaxTableResult =
  | {
      status: 'computed';
      /** Each with its `debits`. */
      tables: LoadedTaxpayerTable[];
      warnings: TaxYearWarning[];
      /** Every year with a live estimate, an IMU year or a part of a tax payment, newest first. */
      years: string[];
    }
  | { status: 'refused'; reason: 'inconsistent-store' | 'bad-year' };

/**
 * The tables of `year` (`taxTable` with `TAX_DISCREPANCY_TOLERANCE` and the payables as
 * `expectedItems`, R243), each with the January warning of `today` of its taxpayer (R213), and
 * the years with data. Read only.
 */
export async function loadTaxTable(
  store: Store,
  options: { year: string; today: ISODate },
): Promise<LoadTaxTableResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  if (!YearSchema.safeParse(options.year).success) return { status: 'refused', reason: 'bad-year' };
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const estimates = (await loadAll(store, 'taxEstimate', TaxEstimateSchema)).records;
  const transactions = (await loadAll(store, 'transaction', BankTransactionSchema)).records;
  const classes = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
  const imuYears = (await loadAll(store, 'imuYear', ImuYearSchema)).records;
  const taxPayments = (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records;
  const expectedItems = payableExpectedItems({
    payables: (await loadAll(store, 'payable', PayableSchema)).records,
    transactions,
    classes,
  });
  const tables = taxTable({
    year: options.year,
    tolerance: TAX_DISCREPANCY_TOLERANCE,
    apartments,
    estimates,
    imuYears,
    imuToleranceBp: (await loadSettings(store)).imuToleranceBp.value,
    classes,
    transactions,
    instalments: (await loadAll(store, 'instalment', InstalmentSchema)).records,
    // Item 6 (G2-I2): the items confirmed by hand are paid.
    matches: await loadPaidMatches(store),
    taxPayments,
    contracts: (await loadAll(store, 'contract', ContractSchema)).records,
    rentYears: (await loadAll(store, 'rentYear', RentYearSchema)).records,
    expectedItems,
    confirmations: (await loadAll(store, 'taxConfirmation', TaxConfirmationSchema)).records,
    recoveries: (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records,
  });
  const warnings = taxYearWarnings({ today: options.today, apartments, estimates });
  const years = new Set([
    ...estimates.map((e) => e.year),
    ...imuYears.map((y) => y.year),
    ...taxPayments.flatMap((p) => p.parts.map((part) => part.year)),
  ]);
  return {
    status: 'computed',
    tables: withStartOfYear(tables, warnings).map((table) => ({
      ...table,
      debits: taxDebits({
        year: options.year,
        apartmentIds: table.apartmentIds,
        classes,
        transactions,
        taxPayments,
        expectedItems,
      }),
    })),
    warnings,
    years: [...years].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0)),
  };
}

export type LoadTaxExportResult =
  | { status: 'ok'; apartments: Apartment[]; contracts: Contract[] }
  | { status: 'refused'; reason: 'inconsistent-store' };

/** The live apartments and contracts of `buildTaxWorkbook` (R215). Read only. */
export async function loadTaxExport(store: Store): Promise<LoadTaxExportResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  return {
    status: 'ok',
    apartments: (await loadAll(store, 'apartment', ApartmentSchema)).records,
    contracts: (await loadAll(store, 'contract', ContractSchema)).records,
  };
}
