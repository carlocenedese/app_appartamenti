import { describe, expect, it } from 'vitest';
import { renderGuide } from '../src/guide';
import type { GuidePage } from '../src/guide';
import { guidePages } from '../src/guide-data';
import { outsideSubset } from '../src/guide-markdown';

const pages: GuidePage[] = [
  { slug: '01-primo-avvio', title: 'Primo avvio', topic: 'Primi passi', text: '# Primo avvio\n' },
  {
    slug: '00-domande-frequenti',
    title: 'Domande frequenti',
    topic: '',
    text: '# Domande frequenti\n\n## Dove metto una bolletta?\n\nIn [Bollette](05-bollette.md).\n',
  },
  {
    slug: '05-bollette',
    title: 'Bollette',
    topic: 'Bollette e banca',
    text: '# Bollette\n\nCome si registrano le bollette.\n\n## Aggiungere\n\n1. Premi.\n',
  },
  { slug: '04-conti', title: 'Conti', topic: 'Bollette e banca', text: '# Conti\n' },
];
pages.sort((a, b) => a.slug.localeCompare(b.slug));

describe('renderGuide (R528)', () => {
  it('opens on the questions, then the pages of how things are done', () => {
    const outlet = document.createElement('div');
    renderGuide(outlet, undefined, pages);
    expect(outlet.querySelector('h1')?.textContent).toBe('Guida');
    expect([...outlet.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Domande frequenti',
      'Come si fa',
    ]);
    // Each question closed, its answer inside it.
    const question = outlet.querySelector('details.guide-question');
    expect(question?.hasAttribute('open')).toBe(false);
    expect(question?.getAttribute('name')).toBe('domande');
    expect(question?.querySelector('summary')?.textContent).toBe('Dove metto una bolletta?');
    expect(question?.querySelector('p a')?.getAttribute('href')).toBe('#/guida/05-bollette');
    // «Come si fa» by topic, in the order of the pages.
    expect([...outlet.querySelectorAll('.guide-topic h3')].map((h) => h.textContent)).toEqual([
      'Primi passi',
      'Bollette e banca',
    ]);
    const how = [...outlet.querySelectorAll('.guide-topic:last-child .guide-pages a')];
    expect(how.map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['#/guida/04-conti', 'Conti'],
      ['#/guida/05-bollette', 'BolletteCome si registrano le bollette.'],
    ]);
  });

  it('shows one page under the way back to the guide, and the guide for a page that is not there', () => {
    const outlet = document.createElement('div');
    renderGuide(outlet, '05-bollette', pages);
    expect(outlet.querySelector('.breadcrumbs a')?.getAttribute('href')).toBe('#/guida');
    expect(outlet.querySelector('h1')?.textContent).toBe('Bollette');
    expect(outlet.querySelector('ol li')?.textContent).toBe('Premi.');
    renderGuide(outlet, '99-niente', pages);
    expect(outlet.querySelector('h1')?.textContent).toBe('Guida');
    expect(outlet.querySelector('.muted')?.textContent).toBe(
      'Questa pagina della guida non c’è: ecco l’indice.',
    );
  });
});

describe('the pages of docs/wiki, as the app shows them', () => {
  it('are all there, questions first, with a title each, inside the subset, linking only each other', async () => {
    const all = await guidePages();
    const slugs = all.map((p) => p.slug);
    expect(slugs[0]).toBe('00-domande-frequenti');
    expect(slugs).toEqual([...slugs].sort());
    expect(all.length).toBeGreaterThan(10);
    for (const page of all) {
      expect(page.title, page.slug).not.toBe('');
      expect(outsideSubset(page.text), page.slug).toEqual([]);
      // Every page but the questions has its topic; every page ends with the related ones.
      expect(page.topic !== '', page.slug).toBe(page.slug !== slugs[0]);
      expect(page.text.trimEnd(), page.slug).toMatch(
        /\n## Voci correlate\n\n(- \[[^\]]+\]\(\d\d-[a-z0-9-]+\.md\)\n?)+$/,
      );
      for (const [, target] of page.text.matchAll(/\]\((\d\d-[a-z0-9-]+)\.md\)/g)) {
        expect(slugs, `${page.slug} → ${String(target)}`).toContain(target);
      }
    }
  });
});
