import { texts } from './i18n';

/** The texts of shell-demo.ts: the frame's own messages, banners and loading lines. */
export const TEXT = texts({
  it: {
    devOnly: 'Con i dati fissi non si salva: apri la cartella di prova dall’avviso in alto.',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    noFiles: 'Nella cartella di prova l’Excel e il messaggio non si salvano: si provano nell’app.',
    notProposed: (what?: string) =>
      `${what ?? 'La bolletta'} non sarà più proposta per questo movimento.`,
    previewInApp: "L'anteprima si vede nell'app.",
    updateAvailable: (version: string) => `È disponibile Robin ${version}`,
    update: 'Aggiorna',
    openTrial: 'Apri la cartella di prova',
    backToFixed: 'Torna ai dati fissi',
    fixedTitle: 'Versione di sviluppo: dati fissi, inventati.',
    trialTitle: 'Cartella di prova: dati inventati, salvataggi veri.',
    fixedDetail:
      'Qui non si salva niente. Nella cartella di prova conferme e modifiche funzionano come nell’app.',
    trialDetail:
      'Quello che salvi resta finché non ricarichi la pagina: la cartella è in memoria, niente va sul disco.',
    pageNotReady: 'Questa pagina non è ancora pronta.',
    tabNotReady: 'Questa scheda non è ancora pronta.',
    documents: 'Documenti',
    movements: 'Movimenti',
    groupGone: "Questo gruppo non è più nell'elenco di questo computer.",
    relocated: (name: string) => `Nuova posizione salvata per «${name}».`,
    forgotten: "Cartella tolta dall'elenco: i file restano dove sono.",
    openNotForgotten: 'Il gruppo aperto non si toglie: apri prima un altro gruppo.',
    notOpened: 'Robin non ha potuto aprirlo: forse è stato spostato o rinominato.',
    notImported: 'Non è stato possibile importare i file. Riprova tra poco.',
    copied: 'Testo copiato.',
    notCopied: 'Non è stato possibile copiare il testo: selezionalo e copialo a mano.',
    dismissed: 'Fatto: il file non verrà più segnalato.',
    unreadableFile: 'Robin non riesce a leggere questo file: riprova, o scegline un altro.',
    noRegister: 'In questo file Robin non trova il registro delle bollette né il foglio Conguagli.',
    folderUnread: 'Non è stato possibile leggere la cartella. Riprova tra poco.',
    apartmentGone: 'L’appartamento non c’è più: ricarica la pagina.',
    apartmentUnread: 'Non è stato possibile leggere l’appartamento: riprova.',
    tenantGone:
      'Questo inquilino non ha più una presenza in questo appartamento: ricarica la pagina.',
    tenantUnread: 'Non è stato possibile leggere l’inquilino: riprova.',
    importStatement: 'Importa estratto conto',
    readNames: 'Leggi i nomi',
    namesUnread: 'Robin non ha potuto leggere i nomi: riprova tra poco.',
    namesToRead: (n: number) =>
      n === 1
        ? 'Un movimento importato prima non ha il nome di chi ha pagato o ricevuto: Robin può leggerlo dalla descrizione.'
        : `${String(n)} movimenti importati prima non hanno il nome di chi ha pagato o ricevuto: Robin può leggerlo dalla descrizione.`,
    notExcluded: 'Questo movimento non è più escluso: se aspetta una conferma, è qui sotto.',
    undoWaits: 'Robin sta leggendo Da_smistare: annulla appena ha finito.',
    notUndone: 'Non è stato possibile annullare. Riprova tra poco.',
    loadingMovements: 'Carico i movimenti…',
    movementsRefused: 'I movimenti si rivedono quando la cartella è a posto: guarda il suo stato.',
    loadingDocuments: 'Carico i documenti…',
    documentsUnread: 'Non è stato possibile leggere i documenti da rivedere.',
    loadingGuide: 'Carico la guida…',
    guideUnread:
      'Robin non riesce a caricare la guida. Riprova; se succede ancora, aggiorna Robin.',
    loadingLog: 'Carico il registro…',
    moreUnread: 'Non è stato possibile leggere altre modifiche. Riprova tra poco.',
    logUnread: 'Non è stato possibile leggere il registro delle modifiche. Riprova tra poco.',
    scanFailed:
      'Robin non è riuscito a leggere Da_smistare. Riprova con «Controlla Da_smistare», in «Da rivedere»; se succede ancora, aggiorna Robin.',
    newDocuments: (n: number) =>
      n === 0
        ? 'Nessun documento nuovo.'
        : n === 1
          ? '1 documento nuovo.'
          : `${String(n)} documenti nuovi.`,
    reconcileFailed:
      'Robin non ha potuto riconciliare i movimenti. Chiudi e riapri Robin; se succede ancora, aggiorna Robin.',
  },
  en: {
    devOnly:
      'With the fixed data nothing is saved: open the trial folder from the notice at the top.',
    notSaved: 'The change could not be saved. Try again in a moment.',
    noFiles: 'In the trial folder the Excel and the message are not saved: try them in the app.',
    notProposed: (what?: string) =>
      `${what ?? 'The bill'} will no longer be proposed for this transaction.`,
    previewInApp: 'The preview is shown in the app.',
    updateAvailable: (version: string) => `Robin ${version} is available`,
    update: 'Update',
    openTrial: 'Open the trial folder',
    backToFixed: 'Back to the fixed data',
    fixedTitle: 'Development version: fixed, invented data.',
    trialTitle: 'Trial folder: invented data, real saves.',
    fixedDetail:
      'Nothing is saved here. In the trial folder confirmations and changes work as in the app.',
    trialDetail:
      'What you save stays until you reload the page: the folder is in memory, nothing goes to the disk.',
    pageNotReady: 'This page is not ready yet.',
    tabNotReady: 'This tab is not ready yet.',
    documents: 'Documents',
    movements: 'Transactions',
    groupGone: 'This group is no longer in the list of this computer.',
    relocated: (name: string) => `New location saved for «${name}».`,
    forgotten: 'Folder removed from the list: the files stay where they are.',
    openNotForgotten: 'The open group cannot be removed: open another group first.',
    notOpened: 'Robin could not open it: maybe it was moved or renamed.',
    notImported: 'The files could not be imported. Try again in a moment.',
    copied: 'Text copied.',
    notCopied: 'The text could not be copied: select it and copy it by hand.',
    dismissed: 'Done: the file will no longer be flagged.',
    unreadableFile: 'Robin cannot read this file: try again, or choose another one.',
    noRegister: 'In this file Robin finds neither the bill register nor the Conguagli sheet.',
    folderUnread: 'The folder could not be read. Try again in a moment.',
    apartmentGone: 'The apartment is no longer there: reload the page.',
    apartmentUnread: 'The apartment could not be read: try again.',
    tenantGone: 'This tenant no longer has a stay in this apartment: reload the page.',
    tenantUnread: 'The tenant could not be read: try again.',
    importStatement: 'Import bank statement',
    readNames: 'Read the names',
    namesUnread: 'Robin could not read the names: try again in a moment.',
    namesToRead: (n: number) =>
      n === 1
        ? 'A transaction imported earlier does not have the name of who paid or received: Robin can read it from the description.'
        : `${String(n)} transactions imported earlier do not have the name of who paid or received: Robin can read it from the description.`,
    notExcluded:
      'This transaction is no longer excluded: if it awaits a confirmation, it is below.',
    undoWaits: 'Robin is reading Da_smistare: it will undo as soon as it has finished.',
    notUndone: 'It could not be undone. Try again in a moment.',
    loadingMovements: 'Loading the transactions…',
    movementsRefused: 'The transactions are reviewed once the folder is in order: see its status.',
    loadingDocuments: 'Loading the documents…',
    documentsUnread: 'The documents to review could not be read.',
    loadingGuide: 'Loading the guide…',
    guideUnread: 'Robin cannot load the guide. Try again; if it happens again, update Robin.',
    loadingLog: 'Loading the change log…',
    moreUnread: 'More changes could not be read. Try again in a moment.',
    logUnread: 'The change log could not be read. Try again in a moment.',
    scanFailed:
      'Robin could not read Da_smistare. Try again with «Check Da_smistare», in «To review»; if it happens again, update Robin.',
    newDocuments: (n: number) =>
      n === 0 ? 'No new documents.' : n === 1 ? '1 new document.' : `${String(n)} new documents.`,
    reconcileFailed:
      'Robin could not reconcile the transactions. Close and reopen Robin; if it happens again, update Robin.',
  },
});
