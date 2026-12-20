import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  changeLanguage,
  language,
  languageOfSearch,
  searchWithLanguage,
  setLanguage,
  startLanguage,
  texts,
} from '../src/i18n';

afterEach(() => setLanguage('it'));

describe('texts', () => {
  const tables = {
    it: {
      title: 'Bollette',
      count: (n: number) => (n === 1 ? '1 bolletta' : `${String(n)} bollette`),
    },
    en: { title: 'Bills', count: (n: number) => (n === 1 ? '1 bill' : `${String(n)} bills`) },
  };

  it('is Italian until the language is set', () => {
    expect(language()).toBe('it');
    expect(texts(tables).title).toBe('Bollette');
    expect(texts(tables).count(2)).toBe('2 bollette');
  });

  it('gives the English table once the language is English', () => {
    setLanguage('en');
    expect(texts(tables).title).toBe('Bills');
    expect(texts(tables).count(1)).toBe('1 bill');
  });

  it('does not compile when `en` has not the shape of `it` (checked by tsc)', () => {
    // @ts-expect-error a key of `it` is missing in `en`
    texts({ it: { a: 'A', b: 'B' }, en: { a: 'A' } });
    // @ts-expect-error a key that `it` does not have
    texts({ it: { a: 'A' }, en: { a: 'A', c: 'C' } });
    // @ts-expect-error a phrase with other arguments
    texts({ it: { a: (n: number) => String(n) }, en: { a: (s: string) => s } });
    // @ts-expect-error a nested key is missing
    texts({ it: { a: { x: 'X', y: 'Y' } }, en: { a: { x: 'X' } } });
    expect(texts({ it: { a: 'A' }, en: { a: 'B' } }).a).toBe('A');
  });
});

describe('a view loaded after the language is set', () => {
  it('has its module constants in that language', async () => {
    vi.resetModules();
    (await import('../src/i18n')).setLanguage('en');
    expect((await import('../src/theme.text')).TEXT.title).toBe('Appearance');
    expect((await import('../src/view-util')).monthName('2026-11')).toBe('November 2026');
    vi.resetModules();
    expect((await import('../src/theme.text')).TEXT.title).toBe('Aspetto');
    expect((await import('../src/view-util')).monthName('2026-11')).toBe('novembre 2026');
  });
});

describe('the language in the address (development browser)', () => {
  it('reads ?lingua=en, anything else is Italian', () => {
    expect(languageOfSearch('?lingua=en')).toBe('en');
    expect(languageOfSearch('?prova&lingua=en')).toBe('en');
    expect(languageOfSearch('?lingua=fr')).toBe('it');
    expect(languageOfSearch('')).toBe('it');
  });

  it('writes the language leaving the rest of the query as it is written', () => {
    expect(searchWithLanguage('', 'en')).toBe('?lingua=en');
    expect(searchWithLanguage('', 'it')).toBe('');
    expect(searchWithLanguage('?prova', 'it')).toBe('?prova');
    expect(searchWithLanguage('?prova', 'en')).toBe('?prova&lingua=en');
    expect(searchWithLanguage('?prova&lingua=en', 'it')).toBe('?prova');
    expect(searchWithLanguage('?prova&lingua=en', 'en')).toBe('?prova&lingua=en');
    expect(searchWithLanguage('?lingua=en&prova&passo=2', 'it')).toBe('?prova&passo=2');
    expect(searchWithLanguage('?lingua=en', 'it')).toBe('');
  });
});

describe('startLanguage', () => {
  const saved = (value: 'it' | 'en' | undefined) => () => Promise.resolve(value);

  it('the installed app is Italian whatever was saved or is in the address', async () => {
    const input = { dev: false, search: '?lingua=en', saved: saved('en') };
    expect(await startLanguage({ ...input, tauri: true })).toBe('it');
    expect(await startLanguage({ ...input, tauri: false })).toBe('it');
  });

  it('a development build inside the app takes the saved choice, Italian when there is none', async () => {
    const input = { dev: true, tauri: true, search: '' };
    expect(await startLanguage({ ...input, saved: saved('en') })).toBe('en');
    expect(await startLanguage({ ...input, saved: saved(undefined) })).toBe('it');
    // The settings file wins inside the app: the address is of the browser only.
    expect(await startLanguage({ ...input, search: '?lingua=en', saved: saved('it') })).toBe('it');
  });

  it('settings that do not read mean Italian', async () => {
    const failing = () => Promise.reject(new Error('no access'));
    expect(await startLanguage({ dev: true, tauri: true, search: '', saved: failing })).toBe('it');
  });

  it('a development build in the browser takes the address', async () => {
    const input = { dev: true, tauri: false, saved: saved('it') };
    expect(await startLanguage({ ...input, search: '?prova&lingua=en' })).toBe('en');
    expect(await startLanguage({ ...input, search: '?prova' })).toBe('it');
  });
});

describe('changeLanguage', () => {
  const fakeLocation = (search = '') => ({ search, reload: vi.fn() });

  it('inside the app saves, then reloads', async () => {
    const location = fakeLocation();
    const order: string[] = [];
    location.reload.mockImplementation(() => void order.push('reload'));
    await changeLanguage('en', {
      tauri: true,
      save: (l) => Promise.resolve(void order.push(`save ${l}`)),
      location,
    });
    expect(order).toEqual(['save en', 'reload']);
    expect(location.search).toBe('');
  });

  it('a save that fails rejects and does not reload', async () => {
    const location = fakeLocation();
    await expect(
      changeLanguage('en', {
        tauri: true,
        save: () => Promise.reject(new Error('disk')),
        location,
      }),
    ).rejects.toThrow();
    expect(location.reload).not.toHaveBeenCalled();
  });

  it('in the browser puts the language in the address and saves nothing', async () => {
    const location = fakeLocation('?prova');
    const save = vi.fn();
    await changeLanguage('en', { tauri: false, save, location });
    expect(languageOfSearch(location.search)).toBe('en');
    expect(new URLSearchParams(location.search).has('prova')).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
});
