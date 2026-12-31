import { texts } from './i18n';
import { toWhom } from './settlement-data';

/** The texts of tenant.ts, the page of a tenant. */
export const TEXT = texts<{
  folderAndForms: string;
  ownersFolder: { before: string; after: string };
  noFolderYet: string;
  makeFolder: string;
  folderNotMade: string;
  documentsGo: { before: string; after: string };
  prepareDeposit: string;
  notSaved: string;
  unreadable: string;
  noForms: string;
  signed: (file: string | undefined, on: string | undefined) => string;
  signedReceived: string;
  naming: string;
  notAForm: string;
  filesToFix: string;
  reading: string;
  notRead: string;
  confirm: string;
  rename: string;
  notCompleted: string;
  provisional: string;
  afterExit: string;
  absent: string;
  breadcrumb: string;
  apartments: string;
  tenants: string;
  leavingOn: (date: string) => string;
  leftOn: (date: string) => string;
  arriving: string;
  successor: string;
  since: (month: string) => string;
  rentAndForfait: (rent: string, forfait: string) => string;
  edit: string;
  editOf: (name: string) => string;
  tile: (
    month: string,
    state: string | undefined,
    paidOn: string | undefined,
    verb: 'correct' | 'confirm',
  ) => string;
  whichPayment: string;
  correctOne: (amount: string, date: string) => string;
  cancel: string;
  monthsOf: (name: string) => string;
  monthsLegend: string;
  perMonth: (amount: string) => string;
  monthsOfYear: (label: string) => string;
  clickMonth: string;
  step: {
    provisional: string;
    sent: (date: string) => string;
    settled: string;
    closed: (date: string) => string;
  };
  period: string;
  due: string;
  paid: string;
  remaining: string;
  status: string;
  notComputable: string;
  settlements: string;
  transfersToCheck: string;
  maybeTheirs: (amount: string, date: string, name: string, others: boolean) => string;
  checkFirst: { link: string; rest: string };
  reminderTitle: (month: string | undefined) => string;
  reminderText: string;
  copy: string;
  notCopied: string;
  close: string;
  youSend: string;
  tabs: { pagamenti: string; documenti: string; note: string; dati: string };
  tabsLabel: string;
  noNotes: string;
  languages: { it: string; en: string };
  name: string;
  formsLanguage: string;
  taxCode: string;
  birthPlace: string;
  birthDate: string;
  residence: string;
  document: string;
  documentLine: (number: string, issuer?: string, issuedOn?: string, expiresOn?: string) => string;
  tenantDetails: string;
  loading: string;
  goToTenants: string;
  notHere: string;
  notFound: string;
  prepareMessage: string;
  atExit: string;
  atExitOn: (date: string) => string;
  exitSentence: (owed: boolean, name: string) => string;
  exitInStatement: string;
  seeStatement: string;
  documentsClosed: string;
}>({
  it: {
    folderAndForms: 'Cartella e moduli',
    ownersFolder: {
      before: 'La cartella di prima, ',
      after:
        ', è nelle tue cartelle: Robin non la legge più. Crea la cartella di questa presenza nella cartella dell’appartamento.',
    },
    noFolderYet: 'Robin non ha ancora creato la cartella di questa presenza.',
    makeFolder: 'Crea la cartella',
    folderNotMade: 'Non è stato possibile creare la cartella. Riprova tra poco.',
    documentsGo: { before: 'I documenti vanno in ', after: '.' },
    prepareDeposit: 'Prepara il modulo caparra',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    unreadable:
      'La cartella ora non si legge: forse è stata spostata o rinominata, oppure Dropbox non è raggiungibile.',
    noForms: 'Nessun modulo nella cartella.',
    signed: (file, on) =>
      `Firmato: ${file !== undefined ? `sì (${file})` : on !== undefined ? `sì (ricevuto il ${on})` : 'manca'}`,
    signedReceived: ' Firmato ricevuto',
    naming:
      'Nome giusto: AAAAMMGG_Nome__modulo.pdf, e _firmato alla fine per la copia firmata. Moduli: promessa, subentro, cauzione_conferma, impegno_canone, aumento_prezzi, conferma_disdetta, restituzione. Per conservare un file senza che Robin lo legga: _archivio alla fine del nome.',
    notAForm: 'Non è un modulo',
    filesToFix: 'File da sistemare',
    reading: 'Sto leggendo il file…',
    notRead: 'Robin non è riuscito a leggere il file.',
    confirm: 'Conferma',
    rename: 'Rinomina',
    notCompleted: 'Non è stato possibile completare. Riprova tra poco.',
    provisional: 'Provvisorio',
    afterExit: "Dopo l'uscita",
    absent: 'Non presente',
    breadcrumb: 'Percorso',
    apartments: 'Appartamenti',
    tenants: 'Inquilini',
    leavingOn: (date) => `In uscita il ${date}`,
    leftOn: (date) => `Uscito il ${date}`,
    arriving: 'In arrivo',
    successor: 'Cessionario',
    since: (month) => `da ${month}`,
    rentAndForfait: (rent, forfait) => `affitto ${rent} + forfait ${forfait}`,
    edit: 'Modifica',
    editOf: (name) => `Modifica ${name}`,
    tile: (month, state, paidOn, verb) =>
      `${month}${state === undefined ? '' : `, ${state}`}${paidOn === undefined ? '' : `, ${paidOn}`}: ${verb === 'correct' ? 'correggi' : 'conferma il pagamento'}`,
    whichPayment: 'Quale pagamento?',
    correctOne: (amount, date) => `Correggi ${amount} del ${date}`,
    cancel: 'Annulla',
    monthsOf: (name) => `Mesi di ${name}`,
    monthsLegend: 'Legenda dei mesi',
    perMonth: (amount) => `${amount} al mese`,
    monthsOfYear: (label) => `Mesi dell'annualità ${label}`,
    clickMonth: 'Clicca un mese per registrarne o correggerne il pagamento.',
    step: {
      provisional: 'calcolo provvisorio',
      sent: (date) => `inviato il ${date}`,
      settled: 'saldato da tutti',
      closed: (date) => `chiuso il ${date}`,
    },
    period: 'Periodo',
    due: 'Dovuto',
    paid: 'Versato',
    remaining: 'Residuo',
    status: 'Stato',
    notComputable: 'non si può calcolare ora',
    settlements: 'Conguagli',
    transfersToCheck: 'Bonifici da controllare',
    // «Sofia B.» ends the sentence with its own full stop.
    maybeTheirs: (amount, date, name, others) =>
      `Un bonifico di ${amount} del ${date} potrebbe essere di ${name}${others ? ' o di un altro inquilino.' : ''}`.replace(
        /\.?$/,
        '.',
      ),
    checkFirst: { link: 'Controllalo in Da rivedere', rest: ' prima di preparare un sollecito.' },
    reminderTitle: (month) =>
      `Sollecito · ${month !== undefined ? `affitto di ${month}` : 'affitti non incassati'}`,
    reminderText: 'Testo del sollecito',
    copy: 'Copia il testo',
    notCopied: 'Non è stato possibile copiare il testo: selezionalo e copialo a mano.',
    close: 'Chiudi',
    youSend: 'Robin prepara solo il testo: l’invio lo fai tu.',
    tabs: { pagamenti: 'Pagamenti', documenti: 'Documenti', note: 'Note', dati: 'Dati' },
    tabsLabel: 'Schede dell’inquilino',
    noNotes: 'Nessuna nota.',
    languages: { it: 'Italiano', en: 'Inglese' },
    name: 'Nome',
    formsLanguage: 'Lingua dei moduli',
    taxCode: 'Codice fiscale',
    birthPlace: 'Luogo di nascita',
    birthDate: 'Data di nascita',
    residence: 'Residenza',
    document: 'Documento',
    documentLine: (number, issuer, issuedOn, expiresOn) =>
      [
        number,
        issuer === undefined ? undefined : `rilasciato da ${issuer}`,
        issuedOn === undefined ? undefined : `il ${issuedOn}`,
        expiresOn === undefined ? undefined : `scade il ${expiresOn}`,
      ]
        .filter((part) => part !== undefined)
        .join(', '),
    tenantDetails: 'Scheda inquilino',
    loading: 'Caricamento dei dati…',
    goToTenants: 'Vai agli inquilini',
    notHere: 'Questo inquilino non è in questo appartamento. ',
    notFound: 'Inquilino non trovato',
    prepareMessage: 'Prepara messaggio',
    atExit: "All'uscita",
    atExitOn: (date) => `All'uscita, il ${date}`,
    exitSentence: (owed, name) =>
      `${owed ? `da ricevere da ${name}` : `da bonificare ${toWhom(name)}`}, secondo il prospetto della caparra a oggi.`,
    exitInStatement: 'Il saldo è nel prospetto della caparra.',
    seeStatement: 'Vedi il prospetto',
    documentsClosed: 'I documenti si vedono con la cartella di Robin aperta.',
  },
  en: {
    folderAndForms: 'Folder and forms',
    ownersFolder: {
      before: 'The previous folder, ',
      after:
        ', is in your folders: Robin no longer reads it. Create the folder of this stay in the apartment folder.',
    },
    noFolderYet: 'Robin has not created the folder of this stay yet.',
    makeFolder: 'Create the folder',
    folderNotMade: 'The folder could not be created. Try again in a moment.',
    documentsGo: { before: 'The documents go in ', after: '.' },
    prepareDeposit: 'Prepare the deposit form',
    notSaved: 'The change could not be saved. Try again in a moment.',
    unreadable:
      'The folder cannot be read now: it may have been moved or renamed, or Dropbox cannot be reached.',
    noForms: 'No forms in the folder.',
    signed: (file, on) =>
      `Signed: ${file !== undefined ? `yes (${file})` : on !== undefined ? `yes (received on ${on})` : 'missing'}`,
    signedReceived: ' Signed form received',
    naming:
      'Correct name: YYYYMMDD_Name__form.pdf, and _firmato at the end for the signed copy. Forms: promessa, subentro, cauzione_conferma, impegno_canone, aumento_prezzi, conferma_disdetta, restituzione. To keep a file without Robin reading it: _archivio at the end of the name.',
    notAForm: 'Not a form',
    filesToFix: 'Files to fix',
    reading: 'Reading the file…',
    notRead: 'Robin could not read the file.',
    confirm: 'Confirm',
    rename: 'Rename',
    notCompleted: 'It could not be completed. Try again in a moment.',
    provisional: 'Provisional',
    afterExit: 'After the exit',
    absent: 'Not present',
    breadcrumb: 'Breadcrumb',
    apartments: 'Apartments',
    tenants: 'Tenants',
    leavingOn: (date) => `Leaving on ${date}`,
    leftOn: (date) => `Left on ${date}`,
    arriving: 'Arriving',
    successor: 'Successor',
    since: (month) => `from ${month}`,
    rentAndForfait: (rent, forfait) => `rent ${rent} + flat-rate contribution ${forfait}`,
    edit: 'Edit',
    editOf: (name) => `Edit ${name}`,
    tile: (month, state, paidOn, verb) =>
      `${month}${state === undefined ? '' : `, ${state}`}${paidOn === undefined ? '' : `, ${paidOn}`}: ${verb === 'correct' ? 'correct' : 'confirm the payment'}`,
    whichPayment: 'Which payment?',
    correctOne: (amount, date) => `Correct ${amount} paid on ${date}`,
    cancel: 'Cancel',
    monthsOf: (name) => `Months of ${name}`,
    monthsLegend: 'Month legend',
    perMonth: (amount) => `${amount} per month`,
    monthsOfYear: (label) => `Months of the lease year ${label}`,
    clickMonth: 'Click a month to record or correct its payment.',
    step: {
      provisional: 'provisional calculation',
      sent: (date) => `sent on ${date}`,
      settled: 'paid in full by everyone',
      closed: (date) => `closed on ${date}`,
    },
    period: 'Period',
    due: 'Due',
    paid: 'Paid',
    remaining: 'Remaining',
    status: 'Status',
    notComputable: 'cannot be computed now',
    settlements: 'Settlements',
    transfersToCheck: 'Bank transfers to check',
    // «Sofia B.» ends the sentence with its own full stop.
    maybeTheirs: (amount, date, name, others) =>
      `A bank transfer of ${amount} on ${date} may be from ${name}${others ? ' or from another tenant.' : ''}`.replace(
        /\.?$/,
        '.',
      ),
    checkFirst: { link: 'Check it in To review', rest: ' before preparing a reminder.' },
    reminderTitle: (month) =>
      `Reminder · ${month !== undefined ? `rent of ${month}` : 'rents not received'}`,
    reminderText: 'Text of the reminder',
    copy: 'Copy the text',
    notCopied: 'The text could not be copied: select it and copy it by hand.',
    close: 'Close',
    youSend: 'Robin only prepares the text: you send it.',
    tabs: { pagamenti: 'Payments', documenti: 'Documents', note: 'Notes', dati: 'Data' },
    tabsLabel: 'Tenant tabs',
    noNotes: 'No notes.',
    languages: { it: 'Italian', en: 'English' },
    name: 'Name',
    formsLanguage: 'Language of the forms',
    taxCode: 'Tax code',
    birthPlace: 'Place of birth',
    birthDate: 'Date of birth',
    residence: 'Residence',
    document: 'Document',
    documentLine: (number, issuer, issuedOn, expiresOn) =>
      [
        `${number}${issuer === undefined ? '' : `, issued by ${issuer}`}${issuedOn === undefined ? '' : ` on ${issuedOn}`}`,
        expiresOn === undefined ? undefined : `expires on ${expiresOn}`,
      ]
        .filter((part) => part !== undefined)
        .join(', '),
    tenantDetails: 'Tenant details',
    loading: 'Loading the data…',
    goToTenants: 'Go to the tenants',
    notHere: 'This tenant is not in this apartment. ',
    notFound: 'Tenant not found',
    prepareMessage: 'Prepare message',
    atExit: 'At the exit',
    atExitOn: (date) => `At the exit, on ${date}`,
    exitSentence: (owed, name) =>
      `${owed ? `to receive from ${name}` : `to transfer to ${name}`}, according to the deposit statement as of today.`,
    exitInStatement: 'The balance is in the deposit statement.',
    seeStatement: 'See the statement',
    documentsClosed: 'The documents can be seen with the Robin folder open.',
  },
});
