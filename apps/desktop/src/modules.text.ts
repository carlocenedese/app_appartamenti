import type { ModuleKind } from '@bollette/core';
import { texts } from './i18n';
import { list } from './view-util';

/** Which line of help the Word template gets in the first step. */
export type TemplateHelp = 'none' | 'first' | 'remembered' | 'gone';

/** The texts of modules.ts, «Moduli». The documents written keep the language of the tenant. */
export const TEXT = texts<{
  /** When each form is used (section 26). */
  when: Record<ModuleKind, string>;
  stay: (tenant: string, room: string | undefined, from: string, to: string | undefined) => string;
  writeValue: string;
  advance: string;
  advanceHelp: string;
  note: string;
  noteHelp: (typed: boolean) => string;
  noteNeeded: string;
  /** The intro of the second step; `stay` and `template` are absent when the stay is gone. */
  valuesIntro: (
    stay: string | undefined,
    template: string,
    filled: readonly string[],
    missing: boolean,
  ) => string;
  create: string;
  tenant: string;
  choose: string;
  template: string;
  /** `importable`: «Importa modelli» is on the page; `remembered`: the template used last time. */
  templateHelp: (help: TemplateHelp, importable: boolean, remembered: string | undefined) => string;
  /** How the form is made, in the «i» of the first step (audit M6). */
  choiceAbout: string;
  next: string;
  /** C-L4: step 2 back to step 1, the choices kept. */
  back: string;
  chooseTenant: string;
  chooseTemplate: string;
  read: (n: number) => string;
  loading: string;
  missing: string;
  last: (parts: readonly string[]) => string;
  prepare: string;
  prepareOf: (title: string) => string;
  unreadable: string;
  noTenant: string;
  tab: string;
  tabAbout: string;
  importTemplates: string;
  onlyModelli: string;
}>({
  it: {
    when: {
      promessa: 'Un nuovo inquilino ferma la camera, prima della firma',
      subentro: 'Un nuovo inquilino prende il posto di chi esce',
      'conferma-cauzione': 'Un nuovo inquilino versa la caparra, o in un rinnovo la conferma',
      'impegno-canone': 'Rinnovo: canone massimo della camera per l’anno dopo',
      'aumento-prezzi': 'Rinnovo con canoni nuovi',
      'conferma-disdetta': 'Un inquilino esce prima della scadenza',
      restituzione: 'Uscita di un inquilino',
      contratto: 'Nuovo contratto o proroga',
    },
    stay: (tenant, room, from, to) =>
      `${tenant}${room === undefined ? '' : `, ${room}`} (da ${from}${to === undefined ? '' : ` a ${to}`})`,
    writeValue: 'Scrivi questo dato.',
    advance: 'Acconto spese diverso dal contratto',
    advanceHelp: 'Vuoto: vale quello del contratto.',
    note: 'Nota sull’acconto',
    noteHelp: (typed) =>
      typed
        ? 'Serve perché l’acconto non viene dal contratto.'
        : 'Serve se cambi l’acconto. Vuota: nel modulo non compare.',
    noteNeeded: 'Cambi l’acconto: scrivi la nota.',
    valuesIntro: (stay, template, filled, missing) =>
      `${stay === undefined ? '' : `Per ${stay}, dal modello ${template}. `}${
        filled.length === 0
          ? 'Nessun dato viene dalle schede.'
          : `Dalle schede: ${filled.join(', ')}.`
      } ${
        missing
          ? 'Il resto si scrive qui e vale solo per questo documento; scrivi «—» se non c’è.'
          : 'Non manca niente.'
      }`,
    create: 'Crea il modulo',
    tenant: 'Inquilino',
    choose: 'Scegli',
    template: 'Modello Word',
    templateHelp: (help, importable, remembered) => {
      const via = importable ? ' o copialo con «Importa modelli»' : '';
      switch (help) {
        case 'none':
          return `La cartella Modelli non ha ancora nessun modello Word (.docx): mettine uno lì${importable ? via : ' e riapri'}.`;
        case 'first':
          return 'Un vostro file .docx della cartella Modelli, con i segnaposto come {{inquilino}}. Robin lo ricorda per questo appartamento.';
        case 'remembered':
          return 'Il modello usato l’ultima volta per questo appartamento: scegline un altro per cambiarlo.';
        case 'gone':
          return `Il modello usato l’ultima volta (${remembered ?? ''}) non è nella cartella Modelli: scegline un altro, oppure mettine uno nella cartella Modelli${via}.`;
      }
    },
    choiceAbout: 'Robin mette i dati delle schede nel vostro modello; il testo non cambia.',
    next: 'Continua',
    back: 'Indietro',
    chooseTenant: 'Scegli l’inquilino.',
    chooseTemplate: 'Scegli il modello.',
    read: (n) =>
      n === 0
        ? 'Modello letto: non manca niente.'
        : n === 1
          ? 'Modello letto: un dato da scrivere.'
          : `Modello letto: ${String(n)} dati da scrivere.`,
    loading: 'Caricamento dei dati…',
    missing: 'Questo appartamento non è nel gruppo.',
    last: (parts) => `Ultimo: ${parts.join(', ')}`,
    prepare: 'Prepara',
    prepareOf: (title) => `Prepara: ${title}`,
    unreadable: 'Non è stato possibile leggere la cartella. Riprova tra poco.',
    noTenant: 'Per preparare un modulo serve almeno un inquilino in questo appartamento.',
    tab: 'Moduli',
    tabAbout:
      'Il file va nella cartella dell’inquilino, Contratti/<annualità>/Inquilini/<nome>; il contratto in Contratti/<annualità>/Contratto. Solo Word: il PDF si fa da lì.',
    importTemplates: 'Importa modelli',
    onlyModelli: 'I modelli Word si cercano solo nella cartella Modelli.',
  },
  en: {
    when: {
      promessa: 'A new tenant reserves the room, before signing',
      subentro: 'A new tenant takes the place of one moving out',
      'conferma-cauzione': 'A new tenant pays the deposit, or confirms it on a renewal',
      'impegno-canone': 'Renewal: highest rent of the room for the next year',
      'aumento-prezzi': 'Renewal with new rents',
      'conferma-disdetta': 'A tenant leaves before the end',
      restituzione: 'A tenant leaves',
      contratto: 'New contract or extension',
    },
    stay: (tenant, room, from, to) =>
      `${tenant}${room === undefined ? '' : `, ${room}`} (from ${from}${to === undefined ? '' : ` to ${to}`})`,
    writeValue: 'Write this value.',
    advance: 'Advance payment for expenses, if different from the contract',
    advanceHelp: 'Leave empty to use the contract’s amount.',
    note: 'Note on the advance payment',
    noteHelp: (typed) =>
      typed
        ? 'Needed because the advance payment does not come from the contract.'
        : 'Needed if you change the advance payment. Empty: it does not appear in the form.',
    noteNeeded: 'You changed the advance payment: write the note.',
    valuesIntro: (stay, template, filled, missing) =>
      `${stay === undefined ? '' : `For ${stay}, from the template ${template}. `}${
        filled.length === 0
          ? 'No value comes from the records.'
          : `From the records: ${list(filled)}.`
      } ${
        missing
          ? 'The rest is written here and is only for this document; write «—» if there is none.'
          : 'Nothing is missing.'
      }`,
    create: 'Create the form',
    tenant: 'Tenant',
    choose: 'Choose',
    template: 'Word template',
    templateHelp: (help, importable, remembered) => {
      const via = importable ? ' or copy it with «Import templates»' : '';
      switch (help) {
        case 'none':
          return `The Modelli folder has no Word template (.docx) yet: put one there${importable ? via : ' and open this again'}.`;
        case 'first':
          return 'A .docx file of yours in the Modelli folder, with placeholders such as {{inquilino}}. Robin remembers it for this apartment.';
        case 'remembered':
          return 'The template used last time for this apartment: choose another one to change it.';
        case 'gone':
          return `The template used last time (${remembered ?? ''}) is not in the Modelli folder: choose another one, or put one in the Modelli folder${via}.`;
      }
    },
    choiceAbout: 'Robin puts the data of the records in your template; the text does not change.',
    next: 'Continue',
    back: 'Back',
    chooseTenant: 'Choose the tenant.',
    chooseTemplate: 'Choose the template.',
    read: (n) =>
      n === 0
        ? 'Template read: nothing is missing.'
        : n === 1
          ? 'Template read: one value to write.'
          : `Template read: ${String(n)} values to write.`,
    loading: 'Loading the data…',
    missing: 'This apartment is not in the group.',
    last: (parts) => `Last: ${parts.join(', ')}`,
    prepare: 'Prepare',
    prepareOf: (title) => `Prepare: ${title}`,
    unreadable: 'The folder could not be read. Try again in a moment.',
    noTenant: 'At least one tenant in this apartment is needed to prepare a form.',
    tab: 'Forms',
    tabAbout:
      'The file goes in the folder of the tenant, Contratti/<lease year>/Inquilini/<name>; the contract in Contratti/<lease year>/Contratto. Word only: the PDF is made from there.',
    importTemplates: 'Import templates',
    onlyModelli: 'Word templates are looked for only in the Modelli folder.',
  },
});
