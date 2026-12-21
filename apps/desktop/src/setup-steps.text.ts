import { texts } from './i18n';

/** The texts of setup-steps.ts: the strip of the steps 2–5 of «Inizia da zero» (R527). */
export const TEXT = texts({
  it: {
    stepOf: (step: number, name: string) => `PASSO ${String(step)} DI 5 · ${name}`,
    names: { 2: 'APPARTAMENTO', 3: 'INQUILINI', 4: 'ESTRATTO CONTO', 5: 'BOLLETTE' },
    apartment:
      'Aggiungi il primo appartamento: in Appartamenti, «Aggiungi appartamento». Senza un appartamento gli altri passi si saltano.',
    goApartments: 'Vai ad Appartamenti',
    tenants: 'Aggiungi chi abita nell’appartamento: in Inquilini, «Aggiungi inquilino».',
    goTenants: 'Vai agli inquilini',
    statement:
      'Importa l’estratto conto della banca: in Da rivedere · Movimenti, «Importa estratto conto».',
    goMovements: 'Vai ai movimenti',
    bills:
      'Importa le bollette dell’anno in corso dalla Home, o mettine i PDF nella cartella Da_smistare dell’appartamento.',
    goHome: 'Vai alla Home',
    importBills: 'Importa le bollette',
    doneTitle: 'PRIMI PASSI COMPLETATI',
    doneText: 'Robin è pronto: il riepilogo dice cosa ha trovato nella cartella.',
    strip: 'Primi passi',
    later: 'Lo faccio dopo',
    summary: 'Vedi il riepilogo',
    close: 'Chiudi',
  },
  en: {
    stepOf: (step: number, name: string) => `STEP ${String(step)} OF 5 · ${name}`,
    names: { 2: 'APARTMENT', 3: 'TENANTS', 4: 'BANK STATEMENT', 5: 'BILLS' },
    apartment:
      'Add the first apartment: in Apartments, «Add apartment». Without an apartment the other steps are skipped.',
    goApartments: 'Go to Apartments',
    tenants: 'Add who lives in the apartment: in Tenants, «Add tenant».',
    goTenants: 'Go to the tenants',
    statement: 'Import the bank statement: in To review · Transactions, «Import bank statement».',
    goMovements: 'Go to the transactions',
    bills:
      'Import this year’s bills from the Home page, or put their PDFs in the Da_smistare folder of the apartment.',
    goHome: 'Go to Home',
    importBills: 'Import the bills',
    doneTitle: 'FIRST STEPS DONE',
    doneText: 'Robin is ready: the summary says what it found in the folder.',
    strip: 'First steps',
    later: "I'll do it later",
    summary: 'See the summary',
    close: 'Close',
  },
});
