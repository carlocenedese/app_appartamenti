import { texts } from './i18n';

type Nothing = 'missing' | 'no-period' | 'not-computable';

/**
 * The texts of excel.ts, the page of the two files. The files themselves, their sheets, names and
 * folders stay Italian in every language (plan 106).
 */
export const TEXT = texts<{
  nothing: Record<Nothing, string>;
  again: string;
  title: (owners: boolean) => string;
  state: (exists: boolean) => string;
  create: (exists: boolean) => string;
  folderOf: (name: string) => string;
  ownersOnly: string;
  /** `sheets`: the names of the sheets, as they are in the file. */
  sheets: (sheets: readonly string[]) => string;
  open: string;
  kept: string;
  loading: string;
  period: string;
  /** The name of the tab (a program's name: the same in both). */
  tab: string;
  info: readonly string[];
}>({
  it: {
    nothing: {
      missing: 'Questo appartamento non è nel gruppo.',
      'no-period': 'Non c’è ancora un periodo: serve un contratto di questo appartamento.',
      'not-computable': 'I periodi non si possono leggere: controlla i contratti e gli inquilini.',
    },
    again: 'Non è stato possibile creare l’Excel. Riprova.',
    title: (owners) => (owners ? 'File riservato ai proprietari' : 'Excel per gli inquilini'),
    state: (exists) => (exists ? 'Creato' : 'Non ancora creato'),
    create: (exists) => (exists ? 'Crea di nuovo' : 'Crea'),
    folderOf: (name) => `Cartella di ${name}`,
    ownersOnly: 'In Riservato_proprietari: mai agli inquilini.',
    sheets: (sheets) => `Fogli: ${sheets.join(', ')}.`,
    open: 'Apri',
    kept: 'Rifacendolo, Robin tiene quello di prima in _app/excel_versioni.',
    loading: 'Caricamento dei dati…',
    period: 'Periodo',
    tab: 'Excel',
    info: [
      'Due file per periodo: uno per gli inquilini, uno riservato ai proprietari.',
      'Le correzioni si fanno in Robin: quello che si cambia a mano nell’Excel Robin non lo legge.',
    ],
  },
  en: {
    nothing: {
      missing: 'This apartment is not in the group.',
      'no-period': 'There is no period yet: this apartment needs a contract.',
      'not-computable': 'The periods cannot be read: check the contracts and the tenants.',
    },
    again: 'The Excel could not be created. Try again.',
    title: (owners) => (owners ? 'File for the owners only' : 'Excel for the tenants'),
    state: (exists) => (exists ? 'Created' : 'Not created yet'),
    create: (exists) => (exists ? 'Create again' : 'Create'),
    folderOf: (name) => `Folder of ${name}`,
    ownersOnly: 'In Riservato_proprietari: never to the tenants.',
    sheets: (sheets) => `Sheets: ${sheets.join(', ')}.`,
    open: 'Open',
    kept: 'When it is made again, Robin keeps the one before in _app/excel_versioni.',
    loading: 'Loading the data…',
    period: 'Period',
    tab: 'Excel',
    info: [
      'Two files for each period: one for the tenants, one for the owners only.',
      'Corrections are made in Robin: Robin does not read what is changed by hand in the Excel.',
    ],
  },
});
