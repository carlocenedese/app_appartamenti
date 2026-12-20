import { texts } from './i18n';

/**
 * The heading of the related pages as the pages of docs/wiki write it: matched in the page, not
 * translated (the English pages come in phase 8 of plan 106).
 */
export const WIKI_RELATED = 'Voci correlate';

/** The texts of the frame of «Guida» (guide.ts); the pages are docs/wiki. */
export const TEXT = texts({
  it: {
    crumbs: 'Percorso',
    guide: 'Guida',
    missing: 'Questa pagina della guida non c’è: ecco l’indice.',
    howTo: 'Come si fa',
    other: 'Altro',
  },
  en: {
    crumbs: 'Breadcrumb',
    guide: 'Guide',
    missing: 'This page of the guide does not exist: here is the index.',
    howTo: 'How to',
    other: 'Other',
  },
});
