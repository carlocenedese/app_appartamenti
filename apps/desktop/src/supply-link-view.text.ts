import { texts } from './i18n';

/** The texts of supply-link-view.ts, «A chi appartiene l'utenza?». */
export const TEXT = texts({
  it: {
    title: "A chi appartiene l'utenza?",
    confirm: 'Collega e continua',
    total: (percent: string) => `Totale: ${percent}`,
    apartment: (n: number) => `Appartamento ${String(n)}`,
    choose: 'Scegli…',
    origin: { catasto: 'da catasto', indirizzo: 'da indirizzo' },
    percent: (n: number) => `Percentuale ${String(n)}`,
    removeRow: 'Rimuovi riga',
    addApartment: '+ Aggiungi appartamento',
    note: 'Nota (facoltativa)',
    noteHelp: "Resta visibile accanto all'utenza.",
  },
  en: {
    title: 'Who does the utility belong to?',
    confirm: 'Link and continue',
    total: (percent: string) => `Total: ${percent}`,
    apartment: (n: number) => `Apartment ${String(n)}`,
    choose: 'Choose…',
    origin: { catasto: 'from land registry data', indirizzo: 'from the address' },
    percent: (n: number) => `Percentage ${String(n)}`,
    removeRow: 'Remove row',
    addApartment: '+ Add apartment',
    note: 'Note (optional)',
    noteHelp: 'It stays visible next to the utility.',
  },
});
