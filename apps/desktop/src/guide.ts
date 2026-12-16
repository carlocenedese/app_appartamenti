/**
 * «Guida» (R528), the entry over the account row: the questions asked most, then the pages of how
 * things are done, from docs/wiki. One page at a time under the way back to the guide.
 */
import { renderMarkdown } from './guide-markdown';
import { el } from './view-util';

export interface GuidePage {
  /** `05-bollette`, the name of its file. */
  slug: string;
  /** Its `#` heading. */
  title: string;
  /** Its group in «Come si fa», from `<!-- ARGOMENTO: … -->`; empty for the questions. */
  topic: string;
  text: string;
}

const linkTo = (slug: string): string => `#/guida/${slug}`;
const QUESTIONS = '00-';
const RELATED = 'Voci correlate';

/** The guide's first page, or the page `slug`; a page that is not there shows the first page. */
export function renderGuide(
  outlet: HTMLElement,
  slug: string | undefined,
  pages: readonly GuidePage[],
): void {
  const page = slug === undefined ? undefined : pages.find((p) => p.slug === slug);
  if (page !== undefined) {
    const crumbs = el('nav', 'breadcrumbs');
    crumbs.setAttribute('aria-label', 'Percorso');
    const up = el('a', '', 'Guida');
    up.href = '#/guida';
    const here = el('span', '', page.title);
    here.setAttribute('aria-current', 'page');
    // The arrow of the other breadcrumbs (shell.ts), not read aloud.
    const arrow = el('span', 'icon icon-chevron-right');
    arrow.setAttribute('aria-hidden', 'true');
    crumbs.append(up, arrow, here);
    const body = el('article', 'guide');
    body.append(...renderMarkdown(page.text, linkTo));
    outlet.replaceChildren(crumbs, body);
    return;
  }
  const nodes: HTMLElement[] = [el('h1', '', 'Guida')];
  if (slug !== undefined) {
    nodes.push(el('p', 'muted', 'Questa pagina della guida non c’è: ecco l’indice.'));
  }
  const questions = pages.find((p) => p.slug.startsWith(QUESTIONS));
  if (questions !== undefined) {
    const box = el('section', 'guide');
    // Its own title is the section's; its groups (`##`, 16 Dec 2026) are headings, each question
    // (`###`) closed with its answer opening under it, up to the related pages, open at the end.
    let open: HTMLElement = box;
    for (const node of renderMarkdown(questions.text, linkTo)) {
      if (node.tagName === 'H1') {
        box.append(el('h2', '', node.textContent ?? ''));
      } else if (node.tagName === 'H3') {
        const question = el('details', 'guide-question');
        // An accordion (user1, «Fai accordion per le FAQ»): opening one closes the open one.
        question.setAttribute('name', 'domande');
        const summary = el('summary');
        const mark = el('span', 'icon icon-chevron-down');
        mark.setAttribute('aria-hidden', 'true');
        summary.append(...node.childNodes, mark);
        question.append(summary);
        box.append(question);
        open = question;
      } else if (node.tagName === 'H2') {
        box.append(
          el('h3', node.textContent === RELATED ? '' : 'guide-group', node.textContent ?? ''),
        );
        open = box;
      } else {
        open.append(node);
      }
    }
    nodes.push(box);
  }
  const how = el('section', 'guide');
  how.append(el('h2', '', 'Come si fa'));
  // One group per topic, in the order of the pages (user1: «Raggruppa il come si fa per topic»).
  const topics = new Map<string, HTMLElement>();
  for (const p of pages) {
    if (p.slug.startsWith(QUESTIONS)) continue;
    let list = topics.get(p.topic);
    if (list === undefined) {
      list = el('ul', 'guide-pages');
      const group = el('div', 'guide-topic');
      group.append(el('h3', '', p.topic === '' ? 'Altro' : p.topic), list);
      how.append(group);
      topics.set(p.topic, list);
    }
    const a = el('a');
    a.href = linkTo(p.slug);
    const intro = renderMarkdown(p.text, linkTo).find((n) => n.tagName === 'P')?.textContent ?? '';
    a.append(el('span', 'guide-page-title', p.title), el('span', 'guide-page-note', intro));
    const li = el('li');
    li.append(a);
    list.append(li);
  }
  nodes.push(how);
  outlet.replaceChildren(...nodes);
}
