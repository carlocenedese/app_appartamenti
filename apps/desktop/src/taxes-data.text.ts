import type { F24Refusal } from '@bollette/core';
import type { DocumentRefusalReason } from './documents';
import { texts } from './i18n';
import { list } from './view-util';

/** The summary of the export in the journal: Italian in every language (the others read it). */
export const JOURNAL = {
  exported: (year: string) => `Esportato il file per il commercialista del ${year}.`,
};

/** The texts of taxes-data.ts: the writes of «Tasse e stime». */
export const TEXT = texts<{
  blocked: string;
  gone: string;
  noEstimate: string;
  notSaved: string;
  /** One estimate, `removed` or saved; `n` more than one, changed together. */
  estimates: (n: number, removed: boolean) => string;
  noCopy: (before: string) => string;
  copiedAlready: (before: string) => string;
  anApartment: string;
  haveEstimates: (names: readonly string[], year: string) => string;
  copied: (before: string, names: readonly string[], missing: readonly string[]) => string;
  confirmed: string;
  sameNote: string;
  noteChanged: string;
  differenceChanged: string;
  noDiscrepancy: string;
  writeNote: string;
  notConfirmed: string;
  assigned: string;
  assignedAlready: string;
  badParts: string;
  badShares: string;
  /** The parts do not make `amount`: less than it when the F24 also pays the IMU. */
  sum: (amount: string, imu: boolean) => string;
  notTax: string;
  reassign: Record<F24Refusal, string>;
  even: (a: string, b: string) => string;
  /** `debtor` owes `amount` to `creditor`. */
  owes: (debtor: string, amount: string, creditor: string) => string;
  /** `now` and `before` already said; `before` an amount when nobody owed. */
  balance: (now: string, before: string) => string;
  moves: (apartment: string) => string;
  imuAssignable: string;
  alreadyOf: (apartment: string) => string;
  moved: (apartment: string) => string;
  exported: (path: string) => string;
  noJournal: (text: string) => string;
  /** The reason of a refused export; another or none: the file could not be made. */
  exportRefused: (reason: DocumentRefusalReason | undefined, year: string) => string;
}>({
  it: {
    blocked: 'La cartella va controllata: per ora non si può scrivere.',
    gone: 'Un appartamento non c’è più: ricarica la pagina.',
    noEstimate: 'Nessuna stima cambiata.',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    estimates: (n, removed) =>
      n === 1
        ? `Stima ${removed ? 'tolta' : 'salvata'}. Si annulla da Cronologia.`
        : `Stime cambiate: ${String(n)}. Si annullano insieme da Cronologia.`,
    noCopy: (before) => `Nel ${before} non ci sono stime da copiare.`,
    copiedAlready: (before) => `Le stime del ${before} erano già copiate: la pagina è aggiornata.`,
    anApartment: 'un appartamento',
    haveEstimates: (names, year) =>
      `${list(names)} ${names.length === 1 ? 'ha' : 'hanno'} già delle stime nel ${year}: non è stato copiato nulla.`,
    copied: (before, names, missing) =>
      `Copiate le stime del ${before} per ${list(names)}: controllale. Si annullano da Cronologia.${
        missing.length === 0 ? '' : ` Nel ${before} non c’erano stime per ${list(missing)}.`
      }`,
    confirmed: 'Differenza confermata. Si annulla da Cronologia.',
    sameNote: 'La nota è già questa.',
    noteChanged: 'Nota cambiata. Si annulla da Cronologia.',
    differenceChanged: 'Questa differenza è cambiata: la pagina è aggiornata.',
    noDiscrepancy: 'Questa voce non è più una discrepanza: la pagina è aggiornata.',
    writeNote: 'Scrivi una nota.',
    notConfirmed: 'Non è stato possibile confermare la differenza. Riprova tra poco.',
    assigned: 'Uscita assegnata. Si annulla da Cronologia.',
    assignedAlready: 'Questa uscita è già assegnata così.',
    badParts:
      'Le parti non vanno: ogni voce e anno una volta sola, con un importo maggiore di zero.',
    badShares:
      'Gli importi per appartamento devono fare insieme le parti, per appartamenti di questo contribuente.',
    sum: (amount, imu) =>
      imu
        ? `Le parti devono fare meno di ${amount}: il resto dell’F24 paga la rata dell’IMU.`
        : `Le parti devono fare insieme ${amount}, l’importo dell’uscita.`,
    notTax: 'Questa uscita non è più un’uscita «Tasse» da assegnare: la pagina è aggiornata.',
    reassign: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'unknown-f24': 'Questa uscita non è più un F24 confermato: la pagina è aggiornata.',
      'unknown-apartment': 'Questo appartamento non c’è più: la pagina è aggiornata.',
      'imu-assigned': 'Questo F24 è su una rata dell’IMU: toglilo prima dalla rata (Cronologia).',
      'tax-assigned': 'Questo F24 è assegnato a una tassa: togli prima l’assegnazione in «Tasse».',
      'payable-linked': 'Questo F24 paga una voce di «Scadenze e pagamenti»: toglilo prima da lì.',
      'recovery-linked': 'Questo F24 è nel recupero dagli inquilini: annulla prima il recupero.',
    },
    even: (a, b) => `${a} e ${b} sono pari`,
    owes: (debtor, amount, creditor) =>
      `${debtor} deve ${amount} ${/^[aeiou]/i.test(creditor) ? `ad ${creditor}` : `a ${creditor}`}`,
    balance: (now, before) => `Saldo tra conti: ${now} (prima ${before}).`,
    moves: (apartment) => `L’F24 passa nelle tasse di ${apartment}.`,
    imuAssignable: 'Potrà essere assegnato a una rata dell’IMU in «Scadenze e pagamenti».',
    alreadyOf: (apartment) => `Questo F24 è già di ${apartment}.`,
    moved: (apartment) =>
      `F24 passato ${/^[aeiou]/i.test(apartment) ? `ad ${apartment}` : `a ${apartment}`}. Si annulla da Cronologia.`,
    exported: (path) => `File per il commercialista salvato in ${path}.`,
    noJournal: (text) => `${text} Non è stato possibile scriverlo nel registro.`,
    exportRefused: (reason, year) =>
      reason === 'file-exists'
        ? `Il file del ${year} c’è già: spostalo o rinominalo per farne uno nuovo.`
        : reason === 'newer-data'
          ? 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.'
          : reason === 'inconsistent-store'
            ? 'La cartella va controllata: per ora non si può scrivere.'
            : reason === 'bad-default-folder'
              ? 'La cartella del file non si può usare: controlla che non ci sia un file con lo stesso nome.'
              : reason === 'write-interrupted'
                ? 'La scrittura si è interrotta: cancella il file a metà e riprova.'
                : 'Non è stato possibile creare il file. Riprova tra poco.',
  },
  en: {
    blocked: 'The folder needs checking: nothing can be written for now.',
    gone: 'An apartment is no longer there: reload the page.',
    noEstimate: 'No estimate changed.',
    notSaved: 'The change could not be saved. Try again in a moment.',
    estimates: (n, removed) =>
      n === 1
        ? `Estimate ${removed ? 'removed' : 'saved'}. It can be undone from History.`
        : `${String(n)} estimates changed. They can be undone together from History.`,
    noCopy: (before) => `There are no ${before} estimates to copy.`,
    copiedAlready: (before) =>
      `The ${before} estimates were already copied: the page is up to date.`,
    anApartment: 'an apartment',
    haveEstimates: (names, year) =>
      `${list(names)} already ${names.length === 1 ? 'has' : 'have'} estimates in ${year}: nothing was copied.`,
    copied: (before, names, missing) =>
      `The ${before} estimates were copied for ${list(names)}: check them. They can be undone from History.${
        missing.length === 0 ? '' : ` In ${before} there were no estimates for ${list(missing)}.`
      }`,
    confirmed: 'Difference confirmed. It can be undone from History.',
    sameNote: 'The note is unchanged.',
    noteChanged: 'Note changed. It can be undone from History.',
    differenceChanged: 'This difference has changed: the page is up to date.',
    noDiscrepancy: 'This item is no longer a discrepancy: the page is up to date.',
    writeNote: 'Write a note.',
    notConfirmed: 'The difference could not be confirmed. Try again in a moment.',
    assigned: 'Outgoing assigned. It can be undone from History.',
    assignedAlready: 'This outgoing is already assigned this way.',
    badParts:
      'The parts are not valid: each item and year only once, with an amount greater than zero.',
    badShares:
      'The amounts per apartment must add up to the parts, for apartments of this taxpayer.',
    sum: (amount, imu) =>
      imu
        ? `The parts must add up to less than ${amount}: the rest of the F24 pays the IMU instalment.`
        : `The parts must add up to ${amount}, the amount of the outgoing.`,
    notTax: 'This outgoing is no longer a «Taxes» outgoing to assign: the page is up to date.',
    reassign: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'unknown-f24': 'This outgoing is no longer a confirmed F24: the page is up to date.',
      'unknown-apartment': 'This apartment is no longer there: the page is up to date.',
      'imu-assigned':
        'This F24 is on an IMU instalment: remove it from the instalment first (History).',
      'tax-assigned': 'This F24 is assigned to a tax: remove the assignment in «Taxes» first.',
      'payable-linked':
        'This F24 pays an item of «Due dates and payments»: remove it from there first.',
      'recovery-linked': 'This F24 is in the recovery from the tenants: undo the recovery first.',
    },
    even: (a, b) => `nothing owed between ${a} and ${b}`,
    owes: (debtor, amount, creditor) => `${debtor} owes ${amount} to ${creditor}`,
    balance: (now, before) => `Balance between accounts: ${now} (before: ${before}).`,
    moves: (apartment) => `The F24 moves to the taxes of ${apartment}.`,
    imuAssignable: 'It can be assigned to an IMU instalment in «Due dates and payments».',
    alreadyOf: (apartment) => `This F24 already belongs to ${apartment}.`,
    moved: (apartment) => `F24 moved to ${apartment}. It can be undone from History.`,
    exported: (path) => `File for the accountant saved in ${path}.`,
    noJournal: (text) => `${text} It could not be written in the change log.`,
    exportRefused: (reason, year) =>
      reason === 'file-exists'
        ? `The ${year} file already exists: move or rename it to make a new one.`
        : reason === 'newer-data'
          ? 'Some data are from a newer version of Robin: update Robin.'
          : reason === 'inconsistent-store'
            ? 'The folder needs checking: nothing can be written for now.'
            : reason === 'bad-default-folder'
              ? 'The folder of the file cannot be used: check that there is no file with the same name.'
              : reason === 'write-interrupted'
                ? 'The writing was interrupted: delete the half-written file and try again.'
                : 'The file could not be created. Try again in a moment.',
  },
});
