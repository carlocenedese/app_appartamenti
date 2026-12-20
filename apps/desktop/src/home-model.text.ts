import { texts } from './i18n';

const count = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/** «2 documenti e 1 movimento», what waits in «Da rivedere»: one of the two may be zero. */
const itReview = (documents: number, movements: number): string =>
  [
    ...(documents > 0 ? [count(documents, 'documento', 'documenti')] : []),
    ...(movements > 0 ? [count(movements, 'movimento', 'movimenti')] : []),
  ].join(' e ');
const enReview = (documents: number, movements: number): string =>
  [
    ...(documents > 0 ? [count(documents, 'document', 'documents')] : []),
    ...(movements > 0 ? [count(movements, 'transaction', 'transactions')] : []),
  ].join(' and ');

/** The families of the rows of «Cose da fare», by the tab or page they open (home-model.ts). */
type FamilyKey =
  'deadlines' | 'settlement' | 'tenants' | 'condo' | 'taxes' | 'consumption' | 'other';
/** A family: the title of its row, the same without the apartment (R570), its button. */
type FamilyTexts = {
  title: (apartment: string, period: string) => string;
  line: (period: string) => string;
  action: string;
};

/** The codes, or merged prefixes, a family row tells in words. */
type PhraseKey =
  | 'scadenza-controllo'
  | 'conguaglio:da-inviare'
  | 'conguaglio:da-saldare'
  | 'conguaglio:differenza-da-saldare'
  | 'conguaglio:supplementare'
  | 'conguaglio:dati-cambiati'
  | 'conguaglio:non-calcolabile'
  | 'conguaglio:forfait-da-verificare'
  | 'conguaglio:canone-non-incassato'
  | 'contratto'
  | 'caparra:mancante'
  | 'caparra:diversa'
  | 'caparra:non-impostata'
  | 'modulo:firmato-mancante'
  | 'modulo:file-da-sistemare'
  | 'presenza:oltre-il-contratto'
  | 'condominio:recupero-oltre-spesa'
  | 'condominio:senza-addebito'
  | 'condominio:importo-diverso'
  | 'condominio:duplicato'
  | 'tasse:discrepanza'
  | 'tasse:stima-mancante'
  | 'consumi:giallo'
  | 'consumi:rosso';

type StateKey = 'in-ritardo' | 'in-scadenza' | 'da-verificare';

/**
 * The texts of home-model.ts. `phrases`: what a count means in words, by code or by the prefix
 * of the codes told as one; `states`, for the states shared by deadlines, condominium and taxes.
 * `period` is empty or « 2025-26», with its space.
 */
export const TEXT = texts<{
  phrases: Record<PhraseKey, (n: number) => string>;
  states: Record<StateKey, (n: number) => string>;
  toCheck: (n: number) => string;
  families: Record<FamilyKey, FamilyTexts>;
  todo: (n: number) => string;
  late: (n: number) => string;
  allInOrder: string;
  reviewLine: (documents: number, movements: number) => string;
  reviewTitle: (documents: number, movements: number) => string;
  review: string;
  rents: (n: number, of: number) => string;
}>({
  it: {
    phrases: {
      'scadenza-controllo': (n) => `${String(n)} da controllare`,
      'conguaglio:da-inviare': (n) => (n === 1 ? 'da inviare' : `${String(n)} da inviare`),
      'conguaglio:da-saldare': (n) => count(n, 'inquilino da saldare', 'inquilini da saldare'),
      'conguaglio:differenza-da-saldare': (n) =>
        count(n, 'differenza da saldare', 'differenze da saldare'),
      'conguaglio:supplementare': (n) =>
        n === 1
          ? 'conguaglio supplementare da fare'
          : `${String(n)} conguagli supplementari da fare`,
      'conguaglio:dati-cambiati': (n) =>
        n === 1
          ? 'dati cambiati dopo la chiusura'
          : `dati cambiati dopo la chiusura in ${String(n)} periodi`,
      'conguaglio:non-calcolabile': (n) =>
        n === 1 ? 'non calcolabile' : `${String(n)} periodi non calcolabili`,
      'conguaglio:forfait-da-verificare': (n) => `${String(n)} forfait da verificare`,
      'conguaglio:canone-non-incassato': (n) =>
        count(n, 'canone non incassato', 'canoni non incassati'),
      contratto: (n) => count(n, 'contratto da controllare', 'contratti da controllare'),
      'caparra:mancante': (n) => count(n, 'caparra mancante', 'caparre mancanti'),
      'caparra:diversa': (n) =>
        count(n, 'caparra di importo diverso', 'caparre di importo diverso'),
      'caparra:non-impostata': (n) => count(n, 'caparra da impostare', 'caparre da impostare'),
      'modulo:firmato-mancante': (n) =>
        count(n, 'modulo firmato mancante', 'moduli firmati mancanti'),
      'modulo:file-da-sistemare': (n) => count(n, 'file da sistemare', 'file da sistemare'),
      'presenza:oltre-il-contratto': (n) =>
        count(n, 'presenza oltre il contratto', 'presenze oltre il contratto'),
      'condominio:recupero-oltre-spesa': (n) =>
        count(n, 'rata con recupero oltre la spesa', 'rate con recupero oltre la spesa'),
      'condominio:senza-addebito': (n) =>
        count(n, 'rata scaduta senza addebito', 'rate scadute senza addebito'),
      'condominio:importo-diverso': (n) =>
        count(n, 'rata di importo diverso', 'rate di importo diverso'),
      'condominio:duplicato': (n) =>
        count(n, 'rata addebitata due volte', 'rate addebitate due volte'),
      'tasse:discrepanza': (n) => count(n, 'discrepanza', 'discrepanze'),
      'tasse:stima-mancante': (n) => (n === 1 ? 'stima mancante' : `${String(n)} stime mancanti`),
      'consumi:giallo': (n) => count(n, 'consumo sopra la media', 'consumi sopra la media'),
      'consumi:rosso': (n) =>
        count(n, 'consumo molto sopra la media', 'consumi molto sopra la media'),
    },
    states: {
      'in-ritardo': (n) => `${String(n)} in ritardo`,
      'in-scadenza': (n) => `${String(n)} in scadenza`,
      'da-verificare': (n) => `${String(n)} da verificare`,
    },
    toCheck: (n) => `${String(n)} da controllare`,
    families: {
      deadlines: {
        title: (a) => `Scadenze di ${a}`,
        line: () => 'Scadenze',
        action: 'Apri le scadenze',
      },
      settlement: {
        title: (a, period) => `Conguaglio${period} di ${a}`,
        line: (period) => `Conguaglio${period}`,
        action: 'Apri il conguaglio',
      },
      tenants: {
        title: (a) => `Inquilini e contratti di ${a}`,
        line: () => 'Inquilini e contratti',
        action: 'Apri gli inquilini',
      },
      condo: {
        title: (a) => `Condominio di ${a}`,
        line: () => 'Condominio',
        action: 'Apri il condominio',
      },
      taxes: {
        title: (a) => `Tasse e stime di ${a}`,
        line: () => 'Tasse e stime',
        action: 'Apri le tasse',
      },
      consumption: {
        title: (a) => `Consumi di ${a}`,
        line: () => 'Consumi',
        action: 'Apri le bollette',
      },
      other: {
        title: (a) => `Da controllare in ${a}`,
        line: () => 'Da controllare',
        action: "Apri l'appartamento",
      },
    },
    todo: (n) => count(n, 'cosa da fare', 'cose da fare'),
    late: (n) => `In ritardo · ${count(n, 'cosa da fare', 'cose da fare')}`,
    allInOrder: 'Tutto a posto',
    reviewLine: (documents, movements) => `Da rivedere: ${itReview(documents, movements)}`,
    reviewTitle: (documents, movements) =>
      `${count(documents + movements, 'voce', 'voci')} da rivedere: ${itReview(documents, movements)}`,
    review: 'Rivedi',
    rents: (n, of) => `Affitti: ${String(n)} su ${String(of)} in regola`,
  },
  en: {
    phrases: {
      'scadenza-controllo': (n) => `${String(n)} to check`,
      'conguaglio:da-inviare': (n) => (n === 1 ? 'to send' : `${String(n)} to send`),
      'conguaglio:da-saldare': (n) =>
        count(n, 'tenant not paid in full', 'tenants not paid in full'),
      'conguaglio:differenza-da-saldare': (n) =>
        count(n, 'difference not paid in full', 'differences not paid in full'),
      'conguaglio:supplementare': (n) =>
        n === 1 ? 'supplementary settlement to do' : `${String(n)} supplementary settlements to do`,
      'conguaglio:dati-cambiati': (n) =>
        n === 1
          ? 'data changed after the closing'
          : `data changed after the closing in ${String(n)} periods`,
      'conguaglio:non-calcolabile': (n) =>
        n === 1 ? 'cannot be calculated' : `${String(n)} periods cannot be calculated`,
      'conguaglio:forfait-da-verificare': (n) =>
        count(n, 'flat-rate contribution to verify', 'flat-rate contributions to verify'),
      'conguaglio:canone-non-incassato': (n) => count(n, 'rent not received', 'rents not received'),
      contratto: (n) => count(n, 'contract to check', 'contracts to check'),
      'caparra:mancante': (n) => count(n, 'deposit missing', 'deposits missing'),
      'caparra:diversa': (n) =>
        count(n, 'deposit with a different amount', 'deposits with a different amount'),
      'caparra:non-impostata': (n) => count(n, 'deposit to set', 'deposits to set'),
      'modulo:firmato-mancante': (n) => count(n, 'signed form missing', 'signed forms missing'),
      'modulo:file-da-sistemare': (n) => count(n, 'file to fix', 'files to fix'),
      'presenza:oltre-il-contratto': (n) =>
        count(n, 'stay beyond the contract', 'stays beyond the contract'),
      'condominio:recupero-oltre-spesa': (n) =>
        count(
          n,
          'instalment with a recovery above the expense',
          'instalments with a recovery above the expense',
        ),
      'condominio:senza-addebito': (n) =>
        count(n, 'instalment overdue, no debit found', 'instalments overdue, no debit found'),
      'condominio:importo-diverso': (n) =>
        count(n, 'instalment with a different amount', 'instalments with a different amount'),
      'condominio:duplicato': (n) =>
        count(n, 'instalment charged twice', 'instalments charged twice'),
      'tasse:discrepanza': (n) => count(n, 'discrepancy', 'discrepancies'),
      'tasse:stima-mancante': (n) =>
        n === 1 ? 'estimate missing' : `${String(n)} estimates missing`,
      'consumi:giallo': (n) =>
        count(n, 'consumption figure above average', 'consumption figures above average'),
      'consumi:rosso': (n) =>
        count(n, 'consumption figure well above average', 'consumption figures well above average'),
    },
    states: {
      'in-ritardo': (n) => `${String(n)} late`,
      'in-scadenza': (n) => `${String(n)} due soon`,
      'da-verificare': (n) => `${String(n)} to verify`,
    },
    toCheck: (n) => `${String(n)} to check`,
    families: {
      deadlines: {
        title: (a) => `Due dates for ${a}`,
        line: () => 'Due dates',
        action: 'Open due dates',
      },
      settlement: {
        title: (a, period) => `Settlement${period} for ${a}`,
        line: (period) => `Settlement${period}`,
        action: 'Open the settlement',
      },
      tenants: {
        title: (a) => `Tenants and contracts for ${a}`,
        line: () => 'Tenants and contracts',
        action: 'Open tenants',
      },
      condo: {
        title: (a) => `Building fees for ${a}`,
        line: () => 'Building fees',
        action: 'Open building fees',
      },
      taxes: {
        title: (a) => `Taxes and estimates for ${a}`,
        line: () => 'Taxes and estimates',
        action: 'Open taxes',
      },
      consumption: {
        title: (a) => `Consumption for ${a}`,
        line: () => 'Consumption',
        action: 'Open bills',
      },
      other: {
        title: (a) => `To check in ${a}`,
        line: () => 'To check',
        action: 'Open the apartment',
      },
    },
    todo: (n) => count(n, 'thing to do', 'things to do'),
    late: (n) => `Late · ${count(n, 'thing to do', 'things to do')}`,
    allInOrder: 'All in order',
    reviewLine: (documents, movements) => `To review: ${enReview(documents, movements)}`,
    reviewTitle: (documents, movements) =>
      `${count(documents + movements, 'item', 'items')} to review: ${enReview(documents, movements)}`,
    review: 'Review',
    rents: (n, of) => `Rents: ${String(n)} of ${String(of)} up to date`,
  },
});
