import './tokens.css';
import './shell.css';
import './home.css';
import './folder-status.css';
import './review.css';
import { ExtractionResultSchema } from '@bollette/core';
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
import { inboxMessage } from './inbox';
import type { InboxResult } from './inbox';
import { renderNotifications } from './notifications';
import type { PdfRenderer } from './pdf-view';
import { renderReview } from './review';
import type { ReviewInput } from './review';
import type { ConfirmResult, ReviewDoc } from './review-data';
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

// One invented document to review, the case of the Figma screen 03 (development only).
const at = (page: number) => ({
  page,
  box: [60, 300, 160, 316] as [number, number, number, number],
  text: '',
});
const DEMO_REVIEW: ReviewDoc[] = [
  {
    pendingId: 'doc-demo',
    apartmentId: 'demo-2',
    apartmentName: 'Corte degli Olmi 2',
    path: 'Corte_degli_Olmi_2/Da_smistare/2026-11-23_Gas_Gasnova_2026-10.pdf',
    fileName: '2026-11-23_Gas_Gasnova_2026-10.pdf',
    bytes: new Uint8Array(),
    reading: ExtractionResultSchema.parse({
      v: 1,
      engineVersion: 'demo',
      fileHash: '0'.repeat(64),
      fileName: '2026-11-23_Gas_Gasnova_2026-10.pdf',
      pages: 2,
      pageRange: [1, 2],
      status: 'da-confermare',
      profileId: 'demo',
      profileRev: 1,
      kind: 'bill',
      documentKind: 'bill',
      category: 'gas',
      fields: {
        supplier: { value: 'Gasnova', confidence: 'high', source: at(1) },
        dueDate: { value: null, confidence: 'missing', source: at(1) },
        number: { value: null, confidence: 'missing', source: null },
        periodStart: { value: '2026-10-01', confidence: 'high', source: at(1) },
        periodEnd: { value: '2026-10-31', confidence: 'high', source: at(1) },
        amount: { value: 4620, confidence: 'high', source: at(1) },
      },
      parts: [],
      identifiers: [],
      checks: [],
      warnings: [],
      textSource: 'pdf',
      ocrPages: [],
    }),
    reasons: ['La scadenza non si legge con sicurezza.'],
    checks: [],
  },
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
  // «Da rivedere · Documenti»: invented in the browser (no PDF), the folder inside the app.
  let reviewDocs = (): Promise<ReviewDoc[]> => Promise.resolve(DEMO_REVIEW);
  let confirm: ReviewInput['onConfirm'] = () =>
    Promise.resolve<ConfirmResult>({ status: 'refused' });
  let dismiss: ReviewInput['onDismiss'] = () => Promise.resolve(false);
  let pdf: PdfRenderer = {
    render: (container) => {
      container.textContent = "L'anteprima si vede nell'app.";
      return Promise.resolve({ pages: 1 });
    },
  };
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
      const review = await import('./review-data');
      const io = {
        store,
        readPdf: (input: Parameters<typeof readBillPdf>[0]) => readBillPdf(input),
        ...who,
      };
      reviewDocs = () => review.loadReviewDocs(io);
      confirm = (doc: ReviewDoc, choice: Parameters<typeof review.confirmDoc>[2]) =>
        review.confirmDoc(io, doc, choice);
      dismiss = (doc: ReviewDoc) => review.dismissDoc(io, doc);
      pdf = (await import('./pdf-view')).pdfJsRenderer;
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
    } else if (route.page === 'da-rivedere') {
      showReview(outlet);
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

  // «Da rivedere»: the documents are read again each time the page is shown.
  let reviewIndex = 0;
  // A new list after an action of the person: the keyboard goes to the document shown.
  let afterAction = false;
  // Only the latest reading of the documents draws, and only it may drop `afterAction`.
  let reviewTurn = 0;
  const showReview = (outlet: HTMLElement): void => {
    const mine = (reviewTurn += 1);
    outlet.replaceChildren(el('h1', '', 'Da rivedere'), el('p', 'muted', 'Carico i documenti…'));
    reviewDocs().then(
      (docs) => {
        // A newer reading is on its way, or the person left the page meanwhile.
        if (mine !== reviewTurn) return;
        if (parseRoute(location.hash).page !== 'da-rivedere' || !outlet.isConnected) return;
        const draw = (index: number, focusOnDraw = true): void => {
          reviewIndex = index;
          renderReview(outlet, {
            docs,
            index,
            focusOnDraw,
            apartments: data?.apartments ?? [],
            pdf,
            onShow: (index) => draw(index),
            onConfirm: confirm,
            onDismiss: dismiss,
            toast,
            onDone: () => {
              // The data again (counter, Home), and with them this page: its drawings move the
              // keyboard to the document shown until the data have arrived.
              afterAction = true;
              load();
            },
          });
        };
        draw(Math.min(reviewIndex, Math.max(docs.length - 1, 0)), afterAction);
        if (!loading) afterAction = false;
      },
      () => {
        // A newer reading is on its way: it draws, not this one.
        if (mine !== reviewTurn) return;
        if (!loading) afterAction = false;
        outlet.replaceChildren(
          el('h1', '', 'Da rivedere'),
          el('p', 'banner-error', 'Non è stato possibile leggere i documenti da rivedere.'),
        );
      },
    );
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
  // True while the data are being read again: the drawings of «Da rivedere» in between keep
  // the intent of the last action (see `afterAction`).
  let loading = false;
  const load = (retry = false): void => {
    const turn = (loads += 1);
    const failed = (reason: Extract<HomeState, { kind: 'error' }>['reason']): void => {
      home = { kind: 'error', reason, onRetry: () => load(true) };
    };
    home = { kind: 'loading' };
    try {
      redraw(retry);
    } catch (error) {
      // A drawing that throws stops this load: no flag of an older load is left up.
      loading = false;
      throw error;
    }
    loading = true;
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
      loading = false;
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
  window.addEventListener('hashchange', () => {
    // Another page: the next opening of «Da rivedere» is a first opening.
    afterAction = false;
    void draw();
  });
  load();
  // The PDFs of Da_smistare are read once, after the first drawing; then the data again.
  scan().then(
    (result) => {
      if (result === undefined) return;
      const message = inboxMessage(result);
      if (message !== undefined) toast(message);
      const n = result.registered.length;
      if (n > 0 || result.waiting > 0 || result.status === 'refused') load();
    },
    () => {
      // A mistake of the app, not of the folder (no detail: it may hold paths).
      toast('Qualcosa non ha funzionato nella lettura delle cartelle Da_smistare.');
    },
  );
}
