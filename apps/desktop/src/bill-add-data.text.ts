import { texts } from './i18n';
import { list } from './view-util';

/** The texts of bill-add-data.ts: «Aggiungi bolletta», «Collega il PDF», «Segna pagata». */
export const TEXT = texts<{
  blocked: string;
  taken: string;
  notCopied: string;
  linkNotThere: string;
  notThere: string;
  /** A bill of the same type and period, as the warning names it; `months` already in words. */
  sameName: (supplier: string, number: string | undefined, months: string) => string;
  samePeriod: (names: readonly string[]) => string;
  noApartment: string;
  added: (withPdf: boolean) => string;
  /** Where a bill just added counts: outside every period, or in closed ones (plan 88). */
  where: (outside: boolean, closed: readonly string[]) => string;
  possibleDuplicate: string;
  gone: string;
  hasPdf: string;
  changed: string;
  linked: string;
  paid: string;
  paidRefused: Record<'unknown-bill' | 'already-paid' | 'future-date', string>;
}>({
  it: {
    blocked: 'La cartella va controllata: per ora non si può scrivere.',
    taken: 'Questo PDF è già di un’altra bolletta.',
    notCopied:
      'Robin non ha potuto copiare il PDF nella cartella Bollette dell’appartamento: niente è stato salvato. Riprova tra poco.',
    linkNotThere:
      'Robin non ha potuto copiare il PDF: la bolletta risulta collegata a un PDF che non è nella cartella Bollette dell’appartamento. Annulla il collegamento da Cronologia e riprova.',
    notThere:
      'Robin non ha potuto copiare il PDF né togliere la bolletta: la bolletta è salvata ma il suo PDF non è nella cartella Bollette dell’appartamento. Annullala da Cronologia e riprova.',
    sameName: (supplier, number, months) =>
      `${number === undefined ? supplier : `${supplier} · N. ${number}`} (${months})`,
    samePeriod: (names) =>
      names.length === 1
        ? `Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo: ${names.join('')}.`
        : `Attenzione: ci sono già ${String(names.length)} bollette dello stesso tipo e dello stesso periodo: ${names.join('; ')}.`,
    noApartment: 'Questo appartamento non è nel gruppo.',
    added: (withPdf) => (withPdf ? 'Bolletta aggiunta con il suo PDF.' : 'Bolletta aggiunta.'),
    where: (outside, closed) =>
      outside
        ? 'Attenzione: è fuori da ogni annualità registrata: la trovi nello Storico.'
        : closed.length === 1
          ? `Il conguaglio ${closed.join('')} è chiuso: la bolletta conta nel conguaglio supplementare.`
          : closed.length > 1
            ? `I conguagli ${closed.join(' e ')} sono chiusi: la bolletta conta nei loro conguagli supplementari.`
            : '',
    possibleDuplicate:
      'C’è già una bolletta con lo stesso fornitore, numero, periodo e importo: non l’ho aggiunta. Se è la stessa bolletta senza PDF, usa «Collega il PDF» nella sua riga.',
    gone: 'Questa bolletta non c’è più.',
    hasPdf: 'Questa bolletta ha già il suo PDF.',
    changed: 'I dati sono cambiati: riprova.',
    linked: 'PDF collegato alla bolletta.',
    paid: 'Bolletta segnata pagata a mano. Si annulla da Cronologia.',
    paidRefused: {
      'unknown-bill': 'Questa bolletta non c’è più.',
      'already-paid': 'Questa bolletta risulta già pagata.',
      'future-date': 'La data non può essere dopo oggi.',
    },
  },
  en: {
    blocked: 'The folder needs checking: nothing can be written for now.',
    taken: 'This PDF already belongs to another bill.',
    notCopied:
      'Robin could not copy the PDF into the apartment’s Bollette folder: nothing was saved. Try again in a moment.',
    linkNotThere:
      'Robin could not copy the PDF: the bill is linked to a PDF that is not in the apartment’s Bollette folder. Undo the link from History and try again.',
    notThere:
      'Robin could neither copy the PDF nor remove the bill: the bill is saved but its PDF is not in the apartment’s Bollette folder. Undo it from History and try again.',
    sameName: (supplier, number, months) =>
      `${number === undefined ? supplier : `${supplier} · No. ${number}`} (${months})`,
    samePeriod: (names) =>
      names.length === 1
        ? `Note: there is already a bill of the same type and the same period: ${names.join('')}.`
        : `Note: there are already ${String(names.length)} bills of the same type and the same period: ${names.join('; ')}.`,
    noApartment: 'This apartment is not in the group.',
    added: (withPdf) => (withPdf ? 'Bill added with its PDF.' : 'Bill added.'),
    where: (outside, closed) =>
      outside
        ? 'Note: it is outside every recorded lease year: you will find it in Past periods.'
        : closed.length === 1
          ? `The settlement ${closed.join('')} is closed: the bill counts in the supplementary settlement.`
          : closed.length > 1
            ? `The settlements ${list(closed)} are closed: the bill counts in their supplementary settlements.`
            : '',
    possibleDuplicate:
      'There is already a bill with the same supplier, number, period and amount: it was not added. If it is the same bill without a PDF, use «Link the PDF» in its row.',
    gone: 'This bill is no longer there.',
    hasPdf: 'This bill already has its PDF.',
    changed: 'The data have changed: try again.',
    linked: 'PDF linked to the bill.',
    paid: 'Bill marked as paid by hand. It can be undone from History.',
    paidRefused: {
      'unknown-bill': 'This bill is no longer there.',
      'already-paid': 'This bill is already paid.',
      'future-date': 'The date cannot be after today.',
    },
  },
});
