/**
 * The pages of the guide («Guida», docs/wiki) drawn inside the app (R528): a small subset of
 * Markdown, made into elements with `textContent` only, never parsed as HTML: the text can't
 * make markup in a window that reaches the files. Links only between pages of the guide.
 */
import { el } from './view-util';

/** A page of the guide: `05-bollette` for `05-bollette.md`. */
export const GUIDE_SLUG = /^\d\d-[a-z0-9-]+$/;
const LINK = /\[([^\]]+)\]\((\d\d-[a-z0-9-]+)\.md\)/;
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\((\d\d-[a-z0-9-]+)\.md\)/g;

const withoutComments = (text: string): string => text.replace(/<!--[\s\S]*?-->/g, '');

function inline(text: string, linkTo: (slug: string) => string, bold = true): Node[] {
  const nodes: Node[] = [];
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, code, strong, label, slug] = match;
    // Bold inside bold stays text: one level is all the guide uses.
    if (strong !== undefined && !bold) continue;
    if (match.index > at) nodes.push(document.createTextNode(text.slice(at, match.index)));
    if (code !== undefined) nodes.push(el('code', '', code));
    else if (strong !== undefined) {
      const b = el('strong');
      b.append(...inline(strong, linkTo, false));
      nodes.push(b);
    } else if (label !== undefined && slug !== undefined) {
      const a = el('a', '', label);
      a.href = linkTo(slug);
      nodes.push(a);
    }
    at = match.index + whole.length;
  }
  if (at < text.length) nodes.push(document.createTextNode(text.slice(at)));
  return nodes;
}

const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

/** The page as elements; `linkTo` gives the address of another page. */
export function renderMarkdown(text: string, linkTo: (slug: string) => string): HTMLElement[] {
  const lines = withoutComments(text).split('\n');
  const out: HTMLElement[] = [];
  let paragraph: string[] = [];
  const flush = (): void => {
    if (paragraph.length === 0) return;
    const p = el('p');
    p.append(...inline(paragraph.join(' '), linkTo));
    out.push(p);
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const heading = /^(#{1,3}) (.+)$/.exec(line);
    const item = /^(?:- |\d+\. )(.*)$/.exec(line);
    if (line.trim() === '') {
      flush();
    } else if (line.startsWith('```')) {
      flush();
      const code: string[] = [];
      for (i += 1; i < lines.length && !(lines[i] ?? '').startsWith('```'); i += 1) {
        code.push(lines[i] ?? '');
      }
      const pre = el('pre');
      pre.append(el('code', '', code.join('\n')));
      out.push(pre);
    } else if (heading !== null) {
      flush();
      const h = el(`h${String(heading[1]?.length ?? 1)}` as 'h1' | 'h2' | 'h3');
      h.append(...inline(heading[2] ?? '', linkTo));
      out.push(h);
    } else if (line.startsWith('|') && /^\|[\s|:-]+\|$/.test((lines[i + 1] ?? '').trim())) {
      flush();
      const table = el('table', 'table');
      const head = el('thead');
      const row = el('tr');
      for (const c of cells(line)) {
        const th = el('th');
        th.append(...inline(c, linkTo));
        row.append(th);
      }
      head.append(row);
      const body = el('tbody');
      for (i += 2; i < lines.length && (lines[i] ?? '').startsWith('|'); i += 1) {
        const tr = el('tr');
        for (const c of cells(lines[i] ?? '')) {
          const td = el('td');
          td.append(...inline(c, linkTo));
          tr.append(td);
        }
        body.append(tr);
      }
      i -= 1;
      table.append(head, body);
      const wrap = el('div', 'table-wrap');
      wrap.append(table);
      out.push(wrap);
    } else if (item !== null) {
      flush();
      const ordered = !line.startsWith('- ');
      const list = el(ordered ? 'ol' : 'ul');
      // A list cut by a folder tree goes on from its number (review I1).
      const first = Number(/^(\d+)\. /.exec(line)?.[1] ?? '1');
      if (ordered && first !== 1) list.setAttribute('start', String(first));
      for (; i < lines.length; i += 1) {
        const next = /^(?:- |\d+\. )(.*)$/.exec(lines[i] ?? '');
        if (next === null || (lines[i] ?? '').startsWith('- ') === ordered) break;
        const li = el('li');
        li.append(...inline(next[1] ?? '', linkTo));
        list.append(li);
      }
      i -= 1;
      out.push(list);
    } else {
      paragraph.push(line.trim());
    }
  }
  flush();
  return out;
}

/** The lines of a page with something the guide does not draw: kept out of docs/wiki by a test. */
export function outsideSubset(text: string): string[] {
  const odd: string[] = [];
  let fenced: string | undefined;
  for (const line of withoutComments(text).split('\n')) {
    if (line.startsWith('```')) {
      fenced = fenced === undefined ? line : undefined;
      continue;
    }
    if (fenced !== undefined) continue;
    const links = [...line.matchAll(/\]\(([^)]*)\)/g)].map((m) => m[1] ?? '');
    if (
      line.includes('![') ||
      links.some((target) => !LINK.test(`[x](${target})`)) ||
      /^\s*>/.test(line) ||
      /^\s*(-{3,}|\*{3,})\s*$/.test(line) ||
      /^\s+(?:[-*] |\d+\. )/.test(line) ||
      /^(?:[*+] |\d+\) )/.test(line) ||
      /__/.test(line.replace(/`[^`]*`/g, '')) ||
      /^#{4,}/.test(line) ||
      /(^|\W)_[^_\s][^_]*_(\W|$)|(^|[^*])\*[^*\s][^*]*\*($|[^*])/.test(
        line.replace(/`[^`]*`/g, ''),
      ) ||
      /<\/?[a-zA-Z]/.test(line.replace(/`[^`]*`/g, ''))
    ) {
      odd.push(line);
    }
  }
  // A block never closed would take the rest of the page as code (review I2).
  if (fenced !== undefined) odd.push(fenced);
  return odd;
}
