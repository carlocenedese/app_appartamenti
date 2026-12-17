/**
 * What depends on the settlement periods of an apartment when they change (R515 review I5; R518,
 * answer 25 of user1: «chiedi maggiori informazioni se viene fatto un cambio di periodo e chiedi
 * di riconciliare queste cose»): the start of the lease year, or the settlement of a contract;
 * and that change written with the recoveries moved (`changePeriods`). Files never move.
 */
import { commitChange, writesBlocked } from './journal';
import {
  ApartmentSchema,
  ContractSchema,
  PeriodCloseSchema,
  TenancySchema,
  TenantRecoverySchema,
  rentHistoryValid,
} from './model';
import { periodCloseId } from './closing';
import { contractPeriods } from './contract';
import type { Contract, Tenancy } from './model';
import type { AnnualitaStart, YearMonth } from './period';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { compareText } from './text';

export interface PeriodChangeImpact {
  /** The labels that no longer exist and that a live record names, sorted. */
  periodLabels: string[];
  /** Those records, `<kind>/<id>`, sorted (as the refusal `period-in-use`). */
  recordIds: string[];
  /**
   * The live recoveries that name a label in `changed`: `lost`, its label goes (it blocks, as
   * `recordIds`); otherwise the label stays with other months. Each can be moved to a new period.
   */
  recoveries: { id: string; periodLabel: string; lost: boolean }[];
  /** The reopened closings of a label that goes: a closing keeps its period (R515). */
  closings: { id: string; periodLabel: string }[];
  /**
   * R554: the closings (closed or reopened) whose label goes while exactly one new period has
   * their months: a writer renames them (`periodMoves`); they stay in `closings` until it does.
   */
  relabels: { closeId: string; from: string; to: string }[];
  /** Every label whose months change or that goes, sorted: what was done for it may not fit. */
  changed: string[];
  /** The periods after the change, in order. */
  periods: { label: string; from: YearMonth; to: YearMonth }[];
}

/**
 * The impact of `change` on the live apartment `apartmentId`: a new `annualitaStart`, and/or
 * `contract` in place of the live contract with its id (or added), and/or `tenancies` in place of
 * the stays with their ids (or added; R550). Labels only matter for the
 * records (a period that keeps its label keeps its records); a contract without computable
 * periods counts none. An unknown apartment has no impact.
 */
export async function periodChangeImpact(
  store: Store,
  apartmentId: string,
  change: {
    annualitaStart?: AnnualitaStart;
    contract?: Contract;
    /** Contracts in place of the live ones with their ids (or added; deleted ones go). */
    contracts?: Contract[];
    tenancies?: Tenancy[];
  },
): Promise<PeriodChangeImpact> {
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  const empty: PeriodChangeImpact = {
    periodLabels: [],
    recordIds: [],
    recoveries: [],
    closings: [],
    relabels: [],
    changed: [],
    periods: [],
  };
  if (apartment === undefined) return empty;
  const live = (await loadAll(store, 'contract', ContractSchema)).records.filter(
    (c) => c.apartmentId === apartmentId,
  );
  const replaced = [
    ...(change.contracts ?? []),
    ...(change.contract === undefined ? [] : [change.contract]),
  ];
  const ids = new Set(replaced.map((c) => c.id));
  const next = [...live.filter((c) => !ids.has(c.id)), ...replaced];
  const stays = (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
    (t) => t.apartmentId === apartmentId,
  );
  const written = new Set((change.tenancies ?? []).map((t) => t.id));
  const nextStays = [...stays.filter((t) => !written.has(t.id)), ...(change.tenancies ?? [])];
  const spans = (contracts: Contract[], start: AnnualitaStart, tenancies: Tenancy[]) => {
    const out = new Map<string, string>();
    // R550: the periods depend on the stays too (a change of tenants splits a period).
    const periods = contractPeriods(contracts, start, tenancies, { skipUnreadable: true }).map(
      (p) => ({ label: p.label, from: p.from, to: p.to }),
    );
    for (const p of periods) {
      const known = out.get(p.label);
      out.set(p.label, `${known === undefined ? '' : `${known},`}${p.from}..${p.to}`);
    }
    return { out, periods };
  };
  const had = spans(live, apartment.annualitaStart, stays).out;
  const after = spans(next, change.annualitaStart ?? apartment.annualitaStart, nextStays);
  const has = after.out;
  const lost = (r: { apartmentId: string; periodLabel?: string | undefined }): boolean =>
    r.apartmentId === apartmentId &&
    r.periodLabel !== undefined &&
    had.has(r.periodLabel) &&
    !has.has(r.periodLabel);
  const changed = [...had]
    .filter(([label, span]) => has.get(label) !== span)
    .map(([label]) => label)
    .sort(compareText);
  const recoveries = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records
    .filter(
      (r) =>
        r.apartmentId === apartmentId &&
        r.periodLabel !== undefined &&
        changed.includes(r.periodLabel),
    )
    .map((r) => ({ id: r.id, periodLabel: r.periodLabel as string, lost: lost(r) }));
  // A reopened closing keeps its snapshot and history, so its label must stay. A closing not
  // reopened is the guard's (F5) for what changes inside its months (the start of the lease year,
  // a contract's months or settlement there); R550: one whose months change from outside them (a
  // new contract or a stay that lengthens, merges or splits its period) is refused here.
  const startChanged =
    change.annualitaStart !== undefined &&
    JSON.stringify(change.annualitaStart) !== JSON.stringify(apartment.annualitaStart);
  const seen = (k: { from: string; to: string }, c: Contract | undefined): string =>
    c === undefined || c.deleted === true || c.start > k.to || c.end < k.from
      ? ''
      : `${c.settlement} ${c.start > k.from ? c.start : k.from} ${c.end < k.to ? c.end : k.to}`;
  const guarded = (k: { from: string; to: string }): boolean =>
    startChanged ||
    replaced.some(
      (c) =>
        seen(
          k,
          live.find((x) => x.id === c.id),
        ) !== seen(k, c),
    );
  const unique = new Map(after.periods.map((p) => [p.label, p]));
  const stored = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records;
  const everyClose = (
    await loadAll(store, 'periodClose', PeriodCloseSchema, { includeDeleted: true })
  ).records;
  // R554: same months under one new label (all its spans, review Minor 1); never with a new start
  // of the lease year, nor onto a live closing already there (it stays a refusal, Minor 3).
  const relabels = stored.flatMap((c) => {
    if (startChanged || !lost(c)) return [];
    const same = [...has]
      .filter(([label, span]) => span === `${c.from}..${c.to}` && !had.has(label))
      .map(([label]) => label);
    const [to] = same;
    if (same.length !== 1 || to === undefined) return [];
    const target = everyClose.find((x) => x.id === periodCloseId(apartmentId, to));
    return target !== undefined && target.deleted !== true
      ? []
      : [{ closeId: c.id, from: c.periodLabel, to }];
  });
  const closings = stored
    .filter(
      (c) =>
        relabels.some((r) => r.closeId === c.id) ||
        (c.reopened !== undefined
          ? lost(c)
          : c.apartmentId === apartmentId && changed.includes(c.periodLabel) && !guarded(c)),
    )
    .map((c) => ({ id: c.id, periodLabel: c.periodLabel }));
  const found = [
    ...recoveries
      .filter((r) => r.lost)
      .map((r) => ({ label: r.periodLabel, id: `tenantRecovery/${r.id}` })),
    ...closings.map((c) => ({ label: c.periodLabel, id: `periodClose/${c.id}` })),
  ];
  const byId = (a: { id: string }, b: { id: string }) => compareText(a.id, b.id);
  return {
    periodLabels: [...new Set(found.map((f) => f.label))].sort(compareText),
    recordIds: found.map((f) => f.id).sort(compareText),
    recoveries: recoveries.sort(byId),
    closings: closings.sort(byId),
    relabels: relabels.sort((a, b) => compareText(a.closeId, b.closeId)),
    changed,
    periods: [...unique.values()].sort((a, b) => compareText(a.from, b.from)),
  };
}

export interface ChangePeriodsInput {
  apartmentId: string;
  /** The new start of the lease year (day 1). */
  annualitaStart?: AnnualitaStart;
  /** The live contract `id` with new months and/or settlement. */
  contract?: Pick<Contract, 'id' | 'start' | 'end' | 'settlement'>;
  /** Recoveries to a period of the new ones, written with the change. */
  moves?: { recoveryId: string; periodLabel: string }[];
}

export type ChangePeriodsResult =
  | { status: 'saved'; operationId: string }
  | { status: 'unchanged' }
  | {
      status: 'refused';
      reason:
        | 'inconsistent-store'
        | 'unknown-apartment'
        | 'unknown-contract'
        | 'invalid-contract'
        | 'rent-outside-contract'
        | 'needs-confirmation'
        | 'unknown-recovery'
        /** A move to a label that the new periods do not have. */
        | 'unknown-period'
        /** A tenant of a moved recovery has no stay in its new period. */
        | 'recovery-tenant-absent';
    }
  | { status: 'refused'; reason: 'period-in-use'; periodLabels: string[]; recordIds: string[] };

/**
 * R518 (answer 25 of user1, review I1): a change of the settlement periods of an apartment, the
 * start of the lease year and/or the months and settlement of a contract, with the recoveries
 * moved to the new periods, in one `period.change` operation: it lands or is refused whole, and
 * one undo takes it back. Refused as `period-in-use` while a live record not moved (a reopened
 * closing, R515) names a period that goes; a move goes only to a period the change makes. The
 * closed-period guard of the journal applies as to every write.
 */
export async function changePeriods(
  store: Store,
  input: ChangePeriodsInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
  options: { confirmed?: boolean } = {},
): Promise<ChangePeriodsResult> {
  const refuse = (
    reason: Exclude<Extract<ChangePeriodsResult, { status: 'refused' }>['reason'], 'period-in-use'>,
  ) => ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === input.apartmentId,
  );
  if (apartment === undefined) return refuse('unknown-apartment');
  const startChanged =
    input.annualitaStart !== undefined &&
    JSON.stringify(input.annualitaStart) !== JSON.stringify(apartment.annualitaStart);
  if (startChanged && options.confirmed !== true) return refuse('needs-confirmation');
  const changes: { path: string; before: unknown; after: unknown }[] = [];
  if (startChanged) {
    const after = ApartmentSchema.safeParse({
      ...apartment,
      annualitaStart: input.annualitaStart,
      rev: apartment.rev + 1,
    });
    if (!after.success) return refuse('unknown-apartment');
    changes.push({
      path: recordPath('apartment', apartment.id),
      before: apartment,
      after: after.data,
    });
  }
  let contract: Contract | undefined;
  if (input.contract !== undefined) {
    const before = (await loadAll(store, 'contract', ContractSchema)).records.find(
      (c) => c.id === input.contract?.id && c.apartmentId === input.apartmentId,
    );
    if (before === undefined) return refuse('unknown-contract');
    const merged = { ...before, ...input.contract, rev: before.rev + 1 };
    if (!rentHistoryValid(merged)) return refuse('rent-outside-contract');
    const after = ContractSchema.safeParse(merged);
    if (!after.success) return refuse('invalid-contract');
    contract = after.data;
    const same = (['start', 'end', 'settlement'] as const).every((k) => before[k] === merged[k]);
    if (!same) changes.push({ path: recordPath('contract', before.id), before, after: contract });
  }
  const impact = await periodChangeImpact(store, input.apartmentId, {
    ...(input.annualitaStart === undefined ? {} : { annualitaStart: input.annualitaStart }),
    ...(contract === undefined ? {} : { contract }),
  });
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
    (t) => t.apartmentId === input.apartmentId,
  );
  const moving = await periodMoves(store, input.apartmentId, impact, input.moves, tenancies);
  if (moving.status === 'refused') return refuse(moving.reason);
  const { moved } = moving;
  changes.push(...moving.changes);
  const left = impact.recordIds.filter((id) => !moved.has(id));
  if (left.length > 0) {
    const labels = [
      ...impact.recoveries.filter((r) => left.includes(`tenantRecovery/${r.id}`)),
      ...impact.closings.filter((c) => left.includes(`periodClose/${c.id}`)),
    ].map((r) => r.periodLabel);
    return {
      status: 'refused',
      reason: 'period-in-use',
      periodLabels: [...new Set(labels)].sort(compareText),
      recordIds: left,
    };
  }
  if (changes.length === 0) return { status: 'unchanged' };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'period.change',
      apartmentId: input.apartmentId,
      summary: 'Periodi di conguaglio cambiati.',
      changes,
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id };
}

/**
 * The recoveries of `moves` written with their new period (R518), checked against `impact` and
 * the stays after the change (R550: a stay write moves them too), and the closings of
 * `impact.relabels` renamed (R554): `moved` are the `<kind>/<id>` that no longer block. A lost
 * recovery of a renamed closing goes with it unless `moves` says otherwise. Refused on an unknown
 * recovery or period, or a tenant absent from the new period (`calcConguaglio` would refuse it).
 */
export async function periodMoves(
  store: Store,
  apartmentId: string,
  impact: PeriodChangeImpact,
  moves: readonly { recoveryId: string; periodLabel: string }[] | undefined,
  tenancies: readonly Tenancy[],
): Promise<
  | {
      status: 'ok';
      moved: Set<string>;
      changes: { path: string; before: unknown; after: unknown }[];
    }
  | { status: 'refused'; reason: 'unknown-recovery' | 'unknown-period' | 'recovery-tenant-absent' }
> {
  const refuse = (reason: 'unknown-recovery' | 'unknown-period' | 'recovery-tenant-absent') =>
    ({ status: 'refused', reason }) as const;
  const moved = new Set<string>();
  const changes: { path: string; before: unknown; after: unknown }[] = [];
  const all = await loadAll(store, 'periodClose', PeriodCloseSchema, { includeDeleted: true });
  for (const r of impact.relabels) {
    const before = all.records.find((c) => c.id === r.closeId && c.deleted !== true);
    const id = periodCloseId(apartmentId, r.to);
    const target = all.records.find((c) => c.id === id);
    // A live closing already under the new label: it stays a refusal.
    if (before === undefined || (target !== undefined && target.deleted !== true)) continue;
    changes.push(
      {
        path: recordPath('periodClose', id),
        before: target,
        after: PeriodCloseSchema.parse({
          ...before,
          id,
          periodLabel: r.to,
          rev: (target?.rev ?? 0) + 1,
        }),
      },
      {
        path: recordPath('periodClose', before.id),
        before,
        after: { ...before, deleted: true, rev: before.rev + 1 },
      },
    );
    moved.add(`periodClose/${before.id}`);
  }
  const carried = impact.recoveries.flatMap((r) => {
    const to = impact.relabels.find((x) => x.from === r.periodLabel)?.to;
    return r.lost && to !== undefined && !(moves ?? []).some((m) => m.recoveryId === r.id)
      ? [{ recoveryId: r.id, periodLabel: to }]
      : [];
  });
  const every = [...(moves ?? []), ...carried];
  if (every.length === 0) return { status: 'ok', moved, changes };
  const recoveries = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
  for (const move of every) {
    const before = recoveries.find(
      (r) => r.id === move.recoveryId && r.apartmentId === apartmentId,
    );
    if (before === undefined) return refuse('unknown-recovery');
    const period = impact.periods.find((p) => p.label === move.periodLabel);
    if (period === undefined) return refuse('unknown-period');
    // The settlement refuses a recovery of a tenant absent from its period (`calcConguaglio`).
    const present = (tenantId: string) =>
      tenancies.some(
        (t) =>
          t.deleted !== true &&
          t.tenantId === tenantId &&
          t.from <= period.to &&
          (t.to ?? period.to) >= period.from,
      );
    if (!before.shares.every((share) => present(share.tenantId))) {
      return refuse('recovery-tenant-absent');
    }
    moved.add(`tenantRecovery/${before.id}`);
    if (before.periodLabel === move.periodLabel) continue;
    changes.push({
      path: recordPath('tenantRecovery', before.id),
      before,
      after: TenantRecoverySchema.parse({
        ...before,
        periodLabel: move.periodLabel,
        rev: before.rev + 1,
      }),
    });
  }
  return { status: 'ok', moved, changes };
}

/**
 * R550 (review): what an undo of `changes` would put back of stays and contracts, as
 * `periodChangeImpact` sees it per apartment: the closings and recoveries whose period it would
 * split, merge or change (`<kind>/<id>`, sorted), except those the undo puts back too. A
 * record the operation created comes back deleted.
 */
export async function periodUndoBlockers(
  store: Store,
  changes: readonly { path: string; before?: unknown; after?: unknown }[],
): Promise<string[]> {
  const back = <T extends { apartmentId: string }>(
    kind: string,
    schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
  ): T[] =>
    changes.flatMap(({ path, before, after }) => {
      if (!path.includes(`/${kind}/`)) return [];
      const value = before ?? (after === undefined ? undefined : { ...after, deleted: true });
      const parsed = schema.safeParse(value);
      return parsed.success && parsed.data !== undefined ? [parsed.data] : [];
    });
  const tenancies = back<Tenancy>('tenancy', TenancySchema);
  const contracts = back<Contract>('contract', ContractSchema);
  const apartments = new Set([...tenancies, ...contracts].map((r) => r.apartmentId));
  const ids: string[] = [];
  for (const apartmentId of apartments) {
    const impact = await periodChangeImpact(store, apartmentId, {
      tenancies: tenancies.filter((t) => t.apartmentId === apartmentId),
      contracts: contracts.filter((c) => c.apartmentId === apartmentId),
    });
    ids.push(...impact.recordIds);
  }
  // A recovery or closing the undo puts back as well goes back with its own period.
  const restored = new Set(
    changes.map((c) => c.path.replace(/^_app\/dati\//, '').replace(/\.json$/, '')),
  );
  return [...new Set(ids)].filter((id) => !restored.has(id)).sort(compareText);
}
