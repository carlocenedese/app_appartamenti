import type { ModuleKind } from '@bollette/core';
import { texts } from './i18n';

/**
 * The texts of modules-data.ts, «Moduli». The names of the forms are the ones of section 26 in
 * Italian (the core's `MODULE_TITLES`); the Word documents keep the language of the tenant.
 */
export const TEXT = texts<{
  titles: Record<ModuleKind, string>;
}>({
  it: {
    titles: {
      promessa: 'Cauzione e impegno (promessa di contratto)',
      subentro: 'Subentro e cauzione',
      'conferma-cauzione': 'Cauzione o conferma',
      'impegno-canone': 'Impegno canone',
      'aumento-prezzi': 'Comunicazione aumento prezzi',
      'conferma-disdetta': 'Conferma disdetta',
      restituzione: 'Restituzione cauzione e consegna chiavi',
      contratto: 'Contratto di locazione per studenti',
    },
  },
  en: {
    titles: {
      promessa: 'Deposit and commitment (contract promise)',
      subentro: 'Tenant change and deposit',
      'conferma-cauzione': 'Deposit or confirmation',
      'impegno-canone': 'Rent commitment',
      'aumento-prezzi': 'Notice of a price increase',
      'conferma-disdetta': 'Confirmation of notice to leave',
      restituzione: 'Deposit return and key handover',
      contratto: 'Student lease contract',
    },
  },
});
