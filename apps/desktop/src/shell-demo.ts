import './tokens.css';
import './shell.css';
import { tauriSettingsBackend } from './machine-settings';
import { pageTitle, parseRoute, renderShell, routeHash } from './shell';
import { loadTheme, renderAppearanceCard, watchTheme } from './theme';
import { el } from './view-util';

// Invented data, the names of the Figma screens.
const apartments = [
  { id: 'demo-1', name: 'Via dei Tigli 4' },
  { id: 'demo-2', name: 'Corte degli Olmi 2' },
  { id: 'demo-3', name: 'Vicolo del Pozzo 7' },
];

/**
 * The frame with invented data and empty pages, for development builds only (R410): the screens
 * arrive one plan at a time. The theme is the real one, read from and saved to this machine.
 */
export async function showShellDemo(): Promise<void> {
  const theme = watchTheme(
    document.documentElement,
    window.matchMedia('(prefers-color-scheme: dark)'),
  );
  theme.set(await loadTheme(tauriSettingsBackend));
  const root = el('div');
  document.body.replaceChildren(root);

  // Where the keyboard continues after a change of page: the new content, or the selector that
  // caused it (the frame is redrawn, so the old selector is gone).
  let focus: 'none' | 'main' | 'selector' = 'none';
  const draw = (): void => {
    const route = parseRoute(location.hash);
    const { outlet, main } = renderShell(root, {
      route,
      apartments,
      reviewCount: 5,
      userName: 'Elena',
      onApartment: (id) => {
        const target = routeHash(
          id === null
            ? { page: 'appartamenti' }
            : { page: 'appartamento', apartmentId: id, tab: 'affitti' },
        );
        if (location.hash === target) return;
        focus = 'selector';
        location.hash = target;
      },
    });
    if (route.page !== 'appartamento') outlet.append(el('h1', '', pageTitle(route.page)));
    if (route.page === 'impostazioni') {
      const card = el('section');
      renderAppearanceCard(card, { settings: tauriSettingsBackend, theme });
      outlet.append(card);
    }
    if (focus === 'selector') root.querySelector<HTMLElement>('.topbar select')?.focus();
    else if (focus === 'main') main.focus();
    focus = 'main';
  };
  window.addEventListener('hashchange', draw);
  draw();
}
