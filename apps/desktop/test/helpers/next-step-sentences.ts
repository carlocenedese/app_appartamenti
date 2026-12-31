/**
 * Pre-release audit WORDS-5 (user1, 30 Dec 2026): a sentence said after something failed also says
 * what to do next. Each one as the screens say it, in Italian and in English: test/wording.test.ts
 * and test/en/wording.test.ts read this list.
 */
import { TEXT as BILL_ADD } from '../../src/bill-add.text';
import { TEXT as BILL_ADD_DATA } from '../../src/bill-add-data.text';
import { TEXT as CONDO_DATA } from '../../src/condo-data.text';
import { TEXT as FIRST_RUN } from '../../src/first-run.text';
import { TEXT as FOLDER_FILES } from '../../src/folder-files-data.text';
import { TEXT as MODULES_DATA } from '../../src/modules-data.text';
import { TEXT as MOVEMENTS } from '../../src/movements.text';
import { TEXT as SETTLEMENT_DATA } from '../../src/settlement-data.text';
import { TEXT as SHELL_DEMO } from '../../src/shell-demo.text';
import { TEXT as STATEMENT_IMPORT } from '../../src/statement-import-data.text';
import { TEXT as TAKEOVER_DATA } from '../../src/takeover-data.text';
import { TEXT as TAXES_DATA } from '../../src/taxes-data.text';
import { TEXT as TENANT } from '../../src/tenant.text';
import { TEXT as UPDATES } from '../../src/updates.text';
import { TEXT as VIEW_UTIL } from '../../src/view-util.text';

/** Where it is, what the catalogue says now, and the sentence in each language. */
export const NEXT_STEP_SENTENCES: readonly (readonly [string, string, string, string])[] = [
  [
    'folder-files-data.text.ts failed',
    FOLDER_FILES.failed,
    'Non è stato possibile rinominare il file. Riprova tra poco.',
    'The file could not be renamed. Try again in a moment.',
  ],
  [
    'settlement-data.text.ts excelFailed',
    SETTLEMENT_DATA.excelFailed,
    'Non è stato possibile creare l’Excel. Riprova.',
    'The Excel could not be created. Try again.',
  ],
  [
    'settlement-data.text.ts messageFailed',
    SETTLEMENT_DATA.messageFailed,
    'Non è stato possibile salvare il messaggio. Riprova tra poco.',
    'The message could not be saved. Try again in a moment.',
  ],
  [
    'taxes-data.text.ts exportRefused (any other reason)',
    TAXES_DATA.exportRefused(undefined, '2026'),
    'Non è stato possibile creare il file. Riprova tra poco.',
    'The file could not be created. Try again in a moment.',
  ],
  [
    'taxes-data.text.ts notSaved',
    TAXES_DATA.notSaved,
    'Non è stato possibile salvare. Riprova tra poco.',
    'The change could not be saved. Try again in a moment.',
  ],
  [
    'taxes-data.text.ts notConfirmed',
    TAXES_DATA.notConfirmed,
    'Non è stato possibile confermare la differenza. Riprova tra poco.',
    'The difference could not be confirmed. Try again in a moment.',
  ],
  [
    'modules-data.text.ts failed',
    MODULES_DATA.failed,
    'Non è stato possibile preparare il modulo. Riprova tra poco.',
    'The form could not be prepared. Try again in a moment.',
  ],
  [
    'bill-add.text.ts unreadPdf',
    BILL_ADD.unreadPdf,
    'Robin non ha potuto leggere il PDF scelto: riprova, o scegline un altro.',
    'Robin could not read the PDF you chose: try again, or choose another one.',
  ],
  [
    'bill-add-data.text.ts notCopied',
    BILL_ADD_DATA.notCopied,
    'Robin non ha potuto copiare il PDF nella cartella Bollette dell’appartamento: niente è stato salvato. Riprova tra poco.',
    'Robin could not copy the PDF into the apartment’s Bollette folder: nothing was saved. Try again in a moment.',
  ],
  [
    'movements.text.ts monthsFailed',
    MOVEMENTS.monthsFailed,
    'Non è stato possibile leggere i mesi. Premi «Annulla» e riprova tra poco.',
    'The months could not be read. Press «Cancel» and try again in a moment.',
  ],
  [
    'movements.text.ts notConfirmed',
    MOVEMENTS.notConfirmed,
    'Non è stato possibile confermare. Riprova tra poco.',
    'It could not be confirmed. Try again in a moment.',
  ],
  [
    'shell-demo.text.ts scanFailed',
    SHELL_DEMO.scanFailed,
    'Robin non è riuscito a leggere Da_smistare. Riprova con «Controlla Da_smistare», in «Da rivedere»; se succede ancora, aggiorna Robin.',
    'Robin could not read Da_smistare. Try again with «Check Da_smistare», in «To review»; if it happens again, update Robin.',
  ],
  [
    'shell-demo.text.ts reconcileFailed',
    SHELL_DEMO.reconcileFailed,
    'Robin non ha potuto riconciliare i movimenti. Chiudi e riapri Robin; se succede ancora, aggiorna Robin.',
    'Robin could not reconcile the transactions. Close and reopen Robin; if it happens again, update Robin.',
  ],
  [
    'shell-demo.text.ts notCopied',
    SHELL_DEMO.notCopied,
    'Non è stato possibile copiare il testo: selezionalo e copialo a mano.',
    'The text could not be copied: select it and copy it by hand.',
  ],
  [
    'tenant.text.ts notCopied',
    TENANT.notCopied,
    'Non è stato possibile copiare il testo: selezionalo e copialo a mano.',
    'The text could not be copied: select it and copy it by hand.',
  ],
  [
    'shell-demo.text.ts unreadableFile',
    SHELL_DEMO.unreadableFile,
    'Robin non riesce a leggere questo file: riprova, o scegline un altro.',
    'Robin cannot read this file: try again, or choose another one.',
  ],
  [
    'statement-import-data.text.ts unreadable',
    STATEMENT_IMPORT.unreadable,
    'Robin non riesce a leggere questo file: riprova, o scegline un altro.',
    'Robin cannot read this file: try again, or choose another one.',
  ],
  [
    'shell-demo.text.ts guideUnread',
    SHELL_DEMO.guideUnread,
    'Robin non riesce a caricare la guida. Riprova; se succede ancora, aggiorna Robin.',
    'Robin cannot load the guide. Try again; if it happens again, update Robin.',
  ],
  [
    'shell-demo.text.ts logUnread',
    SHELL_DEMO.logUnread,
    'Non è stato possibile leggere il registro delle modifiche. Riprova tra poco.',
    'The change log could not be read. Try again in a moment.',
  ],
  [
    'takeover-data.text.ts statementFailed',
    TAKEOVER_DATA.statementFailed,
    'Il prospetto non si può calcolare ora: riprova tra poco.',
    'The statement cannot be calculated now: try again in a moment.',
  ],
  [
    "takeover-data.text.ts statementRefused['settlement-error']",
    TAKEOVER_DATA.statementRefused['settlement-error'],
    'Il conguaglio del periodo di uscita non si può calcolare: controlla contratti, inquilini e rate.',
    'The settlement of the exit period cannot be calculated: check the contracts, the tenants and the instalments.',
  ],
  [
    'takeover-data.text.ts keepFailed',
    TAKEOVER_DATA.keepFailed,
    'Non si può registrare ora: riprova tra poco.',
    'It cannot be recorded now: try again in a moment.',
  ],
  [
    'tenant.text.ts unreadable',
    TENANT.unreadable,
    'La cartella ora non si legge: forse è stata spostata o rinominata, oppure Dropbox non è raggiungibile.',
    'The folder cannot be read now: it may have been moved or renamed, or Dropbox cannot be reached.',
  ],
  [
    'first-run.text.ts noPicker',
    FIRST_RUN.noPicker,
    'Non è stato possibile aprire la scelta della cartella. Riprova tra poco.',
    'The folder choice could not be opened. Try again in a moment.',
  ],
  [
    'first-run.text.ts unreadable',
    FIRST_RUN.unreadable,
    'Non è stato possibile leggere la cartella. Riprova tra poco.',
    'The folder could not be read. Try again in a moment.',
  ],
  [
    'first-run.text.ts notRaised',
    FIRST_RUN.notRaised,
    'Non è stato possibile aggiornare i dati della cartella. Riprova tra poco.',
    'The folder data could not be refreshed. Try again in a moment.',
  ],
  [
    'first-run.text.ts notSavedShort',
    FIRST_RUN.notSavedShort,
    'Non è stato possibile salvare. Riprova tra poco.',
    'The change could not be saved. Try again in a moment.',
  ],
  [
    'updates.text.ts saveError',
    UPDATES.saveError,
    'Non è stato possibile salvare. Riprova tra poco.',
    'The change could not be saved. Try again in a moment.',
  ],
  [
    'view-util.text.ts notSaved',
    VIEW_UTIL.notSaved,
    'Non è stato possibile salvare. Riprova tra poco.',
    'The change could not be saved. Try again in a moment.',
  ],
  [
    'condo-data.text.ts negative (new)',
    CONDO_DATA.negative,
    'Una rata ordinaria non può avere un importo negativo: scrivi un importo, anche 0,00.',
    'An ordinary instalment cannot have a negative amount: write an amount, 0,00 too.',
  ],
];
