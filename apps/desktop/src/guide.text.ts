import { texts } from './i18n';
import type { Language } from './i18n';

/**
 * The heading of the related pages as the pages of docs/wiki write it, in the language of the page
 * (an Italian page in the English guide keeps its own): matched in the page.
 */
export const WIKI_RELATED: Record<Language, string> = {
  it: 'Voci correlate',
  en: 'Related pages',
};

/** The texts of the frame of «Guida» (guide.ts); the pages are docs/wiki. */
export const TEXT = texts({
  it: {
    crumbs: 'Percorso',
    guide: 'Guida',
    missing: 'Questa pagina della guida non c’è: ecco l’indice.',
    howTo: 'Come si fa',
    other: 'Altro',
    // Shown only over an Italian page in another language's guide.
    untranslated: 'Questa pagina non è ancora tradotta',
  },
  en: {
    crumbs: 'Breadcrumb',
    guide: 'Guide',
    missing: 'This page of the guide does not exist: here is the index.',
    howTo: 'How to',
    other: 'Other',
    untranslated: 'This page is not in English yet',
  },
});
