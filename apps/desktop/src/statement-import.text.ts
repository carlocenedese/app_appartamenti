import { texts } from './i18n';

/** The texts of statement-import.ts, the panel «Importa estratto conto». */
export const TEXT = texts<{
  chooseFile: string;
  noFile: string;
  fileHelp: string;
  file: string;
  fileMissing: string;
  apartment: string;
  choose: string;
  ibanMissing: string;
  iban: string;
  ibanHelp: string;
  title: string;
  about: string;
  submit: string;
  chooseApartment: string;
}>({
  it: {
    chooseFile: 'Scegli il file…',
    noFile: 'Nessun file scelto',
    fileHelp:
      'La «Lista operazioni» scaricata dalla banca, in XLSX. Periodo e conto si leggono dal file.',
    file: 'File *',
    fileMissing: 'Scegli il file dell’estratto.',
    apartment: 'Appartamento',
    choose: 'Scegli',
    ibanMissing: 'Scrivi l’IBAN del conto.',
    iban: 'IBAN del conto',
    ibanHelp: 'Lo chiede una volta sola: dalla prossima volta Robin riconosce il conto da solo.',
    title: 'Importa estratto conto',
    about: 'I movimenti del file compaiono qui sotto, da confermare. Si annulla da Cronologia.',
    submit: 'Importa',
    chooseApartment: 'Scegli l’appartamento.',
  },
  en: {
    chooseFile: 'Choose the file…',
    noFile: 'No file chosen',
    fileHelp:
      'The «Lista operazioni» downloaded from the bank, as XLSX. The period and the account are read from the file.',
    file: 'File *',
    fileMissing: 'Choose the bank statement file.',
    apartment: 'Apartment',
    choose: 'Choose',
    ibanMissing: 'Write the IBAN of the account.',
    iban: 'IBAN of the account',
    ibanHelp: 'Asked only once: from next time Robin recognises the account by itself.',
    title: 'Import bank statement',
    about: 'The transactions of the file appear below, to confirm. It can be undone from History.',
    submit: 'Import',
    chooseApartment: 'Choose the apartment.',
  },
});
