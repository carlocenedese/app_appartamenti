import type { Bill, ClosePeriodResult, CloseWaiting, MarkCloseResult } from '@bollette/core';
import type { DocumentRefusalReason } from './documents';
import { texts } from './i18n';
import { list } from './view-util';

/**
 * The message to the tenants (choice 4): Italian in every language, because the tenants read it
 * (glossary, «Messaggio agli inquilini»); it is copied and saved as `.txt`, so not in `texts()`.
 */
export const MESSAGE = {
  /** The first line: the period, the apartment, costs and flat charges paid. */
  hello: (provisional: boolean, label: string, apartment: string, costs: string, forfait: string) =>
    `Ciao a tutti, ecco il conguaglio${provisional ? ' provvisorio' : ''} ${label} di ${apartment}: costi ${costs}, forfait versati ${forfait}.`,
  /** One who owes: «Marco € 12,00 (già versati € 5,00)». */
  owes: (name: string, amount: string, paid?: string) =>
    `${name} ${amount}${paid === undefined ? '' : ` (già versati ${paid})`}`,
  toPay: (each: readonly string[]) => `Da pagare: ${each.join(', ')}.`,
  /** `toWhom`: «A Marco», «Ad Anna». */
  back: (toWhom: string, amount: string, deposit: boolean) =>
    deposit
      ? `${toWhom} restituisco ${amount} insieme alla caparra.`
      : `${toWhom} restituisco ${amount}.`,
  nobody: 'Nessuno deve niente.',
  /** The name of a tenant without a record. */
  noCard: 'Inquilino senza scheda',
};

type MarkRefusal = Extract<MarkCloseResult, { status: 'refused' }>['reason'];
type CloseRefusal = Exclude<
  Extract<ClosePeriodResult, { status: 'refused' }>['reason'],
  'cannot-close' | 'tari-december-missing'
>;
/** The refusals said with words of their own; the others say the data changed (`stale`). */
type MarkWords = Extract<
  MarkRefusal,
  | 'inconsistent-store'
  | 'not-closed'
  | 'unknown-tenant'
  | 'no-supplementary'
  | 'invalid-amount'
  | 'over-remaining'
>;
type ExcelRefusal = Extract<
  DocumentRefusalReason,
  | 'file-exists'
  | 'newer-data'
  | 'missing-tenant'
  | 'settlement-input'
  | 'inconsistent-store'
  | 'ambiguous-period'
  | 'bad-periods'
  | 'bad-default-folder'
  | 'write-interrupted'
  | 'old-unreadable'
  | 'version-failed'
  | 'replace-failed'
>;

/** The texts of settlement-data.ts: the writes of «Conguaglio» and the lines of a refused closing. */
export const TEXT = texts<{
  noCard: string;
  again: string;
  stale: string;
  mark: Record<MarkWords, string>;
  /** `left`: what can still be marked, an amount. */
  over: (left: string) => string;
  /** Main marked, the supplementary refused. */
  supplementaryFailed: (name: string) => string;
  /** A partial mark of parts with opposite signs: `left` signed, as the panel shows it. */
  partLeft: (name: string, left: string) => string;
  partial: (name: string, left: string) => string;
  marked: (name: string) => string;
  /** The waiting reasons of an item that holds the period open. */
  waiting: Record<CloseWaiting, string>;
  /** A credit note waits for money coming in. */
  waitingCredit: string;
  /** Rent or flat charge of a month of a tenant, still missing. */
  missingMoney: (rent: boolean, month: string, name: string, amount: string) => string;
  someBill: (why: string) => string;
  bill: (
    category: Bill['category'],
    supplier: string,
    amount: string,
    from: string,
    to: string,
    why: string,
  ) => string;
  someRate: (why: string) => string;
  rate: (index: number, tari: boolean, due: string, why: string) => string;
  close: Record<CloseRefusal, string>;
  /** E7: the returned deposit marked the settlement of these tenants in the closing. */
  depositMarked: (names: readonly string[]) => string;
  closed: string;
  rentsNotReceived: (n: number) => string;
  rentExcesses: string;
  cannotClose: string;
  tariDecember: (month: string) => string;
  reopened: string;
  notClosed: string;
  missingReason: string;
  sent: string;
  excelSame: (path: string) => string;
  excelSaved: (path: string, kept: boolean) => string;
  excel: Record<ExcelRefusal, string>;
  excelFailed: string;
  newer: string;
  messageFailed: string;
  messageSaved: (path: string) => string;
  messageExists: string;
  interrupted: string;
}>({
  it: {
    noCard: MESSAGE.noCard,
    again: 'Non è stato possibile salvare. Riprova tra poco.',
    stale: 'I dati sono cambiati: apri di nuovo il conguaglio e riprova.',
    mark: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'not-closed': 'Il conguaglio non è chiuso: il saldo si segna dopo la chiusura.',
      'unknown-tenant': 'Questo inquilino non è nel conguaglio chiuso.',
      'no-supplementary': 'Per questo inquilino non resta niente da segnare.',
      'invalid-amount': 'Scrivi un importo più di zero.',
      'over-remaining': "L'importo è più di quanto resta.",
    },
    over: (left) =>
      `L'importo è più di quanto resta (${left}): un pagamento in più si registra come pagamento, non come saldo.`,
    supplementaryFailed: (name) =>
      `Saldo di ${name} segnato; il conguaglio supplementare non si è potuto segnare: riprova.`,
    partLeft: (name, left) => `Saldo parziale di ${name} segnato: resta da segnare ${left}.`,
    partial: (name, left) => `Saldo parziale di ${name} segnato: restano ${left}.`,
    marked: (name) => `Saldo di ${name} segnato.`,
    waiting: {
      debit: 'in attesa di pagamento',
      unverified: 'da verificare',
      'amount-differs': 'importo diverso',
      'owner-share': 'la parte della proprietà è maggiore della rata',
      recovery: 'il recupero aspetta il pagamento della rata',
    },
    waitingCredit: "in attesa dell'accredito",
    missingMoney: (rent, month, name, amount) =>
      `${rent ? 'Affitto' : 'Forfait'} di ${month} di ${name}: mancano ${amount}.`,
    someBill: (why) => `Una bolletta: ${why}.`,
    bill: (category, supplier, amount, from, to, why) =>
      `Bolletta ${
        {
          elettricita: 'della luce',
          gas: 'del gas',
          acqua: "dell'acqua",
          internet: 'di internet',
          altro: 'di altro tipo',
        }[category]
      } ${supplier} di ${amount} dal ${from} al ${to}: ${why}.`,
    someRate: (why) => `Una rata: ${why}.`,
    rate: (index, tari, due, why) =>
      `Rata ${String(index)} ${tari ? 'della TARI' : 'del condominio'}, scadenza ${due}: ${why}.`,
    close: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'unknown-apartment': 'I dati sono cambiati: apri di nuovo il conguaglio e riprova.',
      'unknown-period': 'I dati sono cambiati: apri di nuovo il conguaglio e riprova.',
      'ambiguous-period':
        'Due contratti danno a questo periodo date diverse: controlla i contratti.',
      'already-closed': 'Il conguaglio è già chiuso.',
      'settlement-error':
        'Il conguaglio di questo periodo non si può calcolare: controlla le rate.',
    },
    depositMarked: (names) =>
      names.length > 1
        ? `I saldi di ${names.slice(0, -1).join(', ')} e ${names.at(-1) ?? ''} sono segnati con la caparra.`
        : `Il saldo di ${names[0] ?? ''} è segnato con la caparra.`,
    closed: 'Conguaglio chiuso.',
    rentsNotReceived: (n) =>
      `${n === 1 ? 'Un canone non incassato resta' : `${String(n)} canoni non incassati restano`} nel conguaglio come «Canone non incassato».`,
    rentExcesses: 'Ci sono affitti pagati in più da decidere in Da rivedere.',
    cannotClose: 'Il conguaglio non si può ancora chiudere:',
    tariDecember: (month) => `Avviso TARI di ${month}: in attesa di pagamento.`,
    reopened: 'Conguaglio riaperto: il calcolo è di nuovo provvisorio.',
    notClosed: 'Il conguaglio non è chiuso: non c’è niente da riaprire.',
    missingReason: 'Scrivi il motivo della riapertura.',
    sent: 'Conguaglio segnato come inviato.',
    excelSame: (path) =>
      `L'Excel in ${path} è già aggiornato: non c'era niente di nuovo da salvare.`,
    excelSaved: (path, kept) =>
      `Excel salvato in ${path}.${
        kept
          ? " La versione di prima è in _app/excel_versioni. Se l'Excel era aperto, chiudilo senza salvare e riaprilo."
          : ''
      }`,
    excel: {
      'file-exists': 'Un file con lo stesso nome è appena comparso: riprova.',
      'newer-data': 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
      'missing-tenant': 'Manca la scheda di un inquilino del periodo: aggiungila e riprova.',
      'settlement-input':
        'Il conguaglio di questo periodo non si può calcolare: controlla le rate.',
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'ambiguous-period':
        'Due contratti danno a questo periodo date diverse: controlla i contratti.',
      'bad-periods': 'Le date del periodo non si possono usare: controlla i contratti.',
      'bad-default-folder':
        "La cartella dell'Excel non si può usare: controlla che non ci sia un file con lo stesso nome.",
      'write-interrupted':
        "La scrittura dell'Excel si è interrotta: cancella il file a metà nella cartella Excel e riprova.",
      'old-unreadable':
        "Robin non ha potuto leggere l'Excel che c'è già: controlla il file e riprova; non è stato toccato.",
      'version-failed':
        "Robin non ha potuto conservare l'Excel di prima in _app/excel_versioni: l'Excel non è stato rifatto ed è rimasto com'era.",
      'replace-failed':
        "Robin non ha potuto sostituire l'Excel: forse è aperto in un altro programma. Chiudilo e riprova; la versione di prima è già in _app/excel_versioni.",
    },
    excelFailed: 'Non è stato possibile creare l’Excel. Riprova.',
    newer: 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    messageFailed: 'Non è stato possibile salvare il messaggio. Riprova tra poco.',
    messageSaved: (path) => `Messaggio salvato in ${path}.`,
    messageExists: "Il messaggio di oggi c'è già: spostalo o rinominalo per farne uno nuovo.",
    interrupted: 'La scrittura si è interrotta: cancella il file a metà e riprova.',
  },
  en: {
    noCard: 'Tenant without details',
    again: 'The change could not be saved. Try again in a moment.',
    stale: 'The data have changed: open the settlement again and retry.',
    mark: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'not-closed':
        'The settlement is not closed: a balance payment is recorded after the closing.',
      'unknown-tenant': 'This tenant is not in the closed settlement.',
      'no-supplementary': 'Nothing is left to record for this tenant.',
      'invalid-amount': 'Write an amount greater than zero.',
      'over-remaining': 'The amount is more than what is left.',
    },
    over: (left) =>
      `The amount is more than what is left (${left}): an extra payment is recorded as a payment, not as a balance payment.`,
    supplementaryFailed: (name) =>
      `Balance payment recorded for ${name}; the supplementary settlement could not be recorded: try again.`,
    partLeft: (name, left) =>
      `Partial balance payment recorded for ${name}: ${left} is still to record.`,
    partial: (name, left) => `Partial balance payment recorded for ${name}: ${left} left.`,
    marked: (name) => `Balance payment recorded for ${name}.`,
    waiting: {
      debit: 'awaiting payment',
      unverified: 'to verify',
      'amount-differs': 'different amount',
      'owner-share': 'the owner’s share is larger than the instalment',
      recovery: 'the recovery waits for the instalment to be paid',
    },
    waitingCredit: 'awaiting the credit',
    missingMoney: (rent, month, name, amount) =>
      `${rent ? 'Rent' : 'Flat-rate contribution'} for ${month} from ${name}: ${amount} missing.`,
    someBill: (why) => `A bill: ${why}.`,
    bill: (category, supplier, amount, from, to, why) =>
      `${
        {
          elettricita: 'Electricity',
          gas: 'Gas',
          acqua: 'Water',
          internet: 'Internet',
          altro: 'Other',
        }[category]
      } bill from ${supplier}, ${amount}, from ${from} to ${to}: ${why}.`,
    someRate: (why) => `An instalment: ${why}.`,
    rate: (index, tari, due, why) =>
      `${tari ? 'TARI' : 'Building fees'} instalment ${String(index)}, due ${due}: ${why}.`,
    close: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'unknown-apartment': 'The data have changed: open the settlement again and retry.',
      'unknown-period': 'The data have changed: open the settlement again and retry.',
      'ambiguous-period': 'Two contracts give this period different dates: check the contracts.',
      'already-closed': 'The settlement is already closed.',
      'settlement-error':
        'The settlement of this period cannot be calculated: check the instalments.',
    },
    depositMarked: (names) =>
      names.length > 1
        ? `The balances of ${list(names)} are marked with the deposit.`
        : `The balance of ${names[0] ?? ''} is marked with the deposit.`,
    closed: 'Settlement closed.',
    rentsNotReceived: (n) =>
      n === 1
        ? 'One rent not received stays in the settlement as «Rent not received».'
        : `${String(n)} rents not received stay in the settlement as «Rent not received».`,
    rentExcesses: 'Some rents were overpaid: decide what to do with them in To review.',
    cannotClose: 'The settlement cannot be closed yet:',
    tariDecember: (month) => `TARI notice for ${month}: awaiting payment.`,
    reopened: 'Settlement reopened: the calculation is provisional again.',
    notClosed: 'The settlement is not closed: there is nothing to reopen.',
    missingReason: 'Write the reason for reopening.',
    sent: 'Settlement marked as sent.',
    excelSame: (path) =>
      `The Excel in ${path} is already up to date: there was nothing new to save.`,
    excelSaved: (path, kept) =>
      `Excel saved in ${path}.${
        kept
          ? ' The one before is in _app/excel_versioni. If the Excel was open, close it without saving and open it again.'
          : ''
      }`,
    excel: {
      'file-exists': 'A file with the same name has just appeared: try again.',
      'newer-data': 'Some data are from a newer version of Robin: update Robin.',
      'missing-tenant':
        'The details of a tenant of the period are missing: add them and try again.',
      'settlement-input':
        'The settlement of this period cannot be calculated: check the instalments.',
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'ambiguous-period': 'Two contracts give this period different dates: check the contracts.',
      'bad-periods': 'The dates of the period cannot be used: check the contracts.',
      'bad-default-folder':
        'The folder of the Excel cannot be used: check that there is no file with the same name.',
      'write-interrupted':
        'Writing the Excel stopped: delete the half-written file in the Excel folder and try again.',
      'old-unreadable':
        'Robin could not read the Excel already there: check the file and try again; it was not touched.',
      'version-failed':
        'Robin could not keep the earlier Excel in _app/excel_versioni: the Excel was not made again and is as it was.',
      'replace-failed':
        'Robin could not replace the Excel: it may be open in another program. Close it and try again; the one before is already in _app/excel_versioni.',
    },
    excelFailed: 'The Excel could not be created. Try again.',
    newer: 'Some data are from a newer version of Robin: update Robin.',
    messageFailed: 'The message could not be saved. Try again in a moment.',
    messageSaved: (path) => `Message saved in ${path}.`,
    messageExists: 'Today’s message already exists: move or rename it to make a new one.',
    interrupted: 'Writing stopped: delete the half-written file and try again.',
  },
});
