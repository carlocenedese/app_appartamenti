import type { PastSummary } from '@bollette/core';
import { texts } from './i18n';
import { list } from './view-util';

type Missing = keyof PastSummary['missing'];

/** The texts of past-import-data.ts: «Importa annualità conclusa» and what a file lacks. */
export const TEXT = texts<{
  blocked: string;
  imported: (bills: number, settlements: number, skipped: number) => string;
  overlap: (labels: readonly string[]) => string;
  nothingNew: string;
  empty: string;
  invalid: string;
  contracts: string;
  unknownApartment: string;
  newer: string;
  /** What the file lacks: each item with the bills it misses in (`all`: every one). */
  missing: (
    items: readonly { what: Missing; n: number; all: boolean }[],
    noSettlements: boolean,
  ) => string;
}>({
  it: {
    blocked: 'La cartella va controllata: per ora non si può scrivere.',
    imported: (bills, settlements, skipped) => {
      const rows = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
      const left =
        skipped === 0
          ? ''
          : ` ${rows(skipped, 'riga era già importata ed è stata lasciata fuori', 'righe erano già importate e sono state lasciate fuori')}.`;
      return (
        `Annualità importata: ${rows(bills, 'bolletta', 'bollette')}, ` +
        `${rows(settlements, 'riga', 'righe')} di conguaglio.${left}`
      );
    },
    overlap: (labels) =>
      `Questi mesi sono già nei periodi che Robin gestisce (${labels.join(', ')}): scegli mesi che finiscono prima.`,
    nothingNew: 'Queste righe sono già tutte importate: niente di nuovo.',
    empty: 'Non resta nessuna riga da importare.',
    invalid: 'Controlla il nome e i mesi dell’annualità.',
    contracts:
      'Prima vanno controllati i contratti dell’appartamento: Robin non sa quali mesi gestisce.',
    unknownApartment: 'L’appartamento non c’è più: ricarica la pagina.',
    newer: 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    missing: (items, noSettlements) => {
      const words: Record<Missing, string> = {
        type: 'il tipo',
        amount: 'l’importo',
        finalAmount: 'l’importo finale',
        issueDate: 'la data di emissione',
        months: 'i mesi',
      };
      const parts = items.map(
        ({ what, n, all }) =>
          `${words[what]} ${all ? 'in tutte' : `in ${String(n)} ${n === 1 ? 'bolletta' : 'bollette'}`}`,
      );
      if (noSettlements) parts.push('nessun foglio Conguagli');
      return `Non nel file: ${parts.join(', ')}.`;
    },
  },
  en: {
    blocked: 'The folder needs checking: nothing can be written for now.',
    imported: (bills, settlements, skipped) => {
      const left =
        skipped === 0
          ? ''
          : skipped === 1
            ? ' 1 row was already imported and was left out.'
            : ` ${String(skipped)} rows were already imported and were left out.`;
      return `Lease year imported: ${String(bills)} ${bills === 1 ? 'bill' : 'bills'}, ${String(settlements)} settlement ${settlements === 1 ? 'row' : 'rows'}.${left}`;
    },
    overlap: (labels) =>
      `These months are already in the periods Robin manages (${list(labels)}): choose months that end earlier.`,
    nothingNew: 'These rows are all imported already: nothing new.',
    empty: 'No row is left to import.',
    invalid: 'Check the name and the months of the lease year.',
    contracts:
      'The contracts of the apartment need checking first: Robin does not know which months it manages.',
    unknownApartment: 'The apartment is no longer there: reload the page.',
    newer: 'Some data are from a newer version of Robin: update Robin.',
    missing: (items, noSettlements) => {
      const words: Record<Missing, string> = {
        type: 'the type',
        amount: 'the amount',
        finalAmount: 'the final amount',
        issueDate: 'the issue date',
        months: 'the months',
      };
      const parts = items.map(
        ({ what, n, all }) =>
          `${words[what]} ${all ? 'in all bills' : `in ${String(n)} ${n === 1 ? 'bill' : 'bills'}`}`,
      );
      if (noSettlements) parts.push('no Conguagli sheet');
      return `Not in the file: ${list(parts)}.`;
    },
  },
});
