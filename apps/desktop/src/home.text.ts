import type { Level } from './home-model';
import { texts } from './i18n';

const IT_COUNTS = ['Una', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Otto', 'Nove'];
const EN_COUNTS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const word = (words: readonly string[], n: number): string => words[n - 1] ?? String(n);

type Reason = 'unreachable' | 'inconsistent' | 'unreadable' | 'failed';

/** The texts of home.ts; `levels`, `failure` and `cashHint` are also on other pages. */
export const TEXT = texts<{
  greeting: (hour: number, name: string) => string;
  summary: (total: number, late: number) => string;
  levels: Record<Level, string>;
  loading: string;
  errors: Record<Reason, readonly [string, string]>;
  retry: string;
  lastLoaded: (time: string) => string;
  movedFolder: string;
  otherFolder: string;
  todoTitle: string;
  nothingToDo: string;
  more: (n: number) => string;
  apartments: string;
  rentsHint: string;
  noApartments: string;
  goToApartments: string;
  cash: string;
  cashHint: string;
  review: (n: number) => string;
  firstBills: string;
  importOther: string;
  importFor: (name: string) => string;
  firstBillsText: string;
}>({
  it: {
    greeting: (hour, name) => {
      const hello = hour < 13 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera';
      return name === '' ? `${hello}.` : `${hello}, ${name}.`;
    },
    summary: (total, late) => {
      if (total === 0) return 'Niente da fare: è tutto a posto.';
      const things = `${word(IT_COUNTS, total)} ${total === 1 ? 'cosa' : 'cose'} da fare.`;
      if (late === 0) return things;
      if (total === 1) return `${things} È in ritardo.`;
      return `${things} ${late === 1 ? 'Una è' : `${word(IT_COUNTS, late)} sono`} in ritardo.`;
    },
    levels: { ok: 'in regola', todo: 'da fare', late: 'in ritardo' },
    loading: 'Caricamento dei dati…',
    errors: {
      unreachable: [
        'Non trovo la cartella di Robin',
        'Robin adesso non raggiunge la cartella del gruppo. Controlla che Dropbox sia acceso e che ' +
          'la cartella sia sincronizzata su questo computer.',
      ],
      inconsistent: [
        'La cartella va riparata',
        "Nella cartella c'è un'operazione rimasta a metà: finché non è riparata Robin non mostra i dati.",
      ],
      unreadable: [
        'Alcuni dati non si leggono',
        'Aspetta che Dropbox finisca di sincronizzare, poi riprova. Se i dati vengono da una versione ' +
          'più nuova di Robin, aggiorna Robin.',
      ],
      failed: [
        'Qualcosa non ha funzionato',
        'Robin non è riuscito a preparare la pagina. Riprova; se succede ancora, aggiorna Robin.',
      ],
    },
    retry: 'Riprova',
    lastLoaded: (time) => `Ultimo aggiornamento riuscito: ${time}.`,
    movedFolder: 'Cerca la cartella spostata',
    otherFolder: "Scegli un'altra cartella",
    todoTitle: 'Cose da fare',
    nothingToDo: 'Niente da fare per ora.',
    more: (n) =>
      (n === 1 ? "C'è un'altra cosa da fare" : `Ci sono altre ${String(n)} cose da fare`) +
      ': le trovi in «Da rivedere», in «Scadenze e pagamenti» e nelle schede degli appartamenti.',
    apartments: 'Appartamenti',
    rentsHint: 'Ogni mese fino a oggi pagato per intero.',
    noApartments: 'Non ci sono ancora appartamenti. ',
    goToApartments: 'Vai agli appartamenti',
    cash: 'Saldo di cassa ',
    cashHint: 'Entrate meno uscite riconciliate del conto, da sempre',
    review: (n) => `Rivedi (${String(n)})`,
    firstBills: 'Le bollette dell’anno in corso',
    importOther: 'Importa da un’altra cartella',
    importFor: (name) => `Importa per ${name}`,
    firstBillsText:
      'Se le bollette dell’anno in corso sono in un’altra cartella, scegli i PDF: Robin ne mette una copia nella cartella Da_smistare dell’appartamento e le legge. I file scelti restano dove sono e Robin non ricorda la cartella.',
  },
  en: {
    greeting: (hour, name) => {
      const hello = hour < 13 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
      return name === '' ? `${hello}.` : `${hello}, ${name}.`;
    },
    summary: (total, late) => {
      if (total === 0) return 'Nothing to do: all in order.';
      const things = `${word(EN_COUNTS, total)} ${total === 1 ? 'thing' : 'things'} to do.`;
      if (late === 0) return things;
      if (total === 1) return `${things} It is late.`;
      return `${things} ${late === 1 ? 'One is' : `${word(EN_COUNTS, late)} are`} late.`;
    },
    levels: { ok: 'up to date', todo: 'to do', late: 'late' },
    loading: 'Loading the data…',
    errors: {
      unreachable: [
        'Robin cannot find its folder',
        'Robin cannot reach the group folder now. Check that Dropbox is running and that the ' +
          'folder is synchronised on this computer.',
      ],
      inconsistent: [
        'The folder needs repairing',
        'An operation in the folder was left half done: until it is repaired Robin does not show the data.',
      ],
      unreadable: [
        'Some data cannot be read',
        'Wait for Dropbox to finish synchronising, then try again. If the data come from a newer ' +
          'version of Robin, update Robin.',
      ],
      failed: [
        'Something did not work',
        'Robin could not prepare the page. Try again; if it happens again, update Robin.',
      ],
    },
    retry: 'Try again',
    lastLoaded: (time) => `Last successful update: ${time}.`,
    movedFolder: 'Find the moved folder',
    otherFolder: 'Choose another folder',
    todoTitle: 'To do',
    nothingToDo: 'Nothing to do for now.',
    more: (n) =>
      n === 1
        ? 'There is one more thing to do: you will find it in «To review», in «Due dates and payments» and in the cards of the apartments.'
        : `There are ${String(n)} more things to do: you will find them in «To review», in «Due dates and payments» and in the cards of the apartments.`,
    apartments: 'Apartments',
    rentsHint: 'Every month up to today paid in full.',
    noApartments: 'There are no apartments yet. ',
    goToApartments: 'Go to apartments',
    cash: 'Cash balance ',
    cashHint: 'Income minus reconciled outgoings of the account, since the start',
    review: (n) => `Review (${String(n)})`,
    firstBills: "This year's bills",
    importOther: 'Import from another folder',
    importFor: (name) => `Import for ${name}`,
    firstBillsText:
      'If this year’s bills are in another folder, choose the PDFs: Robin puts a copy in the Da_smistare folder of the apartment and reads them. The files you choose stay where they are and Robin does not remember the folder.',
  },
});
