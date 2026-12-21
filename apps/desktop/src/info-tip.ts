import { el } from './view-util';
import { TEXT } from './info-tip.text';

/**
 * An «i» with its tooltip, shown on hover and on focus (decisions of 27 November 2026 and R542).
 * `label` names what it explains; `id` names the tooltip for `aria-describedby`. A string of
 * `content` is a paragraph. The tooltip opens on the left of the «i» (`'left'`, a column header)
 * or under it, kept inside the window (`'below'`, a title). `glyph` takes the place of the «i»: a
 * state sign that tells why (R543); then `label` names the state. `hoverOn`: more places whose
 * hover opens it too, such as the title of its column (R548); a click on the «i» focuses it, so it
 * opens where a click does not focus a button (WebKit), and a caller opens it by focusing it.
 * `visibleFocusOnly` (an icon action, R601): the focus opens it only when the keyboard brought it
 * (`:focus-visible`), not when code gives the focus back after a mouse click.
 */
export function infoTip(
  label: string,
  id: string,
  content: readonly (string | HTMLElement)[],
  side: 'left' | 'below' = 'below',
  glyph: HTMLElement = el('span', 'icon icon-info'),
  hoverOn: readonly HTMLElement[] = [],
  visibleFocusOnly = false,
): HTMLElement {
  const host = el('span', 'legend-host');
  const info = el('button', 'info-button');
  info.type = 'button';
  info.setAttribute('aria-label', label);
  glyph.setAttribute('aria-hidden', 'true');
  info.append(glyph);
  const tip = el('span', 'legend');
  tip.classList.toggle('legend-below', side === 'below');
  tip.classList.toggle(
    'legend-text',
    content.some((c) => typeof c === 'string'),
  );
  tip.id = id;
  tip.setAttribute('role', 'tooltip');
  // A space between paragraphs: the description read aloud (built from the text of a hidden
  // tooltip) does not run «frase.Seconda» together.
  content.forEach((c, i) => {
    if (i > 0) tip.append(' ');
    tip.append(typeof c === 'string' ? el('span', 'legend-paragraph', c) : c);
  });
  info.setAttribute('aria-describedby', tip.id);
  // Escape closes it until the pointer or the focus leave (WCAG 1.4.13); the panel around it
  // closes on the next one.
  info.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || host.classList.contains('legend-closed')) return;
    host.classList.add('legend-closed');
    event.stopPropagation();
  });
  const reopen = (): void => host.classList.remove('legend-closed');
  // Opened by the pointer alone, Escape closes it wherever the focus is (WCAG 1.4.13): caught on
  // the way down, before a panel around it, which closes on the next one.
  const dismiss = (event: Event): void => {
    if (gone() || !(event instanceof KeyboardEvent) || event.key !== 'Escape') return;
    if (host.classList.contains('legend-closed')) return;
    host.classList.add('legend-closed');
    event.stopPropagation();
  };
  info.addEventListener('blur', reopen);
  info.addEventListener('click', () => info.focus());
  // Out of the scrolling box, placed wherever the page or the table scrolls while it is open;
  // again after the browser has scrolled a focused «i» into view. Shown by `legend-open` before it
  // is measured, so its size is real on the first hover; then kept 8 px inside the window.
  const place = (): void => {
    if (gone()) return;
    host.classList.add('legend-open');
    const at = host.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const [w, h] = [tip.offsetWidth, tip.offsetHeight];
    const inside = (at: number, size: number, room: number): number =>
      Math.max(8, Math.min(at, room - size - 8));
    if (side === 'left') {
      tip.style.top = `${String(inside(at.top, h, height))}px`;
      tip.style.right = `${String(Math.min(width - at.left + 4, width - w - 8))}px`;
      return;
    }
    // Under the «i»; above it when there is no room below.
    const below = at.bottom + 4;
    const top = below + h > height - 8 ? at.top - 4 - h : below;
    tip.style.top = `${String(inside(top, h, height))}px`;
    tip.style.left = `${String(inside(at.left, w, width))}px`;
  };
  // How many of the places it opens on hold the pointer: one may be inside another (a header).
  let hovered = 0;
  let focused = false;
  const follow = (on: boolean): void => {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('scroll', place, true);
    window[method]('resize', place);
    window[method]('keydown', dismiss, true);
  };
  // Taken off the page while open (a redraw, a panel closed), it gets no mouseleave or blur: it
  // stops listening to the window by itself.
  const gone = (): boolean => {
    if (host.isConnected) return false;
    hovered = 0;
    focused = false;
    follow(false);
    host.classList.remove('legend-open');
    return true;
  };
  const open = (): void => {
    if (hovered === 0 && !focused) follow(true);
    place();
    requestAnimationFrame(place);
  };
  const close = (): void => {
    if (hovered > 0 || focused) return;
    follow(false);
    host.classList.remove('legend-open');
  };
  for (const area of [host, ...hoverOn]) {
    area.addEventListener('mouseenter', () => {
      open();
      hovered += 1;
    });
    area.addEventListener('mouseleave', () => {
      hovered = Math.max(hovered - 1, 0);
      reopen();
      close();
    });
  }
  info.addEventListener('focus', () => {
    if (visibleFocusOnly && !info.matches(':focus-visible')) return;
    open();
    focused = true;
  });
  info.addEventListener('blur', () => {
    focused = false;
    close();
  });
  host.append(info, tip);
  return host;
}

/**
 * A heading with the «i» of `paragraphs` beside it (R542), named after the heading; the «i»
 * stays out of the heading's own name.
 */
export function withInfo(
  heading: HTMLElement,
  id: string,
  paragraphs: readonly string[],
): HTMLElement {
  const row = el('div', 'title-info');
  row.append(heading, infoTip(TEXT.about(heading.textContent ?? ''), id, paragraphs));
  return row;
}

/** The «i» of an apartment tab (R542), first in the tab's top row: how the tab works. */
export function tabInfo(tab: string, id: string, paragraphs: readonly string[]): HTMLElement {
  const host = infoTip(TEXT.about(tab), id, paragraphs);
  host.classList.add('tab-info');
  return host;
}
