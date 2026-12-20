import { texts } from './i18n';

/**
 * The texts of closed-note.ts. A line is the text before its link and the link: `[before, link]`,
 * then a full stop.
 */
export const TEXT = texts({
  it: {
    shown: ['Periodo chiuso: per cambiarlo riaprilo dal ', 'Conguaglio'] as readonly [
      string,
      string,
    ],
    closed: (label: string, apartment?: string): readonly [string, string] => [
      `Il conguaglio ${label}${apartment === undefined ? '' : ` di ${apartment}`} è chiuso: per cambiare quello che contava riaprilo dal `,
      `Conguaglio ${label}`,
    ],
  },
  en: {
    shown: ['Closed period: to change it, reopen it from ', 'Settlement'],
    closed: (label: string, apartment?: string): readonly [string, string] => [
      `The ${label} settlement${apartment === undefined ? '' : ` of ${apartment}`} is closed: to change what counted, reopen it from `,
      `Settlement ${label}`,
    ],
  },
});
