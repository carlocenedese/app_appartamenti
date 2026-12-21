/** The «⋯» of a row, shared by «Scadenze e pagamenti» and «Cronologia» (R560). */
import { el } from './view-util';
import { TEXT } from './row-menu.text';
import { iconAction, iconGlyph, type IconKind } from './icon-action';

/**
 * The «⋯» of a row: a button and its list. The list is placed when it opens (fixed, as the
 * legend: the box of the table scrolls and would cut it) and closes on Esc, on a choice, when
 * the focus leaves and when anything scrolls.
 */
export function rowMenu(
  name: string,
  items: readonly (readonly [string, (opener: HTMLElement) => void, IconKind?])[],
): HTMLElement {
  // The icon action «more» (R601): its word in the house tooltip, not in `title`; its host holds
  // the list too.
  const host = iconAction('more', TEXT.actionsOf(name), () => {
    if (menu.hidden) open();
    else close();
  });
  host.classList.add('row-menu');
  const button = host.querySelector('button') ?? el('button');
  button.classList.add('row-menu-button');
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  const menu = el('div', 'row-menu-list');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', TEXT.actionsOf(name));
  menu.hidden = true;
  const close = (): void => {
    if (menu.hidden) return;
    menu.hidden = true;
    host.classList.remove('row-menu-open');
    button.setAttribute('aria-expanded', 'false');
    window.removeEventListener('scroll', close, true);
    window.removeEventListener('resize', close);
    window.removeEventListener('keydown', escape, true);
    // Never left on an item that is no longer shown.
    if (menu.contains(document.activeElement)) button.focus();
  };
  // The tooltip of «⋯» takes an Esc on the way down while the pointer is on it, and the list is
  // inside its host: caught there too, so one Esc closes the list.
  const escape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') close();
  };
  const open = (last = false): void => {
    const at = button.getBoundingClientRect();
    menu.hidden = false;
    // Under the button; above it when the window ends first.
    const height = document.documentElement.clientHeight;
    const below = at.bottom + 4 + menu.offsetHeight <= height;
    menu.style.top = below ? `${String(at.bottom + 4)}px` : '';
    menu.style.bottom = below ? '' : `${String(height - at.top + 4)}px`;
    menu.style.right = `${String(document.documentElement.clientWidth - at.right)}px`;
    button.setAttribute('aria-expanded', 'true');
    host.classList.add('row-menu-open');
    window.addEventListener('keydown', escape, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    [...menu.querySelectorAll('button')].at(last ? -1 : 0)?.focus();
  };
  for (const [label, run, kind] of items) {
    const item = el('button', 'row-menu-item', label);
    // The icon of the same action outside the menu (R601).
    if (kind !== undefined) item.prepend(iconGlyph(kind));
    item.type = 'button';
    item.setAttribute('role', 'menuitem');
    // Reached with the arrows, as a menu is: Tab leaves it.
    item.tabIndex = -1;
    item.addEventListener('click', () => {
      close();
      run(button);
    });
    menu.append(item);
  }
  // WebKit does not focus a button on a click: without this a press on an item or on «⋯» would
  // take the focus out of the menu, which closes it before the click arrives (and «⋯» would
  // open it again).
  host.addEventListener('mousedown', (event) => event.preventDefault());
  host.addEventListener('keydown', (event) => {
    const down = event.key === 'ArrowDown';
    if (event.key === 'Escape') close();
    else if (down || event.key === 'ArrowUp') {
      event.preventDefault();
      if (menu.hidden) {
        open(!down);
        return;
      }
      const all = [...menu.querySelectorAll('button')];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      // From «⋯» itself: the first going down, the last going up.
      const next = at === -1 ? (down ? 0 : -1) : (at + (down ? 1 : all.length - 1)) % all.length;
      all.at(next)?.focus();
    }
  });
  host.addEventListener('focusout', (event) => {
    if (!host.contains(event.relatedTarget as Node | null)) close();
  });
  host.append(menu);
  return host;
}
