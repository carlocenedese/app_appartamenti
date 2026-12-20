import { texts } from './i18n';

/** The texts of period-title.ts. */
export const TEXT = texts({
  it: {
    leaseYear: (label: string) => `Annualità ${label}`,
    contract: (label: string) => `Contratto ${label}`,
  },
  en: {
    leaseYear: (label: string) => `Lease year ${label}`,
    contract: (label: string) => `Contract ${label}`,
  },
});
