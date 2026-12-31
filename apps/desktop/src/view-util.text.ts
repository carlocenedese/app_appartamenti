import { MONTH_NAMES } from '@bollette/core';
import type { ClosingUndoError } from '@bollette/core';
import { texts } from './i18n';

type UndoRefusal = ClosingUndoError['reason'];

/**
 * The words of the formats (plan 106, answer 1): amounts and dates are written the same in both
 * languages, only the names of months and days and the joining of a list change. Then the words of
 * a failed save and of a closed period (R594).
 */
export const TEXT = texts<{
  months: readonly string[];
  and: string;
  dateLocale: string;
  /**
   * A change refused by closed periods: `labels` (one or more, in order), `apartment` when the
   * screen does not say it already, `settlement` for the settlement of a contract.
   */
  closed: (labels: readonly string[], apartment: string | undefined, settlement: boolean) => string;
  /** A refused undo of a closing or a reopening of `label`. */
  undoRefused: (reason: UndoRefusal, label: string) => string;
  stale: string;
  notSaved: string;
  /** A save refused because the folder is read-only until `raise` of the banner is pressed. */
  readOnly: (raise: string) => string;
}>({
  it: {
    months: MONTH_NAMES as readonly string[],
    and: 'e',
    dateLocale: 'it-IT',
    closed: (labels, apartment, settlement) => {
      const reopen = 'con «Riapri il conguaglio» nella scheda Conguaglio.';
      const of = apartment === undefined ? '' : ` di ${apartment}`;
      const last = labels.at(-1) ?? '';
      if (settlement) {
        return `Il conguaglio ${labels[0] ?? ''}${of} è chiuso: con periodi chiusi il conguaglio del contratto resta quello con cui sono stati chiusi.`;
      }
      return labels.length > 1
        ? `I conguagli ${labels.slice(0, -1).join(', ')} e ${last}${of} sono chiusi: per questa modifica riaprili ${reopen}`
        : `Il conguaglio ${last}${of} è chiuso: per questa modifica riaprilo ${reopen}`;
    },
    undoRefused: (reason, label) =>
      reason === 'closing-unknown'
        ? `Il conguaglio ${label} ora non si calcola: correggi prima i dati del periodo.`
        : reason === 'deposit-marked'
          ? 'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.'
          : reason === 'reopen-changed'
            ? `Il conguaglio ${label} è cambiato dopo la riapertura: chiudilo di nuovo con «Chiudi il conguaglio» nella scheda Conguaglio.`
            : `Il conguaglio ${label} è cambiato dopo la chiusura: riaprilo con «Riapri il conguaglio» nella scheda Conguaglio.`,
    stale: "Un'altra persona ha cambiato questa utenza. Ricarica e riprova.",
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    readOnly: (raise) =>
      `La cartella è in sola lettura: premi «${raise}» nell’avviso in alto, poi riprova.`,
  },
  en: {
    months: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    and: 'and',
    dateLocale: 'en-GB',
    closed: (labels, apartment, settlement) => {
      const reopen = 'with «Reopen the settlement» in the Settlement tab.';
      const of = apartment === undefined ? '' : ` of ${apartment}`;
      const last = labels.at(-1) ?? '';
      if (settlement) {
        return `The ${labels[0] ?? ''} settlement${of} is closed: with closed periods, the settlement of the contract stays the one they were closed with.`;
      }
      return labels.length > 1
        ? `The ${labels.slice(0, -1).join(', ')} and ${last} settlements${of} are closed: to make this change, reopen them ${reopen}`
        : `The ${last} settlement${of} is closed: to make this change, reopen it ${reopen}`;
    },
    undoRefused: (reason, label) =>
      reason === 'closing-unknown'
        ? `The ${label} settlement cannot be calculated now: correct the data of the period first.`
        : reason === 'deposit-marked'
          ? 'The deposit already marked the settlement at the closing: in History, first undo the closing and what came after it, then the return.'
          : reason === 'reopen-changed'
            ? `The ${label} settlement changed after it was reopened: close it again with «Close the settlement» in the Settlement tab.`
            : `The ${label} settlement changed after it was closed: reopen it with «Reopen the settlement» in the Settlement tab.`,
    stale: 'Someone else changed this utility. Reload and try again.',
    notSaved: 'The change could not be saved. Try again in a moment.',
    readOnly: (raise) =>
      `The folder is read-only: press «${raise}» in the notice at the top, then try again.`,
  },
});
