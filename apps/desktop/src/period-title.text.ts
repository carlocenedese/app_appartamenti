import { texts } from './i18n';
import type { PeriodSplit } from '@bollette/core';

/** The texts of period-title.ts. */
export const TEXT = texts<{
  leaseYear: (label: string) => string;
  contract: (label: string) => string;
  /**
   * A part of a split period (R550) named in this language; none in Italian, where the label the
   * core keeps («2026-27, fino a marzo») is the name.
   */
  split?: (whole: string, kind: PeriodSplit['kind'], from: string, to: string) => string;
}>({
  it: {
    leaseYear: (label) => `Annualità ${label}`,
    contract: (label) => `Contratto ${label}`,
  },
  en: {
    leaseYear: (label) => `Lease year ${label}`,
    contract: (label) => `Contract ${label}`,
    split: (whole, kind, from, to) =>
      `${whole}, ${{ until: `until ${to}`, from: `from ${from}`, only: `${from} only`, between: `${from} to ${to}` }[kind]}`,
  },
});
