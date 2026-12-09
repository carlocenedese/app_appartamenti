/**
 * What depends on the settlement periods of an apartment when they change (R515 review I5; R518,
 * answer 25 of user1: «chiedi maggiori informazioni se viene fatto un cambio di periodo e chiedi
 * di riconciliare queste cose»): the start of the lease year, or the settlement of a contract.
 * Reads only; nothing is moved.
 */
import { ApartmentSchema, ContractSchema, PeriodCloseSchema, TenantRecoverySchema } from './model';
import type { Contract } from './model';
import { settlementPeriods } from './period';
import type { AnnualitaStart, YearMonth } from './period';
import { loadAll } from './store/load';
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
  /** Every label whose months change or that goes, sorted: what was done for it may not fit. */
  changed: string[];
  /** The periods after the change, in order. */
  periods: { label: string; from: YearMonth; to: YearMonth }[];
}

/**
 * The impact of `change` on the live apartment `apartmentId`: a new `annualitaStart`, and/or
 * `contract` in place of the live contract with its id (or added). Labels only matter for the
 * records (a period that keeps its label keeps its records); a contract without computable
 * periods counts none. An unknown apartment has no impact.
 */
export async function periodChangeImpact(
  store: Store,
  apartmentId: string,
  change: { annualitaStart?: AnnualitaStart; contract?: Contract },
): Promise<PeriodChangeImpact> {
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  const empty: PeriodChangeImpact = {
    periodLabels: [],
    recordIds: [],
    recoveries: [],
    closings: [],
    changed: [],
    periods: [],
  };
  if (apartment === undefined) return empty;
  const live = (await loadAll(store, 'contract', ContractSchema)).records.filter(
    (c) => c.apartmentId === apartmentId,
  );
  const next =
    change.contract === undefined
      ? live
      : [...live.filter((c) => c.id !== change.contract?.id), change.contract];
  const spans = (contracts: Contract[], start: AnnualitaStart) => {
    const out = new Map<string, string>();
    const periods: PeriodChangeImpact['periods'] = [];
    for (const c of contracts) {
      try {
        for (const p of settlementPeriods(c, start)) {
          out.set(p.label, `${p.from}..${p.to}`);
          periods.push({ label: p.label, from: p.from, to: p.to });
        }
      } catch {
        // A contract without settlement periods (its checks say so).
      }
    }
    return { out, periods };
  };
  const had = spans(live, apartment.annualitaStart).out;
  const after = spans(next, change.annualitaStart ?? apartment.annualitaStart);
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
  // A closing not reopened is the guard's (F5); a reopened one keeps its snapshot and history.
  const closings = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records
    .filter((c) => c.reopened !== undefined && lost(c))
    .map((c) => ({ id: c.id, periodLabel: c.periodLabel }));
  const found = [
    ...recoveries
      .filter((r) => r.lost)
      .map((r) => ({ label: r.periodLabel, id: `tenantRecovery/${r.id}` })),
    ...closings.map((c) => ({ label: c.periodLabel, id: `periodClose/${c.id}` })),
  ];
  const byId = (a: { id: string }, b: { id: string }) => compareText(a.id, b.id);
  const unique = new Map(after.periods.map((p) => [p.label, p]));
  return {
    periodLabels: [...new Set(found.map((f) => f.label))].sort(compareText),
    recordIds: found.map((f) => f.id).sort(compareText),
    recoveries: recoveries.sort(byId),
    closings: closings.sort(byId),
    changed,
    periods: [...unique.values()].sort((a, b) => compareText(a.from, b.from)),
  };
}
