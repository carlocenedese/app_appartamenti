/**
 * The pages of the guide (R528): the files of docs/wiki, bundled with the app and loaded only when
 * the guide is opened. README.md is for whoever writes the guide and is left out. In English the
 * pages of docs/wiki/en, same file names (plan 106, phase 8); an Italian page without its English
 * one is shown in Italian (R597).
 */
import type { GuidePage } from './guide';
import { language } from './i18n';
import type { Language } from './i18n';

type Files = Record<string, () => Promise<string>>;

const italianFiles: Files = import.meta.glob<string>('../../../docs/wiki/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
});
const englishFiles: Files = import.meta.glob<string>('../../../docs/wiki/en/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
});

const slugOf = (path: string): string => path.replace(/^.*\//, '').replace(/\.md$/, '');

/**
 * The pages in `lang`, in the order of their names: the questions (`00-…`) first. The set is the
 * Italian one; each page in English when it is there, else in Italian, `lang: 'it'`.
 */
export async function pagesOf(
  lang: Language,
  italian: Files,
  english: Files,
): Promise<GuidePage[]> {
  const translated = new Map(Object.entries(english).map(([path, load]) => [slugOf(path), load]));
  const pages = await Promise.all(
    Object.entries(italian).map(async ([path, loadItalian]): Promise<GuidePage> => {
      const slug = slugOf(path);
      const loadEnglish = lang === 'en' ? translated.get(slug) : undefined;
      const text = await (loadEnglish ?? loadItalian)();
      return {
        slug,
        title: /^# (.+)$/m.exec(text)?.[1]?.trim() ?? '',
        topic: /<!-- ARGOMENTO: (.+?) -->/.exec(text)?.[1]?.trim() ?? '',
        text,
        lang: loadEnglish === undefined ? 'it' : 'en',
      };
    }),
  );
  return pages.sort((a, b) => a.slug.localeCompare(b.slug));
}

let loaded: Promise<GuidePage[]> | undefined;

/** Every page in the language of the screens. */
export function guidePages(): Promise<GuidePage[]> {
  loaded ??= pagesOf(language(), italianFiles, englishFiles).catch((error: unknown) => {
    // Not kept: the next opening of the guide tries again.
    loaded = undefined;
    throw error;
  });
  return loaded;
}
