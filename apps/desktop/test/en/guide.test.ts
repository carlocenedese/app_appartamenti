import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TEXT as APARTMENT_NEW } from '../../src/apartment-new.text';
import { TEXT as BILLS } from '../../src/bills.text';
import { TEXT as CLOSED_NOTE } from '../../src/closed-note.text';
import { TEXT as GROUP_FOLDERS } from '../../src/group-folders.text';
import { TEXT as HOME } from '../../src/home.text';
import { TEXT as HOME_MODEL } from '../../src/home-model.text';
import { TEXT as MOVEMENTS } from '../../src/movements.text';
import { dayName } from '../../src/notifications';
import { TEXT as NOTIFICATIONS } from '../../src/notifications.text';
import { TEXT as PAYMENT_DATA } from '../../src/payment-data.text';
import { TEXT as PAYMENT_PANEL } from '../../src/payment-panel.text';
import { TEXT as PERIOD } from '../../src/period-title.text';
import { TEXT as READY } from '../../src/ready.text';
import { TEXT as REVIEW } from '../../src/review.text';
import { TEXT as SEARCH } from '../../src/search-data.text';
import { TEXT as TENANT } from '../../src/tenant.text';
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

  it('the pages of docs/wiki: every one in English', async () => {
    const pages = await guidePages();
    expect(pages[0]?.slug).toBe('00-domande-frequenti');
    expect(pages.length).toBeGreaterThan(10);
    for (const page of pages) {
      expect(page.lang, page.slug).toBe('en');
      expect(page.text, page.slug).toContain('<!-- FONTE: ');
    }
  });
});

/**
 * The labels the English pages quote, between «» or in bold, are the words of the English screens
 * (R597): a string of an `en` catalogue, a whole template with its pieces in order, or a phrase the
 * catalogue writes for the example's values (`RENDERED`). A short label must be a whole string,
 * not a piece of a longer one.
 */
describe('the labels quoted by the English pages (R597)', () => {
  const root = join(fileURLToPath(import.meta.url), '../../../../..');
  const src = join(root, 'apps/desktop/src');
  const wiki = join(root, 'docs/wiki/en');
  // Each `en: {` block up to its closing brace two spaces in, strings split over lines joined.
  const english = readdirSync(src)
    .filter((n) => n.endsWith('.text.ts'))
    .map((n) => readFileSync(join(src, n), 'utf8'))
    .flatMap((t) =>
      [...t.matchAll(/\n {2}en: \{/g)].map((m) => t.slice(m.index, t.indexOf('\n  },', m.index))),
    )
    .join('\n')
    .replace(/' \+\s*'/g, '');
  const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // A phrase with a name or a number: the whole template, its pieces in order.
  const templates = [...english.matchAll(/`((?:\\.|[^`\\])*)`/g)]
    .map((m) => (m[1] ?? '').split(/\$\{(?:[^{}]|\{[^{}]*\})*\}/))
    .filter((parts) => parts.length > 1 && parts.join('').length >= 6)
    .map((parts) => new RegExp(`^${parts.map(escape).join('.*?')}$`, 's'));
  const pages = readdirSync(wiki)
    .filter((n) => n.endsWith('.md'))
    .map((n) => ({ name: n, text: readFileSync(join(wiki, n), 'utf8') }));
  // The pages' own headings, quoted to point at a section.
  const headings = new Set(
    pages.flatMap((p) => [...p.text.matchAll(/^#{1,3} (.+)$/gm)].map((m) => m[1])),
  );
  const SPLIT = '2026-27, ';
  const split = PERIOD.split ?? ((): string => '');
  const rendered = new Set<string>([
    PAYMENT_PANEL.notRecorded(
      'Anna V.',
      'November 2026',
      PAYMENT_DATA.refused['already-recorded'] ?? '',
    ),
    REVIEW.saved(false, 'Appartamento A', true),
    REVIEW.position(1, 3),
    REVIEW.trusted({ registered: 3, stayed: 0, notMoved: 0, samePeriod: 0 }),
    MOVEMENTS.transferRecorded('Inquilino Uno', { months: ['April 2026'], paid: true }).replace(
      /^.*?\. /,
      '',
    ),
    MOVEMENTS.monthsSummary('€ 410,00', 1, 'Inquilino Uno', undefined, []),
    `${MOVEMENTS.monthsSummary('€ 410,00', 1, 'Inquilino Uno', '€ 50,00', []).split('; ')[1] ?? ''}`,
    APARTMENT_NEW.summaryTenants(1, 2),
    HOME_MODEL.phrases['consumi:giallo'](1),
    HOME_MODEL.phrases['consumi:rosso'](1),
    HOME_MODEL.todo(2),
    `${HOME_MODEL.families.deadlines.line('')}: ${HOME_MODEL.states['in-ritardo'](1)}`,
    HOME.greeting(9, 'user1'),
    HOME.summary(3, 1),
    HOME.more(2).split(':')[0] ?? '',
    SEARCH.more(4),
    NOTIFICATIONS.undoChosen(2),
    TENANT.since('October 2025'),
    `…${GROUP_FOLDERS.noGroupMove('').replace(/^.*?\. /, '')}`,
    TENANT.reminderTitle('…'),
    [READY.apartments(2), READY.tenants(3), READY.historyFrom('2025-26')].join(', '),
    // The link of a closed-period note ends with a full stop (closed-note.ts, bills.ts).
    `${CLOSED_NOTE.shown.join('')}.`,
    `${CLOSED_NOTE.closed('2025-26').join('')}.`,
    `${BILLS.lateNote('2025-26')}${BILLS.lateLink('2025-26')}.`,
    split('2026-27', 'until', 'October', 'March'),
    split('2026-27', 'from', 'April', 'September'),
    split(PERIOD.leaseYear('2026-27'), 'until', 'October', 'March'),
    split(PERIOD.leaseYear('2026-27'), 'from', 'April', 'September'),
    split('2026-27', 'from', 'April', 'September').slice(SPLIT.length),
    split('2026-27', 'until', 'October', 'May').slice(SPLIT.length),
    split('2026-27', 'only', 'April', 'April').slice(SPLIT.length),
    dayName('2025-12-16', '2025-12-20'),
    dayName('2025-12-16', '2026-12-20'),
  ]);
  const shownByScreens = (label: string): boolean =>
    rendered.has(label) ||
    headings.has(label) ||
    // A short label is a whole string of a catalogue; a longer one may sit inside a sentence.
    (label.length < 15
      ? ["'", '"', '`'].some((q) => english.includes(`${q}${label}${q}`))
      : english.includes(label)) ||
    templates.some((t) => t.test(label)) ||
    // «To review · Documents»: a page and its tab, each its own label.
    (label.includes(' · ') && label.split(' · ').every(shownByScreens)) ||
    // «Expected up to …»: the words around what changes.
    (label.includes('…') &&
      label
        .split('…')
        .map((part) => part.replace(/^[\s:.]+|[\s:.]+$/g, ''))
        .filter((part) => part !== '')
        .every((part) => english.includes(part)));

  it('builds the example phrases from the catalogues', () => {
    expect([...rendered].filter((r) => r.length < 3)).toEqual([]);
    expect(english).toContain('Import bank statement');
  });

  it('are words of the English screens, or a known exception', () => {
    const wrong: string[] = [];
    for (const { name, text } of pages) {
      for (const [, quoted, bold] of text
        .replace(/<!--[\s\S]*?-->/g, '')
        .matchAll(/«([^«»]+)»|\*\*([^*]+)\*\*/g)) {
        const label = quoted ?? bold ?? '';
        if (!shownByScreens(label) && !NOT_LABELS.has(label)) wrong.push(`${name}: «${label}»`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

/**
 * Quoted in the English pages but not words of a screen: the examples' data, History summaries
 * and Excel words kept in Italian as saved (answer 3 of user1), signs and contract types, a field
 * with its choice, and the short forms that quote part of a label, as the Italian pages do.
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
  'April 2026',
  '(+ € 0,80)',
  '2/3',
  'Punto di riconsegna',
  // History summaries and Excel words, Italian as they are saved.
  'Importato un estratto conto: …',
  'Importato un estratto conto…',
  'Riconciliati gli incassi…',
  'Classificate le uscite…',
  'Movimento dell’estratto tenuto',
  'Movimento dell’estratto escluso',
  'Affitti versati',
  'Versamenti conguaglio',
  'Condominio',
  'Nota',
  'Conguaglio chiuso il 05/12/2026',
  'Conguaglio provvisorio: voci in attesa 2',
  'Generato il',
  "dopo la chiusura c'è un conguaglio supplementare",
  // Signs on buttons and in the tables, contract types, a field with its choice, the Guide's own words.
  '×',
  'i',
  '⋯',
  '€',
  '+',
  '—',
  '‹',
  '›',
  '1+1',
  '3+2',
  '4+4',
  'Undo N',
  'What: Deposit',
  'Settings › Group folders',
  'Example.',
  'Several rents together.',
  'bollo',
  // Short forms that quote part of a label, as the Italian pages do («inviato», «Ricorda»).
  'together',
  'sent',
  'Remember',
  'Copy',
  'you are',
  'recorded',
  'leaves',
  'due date',
  'check in Bills',
  '· already paid',
  'Undone in part',
  'Share of costs',
  'PDR',
  'Months of',
  'Matched to',
  'Last',
  'Last month of',
  'Group folder',
  // Italian words: a supplier's term, and the Excel sheet names as in the file.
  'conguaglio',
  'Bollette',
  'Conguagli',
]);
