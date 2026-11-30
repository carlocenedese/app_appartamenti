import './tokens.css';
import './shell.css';
import './home.css';
import { isTauri } from '@tauri-apps/api/core';
import { renderHome } from './home';
import type { HomeState } from './home';
import { loadHomeData } from './home-data';
import type { HomeData } from './home-data';
import { homeModel } from './home-model';
import { loadMachineSettings, tauriSettingsBackend } from './machine-settings';
import { pageTitle, parseRoute, renderShell, routeHash } from './shell';
import { renderAppearanceCard, watchTheme } from './theme';
import { el } from './view-util';

type Loaded = Extract<HomeData, { status: 'loaded' }>;

// Invented data, the names and the cases of the Figma screens.
const DEMO: Loaded = {
  status: 'loaded',
  apartments: [
    { id: 'demo-1', name: 'Via dei Tigli 4' },
    { id: 'demo-2', name: 'Corte degli Olmi 2' },
    { id: 'demo-3', name: 'Vicolo del Pozzo 7' },
  ],
  userName: 'Elena',
  dashboard: {
    apartments: [
      {
        apartmentId: 'demo-1',
        counts: { 'conguaglio:da-saldare': 3 },
        consumptionThresholds: true,
      },
      {
        apartmentId: 'demo-2',
        counts: { 'documento-da-rivedere': 3 },
        consumptionThresholds: true,
      },
      {
        apartmentId: 'demo-3',
        counts: { 'movimento-senza-uso': 2, 'scadenza:in-ritardo': 1 },
        consumptionThresholds: true,
      },
    ],
    settlements: [{ apartmentId: 'demo-1', periodLabel: '2025-26', closed: true, step: 'inviato' }],
  },
};

/** Today and the hour on the clock of this computer. */
function now(): { today: string; hour: number } {
  const d = new Date();
  const two = (n: number): string => String(n).padStart(2, '0');
  return {
    today: `${String(d.getFullYear())}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    hour: d.getHours(),
  };
}

/**
 * The frame and the Home for development builds only (R410). Inside the app, with a folder
 * already chosen at the first start, the data are the ones of that folder; anywhere else
 * (the browser, no folder yet) they are invented. The theme is the real one.
 */
export async function showShellDemo(): Promise<void> {
  const settings = await loadMachineSettings(tauriSettingsBackend);
  const theme = watchTheme(
    document.documentElement,
    window.matchMedia('(prefers-color-scheme: dark)'),
  );
  theme.set(settings.theme ?? 'light');

  const { folder, userId } = settings;
  let source = (): Promise<HomeData> => Promise.resolve(DEMO);
  if (isTauri() && folder !== undefined) {
    const { TauriStore, tauriFsBackend } = await import('./tauri-store');
    const store = new TauriStore(folder, tauriFsBackend);
    source = () =>
      loadHomeData(store, { today: now().today, ...(userId === undefined ? {} : { userId }) });
  }

  const root = el('div');
  document.body.replaceChildren(root);
  let data: Loaded | undefined;
  let home: HomeState = { kind: 'loading' };

  // Where the keyboard continues after a redraw: nowhere (first draw, data arriving), the new
  // content (change of page), or the selector that caused it (the old one is gone with the frame).
  let focus: 'none' | 'main' | 'selector' = 'none';
  const draw = (): void => {
    const route = parseRoute(location.hash);
    const { outlet, main } = renderShell(root, {
      route,
      apartments: data?.apartments ?? [],
      ...(home.kind === 'ready' ? { reviewCount: home.model.reviewCount } : {}),
      ...(data?.userName === undefined ? {} : { userName: data.userName }),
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
    if (route.page === 'home') {
      renderHome(outlet, {
        ...now(),
        ...(data?.userName === undefined ? {} : { userName: data.userName }),
        state: home,
      });
    } else if (route.page !== 'appartamento') {
      outlet.append(el('h1', '', pageTitle(route.page)));
    }
    if (route.page === 'impostazioni') {
      const card = el('section');
      renderAppearanceCard(card, { settings: tauriSettingsBackend, theme });
      outlet.append(card);
    }
    if (focus === 'selector') root.querySelector<HTMLElement>('.topbar select')?.focus();
    else if (focus === 'main') main.focus();
    focus = 'main';
  };

  const load = (): void => {
    home = { kind: 'loading' };
    draw();
    const failed = (reason: Extract<HomeState, { kind: 'error' }>['reason']): void => {
      home = { kind: 'error', reason, onRetry: load };
    };
    source()
      .then((result) => {
        if (result.status === 'loaded') {
          data = result;
          home = { kind: 'ready', model: homeModel(result) };
        } else failed(result.status);
      })
      // Whatever the folder threw: no detail is shown or logged, it may hold paths.
      .catch(() => failed('unreachable'))
      .finally(() => {
        focus = 'none';
        draw();
      });
  };
  window.addEventListener('hashchange', draw);
  load();
}
