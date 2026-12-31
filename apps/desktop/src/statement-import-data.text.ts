import type { ImportResult } from '@bollette/core';
import { texts } from './i18n';
import { list } from './view-util';

/**
 * Written in the folder, Italian whatever the language of the screens (plan 106): the label of an
 * account made by an import, and the words in Cronologia of a bank profile saved alone. Not in
 * `texts()`.
 */
export const DISK = {
  accountLabel: 'Conto',
  profileSaved: 'Profilo della banca salvato',
} as const;

type Refused = Extract<ImportResult, { status: 'rejected' }>['reason'];

const count = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/** The texts of statement-import-data.ts, «Importa estratto conto» and «Leggi i nomi». */
export const TEXT = texts<{
  refused: Record<Refused, string>;
  unreadable: string;
  notAList: string;
  noAccount: string;
  badIban: string;
  ibanInUse: string;
  accountChanged: string;
  apartmentGone: string;
  unknownAccount: string;
  already: string;
  /** What was imported: new movements, those already there, the rows set aside and where to decide them. */
  imported: (added: number, known: number, held: number) => string;
  /** Where the copy of the file went (`writeNewFile`). */
  copy: (outcome: 'written' | 'file-exists' | 'not-copied') => string;
  undo: string;
  /** «Leggi i nomi» (R492): how many were read; then how many stay without a name. */
  namesRead: (filled: number) => string;
  namesLeft: (skipped: number) => string;
}>({
  it: {
    refused: {
      'unknown-account': 'Il conto non c’è più: ricarica la pagina.',
      'wrong-profile': 'Il conto è di un’altra banca: ricarica la pagina.',
      'wrong-account': 'L’IBAN non è quello del conto scritto nell’estratto: controllalo.',
      'bad-declared-account': 'Il numero di conto nell’estratto è troppo corto per riconoscerlo.',
      'masked-account':
        'Il numero di conto nell’estratto è nascosto: scarica di nuovo l’estratto con il conto in chiaro.',
      'needs-period': 'L’estratto non dice il suo periodo: Robin non può importarlo.',
      'period-mismatch': 'Il periodo non è quello dell’estratto.',
      'row-outside-period':
        'Una riga è fuori dal periodo scritto nell’estratto: il file sembra modificato.',
    },
    unreadable: 'Robin non riesce a leggere questo file: riprova, o scegline un altro.',
    notAList: 'Il file non è una «Lista operazioni» della banca che Robin sa leggere.',
    noAccount: 'L’estratto non dice il suo conto: Robin non può importarlo.',
    badIban: 'L’IBAN non è valido: controllalo.',
    ibanInUse: 'Questo IBAN è già di un altro conto, e non è quello dell’estratto: controllalo.',
    accountChanged: 'Il conto è cambiato nel frattempo: ricarica la pagina.',
    apartmentGone: 'L’appartamento non c’è più: ricarica la pagina.',
    unknownAccount:
      'Robin non conosce ancora il conto di questo estratto: scegli l’appartamento e scrivi il suo IBAN.',
    already: 'Questo estratto era già stato importato.',
    imported: (added, known, held) => {
      const k = known === 0 ? '' : `, ${count(known, 'già importato', 'già importati')}`;
      const h = held === 0 ? '' : `, ${count(held, 'riga messa da parte', 'righe messe da parte')}`;
      const why =
        held === 0
          ? ''
          : ' Le righe messe da parte sembrano doppioni o sono ancora prenotate: decidi in «Da rivedere · Movimenti» se tenerle o escluderle.';
      return `Estratto importato: ${count(added, 'movimento nuovo', 'movimenti nuovi')}${k}${h}.${why}`;
    },
    copy: (outcome) =>
      outcome === 'written'
        ? 'Il file è in Riservato_proprietari.'
        : outcome === 'file-exists'
          ? 'In Riservato_proprietari c’è già un file con il suo nome: lì non è stato copiato.'
          : 'Il file non è stato copiato in Riservato_proprietari: salvalo tu.',
    undo: 'Si annulla da Cronologia.',
    namesRead: (filled) =>
      filled === 0
        ? 'Nessun nome da leggere.'
        : `Robin ha letto il nome in ${count(filled, 'movimento', 'movimenti')}: Annulla in Cronologia.`,
    namesLeft: (skipped) =>
      `${count(skipped, 'movimento resta', 'movimenti restano')} senza nome: ${skipped === 1 ? 'è' : 'sono'} in un periodo di conguaglio chiuso.`,
  },
  en: {
    refused: {
      'unknown-account': 'The account is no longer there: reload the page.',
      'wrong-profile': 'The account belongs to another bank: reload the page.',
      'wrong-account': 'The IBAN does not match the account named in the bank statement: check it.',
      'bad-declared-account':
        'The account number in the bank statement is too short to recognise it.',
      'masked-account':
        'The account number in the bank statement is hidden: download the bank statement again with the account in full.',
      'needs-period': 'The bank statement does not say its period: Robin cannot import it.',
      'period-mismatch': 'The period is not the one of the bank statement.',
      'row-outside-period':
        'A row is outside the period written in the bank statement: the file seems to have been changed.',
    },
    unreadable: 'Robin cannot read this file: try again, or choose another one.',
    notAList: 'The file is not a bank «Lista operazioni» that Robin can read.',
    noAccount: 'The bank statement does not say its account: Robin cannot import it.',
    badIban: 'The IBAN is not valid: check it.',
    ibanInUse:
      'This IBAN already belongs to another account, and it is not the one of the bank statement: check it.',
    accountChanged: 'The account has changed in the meantime: reload the page.',
    apartmentGone: 'The apartment is no longer there: reload the page.',
    unknownAccount:
      'Robin does not know the account of this bank statement yet: choose the apartment and write its IBAN.',
    already: 'This bank statement was already imported.',
    imported: (added, known, held) => {
      const parts = [
        count(added, 'new transaction', 'new transactions'),
        ...(known === 0 ? [] : [`${String(known)} already imported`]),
        ...(held === 0 ? [] : [count(held, 'row set aside', 'rows set aside')]),
      ];
      const why =
        held === 0
          ? ''
          : ' Rows set aside look like duplicates or are still pending: decide in «To review · Transactions» whether to keep or exclude them.';
      return `Bank statement imported: ${list(parts)}.${why}`;
    },
    copy: (outcome) =>
      outcome === 'written'
        ? 'The file is in Riservato_proprietari.'
        : outcome === 'file-exists'
          ? 'Riservato_proprietari already has a file with its name: it was not copied there.'
          : 'The file was not copied to Riservato_proprietari: save it yourself.',
    undo: 'It can be undone from History.',
    namesRead: (filled) =>
      filled === 0
        ? 'No names to read.'
        : `Robin read the name in ${count(filled, 'transaction', 'transactions')}: Undo in History.`,
    namesLeft: (skipped) =>
      skipped === 1
        ? '1 transaction stays without a name: it is in a closed settlement period.'
        : `${String(skipped)} transactions stay without a name: they are in a closed settlement period.`,
  },
});
