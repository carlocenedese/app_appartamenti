import { texts } from './i18n';

/** The texts of the panel «Aggiornamenti» (updates.ts). */
export const TEXT = texts({
  it: {
    off: 'Controllo degli aggiornamenti disattivato.',
    checking: 'Controllo in corso…',
    none: "è l'ultima versione",
    checkError:
      'Non è stato possibile controllare gli aggiornamenti. Controlla la connessione a internet e riprova più tardi.',
    installing: 'Scaricamento e installazione in corso…',
    installError:
      "Non è stato possibile installare l'aggiornamento. L'app resta com'era: riprova più tardi.",
    restartError: "Aggiornamento installato: chiudi e riapri l'app.",
    saveError: 'Non è stato possibile salvare.',
    atStart: "Controlla all'avvio",
    atStartInfo:
      'Robin cerca una versione nuova a ogni avvio. È la sua unica connessione a internet.',
    robin: 'Robin',
    version: (v: string) => `Robin ${v}`,
    title: 'Aggiornamenti',
    checkNow: 'Controlla ora',
    install: 'Installa e riavvia',
    available: (version: string, current: string) =>
      `È disponibile la versione ${version} (in uso: ${current}).`,
  },
  en: {
    off: 'Update check turned off.',
    checking: 'Checking…',
    none: 'is the latest version',
    checkError:
      'The updates could not be checked. Check the internet connection and try again later.',
    installing: 'Downloading and installing…',
    installError: 'The update could not be installed. The app stays as it was: try again later.',
    restartError: 'Update installed: close and reopen the app.',
    saveError: 'The change could not be saved.',
    atStart: 'Check at start',
    atStartInfo:
      'Robin looks for a new version at every start. It is its only connection to the internet.',
    robin: 'Robin',
    version: (v: string) => `Robin ${v}`,
    title: 'Updates',
    checkNow: 'Check now',
    install: 'Install and restart',
    available: (version: string, current: string) =>
      `Version ${version} is available (in use: ${current}).`,
  },
});
