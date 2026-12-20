import { describe, expect, it } from 'vitest';
import { renderGuide } from '../../src/guide';
import type { GuidePage } from '../../src/guide';
import { guidePages, pagesOf } from '../../src/guide-data';

describe('the frame of «Guida» in English', () => {
  const pages: GuidePage[] = [
    { slug: '01-inizio', title: 'Inizio', topic: '', text: '# Inizio\n\nTesto.', lang: 'it' },
    {
      slug: '02-bollette',
      title: 'Bollette',
      topic: 'Bollette',
      text: '# Bollette\n\nTesto.',
      lang: 'it',
    },
  ];
  it('the index and a page', () => {
    const outlet = document.createElement('div');
    renderGuide(outlet, 'nessuna', pages);
    expect(outlet.querySelector('h1')?.textContent).toBe('Guide');
    expect(outlet.querySelector('p.muted')?.textContent).toBe(
      'This page of the guide does not exist: here is the index.',
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('How to');
    expect([...outlet.querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Other',
      'Bollette',
    ]);
    // The Italian pages are marked so; the frame's own words are not.
    expect(outlet.querySelector('h2')?.closest('[lang]')).toBeNull();
    expect(outlet.querySelector('ul.guide-pages li')?.getAttribute('lang')).toBe('it');
    renderGuide(outlet, '02-bollette', pages);
    expect(outlet.querySelector('article.guide')?.getAttribute('lang')).toBe('it');
    expect(outlet.querySelector('[aria-current="page"]')?.getAttribute('lang')).toBe('it');
    expect(outlet.querySelector('nav')?.getAttribute('aria-label')).toBe('Breadcrumb');
    expect(outlet.querySelector('nav a')?.textContent).toBe('Guide');
  });
});

describe('the English guide (R597)', () => {
  const load = (text: string) => (): Promise<string> => Promise.resolve(text);
  const italian = {
    '../../../docs/wiki/00-domande-frequenti.md': load(
      '# Domande frequenti\n\n## Bollette\n\n### Dove?\n\nQui.\n\n## Voci correlate\n\n- [Bollette](05-bollette.md)\n',
    ),
    '../../../docs/wiki/04-conti.md': load(
      '<!-- ARGOMENTO: Bollette e banca -->\n\n# Conti\n\nI conti.\n',
    ),
    '../../../docs/wiki/05-bollette.md': load(
      '<!-- ARGOMENTO: Bollette e banca -->\n\n# Bollette\n\nLe bollette.\n',
    ),
  };
  const english = {
    '../../../docs/wiki/en/00-domande-frequenti.md': load(
      '<!-- FONTE: 0123456789abcdef -->\n\n# Frequently asked questions\n\n## Bills\n\n### Where?\n\nHere.\n\n## Related pages\n\n- [Bills](05-bollette.md)\n',
    ),
    '../../../docs/wiki/en/05-bollette.md': load(
      '<!-- ARGOMENTO: Bills and bank -->\n<!-- FONTE: 0123456789abcdef -->\n\n# Bills\n\nThe bills.\n',
    ),
  };

  it('serves the English page where there is one, the Italian one marked so where not', async () => {
    const pages = await pagesOf('en', italian, english);
    expect(pages.map((p) => [p.slug, p.title, p.topic, p.lang])).toEqual([
      ['00-domande-frequenti', 'Frequently asked questions', '', 'en'],
      ['04-conti', 'Conti', 'Bollette e banca', 'it'],
      ['05-bollette', 'Bills', 'Bills and bank', 'en'],
    ]);
    // In Italian, only the Italian pages.
    expect((await pagesOf('it', italian, english)).map((p) => p.lang)).toEqual(['it', 'it', 'it']);
  });

  it('draws an Italian page under «This page is not in English yet», an English one as it is', async () => {
    const pages = await pagesOf('en', italian, english);
    const outlet = document.createElement('div');
    renderGuide(outlet, '04-conti', pages);
    const [crumbs, note, body] = [...outlet.children];
    expect(crumbs?.tagName).toBe('NAV');
    expect(note?.textContent).toBe('This page is not in English yet');
    expect(note?.closest('[lang]')).toBeNull();
    expect(body?.getAttribute('lang')).toBe('it');
    renderGuide(outlet, '05-bollette', pages);
    expect(outlet.textContent).not.toContain('not in English');
    expect(outlet.querySelector('[lang]')).toBeNull();
    expect(outlet.querySelector('article h1')?.textContent).toBe('Bills');
  });

  it('the index: each page marked by its own language, the English questions split at «Related pages»', async () => {
    const outlet = document.createElement('div');
    renderGuide(outlet, undefined, await pagesOf('en', italian, english));
    const items = [...outlet.querySelectorAll('.guide-pages li')];
    expect(items.map((li) => li.getAttribute('lang'))).toEqual(['it', null]);
    expect([...outlet.querySelectorAll('section.guide > h2')].map((h) => h.textContent)).toEqual([
      'How to',
      'Frequently asked questions',
      'Related pages',
    ]);
    expect(outlet.querySelector('details.guide-group summary')?.textContent).toBe('Bills');
    for (const section of [...outlet.querySelectorAll('section.guide')].slice(1)) {
      expect(section.querySelector('[lang]')).toBeNull();
      expect(section.hasAttribute('lang')).toBe(false);
    }
  });

  it('the pages of docs/wiki: in English each one that is translated', async () => {
    const pages = await guidePages();
    expect(pages[0]?.slug).toBe('00-domande-frequenti');
    expect(pages.some((p) => p.lang === 'en')).toBe(true);
    for (const page of pages) {
      expect(page.text.includes('<!-- FONTE: '), page.slug).toBe(page.lang === 'en');
    }
  });
});
