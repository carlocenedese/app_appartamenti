import type { ReadOnlyCode } from '@bollette/core';
import { texts } from './i18n';

/**
 * The texts of first-run.ts (Figma 01a–01c). `readOnly`: why a folder is read-only, by its code,
 * the long texts of the first start (R417); the Italian ones are the same as `readOnlyMessage` of
 * the core, which keeps them for the command line (a test compares them).
 */
export const TEXT = texts({
  it: {
    readOnly: {
      'invalid-workspace': 'Questa cartella non contiene un gruppo valido.',
      'newer-format':
        "La cartella è stata scritta da una versione più nuova dell'app: aggiorna l'app per modificarla.",
      'older-format':
        'I dati della cartella sono di una versione precedente: per ora è aperta in sola lettura. ' +
        "Aggiornali con «Aggiorna i dati della cartella»; dopo, le versioni più vecchie dell'app " +
        'la apriranno in sola lettura.',
      'conflict-copies':
        'Dropbox (o iCloud) ha creato delle copie in conflitto: due persone hanno salvato gli stessi ' +
        'dati insieme. Confronta a mano ogni copia con il file originale e, quando la versione giusta ' +
        "è quella del file originale, sposta la copia fuori dalla cartella _app; l'app non sceglie da sola.",
      forked:
        'Due persone hanno modificato gli stessi dati in due posti e il registro ha tutte e due le ' +
        "versioni: nessuna viene scelta in automatico, e per ora l'app apre la cartella in sola " +
        'lettura. Scegli quale tenere con «Scegli la versione»: per tenerla Robin deve sapere chi ' +
        'sei su questo computer.',
      diverged:
        'Alcuni dati non sono come dice il registro: sincronizzazione in corso o incompleta, o un ' +
        'salvataggio interrotto. Aspetta che Dropbox finisca; se il messaggio resta, usa «Ripara».',
      'damaged-journal':
        'Un file del registro è vuoto o rovinato. Aspetta che finisca la sincronizzazione e ' +
        'ricontrolla; se il messaggio resta, ripristina il file, senza cancellarlo, da una versione ' +
        'precedente (per esempio dalla cronologia delle versioni di Dropbox) o da una copia di ' +
        'sicurezza.',
      'unreadable-files':
        'Alcuni file dei dati non si possono usare: sono vuoti o rovinati, di una forma che questa ' +
        'app non conosce, con un nome diverso dal loro id, oppure non si leggono ora (aperti in un ' +
        "altro programma come Excel o l'antivirus, non tenuti da Dropbox su questo computer, senza " +
        'permessi). Chiudi i programmi e ricontrolla; se il file è rovinato, ripristinalo dalla ' +
        'cronologia delle versioni di Dropbox; una copia fatta a mano va spostata fuori da _app.',
      'newer-data':
        "Alcuni dati sono stati scritti da una versione più nuova dell'app: aggiorna l'app per " +
        'modificarli. Fino ad allora la cartella è in sola lettura, anche per gli annullamenti.',
    } as Record<ReadOnlyCode, string>,
    noFolder: 'Scegli la cartella del gruppo.',
    notFound: 'Non trovo la cartella di Robin',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    noPicker: 'Non è stato possibile aprire la scelta della cartella. Riprova tra poco.',
    anotherUser: 'Un altro utente',
    working: (who: string, n: number) => `${who} ${n === 1 ? 'sta' : 'stanno'} lavorando`,
    stepOf: (n: number, of: number, name: string) =>
      `PASSO ${String(n)} DI ${String(of)} · ${name}`,
    opening: 'Apro la cartella…',
    required: (label: string) => `${label} *`,
    noFolderChosen: 'Nessuna cartella scelta',
    otherFolder: "Scegli un'altra cartella",
    tryAgain: 'Riprova',
    findMoved: 'Cerca la cartella spostata',
    openGroup: (name: string) => `Apri «${name}»`,
    yesOpen: 'Sì, aprila',
    isMoved: 'È la cartella spostata?',
    foundMoved: (name: string) => `Ho trovato il gruppo «${name}». È la cartella spostata?`,
    back: 'Indietro',
    readOnlyTitle: 'Sola lettura',
    unreachable: 'Cartella non raggiungibile',
    unreadable: 'Non è stato possibile leggere la cartella. Riprova tra poco.',
    fileNotNow:
      'Un file della cartella non si può leggere ora: aspetta che finisca la sincronizzazione e riprova.',
    groupName: 'Nome del gruppo',
    yourName: 'Il tuo nome',
    yourNameHelp: 'Lo vedono gli altri nel registro delle modifiche.',
    groupFolder: 'Cartella del gruppo',
    choose: 'Scegli',
    change: 'Cambia',
    emptyFolderHelp:
      'Scegli una cartella vuota dentro la cartella condivisa. Robin ci crea solo la sottocartella _app.',
    next: 'Avanti',
    writeGroupName: 'Scrivi il nome del gruppo.',
    writeYourName: 'Scrivi il tuo nome.',
    alreadyGroup:
      'Questa cartella contiene già dei dati di un gruppo. Per entrarci usa «Apri una ' +
      'cartella di Robin»; per crearne uno nuovo scegli una cartella vuota.',
    notCreated:
      'Non è stato possibile creare il gruppo. Se la cartella contiene già un gruppo, usa ' +
      '«Apri una cartella di Robin»; altrimenti riprova con la stessa cartella: il lavoro ' +
      'fatto non si perde.',
    haveFolder: 'Hai già una cartella di Robin? ',
    openIt: 'Aprila',
    createGroup: 'Crea il gruppo',
    firstTime: 'Prima volta con Robin',
    stepGroup: 'GRUPPO E CARTELLA',
    groupIntro:
      'Il gruppo è la cartella dove Robin salva tutto. Chi la condivide con te ne fa parte e vede gli stessi dati.',
    requiredNote: '* Campo obbligatorio',
    folder: 'Cartella',
    openFolder: 'Apri una cartella di Robin',
    openSubtitle: 'Ritrovi appartamenti, inquilini, bollette e storico',
    stepFolder: 'CARTELLA',
    openIntro:
      'Indica la cartella di Robin, anche se è condivisa su Dropbox. Robin la riconosce da sola.',
    updatedBy: (name: string, when: string) => `aggiornato da ${name} il ${when}`,
    foundGroup: (name: string) => `Trovato il gruppo «${name}»`,
    tooBroadTitle: 'Cartella troppo ampia',
    invalidTitle: 'Cartella non valida',
    invalid: 'Questa cartella non contiene un gruppo valido.',
    raise: 'Aggiorna i dati della cartella',
    notRaised: 'Non è stato possibile aggiornare i dati della cartella. Riprova tra poco.',
    repair: 'Ripara',
    notRepaired:
      'Alcuni dati non si possono riparare da soli: il dato sul disco non è uno stato ' +
      'da cui parte il registro. Aspetta che Dropbox finisca la sincronizzazione e ' +
      'ricontrolla; se resta, serve scegliere a mano.',
    chooseVersion: 'Scegli la versione',
    unknownUser:
      'Su questo computer Robin non sa ancora chi sei, e finché la cartella è in sola ' +
      'lettura non te lo può chiedere: la versione la tiene chi usa già Robin con ' +
      'questo gruppo, dal suo computer.',
    recheck: 'Ricontrolla',
    whoAreYou: 'Chi sei?',
    noChanges: 'nessuna modifica',
    lastChange: (when: string) => `ultima modifica ${when}`,
    someoneElse: "Sono un'altra persona",
    alreadyIn: (name: string) => `Sei già nel gruppo come «${name}».`,
    openRobin: 'Apri Robin',
    chooseWho: 'Scegli chi sei.',
    notSavedShort: 'Non è stato possibile salvare. Riprova tra poco.',
    notSavedIn: (name: string) =>
      `Non è stato possibile salvare. Sei già nel gruppo come «${name}»: ` +
      'riprova con «Apri Robin».',
    groupTitle: (name: string) => `Gruppo «${name}»`,
    stepWho: 'CHI SEI',
    whoIntro: "Serve per firmare le modifiche nel registro. Non è un account e non c'è password.",
  },
  en: {
    readOnly: {
      'invalid-workspace': 'This folder does not hold a valid group.',
      'newer-format':
        'The folder was written by a newer version of the app: update the app to change it.',
      'older-format':
        'The data of the folder are from an older version: for now it is open read-only. ' +
        'Upgrade them with «Upgrade the folder data»; afterwards, older versions of the app ' +
        'will open it read-only.',
      'conflict-copies':
        'Dropbox (or iCloud) has created conflicted copies: two people saved the same ' +
        'data at the same time. Compare each copy with the original file by hand and, when the right version ' +
        'is the one of the original file, move the copy out of the _app folder; the app does not choose by itself.',
      forked:
        'Two people changed the same data in two places and the change log has both ' +
        'versions: none is chosen automatically, and for now the app opens the folder ' +
        'read-only. Choose which one to keep with «Choose the version»: to keep it Robin needs to know who ' +
        'you are on this computer.',
      diverged:
        'Some data are not as the change log says: syncing in progress or incomplete, or an ' +
        'interrupted save. Wait for Dropbox to finish; if the message persists, use «Repair».',
      'damaged-journal':
        'A file of the change log is empty or damaged. Wait for the sync to finish and check ' +
        'again; if the message persists, restore the file, without deleting it, from an earlier ' +
        'version (for example from the version history of Dropbox) or from a backup.',
      'unreadable-files':
        'Some data files cannot be used: they are empty or damaged, of a form this ' +
        'app does not know, with a name different from their id, or they cannot be read now (open in ' +
        'another program such as Excel or the antivirus, not kept by Dropbox on this computer, without ' +
        'permissions). Close the programs and check again; if the file is damaged, restore it from the ' +
        'version history of Dropbox; a copy made by hand must be moved out of _app.',
      'newer-data':
        'Some data were written by a newer version of the app: update the app to ' +
        'change them. Until then the folder is read-only, undoing included.',
    },
    noFolder: 'Choose the group folder.',
    notFound: 'Robin cannot find its folder',
    notSaved: 'The change could not be saved. Try again in a moment.',
    noPicker: 'The folder choice could not be opened. Try again in a moment.',
    anotherUser: 'Another user',
    working: (who: string, n: number) => `${who} ${n === 1 ? 'is' : 'are'} working`,
    stepOf: (n: number, of: number, name: string) => `STEP ${String(n)} OF ${String(of)} · ${name}`,
    opening: 'Opening the folder…',
    required: (label: string) => `${label} *`,
    noFolderChosen: 'No folder chosen',
    otherFolder: 'Choose another folder',
    tryAgain: 'Try again',
    findMoved: 'Find the moved folder',
    openGroup: (name: string) => `Open «${name}»`,
    yesOpen: 'Yes, open it',
    isMoved: 'Is it the moved folder?',
    foundMoved: (name: string) => `Robin found the group «${name}». Is it the moved folder?`,
    back: 'Back',
    readOnlyTitle: 'Read-only',
    unreachable: 'Folder cannot be reached',
    unreadable: 'The folder could not be read. Try again in a moment.',
    fileNotNow:
      'A file of the folder cannot be read now: wait for the sync to finish and try again.',
    groupName: 'Group name',
    yourName: 'Your name',
    yourNameHelp: 'The others see it in the change log.',
    groupFolder: 'Group folder',
    choose: 'Choose',
    change: 'Change',
    emptyFolderHelp:
      'Choose an empty folder inside the shared folder. Robin only creates the _app subfolder in it.',
    next: 'Next',
    writeGroupName: 'Write the name of the group.',
    writeYourName: 'Write your name.',
    alreadyGroup:
      'This folder already holds the data of a group. To join it use «Open a ' +
      'Robin folder»; to create a new one choose an empty folder.',
    notCreated:
      'The group could not be created. If the folder already holds a group, use ' +
      '«Open a Robin folder»; otherwise try again with the same folder: the work ' +
      'done is not lost.',
    haveFolder: 'Already have a Robin folder? ',
    openIt: 'Open it',
    createGroup: 'Create the group',
    firstTime: 'First time with Robin',
    stepGroup: 'GROUP AND FOLDER',
    groupIntro:
      'The group is the folder where Robin saves everything. Whoever shares it with you is part of it and sees the same data.',
    requiredNote: '* Required field',
    folder: 'Folder',
    openFolder: 'Open a Robin folder',
    openSubtitle: 'You find apartments, tenants, bills and past periods again',
    stepFolder: 'FOLDER',
    openIntro:
      'Point to the Robin folder, even if it is shared on Dropbox. Robin recognises it by itself.',
    updatedBy: (name: string, when: string) => `updated by ${name} on ${when}`,
    foundGroup: (name: string) => `Group «${name}» found`,
    tooBroadTitle: 'Folder too broad',
    invalidTitle: 'Folder not valid',
    invalid: 'This folder does not hold a valid group.',
    raise: 'Upgrade the folder data',
    notRaised: 'The folder data could not be refreshed. Try again in a moment.',
    repair: 'Repair',
    notRepaired:
      'Some data cannot be repaired by themselves: the data on the disk is not a state ' +
      'the change log starts from. Wait for Dropbox to finish syncing and ' +
      'check again; if it persists, the version must be chosen by hand.',
    chooseVersion: 'Choose the version',
    unknownUser:
      'On this computer Robin does not know yet who you are, and while the folder is ' +
      'read-only it cannot ask you: the version must be chosen by someone who already uses Robin ' +
      'with this group, on their computer.',
    recheck: 'Check again',
    whoAreYou: 'Who are you?',
    noChanges: 'no changes',
    lastChange: (when: string) => `last change ${when}`,
    someoneElse: 'I am someone else',
    alreadyIn: (name: string) => `You are already in the group as «${name}».`,
    openRobin: 'Open Robin',
    chooseWho: 'Choose who you are.',
    notSavedShort: 'The change could not be saved. Try again in a moment.',
    notSavedIn: (name: string) =>
      `The change could not be saved. You are already in the group as «${name}»: ` +
      'try again with «Open Robin».',
    groupTitle: (name: string) => `Group «${name}»`,
    stepWho: 'WHO YOU ARE',
    whoIntro:
      'It is used to sign the changes in the change log. It is not an account and there is no password.',
  },
});
