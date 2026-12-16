import { el } from './view-util';

/**
 * An «i» with its tooltip, shown on hover and on focus (decisions of 27 November 2026 and R542).
 * `label` names what it explains; `id` names the tooltip for `aria-describedby`. A string of
 * `content` is a paragraph. The tooltip opens on the left of the «i» (`'left'`, a column header)
 * or under it, kept inside the window (`'below'`, a title).
 */
export function infoTip(
  label: string,
  id: string,
  content: readonly (string | HTMLElement)[],
  side: 'left' | 'below' = 'below',
): HTMLElement {
  const host = el('span', 'legend-host');
  const info = el('button', 'info-button');
  info.type = 'button';
  info.setAttribute('aria-label', label);
  const glyph = el('span', 'icon icon-info');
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
  tip.append(
    ...content.map((c) => (typeof c === 'string' ? el('span', 'legend-paragraph', c) : c)),
  );
  info.setAttribute('aria-describedby', tip.id);
  // Escape closes it until the pointer or the focus leave (WCAG 1.4.13); the panel around it
  // closes on the next one.
  info.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || host.classList.contains('legend-closed')) return;
    host.classList.add('legend-closed');
    event.stopPropagation();
  });
  const reopen = (): void => host.classList.remove('legend-closed');
  info.addEventListener('blur', reopen);
  host.addEventListener('mouseleave', reopen);
  // Out of the scrolling box, placed wherever the page or the table scrolls while it is open;
  // again after the browser has scrolled a focused «i» into view.
  const place = (): void => {
    const at = host.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    if (side === 'left') {
      tip.style.top = `${String(at.top)}px`;
      tip.style.right = `${String(width - at.left + 4)}px`;
      return;
    }
    tip.style.top = `${String(at.bottom + 4)}px`;
    tip.style.left = `${String(Math.max(8, Math.min(at.left, width - tip.offsetWidth - 8)))}px`;
  };
  let hovered = false;
  let focused = false;
  const follow = (on: boolean): void => {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('scroll', place, true);
    window[method]('resize', place);
  };
  const open = (): void => {
    if (!hovered && !focused) follow(true);
    place();
    requestAnimationFrame(place);
  };
  const close = (): void => {
    if (!hovered && !focused) follow(false);
  };
  host.addEventListener('mouseenter', () => {
    open();
    hovered = true;
  });
  host.addEventListener('mouseleave', () => {
    hovered = false;
    close();
  });
  info.addEventListener('focus', () => {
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
  row.append(heading, infoTip(`Informazioni su ${heading.textContent ?? ''}`, id, paragraphs));
  return row;
}

/** The «i» of an apartment tab (R542), first in the tab's top row: how the tab works. */
export function tabInfo(tab: string, id: string, paragraphs: readonly string[]): HTMLElement {
  const host = infoTip(`Informazioni su ${tab}`, id, paragraphs);
  host.classList.add('tab-info');
  return host;
}
