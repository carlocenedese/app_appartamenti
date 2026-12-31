import type { ReadOnlyCode } from '@bollette/core';
import { texts } from './i18n';

type Reason = { title: string; detail: (n: number, alone: boolean) => string };

/** The texts of folder-status.ts: the banners of screen 21, by the code of the reason (R386). */
export const TEXT = texts({
  it: {
    reasons: {
      'invalid-workspace': {
        title: 'Questa cartella non contiene un gruppo valido.',
        detail: () => 'Manca il file del gruppo o non si legge: Robin non può usarla.',
      },
      'newer-format': {
        title: 'Questa cartella usa un formato più nuovo: Robin la apre in sola lettura.',
        detail: () =>
          "Qualcuno del gruppo ha già aggiornato l'app. Aggiorna anche tu per modificare i dati.",
      },
      'older-format': {
        title:
          'I dati della cartella sono di una versione precedente: per ora sono in sola lettura.',
        detail: (_n, alone) =>
          alone
            ? 'Aggiornali per modificarli; dopo, le versioni più vecchie di Robin li apriranno in sola lettura.'
            : 'Potrai aggiornarli dopo aver sistemato gli altri avvisi.',
      },
      'newer-data': {
        title:
          'Alcuni dati sono di una versione più nuova di Robin: la cartella è in sola lettura.',
        detail: () => 'Aggiorna Robin per modificarli.',
      },
      'unreadable-files': {
        title: 'Alcuni file della cartella non si possono usare.',
        detail: (n) =>
          `${n === 1 ? '1 file' : `${String(n)} file`}. Chiudi i programmi che possono tenere aperti i file (Excel, l'antivirus) e ` +
          'aspetta che Dropbox finisca, poi ricontrolla. Un file rovinato si ripristina dalla ' +
          'cronologia delle versioni di Dropbox; una copia fatta a mano va spostata fuori da _app.',
      },
      'conflict-copies': {
        title: 'Dropbox ha creato delle copie in conflitto.',
        detail: (n) =>
          n === 1
            ? '1 copia in _app: Robin non la usa. Confrontala con il file originale e, se non serve, ' +
              'spostala fuori da _app; Robin non sceglie da solo.'
            : `${String(n)} copie in _app: Robin non le usa. Confrontale con i file originali e sposta ` +
              'fuori da _app quelle che non servono; Robin non sceglie da solo.',
      },
      forked: {
        title: 'Alcuni dati sono stati cambiati su due computer quasi insieme.',
        detail: (n) =>
          `${n === 1 ? '1 dato: scegli la versione da tenere' : `${String(n)} dati: scegli la versione da tenere, uno alla volta`}. ` +
          'Fino ad allora la cartella è in sola lettura.',
      },
      'damaged-journal': {
        title: 'Un file del registro delle modifiche è vuoto o rovinato.',
        detail: () =>
          'Aspetta che finisca la sincronizzazione e ricontrolla. Se resta, ripristinalo, senza ' +
          'cancellarlo, da una versione precedente (per esempio dalla cronologia delle versioni di ' +
          'Dropbox) o da una copia di sicurezza.',
      },
      diverged: {
        title: 'Alcuni dati non sono ancora come dice il registro.',
        detail: () =>
          'Di solito Dropbox sta ancora sincronizzando: aspetta qualche minuto. Se resta, ripara.',
      },
    } as Record<ReadOnlyCode, Reason>,
    labels: {
      'update-app': 'Aggiorna',
      raise: 'Aggiorna i dati',
      repair: 'Ripara',
      choose: 'Scegli la versione',
      recheck: 'Ricontrolla',
    },
    chooseTitle: 'Scegli la versione da tenere',
    loadingVersions: 'Carico le versioni…',
    keep: 'Tieni questa',
    keepOf: (who: string, when: string) => `Tieni questa: la versione di ${who} del ${when}`,
    kept: 'Versione tenuta.',
    notKept:
      'Non è stato possibile tenere questa versione: forse è stata già scelta su un ' +
      'altro computer, o la sincronizzazione non è finita. Usa «Ricontrolla».',
    forkNote:
      'Questo dato è stato cambiato su due computer quasi insieme. Le altre versioni restano ' +
      'nel registro delle modifiche.',
    whoAreYou: 'Per scegliere, Robin deve sapere chi sei: scegli il tuo nome al primo avvio.',
    versionsUnread: 'Non è stato possibile leggere le versioni. Usa «Ricontrolla».',
    showFiles: 'Mostra i file',
    setAside: 'Metti da parte',
    // What follows is said before the click: the first-start card has no toast (STORE-4 review).
    setAsideDetail: (n: number) =>
      n === 1
        ? 'Aspetta che finisca la sincronizzazione e ricontrolla. Se resta, mettilo da parte: ' +
          'Robin lo sposta fuori dal registro senza cancellarlo; poi controlla ' +
          "l'ultima modifica che avevi fatto e, se manca, rifalla."
        : 'Aspetta che finisca la sincronizzazione e ricontrolla. Se restano, mettili da parte: ' +
          'Robin li sposta fuori dal registro senza cancellarli; poi controlla le ultime ' +
          'modifiche che avevi fatto e, se ne manca una, rifalla.',
    setAsideDone: (n: number) =>
      n === 1 ? 'File messo da parte.' : `${String(n)} file messi da parte.`,
    notSetAside: (n: number): string =>
      n === 1
        ? 'Non è stato possibile mettere da parte il file. Riprova tra poco.'
        : 'Non è stato possibile mettere da parte tutti i file. Riprova tra poco.',
    raised: 'Dati della cartella aggiornati.',
    notRaised: 'Non è stato possibile aggiornare i dati della cartella. Riprova tra poco.',
    repaired: 'Cartella riparata.',
    repairRefused:
      'Alcuni dati non si possono riparare da soli: aspetta che Dropbox finisca e ' +
      'riprova; se resta, serve sistemarli a mano.',
    repairFailed:
      'Robin non è riuscito a completare alcune riparazioni: controlla che Dropbox sia ' +
      'acceso e che ci sia spazio sul disco, poi riprova.',
    notRepaired: 'Non è stato possibile riparare la cartella. Riprova tra poco.',
    notAssessed: 'Non riesco a controllare la cartella.',
    maybeOld: 'I dati qui sotto potrebbero non essere aggiornati.',
  },
  en: {
    reasons: {
      'invalid-workspace': {
        title: 'This folder does not hold a valid group.',
        detail: () => 'The group file is missing or cannot be read: Robin cannot use the folder.',
      },
      'newer-format': {
        title: 'This folder uses a newer format: Robin opens it read-only.',
        detail: () =>
          'Someone in the group has already updated the app. Update your copy too to change the data.',
      },
      'older-format': {
        title: 'The data of the folder are from an older version: for now they are read-only.',
        detail: (_n, alone) =>
          alone
            ? 'Upgrade them to change them; afterwards, older versions of Robin will open them read-only.'
            : 'You can upgrade them after fixing the other notices.',
      },
      'newer-data': {
        title: 'Some data are from a newer version of Robin: the folder is read-only.',
        detail: () => 'Update Robin to change them.',
      },
      'unreadable-files': {
        title: 'Some files of the folder cannot be used.',
        detail: (n) =>
          `${n === 1 ? '1 file' : `${String(n)} files`}. Close the programs that may keep the files open (Excel, the antivirus) and ` +
          'wait for Dropbox to finish, then check again. A damaged file is restored from the ' +
          'version history of Dropbox; a copy made by hand must be moved out of _app.',
      },
      'conflict-copies': {
        title: 'Dropbox has created conflicted copies.',
        detail: (n) =>
          n === 1
            ? '1 copy in _app: Robin does not use it. Compare it with the original file and, if it is not needed, ' +
              'move it out of _app; Robin does not choose by itself.'
            : `${String(n)} copies in _app: Robin does not use them. Compare them with the original files and move ` +
              'the ones not needed out of _app; Robin does not choose by itself.',
      },
      forked: {
        title: 'Some data were changed on two computers at almost the same time.',
        detail: (n) =>
          `${n === 1 ? '1 item: choose the version to keep' : `${String(n)} items: choose the version to keep, one at a time`}. ` +
          'Until then the folder is read-only.',
      },
      'damaged-journal': {
        title: 'A file of the change log is empty or damaged.',
        detail: () =>
          'Wait for the sync to finish and check again. If it persists, restore it, without ' +
          'deleting it, from an earlier version (for example from the version history of Dropbox) ' +
          'or from a backup.',
      },
      diverged: {
        title: 'Some data are not yet as the change log says.',
        detail: () =>
          'Usually Dropbox is still syncing: wait a few minutes. If it persists, use «Repair».',
      },
    },
    labels: {
      'update-app': 'Update',
      raise: 'Upgrade the data',
      repair: 'Repair',
      choose: 'Choose the version',
      recheck: 'Check again',
    },
    chooseTitle: 'Choose the version to keep',
    loadingVersions: 'Loading the versions…',
    keep: 'Keep this one',
    keepOf: (who: string, when: string) => `Keep this one: the version of ${who} from ${when}`,
    kept: 'Version kept.',
    notKept:
      'This version could not be kept: maybe it was already chosen on another ' +
      'computer, or syncing has not finished. Use «Check again».',
    forkNote:
      'This item was changed on two computers at almost the same time. The other versions stay ' +
      'in the change log.',
    whoAreYou: 'To choose, Robin needs to know who you are: choose your name at the first start.',
    versionsUnread: 'The versions could not be read. Use «Check again».',
    showFiles: 'Show the files',
    setAside: 'Set aside',
    setAsideDetail: (n: number) =>
      n === 1
        ? 'Wait for the sync to finish and check again. If it persists, set it aside: Robin ' +
          'moves it out of the change log without deleting it; then check the last change you ' +
          'had made and, if it is missing, make it again.'
        : 'Wait for the sync to finish and check again. If they persist, set them aside: Robin ' +
          'moves them out of the change log without deleting them; then check the last changes ' +
          'you had made and, if one is missing, make it again.',
    setAsideDone: (n: number) => (n === 1 ? 'File set aside.' : `${String(n)} files set aside.`),
    notSetAside: (n: number) =>
      n === 1
        ? 'The file could not be set aside. Try again in a moment.'
        : 'Not all the files could be set aside. Try again in a moment.',
    raised: 'Folder data refreshed.',
    notRaised: 'The folder data could not be refreshed. Try again in a moment.',
    repaired: 'Folder repaired.',
    repairRefused:
      'Some data cannot be repaired by themselves: wait for Dropbox to finish and ' +
      'try again; if it persists, they need fixing by hand.',
    repairFailed:
      'Robin could not complete some repairs: check that Dropbox is ' +
      'on and that there is space on the disk, then try again.',
    notRepaired: 'The folder could not be repaired. Try again in a moment.',
    notAssessed: 'Robin cannot check the folder.',
    maybeOld: 'The data below may not be up to date.',
  },
});
