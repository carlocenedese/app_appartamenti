/**
 * Review I3 and M2 (answer 7 of user1: «tutto dovrebbe essere disattivato come funzionalita' se ho
 * chiuso il periodo finche' non lo riapro»): what a live closing counted is read only on every
 * screen until the period is reopened. Read from the closings themselves, never re-derived: a
 * record is locked when the closing counted it (`inputs`, as the core's guard), so a late bill or
 * a payment recorded after the closing stays free, as the core lets it.
 */
import { PeriodCloseSchema, isLiveClose, loadAll } from '@bollette/core';
import type { Store } from '@bollette/core';

export interface ClosedLock {
  apartmentId: string;
  label: string;
  from: string;
  to: string;
  /** When it was closed: an operation after it was accepted by the core, and so is its undo. */
  closedAt: string;
  /** `<kind>/<id>` of the records the closing counted; absent for a closing before plan 20. */
  inputs?: ReadonlySet<string>;
}

/** The live closings of the group (not reopened, not deleted). */
export async function closedLocks(store: Store): Promise<ClosedLock[]> {
  return (await loadAll(store, 'periodClose', PeriodCloseSchema)).records
    .filter(isLiveClose)
    .map((c) => ({
      apartmentId: c.apartmentId,
      label: c.periodLabel,
      from: c.from,
      to: c.to,
      closedAt: c.closedAt,
      ...(c.inputs === undefined ? {} : { inputs: new Set(c.inputs) }),
    }));
}

/**
 * The live closing that counted the record `ref` (`<kind>/<id>`), of `apartmentId` when given.
 * shortcut: a closing without `inputs` (written before plan 20) locks every record whose `months`
 * touch it, a late one too; such closings are no longer written.
 */
export function findLock(
  locks: readonly ClosedLock[],
  apartmentId: string | undefined,
  ref: string,
  months?: { from: string; to: string },
): ClosedLock | undefined {
  return locks.find(
    (l) =>
      (apartmentId === undefined || l.apartmentId === apartmentId) &&
      (l.inputs === undefined
        ? months !== undefined && months.from <= l.to && months.to >= l.from
        : l.inputs.has(ref)),
  );
}

/** The label of `findLock`, else `undefined`. */
export function lockOf(
  locks: readonly ClosedLock[],
  apartmentId: string,
  ref: string,
  months?: { from: string; to: string },
): string | undefined {
  return findLock(locks, apartmentId, ref, months)?.label;
}
