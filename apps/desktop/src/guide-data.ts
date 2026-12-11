/**
 * The pages of the guide (R528): the files of docs/wiki, bundled with the app and loaded only when
 * the guide is opened. README.md is for whoever writes the guide and is left out.
 */
import type { GuidePage } from './guide';

const files = import.meta.glob<string>('../../../docs/wiki/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
});

let loaded: Promise<GuidePage[]> | undefined;

/** Every page, in the order of their names: the questions (`00-…`) first. */
export function guidePages(): Promise<GuidePage[]> {
  loaded ??= Promise.all(
    Object.entries(files).map(async ([path, load]) => {
      const text = await load();
      return {
        slug: path.replace(/^.*\//, '').replace(/\.md$/, ''),
        title: /^# (.+)$/m.exec(text)?.[1]?.trim() ?? '',
        topic: /<!-- ARGOMENTO: (.+?) -->/.exec(text)?.[1]?.trim() ?? '',
        text,
      };
    }),
  ).then(
    (pages) => pages.sort((a, b) => a.slug.localeCompare(b.slug)),
    (error: unknown) => {
      // Not kept: the next opening of the guide tries again.
      loaded = undefined;
      throw error;
    },
  );
  return loaded;
}
