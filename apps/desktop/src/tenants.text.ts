import type { DocumentGap, Situation } from './tenants-data';
import { texts } from './i18n';
import { list } from './view-util';

/** The texts of tenants.ts, «Inquilini» of an apartment. */
export const TEXT = texts<{
  situations: Record<Situation, string>;
  /** What is missing among the documents of a stay, as it is said after «manca». */
  gaps: Record<DocumentGap, string>;
  takeoverForm: string;
  documents: { ok: string; unsigned: string; partial: string; none: string };
  unsignedMissing: (gaps: readonly string[]) => string;
  partialMissing: (gaps: readonly string[]) => string;
  pageToDo: string;
  depositDetail: { restituita: string; 'da-restituire': string; mancante: string };
  /** «31 dicembre», «1° gennaio». */
  dayName: (day: number, month: string) => string;
  since: (month: string) => string;
  depositNotSet: string;
  depositWithheld: string;
  paidOn: (date: string) => string;
  expected: (amount: string) => string;
  noNotes: string;
  notes: (n: number) => string;
  registration: string;
  registered: (date: string | undefined, code: string) => string;
  found: (file: string, code: string, date: string) => string;
  saveInContract: string;
  notSaved: string;
  notFound: string;
  open: string;
  tenant: string;
  deposit: string;
  situation: string;
  stay: string;
  rentAndForfait: string;
  documentsTitle: string;
  successorForm: string;
  leavingForm: string;
  notesTitle: string;
  tableOf: (period: string) => string;
  loading: string;
  notInGroup: string;
  noPeriod: string;
  period: string;
  tenants: string;
  about: string;
  add: string;
  newContract: string;
  handover: (out: string, lastDay: string, incoming: string, firstDay: string) => string;
  none: (period: string) => string;
}>({
  it: {
    situations: {
      normale: 'Normale',
      cessionario: 'Cessionario',
      arrivo: 'In arrivo',
      uscita: 'In uscita',
      uscito: 'Uscito',
    },
    gaps: {
      modulo: 'il modulo caparra',
      firmato: 'il modulo caparra firmato',
      contratto: 'il contratto',
      registrazione: 'la registrazione',
      restituzione: 'la restituzione firmata',
    },
    takeoverForm: 'il modulo di subentro',
    documents: {
      ok: 'Documenti a posto',
      unsigned: 'Firma mancante',
      partial: 'Documenti incompleti',
      none: 'Cartella non creata o non leggibile',
    },
    unsignedMissing: (gaps) =>
      gaps.length === 0
        ? 'Firma mancante'
        : `Firma mancante · ${gaps.length === 1 ? 'manca' : 'mancano'} ${list(gaps)}`,
    partialMissing: (gaps) =>
      `Documenti incompleti: ${gaps.length === 1 ? 'manca' : 'mancano'} ${list(gaps)}`,
    pageToDo: 'Pagina da completare',
    depositDetail: {
      restituita: 'restituita',
      'da-restituire': 'da restituire',
      mancante: 'attesa, non versata',
    },
    dayName: (day, month) => `${day === 1 ? '1°' : String(day)} ${month}`,
    since: (month) => `da ${month}`,
    depositNotSet: 'Caparra non impostata',
    depositWithheld: 'Caparra trattenuta',
    paidOn: (date) => `versata ${date}`,
    expected: (amount) => `attesa ${amount}`,
    noNotes: 'Nessuna nota',
    notes: (n) => `${String(n)} ${n === 1 ? 'nota' : 'note'}`,
    registration: 'Registrazione del contratto',
    registered: (date, code) =>
      `Registrato${date === undefined ? '' : ` il ${date}`} · codice ${code}`,
    found: (file, code, date) =>
      `Trovata la ricevuta ${file}: codice ${code}, registrato il ${date}.`,
    saveInContract: 'Salva nel contratto',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    notFound:
      "Registrazione: non ancora trovata. Metti la ricevuta dell'Agenzia delle Entrate nella cartella dell'anno, in Contratti.",
    open: 'Apri',
    tenant: 'Inquilino',
    deposit: 'Caparra',
    situation: 'Situazione',
    stay: 'Presenza',
    rentAndForfait: 'Affitto + forfait',
    documentsTitle: 'Documenti',
    successorForm: 'Cessionario: il modulo è quello del subentro',
    leavingForm: 'Chi esce: anche la restituzione firmata',
    notesTitle: 'Note',
    tableOf: (period) => `Inquilini, ${period}`,
    loading: 'Caricamento dei dati…',
    notInGroup: 'Questo appartamento non è nel gruppo.',
    noPeriod:
      'Questo appartamento non ha ancora un periodo: serve un contratto, aggiungilo da «Modifica».',
    period: 'Periodo',
    tenants: 'Inquilini',
    about:
      'Dati personali (documento, codice fiscale, residenza) restano nella parte riservata ai proprietari: non finiscono negli Excel né nei messaggi.',
    add: 'Aggiungi inquilino',
    newContract: 'Nuovo contratto',
    handover: (out, lastDay, incoming, firstDay) =>
      `${out} esce il ${lastDay}: ${incoming} subentra dal ${firstDay}.`,
    none: (period) => `Nessun inquilino nel periodo ${period}.`,
  },
  en: {
    situations: {
      normale: 'Normal',
      cessionario: 'Successor',
      arrivo: 'Arriving',
      uscita: 'Leaving',
      uscito: 'Left',
    },
    gaps: {
      modulo: 'the deposit form',
      firmato: 'the signed deposit form',
      contratto: 'the contract',
      registrazione: 'the registration',
      restituzione: 'the signed deposit return',
    },
    takeoverForm: 'the tenant change form',
    documents: {
      ok: 'Documents in order',
      unsigned: 'Signature missing',
      partial: 'Documents incomplete',
      none: 'Folder not created or not readable',
    },
    unsignedMissing: (gaps) =>
      gaps.length === 0
        ? 'Signature missing'
        : `Signature missing · ${list(gaps)} ${gaps.length === 1 ? 'is' : 'are'} missing`,
    partialMissing: (gaps) =>
      `Documents incomplete: ${list(gaps)} ${gaps.length === 1 ? 'is' : 'are'} missing`,
    pageToDo: 'Page to complete',
    depositDetail: {
      restituita: 'returned',
      'da-restituire': 'to return',
      mancante: 'expected, not paid',
    },
    dayName: (day, month) => `${String(day)} ${month}`,
    since: (month) => `from ${month}`,
    depositNotSet: 'Deposit not set',
    depositWithheld: 'Deposit withheld',
    paidOn: (date) => `paid ${date}`,
    expected: (amount) => `expected ${amount}`,
    noNotes: 'No notes',
    notes: (n) => `${String(n)} ${n === 1 ? 'note' : 'notes'}`,
    registration: 'Contract registration',
    registered: (date, code) =>
      `Registered${date === undefined ? '' : ` on ${date}`} · code ${code}`,
    found: (file, code, date) => `Receipt found, ${file}: code ${code}, registered on ${date}.`,
    saveInContract: 'Save in the contract',
    notSaved: 'The change could not be saved. Try again in a moment.',
    notFound:
      'Registration: not found yet. Put the receipt of the Agenzia delle Entrate in the folder of the year, in Contratti.',
    open: 'Open',
    tenant: 'Tenant',
    deposit: 'Deposit',
    situation: 'Situation',
    stay: 'Stay',
    rentAndForfait: 'Rent + flat-rate contribution',
    documentsTitle: 'Documents',
    successorForm: 'Successor: the tenant change form instead',
    leavingForm: 'Tenant moving out: the signed deposit return too',
    notesTitle: 'Notes',
    tableOf: (period) => `Tenants, ${period}`,
    loading: 'Loading the data…',
    notInGroup: 'This apartment is not in the group.',
    noPeriod: 'This apartment has no period yet: it needs a contract, add it from «Edit».',
    period: 'Period',
    tenants: 'Tenants',
    about:
      'Personal data (document, tax code, residence) stay in the part reserved for the owners: they never go into the Excel files or the messages.',
    add: 'Add tenant',
    newContract: 'New contract',
    handover: (out, lastDay, incoming, firstDay) =>
      `${out} leaves on ${lastDay}: ${incoming} takes over from ${firstDay}.`,
    none: (period) => `No tenants in the period ${period}.`,
  },
});
