import './tokens.css';
import './shell.css';
import './home.css';
import './folder-status.css';
import type { ReadOnlyReason } from '@bollette/core';
import { isTauri } from '@tauri-apps/api/core';
import { assessFolder, folderActions } from './folder-data';
import { renderFolderStatus } from './folder-status';
import type { FolderActions } from './folder-status';
import { renderHome } from './home';
import type { HomeState } from './home';
import { loadHomeData } from './home-data';
import type { HomeData } from './home-data';
import { homeModel } from './home-model';
import type { InboxResult } from './inbox';
import { renderNotifications } from './notifications';
import type { RecentOperation, UndoAutomaticResult } from './notifications';
import { loadMachineSettings, tauriSettingsBackend } from './machine-settings';
import { pageTitle, parseRoute, renderShell, routeHash } from './shell';
import { renderAppearanceCard, watchTheme } from './theme';
import { createToaster } from './toast';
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

// Invented reasons for the banners of screen 21, with `?stati` in the address (development only).
const DEMO_REASONS: ReadOnlyReason[] = [
  { code: 'newer-data', paths: ['_app/dati/bill/b1.json'] },
  { code: 'conflict-copies', paths: ['_app/dati/bill/b1 (copia in conflitto).json'] },
  { code: 'forked', paths: ['_app/dati/contract/c1.json'] },
  { code: 'diverged', paths: ['_app/dati/bill/b2.json'] },
];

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
  let reasons: ReadOnlyReason[] = [];
  let assessFailed = false;
  const toastHost = el('div');
  const toast = createToaster(toastHost);
  // Assesses the folder and the data again, then redraws (after a repair or a choice).
  const recheck = (): void => load(true);
  let source = (): Promise<HomeData> => Promise.resolve(DEMO);
  let assess = (): Promise<ReadOnlyReason[]> =>
    Promise.resolve(location.search.includes('stati') ? DEMO_REASONS : []);
  let actions: FolderActions = {
    recheck,
    raise: () => Promise.resolve(),
    repair: () => Promise.resolve('repaired'),
    canKeep: true,
    versions: () =>
      Promise.resolve([
        {
          opId: 'a',
          who: 'Elena',
          at: '2026-11-23T17:02:00Z',
          summary: 'Canone di Tommaso F.: € 450,00 al mese.',
        },
        {
          opId: 'b',
          who: 'Paolo',
          at: '2026-11-23T17:05:00Z',
          summary: 'Canone di Tommaso F.: € 460,00 al mese.',
        },
      ]),
    keep: () => Promise.resolve(),
  };
  let scan = (): Promise<InboxResult | undefined> => Promise.resolve(undefined);
  let operations = (): Promise<RecentOperation[]> =>
    Promise.resolve([
      {
        id: 'demo-op',
        at: '2026-11-30T08:00:00Z',
        who: 'Elena',
        summary: 'Registrata bolletta Elettra Energia 2026-10-01–2026-10-31',
        automatic: true,
        undoable: true,
      },
    ]);
  let undo: (id: string) => Promise<UndoAutomaticResult> = () => Promise.resolve('refused');
  if (isTauri() && folder !== undefined) {
    const { TauriStore, tauriFsBackend } = await import('./tauri-store');
    const store = new TauriStore(folder, tauriFsBackend);
    const clock = (): string => new Date().toISOString();
    const newId = (): string => crypto.randomUUID();
    const notes = await import('./notifications');
    operations = () => notes.recentOperations(store);
    if (userId !== undefined) {
      const who = { profileId: userId, clock, newId };
      undo = (id) => notes.undoAutomatic(store, id, who);
      const [{ readInbox }, { readBillPdf }] = await Promise.all([
        import('./inbox'),
        import('./pdf-reader-tauri'),
      ]);
      // When Robin opens (choice of user1): read the new PDFs of every Da_smistare.
      scan = () => readInbox({ store, readPdf: (input) => readBillPdf(input), ...who });
    }
    source = () =>
      loadHomeData(store, { today: now().today, ...(userId === undefined ? {} : { userId }) });
    assess = () => assessFolder(store);
    actions = folderActions(store, {
      ...(userId === undefined ? {} : { userId }),
      clock: () => new Date().toISOString(),
      newId: () => crypto.randomUUID(),
      recheck,
    });
  }

  const root = el('div');
  document.body.replaceChildren(root, toastHost);
  let data: Loaded | undefined;
  let home: HomeState = { kind: 'loading' };

  // Where the keyboard continues after a redraw: nowhere (first draw), the new content (change
  // of page), or the selector that caused it (the old one is gone with the frame).
  let focus: 'none' | 'main' | 'selector' = 'none';
  const draw = (): HTMLElement => {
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
    const status = el('div');
    main.prepend(status);
    renderFolderStatus(status, { reasons, assessFailed, actions, toast });
    if (route.page === 'notifiche') {
      showNotifications(outlet);
    } else if (route.page === 'home') {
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
      // «Aggiorna» of the banners leads here: the updates panel, inside the app only.
      if (isTauri()) {
        const updates = el('section', 'card updates');
        outlet.append(updates);
        void Promise.all([import('./updates'), import('./updates-tauri')]).then(([u, t]) =>
          u.renderUpdatesPanel(updates, {
            settings: tauriSettingsBackend,
            updater: t.tauriUpdateBackend,
            checkAtStart: false,
          }),
        );
      }
    }
    if (focus === 'selector') root.querySelector<HTMLElement>('.topbar select')?.focus();
    else if (focus === 'main') main.focus();
    focus = 'main';
    return main;
  };

  // «Notifiche»: the journal, read each time the page is shown; the updates inside the app only.
  const showNotifications = (outlet: HTMLElement): void => {
    outlet.replaceChildren(el('h1', '', 'Notifiche'), el('p', 'muted', 'Carico il registro…'));
    const updates = isTauri() ? el('div', 'updates') : undefined;
    if (updates !== undefined) {
      void Promise.all([import('./updates'), import('./updates-tauri')]).then(([u, t]) =>
        u.renderUpdatesPanel(updates, {
          settings: tauriSettingsBackend,
          updater: t.tauriUpdateBackend,
          checkAtStart: false,
        }),
      );
    }
    const show = (): void => {
      operations().then(
        (list) =>
          renderNotifications(outlet, {
            operations: list,
            onUndo: (id) =>
              undo(id).then((result) => {
                if (result !== 'refused') load();
                return result;
              }),
            toast,
            ...(updates === undefined ? {} : { updates }),
          }),
        () => {
          outlet.replaceChildren(
            el('h1', '', 'Notifiche'),
            el('p', 'banner-error', 'Non è stato possibile leggere il registro delle modifiche.'),
          );
        },
      );
    };
    show();
  };

  // A redraw replaces the whole frame. The keyboard stays where it was when that was a link of
  // the side bar or the selector; from anything else inside the frame (a button that is gone, the
  // skip button) it continues from the content. `toContent` forces that: WebKit does not focus a
  // button on a click, so after «Riprova» the focus may still be on the body.
  const redraw = (toContent = false): void => {
    const active = document.activeElement;
    const href = active?.closest('.sidebar') ? active.getAttribute('href') : null;
    const same = active?.closest('.topbar select')
      ? '.topbar select'
      : href === null
        ? undefined
        : `.sidebar a[href="${CSS.escape(href)}"]`;
    const inside = active !== null && root.contains(active);
    // A change of apartment still waiting for its `hashchange` keeps its turn.
    const pending = focus;
    focus = 'none';
    const main = draw();
    if (pending === 'selector') focus = pending;
    if (inside || toContent) ((same && root.querySelector<HTMLElement>(same)) || main).focus();
  };
  let loads = 0;
  const load = (retry = false): void => {
    const turn = (loads += 1);
    const failed = (reason: Extract<HomeState, { kind: 'error' }>['reason']): void => {
      home = { kind: 'error', reason, onRetry: () => load(true) };
    };
    home = { kind: 'loading' };
    redraw(retry);
    // Whatever the folder threw counts as unreachable; no detail is shown or logged, it may hold
    // paths.
    // A folder that cannot be assessed gets a banner that says so; the Home says what it read.
    void Promise.all([
      source().catch((): HomeData => ({ status: 'unreachable' })),
      assess().then(
        (found): ReadOnlyReason[] | undefined => found,
        () => undefined,
      ),
    ]).then(([result, found]) => {
      if (turn !== loads) return; // a newer load is on its way
      reasons = found ?? [];
      assessFailed = found === undefined;
      try {
        if (result.status === 'loaded') {
          home = { kind: 'ready', model: homeModel(result) };
          data = result;
        } else failed(result.status);
        redraw();
      } catch {
        // A mistake of the app: said as such, never as a problem of the folder. If even the
        // error screen cannot be drawn there is nothing left to show.
        failed('failed');
        try {
          redraw();
        } catch {
          // Nothing to add.
        }
      }
    });
  };
  window.addEventListener('hashchange', () => void draw());
  load();
  // The PDFs of Da_smistare are read once, after the first drawing; then the data again.
  scan().then(
    (result) => {
      if (result === undefined) return;
      if (result.status === 'refused') {
        toast(
          'Robin ha smesso di leggere le cartelle Da_smistare: la cartella del gruppo va controllata.',
        );
      }
      const n = result.registered.length;
      const moved = result.registered.filter((r) => r.filedTo !== undefined).length;
      const empty = result.registered.flatMap((r) =>
        r.emptyFileAt === undefined ? [] : [r.emptyFileAt],
      );
      if (n > 0) {
        const what = n === 1 ? 'una bolletta' : `${String(n)} bollette`;
        const stayed = n - moved;
        const where =
          moved === n
            ? ' e spostato i PDF'
            : stayed === n
              ? '; i PDF sono rimasti in Da_smistare'
              : `; ${String(stayed)} PDF ${stayed === 1 ? 'è rimasto' : 'sono rimasti'} in Da_smistare`;
        const leftover =
          empty.length === 0 ? '' : `. Togli a mano il file vuoto in ${empty.join(', ')}`;
        toast(`Robin ha registrato da solo ${what}${where}${leftover}: le trovi in Notifiche.`);
      }
      if (n > 0 || result.waiting > 0 || result.status === 'refused') load();
    },
    () => {
      toast('Non è stato possibile leggere le cartelle Da_smistare.');
    },
  );
}
