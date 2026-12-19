/**
 * The language of the screens (plan 106): Italian unless this computer chose English. It is set
 * once, before the views are loaded (main.ts), because their catalogues (`x.text.ts`) and their
 * module constants pick a language as they load; a change saves and reloads the window. The core
 * has no language, and nothing written in the shared folder depends on this one.
 */
export type Language = 'it' | 'en';

let current: Language = 'it';

export const language = (): Language => current;

/** Before any view is imported: a catalogue already loaded keeps the language it was loaded in. */
export function setLanguage(next: Language): void {
  current = next;
}

/**
 * The catalogue of a view in the language in force. `en` has the shape of `it`: a missing key, an
 * extra one or a phrase with other arguments does not compile. A phrase with a number, a name or
 * a plural is a function, whole in each language.
 */
export function texts<T>(tables: { it: T; en: NoInfer<T> }): T {
  return tables[current];
}

/** `?lingua=en` of the development browser, where there is no settings file. */
export function languageOfSearch(search: string): Language {
  return new URLSearchParams(search).get('lingua') === 'en' ? 'en' : 'it';
}

/** The same address query with `next` in it: `?prova` and the rest stay as they are written. */
export function searchWithLanguage(search: string, next: Language): string {
  const pairs = search
    .replace(/^\?/, '')
    .split('&')
    .filter((pair) => pair !== '' && pair.split('=')[0] !== 'lingua');
  if (next !== 'it') pairs.push(`lingua=${next}`);
  return pairs.length === 0 ? '' : `?${pairs.join('&')}`;
}

/**
 * The language this window starts in. The installed app is Italian whatever was saved, until
 * every screen is translated (user1, 20 December 2026: a development build shares its settings
 * file with the installed app). Development builds: the saved choice inside the app, the address
 * in the browser. Settings that do not read mean Italian.
 */
export async function startLanguage(input: {
  dev: boolean;
  tauri: boolean;
  search: string;
  saved: () => Promise<Language | undefined>;
}): Promise<Language> {
  if (!input.dev) return 'it';
  if (!input.tauri) return languageOfSearch(input.search);
  try {
    return (await input.saved()) ?? 'it';
  } catch {
    return 'it';
  }
}

/**
 * «Lingua» of the «Aspetto» card: saved for this computer, then the window is loaded again (same
 * page). In the browser the choice goes in the address, which loads the page again by itself. A
 * save that fails rejects and nothing is reloaded.
 */
export async function changeLanguage(
  next: Language,
  input: {
    tauri: boolean;
    save: (language: Language) => Promise<void>;
    location: { search: string; reload(): void };
  },
): Promise<void> {
  if (input.tauri) {
    await input.save(next);
    input.location.reload();
  } else {
    input.location.search = searchWithLanguage(input.location.search, next);
  }
}
