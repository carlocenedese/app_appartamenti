import { texts } from './i18n';

/** The texts of row-menu.ts. */
export const TEXT = texts({
  it: {
    actions: 'Azioni',
    actionsOf: (name: string) => `Azioni: ${name}`,
  },
  en: {
    actions: 'Actions',
    actionsOf: (name: string) => `Actions: ${name}`,
  },
});
