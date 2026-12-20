import { texts } from './i18n';

/** The texts of ready.ts («Robin è pronto»); the counts are also on the card of a folder (first-run.ts). */
export const TEXT = texts({
  it: {
    apartments: (n: number) => `${String(n)} ${n === 1 ? 'appartamento' : 'appartamenti'}`,
    tenants: (n: number) => `${String(n)} ${n === 1 ? 'inquilino' : 'inquilini'}`,
    historyFrom: (label: string) => `storico dal ${label}`,
    openReview: 'Apri Da rivedere',
    goHome: 'Vai alla Home',
    title: 'Robin è pronto',
    subtitle: 'Ecco cosa ha trovato nella cartella',
    note: 'Le stesse cose le ritrovi sulla Home. Le impostazioni della cartella sono in Impostazioni.',
  },
  en: {
    apartments: (n: number) => `${String(n)} ${n === 1 ? 'apartment' : 'apartments'}`,
    tenants: (n: number) => `${String(n)} ${n === 1 ? 'tenant' : 'tenants'}`,
    historyFrom: (label: string) => `past periods from ${label}`,
    openReview: 'Open To review',
    goHome: 'Go to Home',
    title: 'Robin is ready',
    subtitle: 'This is what it found in the folder',
    note: 'You will find the same things on the Home page. The folder settings are in Settings.',
  },
});
