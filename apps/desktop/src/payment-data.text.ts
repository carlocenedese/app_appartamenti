import { texts } from './i18n';

/** The refusals of the core said on screen; the others are `again`. */
type RefusedKey =
  | 'inconsistent-store'
  | 'unknown-apartment'
  | 'unknown-tenant'
  | 'unknown-payment'
  | 'no-presence'
  | 'future-date'
  | 'already-recorded'
  | 'unchanged'
  | 'sum-mismatch'
  | 'closed-period'
  | 'has-refund'
  | 'has-other-parts';

const changed = 'I dati sono cambiati: apri di nuovo la pagina e riprova.';
const changedEn = 'The data has changed: open the page again and try again.';

/** The texts of payment-data.ts: the outcome of a rent payment written or corrected. */
export const TEXT = texts<{
  refused: Record<RefusedKey, string>;
  again: string;
  done: {
    deposit: string;
    payment: string;
    corrected: string;
    detached: string;
    removed: string;
  };
  depositRecorded: (name: string | undefined) => string;
}>({
  it: {
    refused: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'unknown-apartment': changed,
      'unknown-tenant': changed,
      'unknown-payment': changed,
      'no-presence': 'Questo inquilino non ha una presenza nell’appartamento.',
      'future-date': 'La data non può essere dopo oggi.',
      'already-recorded': 'Questo pagamento è già registrato, uguale in tutto.',
      unchanged: 'Non è cambiato niente: scegli un altro inquilino o un altro mese.',
      'sum-mismatch': changed,
      'closed-period':
        'Uno dei mesi è in un conguaglio chiuso: riapri il periodo prima di cambiare questo pagamento.',
      'has-refund':
        'In quel mese c’è un rimborso di affitto che resterebbe senza il suo pagamento: annulla prima il rimborso.',
      'has-other-parts':
        'Lo stesso bonifico paga anche una caparra, un conguaglio o altro: non si può staccare da qui.',
    },
    again: 'Non è stato possibile salvare. Riprova tra poco.',
    done: {
      deposit: 'Caparra registrata. Si annulla da Cronologia.',
      payment: 'Pagamento registrato. Si annulla da Cronologia.',
      corrected: 'Pagamento corretto. Si annulla da Cronologia.',
      detached: 'Il movimento torna in Da rivedere. Si annulla da Cronologia.',
      removed: 'Pagamento tolto. Si annulla da Cronologia.',
    },
    depositRecorded: (name) => `La caparra di ${name ?? 'questo inquilino'} è già registrata.`,
  },
  en: {
    refused: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'unknown-apartment': changedEn,
      'unknown-tenant': changedEn,
      'unknown-payment': changedEn,
      'no-presence': 'This tenant has no stay in the apartment.',
      'future-date': 'The date cannot be after today.',
      'already-recorded': 'This payment is already recorded, the same in every detail.',
      unchanged: 'Nothing has changed: choose another tenant or another month.',
      'sum-mismatch': changedEn,
      'closed-period':
        'One of the months is in a closed settlement: reopen the period before changing this payment.',
      'has-refund':
        'In that month there is a rent refund that would be left without its payment: undo the refund first.',
      'has-other-parts':
        'The same bank transfer also pays a deposit, a settlement or something else: it cannot be detached from here.',
    },
    again: 'The change could not be saved. Try again in a moment.',
    done: {
      deposit: 'Deposit recorded. It can be undone from History.',
      payment: 'Payment recorded. It can be undone from History.',
      corrected: 'Payment corrected. It can be undone from History.',
      detached: 'The transaction goes back to To review. It can be undone from History.',
      removed: 'Payment removed. It can be undone from History.',
    },
    depositRecorded: (name) =>
      name === undefined
        ? 'The deposit of this tenant is already recorded.'
        : `The deposit of ${name} is already recorded.`,
  },
});
