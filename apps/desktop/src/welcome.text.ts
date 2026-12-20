import { texts } from './i18n';

/** The texts of welcome.ts: the five pages, each `[title, text]`, and the buttons. */
export const TEXT = texts({
  it: {
    pages: [
      [
        'Legge le bollette',
        'Metti i PDF nella cartella Da_smistare. Robin trova fornitore, periodo e importo, e ti chiede di confermare solo quando qualcosa non torna.',
      ],
      [
        'Ti dice chi ha pagato',
        "Carichi l'estratto conto e Robin abbina affitti e bollette ai movimenti. Mese per mese vedi chi è in regola.",
      ],
      [
        'Prepara il conguaglio',
        "A fine annualità calcola quanto deve o riceve ogni inquilino, crea l'Excel e scrive il messaggio da mandare.",
      ],
      [
        'Ricorda le scadenze',
        "IMU, registro e rate del condominio: Robin te le ricorda e cerca il pagamento nell'estratto conto.",
      ],
      [
        'Lavorate insieme, sulla stessa cartella',
        'Robin salva tutto in una cartella condivisa. Niente account e niente servizi esterni; ogni modifica ha autore e motivo, e si può annullare.',
      ],
    ] as readonly (readonly [title: string, text: string])[],
    pageOf: (n: number, of: number) => `, ${String(n)} di ${String(of)}`,
    back: 'Indietro',
    next: 'Avanti',
    skip: 'Salta',
    start: 'Inizia da zero',
    startNote: 'Crei il gruppo e il primo appartamento.',
    open: 'Apri una cartella di Robin',
    openNote: 'Ritrovi appartamenti, inquilini, bollette e storico.',
  },
  en: {
    pages: [
      [
        'It reads the bills',
        'Put the PDFs in the Da_smistare folder. Robin finds supplier, period and amount, and asks you to confirm only when something does not add up.',
      ],
      [
        'It tells you who has paid',
        'You upload the bank statement and Robin matches rents and bills to the transactions. Month by month you see who is up to date.',
      ],
      [
        'It prepares the settlement',
        'At the end of the lease year it works out what each tenant owes or gets back, creates the Excel and writes the message to send.',
      ],
      [
        'It remembers the due dates',
        'IMU, registration tax and building fee instalments: Robin reminds you of them and looks for the payment in the bank statement.',
      ],
      [
        'Work together, on the same folder',
        'Robin saves everything in a shared folder. No accounts and no outside services; every change has an author and a reason, and can be undone.',
      ],
    ],
    pageOf: (n: number, of: number) => `, ${String(n)} of ${String(of)}`,
    back: 'Back',
    next: 'Next',
    skip: 'Skip',
    start: 'Start from scratch',
    startNote: 'You create the group and the first apartment.',
    open: 'Open a Robin folder',
    openNote: 'You find apartments, tenants, bills and past periods again.',
  },
});
