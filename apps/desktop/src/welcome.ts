/**
 * The welcome (Figma 01-1…01-5, plan 97): five pages at the very first start, with no saved
 * folder. «Salta» goes to the fifth, which starts a group or opens a folder. The illustrations
 * keep their colours in both themes (REGOLE §2), on a light area of their own.
 */
import art1 from './assets/benvenuto/benvenuto-1.svg';
import art2 from './assets/benvenuto/benvenuto-2.svg';
import art3 from './assets/benvenuto/benvenuto-3.svg';
import art4 from './assets/benvenuto/benvenuto-4.svg';
import art5 from './assets/benvenuto/benvenuto-5.svg';
import { button, el } from './view-util';
import { TEXT } from './welcome.text';

const ARTS = [art1, art2, art3, art4, art5];
const PAGES = TEXT.pages.map(([title, text], i) => [ARTS[i] ?? '', title, text] as const);

/** Draws page `first` (1 to 5) of the welcome into `root`; the fifth calls `start` or `open`. */
export function renderWelcome(
  root: HTMLElement,
  on: { start: () => void; open: () => void },
  first = 1,
): void {
  const action = (label: string, run: () => void, className: string): HTMLButtonElement => {
    const b = button(label, run);
    b.className = className;
    return b;
  };
  /** A choice of the fifth page, with its line under it. */
  const choice = (label: string, line: string, run: () => void, kind: string): HTMLElement => {
    const box = el('div', 'welcome-choice');
    const b = action(label, run, `btn btn-${kind}`);
    const note = el('p', 'welcome-choice-note', line);
    note.id = `welcome-${kind}`;
    b.setAttribute('aria-describedby', note.id);
    box.append(b, note);
    return box;
  };

  const show = (n: number): void => {
    const page = PAGES[n - 1];
    if (page === undefined) return;
    const [art, title, text] = page;
    const picture = el('div', 'welcome-art');
    const img = el('img');
    img.src = art;
    // Decorative: the title says what the page is about.
    img.alt = '';
    picture.append(img);
    const h2 = el('h2', '', title);
    // Where one is, for screen readers, heard with the title that takes the focus (the dots are not).
    h2.append(el('span', 'visually-hidden', TEXT.pageOf(n, PAGES.length)));
    h2.tabIndex = -1;
    const dots = el('div', 'welcome-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= PAGES.length; i++)
      dots.append(el('span', i === n ? 'welcome-dot welcome-dot-on' : 'welcome-dot'));
    const back = (): void => show(n - 1);
    const parts: HTMLElement[] = [picture, h2, el('p', 'welcome-text', text)];
    const nav = el('div', 'welcome-nav');
    if (n < PAGES.length) {
      const right = el('div', 'welcome-nav-end');
      if (n > 1) right.append(action(TEXT.back, back, 'btn btn-secondary'));
      right.append(action(TEXT.next, () => show(n + 1), 'btn btn-primary'));
      nav.append(
        action(TEXT.skip, () => show(PAGES.length), 'link'),
        right,
      );
      parts.push(dots, nav);
    } else {
      const choices = el('div', 'welcome-choices');
      choices.append(
        choice(TEXT.start, TEXT.startNote, on.start, 'primary'),
        choice(TEXT.open, TEXT.openNote, on.open, 'secondary'),
      );
      nav.append(action(TEXT.back, back, 'link'));
      parts.push(choices, dots, nav);
    }
    root.replaceChildren(...parts);
    h2.focus();
  };
  show(Math.min(Math.max(first, 1), PAGES.length));
}
