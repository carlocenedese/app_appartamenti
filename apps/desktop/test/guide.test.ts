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
    text: '# Domande frequenti\n\n## Bollette\n\n### Dove metto una bolletta?\n\nIn [Bollette](05-bollette.md).\n\n## Aggiornamenti\n\n### Come aggiorno?\n\nDa Impostazioni.\n\n## Voci correlate\n\n- [Bollette](05-bollette.md)\n',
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
  it('opens on how things are done, then the questions by topic, then the related pages (R575)', () => {
    const outlet = document.createElement('div');
    renderGuide(outlet, undefined, pages);
    expect(outlet.querySelector('h1')?.textContent).toBe('Guida');
    expect([...outlet.querySelectorAll('section.guide > h2')].map((h) => h.textContent)).toEqual([
      'Come si fa',
      'Domande frequenti',
      'Voci correlate',
    ]);
    const [, faq, related] = [...outlet.querySelectorAll('section.guide')];
    // Each topic of the questions an accordion, closed: its name a heading in the summary, with
    // the chevron; its questions inside it, accordions as before.
    const shape = (n: Element): string =>
      `${n.tagName} ${n.querySelector('summary')?.textContent ?? n.textContent}`;
    expect([...(faq?.children ?? [])].map(shape)).toEqual([
      'H2 Domande frequenti',
      'DETAILS Bollette',
      'DETAILS Aggiornamenti',
    ]);
    const topic = faq?.querySelector('details.guide-group');
    expect(topic?.hasAttribute('open')).toBe(false);
    // Not the group of the questions: opening a question must not close its own topic.
    expect(topic?.getAttribute('name')).toBe('argomenti');
    expect(topic?.querySelector(':scope > summary > h3')?.textContent).toBe('Bollette');
    expect(
      topic?.querySelector(':scope > summary > .icon-chevron-down')?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect([...(topic?.children ?? [])].slice(1).map(shape)).toEqual([
      'DETAILS Dove metto una bolletta?',
    ]);
    for (const q of outlet.querySelectorAll('details.guide-question')) {
      expect(q.parentElement?.matches('details.guide-group')).toBe(true);
    }
    // Each question closed, its answer inside it.
    const question = outlet.querySelector('details.guide-question');
    expect(question?.hasAttribute('open')).toBe(false);
    expect(question?.getAttribute('name')).toBe('domande');
    expect(question?.querySelector('summary')?.textContent).toBe('Dove metto una bolletta?');
    expect(question?.querySelector('p a')?.getAttribute('href')).toBe('#/guida/05-bollette');
    // The related pages last, in the open: inside no accordion.
    expect([...(related?.children ?? [])].map(shape)).toEqual(['H2 Voci correlate', 'UL Bollette']);
    expect(related?.querySelector('details')).toBeNull();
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
    // The questions: no intro, 33 of them under 7 groups (R566: the image; R568: trusted suppliers), in this order (16 Dec 2026).
    const faq = all[0]?.text ?? '';
    expect(faq).not.toContain('Le domande che di solito');
    expect([...faq.matchAll(/^## (.+)$/gm)].map((m) => m[1])).toEqual([
      'Bollette',
      'Banca e movimenti',
      'Annullare e correggere',
      'Cartelle e persone',
      'Conguaglio e inquilini',
      'Ricerca e storico',
      'Aggiornamenti',
      'Voci correlate',
    ]);
    expect([...faq.matchAll(/^### /gm)]).toHaveLength(33);
    expect(faq).toMatch(/^# Domande frequenti\n\n## Bollette\n/);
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
