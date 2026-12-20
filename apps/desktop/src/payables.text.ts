import type { PayableItemKind } from '@bollette/core';
import { texts } from './i18n';

type Sign = 'paid' | 'late' | 'different' | 'reconcile' | 'due' | 'amount' | 'planned';

/**
 * The texts of payables.ts: «Scadenze e pagamenti» and the house panel and fields that other
 * screens use too («Saldo tra conti», «Condominio», «Impostazioni», …).
 */
export const TEXT = texts<{
  /** The word of each kind and its category (the name of its tile stays in payables.ts). */
  kinds: Record<PayableItemKind, readonly [word: string, category: string]>;
  signs: Record<Sign, string>;
  /** «IMU · rata 2/2 2026», «TARI · avviso 1/3 2026». */
  rateTitle: (word: string, tari: boolean, index: number, count: number, label: string) => string;
  paid: string;
  paidOn: (date: string) => string;
  differentDebit: string;
  f24Differs: string;
  f24NoAmount: string;
  noStatement: string;
  // The fields and the panel, shared with other screens.
  required: (label: string) => string;
  dateHint: string;
  dateNotAfter: string;
  datePlaceholder: string;
  amountComma: string;
  amountDigits: string;
  amountBelow: (amount: string) => string;
  amountZero: string;
  amountPositive: string;
  amount: string;
  writeNote: string;
  writeYear: string;
  yearDigits: string;
  referenceYear: string;
  close: string;
  cancel: string;
  requiredField: string;
  // The panels of an item.
  notInGroup: string;
  apartment: string;
  type: string;
  dueDate: string;
  taxVoice: string;
  noVoice: string;
  cedolare: string;
  registro: string;
  taxVoiceHelp: string;
  repeats: string;
  repeatsHelp: string;
  addItem: string;
  editOf: (title: string) => string;
  itemAbout: string;
  removeItem: string;
  save: string;
  chooseF24: string;
  fromAccountOf: (apartment: string) => string;
  aGoneApartment: string;
  recognised: string;
  f24Help: string;
  rememberGroup: string;
  assignOf: (title: string) => string;
  /** `where`: whose the rate is, absent when there is no rate. */
  assignIntro: (where: string | undefined) => string;
  journalUndo: string;
  assign: string;
  pickF24: string;
  year: string;
  paidWith: string;
  paidWithHelp: string;
  rateAmount: (n: string) => string;
  rateDue: (n: string) => string;
  addRate: string;
  removeRate: string;
  /** `shared`: as many as the F24 shared with other apartments has. */
  rates: (n: number, shared: boolean) => string;
  /** The apartments that left the group, in a shared F24. */
  gone: (n: number) => string;
  ownF24: string;
  sameF24: (names: string) => string;
  yearTotal: string;
  yearTotalHelp: string;
  yearTotalInfo: string;
  imuOfYear: string;
  imuIntro: string;
  imuAbout: readonly [string, string];
  removeImu: string;
  noImuYet: string;
  saveAnyway: string;
  amountOf: (title: string) => string;
  amountAbout: string;
  saveAmount: string;
  paymentDate: string;
  markPaidOf: (title: string) => string;
  markPaid: string;
  repeatOf: (title: string) => string;
  repeatAbout: string;
  repeat: string;
  // The list.
  goneApartment: string;
  inNameOf: (names: string) => string;
  sharedNotice: string;
  noDueDate: string;
  noAmount: string;
  /** In the name of a row for a screen reader. */
  due: (date: string) => string;
  enterAmount: string;
  noPayment: string;
  edit: string;
  assignF24: string;
  editImu: string;
  filters: Record<'todo' | 'paid' | 'all', string>;
  nothingToDo: string;
  noneFiltered: string;
  state: string;
  actions: string;
  item: string;
  payment: string;
  title: string;
  info: readonly [string, string];
  loading: string;
  /** `apartments`: there is an apartment, so an IMU can be added. */
  none: (apartments: boolean) => string;
  allTypes: string;
}>({
  it: {
    kinds: {
      imu: ['IMU', 'Imposte'],
      condominio: ['Condominio', 'Condominio'],
      tari: ['TARI', 'TARI'],
      registro: ['Imposta di registro', 'Imposte'],
      bollo: ['Imposta di bollo', 'Imposte'],
      cedolare: ['Cedolare secca', 'Imposte'],
      f24: ['F24', 'Imposte'],
      altro: ['Altra voce', 'Altro'],
    },
    signs: {
      paid: 'Pagata',
      late: 'In ritardo',
      different: 'Importo diverso',
      reconcile: 'Da riconciliare',
      due: 'In scadenza',
      amount: 'Importo da inserire',
      planned: 'Programmata',
    },
    rateTitle: (word, tari, index, count, label) =>
      `${word} · ${tari ? 'avviso' : 'rata'} ${String(index)}/${String(count)} ${label}`,
    paid: 'pagata',
    paidOn: (date) => `pagata il ${date}`,
    differentDebit: 'addebito di importo diverso',
    f24Differs: "F24 diverso dall'atteso",
    f24NoAmount: "F24 trovato, manca l'importo atteso",
    noStatement: 'nessun estratto copre la scadenza',
    required: (label) => `${label} *`,
    dateHint: 'Scrivi una data come 24/11/2026.',
    dateNotAfter: 'La data non può essere dopo oggi.',
    datePlaceholder: 'gg/mm/aaaa',
    amountComma: "Scrivi l'importo con la virgola, come 67,50.",
    amountDigits: 'Al massimo due cifre dopo la virgola, come 67,50.',
    amountBelow: (amount) => `Scrivi meno di ${amount}.`,
    amountZero: 'Scrivi un importo, come 67,00; anche 0,00.',
    amountPositive: 'Scrivi un importo maggiore di zero, come 67,00.',
    amount: 'Importo',
    writeNote: 'Scrivi una nota.',
    writeYear: 'Scrivi l’anno, come 2026.',
    yearDigits: 'Scrivi un anno di quattro cifre, come 2026.',
    referenceYear: 'Anno di riferimento',
    close: 'Chiudi',
    cancel: 'Annulla',
    requiredField: '* Campo obbligatorio',
    notInGroup: 'Appartamento non più nel gruppo',
    apartment: 'Appartamento',
    type: 'Tipo',
    dueDate: 'Scadenza',
    taxVoice: 'Voce nella tabella delle tasse',
    noVoice: 'Nessuna',
    cedolare: 'Cedolare secca',
    registro: 'Imposta di registro',
    taxVoiceHelp: 'Dove contarla in «Tasse e stime».',
    repeats: 'Si ripete ogni anno',
    repeatsHelp: 'Robin non crea da solo la voce dell’anno dopo: la aggiungi tu con «Ripeti».',
    addItem: 'Aggiungi voce',
    editOf: (title) => `Modifica · ${title}`,
    itemAbout:
      'Una voce scritta a mano: IMU, registro, bollo, cedolare, F24 o altro. Con il tipo «IMU» compaiono le rate dell’anno. Condominio e TARI arrivano dai loro documenti.',
    removeItem: 'Togli la voce',
    save: 'Salva',
    chooseF24: 'Scegli l’F24',
    fromAccountOf: (apartment) => `dal conto di ${apartment}`,
    aGoneApartment: 'un appartamento non più nel gruppo',
    recognised: 'riconosciuto da Robin',
    f24Help:
      'Gli addebiti riconosciuti come F24, o confermati come F24 in «Da rivedere», dai conti degli appartamenti di questa rata.',
    rememberGroup:
      'Ricorda il gruppo: i prossimi F24 di questo conto con la stessa controparte saranno proposti per questa rata, sempre da confermare. Si toglie da Impostazioni.',
    assignOf: (title) => `Assegna F24 · ${title}`,
    assignIntro: (where) =>
      `${where === undefined ? '' : `${where}. `}Se l’importo corrisponde all’atteso la rata risulta pagata; altrimenti resta da pagare e la riga dice perché.`,
    journalUndo: 'Va nel registro delle modifiche: si annulla da Cronologia.',
    assign: 'Assegna',
    pickF24: 'Scegli un F24.',
    year: 'Anno',
    paidWith: 'Pagato con',
    paidWithHelp: 'Un F24 può pagare l’IMU di più appartamenti: allora hanno le stesse rate.',
    rateAmount: (n) => `Rata ${n}: importo atteso`,
    rateDue: (n) => `Rata ${n}: scadenza`,
    addRate: 'Aggiungi una rata',
    removeRate: 'Togli l’ultima rata',
    rates: (n, shared) =>
      shared ? `Rate: ${String(n)}, quante ne ha lo stesso F24.` : `Rate: ${String(n)}.`,
    gone: (n) =>
      n === 1 ? 'un appartamento non più nel gruppo' : 'appartamenti non più nel gruppo',
    ownF24: 'Un F24 solo per questo appartamento',
    sameF24: (names) => `Lo stesso F24 di ${names}`,
    yearTotal: 'Totale dell’anno',
    yearTotalHelp: 'Se conosci solo il totale.',
    yearTotalInfo:
      'Robin non lo divide tra le rate: lo confronta con la somma degli F24 solo se nessuna rata ha un importo (con un F24 comune: di nessun appartamento, e ognuno ha il suo totale).',
    imuOfYear: 'IMU dell’anno',
    imuIntro:
      'Le rate compaiono tra le scadenze; se quell’anno c’è già, qui la modifichi. Va nel registro delle modifiche: si annulla da Cronologia.',
    imuAbout: [
      'Gli importi dell’IMU di un appartamento per un anno, come li leggi sull’F24 o dal commercialista: Robin non li calcola.',
      'Con un F24 già assegnato alle rate, non si annulla un cambio del numero di rate né di con chi è pagata, salvo l’ingresso in un gruppo la cui rata era già pagata prima.',
    ],
    removeImu: 'Togli l’IMU dell’anno',
    noImuYet: 'Non c’è ancora un’IMU di quest’anno.',
    saveAnyway: 'Salva lo stesso',
    amountOf: (title) => `Inserisci importo · ${title}`,
    amountAbout: 'L’importo atteso, come lo leggi sul documento.',
    saveAmount: 'Salva importo',
    paymentDate: 'Data del pagamento',
    markPaidOf: (title) => `Segna pagata · ${title}`,
    markPaid: 'Segna pagata',
    repeatOf: (title) => `Ripeti · ${title}`,
    repeatAbout: 'La voce dell’anno dopo: Robin non calcola data né importo, li scrivi tu.',
    repeat: 'Ripeti',
    goneApartment: 'appartamento non più nel gruppo',
    inNameOf: (names) => `a nome di ${names}`,
    sharedNotice: 'avviso comune',
    noDueDate: 'Senza scadenza',
    noAmount: 'Senza importo',
    due: (date) => `scadenza ${date}`,
    enterAmount: 'Inserisci importo',
    noPayment: 'Nessun pagamento',
    edit: 'Modifica',
    assignF24: 'Assegna F24',
    editImu: 'Modifica l’IMU',
    filters: { todo: 'Da fare', paid: 'Pagate', all: 'Tutte' },
    nothingToDo: 'Niente da fare: tutte le voci sono pagate.',
    noneFiltered: 'Nessuna voce con questi filtri.',
    state: 'Stato',
    actions: 'Azioni',
    item: 'Voce',
    payment: 'Pagamento',
    title: 'Scadenze e pagamenti',
    info: [
      'Imposte, rate e altre voci dei proprietari, per tutti gli appartamenti. Una voce risulta pagata quando il suo addebito è abbinato nell’estratto conto, o quando è segnata pagata a mano.',
      'Robin tiene traccia delle scadenze e cerca il pagamento negli estratti conto. Se non lo trova, la voce resta in ritardo qui e sulla Home.',
    ],
    loading: 'Caricamento dei dati…',
    none: (apartments) =>
      `Nessuna voce. Le rate di condominio e TARI compaiono qui quando sono registrate${
        !apartments ? '.' : '; quelle dell’IMU quando le inserisci con «Aggiungi voce», tipo «IMU».'
      }`,
    allTypes: 'Tutti i tipi',
  },
  en: {
    kinds: {
      imu: ['IMU', 'Taxes'],
      condominio: ['Building fees', 'Building fees'],
      tari: ['TARI', 'TARI'],
      registro: ['Registration tax', 'Taxes'],
      bollo: ['Stamp duty', 'Taxes'],
      cedolare: ['Cedolare secca', 'Taxes'],
      f24: ['F24', 'Taxes'],
      altro: ['Other item', 'Other'],
    },
    signs: {
      paid: 'Paid',
      late: 'Late',
      different: 'Different amount',
      reconcile: 'To reconcile',
      due: 'Due soon',
      amount: 'Amount to enter',
      planned: 'Scheduled',
    },
    rateTitle: (word, tari, index, count, label) =>
      `${word} · ${tari ? 'notice' : 'instalment'} ${String(index)}/${String(count)} ${label}`,
    paid: 'paid',
    paidOn: (date) => `paid on ${date}`,
    differentDebit: 'debit of a different amount',
    f24Differs: 'F24 different from the expected amount',
    f24NoAmount: 'F24 found, the expected amount is missing',
    noStatement: 'no bank statement covers the due date',
    required: (label) => `${label} *`,
    dateHint: 'Write a date like 24/11/2026.',
    dateNotAfter: 'The date cannot be after today.',
    datePlaceholder: 'dd/mm/yyyy',
    amountComma: 'Write the amount with a comma, like 67,50.',
    amountDigits: 'At most two digits after the comma, like 67,50.',
    amountBelow: (amount) => `Write less than ${amount}.`,
    amountZero: 'Write an amount, like 67,00; 0,00 too.',
    amountPositive: 'Write an amount greater than zero, like 67,00.',
    amount: 'Amount',
    writeNote: 'Write a note.',
    writeYear: 'Write the year, like 2026.',
    yearDigits: 'Write a four-digit year, like 2026.',
    referenceYear: 'Reference year',
    close: 'Close',
    cancel: 'Cancel',
    requiredField: '* Required field',
    notInGroup: 'Apartment no longer in the group',
    apartment: 'Apartment',
    type: 'Type',
    dueDate: 'Due date',
    taxVoice: 'Item in the tax table',
    noVoice: 'None',
    cedolare: 'Cedolare secca',
    registro: 'Registration tax',
    taxVoiceHelp: 'Where to count it in «Taxes and estimates».',
    repeats: 'Repeats every year',
    repeatsHelp:
      'Robin does not create the item for the following year by itself: you add it with «Repeat».',
    addItem: 'Add item',
    editOf: (title) => `Edit · ${title}`,
    itemAbout:
      'An item typed by hand: IMU, registration tax, stamp duty, cedolare secca, F24 or other. With the type «IMU» the instalments of the year appear. Building fees and TARI come from their documents.',
    removeItem: 'Remove the item',
    save: 'Save',
    chooseF24: 'Choose the F24',
    fromAccountOf: (apartment) => `from the account of ${apartment}`,
    aGoneApartment: 'an apartment no longer in the group',
    recognised: 'recognised by Robin',
    f24Help:
      'The debits recognised as F24, or confirmed as F24 in «To review», from the accounts of the apartments of this instalment.',
    rememberGroup:
      'Remember the group: the next F24s of this account with the same counterparty will be proposed for this instalment, always to confirm. It is removed from Settings.',
    assignOf: (title) => `Assign F24 · ${title}`,
    assignIntro: (where) =>
      `${where === undefined ? '' : `${where}. `}If the amount matches the expected one, the instalment is paid; otherwise it stays to pay and the row says why.`,
    journalUndo: 'It goes into the record of changes: it can be undone from History.',
    assign: 'Assign',
    pickF24: 'Choose an F24.',
    year: 'Year',
    paidWith: 'Paid with',
    paidWithHelp:
      'One F24 can pay the IMU of several apartments: then they have the same instalments.',
    rateAmount: (n) => `Instalment ${n}: expected amount`,
    rateDue: (n) => `Instalment ${n}: due date`,
    addRate: 'Add an instalment',
    removeRate: 'Remove the last instalment',
    rates: (n, shared) =>
      shared
        ? `Instalments: ${String(n)}, as many as the same F24 has.`
        : `Instalments: ${String(n)}.`,
    gone: (n) =>
      n === 1 ? 'an apartment no longer in the group' : 'apartments no longer in the group',
    ownF24: 'An F24 for this apartment only',
    sameF24: (names) => `The same F24 as ${names}`,
    yearTotal: 'Total for the year',
    yearTotalHelp: 'If you only know the total.',
    yearTotalInfo:
      'Robin does not split it between the instalments: it compares it with the sum of the F24s only if no instalment has an amount (with a shared F24: of no apartment, and each one has its own total).',
    imuOfYear: 'IMU of the year',
    imuIntro:
      'The instalments appear among the due dates; if that year is already there, you change it here. It goes into the record of changes: it can be undone from History.',
    imuAbout: [
      'The IMU amounts of an apartment for one year, as you read them on the F24 or get them from the accountant: Robin does not calculate them.',
      'Once an F24 is assigned to the instalments, a change of the number of instalments, or of what they are paid together with, cannot be undone, unless it joins a group whose instalment was already paid before.',
    ],
    removeImu: 'Remove the IMU of the year',
    noImuYet: 'There is no IMU for this year yet.',
    saveAnyway: 'Save anyway',
    amountOf: (title) => `Enter amount · ${title}`,
    amountAbout: 'The expected amount, as you read it on the document.',
    saveAmount: 'Save amount',
    paymentDate: 'Payment date',
    markPaidOf: (title) => `Mark as paid · ${title}`,
    markPaid: 'Mark as paid',
    repeatOf: (title) => `Repeat · ${title}`,
    repeatAbout:
      'The item for the following year: Robin does not calculate the date or the amount, you write them.',
    repeat: 'Repeat',
    goneApartment: 'apartment no longer in the group',
    inNameOf: (names) => `in the name of ${names}`,
    sharedNotice: 'shared notice',
    noDueDate: 'No due date',
    noAmount: 'No amount',
    due: (date) => `due ${date}`,
    enterAmount: 'Enter amount',
    noPayment: 'No payment',
    edit: 'Edit',
    assignF24: 'Assign F24',
    editImu: 'Edit the IMU',
    filters: { todo: 'To do', paid: 'Paid', all: 'All' },
    nothingToDo: 'Nothing to do: all the items are paid.',
    noneFiltered: 'No item with these filters.',
    state: 'Status',
    actions: 'Actions',
    item: 'Item',
    payment: 'Payment',
    title: 'Due dates and payments',
    info: [
      'Taxes, instalments and other items of the owners, for all the apartments. An item is paid when its debit is matched in the bank statement, or when it is marked as paid by hand.',
      'Robin keeps track of the due dates and looks for the payment in the bank statements. If it does not find it, the item stays late here and on the Home.',
    ],
    loading: 'Loading the data…',
    none: (apartments) =>
      `No items. The building fees and TARI instalments appear here when they are recorded${
        !apartments ? '.' : '; the IMU ones when you enter them with «Add item», type «IMU».'
      }`,
    allTypes: 'All types',
  },
});
