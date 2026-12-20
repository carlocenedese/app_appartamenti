import { texts } from './i18n';

/** The texts of group-folders.ts: why a folder is refused (plan 104). */
export const TEXT = texts({
  it: {
    tooBroad:
      'La cartella scelta è troppo ampia (la cartella principale del disco o la cartella home): ' +
      "l'app avrebbe accesso a tutti i file che contiene. Scegli una cartella dentro, per esempio in Dropbox.",
    notReached:
      'Robin non raggiunge la cartella del gruppo. Controlla che il disco sia collegato e che ' +
      'Dropbox sia acceso e sincronizzato su questo computer, poi riprova.',
    listed: (other: string) => `Questa cartella è già nell'elenco come «${other}»: aprila da lì.`,
    otherGroupMove: (other: string, name: string) =>
      `Questa cartella contiene un altro gruppo («${other}»). Scegli la cartella di «${name}».`,
    otherGroupOpen: (other: string, name: string) =>
      `Nella cartella di «${name}» adesso c'è un altro gruppo («${other}»): usa «Cambia posizione».`,
    noGroupMove: (name: string) =>
      `Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata ${name === '' ? 'del gruppo' : `di «${name}»`}.`,
    reach: (name: string) =>
      `Robin non raggiunge la cartella di «${name}». Controlla che il disco sia collegato e che Dropbox sia acceso, oppure usa «Cambia posizione».`,
  },
  en: {
    tooBroad:
      'The folder chosen is too broad (the main folder of the disk or the home folder): ' +
      'the app would have access to every file in it. Choose a folder inside it, for example in Dropbox.',
    notReached:
      'Robin cannot reach the group folder. Check that the disk is connected and that ' +
      'Dropbox is on and in sync on this computer, then try again.',
    listed: (other: string) =>
      `This folder is already in the list as «${other}»: open it from there.`,
    otherGroupMove: (other: string, name: string) =>
      `This folder holds another group («${other}»). Choose the folder of «${name}».`,
    otherGroupOpen: (other: string, name: string) =>
      `The folder of «${name}» now holds another group («${other}»): use «Change location».`,
    noGroupMove: (name: string) =>
      `This folder does not hold a Robin group. Choose the moved folder ${name === '' ? 'of the group' : `of «${name}»`}.`,
    reach: (name: string) =>
      `Robin cannot reach the folder of «${name}». Check that the disk is connected and that Dropbox is on, or use «Change location».`,
  },
});
