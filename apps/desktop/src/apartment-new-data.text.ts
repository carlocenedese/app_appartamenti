import { texts } from './i18n';
import { list } from './view-util';

/**
 * Written on the disk, in every language (plan 106): the folders made in the folder of a new
 * apartment and the summaries of the operations in the journal.
 */
export const APARTMENT_FOLDERS = ['Bollette', 'Contratti', 'Da_smistare'] as const;
export const SUMMARY = {
  apartmentEdit: 'Appartamento modificato.',
  stay: 'Presenza salvata.',
  tenantEdit: 'Inquilino modificato.',
} as const;

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const quoted = (labels: readonly string[]): string => labels.map((l) => `«${l}»`).join(', ');
/** ` da novembre 2026`, ` from November 2026`: the month already in words, or nothing. */
const from = (word: string, month?: string): string =>
  month === undefined ? '' : ` ${word} ${month}`;

/**
 * The texts of apartment-new-data.ts: the refusals and outcomes of the writes of an apartment, a
 * contract and a stay. `room` is the name of a room as saved (data); `month` a month in words.
 */
export const TEXT = texts<{
  check: string;
  periodOfStays: string;
  moveTexts: Record<'unknown-period' | 'unknown-recovery' | 'recovery-tenant-absent', string>;
  periodInUse: (
    recoveries: number,
    closings: number,
    labels: readonly string[],
    records: number,
  ) => string;
  lastBeforeFirstIn: (room?: string) => string;
  lastAfterContractIn: (room?: string) => string;
  sameRooms: string;
  partLeft: (text: string) => string;
  stopped: string;
  interrupted: string;
  stale: string;
  nothingWritten: string;
  stayOutsideContract: (room: string) => string;
  nameTaken: (name: string) => string;
  bedsShort: (room: string, month?: string) => string;
  personGone: (room: string) => string;
  checkCard: (room: string) => string;
  checkTenant: (room: string) => string;
  apartmentNameTaken: string;
  contractMonths: string;
  samePerson: string;
  badIban: string;
  ibanInUse: string;
  bankGone: string;
  checkContract: string;
  checkApartment: string;
  created: (name: string, missing: readonly string[]) => string;
  overlapAfter: (start: string, end: string) => string;
  overlapMonths: (start: string, end: string, from: string, to: string) => string;
  noCard: string;
  needsConfirmation: string;
  rentOutside: string;
  periodsChanged: string;
  recoveryTenantAbsent: string;
  roomsInUse: (rooms: readonly string[]) => string;
  bedsForTenants: (month?: string) => string;
  condoStartInUse: string;
  saved: string;
  nothing: string;
  codesInUse: (codes: readonly string[]) => string;
  lastBeforeFirst: string;
  noContractYet: string;
  stayingChanged: string;
  bedsForStaying: (month?: string) => string;
  contractAdded: (staying: number) => string;
  outsideContracts: string;
  stayAdded: (name: string | undefined, room: string) => string;
  noStayHere: string;
  nameTakenOther: (name: string) => string;
  takeoverStay: string;
  outsideThisContract: string;
  cardEmptied: string;
  bedsForRoom: (month?: string) => string;
  recoveryWithout: string;
  cannotSaveStay: string;
  cardNeedsNumber: string;
  tenantSaved: (name: string) => string;
  recovery: (amount: string, date: string | undefined, label: string) => string;
  months: (from: string, to: string) => string;
}>({
  it: {
    check: 'La cartella va controllata: per ora non si può scrivere.',
    periodOfStays:
      'Con questi mesi cambierebbe un periodo chiuso o con un recupero: vedi la Guida, «Conguaglio ed Excel».',
    moveTexts: {
      'unknown-period': 'I periodi sono cambiati intanto: riapri il pannello e scegli di nuovo.',
      'unknown-recovery': 'I periodi sono cambiati intanto: riapri il pannello e scegli di nuovo.',
      'recovery-tenant-absent':
        'Un recupero va in un periodo in cui il suo inquilino non c’è: scegli un altro periodo.',
    },
    periodInUse: (recoveries, closings, labels, records) => {
      const what = [
        ...(recoveries === 0
          ? []
          : [recoveries === 1 ? 'un recupero' : `${String(recoveries)} recuperi`]),
        ...(closings === 0
          ? []
          : [closings === 1 ? 'una chiusura' : `${String(closings)} chiusure`]),
      ].join(' e ');
      const gone =
        labels.length === 1
          ? 'quel periodo cambia o non esiste'
          : 'quei periodi cambiano o non esistono';
      const tied = records === 1 ? 'è legato' : 'sono legati';
      const advice = [
        ...(recoveries === 0 ? [] : ['Scegli per i recuperi uno dei periodi nuovi.']),
        ...(closings === 0
          ? []
          : [
              'Una chiusura tiene il periodo con cui è stata fatta: finché c’è, i periodi di conguaglio restano questi.',
            ]),
      ].join(' ');
      return `${capital(what)} ${tied} a ${quoted(labels)}: con questa modifica ${gone} più. ${advice}`;
    },
    lastBeforeFirstIn: (room) => `${room ?? 'La camera'}: l’ultimo mese viene prima del primo.`,
    lastAfterContractIn: (room) =>
      `${room ?? 'La camera'}: l’ultimo mese è dopo la fine del contratto.`,
    sameRooms: 'Due camere hanno lo stesso nome: cambiane uno.',
    partLeft: (text) => `${text} Una parte è rimasta scritta: annullala da Cronologia.`,
    stopped:
      'La scrittura si è interrotta: ricarica la pagina e, prima di riprovare, annulla da Cronologia quello che è rimasto, dal più recente.',
    interrupted:
      'La scrittura si è interrotta: ricarica la pagina e, prima di riprovare, completa quello che Robin chiede di sistemare.',
    stale: 'Intanto qualcuno ha cambiato questi dati: ricarica la pagina e riprova.',
    nothingWritten: 'Non è stato scritto niente: riprova tra poco.',
    stayOutsideContract: (room) => `${room}: l’inquilino entra fuori dai mesi del contratto.`,
    nameTaken: (name) => `C’è già una persona che si chiama ${name}: sceglila dall’elenco.`,
    bedsShort: (room, month) => `${room}: i posti${from('da', month)} non bastano.`,
    personGone: (room) => `${room}: questa persona non c’è più, ricarica la pagina.`,
    checkCard: (room) =>
      `${room}: controlla i dati personali, il documento vuole almeno il numero.`,
    checkTenant: (room) => `${room}: controlla l’inquilino, Robin non può salvarlo.`,
    apartmentNameTaken:
      'C’è già un appartamento con questo nome, o con uno che dà la stessa cartella.',
    contractMonths: 'Il contratto finisce prima di cominciare: controlla i mesi.',
    samePerson: 'La stessa persona è in due camere.',
    badIban: 'L’IBAN non è valido: controllalo.',
    ibanInUse: 'Questo IBAN è già di un altro conto.',
    bankGone: 'Questa banca non c’è più: ricarica la pagina.',
    checkContract: 'Controlla i mesi del contratto: Robin non può salvarlo.',
    checkApartment: 'Controlla i dati dell’appartamento: Robin non può salvarli.',
    created: (name, missing) =>
      missing.length === 0
        ? `${name} è nel gruppo.`
        : `${name} è nel gruppo. ${missing.length === 1 ? 'La cartella' : 'Le cartelle'} ${missing.join(', ')} ${missing.length === 1 ? 'non è stata creata: creala tu.' : 'non sono state create: creale tu.'}`,
    overlapAfter: (start, end) =>
      `Il contratto si sovrappone a quello dal ${start} al ${end}: il primo mese deve essere dopo ${end}.`,
    overlapMonths: (start, end, first, last) =>
      `Il contratto si sovrappone a quello dal ${start} al ${end} nei mesi dal ${first} al ${last}.`,
    noCard: 'Inquilino senza scheda',
    needsConfirmation:
      'Posti letto e inizio dell’annualità cambiano ogni conguaglio: spunta la conferma e salva di nuovo.',
    rentOutside: 'Ci sono canoni scritti fuori dai nuovi mesi del contratto: correggili prima.',
    periodsChanged: 'I periodi sono cambiati intanto: riapri la modifica e scegli di nuovo.',
    recoveryTenantAbsent:
      'Un recupero va in un periodo in cui il suo inquilino non c’è: scegli un altro periodo.',
    roomsInUse: (rooms) =>
      rooms.length === 1
        ? `${rooms[0] ?? ''} ha un inquilino: non si toglie e non cambia nome.`
        : `${list(rooms)} hanno un inquilino: non si tolgono e non cambiano nome.`,
    bedsForTenants: (month) => `I posti${from('da', month)} non bastano per gli inquilini.`,
    condoStartInUse:
      'L’esercizio del condominio non si cambia e non si toglie: le rate del condominio lo usano.',
    saved: 'Modifiche salvate. Si annullano da Cronologia.',
    nothing: 'Niente da salvare: i dati sono già questi.',
    codesInUse: (codes) =>
      codes.length === 0
        ? 'Un codice è di un’utenza collegata all’appartamento: resta finché l’utenza lo usa.'
        : codes.length === 1
          ? `Il codice ${codes[0] ?? ''} è di un’utenza collegata all’appartamento: resta finché l’utenza lo usa.`
          : `I codici ${codes.join(', ')} sono di un’utenza collegata all’appartamento: restano finché l’utenza li usa.`,
    lastBeforeFirst: 'L’ultimo mese viene prima del primo.',
    noContractYet: 'Questo appartamento non ha ancora un contratto: aggiungilo da «Modifica».',
    stayingChanged: 'Chi resta è cambiato intanto: riapri «Nuovo contratto».',
    bedsForStaying: (month) => `I posti${from('da', month)} non bastano per chi resta.`,
    contractAdded: (n) =>
      `Contratto aggiunto${n === 0 ? '' : n === 1 ? ', con 1 inquilino che resta' : `, con ${String(n)} inquilini che restano`}. Si annulla da Cronologia.`,
    outsideContracts: 'Il primo mese è fuori dai contratti dell’appartamento.',
    stayAdded: (name, room) => `${name ?? 'L’inquilino'} è in ${room}. Si annulla da Cronologia.`,
    noStayHere:
      'Questo inquilino non ha più una presenza in questo appartamento: ricarica la pagina.',
    nameTakenOther: (name) => `C’è già una persona che si chiama ${name}: scegli un altro nome.`,
    takeoverStay:
      'Questa presenza è in un subentro: camera, primo e ultimo mese restano quelli del subentro.',
    outsideThisContract: 'Il primo mese è fuori dal contratto di questa presenza.',
    cardEmptied: 'I dati personali non si possono togliere tutti: lascia almeno un campo.',
    bedsForRoom: (month) => `I posti${from('di', month)} non bastano per questa camera.`,
    recoveryWithout:
      'Con questi mesi un recupero di spese resterebbe senza questo inquilino: cambia prima il recupero.',
    cannotSaveStay: 'Robin non può salvare questa presenza: controlla i campi.',
    cardNeedsNumber: 'Controlla i dati personali: il documento vuole almeno il numero.',
    tenantSaved: (name) => `${name}: modifiche salvate. Si annullano da Cronologia.`,
    recovery: (amount, date, label) =>
      `Recupero di ${amount}${date === undefined ? '' : ` del ${date}`}, nel periodo «${label}»`,
    months: (first, last) => `da ${first} a ${last}`,
  },
  en: {
    check: 'The folder needs checking: nothing can be written for now.',
    periodOfStays: 'With these months a closed period, or one with a recovery, would change.',
    moveTexts: {
      'unknown-period':
        'The periods have changed in the meantime: reopen the panel and choose again.',
      'unknown-recovery':
        'The periods have changed in the meantime: reopen the panel and choose again.',
      'recovery-tenant-absent':
        'A recovery goes into a period when its tenant is not there: choose another period.',
    },
    periodInUse: (recoveries, closings, labels, records) => {
      const what = [
        ...(recoveries === 0
          ? []
          : [recoveries === 1 ? 'a recovery' : `${String(recoveries)} recoveries`]),
        ...(closings === 0 ? [] : [closings === 1 ? 'a closing' : `${String(closings)} closings`]),
      ].join(' and ');
      const gone =
        labels.length === 1
          ? 'that period changes or no longer exists'
          : 'those periods change or no longer exist';
      const tied = records === 1 ? 'is tied' : 'are tied';
      const advice = [
        ...(recoveries === 0 ? [] : ['Choose one of the new periods for the recoveries.']),
        ...(closings === 0
          ? []
          : [
              'A closing keeps the period it was made with: while it is there, the settlement periods stay as they are.',
            ]),
      ].join(' ');
      return `${capital(what)} ${tied} to ${quoted(labels)}: with this change ${gone}. ${advice}`;
    },
    lastBeforeFirstIn: (room) => `${room ?? 'The room'}: the last month comes before the first.`,
    lastAfterContractIn: (room) =>
      `${room ?? 'The room'}: the last month is after the end of the contract.`,
    sameRooms: 'Two rooms have the same name: change one.',
    partLeft: (text) => `${text} Part of it was saved anyway: undo it from History.`,
    stopped:
      'The write stopped halfway: reload the page and, before trying again, undo from History what was left, newest first.',
    interrupted:
      'The write stopped halfway: reload the page and, before trying again, complete what Robin asks to fix.',
    stale: 'Someone changed this data in the meantime: reload the page and try again.',
    nothingWritten: 'Nothing was written: try again in a moment.',
    stayOutsideContract: (room) =>
      `${room}: the tenant moves in outside the months of the contract.`,
    nameTaken: (name) => `There is already a person called ${name}: choose them from the list.`,
    bedsShort: (room, month) => `${room}: the beds${from('from', month)} are not enough.`,
    personGone: (room) => `${room}: this person is no longer there, reload the page.`,
    checkCard: (room) =>
      `${room}: check the personal data, the document needs at least its number.`,
    checkTenant: (room) => `${room}: check the tenant. Robin cannot save this stay.`,
    apartmentNameTaken:
      'There is already an apartment with this name, or with one that gives the same folder.',
    contractMonths: 'The contract ends before it starts: check the months.',
    samePerson: 'The same person is in two rooms.',
    badIban: 'The IBAN is not valid: check it.',
    ibanInUse: 'This IBAN already belongs to another account.',
    bankGone: 'This bank is no longer there: reload the page.',
    checkContract: 'Check the months of the contract: Robin cannot save it.',
    checkApartment: 'Check the data of the apartment: Robin cannot save them.',
    created: (name, missing) =>
      missing.length === 0
        ? `${name} is in the group.`
        : missing.length === 1
          ? `${name} is in the group. The folder ${missing[0] ?? ''} was not created: create it yourself.`
          : `${name} is in the group. The folders ${missing.join(', ')} were not created: create them yourself.`,
    overlapAfter: (start, end) =>
      `The contract overlaps the one from ${start} to ${end}: the first month must be after ${end}.`,
    overlapMonths: (start, end, first, last) =>
      `The contract overlaps the one from ${start} to ${end} in the months from ${first} to ${last}.`,
    noCard: 'Tenant without details',
    needsConfirmation:
      'Beds and the start of the lease year change every settlement: tick the confirmation and save again.',
    rentOutside:
      'There are rents written outside the new months of the contract: correct them first.',
    periodsChanged: 'The periods have changed in the meantime: reopen the change and choose again.',
    recoveryTenantAbsent:
      'A recovery goes into a period when its tenant is not there: choose another period.',
    roomsInUse: (rooms) =>
      rooms.length === 1
        ? `${rooms[0] ?? ''} has a tenant: it cannot be removed or renamed.`
        : `${rooms.join(', ')} have a tenant: they cannot be removed or renamed.`,
    bedsForTenants: (month) => `The beds${from('from', month)} are not enough for the tenants.`,
    condoStartInUse:
      'The financial year of the building fees cannot be changed or removed: the building fee instalments use it.',
    saved: 'Changes saved. They can be undone from History.',
    nothing: 'Nothing to save: nothing has changed.',
    codesInUse: (codes) =>
      codes.length === 0
        ? 'A code belongs to a utility linked to the apartment: it stays while the utility uses it.'
        : codes.length === 1
          ? `The code ${codes[0] ?? ''} belongs to a utility linked to the apartment: it stays while the utility uses it.`
          : `The codes ${codes.join(', ')} belong to a utility linked to the apartment: they stay while the utility uses them.`,
    lastBeforeFirst: 'The last month comes before the first.',
    noContractYet: 'This apartment has no contract yet: add it from «Edit».',
    stayingChanged: 'The tenants staying have changed in the meantime: reopen «New contract».',
    bedsForStaying: (month) => `The beds${from('from', month)} are not enough for those who stay.`,
    contractAdded: (n) =>
      n === 0
        ? 'Contract added. It can be undone from History.'
        : n === 1
          ? 'Contract added, with 1 tenant who stays. It can be undone from History.'
          : `Contract added, with ${String(n)} tenants who stay. It can be undone from History.`,
    outsideContracts: 'The first month is outside the contracts of the apartment.',
    stayAdded: (name, room) =>
      `${name ?? 'The tenant'} is in ${room}. It can be undone from History.`,
    noStayHere: 'This tenant no longer has a stay in this apartment: reload the page.',
    nameTakenOther: (name) => `There is already a person called ${name}: choose another name.`,
    takeoverStay:
      'This stay is part of a tenant change: room, first and last month stay those of the tenant change.',
    outsideThisContract: 'The first month is outside the contract of this stay.',
    cardEmptied: 'The personal data cannot all be removed: leave at least one field.',
    bedsForRoom: (month) => `The beds${from('in', month)} are not enough for this room.`,
    recoveryWithout:
      'With these months a recovery of expenses would be left without this tenant: change the recovery first.',
    cannotSaveStay: 'Robin cannot save this stay: check the fields.',
    cardNeedsNumber: 'Check the personal data: the document needs at least its number.',
    tenantSaved: (name) => `${name}: changes saved. They can be undone from History.`,
    recovery: (amount, date, label) =>
      `Recovery of ${amount}${date === undefined ? '' : ` of ${date}`}, in the period «${label}»`,
    months: (first, last) => `from ${first} to ${last}`,
  },
});
