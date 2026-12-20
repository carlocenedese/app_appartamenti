/**
 * «Guida» (R528), the entry over the account row: the pages of how things are done, then the
 * questions asked most, then the related pages (R575), from docs/wiki. One page at a time under the
 * way back to the guide.
 */
import { TEXT, WIKI_RELATED } from './guide.text';
import { renderMarkdown } from './guide-markdown';
import { language } from './i18n';
import type { Language } from './i18n';
import { el } from './view-util';

export interface GuidePage {
  /** `05-bollette`, the name of its file. */
  slug: string;
  /** Its `#` heading. */
  title: string;
  /** Its group in «Come si fa», from `<!-- ARGOMENTO: … -->`; empty for the questions. */
  topic: string;
  text: string;
  /** The language of `text`: an Italian page stands in for an English one not written yet (R597). */
  lang: Language;
}

/** `lang` on a node whose words are not in the language of the screens. */
function inLanguage<T extends HTMLElement>(node: T, lang: Language): T {
  if (lang !== language()) node.lang = lang;
  return node;
}

const linkTo = (slug: string): string => `#/guida/${slug}`;
const QUESTIONS = '00-';

/** The guide's first page, or the page `slug`; a page that is not there shows the first page. */
export function renderGuide(
  outlet: HTMLElement,
  slug: string | undefined,
  pages: readonly GuidePage[],
): void {
  const page = slug === undefined ? undefined : pages.find((p) => p.slug === slug);
  if (page !== undefined) {
    const crumbs = el('nav', 'breadcrumbs');
    crumbs.setAttribute('aria-label', TEXT.crumbs);
    const up = el('a', '', TEXT.guide);
    up.href = '#/guida';
    const here = inLanguage(el('span', '', page.title), page.lang);
    here.setAttribute('aria-current', 'page');
    // The arrow of the other breadcrumbs (shell.ts), not read aloud.
    const arrow = el('span', 'icon icon-chevron-right');
    arrow.setAttribute('aria-hidden', 'true');
    crumbs.append(up, arrow, here);
    const body = inLanguage(el('article', 'guide'), page.lang);
    body.append(...renderMarkdown(page.text, linkTo));
    outlet.replaceChildren(crumbs, body);
    if (page.lang !== language()) body.before(el('p', 'muted', TEXT.untranslated));
    return;
  }
  const nodes: HTMLElement[] = [el('h1', '', TEXT.guide)];
  if (slug !== undefined) {
    nodes.push(el('p', 'muted', TEXT.missing));
  }
  const how = el('section', 'guide');
  how.append(el('h2', '', TEXT.howTo));
  // One group per topic, in the order of the pages (user1: «Raggruppa il come si fa per topic»).
  const topics = new Map<string, HTMLElement>();
  for (const p of pages) {
    if (p.slug.startsWith(QUESTIONS)) continue;
    let list = topics.get(p.topic);
    if (list === undefined) {
      list = el('ul', 'guide-pages');
      const group = el('div', 'guide-topic');
      group.append(
        p.topic === '' ? el('h3', '', TEXT.other) : inLanguage(el('h3', '', p.topic), p.lang),
        list,
      );
      how.append(group);
      topics.set(p.topic, list);
    }
    const a = el('a');
    a.href = linkTo(p.slug);
    const intro = renderMarkdown(p.text, linkTo).find((n) => n.tagName === 'P')?.textContent ?? '';
    a.append(el('span', 'guide-page-title', p.title), el('span', 'guide-page-note', intro));
    const li = inLanguage(el('li'), p.lang);
    li.append(a);
    list.append(li);
  }
  nodes.push(how);
  const questions = pages.find((p) => p.slug.startsWith(QUESTIONS));
  if (questions !== undefined) {
    // Its own title is the section's; each topic (`##`) an accordion of its questions (`###`),
    // each question an accordion of its answer. The related pages are their own section, last and
    // in the open (R575).
    const lang = questions.lang;
    const related = WIKI_RELATED[lang];
    let section = inLanguage(el('section', 'guide'), lang);
    let open: HTMLElement = section;
    nodes.push(section);
    for (const node of renderMarkdown(questions.text, linkTo)) {
      if (node.tagName === 'H1') {
        section.append(el('h2', '', node.textContent ?? ''));
      } else if (node.tagName === 'H2' && node.textContent === related) {
        section = inLanguage(el('section', 'guide'), lang);
        section.append(el('h2', '', related));
        open = section;
        nodes.push(section);
      } else if (node.tagName === 'H2') {
        // Its own name, not the questions': opening a question must not close its topic.
        const topic = accordion('guide-group', 'argomenti');
        topic.summary.prepend(el('h3', '', node.textContent ?? ''));
        section.append(topic.details);
        open = topic.details;
      } else if (node.tagName === 'H3') {
        const question = accordion('guide-question', 'domande');
        question.summary.prepend(...node.childNodes);
        // Inside its topic; a question before any topic stays in the section.
        (open.matches('.guide-question') ? (open.parentElement ?? section) : open).append(
          question.details,
        );
        open = question.details;
      } else {
        open.append(node);
      }
    }
  }
  outlet.replaceChildren(...nodes);
}

/** A closed `details` with the chevron in its summary; opening one closes the open one of `name`. */
function accordion(
  className: string,
  name: string,
): { details: HTMLElement; summary: HTMLElement } {
  const details = el('details', className);
  // An accordion (user1, «Fai accordion per le FAQ»): opening one closes the open one.
  details.setAttribute('name', name);
  const summary = el('summary');
  const mark = el('span', 'icon icon-chevron-down');
  mark.setAttribute('aria-hidden', 'true');
  summary.append(mark);
  details.append(summary);
  return { details, summary };
}
