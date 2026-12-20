import { texts } from './i18n';

/**
 * The groups of «Cerca», by key: the keys are the Italian names, kept as they were (read by the
 * tests); the screen shows `TEXT.groups[key]`.
 */
export const GROUP = {
  apartments: 'Appartamenti',
  tenants: 'Inquilini',
  bills: 'Bollette',
  payables: 'Scadenze',
  balances: 'Saldo tra conti',
  movements: 'Movimenti',
  files: 'File',
} as const;

type Group = (typeof GROUP)[keyof typeof GROUP];

/** The texts of search-data.ts and search.ts («Cerca», Figma 19). */
export const TEXT = texts({
  it: {
    groups: {
      Appartamenti: 'Appartamenti',
      Inquilini: 'Inquilini',
      Bollette: 'Bollette',
      Scadenze: 'Scadenze',
      'Saldo tra conti': 'Saldo tra conti',
      Movimenti: 'Movimenti',
      File: 'File',
    } as Record<Group, string>,
    tenantSince: (apartment: string, month: string) => `${apartment} · da ${month}`,
    billNumber: (number: string) => ` · N. ${number}`,
    period: (from: string, to: string) => `dal ${from} al ${to}`,
    opensSettlement: (label: string) => `apre il conguaglio ${label}`,
    outsidePeriods: 'fuori dai periodi di conguaglio',
    notBooked: 'in attesa di contabilizzazione',
    excluded: (reason: string) => `escluso: ${reason}`,
    systemApp: 'si apre con l’app di sistema',
    rents: 'Affitti e pagamenti',
    due: (date: string) => `scade il ${date}`,
    paid: (date: string) => `pagata il ${date}`,
    evenPair: (creditor: string, debtor: string) => `${creditor} e ${debtor}`,
    owes: (debtor: string, creditor: string) => `${debtor} deve a ${creditor}`,
    even: 'In pari',
    // search.ts
    search: 'Cerca',
    placeholder: 'Cerca bollette, inquilini, importi',
    esc: 'Esc',
    closeSearch: 'Chiudi la ricerca (Esc)',
    results: 'Risultati',
    keys: '↑ ↓ per scegliere · Invio per aprire · Esc per chiudere',
    more: (n: number) =>
      `${n === 1 ? 'Un altro' : `Altri ${String(n)}`}: aggiungi una parola per restringere.`,
    tally: (found: number, shown: number) =>
      found === 1
        ? '1 risultato'
        : shown < found
          ? `${String(found)} risultati, ${String(shown)} mostrati`
          : `${String(found)} risultati`,
    failed: 'Non è stato possibile leggere la cartella. Chiudi e riprova tra poco.',
    loading: 'Caricamento dei dati…',
    empty: 'Scrivi un nome, un fornitore, una data o un importo.',
    none: 'Nessun risultato.',
    stillReading: ' Sto ancora leggendo i file delle cartelle.',
    partial: ' Una parte della cartella non si legge: può mancare qualcosa.',
  },
  en: {
    groups: {
      Appartamenti: 'Apartments',
      Inquilini: 'Tenants',
      Bollette: 'Bills',
      Scadenze: 'Due dates',
      'Saldo tra conti': 'Balance between accounts',
      Movimenti: 'Transactions',
      File: 'Files',
    },
    tenantSince: (apartment: string, month: string) => `${apartment} · since ${month}`,
    billNumber: (number: string) => ` · No. ${number}`,
    period: (from: string, to: string) => `from ${from} to ${to}`,
    opensSettlement: (label: string) => `opens the ${label} settlement`,
    outsidePeriods: 'outside the settlement periods',
    notBooked: 'awaiting booking',
    excluded: (reason: string) => `excluded: ${reason}`,
    systemApp: 'opens with the system app',
    rents: 'Rents and payments',
    due: (date: string) => `due on ${date}`,
    paid: (date: string) => `paid on ${date}`,
    evenPair: (creditor: string, debtor: string) => `${creditor} and ${debtor}`,
    owes: (debtor: string, creditor: string) => `${debtor} owes ${creditor}`,
    even: 'Nothing owed',
    search: 'Search',
    placeholder: 'Search bills, tenants, amounts',
    esc: 'Esc',
    closeSearch: 'Close the search (Esc)',
    results: 'Results',
    keys: '↑ ↓ to choose · Enter to open · Esc to close',
    more: (n: number) =>
      `${n === 1 ? 'One more' : `${String(n)} more`}: add a word to narrow the search.`,
    tally: (found: number, shown: number) =>
      found === 1
        ? '1 result'
        : shown < found
          ? `${String(found)} results, ${String(shown)} shown`
          : `${String(found)} results`,
    failed: 'The folder could not be read. Close and try again in a moment.',
    loading: 'Loading the data…',
    empty: 'Type a name, a supplier, a date or an amount.',
    none: 'No results.',
    stillReading: ' Still reading the files of the folders.',
    partial: ' Part of the folder cannot be read: something may be missing.',
  },
});
