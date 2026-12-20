import type { Contract } from '@bollette/core';
import { texts } from './i18n';

type Settlement = Contract['settlement'];

/** The settlement period inside the line of the summary, as its option says it. */
const SETTLEMENT_WORDS: Record<Settlement, string> = {
  annuale: 'ogni anno',
  semestrale: 'ogni 6 mesi',
  trimestrale: 'ogni 3 mesi',
  'intero-contratto': 'tutto il contratto',
};
const SETTLEMENT_WORDS_EN: Record<Settlement, string> = {
  annuale: 'every year',
  semestrale: 'every 6 months',
  trimestrale: 'every 3 months',
  'intero-contratto': 'for the whole contract',
};

/**
 * The texts of apartment-new.ts: «Aggiungi appartamento», «Modifica appartamento», «Nuovo
 * contratto», «Aggiungi inquilino» and «Modifica» of a tenant. Foglio, particella and subalterno
 * stay Italian (glossary of the screens, «Restano in italiano»). The name proposed for a room
 * («camera 1») is saved with the apartment: it stays in apartment-new.ts, Italian in every
 * language.
 */
export const TEXT = texts<{
  writeMonth: string;
  monthPlaceholder: string;
  choose: string;
  writeDate: string;
  sheet: string;
  parcel: string;
  sub: string;
  unitAll: string;
  unitOrNone: string;
  cadastreHelp: string;
  numberUpTo: (from: number, to: number) => string;
  units: string;
  unitsHelp: string;
  unit: (n: number) => string;
  cadastreFirst: string;
  taxCode: string;
  birthPlace: string;
  birthDate: string;
  residence: string;
  docNumber: string;
  docIssuer: string;
  docIssued: string;
  docExpires: string;
  personal: string;
  personalHelp: string;
  docNumberFirst: string;
  tenant: string;
  nobody: string;
  newPerson: string;
  tenantName: string;
  writeTenantName: string;
  firstMonth: string;
  lastMonth: string;
  lastMonthHelp: string;
  rent: string;
  forfait: string;
  forfaitHelp: string;
  deposit: string;
  chooseTenant: string;
  roomName: (n: number) => string;
  writeRoomName: string;
  edit: string;
  done: string;
  stayMonths: (from: string, to?: string) => string;
  stayAmounts: (rent: string, forfait: string) => string;
  room: (n: number) => string;
  editNamed: (name: string) => string;
  name: string;
  writeApartmentName: string;
  nameHelp: string;
  address: string;
  addressHelp: string;
  settlementPeriod: string;
  settlements: Record<Settlement, string>;
  chooseSettlement: string;
  leaseYearStarts: string;
  chooseMonth: string;
  condoStarts: string;
  noCondo: string;
  difference: string;
  tenants: string;
  owner: string;
  chooseWho: string;
  differenceHelp: string;
  beds: string;
  bedsHelp: string;
  landlord: string;
  writeLandlord: string;
  bank: string;
  noAccount: string;
  bankHelp: string;
  ibanHelp: string;
  badIban: string;
  ibanNeedsBank: string;
  contractType: string;
  other: string;
  chooseType: string;
  contractStart: string;
  contractEnd: string;
  lastBeforeFirst: string;
  firstOutside: string;
  lastAfterEnd: string;
  nameTaken: (name: string) => string;
  inOtherRoom: string;
  summaryApartment: (name: string, beds: number) => string;
  summaryContract: (type: string, from: string, to: string, settlement: Settlement) => string;
  summaryTenants: (stays: number, beds: number) => string;
  apartment: string;
  account: string;
  contract: string;
  summary: string;
  folders: string;
  apartmentHint: string;
  accountHint: string;
  noBank: string;
  contractHint: string;
  tenantsHint: string;
  summaryHint: string;
  steps: string;
  stepDone: string;
  addApartment: string;
  addIntro: string;
  save: string;
  previous: string;
  next: string;
  confirmBeds: string;
  confirmHelp: string;
  confirmNeeded: string;
  busyRooms: string;
  codes: string;
  noCodes: string;
  codesHelp: string;
  remove: string;
  removeCode: (code: string) => string;
  blocked: string;
  editApartment: string;
  editIntro: string;
  editAbout: (name: string) => string;
  rules: string;
  rooms: string;
  saveChanges: string;
  leaves: (month: string) => string;
  newContract: (name: string) => string;
  newContractAbout: string;
  latestStays: (from: string, to: string) => string;
  whoStays: string;
  addContract: string;
  roomLabel: string;
  roomBusy: (room: string) => string;
  chooseRoom: string;
  addTenant: string;
  addTenantAbout: string;
  takeoverHelp: string;
  rentHelp: string;
  forfaitStayHelp: string;
  stayIntro: (from: string) => string;
  rentSection: string;
}>({
  it: {
    writeMonth: 'Scrivi un mese come 10/2026.',
    monthPlaceholder: 'mm/aaaa',
    choose: 'Scegli',
    writeDate: 'Scrivi una data come 24/11/2026.',
    sheet: 'Foglio',
    parcel: 'Particella',
    sub: 'Subalterno',
    unitAll: 'Scrivi foglio, particella e subalterno della pertinenza.',
    unitOrNone: 'Scrivi foglio, particella e subalterno, o nessuno.',
    cadastreHelp: 'Dati catastali, facoltativi: tutti e tre o nessuno.',
    numberUpTo: (from, to) => `Scrivi un numero da ${String(from)} a ${String(to)}.`,
    units: 'Pertinenze',
    unitsHelp: 'Mansarda, cantina, box: ognuna con i suoi dati catastali.',
    unit: (n) => `Pertinenza ${String(n)}`,
    cadastreFirst: 'Scrivi prima i dati catastali dell’appartamento.',
    taxCode: 'Codice fiscale',
    birthPlace: 'Luogo di nascita',
    birthDate: 'Data di nascita',
    residence: 'Residenza',
    docNumber: 'Numero del documento',
    docIssuer: 'Rilasciato da',
    docIssued: 'Data di rilascio',
    docExpires: 'Data di scadenza',
    personal: 'Dati personali',
    personalHelp: 'Robin li usa per compilare i moduli. Restano riservati.',
    docNumberFirst: 'Scrivi il numero del documento, o svuota gli altri suoi campi.',
    tenant: 'Inquilino',
    nobody: 'Nessuno',
    newPerson: 'Una persona nuova…',
    tenantName: 'Nome dell’inquilino',
    writeTenantName: 'Scrivi il nome dell’inquilino.',
    firstMonth: 'Primo mese',
    lastMonth: 'Ultimo mese',
    lastMonthHelp: 'Vuoto: resta fino alla fine del contratto.',
    rent: 'Affitto al mese',
    forfait: 'Forfait spese al mese',
    forfaitHelp: 'In euro. Anche 0,00.',
    deposit: 'Caparra attesa',
    chooseTenant: 'Scegli l’inquilino.',
    roomName: (n) => `Nome della camera ${String(n)}`,
    writeRoomName: 'Scrivi il nome della camera.',
    edit: 'Modifica',
    done: 'Fatto',
    stayMonths: (from, to) => `da ${from}${to === undefined ? '' : ` a ${to}`}`,
    stayAmounts: (rent, forfait) => `affitto ${rent}, forfait ${forfait}`,
    room: (n) => `Camera ${String(n)}`,
    editNamed: (name) => `Modifica ${name}`,
    name: 'Nome',
    writeApartmentName: 'Scrivi il nome dell’appartamento.',
    nameHelp: 'Come lo chiamate. Dà il nome alla sua cartella.',
    address: 'Indirizzo',
    addressHelp: 'Come è scritto sugli avvisi.',
    settlementPeriod: 'Periodo di conguaglio',
    settlements: {
      annuale: 'Ogni anno',
      semestrale: 'Ogni 6 mesi',
      trimestrale: 'Ogni 3 mesi',
      'intero-contratto': 'Tutto il contratto',
    },
    chooseSettlement: 'Scegli il periodo di conguaglio.',
    leaseYearStarts: 'L’annualità comincia a',
    chooseMonth: 'Scegli il mese.',
    condoStarts: 'L’esercizio del condominio comincia a',
    noCondo: 'Nessun condominio, o non so',
    difference: 'Differenza del condominio a carico di',
    tenants: 'Inquilini',
    owner: 'Proprietà',
    chooseWho: 'Scegli a carico di chi.',
    differenceHelp: 'La differenza tra consuntivo e preventivo, quando arriva su una rata.',
    beds: 'Posti letto',
    bedsHelp: 'Una camera per posto letto.',
    landlord: 'Locatore',
    writeLandlord: 'Scrivi il locatore.',
    bank: 'Banca del conto',
    noAccount: 'Nessun conto per ora',
    bankHelp: 'Il conto di cui Robin legge gli estratti.',
    ibanHelp: 'Del conto della banca scelta.',
    badIban: 'L’IBAN non è valido: controllalo.',
    ibanNeedsBank: 'Per salvare l’IBAN scegli la banca del conto.',
    contractType: 'Tipo di contratto',
    other: 'Altro',
    chooseType: 'Scegli il tipo di contratto.',
    contractStart: 'Primo mese del contratto',
    contractEnd: 'Ultimo mese del contratto',
    lastBeforeFirst: 'L’ultimo mese viene prima del primo.',
    firstOutside: 'Il primo mese è fuori dai mesi del contratto.',
    lastAfterEnd: 'L’ultimo mese è dopo la fine del contratto.',
    nameTaken: (name) => `C’è già una persona che si chiama ${name}: sceglila dall’elenco.`,
    inOtherRoom: 'Questa persona è già in un’altra camera.',
    summaryApartment: (name, beds) =>
      `${name}, ${String(beds)} ${beds === 1 ? 'posto letto' : 'posti letto'}`,
    summaryContract: (type, from, to, settlement) =>
      `${type}, da ${from} a ${to}, conguaglio ${SETTLEMENT_WORDS[settlement]}`,
    summaryTenants: (stays, beds) =>
      stays === 0 ? 'Nessuno per ora' : `${String(stays)} su ${String(beds)} camere`,
    apartment: 'Appartamento',
    account: 'Conto',
    contract: 'Contratto',
    summary: 'Riepilogo',
    folders: 'Cartelle',
    apartmentHint: 'Nome, camere e regole del conguaglio.',
    accountHint: 'Il locatore e il conto di cui Robin legge gli estratti.',
    noBank:
      'Il conto si collega dopo, quando importi il primo estratto conto: Da rivedere · Movimenti, «Importa estratto conto».',
    contractHint: 'Il tipo e i mesi del contratto.',
    tenantsHint: 'Chi c’è in ogni camera e da quale mese. Anche nessuno.',
    summaryHint: 'Controlla e salva: tutto insieme, con un solo «Annulla».',
    steps: 'Passi',
    stepDone: ' (fatto)',
    addApartment: 'Aggiungi appartamento',
    addIntro:
      'L’appartamento, il suo conto, il contratto e chi c’è in ogni camera: Robin salva tutto insieme alla fine e crea le cartelle dell’appartamento.',
    save: 'Salva',
    previous: 'Passo precedente',
    next: 'Passo successivo',
    confirmBeds: 'Confermo: posti letto e inizio dell’annualità cambiano ogni conguaglio',
    confirmHelp: 'Serve solo se li cambi.',
    confirmNeeded:
      'Posti letto e inizio dell’annualità cambiano ogni conguaglio: spunta per confermare.',
    busyRooms: 'Le camere con un inquilino non si rinominano.',
    codes: 'Codici delle utenze',
    noCodes:
      'Nessun codice: Robin impara il POD o il PDR quando confermi una bolletta in «Da rivedere».',
    codesHelp:
      'Robin li ha imparati dalle bollette confermate. Un codice tolto va via con «Salva le modifiche».',
    remove: 'Togli',
    removeCode: (code) => `Togli il codice ${code}`,
    blocked:
      'Una chiusura tiene il suo periodo: con questi periodi la modifica non si può salvare.',
    editApartment: 'Modifica appartamento',
    editIntro: 'Il nome resta: dà il nome alla cartella.',
    editAbout: (name) =>
      `I dati di ${name}, come sono salvati. Gli inquilini si aggiungono da «Inquilini».`,
    rules: 'Regole',
    rooms: 'Camere',
    saveChanges: 'Salva le modifiche',
    leaves: (month) => `esce ${month}`,
    newContract: (name) => `Nuovo contratto · ${name}`,
    newContractAbout: 'Un contratto nuovo dell’appartamento.',
    latestStays: (from, to) =>
      `Il contratto da ${from} a ${to} resta com’è. Il conguaglio segue la regola dell’appartamento.`,
    whoStays: 'Chi resta',
    addContract: 'Aggiungi contratto',
    roomLabel: 'Camera',
    roomBusy: (room) => `${room} · ha già un inquilino`,
    chooseRoom: 'Scegli la camera.',
    addTenant: 'Aggiungi inquilino',
    addTenantAbout:
      'Chi entra, in quale camera e da quale mese: il mese deve stare dentro un contratto.',
    takeoverHelp: 'In un subentro camera, primo e ultimo mese restano quelli del subentro.',
    rentHelp: 'In euro. Vale per tutta la presenza, anche per i mesi passati.',
    forfaitStayHelp: 'In euro. Anche 0,00. Vale per tutta la presenza.',
    stayIntro: (from) => `La presenza da ${from}: quello che cambi vale per tutta la presenza.`,
    rentSection: 'Affitto',
  },
  en: {
    writeMonth: 'Write a month, such as 10/2026.',
    monthPlaceholder: 'mm/yyyy',
    choose: 'Choose',
    writeDate: 'Write a date, such as 24/11/2026.',
    sheet: 'Foglio',
    parcel: 'Particella',
    sub: 'Subalterno',
    unitAll: 'Write foglio, particella and subalterno of the related unit.',
    unitOrNone: 'Write foglio, particella and subalterno, or none of them.',
    cadastreHelp: 'Land registry data, optional: all three or none.',
    numberUpTo: (from, to) => `Write a number from ${String(from)} to ${String(to)}.`,
    units: 'Related units',
    unitsHelp: 'Attic, cellar, garage: each with its own land registry data.',
    unit: (n) => `Related unit ${String(n)}`,
    cadastreFirst: 'First write the land registry data of the apartment.',
    taxCode: 'Tax code',
    birthPlace: 'Place of birth',
    birthDate: 'Date of birth',
    residence: 'Residence',
    docNumber: 'Document number',
    docIssuer: 'Issued by',
    docIssued: 'Issue date',
    docExpires: 'Expiry date',
    personal: 'Personal data',
    personalHelp: 'Robin uses them to fill in the forms. They stay private.',
    docNumberFirst: 'Write the document number, or empty its other fields.',
    tenant: 'Tenant',
    nobody: 'Nobody',
    newPerson: 'A new person…',
    tenantName: 'Tenant’s name',
    writeTenantName: 'Write the tenant’s name.',
    firstMonth: 'First month',
    lastMonth: 'Last month',
    lastMonthHelp: 'Empty: they stay until the end of the contract.',
    rent: 'Rent per month',
    forfait: 'Flat-rate contribution per month',
    forfaitHelp: 'In euros; 0,00 is allowed.',
    deposit: 'Expected deposit',
    chooseTenant: 'Choose the tenant.',
    roomName: (n) => `Name of room ${String(n)}`,
    writeRoomName: 'Write the name of the room.',
    edit: 'Edit',
    done: 'Done',
    stayMonths: (from, to) => `from ${from}${to === undefined ? '' : ` to ${to}`}`,
    stayAmounts: (rent, forfait) => `rent ${rent}, flat-rate contribution ${forfait}`,
    room: (n) => `Room ${String(n)}`,
    editNamed: (name) => `Edit ${name}`,
    name: 'Name',
    writeApartmentName: 'Write the name of the apartment.',
    nameHelp: 'What you call it. It gives its name to its folder.',
    address: 'Address',
    addressHelp: 'As it is written on the notices.',
    settlementPeriod: 'Settlement period',
    settlements: {
      annuale: 'Every year',
      semestrale: 'Every 6 months',
      trimestrale: 'Every 3 months',
      'intero-contratto': 'Whole contract',
    },
    chooseSettlement: 'Choose the settlement period.',
    leaseYearStarts: 'The lease year starts in',
    chooseMonth: 'Choose the month.',
    condoStarts: 'The financial year of the building fees starts in',
    noCondo: 'No building fees, or I do not know',
    difference: 'Building fees difference charged to',
    tenants: 'Tenants',
    owner: 'Owner',
    chooseWho: 'Choose who it is charged to.',
    differenceHelp:
      'The difference between final accounts and budget, when it comes on an instalment.',
    beds: 'Beds',
    bedsHelp: 'One room for each bed.',
    landlord: 'Landlord',
    writeLandlord: 'Write the landlord.',
    bank: 'Bank of the account',
    noAccount: 'No account for now',
    bankHelp: 'The account whose bank statements Robin reads.',
    ibanHelp: 'Of the account at the chosen bank.',
    badIban: 'The IBAN is not valid: check it.',
    ibanNeedsBank: 'To save the IBAN, choose the bank of the account.',
    contractType: 'Contract type',
    other: 'Other',
    chooseType: 'Choose the contract type.',
    contractStart: 'First month of the contract',
    contractEnd: 'Last month of the contract',
    lastBeforeFirst: 'The last month comes before the first.',
    firstOutside: 'The first month is outside the months of the contract.',
    lastAfterEnd: 'The last month is after the end of the contract.',
    nameTaken: (name) => `There is already a person called ${name}: choose them from the list.`,
    inOtherRoom: 'This person is already in another room.',
    summaryApartment: (name, beds) => `${name}, ${String(beds)} ${beds === 1 ? 'bed' : 'beds'}`,
    summaryContract: (type, from, to, settlement) =>
      `${type === 'altro' ? 'other type' : type}, from ${from} to ${to}, settlement ${SETTLEMENT_WORDS_EN[settlement]}`,
    summaryTenants: (stays, beds) =>
      stays === 0
        ? 'Nobody for now'
        : `${String(stays)} of ${String(beds)} ${beds === 1 ? 'room' : 'rooms'}`,
    apartment: 'Apartment',
    account: 'Account',
    contract: 'Contract',
    summary: 'Summary',
    folders: 'Folders',
    apartmentHint: 'Name, rooms and settlement rules.',
    accountHint: 'The landlord and the account whose bank statements Robin reads.',
    noBank:
      'The account is linked later, when you import the first bank statement: To review · Transactions, «Import bank statement».',
    contractHint: 'The type and the months of the contract.',
    tenantsHint: 'Who is in each room and from which month. Nobody is fine too.',
    summaryHint: 'Check and save: all together, with a single «Undo».',
    steps: 'Steps',
    stepDone: ' (done)',
    addApartment: 'Add apartment',
    addIntro:
      'The apartment, its account, the contract and who is in each room: Robin saves everything together at the end and creates the folders of the apartment.',
    save: 'Save',
    previous: 'Previous step',
    next: 'Next step',
    confirmBeds: 'I confirm: beds and the start of the lease year change every settlement',
    confirmHelp: 'Needed only if you change them.',
    confirmNeeded: 'Beds and the start of the lease year change every settlement: tick to confirm.',
    busyRooms: 'Rooms with a tenant cannot be renamed.',
    codes: 'Utility codes',
    noCodes: 'No codes: Robin learns the POD or the PDR when you confirm a bill in «To review».',
    codesHelp:
      'Robin learned them from the confirmed bills. A code you remove goes with «Save changes».',
    remove: 'Remove',
    removeCode: (code) => `Remove the code ${code}`,
    blocked: 'A closing keeps its period: with these periods the change cannot be saved.',
    editApartment: 'Edit apartment',
    editIntro: 'The name stays: it names the folder.',
    editAbout: (name) => `The data of ${name}, as saved. Tenants are added from «Tenants».`,
    rules: 'Rules',
    rooms: 'Rooms',
    saveChanges: 'Save changes',
    leaves: (month) => `leaves ${month}`,
    newContract: (name) => `New contract · ${name}`,
    newContractAbout: 'A new contract of the apartment.',
    latestStays: (from, to) =>
      `The contract from ${from} to ${to} stays as it is. The settlement follows the rule of the apartment.`,
    whoStays: 'Who stays',
    addContract: 'Add contract',
    roomLabel: 'Room',
    roomBusy: (room) => `${room} · already has a tenant`,
    chooseRoom: 'Choose the room.',
    addTenant: 'Add tenant',
    addTenantAbout:
      'Who moves in, into which room and from which month: the month must be within a contract.',
    takeoverHelp: 'In a tenant change, room, first and last month stay those of the tenant change.',
    rentHelp: 'In euros. It applies to the whole stay, past months too.',
    forfaitStayHelp: 'In euros; 0,00 is allowed. It applies to the whole stay.',
    stayIntro: (from) => `The stay from ${from}: what you change applies to the whole stay.`,
    rentSection: 'Rent',
  },
});
