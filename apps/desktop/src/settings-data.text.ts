import { texts } from './i18n';

/** The texts of settings-data.ts: the rows and the outcomes of the saves of «Impostazioni». */
export const TEXT = texts({
  it: {
    allApartments: 'Tutti gli appartamenti',
    goneApartment: 'un appartamento non più nel gruppo',
    goneAccount: 'un conto non più nel gruppo',
    check: 'La cartella va controllata: per ora non si può scrivere.',
    nothing: 'Nessun cambiamento da salvare.',
    goneThisApartment: 'Questo appartamento non è più nel gruppo: ricarica la pagina.',
    badValues: 'Controlla i valori: Robin non può salvarli.',
    toleranceSaved: 'Tolleranza salvata. Si annulla da Cronologia.',
    thresholdsSaved: 'Soglie salvate. Si annulla da Cronologia.',
    rateSaved: 'Tasso legale salvato. Si annulla da Cronologia.',
  },
  en: {
    allApartments: 'All apartments',
    goneApartment: 'an apartment no longer in the group',
    goneAccount: 'an account no longer in the group',
    check: 'The folder needs checking: nothing can be written for now.',
    nothing: 'No changes to save.',
    goneThisApartment: 'This apartment is no longer in the group: reload the page.',
    badValues: 'Check the values: Robin cannot save them.',
    toleranceSaved: 'Tolerance saved. It can be undone from History.',
    thresholdsSaved: 'Thresholds saved. They can be undone from History.',
    rateSaved: 'Statutory interest rate saved. It can be undone from History.',
  },
});
