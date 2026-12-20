import { texts } from './i18n';

/** The texts of supplies-view.ts, the «Utenze» tab. */
export const TEXT = texts({
  it: {
    title: 'Utenze',
    none: 'Nessuna utenza collegata. Si collegano dalla bolletta da rivedere.',
    addNote: 'Aggiungi nota',
    note: 'Nota',
    writeNote: 'Scrivi la nota prima di salvarla.',
    saveNote: 'Salva nota',
    remove: 'Rimuovi',
    removeQuestion: (label: string) => `Rimuovere l'utenza ${label}?`,
    cancel: 'Annulla',
    yesRemove: 'Sì, rimuovi',
    edit: 'Modifica',
  },
  en: {
    title: 'Utilities',
    none: 'No utility linked. They are linked from the bill to review.',
    addNote: 'Add note',
    note: 'Note',
    writeNote: 'Write the note before saving it.',
    saveNote: 'Save note',
    remove: 'Remove',
    removeQuestion: (label: string) => `Remove the utility ${label}?`,
    cancel: 'Cancel',
    yesRemove: 'Yes, remove',
    edit: 'Edit',
  },
});
