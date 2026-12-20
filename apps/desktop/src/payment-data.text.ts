import type {
  CorrectPaymentResult,
  DetachPaymentResult,
  ManualPaymentResult,
} from '@bollette/core';
import { texts } from './i18n';

/** Why the core refused a payment written by hand. */
export type Refusal = Extract<
  ManualPaymentResult | CorrectPaymentResult | DetachPaymentResult,
  { status: 'refused' }
>['reason'];

/** The texts of payment-data.ts, the rents written by hand. */
export const TEXT = texts<{
  /** The refusals with words of their own; the others say `again`. */
  refused: Partial<Record<Refusal, string>>;
  again: string;
  /** `done`, then that it can be undone from History. */
  undoable: (done: string) => string;
  depositRecorded: string;
  paymentRecorded: string;
  /** `name` absent: the tenant is not found. */
  depositAlready: (name: string | undefined) => string;
  corrected: string;
  backToReview: string;
  removed: string;
}>({
  it: {
    refused: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'unknown-apartment': 'I dati sono cambiati: apri di nuovo la pagina e riprova.',
      'unknown-tenant': 'I dati sono cambiati: apri di nuovo la pagina e riprova.',
      'unknown-payment': 'I dati sono cambiati: apri di nuovo la pagina e riprova.',
      'no-presence': 'Questo inquilino non ha una presenza nell’appartamento.',
      'future-date': 'La data non può essere dopo oggi.',
      'already-recorded': 'Questo pagamento è già registrato, uguale in tutto.',
      unchanged: 'Non è cambiato niente: scegli un altro inquilino o un altro mese.',
      'sum-mismatch': 'I dati sono cambiati: apri di nuovo la pagina e riprova.',
      'closed-period':
        'Uno dei mesi è in un conguaglio chiuso: riapri il periodo prima di cambiare questo pagamento.',
      'has-refund':
        'In quel mese c’è un rimborso di affitto che resterebbe senza il suo pagamento: annulla prima il rimborso.',
      'has-other-parts':
        'Lo stesso bonifico paga anche una caparra, un conguaglio o altro: non si può staccare da qui.',
    },
    again: 'Non è stato possibile salvare. Riprova tra poco.',
    undoable: (done) => `${done} Si annulla da Cronologia.`,
    depositRecorded: 'Caparra registrata.',
    paymentRecorded: 'Pagamento registrato.',
    depositAlready: (name) => `La caparra di ${name ?? 'questo inquilino'} è già registrata.`,
    corrected: 'Pagamento corretto.',
    backToReview: 'Il movimento torna in Da rivedere.',
    removed: 'Pagamento tolto.',
  },
  en: {
    refused: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'unknown-apartment': 'The data have changed: open the page again and try again.',
      'unknown-tenant': 'The data have changed: open the page again and try again.',
      'unknown-payment': 'The data have changed: open the page again and try again.',
      'no-presence': 'This tenant has no stay in the apartment.',
      'future-date': 'The date cannot be after today.',
      'already-recorded': 'This payment is already recorded, the same in everything.',
      unchanged: 'Nothing has changed: choose another tenant or another month.',
      'sum-mismatch': 'The data have changed: open the page again and try again.',
      'closed-period':
        'One of the months is in a closed settlement: reopen the period before changing this payment.',
      'has-refund':
        'In that month there is a rent refund that would be left without its payment: first undo the refund.',
      'has-other-parts':
        'The same bank transfer also pays a deposit, a settlement or something else: it cannot be detached from here.',
    },
    again: 'It could not be saved. Try again in a moment.',
    undoable: (done) => `${done} It can be undone from History.`,
    depositRecorded: 'Deposit recorded.',
    paymentRecorded: 'Payment recorded.',
    depositAlready: (name) => `The deposit of ${name ?? 'this tenant'} is already recorded.`,
    corrected: 'Payment corrected.',
    backToReview: 'The transaction goes back to To review.',
    removed: 'Payment removed.',
  },
});
