import { texts } from './i18n';
import { list } from './view-util';
import type { LeftWhy } from './inbox';

/** The texts of inbox.ts: the message after Robin read the Da_smistare folders. */
export const TEXT = texts<{
  /** A bill or a notice Robin registered by itself, as the message names it. */
  tari: string;
  bill: (supplier: string, from: string, to: string) => string;
  /**
   * `n` registered, `stayed` of them with their PDF left in Da_smistare, `already` (not in
   * `stayed`) with their PDF left there because the same copy was already in Bollette.
   */
  registered: (n: number, stayed: number, already?: number) => string;
  emptyFiles: (paths: readonly string[]) => string;
  /** After «il PDF è rimasto in Da_smistare»: `n` of the `stayed` are open in another program. */
  busy: (n: number, stayed?: number) => string;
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
    registered: (n, stayed, already = 0) => {
      const what = n === 1 ? 'una bolletta' : `${String(n)} bollette`;
      const there =
        already === 0
          ? ''
          : already === n
            ? n === 1
              ? '; il PDF era già in Bollette'
              : '; i PDF erano già in Bollette'
            : `; ${String(already)} PDF ${already === 1 ? 'era' : 'erano'} già in Bollette`;
      const where =
        already === n
          ? ''
          : stayed === 0
            ? n === 1
              ? ' e spostato il PDF'
              : ' e spostato i PDF'
            : stayed === n
              ? n === 1
                ? '; il PDF è rimasto in Da_smistare'
                : '; i PDF sono rimasti in Da_smistare'
              : `; ${String(stayed)} PDF ${stayed === 1 ? 'è rimasto' : 'sono rimasti'} in Da_smistare`;
      return `Robin ha registrato da solo ${what}${where}${there}: le trovi in Cronologia.`;
    },
    emptyFiles: (paths) =>
      `${paths.length === 1 ? 'Togli a mano il file vuoto' : 'Togli a mano i file vuoti'} in ${list(paths)}.`,
    busy: (n, stayed = n) =>
      n === 1
        ? `${stayed === 1 ? 'Il PDF' : 'Uno'} è aperto in un altro programma: chiudilo e premi «Controlla Da_smistare».`
        : `${String(n)} PDF sono aperti in un altro programma: chiudili e premi «Controlla Da_smistare».`,
    samePeriod: (items) =>
      `Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo per ${list(items)}: controlla in Bollette.`,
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
      'no-reader': () =>
        'Robin non riesce ad avviare il lettore dei PDF: le bollette in Da_smistare restano lì. Chiudi e riapri Robin; se succede ancora, installalo di nuovo.',
      'bad-name': (n) =>
        n === 1
          ? '1 file in Da_smistare ha un nome che Robin non può leggere: rinominalo senza i caratteri : ? * " < > | e senza punto o spazio alla fine.'
          : `${String(n)} file in Da_smistare hanno un nome che Robin non può leggere: rinominali senza i caratteri : ? * " < > | e senza punto o spazio alla fine.`,
      'not-moved': (n) =>
        n === 1
          ? '1 PDF già registrato è rimasto in Da_smistare: Robin non è riuscito a spostarlo.'
          : `${String(n)} PDF già registrati sono rimasti in Da_smistare: Robin non è riuscito a spostarli.`,
      busy: (n) =>
        n === 1
          ? '1 PDF già registrato resta in Da_smistare: è aperto in un altro programma. Chiudilo e premi «Controlla Da_smistare».'
          : `${String(n)} PDF già registrati restano in Da_smistare: sono aperti in un altro programma. Chiudili e premi «Controlla Da_smistare».`,
      occupied: (n) =>
        n === 1
          ? '1 PDF già registrato resta in Da_smistare: al suo posto in Bollette c’è un altro file.'
          : `${String(n)} PDF già registrati restano in Da_smistare: al loro posto in Bollette ci sono altri file.`,
      empty: (n) =>
        n === 1
          ? '1 PDF già registrato resta in Da_smistare: al suo posto in Bollette c’è un file vuoto, da togliere a mano.'
          : `${String(n)} PDF già registrati restano in Da_smistare: al loro posto in Bollette ci sono file vuoti, da togliere a mano.`,
      owners: (n) =>
        n === 1
          ? '1 PDF già registrato resta in Da_smistare: la bolletta è archiviata in una cartella dei proprietari, che Robin non tocca.'
          : `${String(n)} PDF già registrati restano in Da_smistare: le bollette sono archiviate in una cartella dei proprietari, che Robin non tocca.`,
      'no-place': (n) =>
        n === 1
          ? '1 PDF già registrato resta in Da_smistare: la registrazione non dice dove archiviarlo, va spostato a mano.'
          : `${String(n)} PDF già registrati restano in Da_smistare: la registrazione non dice dove archiviarli, vanno spostati a mano.`,
      'read-only': (n) =>
        n === 1
          ? '1 PDF già registrato resta in Da_smistare: la cartella del gruppo è in sola lettura.'
          : `${String(n)} PDF già registrati restano in Da_smistare: la cartella del gruppo è in sola lettura.`,
      later: (n) =>
        n === 1
          ? '1 PDF già registrato: Robin lo sposta nel Cestino alla prossima lettura, dopo 10 minuti.'
          : `${String(n)} PDF già registrati: Robin li sposta nel Cestino alla prossima lettura, dopo 10 minuti.`,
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
      folder: (n) =>
        n === 1
          ? '1 cartella è in Da_smistare: Robin non legge i file che contiene.'
          : `${String(n)} cartelle sono in Da_smistare: Robin non legge i file che contengono.`,
    },
    names: (files) => `${list(files)}.`,
  },
  en: {
    tari: 'TARI notice',
    bill: (supplier, from, to) => `${supplier} bill ${from}–${to}`,
    registered: (n, stayed, already = 0) => {
      const what = n === 1 ? 'one bill' : `${String(n)} bills`;
      const there =
        already === 0
          ? ''
          : already === n
            ? n === 1
              ? '; its PDF was already in Bollette'
              : '; their PDFs were already in Bollette'
            : `; ${String(already)} ${already === 1 ? 'PDF was' : 'PDFs were'} already in Bollette`;
      const where =
        already === n
          ? ''
          : stayed === 0
            ? n === 1
              ? ' and moved its PDF'
              : ' and moved their PDFs'
            : stayed === n
              ? n === 1
                ? '; its PDF stayed in Da_smistare'
                : '; their PDFs stayed in Da_smistare'
              : `; ${String(stayed)} ${stayed === 1 ? 'PDF' : 'PDFs'} stayed in Da_smistare`;
      return `Robin recorded ${what} by itself${where}${there}: you will find ${n === 1 ? 'it' : 'them'} in History.`;
    },
    emptyFiles: (paths) =>
      `${paths.length === 1 ? 'Remove the empty file' : 'Remove the empty files'} in ${list(paths)} by hand.`,
    busy: (n, stayed = n) =>
      n === 1
        ? `${stayed === 1 ? 'The PDF' : 'One'} is open in another program: close it and press «Check Da_smistare».`
        : `${String(n)} PDFs are open in another program: close them and press «Check Da_smistare».`,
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
      'no-reader': () =>
        'Robin cannot start the PDF reader: the bills in Da_smistare stay there. Close and reopen Robin; if it happens again, install it again.',
      'bad-name': (n) =>
        n === 1
          ? '1 file in Da_smistare has a name Robin cannot read: rename it without the characters : ? * " < > | and without a dot or a space at the end.'
          : `${String(n)} files in Da_smistare have a name Robin cannot read: rename them without the characters : ? * " < > | and without a dot or a space at the end.`,
      'not-moved': (n) =>
        n === 1
          ? '1 PDF already recorded stayed in Da_smistare: Robin could not move it.'
          : `${String(n)} PDFs already recorded stayed in Da_smistare: Robin could not move them.`,
      busy: (n) =>
        n === 1
          ? '1 PDF already recorded stays in Da_smistare: it is open in another program. Close it and press «Check Da_smistare».'
          : `${String(n)} PDFs already recorded stay in Da_smistare: they are open in another program. Close them and press «Check Da_smistare».`,
      occupied: (n) =>
        n === 1
          ? '1 PDF already recorded stays in Da_smistare: another file is in its place in Bollette.'
          : `${String(n)} PDFs already recorded stay in Da_smistare: other files are in their place in Bollette.`,
      empty: (n) =>
        n === 1
          ? '1 PDF already recorded stays in Da_smistare: an empty file, to remove by hand, is in its place in Bollette.'
          : `${String(n)} PDFs already recorded stay in Da_smistare: empty files, to remove by hand, are in their place in Bollette.`,
      owners: (n) =>
        n === 1
          ? '1 PDF already recorded stays in Da_smistare: the bill is filed in a folder of the owners, which Robin does not touch.'
          : `${String(n)} PDFs already recorded stay in Da_smistare: the bills are filed in a folder of the owners, which Robin does not touch.`,
      'no-place': (n) =>
        n === 1
          ? '1 PDF already recorded stays in Da_smistare: the record does not say where to file it, move it by hand.'
          : `${String(n)} PDFs already recorded stay in Da_smistare: the records do not say where to file them, move them by hand.`,
      'read-only': (n) =>
        n === 1
          ? '1 PDF already recorded stays in Da_smistare: the group folder is read-only.'
          : `${String(n)} PDFs already recorded stay in Da_smistare: the group folder is read-only.`,
      later: (n) =>
        n === 1
          ? '1 PDF already recorded: Robin moves it to the Trash at the next reading, after 10 minutes.'
          : `${String(n)} PDFs already recorded: Robin moves them to the Trash at the next reading, after 10 minutes.`,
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
      folder: (n) =>
        n === 1
          ? '1 folder is in Da_smistare: Robin does not read the files in it.'
          : `${String(n)} folders are in Da_smistare: Robin does not read the files in them.`,
    },
    names: (files) => `${list(files)}.`,
  },
});
