import { texts } from './i18n';

/** The texts of info-tip.ts. */
export const TEXT = texts({
  it: {
    about: (what: string) => `Informazioni su ${what}`,
  },
  en: {
    about: (what: string) => `About ${what}`,
  },
});
