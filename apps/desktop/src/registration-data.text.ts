import type { SaveContractResult } from '@bollette/core';
import { texts } from './i18n';

/**
 * A refusal of `saveContract` said on the screen (R594): the words were the core's command line
 * texts (`COMMAND_MESSAGES`) without the ones naming a command or an option, now written here.
 * `unknown-contract` is not a reason of `saveContract`: kept as it was shown before.
 */
export type RegistrationRefusal =
  Extract<SaveContractResult, { status: 'refused' }>['reason'] | 'unknown-contract';

/** The texts of registration-data.ts. */
export const TEXT = texts<{
  again: string;
  refusals: Record<RegistrationRefusal, string>;
  saved: string;
}>({
  it: {
    again: 'Non è stato possibile salvare. Riprova tra poco.',
    refusals: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'invalid-contract': 'Rifiutato: i dati del contratto non sono validi.',
      'unknown-apartment': 'Rifiutato: appartamento sconosciuto.',
      'unknown-tenancy':
        'Rifiutato: una presenza indicata non esiste o è di un altro appartamento.',
      'unknown-deposit':
        'Rifiutato: una caparra indicata non è un pagamento «caparra» di questo appartamento.',
      'rent-outside-contract':
        'Rifiutato: le nuove date lasciano fuori una voce del canone già scritta.',
      'takeover-unlinked': 'Non è stato possibile salvare. Riprova tra poco.',
      'swap-unlinked': 'Non è stato possibile salvare. Riprova tra poco.',
      'period-in-use':
        'Rifiutato: dei recuperi o delle chiusure sono legati a periodi che con questa modifica cambierebbero o non esisterebbero più: spostare prima i recuperi o riaprire il periodo.',
      'unknown-contract': 'Rifiutato: contratto sconosciuto o cancellato.',
    },
    saved: 'Registrazione salvata.',
  },
  en: {
    again: 'The change could not be saved. Try again in a moment.',
    refusals: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'invalid-contract': 'Refused: the contract details are not valid.',
      'unknown-apartment': 'Refused: unknown apartment.',
      'unknown-tenancy': 'Refused: a stay given does not exist or belongs to another apartment.',
      'unknown-deposit': 'Refused: a deposit given is not a «deposit» payment of this apartment.',
      'rent-outside-contract': 'Refused: the new dates leave out a rent item already written.',
      'takeover-unlinked': 'The change could not be saved. Try again in a moment.',
      'swap-unlinked': 'The change could not be saved. Try again in a moment.',
      'period-in-use':
        'Refused: some recoveries or closings belong to periods that this change would alter or remove: move the recoveries first or reopen the period.',
      'unknown-contract': 'Refused: unknown or deleted contract.',
    },
    saved: 'Registration saved.',
  },
});
