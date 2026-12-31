import { texts } from './i18n';

/** The texts of folder-files-data.ts: the names offered for a file of a tenant's folder. */
export const TEXT = texts<{
  receipt: string;
  /** `toSign`: a form signed by the tenant, offered as the copy to sign. */
  isForm: (title: string, toSign: boolean) => string;
  isSigned: (title: string) => string;
  renamed: string;
  missing: string;
  taken: string;
  failed: string;
  renamedNoUndo: string;
  emptyLeft: (name: string) => string;
}>({
  it: {
    receipt: 'È la ricevuta di registrazione',
    isForm: (title, toSign) => (toSign ? `È «${title}» (da firmare)` : `È «${title}»`),
    isSigned: (title) => `È «${title}» firmato`,
    renamed: 'File rinominato.',
    missing: 'Il file non c’è più.',
    taken: 'C’è già un file con questo nome.',
    failed: 'Non è stato possibile rinominare il file. Riprova tra poco.',
    renamedNoUndo: 'File rinominato. Non si potrà annullare.',
    emptyLeft: (name) =>
      `Non è stato possibile rinominare il file (forse è aperto in un altro programma). È rimasto un file vuoto con il nome nuovo, «${name}»: toglilo tu e riprova.`,
  },
  en: {
    receipt: 'It is the registration receipt',
    isForm: (title, toSign) => (toSign ? `It is «${title}» (to sign)` : `It is «${title}»`),
    isSigned: (title) => `It is «${title}», signed`,
    renamed: 'File renamed.',
    missing: 'The file is no longer there.',
    taken: 'There is already a file with this name.',
    failed: 'The file could not be renamed. Try again in a moment.',
    renamedNoUndo: 'File renamed. It cannot be undone.',
    emptyLeft: (name) =>
      `The file could not be renamed (it may be open in another program). An empty file with the new name, «${name}», was left: remove it yourself and try again.`,
  },
});
