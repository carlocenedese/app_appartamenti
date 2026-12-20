import type { PeriodSplit } from '@bollette/core';
import type { PeriodChoice } from './settlement-data';
import { TEXT } from './period-title.text';
import { monthOnly } from './view-util';

/**
 * The label of a period as shown: `2026` for a lease year `2026-27` whose months all fall in 2026,
 * as with a lease year from January 1 (user1, 5 Dec 2026). The label kept in the files stays
 * `2026-27`: closings, statements and recoveries are found by it.
 * shortcut: a lease year from another month, cut by the contract to months of one year, shows the
 * year too; pass the start of the lease year if that ever reads wrong.
 */
export function shownLabel(label: string, from: string, to: string): string {
  const year = label.slice(0, 4);
  return /^\d{4}-\d{2}$/.test(label) && from.startsWith(year) && to.startsWith(year) ? year : label;
}

/**
 * The label of a period as shown (`shownLabel`), but a part of a split period (R550) worded from
 * its data in English (R595): «2026-27, until March»; its label, and the Italian, stay
 * «2026-27, fino a marzo».
 */
export const partLabel = (label: string, from: string, to: string, split?: PeriodSplit): string =>
  split !== undefined && TEXT.split !== undefined
    ? TEXT.split(split.of, split.kind, monthOnly(from), monthOnly(to))
    : shownLabel(label, from, to);

/**
 * «Annualità 2025-26», «Contratto 2025-27», or the label of a shorter period, which says it
 * already («2025-26, 1° trimestre», R515), for the period selectors.
 */
export const periodName = (p: PeriodChoice): string => {
  const label = partLabel(p.label, p.from, p.to, p.split);
  return p.settlement === 'annuale' || p.settlement === 'intero-contratto'
    ? (p.settlement === 'annuale' ? TEXT.leaseYear : TEXT.contract)(label)
    : label;
};
