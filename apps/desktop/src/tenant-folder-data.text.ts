import { texts } from './i18n';

/** The folder of the contract of a lease year, as it is on the disk: Italian in every language. */
export const CONTRACT_FOLDER = 'Contratto';

/** The texts of tenant-folder-data.ts: making the folder of a stay and its signed forms. */
export const TEXT = texts<{
  noName: string;
  blocked: string;
  outOfReach: string;
  gone: string;
  check: string;
  ready: (path: string) => string;
  notMade: (n: number) => string;
  noneMade: string;
  unmarked: string;
  marked: string;
}>({
  it: {
    noName:
      'Il nome dell’inquilino non ha lettere né cifre: Robin non sa come chiamare la cartella.',
    blocked: 'Al posto della cartella c’è un file: spostalo, poi riprova.',
    outOfReach: 'Robin non può scrivere nella cartella: controlla che Dropbox sia raggiungibile.',
    gone: 'Questa presenza non c’è più: ricarica la pagina.',
    check: 'La cartella va controllata: per ora non si può scrivere.',
    ready: (path) => `Cartella pronta: ${path}.`,
    notMade: (n) =>
      `${String(n)} ${n === 1 ? 'cartella non è stata creata' : 'cartelle non sono state create'}: creale dalla scheda dell’inquilino.`,
    noneMade:
      'Le cartelle degli inquilini non sono state create: creale dalla scheda dell’inquilino.',
    unmarked: 'Tolto: modulo firmato ricevuto.',
    marked: 'Segnato: modulo firmato ricevuto.',
  },
  en: {
    noName:
      'The tenant’s name has no letters or digits: Robin does not know what to call the folder.',
    blocked: 'There is a file where the folder should be: move it, then try again.',
    outOfReach: 'Robin cannot write in the folder: check that Dropbox can be reached.',
    gone: 'This stay is no longer there: reload the page.',
    check: 'The folder needs checking: nothing can be written for now.',
    ready: (path) => `Folder ready: ${path}.`,
    notMade: (n) =>
      n === 1
        ? '1 folder was not created: create it from the tenant details.'
        : `${String(n)} folders were not created: create them from the tenant details.`,
    noneMade: 'The tenant folders were not created: create them from the tenant details.',
    unmarked: 'Removed: signed form received.',
    marked: 'Marked: signed form received.',
  },
});
