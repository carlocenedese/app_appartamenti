import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderGuide } from '../src/guide';
import type { GuidePage } from '../src/guide';
import { guidePages } from '../src/guide-data';
import { outsideSubset } from '../src/guide-markdown';
import { NOT_LABELS, quotesNotOnScreen } from './guide-labels';

const pages: GuidePage[] = [
  {
    slug: '01-primo-avvio',
    title: 'Primo avvio',
    topic: 'Primi passi',
    text: '# Primo avvio\n',
    lang: 'it',
  },
  {
    slug: '00-domande-frequenti',
    title: 'Domande frequenti',
    topic: '',
    text: '# Domande frequenti\n\n## Bollette\n\n### Dove metto una bolletta?\n\nIn [Bollette](05-bollette.md).\n\n## Aggiornamenti\n\n### Come aggiorno?\n\nDa Impostazioni.\n\n## Voci correlate\n\n- [Bollette](05-bollette.md)\n',
    lang: 'it',
  },
  {
    slug: '05-bollette',
    title: 'Bollette',
    topic: 'Bollette e banca',
    text: '# Bollette\n\nCome si registrano le bollette.\n\n## Aggiungere\n\n1. Premi.\n',
    lang: 'it',
  },
  { slug: '04-conti', title: 'Conti', topic: 'Bollette e banca', text: '# Conti\n', lang: 'it' },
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

/**
 * The English guide (plan 106, phase 8): docs/wiki/en/<same name>.md, translated from the Italian
 * page whose hash is in `<!-- FONTE: … -->`, the first 16 hex digits of the SHA-256 of its bytes.
 * A change to an Italian page without its English one fails here (answer 7 of user1).
 */
describe('the English pages of docs/wiki/en, against their Italian ones (R597)', () => {
  const wiki = join(fileURLToPath(import.meta.url), '../../../../docs/wiki');
  const names = (dir: string): string[] =>
    readdirSync(dir)
      .filter((n) => /^\d\d-[a-z0-9-]+\.md$/.test(n))
      .sort();
  const italian = names(wiki);
  const englishPages = names(join(wiki, 'en'));
  const read = (...parts: string[]): string => readFileSync(join(wiki, ...parts), 'utf8');
  /** The text the guide shows: no comments, no fenced blocks. */
  const shown = (text: string): string =>
    text.replace(/<!--[\s\S]*?-->/g, '').replace(/^```[\s\S]*?^```$/gm, '');
  const headings = (text: string): string[] =>
    [...shown(text).matchAll(/^(#{1,3}) /gm)].map((m) => m[1] ?? '');
  const links = (text: string): string[] =>
    [...text.matchAll(/\]\((\d\d-[a-z0-9-]+)\.md\)/g)].map((m) => m[1] ?? '');
  const topic = (text: string): string => /<!-- ARGOMENTO: (.+?) -->/.exec(text)?.[1] ?? '';

  it('are the same pages as the Italian ones', () => {
    expect(englishPages).toEqual(italian);
  });

  it('say which Italian page they translate, as it is now', () => {
    for (const name of englishPages) {
      const hash = createHash('sha256')
        .update(readFileSync(join(wiki, name)))
        .digest('hex')
        .slice(0, 16);
      // The line after the topic, or the first one of the questions, which have no topic.
      const top = read('en', name).split('\n').slice(0, 2).join('\n');
      expect(/^<!-- FONTE: ([0-9a-f]{16}) -->$/m.exec(top)?.[1], name).toBe(hash);
    }
  });

  it('have the shape of their Italian page: headings, links, topic, related pages, syntax', () => {
    const topics = new Map<string, string>();
    for (const name of englishPages) {
      const it = read(name);
      const en = read('en', name);
      expect(headings(en), name).toEqual(headings(it));
      expect(links(en), name).toEqual(links(it));
      expect(outsideSubset(en), name).toEqual([]);
      expect(en.trimEnd(), name).toMatch(
        /\n## Related pages\n\n(- \[[^\]]+\]\(\d\d-[a-z0-9-]+\.md\)\n?)+$/,
      );
      expect(en, name).not.toContain('Voci correlate');
      // One English topic for each Italian one: the same split of «How to».
      expect(topic(en) === '', name).toBe(topic(it) === '');
      if (topic(it) !== '') {
        expect(topics.get(topic(it)) ?? topic(en), name).toBe(topic(en));
        topics.set(topic(it), topic(en));
      }
    }
    expect(new Set(topics.values()).size).toBe(topics.size);
  });

  it('the questions: the same 7 groups and 33 questions', () => {
    const faq = read('en', '00-domande-frequenti.md');
    expect([...faq.matchAll(/^## /gm)]).toHaveLength(8);
    expect([...faq.matchAll(/^### /gm)]).toHaveLength(33);
    expect(faq).toMatch(/^<!-- FONTE: [0-9a-f]{16} -->\n\n# .+\n\n## /);
  });
});

describe('the buttons and tabs the guide names exist on the screens (README of docs/wiki)', () => {
  it('every «…» after Premi, Apri, scheda, pulsante, Scegli… is in a catalogue', () => {
    const checked = { n: 0 };
    expect(quotesNotOnScreen(NOT_LABELS, checked)).toEqual([]);
    expect(checked.n).toBeGreaterThan(300);
  });
});
