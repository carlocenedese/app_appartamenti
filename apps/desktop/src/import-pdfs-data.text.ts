import { texts } from './i18n';

/** The texts of import-pdfs-data.ts: «Importa da un’altra cartella» and «Importa modelli». */
export const TEXT = texts<{
  blocked: string;
  newer: string;
  templatesCopied: (n: number) => string;
  templatesThere: (n: number) => string;
  templatesFailed: (n: number) => string;
  stay: string;
  pdfsCopied: (n: number) => string;
  pdfsThere: (n: number) => string;
  archived: (n: number) => string;
  pdfsFailed: (n: number) => string;
}>({
  it: {
    blocked: 'La cartella va controllata: per ora non si può scrivere.',
    newer: 'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    templatesCopied: (n) =>
      n === 0
        ? 'Nessun modello copiato.'
        : n === 1
          ? 'Robin ha copiato un modello in Modelli.'
          : `Robin ha copiato ${String(n)} modelli in Modelli.`,
    templatesThere: (n) =>
      n === 1
        ? 'Un modello c’era già: non è stato copiato.'
        : `${String(n)} modelli c’erano già: non sono stati copiati.`,
    templatesFailed: (n) =>
      n === 1
        ? 'Un file non si è potuto copiare (non è un file Word, non si legge o è troppo grande).'
        : `${String(n)} file non si sono potuti copiare (non sono file Word, non si leggono o sono troppo grandi).`,
    stay: 'I file scelti restano dove sono.',
    pdfsCopied: (n) =>
      n === 0
        ? 'Nessun PDF copiato.'
        : n === 1
          ? 'Robin ha copiato un PDF in Da_smistare.'
          : `Robin ha copiato ${String(n)} PDF in Da_smistare.`,
    pdfsThere: (n) =>
      n === 1
        ? 'Un PDF c’era già o Robin lo conosce già: non è stato copiato.'
        : `${String(n)} PDF c’erano già o Robin li conosce già: non sono stati copiati.`,
    archived: (n) =>
      n === 1
        ? 'Un file finisce con _archivio: lasciato fuori.'
        : `${String(n)} file finiscono con _archivio: lasciati fuori.`,
    pdfsFailed: (n) =>
      n === 1
        ? 'Un file non si è potuto copiare (non è un PDF, non si legge o è troppo grande).'
        : `${String(n)} file non si sono potuti copiare (non sono PDF, non si leggono o sono troppo grandi).`,
  },
  en: {
    blocked: 'The folder needs checking: nothing can be written for now.',
    newer: 'Some data are from a newer version of Robin: update Robin.',
    templatesCopied: (n) =>
      n === 0
        ? 'No template copied.'
        : n === 1
          ? 'Robin copied one template into Modelli.'
          : `Robin copied ${String(n)} templates into Modelli.`,
    templatesThere: (n) =>
      n === 1
        ? 'One template was already there: it was not copied.'
        : `${String(n)} templates were already there: they were not copied.`,
    templatesFailed: (n) =>
      n === 1
        ? 'One file could not be copied (it is not a Word file, cannot be read or is too big).'
        : `${String(n)} files could not be copied (they are not Word files, cannot be read or are too big).`,
    stay: 'The files you chose stay where they are.',
    pdfsCopied: (n) =>
      n === 0
        ? 'No PDF copied.'
        : n === 1
          ? 'Robin copied one PDF into Da_smistare.'
          : `Robin copied ${String(n)} PDFs into Da_smistare.`,
    pdfsThere: (n) =>
      n === 1
        ? 'One PDF was already there or Robin already knows it: it was not copied.'
        : `${String(n)} PDFs were already there or Robin already knows them: they were not copied.`,
    archived: (n) =>
      n === 1
        ? 'One file ends in _archivio: left out.'
        : `${String(n)} files end in _archivio: left out.`,
    pdfsFailed: (n) =>
      n === 1
        ? 'One file could not be copied (it is not a PDF, cannot be read or is too big).'
        : `${String(n)} files could not be copied (they are not PDFs, cannot be read or are too big).`,
  },
});
