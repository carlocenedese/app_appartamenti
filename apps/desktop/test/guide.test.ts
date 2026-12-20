import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderGuide } from '../src/guide';
import type { GuidePage } from '../src/guide';
import { guidePages } from '../src/guide-data';
import { outsideSubset } from '../src/guide-markdown';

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

  it('quote between «» or in bold only words the English screens show, or a known exception', () => {
    const src = join(wiki, '../../apps/desktop/src');
    // The English half of each catalogue, its strings split over lines joined again.
    const english = readdirSync(src)
      .filter((n) => n.endsWith('.text.ts'))
      .map((n) => readFileSync(join(src, n), 'utf8'))
      .flatMap((t) =>
        // Each `en: {` block up to its closing brace, two spaces in.
        [...t.matchAll(/\n {2}en: \{/g)].map((m) => t.slice(m.index, t.indexOf('\n  },', m.index))),
      )
      .join('\n')
      .replace(/' \+\s*'/g, '');
    // A phrase with a name or a number: the template with its pieces in order.
    const templates = [...english.matchAll(/`((?:\\.|[^`\\])*)`/g)]
      .map((m) => (m[1] ?? '').split(/\$\{(?:[^{}]|\{[^{}]*\})*\}/))
      .filter((parts) => parts.length > 1 && parts.join('').length >= 6)
      .map(
        (parts) =>
          new RegExp(
            `^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*?')}$`,
            's',
          ),
      );
    const shownByScreens = (label: string): boolean =>
      english.includes(label) ||
      templates.some((t) => t.test(label)) ||
      // «To review · Documents»: a page and its tab, each its own label.
      (label.includes(' · ') && label.split(' · ').every(shownByScreens)) ||
      // «Received since …»: the words around what changes.
      (label.includes('…') &&
        label
          .split('…')
          .map((part) => part.replace(/^[\s:.]+|[\s:.]+$/g, ''))
          .filter((part) => part !== '')
          .every((part) => english.includes(part)));
    expect(english).toContain('Import bank statement');
    const wrong: string[] = [];
    for (const name of englishPages) {
      const text = read('en', name).replace(/<!--[\s\S]*?-->/g, '');
      // «Quoted» labels, and the **bold** ones of the steps.
      for (const [, quoted, bold] of text.matchAll(/«([^«»]+)»|\*\*([^*]+)\*\*/g)) {
        const label = quoted ?? bold ?? '';
        if (!shownByScreens(label) && !NOT_LABELS.has(label)) wrong.push(`${name}: «${label}»`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

/**
 * Quoted in the English pages but not words of a screen (R597): data of the examples, History
 * summaries and Excel words kept in Italian as saved (answer 3 of user1), phrases written out with
 * example numbers or names, buttons drawn as signs, and the Guide's own headings.
 */
const NOT_LABELS = new Set([
  // Invented data of the examples, and names typed by the user.
  'Appartamento A',
  'Appartamento A ×',
  'Camera 1',
  'Camera 2',
  'Inquilino Uno',
  'Gasnova · Gas',
  'Final cleaning',
  'user1',
  'user2',
  'Punto di riconsegna',
  // History summaries and Excel words, Italian as they are saved.
  'Importato un estratto conto: …',
  'Importato un estratto conto…',
  'Riconciliati gli incassi…',
  'Classificate le uscite…',
  'Affitti versati',
  'Versamenti conguaglio',
  'Conguaglio chiuso il 05/12/2026',
  'Conguaglio provvisorio: voci in attesa 2',
  'Generato il',
  "dopo la chiusura c'è un conguaglio supplementare",
  // The names of split periods (the screens build them from parts).
  'from April',
  // Phrases written out with example numbers, months or names.
  '(+ € 0,80)',
  '1 consumption figure above average',
  '1 consumption figure well above average',
  '1 of 2 rooms',
  '1 of 3',
  '2 things to do',
  '2/3',
  '4 more: add a word to narrow the search.',
  'Anna V., November 2026: This payment is already recorded, the same in everything.',
  'April 2026',
  'Bill saved in Appartamento A.',
  'Check April 2026: already paid.',
  'Due dates: 1 late',
  'Good morning, user1.',
  'There are 2 more things to do',
  'Tuesday 16 December',
  'Tuesday 16 December 2025',
  'Undo 2',
  'Undo N',
  'from October 2025',
  '…Choose the moved folder of the group.',
  '€ 410,00 = 1 month of rent and flat-rate contribution of Inquilino Uno',
  '€ 50,00 left: choose another month.',
  '2 apartments, 3 tenants, past periods from 2025-26',
  '2026-27, from April',
  '2026-27, until March',
  'April only',
  '3 bills recorded.',
  'Closed period: to change it, reopen it from Settlement.',
  'The 2025-26 settlement is closed: to change what counted, reopen it from Settlement 2025-26.',
  'The settlement 2025-26 is closed: the bill just added counts in its supplementary settlement. To reopen it: Settlement 2025-26.',
  'Three things to do. One is late.',
  // Bold: contract types, signs on buttons, a path through two tabs, the Guide's own words.
  '1+1',
  '3+2',
  '4+4',
  '‹',
  '›',
  'Settings › Group folders',
  'Example.',
  'Several rents together.',
  // A field and its choice, as the panel shows them together.
  'What: Deposit',
  // Signs on buttons and the Guide's own headings.
  '×',
  'Frequently asked questions',
  'Open a group that already exists',
  'Check and install',
]);
