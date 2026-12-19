import { texts } from './i18n';

/** The texts of the «Aspetto» card (theme.ts): the first catalogue of plan 106. */
export const TEXT = texts({
  it: {
    title: 'Aspetto',
    theme: 'Tema',
    themeInfo:
      'Vale solo per questo computer. «Come il computer» segue il tema di macOS o Windows.',
    themes: { light: 'Chiaro', dark: 'Scuro', system: 'Come il computer' },
    textSize: 'Dimensione del testo',
    sizes: { small: 'Piccolo', normal: 'Normale', large: 'Grande', xlarge: 'Molto grande' },
    language: 'Lingua',
    // Each language in its own words, in both tables.
    languages: { it: 'Italiano', en: 'English' },
    notSaved: 'Non è stato possibile salvare la scelta: vale fino alla chiusura di Robin.',
    languageNotSaved: 'Non è stato possibile salvare la lingua. Riprova tra poco.',
  },
  en: {
    title: 'Appearance',
    theme: 'Theme',
    themeInfo:
      'For this computer only. «Same as the computer» follows the theme of macOS or Windows.',
    themes: { light: 'Light', dark: 'Dark', system: 'Same as the computer' },
    textSize: 'Text size',
    sizes: { small: 'Small', normal: 'Normal', large: 'Large', xlarge: 'Very large' },
    language: 'Language',
    languages: { it: 'Italiano', en: 'English' },
    notSaved: 'The choice could not be saved: it applies until Robin is closed.',
    languageNotSaved: 'The language could not be saved. Try again in a moment.',
  },
});
