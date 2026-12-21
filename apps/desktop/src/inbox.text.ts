import { texts } from './i18n';
import { list } from './view-util';
import type { LeftWhy } from './inbox';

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
  /** R610: PDFs already registered, put in the system trash, or filed since their copy was missing. */
  trashed: (n: number) => string;
  filed: (n: number) => string;
  /** R610: `n` files stay in Da_smistare, by why; their names follow. */
  left: Record<LeftWhy, (n: number) => string>;
  names: (files: readonly string[]) => string;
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
    trashed: (n) =>
      n === 1
        ? '1 PDF già registrato, spostato nel Cestino.'
        : `${String(n)} PDF già registrati, spostati nel Cestino.`,
    filed: (n) =>
      n === 1
        ? '1 PDF già registrato, spostato da Da_smistare in Bollette.'
        : `${String(n)} PDF già registrati, spostati da Da_smistare in Bollette.`,
    left: {
      'not-moved': (n) =>
        n === 1
          ? '1 PDF già registrato è rimasto in Da_smistare: Robin non è riuscito a spostarlo.'
          : `${String(n)} PDF già registrati sono rimasti in Da_smistare: Robin non è riuscito a spostarli.`,
      duplicate: (n) =>
        n === 1
          ? '1 PDF in Da_smistare forse è di una bolletta già registrata, ma il file è diverso: controlla in Bollette.'
          : `${String(n)} PDF in Da_smistare forse sono di bollette già registrate, ma i file sono diversi: controlla in Bollette.`,
      unreadable: (n) =>
        n === 1
          ? '1 PDF in Da_smistare non si riesce a leggere.'
          : `${String(n)} PDF in Da_smistare non si riescono a leggere.`,
      excel: (n) =>
        `${n === 1 ? '1 file Excel è' : `${String(n)} file Excel sono`} in Da_smistare, dove Robin legge solo i PDF: un estratto conto si importa in «Movimenti».`,
      other: (n) =>
        n === 1
          ? '1 file in Da_smistare non finisce con «.pdf»: Robin non lo legge.'
          : `${String(n)} file in Da_smistare non finiscono con «.pdf»: Robin non li legge.`,
    },
    names: (files) => `${files.join(', ')}.`,
  },
  en: {
    tari: 'TARI notice',
    bill: (supplier, from, to) => `${supplier} bill ${from}–${to}`,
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
      `${paths.length === 1 ? 'Remove the empty file' : 'Remove the empty files'} in ${list(paths)} by hand.`,
    samePeriod: (items) =>
      `Note: there is already a bill of the same type and the same period for ${list(items)}: check in Bills.`,
    item: (what, apartment) => `${what} (${apartment})`,
    stopped: 'Reading the Da_smistare folders stopped: the group folder needs checking.',
    trashed: (n) =>
      n === 1
        ? '1 PDF already recorded, moved to the Trash.'
        : `${String(n)} PDFs already recorded, moved to the Trash.`,
    filed: (n) =>
      n === 1
        ? '1 PDF already recorded, moved from Da_smistare to Bollette.'
        : `${String(n)} PDFs already recorded, moved from Da_smistare to Bollette.`,
    left: {
      'not-moved': (n) =>
        n === 1
          ? '1 PDF already recorded stayed in Da_smistare: Robin could not move it.'
          : `${String(n)} PDFs already recorded stayed in Da_smistare: Robin could not move them.`,
      duplicate: (n) =>
        n === 1
          ? '1 PDF in Da_smistare may be of a bill already recorded, but the file is different: check in Bills.'
          : `${String(n)} PDFs in Da_smistare may be of bills already recorded, but the files are different: check in Bills.`,
      unreadable: (n) =>
        n === 1
          ? '1 PDF in Da_smistare cannot be read.'
          : `${String(n)} PDFs in Da_smistare cannot be read.`,
      excel: (n) =>
        `${n === 1 ? '1 Excel file is' : `${String(n)} Excel files are`} in Da_smistare, where Robin reads only PDFs: a bank statement is imported in «Transactions».`,
      other: (n) =>
        n === 1
          ? '1 file in Da_smistare does not end in «.pdf»: Robin does not read it.'
          : `${String(n)} files in Da_smistare do not end in «.pdf»: Robin does not read them.`,
    },
    names: (files) => `${list(files)}.`,
  },
});
