import { texts } from './i18n';
import { list } from './view-util';

/** The texts of inbox.ts: the message after Robin read the Da_smistare folders. */
export const TEXT = texts<{
  /** A bill or a notice Robin registered by itself, as the message names it. */
  tari: string;
  bill: (supplier: string, from: string, to: string) => string;
  /** `n` registered, `stayed` of them with their PDF left in Da_smistare. */
  registered: (n: number, stayed: number) => string;
  emptyFiles: (paths: readonly string[]) => string;
  /** Each as `what (apartment)`. */
  samePeriod: (items: readonly string[]) => string;
  item: (what: string, apartment: string) => string;
  stopped: string;
}>({
  it: {
    tari: 'avviso TARI',
    bill: (supplier, from, to) => `bolletta ${supplier} ${from}–${to}`,
    registered: (n, stayed) => {
      const what = n === 1 ? 'una bolletta' : `${String(n)} bollette`;
      const where =
        stayed === 0
          ? n === 1
            ? ' e spostato il PDF'
            : ' e spostato i PDF'
          : stayed === n
            ? n === 1
              ? '; il PDF è rimasto in Da_smistare'
              : '; i PDF sono rimasti in Da_smistare'
            : `; ${String(stayed)} PDF ${stayed === 1 ? 'è rimasto' : 'sono rimasti'} in Da_smistare`;
      return `Robin ha registrato da solo ${what}${where}: le trovi in Cronologia.`;
    },
    emptyFiles: (paths) =>
      `${paths.length === 1 ? 'Togli a mano il file vuoto' : 'Togli a mano i file vuoti'} in ${paths.join(', ')}.`,
    samePeriod: (items) =>
      `Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo per ${items.join(', ')}: controlla in Bollette.`,
    item: (what, apartment) => `${what} (${apartment})`,
    stopped:
      'La lettura delle cartelle Da_smistare si è fermata: la cartella del gruppo va controllata.',
  },
  en: {
    tari: 'TARI notice',
    bill: (supplier, from, to) => `bill ${supplier} ${from}–${to}`,
    registered: (n, stayed) => {
      const what = n === 1 ? 'one bill' : `${String(n)} bills`;
      const where =
        stayed === 0
          ? n === 1
            ? ' and moved its PDF'
            : ' and moved their PDFs'
          : stayed === n
            ? n === 1
              ? '; its PDF stayed in Da_smistare'
              : '; their PDFs stayed in Da_smistare'
            : `; ${String(stayed)} ${stayed === 1 ? 'PDF' : 'PDFs'} stayed in Da_smistare`;
      return `Robin recorded ${what} by itself${where}: you will find ${n === 1 ? 'it' : 'them'} in History.`;
    },
    emptyFiles: (paths) =>
      `${paths.length === 1 ? 'Remove by hand the empty file' : 'Remove by hand the empty files'} in ${list(paths)}.`,
    samePeriod: (items) =>
      `Note: there is already a bill of the same type and the same period for ${list(items)}: check in Bills.`,
    item: (what, apartment) => `${what} (${apartment})`,
    stopped: 'Reading the Da_smistare folders stopped: the group folder needs checking.',
  },
});
