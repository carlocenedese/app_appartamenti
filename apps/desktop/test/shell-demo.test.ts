import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_FORMAT,
  WORKSPACE_PATH,
  apartmentFolder,
  commitChange,
  createUser,
  createWorkspace,
  recordPath,
} from '@bollette/core';
import { DEMO_REVIEW } from '../src/demo-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

// Each test draws the whole app: 1 s here is over the 5 s limit on a loaded Linux or Windows runner.
vi.setConfig({ testTimeout: 20_000 });

// The frame inside the app (plan 97): the folder, the settings and the updater are in memory.
const hoisted = vi.hoisted(() => ({
  /** The reading of Da_smistare at start, when a test holds it; the real one otherwise. */
  inbox: undefined as (() => Promise<unknown>) | undefined,
  /** The Home data stop loading (a folder detached), from the next reading on. */
  homeFails: false,
  tauri: false,
  /** The folder the dialog gives, or null when it is cancelled (plan 104). */
  pick: null as string | null,
  /** Runs when the dialog answers, to change the world under the move. */
  onPick: undefined as (() => void) | undefined,
  reload: (() => undefined) as () => void,
  saved: undefined as string | undefined,
  fs: undefined as unknown,
  check: (): Promise<unknown> => Promise.resolve(null),
  /** The documents of «Da rivedere» while a test holds them. */
  reviewDocs: undefined as (() => Promise<unknown>) | undefined,
  /** The movements cannot be read. */
  movementsFail: false,
  /** The rows an import set aside, in place of those of the folder when a test gives some. */
  setAside: [] as unknown[],
  /** What «Importa da un’altra cartella» picks, or null when the dialog is cancelled. */
  pdfs: null as unknown,
  /** How many times the PDF dialog opened. */
  picks: 0,
  /** What «Cronologia» was last drawn with, and the undo in place of the real one. */
  notifications: undefined as { onUndo: (id: string) => Promise<unknown> } | undefined,
  undo: undefined as (() => Promise<unknown>) | undefined,
  /** What the dashboard counts in «Da rivedere», when a test decides it. */
  review: undefined as { documents: number; movements: number } | undefined,
}));
vi.mock('../src/home-model', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/home-model')>();
  return {
    ...real,
    homeModel: (...args: Parameters<typeof real.homeModel>) => {
      const model = real.homeModel(...args);
      return hoisted.review === undefined ? model : { ...model, review: hoisted.review };
    },
  };
});
vi.mock('../src/pdf-pick-tauri', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/pdf-pick-tauri')>()),
  pickPdfs: () => {
    hoisted.picks += 1;
    return Promise.resolve(hoisted.pdfs);
  },
}));
vi.mock('../src/review-data', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/review-data')>();
  return {
    ...real,
    loadReviewDocs: (...args: Parameters<typeof real.loadReviewDocs>) =>
      hoisted.reviewDocs === undefined ? real.loadReviewDocs(...args) : hoisted.reviewDocs(),
  };
});
vi.mock('../src/movements-data', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/movements-data')>();
  return {
    ...real,
    loadMovementsPage: (...args: Parameters<typeof real.loadMovementsPage>) =>
      hoisted.movementsFail
        ? Promise.reject(new Error('disk'))
        : real
            .loadMovementsPage(...args)
            .then((page) =>
              page === 'refused' || hoisted.setAside.length === 0
                ? page
                : { ...page, setAside: hoisted.setAside as typeof page.setAside },
            ),
  };
});
vi.mock('@tauri-apps/api/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tauri-apps/api/core')>()),
  isTauri: () => hoisted.tauri,
  invoke: () => Promise.reject(new Error('no Tauri in the tests')),
}));
vi.mock('../src/machine-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/machine-settings')>()),
  tauriSettingsBackend: {
    exists: () => Promise.resolve(hoisted.saved !== undefined),
    readText: () =>
      hoisted.saved === undefined
        ? Promise.reject(new Error('missing'))
        : Promise.resolve(hoisted.saved),
    writeText: (text: string) => {
      hoisted.saved = text;
      return Promise.resolve();
    },
  },
}));
vi.mock('../src/tauri-store', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/tauri-store')>();
  // The real class on the folder in memory of each test.
  return {
    ...real,
    pickFolder: () => {
      hoisted.onPick?.();
      return Promise.resolve(hoisted.pick);
    },
    tauriFsBackend: new Proxy(
      {},
      { get: (_, key) => Reflect.get(hoisted.fs as object, key, hoisted.fs) },
    ),
  };
});
vi.mock('../src/group-folders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/group-folders')>()),
  reloadWindow: () => hoisted.reload(),
}));
vi.mock('../src/inbox', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/inbox')>();
  return {
    ...real,
    readInbox: (input: Parameters<typeof real.readInbox>[0]) =>
      hoisted.inbox === undefined ? real.readInbox(input) : hoisted.inbox(),
  };
});
vi.mock('../src/notifications', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/notifications')>();
  return {
    ...real,
    undoAutomatic: (...args: Parameters<typeof real.undoAutomatic>) =>
      hoisted.undo === undefined ? real.undoAutomatic(...args) : hoisted.undo(),
    renderNotifications: (...args: Parameters<typeof real.renderNotifications>) => {
      // Not the frame of an earlier test, which hears the change of page too.
      if (args[0].isConnected) hoisted.notifications = args[1];
      real.renderNotifications(...args);
    },
  };
});
vi.mock('../src/home-data', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/home-data')>();
  return {
    ...real,
    loadHomeData: (...args: Parameters<typeof real.loadHomeData>) =>
      hoisted.homeFails ? Promise.resolve({ status: 'unreachable' }) : real.loadHomeData(...args),
  };
});
vi.mock('../src/pdf-view', () => ({
  pdfJsRenderer: { render: () => Promise.resolve({ pages: 1 }) },
}));
vi.mock('../src/updates-tauri', () => ({
  tauriUpdateBackend: { check: () => hoisted.check(), restart: () => Promise.resolve() },
}));

// A new launch per test (the answer of the update check at start is kept for the launch).
let showShellDemo: typeof import('../src/shell-demo').showShellDemo;

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;

/** The group in ROOT with the user u-1 «Mario». */
async function group(): Promise<void> {
  let n = 0;
  await createWorkspace(
    new TauriStore(ROOT, fs),
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Mario' } },
    [],
    () => '2026-11-13T10:00:00.000Z',
    () => `seed-op-${String(n++)}`,
  );
}

beforeEach(async () => {
  vi.resetModules();
  ({ showShellDemo } = await import('../src/shell-demo'));
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  hoisted.fs = fs;
  hoisted.tauri = false;
  hoisted.pick = null;
  hoisted.onPick = undefined;
  hoisted.reload = vi.fn();
  hoisted.saved = undefined;
  hoisted.check = vi.fn(() => Promise.resolve(null));
  hoisted.inbox = undefined;
  hoisted.notifications = undefined;
  hoisted.undo = undefined;
  hoisted.homeFails = false;
  hoisted.reviewDocs = undefined;
  hoisted.review = undefined;
  hoisted.movementsFail = false;
  hoisted.setAside = [];
  hoisted.pdfs = null;
  hoisted.picks = 0;
  document.body.replaceChildren();
});

afterEach(() => {
  // The frame of this test goes, with what it listens to (R583).
  window.dispatchEvent(new Event('pagehide'));
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

const invented = [
  'Versione di sviluppo',
  'Cartella di prova',
  'dati fissi',
  'Elena',
  // A banner of `?stati` (DEMO_REASONS).
  'copia in conflitto',
];

describe('showShellDemo', () => {
  it('outside development builds ignores ?stati and ?prova and draws nothing', async () => {
    history.replaceState(null, '', '/?stati&prova#/home');
    const before = document.createElement('main');
    document.body.replaceChildren(before);
    await showShellDemo(false);
    expect([...document.body.children]).toEqual([before]);
    expect(document.body.textContent).toBe('');
  });

  it('outside development builds, a folder without a user draws nothing either', async () => {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT });
    hoisted.tauri = true;
    const before = document.createElement('main');
    document.body.replaceChildren(before);
    await showShellDemo(false);
    expect([...document.body.children]).toEqual([before]);
  });

  it('in development builds, ?stati and ?prova still work in the browser', async () => {
    history.replaceState(null, '', '/?stati#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Versione di sviluppo'));
    // The invented banners of `?stati`, under the one of the fixed data.
    await vi.waitFor(() => expect(document.querySelectorAll('.banner').length).toBeGreaterThan(1));
    history.replaceState(null, '', '/?prova#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Cartella di prova'));
  });

  it('applies the text size of this computer as the frame starts (R574)', async () => {
    delete document.documentElement.dataset.textSize;
    hoisted.saved = JSON.stringify({ textSize: 'large' });
    history.replaceState(null, '', '/#/home');
    await showShellDemo(true);
    expect(document.documentElement.dataset.textSize).toBe('large');
    hoisted.saved = JSON.stringify({});
    await showShellDemo(true);
    expect(document.documentElement.dataset.textSize).toBe('normal');
  });

  it('«Lingua» of «Aspetto» is in development builds and in the installed app (R595)', async () => {
    const legends = () =>
      [...document.querySelectorAll('.appearance legend')].map((l) => l.textContent);
    history.replaceState(null, '', '/#/impostazioni');
    await showShellDemo(true);
    await vi.waitFor(() => expect(legends()).toEqual(['Tema', 'Dimensione del testo', 'Lingua']));
    // The installed app: the row too, every screen being translated.
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    await showShellDemo(false);
    await vi.waitFor(() => expect(legends()).toEqual(['Tema', 'Dimensione del testo', 'Lingua']));
  });

  it('the link to the trial folder keeps ?lingua=en (plan 106)', async () => {
    // The modules are fresh in every test (`resetModules` above): the language does not leak.
    (await import('../src/i18n')).setLanguage('en');
    history.replaceState(null, '', '/?lingua=en#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.querySelector('.banner a')).not.toBeNull());
    const href = document.querySelector('.banner a')?.getAttribute('href') ?? '';
    const query = new URLSearchParams(href.split('#')[0]?.split('?')[1]);
    expect([query.has('prova'), query.get('lingua')]).toEqual([true, 'en']);
  });

  it('the invented Home shows a cash balance on every card (#35)', async () => {
    history.replaceState(null, '', '/?stati#/home');
    await showShellDemo(true);
    await vi.waitFor(() =>
      expect([...document.querySelectorAll('.card-cash')].map((n) => n.textContent)).toEqual([
        'Saldo di cassa € 1.380,00',
        'Saldo di cassa - € 63,00',
        'Saldo di cassa € 0,00',
      ]),
    );
  });

  it('on a folder inside the app: writes the presence every minute and stops it on exit', async () => {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    history.replaceState(null, '', '/?stati#/home');
    const every = vi.spyOn(window, 'setInterval');
    const cleared = vi.spyOn(window, 'clearInterval');
    await showShellDemo(false);
    await vi.waitFor(() => expect(fs.names(`${ROOT}/_app/presenza`)).toEqual(['u-1.json']));
    const minute = every.mock.calls.findIndex(([, ms]) => ms === 60_000);
    expect(minute).toBeGreaterThanOrEqual(0);
    const handle = every.mock.results[minute]?.value as number;
    expect(cleared).not.toHaveBeenCalledWith(handle);
    window.dispatchEvent(new Event('pagehide'));
    expect(cleared).toHaveBeenCalledWith(handle);
    for (const text of invented) expect(document.body.textContent).not.toContain(text);
  });

  it('on the store the first start opened: says who else is working', async () => {
    await group();
    const store = new TauriStore(ROOT, fs);
    let n = 0;
    await createUser(
      store,
      { id: 'u-2', name: 'Lucia' },
      'u-2',
      () => '2026-11-13T10:00:00.000Z',
      () => `x-${String(n++)}`,
    );
    fs.put(
      `${ROOT}/_app/presenza/u-2.json`,
      JSON.stringify({ userId: 'u-2', at: new Date().toISOString().replace(/\.\d+Z$/, '.000Z') }),
    );
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false, { store, folder: ROOT, userId: 'u-1' });
    await vi.waitFor(() =>
      expect(document.querySelector('.presence')?.textContent).toBe('Lucia sta lavorando'),
    );
    expect(document.querySelector<HTMLElement>('.presence')?.hidden).toBe(false);
  });

  it('on the store the first start opened: its folder and user, even if the settings file no longer says them (final review M5)', async () => {
    await group();
    const store = new TauriStore(ROOT, fs);
    // A settings file that reads empty (half written by another save): the first start has just
    // checked the folder and the user.
    hoisted.saved = '{"folder": ';
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false, { store, folder: ROOT, userId: 'u-1' });
    await vi.waitFor(() => expect(document.querySelector('main')).not.toBeNull());
  });

  it('a newer Robin found at start: a banner that stays, «Aggiorna» to Impostazioni', async () => {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    const close = vi.fn(() => Promise.resolve());
    const check = vi.fn(() =>
      Promise.resolve({ version: '0.2.0', currentVersion: '0.1.0', install: vi.fn(), close }),
    );
    hoisted.check = check;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('È disponibile Robin 0.2.0'),
    );
    const go = [...document.querySelectorAll('a')].find((a) => a.textContent === 'Aggiorna');
    expect(go?.getAttribute('href')).toBe('#/impostazioni');
    // Impostazioni opens on its updates card, title focused (16 Dec 2026: no side menu), with
    // the same offer, ready to install, without a second call.
    go?.click();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Installa e riavvia'));
    expect(location.hash).toBe('#/impostazioni');
    await vi.waitFor(() => {
      expect(document.activeElement?.tagName).toBe('H2');
      expect(document.activeElement?.textContent).toBe('Aggiornamenti');
    });
    expect(document.body.textContent).toContain('È disponibile Robin 0.2.0');
    expect(check).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
  });
});

describe('showShellDemo: the top selector (#67)', () => {
  it('keeps the open tab of the apartment chosen', async () => {
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/bollette');
    await showShellDemo(true);
    const select = await vi.waitFor(() => {
      const found = document.querySelector('select');
      if (found === null || !found.querySelector('option[value="demo-2"]'))
        throw new Error('no selector');
      return found;
    });
    select.value = 'demo-2';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(location.hash).toBe('#/appartamenti/demo-2/bollette');
  });
});

describe('showShellDemo: «Condominio», the keyboard after a write (review I1 of d30/admin)', () => {
  it('stays on the card «Amministratore» after its writes, on «Fornitori» after one of its own', async () => {
    // The reading at start finds nothing: the frame is not drawn again under the test.
    hoisted.inbox = () =>
      Promise.resolve({
        status: 'read',
        registered: [],
        waiting: 0,
        trashed: 0,
        filed: 0,
        emptyFiles: [],
        skipped: [],
      });
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/condominio');
    await showShellDemo(true);
    const card = (): HTMLElement => {
      const found = [...document.querySelectorAll<HTMLElement>('section.card')].find(
        (c) => c.querySelector(':scope > h3')?.textContent === 'Amministratore',
      );
      if (found === undefined) throw new Error('no card');
      return found;
    };
    const suppliers = (): HTMLElement => {
      const found = document.querySelector<HTMLElement>('.condo-suppliers');
      if (found === null) throw new Error('no suppliers');
      return found;
    };
    const remove = (within: HTMLElement): void => {
      within.querySelector<HTMLButtonElement>('.row-menu-button')?.click();
      [...within.querySelectorAll<HTMLButtonElement>('.row-menu-item')]
        .find((b) => b.textContent === 'Togli')
        ?.click();
    };
    await vi.waitFor(() => expect(card().textContent).toContain('Studio Ferri'));
    const frame = document.querySelector('main');
    // Read again in place: never the grey boxes of a page that loads.
    const drawn: string[] = [];
    const watch = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement) drawn.push(node.className);
        }
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });

    remove(card());
    await vi.waitFor(() => expect(card().textContent).toContain('Non è ancora nella rubrica.'));
    expect(document.activeElement).toBe(card().querySelector('h3'));

    card().querySelector<HTMLButtonElement>('button')?.click();
    const name = document.querySelector<HTMLInputElement>('#amm-nome');
    if (name === null) throw new Error('no panel');
    name.value = 'Studio Prova';
    name.closest('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(card().textContent).toContain('Studio Prova'));
    expect(document.activeElement).toBe(card().querySelector('h3'));

    remove(suppliers());
    await vi.waitFor(() => expect(suppliers().textContent).toContain('Nessun contatto.'));
    expect(document.activeElement).toBe(suppliers().querySelector('h2'));
    watch.disconnect();
    expect(drawn.filter((name) => name.includes('placeholder'))).toEqual([]);
    // The whole frame was never drawn again in between: the focus above is the tab's own.
    expect(document.querySelector('main')).toBe(frame);
  });
});

describe('showShellDemo: «Nuovo contratto» (choice 5, R602)', () => {
  it('is in the Inquilini bar, right of «Aggiungi inquilino», not in the head, and opens the renewal', async () => {
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/inquilini');
    await showShellDemo(true);
    const bar = () =>
      [...document.querySelectorAll<HTMLButtonElement>('.settlement-bar > button')].map(
        (b) => b.textContent,
      );
    await vi.waitFor(() => expect(bar()).toEqual(['Aggiungi inquilino', 'Nuovo contratto']));
    const head = document.querySelector('.apartment-head') as HTMLElement;
    expect(head.textContent).not.toContain('Nuovo contratto');
    [...document.querySelectorAll<HTMLButtonElement>('.settlement-bar > button')]
      .find((b) => b.textContent === 'Nuovo contratto')
      ?.click();
    await vi.waitFor(() =>
      expect(document.querySelector('.over-panel h2')?.textContent).toMatch(/^Nuovo contratto · /),
    );
  });

  it('opened before the reading of Da_smistare ends, it keeps what was typed; the data are read again once when it closes (R605)', async () => {
    let release = (): void => undefined;
    hoisted.inbox = () =>
      new Promise((resolve) => {
        release = () =>
          resolve({
            status: 'read',
            registered: [],
            waiting: 1,
            trashed: 0,
            filed: 0,
            emptyFiles: [],
            skipped: [],
          });
      });
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/inquilini');
    await showShellDemo(true);
    const open = () =>
      [...document.querySelectorAll<HTMLButtonElement>('.settlement-bar > button')].find(
        (b) => b.textContent === 'Nuovo contratto',
      );
    await vi.waitFor(() => expect(open()).toBeDefined());
    const opener = open();
    // The drawings of this frame from now on (each puts a new skip link): a reading of the data
    // draws it twice, when it starts and when it ends.
    let draws = 0;
    const frame = document.body.firstElementChild;
    if (frame === null) throw new Error('no frame');
    const watch = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement && node.classList.contains('skip')) draws += 1;
        }
      }
    });
    watch.observe(frame, { childList: true });
    opener?.click();
    // The reading ends while the panel is still reading its choices: the click is not lost.
    expect(document.querySelector('.over-panel h2')).toBeNull();
    release();
    await vi.waitFor(() => expect(document.querySelector('.over-panel h2')).not.toBeNull());
    const panel = document.querySelector('.over-panel');
    const field = panel?.querySelector<HTMLInputElement>('input:not([type=checkbox])');
    if (field == null) throw new Error('no field');
    field.value = 'scritto a metà';
    // The reading found something (without the fix the frame is drawn again within this wait,
    // and the panel is gone): the page is not drawn again.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.querySelector('.over-panel')).toBe(panel);
    expect([field.isConnected, field.value]).toEqual([true, 'scritto a metà']);
    expect(open()).toBe(opener);
    expect(draws).toBe(0);
    // «Annulla»: the reading that waited runs now, once.
    [...(panel?.querySelectorAll('button') ?? [])]
      .find((b) => b.textContent === 'Annulla')
      ?.click();
    expect(document.querySelector('.over-panel')).toBeNull();
    // Drawn again with the data read: the button is a new one.
    await vi.waitFor(() => {
      expect(draws).toBe(2);
      expect(open()).toBeDefined();
      expect(open()).not.toBe(opener);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(draws).toBe(2);
    watch.disconnect();
  });

  it('a panel inside something hidden does not hold the reading; a shown one does (R605, review round 1)', async () => {
    let release = (): void => undefined;
    hoisted.inbox = () =>
      new Promise((resolve) => {
        release = () =>
          resolve({
            status: 'read',
            registered: [],
            waiting: 1,
            trashed: 0,
            filed: 0,
            emptyFiles: [],
            skipped: [],
          });
      });
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/inquilini');
    await showShellDemo(true);
    await vi.waitFor(() =>
      expect(document.querySelector('.settlement-bar > button')).not.toBeNull(),
    );
    const frame = document.body.firstElementChild;
    if (frame === null) throw new Error('no frame');
    let draws = 0;
    const watch = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement && node.classList.contains('skip')) draws += 1;
        }
      }
    });
    watch.observe(frame, { childList: true });
    // The panel of a tab that was left: in the page, not in sight.
    const left = document.createElement('div');
    left.hidden = true;
    left.append(Object.assign(document.createElement('div'), { className: 'settle-panel' }));
    // One in sight, which holds the reading until it goes.
    const shown = Object.assign(document.createElement('div'), { className: 'settle-panel' });
    frame.append(left, shown);
    release();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(draws).toBe(0);
    shown.remove();
    await vi.waitFor(() => expect(draws).toBeGreaterThan(0));
    watch.disconnect();
  });
});

describe('showShellDemo: a panel opens under what opens it (VISUAL-9)', () => {
  const barButton = (text: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll<HTMLButtonElement>('.settlement-bar > button')].find(
      (b) => b.textContent === text,
    );
  const bar = (): Element | null => document.querySelector('main > .page > .settlement-bar');
  const panels = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.over-panel')];
  /** The panel with this title, once it is open. */
  const opened = async (title: RegExp): Promise<HTMLElement> => {
    await vi.waitFor(() =>
      expect(document.querySelector('.over-panel h2')?.textContent).toMatch(title),
    );
    return panels()[0] as HTMLElement;
  };
  /** «Inquilini» of the trial folder, with a reading at start that finds nothing. */
  const tenantsTab = async (): Promise<void> => {
    hoisted.inbox = () =>
      Promise.resolve({
        status: 'read',
        registered: [],
        waiting: 0,
        trashed: 0,
        filed: 0,
        emptyFiles: [],
        skipped: [],
      });
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/inquilini');
    await showShellDemo(true);
    await vi.waitFor(() => expect(barButton('Nuovo contratto')).toBeDefined());
  };
  /** Another lease year: the tab is drawn again, with a new bar. */
  const otherYear = async (): Promise<void> => {
    const before = bar();
    const year = before?.querySelector('select');
    const other = [...(year?.options ?? [])].find((o) => !o.selected);
    if (year == null || other === undefined) throw new Error('no other lease year');
    year.value = other.value;
    year.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      expect(bar()).not.toBeNull();
      expect(bar()).not.toBe(before);
    });
    expect(bar()?.querySelector('select')?.value).toBe(other.value);
  };

  it.each([
    ['Aggiungi inquilino', /^Aggiungi inquilino$/],
    ['Nuovo contratto', /^Nuovo contratto · /],
  ])('«%s» opens right after the bar and before the table', async (name, title) => {
    await tenantsTab();
    barButton(name)?.click();
    const panel = await opened(title);
    expect(bar()?.nextElementSibling).toBe(panel);
    const list = document.querySelector('main > .page > :is(.table-wrap, .empty-state)');
    if (list === null) throw new Error('no list');
    expect(panel.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(document.activeElement).toBe(panel.querySelector('h2'));
  });

  it('stays open under the new bar, with what was typed, when the lease year changes; a reading that waits for it still waits (R605)', async () => {
    let release = (): void => undefined;
    hoisted.inbox = () =>
      new Promise((resolve) => {
        release = () =>
          resolve({
            status: 'read',
            registered: [],
            waiting: 1,
            trashed: 0,
            filed: 0,
            emptyFiles: [],
            skipped: [],
          });
      });
    history.replaceState(null, '', '/?prova#/appartamenti/demo-1/inquilini');
    await showShellDemo(true);
    await vi.waitFor(() => expect(barButton('Aggiungi inquilino')).toBeDefined());
    barButton('Aggiungi inquilino')?.click();
    const panel = await opened(/^Aggiungi inquilino$/);
    const field = panel.querySelector<HTMLInputElement>('input:not([type=checkbox])');
    if (field === null) throw new Error('no field');
    field.value = 'scritto a metà';
    // The drawings of the frame from now on (each puts a new skip link).
    let draws = 0;
    const frame = document.body.firstElementChild;
    if (frame === null) throw new Error('no frame');
    const watch = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement && node.classList.contains('skip')) draws += 1;
        }
      }
    });
    watch.observe(frame, { childList: true });
    // The reading at start finds something while the panel is open: the frame waits for it.
    release();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(draws).toBe(0);
    const changed = otherYear();
    // Also while the tab reads the other year: never out of the page, or the frame would be
    // drawn again and the panel lost.
    expect(panel.isConnected).toBe(true);
    await changed;
    expect(panels()).toEqual([panel]);
    expect(bar()?.nextElementSibling).toBe(panel);
    expect([field.isConnected, field.value]).toEqual([true, 'scritto a metà']);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(draws).toBe(0);
    watch.disconnect();
  });

  it('closed with «Annulla», it does not come back when the tab is drawn again; the focus goes back to its button', async () => {
    await tenantsTab();
    const opener = barButton('Aggiungi inquilino');
    opener?.focus();
    opener?.click();
    const panel = await opened(/^Aggiungi inquilino$/);
    expect(bar()?.nextElementSibling).toBe(panel);
    [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Annulla')?.click();
    expect(panels()).toEqual([]);
    expect(document.activeElement).toBe(opener);
    await otherYear();
    expect(panels()).toEqual([]);
  });

  it('left open on another tab, it is not there on the way back', async () => {
    await tenantsTab();
    barButton('Aggiungi inquilino')?.click();
    await opened(/^Aggiungi inquilino$/);
    location.hash = '#/appartamenti/demo-1/affitti';
    await vi.waitFor(() => expect(barButton('Nuovo contratto')).toBeUndefined());
    expect(panels()).toEqual([]);
    location.hash = '#/appartamenti/demo-1/inquilini';
    await vi.waitFor(() => expect(barButton('Nuovo contratto')).toBeDefined());
    await otherYear();
    expect(panels()).toEqual([]);
  });

  it('a second panel takes the place of the first: one panel, under the bar, also after a drawing', async () => {
    await tenantsTab();
    barButton('Aggiungi inquilino')?.click();
    await opened(/^Aggiungi inquilino$/);
    barButton('Nuovo contratto')?.click();
    const second = await opened(/^Nuovo contratto · /);
    expect(panels()).toEqual([second]);
    expect(bar()?.nextElementSibling).toBe(second);
    await otherYear();
    expect(panels()).toEqual([second]);
    expect(bar()?.nextElementSibling).toBe(second);
  });

  it('the pencil of the head, above the tab, keeps its panel over the tab, not under the bar of «Inquilini»', async () => {
    await tenantsTab();
    document.querySelector<HTMLButtonElement>('.apartment-head .head-edit button')?.click();
    const panel = await opened(/^Modifica/);
    const page = (): Element | null => document.querySelector('main > .page');
    expect(page()?.previousElementSibling).toBe(panel);
    expect(panel.previousElementSibling?.classList.contains('tabs')).toBe(true);
    await otherYear();
    expect(panels()).toEqual([panel]);
    expect(page()?.previousElementSibling).toBe(panel);
  });

  it('the pencil of a tenant, in the head of the page, opens its panel right under that head', async () => {
    await tenantsTab();
    document.querySelector<HTMLAnchorElement>('.tenants-table a[href*="/inquilini/"]')?.click();
    const pencil = (): HTMLButtonElement | null =>
      document.querySelector('.tenant-head .head-edit button');
    await vi.waitFor(() => expect(pencil()).not.toBeNull());
    pencil()?.click();
    const panel = await opened(/^Modifica/);
    expect(document.querySelector('main > .page > .tenant-head')?.nextElementSibling).toBe(panel);
    expect(document.activeElement).toBe(panel.querySelector('h2'));
  });
});

describe('showShellDemo: the filters of Cronologia (R560)', () => {
  it('a filter on an apartment that is no longer there goes back to «Tutti»', async () => {
    await group();
    const store = new TauriStore(ROOT, fs);
    let n = 0;
    const apartment = {
      id: 'ap-x',
      v: 1,
      name: 'Appartamento X',
      locatore: 'Locatore',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    };
    await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'apartment.create',
        apartmentId: 'ap-x',
        summary: 'Aggiunto un appartamento.',
        changes: [{ path: recordPath('apartment', 'ap-x'), before: undefined, after: apartment }],
      },
      () => '2026-11-14T10:00:00.000Z',
      () => `x-${String(n++)}`,
    );
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    // R562: the old address still opens the page.
    history.replaceState(null, '', '/#/notifiche');
    await showShellDemo(false, { store, folder: ROOT, userId: 'u-1' });
    const pill = (name: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('.log-filters .chip-toggle')].find(
        (b) => b.textContent === name,
      );
    await vi.waitFor(() => {
      if (pill('Appartamento X') === undefined) throw new Error('no pill yet');
    });
    // R562: the filters are behind «Filtra»; the panel stays open over the new drawing.
    document.querySelector<HTMLButtonElement>('.log-filter-open')?.click();
    pill('Appartamento X')?.click();
    await vi.waitFor(() =>
      expect(pill('Appartamento X')?.getAttribute('aria-pressed')).toBe('true'),
    );
    expect(document.querySelector<HTMLElement>('.log-filter-panel')?.hidden).toBe(false);
    expect(document.querySelector('.log-chip')?.firstChild?.textContent).toBe('Appartamento X');
    expect(document.querySelector('.log-filter-open')?.textContent).toBe('Filtra (1)');
    // Its creation undone from its row: the apartment goes, and its filter with it.
    const menu = document.querySelector<HTMLButtonElement>('.log-row .row-menu-button');
    menu?.click();
    [...(menu?.parentElement?.querySelectorAll<HTMLButtonElement>('.row-menu-item') ?? [])]
      .find((b) => b.textContent === 'Annulla')
      ?.click();
    await vi.waitFor(() => {
      expect(pill('Appartamento X')).toBeUndefined();
      expect(pill('Tutti')?.getAttribute('aria-pressed')).toBe('true');
    });
    // Drawn again after the undo, not after a choice in it: the panel is closed.
    expect(document.querySelector<HTMLElement>('.log-filter-panel')?.hidden).toBe(true);
  });
});

// Plan 97 Task 4: the steps 2–5 of «Inizia da zero», a strip over the pages of the frame.
describe('showShellDemo: the steps of «Inizia da zero»', () => {
  const label = () => document.querySelector('.setup-strip-label')?.textContent;
  const later = () =>
    [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Lo faccio dopo',
    ) as HTMLButtonElement;
  const step = () => (JSON.parse(hoisted.saved ?? '{}') as { setupStep?: unknown }).setupStep;
  /** A first apartment in the group, as «Aggiungi appartamento» writes it. */
  async function apartment(): Promise<void> {
    await commitChange(
      new TauriStore(ROOT, fs),
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Prova',
        changes: [
          {
            path: recordPath('apartment', 'apt-1'),
            before: undefined,
            after: {
              v: 1,
              rev: 1,
              id: 'apt-1',
              name: 'Bilocale',
              locatore: 'user1',
              posti: 2,
              annualitaStart: { month: 10, day: 1 },
            },
          },
        ],
      },
      () => '2026-11-13T10:00:00.000Z',
      () => 'op-apt',
    );
  }
  let ops = 0;
  /** A bill of the apartment apt-1, as the reading of a PDF or «Aggiungi bolletta» writes it. */
  async function bill(): Promise<void> {
    await commitChange(
      new TauriStore(ROOT, fs),
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Prova',
        changes: [
          {
            path: recordPath('bill', 'bill-1'),
            before: undefined,
            after: {
              v: 1,
              rev: 1,
              id: 'bill-1',
              apartmentId: 'apt-1',
              category: 'gas',
              supplier: 'Fornitore Gas',
              periodStart: '2026-10-01',
              periodEnd: '2026-10-31',
              amount: 5000,
              includedInConguaglio: true,
              sharedWithTenants: true,
            },
          },
        ],
      },
      () => '2026-11-13T10:00:00.000Z',
      () => `op-bill-${String(ops++)}`,
    );
  }
  /** Holds the reading of Da_smistare at start; `release` ends it saying one PDF is waiting. */
  function holdInbox(): { release: () => void } {
    let release = (): void => undefined;
    const held = new Promise<unknown>((resolve) => {
      release = () =>
        resolve({
          status: 'read',
          registered: [],
          waiting: 1,
          trashed: 0,
          filed: 0,
          emptyFiles: [],
          skipped: [],
        });
    });
    hoisted.inbox = () => held;
    return { release: () => release() };
  }
  const named = (text: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent === text) as
      HTMLButtonElement | undefined;
  const ready = () => document.querySelector('h2')?.textContent === 'Robin è pronto';
  async function open(setupStep?: unknown): Promise<void> {
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1', setupStep });
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/home');
    await showShellDemo(false);
  }

  it('step 2 on a new group; «Lo faccio dopo» with no apartment passes 3–5: 01d, then the Home', async () => {
    await group();
    await open(2);
    await vi.waitFor(() => expect(label()).toBe('PASSO 2 DI 5 · APPARTAMENTO'));
    const strip = document.querySelector('.setup-strip') as HTMLElement;
    expect(strip.closest('main')).not.toBeNull();
    expect(strip.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti');
    later().click();
    await vi.waitFor(() =>
      expect(document.querySelector('h2')?.textContent).toBe('Robin è pronto'),
    );
    expect(document.querySelector('.ready-list li')?.textContent).toBe(
      '0 appartamenti, 0 inquilini',
    );
    expect(document.activeElement).toBe(document.querySelector('h2'));
    await vi.waitFor(() => expect(step()).toBe('done'));
    const home = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Vai alla Home',
    ) as HTMLButtonElement;
    home.click();
    await vi.waitFor(() => expect(document.querySelector('main')).not.toBeNull());
    expect(location.hash).toBe('#/home');
    expect(document.querySelector('.setup-strip')).toBeNull();
    expect(document.querySelector('.first-run')).toBeNull();
  });

  it('step 5 on the Home with one apartment to import into: the strip imports, once (choice 16)', async () => {
    await group();
    await apartment();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    const run = await vi.waitFor(() => {
      const found = named('Importa le bollette');
      if (found === undefined || found.hidden) throw new Error('no import in the strip');
      return found;
    });
    expect(document.querySelector<HTMLElement>('.setup-strip a')?.hidden).toBe(true);
    run.click();
    run.dispatchEvent(new MouseEvent('click', { detail: 2 }));
    run.click();
    await vi.waitFor(() => expect(hoisted.picks).toBe(1));
    // Elsewhere, the way to the Home instead.
    location.hash = '#/scadenze';
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLElement>('.setup-strip a')?.hidden).toBe(false),
    );
    expect(named('Importa le bollette')?.hidden).toBe(true);
  });

  it('step 5 on the Home with two apartments to import into: no button in the strip (choice 16)', async () => {
    await group();
    await apartment();
    await commitChange(
      new TauriStore(ROOT, fs),
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Prova',
        changes: [
          {
            path: recordPath('apartment', 'apt-2'),
            before: undefined,
            after: {
              v: 1,
              rev: 1,
              id: 'apt-2',
              name: 'Trilocale',
              locatore: 'user1',
              posti: 3,
              annualitaStart: { month: 10, day: 1 },
            },
          },
        ],
      },
      () => '2026-11-13T10:00:00.000Z',
      () => 'op-apt-2',
    );
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    // The Home offers one import per apartment; the strip none.
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('Le bollette dell’anno in corso'),
    );
    expect(named('Importa le bollette')?.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>('.setup-strip a')?.hidden).toBe(true);
    expect(named('Lo faccio dopo')?.hidden).toBe(false);
  });

  it('a step already done is passed and saved; «Lo faccio dopo» goes on, the focus kept', async () => {
    await group();
    await apartment();
    await open(2);
    await vi.waitFor(() => expect(label()).toBe('PASSO 3 DI 5 · INQUILINI'));
    await vi.waitFor(() => expect(step()).toBe(3));
    const strip = document.querySelector('.setup-strip') as HTMLElement;
    expect(strip.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti/apt-1/inquilini');
    const button = later();
    button.focus();
    button.click();
    await vi.waitFor(() => expect(label()).toBe('PASSO 4 DI 5 · ESTRATTO CONTO'));
    await vi.waitFor(() => expect(step()).toBe(4));
    expect(document.activeElement).toBe(button);
    // On another page the strip is the same, over the content.
    location.hash = '#/scadenze';
    await vi.waitFor(() =>
      expect(document.querySelector('main h1')?.textContent).toContain('Scadenze'),
    );
    expect(label()).toBe('PASSO 4 DI 5 · ESTRATTO CONTO');
  });

  it('at a restart the step saved goes on; without a step, or done, no strip', async () => {
    await group();
    await apartment();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    // «Lo faccio dopo» on the last step: «Robin è pronto», and done.
    later().click();
    await vi.waitFor(() =>
      expect(document.querySelector('h2')?.textContent).toBe('Robin è pronto'),
    );
    await vi.waitFor(() => expect(step()).toBe('done'));
    for (const saved of [undefined, 'done']) {
      document.body.replaceChildren();
      vi.resetModules();
      ({ showShellDemo } = await import('../src/shell-demo'));
      await open(saved);
      await vi.waitFor(() => expect(document.querySelector('main')).not.toBeNull());
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(document.querySelector('.setup-strip')).toBeNull();
    }
  });

  it('in the browser only with ?prova and a step in the address, on an empty folder in memory', async () => {
    history.replaceState(null, '', '/?prova#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Cartella di prova'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(document.querySelector('.setup-strip')).toBeNull();
    document.body.replaceChildren();
    vi.resetModules();
    ({ showShellDemo } = await import('../src/shell-demo'));
    history.replaceState(null, '', '/?prova&passo=2#/home');
    await showShellDemo(true);
    await vi.waitFor(() => expect(label()).toBe('PASSO 2 DI 5 · APPARTAMENTO'));
    // Never in a release build.
    document.body.replaceChildren();
    await showShellDemo(false);
    expect(document.body.textContent).toBe('');
  });

  it('the last step done by itself: the page stays, the strip says so, the summary on a click', async () => {
    await group();
    await apartment();
    const inbox = holdInbox();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    const main = document.querySelector('main') as HTMLElement;
    main.focus();
    // The reading of Da_smistare registers a bill while the person is on the Home.
    await bill();
    inbox.release();
    await vi.waitFor(() => expect(label()).toBe('PRIMI PASSI COMPLETATI'));
    expect(ready()).toBe(false);
    expect(document.querySelector('.first-run')).toBeNull();
    expect(document.activeElement?.tagName).toBe('MAIN');
    expect(named('Lo faccio dopo')?.hidden).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    // Not done until the person opens the summary or closes the strip.
    expect(step()).toBe(5);
    named('Vedi il riepilogo')?.click();
    await vi.waitFor(() => expect(ready()).toBe(true));
    await vi.waitFor(() => expect(step()).toBe('done'));
  });

  it('done before a restart: the strip says so again; «Chiudi» ends it with no summary', async () => {
    await group();
    await apartment();
    await bill();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PRIMI PASSI COMPLETATI'));
    named('Chiudi')?.focus();
    named('Chiudi')?.click();
    await vi.waitFor(() => expect(step()).toBe('done'));
    expect(document.querySelector('.setup-strip')).toBeNull();
    expect(ready()).toBe(false);
    expect(document.activeElement?.tagName).toBe('MAIN');
  });

  it('«Aggiungi bolletta» in Bollette closes the step of the bills (review round 1, I2)', async () => {
    await group();
    await apartment();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    location.hash = '#/appartamenti/apt-1/bollette';
    await vi.waitFor(() => expect(named('Aggiungi bolletta')).toBeDefined());
    named('Aggiungi bolletta')?.click();
    const type = (id: string, value: string) => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    type('bolletta-fornitore', 'Fornitore Gas');
    type('bolletta-dal', '01/10/2026');
    type('bolletta-al', '31/10/2026');
    type('bolletta-importo', '50,00');
    const kind = document.getElementById('bolletta-tipo') as HTMLSelectElement;
    kind.value = 'gas';
    (document.querySelector('.bill-add-panel button[type="submit"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(label()).toBe('PRIMI PASSI COMPLETATI'));
    expect(location.hash).toBe('#/appartamenti/apt-1/bollette');
    expect(ready()).toBe(false);
  });

  it('the apartment undone during the steps: back to step 2, never «completati» on an empty group (N1)', async () => {
    await group();
    await apartment();
    const inbox = holdInbox();
    await open(3);
    await vi.waitFor(() => expect(label()).toBe('PASSO 3 DI 5 · INQUILINI'));
    // «Annulla» of the new apartment: the record deleted, then the data read again.
    const store = new TauriStore(ROOT, fs);
    const before = (await store.readJson(recordPath('apartment', 'apt-1'))) as Record<
      string,
      unknown
    >;
    await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Annullata',
        changes: [
          {
            path: recordPath('apartment', 'apt-1'),
            before,
            after: { ...before, rev: 2, deleted: true },
          },
        ],
      },
      () => '2026-11-13T10:00:00.000Z',
      () => 'op-undo',
    );
    inbox.release();
    await vi.waitFor(() => expect(label()).toBe('PASSO 2 DI 5 · APPARTAMENTO'));
    await vi.waitFor(() => expect(step()).toBe(2));
    expect(ready()).toBe(false);
  });

  it('the Home that stops loading: «Lo faccio dopo» on the last step goes to the Home, no 01d (R526 3)', async () => {
    await group();
    await apartment();
    const inbox = holdInbox();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    // The folder detached: the next reading of the data fails.
    hoisted.homeFails = true;
    inbox.release();
    await vi.waitFor(() => expect(named('Riprova')).toBeDefined());
    later().click();
    await vi.waitFor(() => expect(step()).toBe('done'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(ready()).toBe(false);
    expect(document.querySelector('main')).not.toBeNull();
    expect(location.hash).toBe('#/home');
  });

  it('01d at the end of the steps reads the Home again, not the data of before (final review M4)', async () => {
    await group();
    await apartment();
    const inbox = holdInbox();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    await bill();
    inbox.release();
    await vi.waitFor(() => expect(label()).toBe('PRIMI PASSI COMPLETATI'));
    // The folder stops answering after the last reading: 01d would show rows it cannot have.
    hoisted.homeFails = true;
    named('Vedi il riepilogo')?.click();
    await vi.waitFor(() => expect(step()).toBe('done'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(ready()).toBe(false);
    expect(location.hash).toBe('#/home');
  });

  it('back from 01d to the page of a row: a new page, the keyboard on its content (M3)', async () => {
    await group();
    await apartment();
    await open(5);
    await vi.waitFor(() => expect(label()).toBe('PASSO 5 DI 5 · BOLLETTE'));
    later().click();
    await vi.waitFor(() => expect(ready()).toBe(true));
    named('Vai alla Home')?.click();
    await vi.waitFor(() => expect(document.querySelector('main')).not.toBeNull());
    expect(document.activeElement?.tagName).toBe('MAIN');
    expect(location.hash).toBe('#/home');
  });
});

// Plan 104 Task 3: «Cartelle dei gruppi» in Impostazioni, inside the app.
describe('showShellDemo: «Cartelle dei gruppi»', () => {
  const B = '/Dropbox/Gruppo B';
  const COPY = '/Volumes/Disco/Gruppo';
  const made = async (root: string, workspaceId: string, name: string, id: string, who: string) => {
    fs.dirs.add(root);
    let n = 0;
    await createWorkspace(
      new TauriStore(root, fs),
      { workspaceId, name, user: { id, name: who } },
      [],
      () => '2026-11-13T10:00:00.000Z',
      () => `seed-${workspaceId}-${String(n++)}`,
    );
  };
  const entry = (
    folder: string,
    workspaceId: string,
    name: string,
    userId: string,
    userName: string,
  ) => ({
    folder,
    workspaceId,
    name,
    userId,
    userName,
  });
  const saved = () => JSON.parse(hoisted.saved ?? '{}') as Record<string, unknown>;
  const start = async () => {
    await made(ROOT, 'ws-1', 'Gruppo A', 'u-1', 'user1');
    await made(B, 'ws-2', 'Gruppo B', 'u-2', 'user2');
    hoisted.saved = JSON.stringify({
      folder: ROOT,
      userId: 'u-1',
      setupStep: 3,
      groups: [
        entry(ROOT, 'ws-1', 'Gruppo A', 'u-1', 'user1'),
        entry(B, 'ws-2', 'Gruppo B', 'u-2', 'user2'),
      ],
    });
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/impostazioni');
    await showShellDemo(false);
    await vi.waitFor(() => expect(document.body.textContent).toContain('Cartelle dei gruppi'));
  };
  const rowOf = (name: string) =>
    [...document.querySelectorAll('.settings .setting')].find(
      (r) => r.querySelector('.setting-name')?.textContent === name,
    ) as HTMLElement;
  const press = (row: string, label: string) =>
    [...rowOf(row).querySelectorAll('button')].find((b) => b.textContent === label)?.click();
  const toastText = () => document.querySelector('.toast-region')?.textContent ?? '';

  it('«Apri»: the other group opens and the window reloads', async () => {
    await start();
    press('Gruppo B', 'Apri');
    await vi.waitFor(() => expect(hoisted.reload).toHaveBeenCalledOnce());
    expect(saved()).toMatchObject({ folder: B, userId: 'u-2' });
    expect(saved()).not.toHaveProperty('setupStep');
    expect(saved().groups).toHaveLength(2);
  });

  const groupSelect = () =>
    document.querySelector<HTMLSelectElement>('.sidebar .group-pill select');
  const choose = (folder: string) => {
    const select = groupSelect() ?? expect.fail('no group selector');
    select.value = folder;
    select.dispatchEvent(new Event('change'));
  };

  it('the side bar selector: choosing «Gruppo B» opens it and reloads', async () => {
    await start();
    expect(groupSelect()?.value).toBe(ROOT);
    choose(B);
    await vi.waitFor(() => expect(hoisted.reload).toHaveBeenCalledOnce());
    expect(saved()).toMatchObject({ folder: B, userId: 'u-2' });
  });

  it('the side bar selector: a folder that is gone says why and stays on «Gruppo A»', async () => {
    await start();
    for (const key of [...fs.files.keys()]) if (key.startsWith(B)) fs.files.delete(key);
    for (const key of [...fs.dirs]) if (key.startsWith(B)) fs.dirs.delete(key);
    choose(B);
    await vi.waitFor(() =>
      expect(toastText()).toContain('Robin non raggiunge la cartella di «Gruppo B»'),
    );
    expect(hoisted.reload).not.toHaveBeenCalled();
    expect(saved()).toMatchObject({ folder: ROOT, userId: 'u-1' });
    await vi.waitFor(() => expect(document.activeElement).toBe(groupSelect()));
    expect(groupSelect()?.value).toBe(ROOT);
  });

  it('the side bar selector: a settings file that does not write says so and stays on «Gruppo A»', async () => {
    await start();
    const { tauriSettingsBackend } = await import('../src/machine-settings');
    const write = vi
      .spyOn(tauriSettingsBackend, 'writeText')
      .mockRejectedValue(new Error('read-only'));
    choose(B);
    await vi.waitFor(() =>
      expect(toastText()).toContain('Non è stato possibile salvare. Riprova tra poco.'),
    );
    write.mockRestore();
    expect(hoisted.reload).not.toHaveBeenCalled();
    expect(saved()).toMatchObject({ folder: ROOT, userId: 'u-1' });
    await vi.waitFor(() => expect(document.activeElement).toBe(groupSelect()));
    expect(groupSelect()?.value).toBe(ROOT);
  });

  it("the side bar selector goes after «Togli dall'elenco» of the other group", async () => {
    await start();
    expect(groupSelect()).not.toBeNull();
    press('Gruppo B', "Togli dall'elenco");
    [...document.querySelectorAll<HTMLButtonElement>('.payables-slot button')]
      .find((b) => b.textContent === "Togli dall'elenco")
      ?.click();
    await vi.waitFor(() => expect(groupSelect()).toBeNull());
  });

  it('«Apri» of a folder that is not there: says why, nothing changes', async () => {
    await start();
    for (const key of [...fs.files.keys()]) if (key.startsWith(B)) fs.files.delete(key);
    for (const key of [...fs.dirs]) if (key.startsWith(B)) fs.dirs.delete(key);
    press('Gruppo B', 'Apri');
    await vi.waitFor(() =>
      expect(toastText()).toContain('Robin non raggiunge la cartella di «Gruppo B»'),
    );
    expect(saved()).toMatchObject({ folder: ROOT, userId: 'u-1' });
    expect(hoisted.reload).not.toHaveBeenCalled();
  });

  it('«Cambia posizione» of the open group, to a copy of the same group: saved and reloaded', async () => {
    await start();
    await made(COPY, 'ws-1', 'Gruppo A', 'u-1', 'user1');
    hoisted.pick = COPY;
    press('Gruppo A', 'Cambia posizione');
    await vi.waitFor(() => expect(hoisted.reload).toHaveBeenCalledOnce());
    expect(saved().folder).toBe(COPY);
    expect((saved().groups as { folder: string }[]).map((g) => g.folder)).toEqual([COPY, B]);
  });

  it('«Cambia posizione» to the folder of another group: refused, nothing saved', async () => {
    await start();
    const before = hoisted.saved;
    hoisted.pick = B;
    press('Gruppo A', 'Cambia posizione');
    await vi.waitFor(() =>
      expect(toastText()).toContain(
        "Questa cartella è già nell'elenco come «Gruppo B»: aprila da lì.",
      ),
    );
    expect(hoisted.saved).toBe(before);
    expect(hoisted.reload).not.toHaveBeenCalled();
  });

  it('«Cambia posizione» to a folder that holds another group, not listed: refused', async () => {
    await start();
    await made('/Dropbox/Altro', 'ws-9', 'Gruppo B', 'u-9', 'user2');
    const before = hoisted.saved;
    hoisted.pick = '/Dropbox/Altro';
    press('Gruppo A', 'Cambia posizione');
    await vi.waitFor(() =>
      expect(toastText()).toContain(
        'Questa cartella contiene un altro gruppo («Gruppo B»). Scegli la cartella di «Gruppo A».',
      ),
    );
    expect(hoisted.saved).toBe(before);
  });

  it('«Cambia posizione» with the dialog cancelled: nothing happens', async () => {
    await start();
    const before = hoisted.saved;
    press('Gruppo A', 'Cambia posizione');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(hoisted.saved).toBe(before);
    expect(toastText()).toBe('');
    expect(hoisted.reload).not.toHaveBeenCalled();
  });

  it('«Cambia posizione» of another group: saved for it, no reload', async () => {
    await start();
    await made(COPY, 'ws-2', 'Gruppo B', 'u-2', 'user2');
    hoisted.pick = COPY;
    press('Gruppo B', 'Cambia posizione');
    await vi.waitFor(() =>
      expect(toastText()).toContain('Nuova posizione salvata per «Gruppo B».'),
    );
    expect(saved().folder).toBe(ROOT);
    expect((saved().groups as { folder: string }[]).map((g) => g.folder)).toEqual([ROOT, COPY]);
    expect(hoisted.reload).not.toHaveBeenCalled();
  });

  it('the Home that does not read: «Cerca la cartella spostata» opens the dialog and moves the open group', async () => {
    hoisted.homeFails = true;
    await start();
    location.hash = '#/home';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    const search = () =>
      [...document.querySelectorAll('.page-error button')].find(
        (b) => b.textContent === 'Cerca la cartella spostata',
      ) as HTMLButtonElement | undefined;
    await vi.waitFor(() => expect(search(), document.body.textContent ?? '').toBeDefined());
    // Refused: a folder that holds another group is said in a toast.
    hoisted.pick = B;
    search()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('già nell'));
    expect(hoisted.reload).not.toHaveBeenCalled();
    await made(COPY, 'ws-1', 'Gruppo A', 'u-1', 'user1');
    hoisted.pick = COPY;
    search()?.click();
    await vi.waitFor(() => expect(hoisted.reload).toHaveBeenCalledOnce());
    expect(saved().folder).toBe(COPY);
  });

  it("«Togli dall'elenco»: the entry goes, the folder of the group is not touched", async () => {
    await start();
    const files = [...fs.files.keys()].filter((k) => k.startsWith(B)).length;
    press('Gruppo B', "Togli dall'elenco");
    [...document.querySelectorAll<HTMLButtonElement>('.payables-slot button')]
      .find((b) => b.textContent === "Togli dall'elenco")
      ?.click();
    await vi.waitFor(() =>
      expect(toastText()).toContain("Cartella tolta dall'elenco: i file restano dove sono."),
    );
    expect(saved()).toMatchObject({ folder: ROOT, userId: 'u-1' });
    expect((saved().groups as { folder: string }[]).map((g) => g.folder)).toEqual([ROOT]);
    expect([...fs.files.keys()].filter((k) => k.startsWith(B)).length).toBe(files);
  });

  it('«Aggiungi cartella»: the first start, in the other-folder form, after a reload', async () => {
    await start();
    const reload = vi.fn();
    vi.spyOn(location, 'reload').mockImplementation(reload);
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent === 'Aggiungi cartella')
      ?.click();
    expect(location.hash).toBe('#primo-avvio-altra');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('«Cambia posizione» of a group that went from the list meanwhile: says so, saves nothing new', async () => {
    await start();
    await made(COPY, 'ws-2', 'Gruppo B', 'u-2', 'user2');
    hoisted.pick = COPY;
    hoisted.onPick = () => {
      const now = saved();
      hoisted.saved = JSON.stringify({
        ...now,
        groups: (now.groups as { folder: string }[]).filter((g) => g.folder !== B),
      });
    };
    press('Gruppo B', 'Cambia posizione');
    await vi.waitFor(() => expect(toastText()).toContain("non è più nell'elenco"));
    expect(toastText()).not.toContain('Nuova posizione salvata');
  });

  it('two open-group twins are told apart by the short path', async () => {
    await start();
    await made(COPY, 'ws-2', 'Gruppo A', 'u-2', 'user2');
    const now = saved();
    hoisted.saved = JSON.stringify({
      ...now,
      groups: [...(now.groups as object[]), entry(COPY, 'ws-9', 'Gruppo A', 'u-2', 'user2')],
    });
    location.hash = '#/home';
    location.hash = '#/impostazioni';
    await vi.waitFor(() =>
      expect(
        [...document.querySelectorAll('.settings .setting-name')].map((n) => n.textContent),
      ).toContain('Gruppo A (Disco › Gruppo)'),
    );
    expect(rowOf('Gruppo A (Dropbox › Gruppo)')).toBeDefined();
  });
});

// R583: «Controlla Da_smistare» on «Da rivedere» reads every Da_smistare again.
describe('showShellDemo: «Controlla Da_smistare» (R583)', () => {
  const INBOX = `${ROOT}/${apartmentFolder('Bilocale')}/Da_smistare`;
  const rescan = () => document.querySelector<HTMLButtonElement>('.rescan-button');
  const toastText = () => document.querySelector('.toast-region')?.textContent ?? '';
  const read = (waiting: number) => ({
    status: 'read',
    registered: [],
    waiting,
    trashed: 0,
    filed: 0,
    emptyFiles: [],
    skipped: [],
  });
  const off = () => rescan()?.getAttribute('aria-disabled') === 'true';
  const tip = () => rescan()?.parentElement?.querySelector('[role="tooltip"]')?.textContent;
  const settled = () => new Promise((done) => setTimeout(done, 30));
  // Read through a function: the compiler does not see the drawing that sets it.
  const drawn = () => hoisted.notifications;
  /** «Annulla» of a row of Cronologia, answered with `result`. */
  const undoFrom = async (page: string, result: string): Promise<void> => {
    hoisted.undo = () => Promise.resolve(result);
    hoisted.notifications = undefined;
    location.hash = page;
    await vi.waitFor(() => expect(hoisted.notifications).toBeDefined());
    await drawn()?.onUndo('op-apt');
  };
  /** Robin open and the start read, then a registration undone from Cronologia: its PDF is back. */
  async function undone(first: unknown = read(0)) {
    const inbox = vi.fn(() => Promise.resolve(first));
    hoisted.inbox = inbox;
    await open();
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    await undoFrom('#/cronologia', 'undone');
    document.querySelector('.toast-region')?.replaceChildren();
    return inbox;
  }
  async function open(before?: () => Promise<void>): Promise<void> {
    await group();
    await commitChange(
      new TauriStore(ROOT, fs),
      {
        profileId: 'u-1',
        kind: 'test',
        summary: 'Prova',
        changes: [
          {
            path: recordPath('apartment', 'apt-1'),
            before: undefined,
            after: {
              v: 1,
              rev: 1,
              id: 'apt-1',
              name: 'Bilocale',
              locatore: 'user1',
              posti: 2,
              annualitaStart: { month: 10, day: 1 },
            },
          },
        ],
      },
      () => '2026-11-13T10:00:00.000Z',
      () => 'op-apt',
    );
    await before?.();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    history.replaceState(null, '', '/#/da-rivedere');
    await showShellDemo(false);
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
  }

  it('a folder of an older data format: nothing read or written alone until «Aggiorna i dati» (audit SCREENS-1)', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    const inbox = vi.fn(() => Promise.resolve<unknown>({ ...read(0), trashed: 2 }));
    hoisted.inbox = inbox;
    const reviewDocs = vi.fn(() => Promise.resolve(DEMO_REVIEW));
    hoisted.reviewDocs = reviewDocs;
    const store = new TauriStore(ROOT, fs);
    await open(async () => {
      const workspace = (await store.readJson(WORKSPACE_PATH)) as object;
      await store.writeJsonAtomic(WORKSPACE_PATH, { ...workspace, schemaVersion: DATA_FORMAT - 1 });
    });
    const journal = await store.list('_app/journal');
    const raise = () =>
      [...document.querySelectorAll<HTMLButtonElement>('.banner button')].find(
        (b) => b.textContent === 'Aggiorna i dati',
      );
    await vi.waitFor(() => expect(raise()).toBeDefined());
    // The documents already waiting are still read for «Da rivedere».
    await vi.waitFor(() => expect(reviewDocs).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(inbox).not.toHaveBeenCalled();
    expect(await store.list('_app/journal')).toEqual(journal);
    // No error said: the banner says why.
    expect(toastText()).toBe('');

    raise()?.click();
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(toastText()).toContain('spostati nel Cestino'));
  });

  it('a damaged file of the change log is set aside from its banner, and the folder is writable again (STORE-4)', async () => {
    hoisted.inbox = vi.fn(() => Promise.resolve(read(0)));
    const name = '20261113T100100000Z-u9-zzz.json';
    // Not an operation. (Not an empty file: these tests load the modules again for each test, and
    // the error of a file that does not parse is then of another copy of the core's class.)
    await open(() => Promise.resolve(fs.put(`${ROOT}/_app/journal/${name}`, '{}')));
    const aside = () =>
      [...document.querySelectorAll<HTMLButtonElement>('.banner button')].find(
        (b) => b.textContent === 'Metti da parte',
      );
    await vi.waitFor(() => expect(aside()).toBeDefined());
    aside()?.click();
    await vi.waitFor(() => expect(document.querySelector('.banner-problem')).toBeNull());
    expect(toastText()).toContain('File messo da parte.');
    // Moved, not deleted.
    expect(fs.files.has(`${ROOT}/_app/journal/${name}`)).toBe(false);
    expect(fs.files.has(`${ROOT}/_app/journal-danneggiati/${name}`)).toBe(true);
  });

  it('is off while every Da_smistare is empty, and on when a PDF arrives and Robin is back in front', async () => {
    hoisted.inbox = vi.fn(() => Promise.resolve(read(0)));
    await open();
    await vi.waitFor(() => expect(off()).toBe(true));
    expect(tip()).toBe('Da_smistare è vuota');
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(off()).toBe(false));
    expect(tip()).toBe('Controlla Da_smistare');
  });

  it('says how many are new after an import from another folder too (UI audit B 8)', async () => {
    const inbox = vi.fn(() => Promise.resolve<unknown>(read(0)));
    hoisted.inbox = inbox;
    await open();
    hoisted.pdfs = {
      files: [{ name: 'altra.pdf', bytes: new TextEncoder().encode('%PDF altra') }],
      unreadable: 0,
    };
    inbox.mockImplementation(() => Promise.resolve(read(1)));
    location.hash = '#/appartamenti/apt-1/bollette';
    const importOther = () =>
      [...document.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent === 'Importa da un’altra cartella',
      );
    await vi.waitFor(() => expect(importOther()).toBeDefined());
    importOther()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('1 documento nuovo.'));
  });

  it('reads again, says how many are new, and never reads twice at once', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    const inbox = vi.fn(() => Promise.resolve<unknown>(read(0)));
    hoisted.inbox = inbox;
    await open();
    await vi.waitFor(() => expect(off()).toBe(false));
    // The reading at start.
    expect(inbox).toHaveBeenCalledOnce();

    rescan()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('Nessun documento nuovo.'));
    expect(inbox).toHaveBeenCalledTimes(2);

    inbox.mockImplementationOnce(() => Promise.resolve(read(1)));
    const before = rescan();
    rescan()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('1 documento nuovo.'));
    // Something new: the list is read and drawn again.
    await vi.waitFor(() => expect(rescan()).not.toBe(before));
    await vi.waitFor(() => expect(rescan()).not.toBeNull());

    let release = (): void => undefined;
    inbox.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve(read(3)))),
    );
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    rescan()?.click();
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(4));
    expect(rescan()?.getAttribute('aria-busy')).toBe('true');
    rescan()?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(inbox).toHaveBeenCalledTimes(4);
    release();
    await vi.waitFor(() => expect(toastText()).toContain('3 documenti nuovi.'));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));

    // A reading that stopped says only that, not «Nessun documento nuovo.», and in the strip at
    // the top of the page, which stays until closed (choice 3, R603).
    document.querySelector('.toast-region')?.replaceChildren();
    inbox.mockImplementationOnce(() => Promise.resolve({ ...read(0), status: 'refused' }));
    rescan()?.click();
    const strip = () => document.querySelector('.review-strip');
    await vi.waitFor(() => expect(strip()?.textContent).toContain('si è fermata'));
    expect(toastText()).not.toContain('Nessun documento nuovo.');
    expect(toastText()).not.toContain('si è fermata');
    // The message points to the strip, so it is said to everyone (round 1, I1).
    expect(toastText()).toContain('C’è 1 avviso in «Da rivedere».');
    // A second one adds nothing twice, and still says it; «×» closes it.
    document.querySelector('.toast-region')?.replaceChildren();
    inbox.mockImplementationOnce(() => Promise.resolve({ ...read(0), status: 'refused' }));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    rescan()?.click();
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(6));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    expect(strip()?.querySelectorAll('.banner-detail')).toHaveLength(1);
    await vi.waitFor(() => expect(toastText()).toContain('C’è 1 avviso in «Da rivedere».'));
    strip()?.querySelector<HTMLButtonElement>('button.icon-action')?.click();
    expect(strip()).toBeNull();
  });

  it('says what went to the trash, and lists what stays until a reading no longer finds it (R610)', async () => {
    fs.put(`${INBOX}/note.txt`, 'x');
    const inbox = vi.fn(() => Promise.resolve<unknown>(read(0)));
    hoisted.inbox = inbox;
    await open();
    // Not a PDF, but a file the reading lists: there is something to check.
    await vi.waitFor(() => expect(off()).toBe(false));
    const strip = () => document.querySelector('.review-strip');
    const left = (file: string) => [{ file, apartmentName: 'Uno', why: 'other' }];
    const press = async (result: unknown) => {
      await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
      document.querySelector('.toast-region')?.replaceChildren();
      inbox.mockImplementationOnce(() => Promise.resolve(result));
      rescan()?.click();
      await vi.waitFor(() => expect(toastText()).toContain('Nessun documento nuovo.'));
    };
    await press({ ...read(0), trashed: 28, skipped: left('note.txt') });
    expect(toastText()).toContain('28 PDF già registrati, spostati nel Cestino.');
    expect(toastText()).toContain('C’è 1 avviso in «Da rivedere».');
    expect(strip()?.textContent).toContain('note.txt (Uno)');
    await press({ ...read(0), skipped: left('altro.txt') });
    expect(strip()?.textContent).toContain('altro.txt (Uno)');
    expect(strip()?.textContent).not.toContain('note.txt');
    await press(read(0));
    expect(toastText()).not.toContain('avviso');
    expect(strip()).toBeNull();
  });

  it('keeps the strip across tabs and pages until it is closed, and writes nothing (choice 3)', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    const inbox = vi.fn(() => Promise.resolve<unknown>(read(0)));
    hoisted.inbox = inbox;
    await open();
    await vi.waitFor(() => expect(off()).toBe(false));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    const files = () => new Map([...fs.files].map(([path, bytes]) => [path, bytes.join(',')]));
    const before = files();
    inbox.mockImplementationOnce(() => Promise.resolve({ ...read(0), status: 'refused' }));
    rescan()?.click();
    const strip = () => document.querySelector('.review-strip');
    await vi.waitFor(() => expect(strip()).not.toBeNull());
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    // The warnings live in the session only: no file written or changed.
    expect(files()).toEqual(before);
    location.hash = '#/movimenti';
    await vi.waitFor(() =>
      expect(document.querySelector('.tabs [aria-current="page"]')?.getAttribute('href')).toBe(
        '#/movimenti',
      ),
    );
    await vi.waitFor(() => expect(strip()).not.toBeNull());
    location.hash = '#/cronologia';
    await vi.waitFor(() => expect(strip()).toBeNull());
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(strip()?.textContent).toContain('si è fermata'));
    strip()?.querySelector<HTMLButtonElement>('button.icon-action')?.click();
    expect(strip()).toBeNull();
    location.hash = '#/movimenti';
    await vi.waitFor(() =>
      expect(document.querySelector('.tabs [aria-current="page"]')?.getAttribute('href')).toBe(
        '#/movimenti',
      ),
    );
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
    expect(strip()).toBeNull();
    // Five pages drawn: about 1 s here, over the 5 s limit on a loaded Linux runner.
  }, 20_000);

  it('never undoes during a reading, nor reads during an undo (R610)', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    const steps: string[] = [];
    let release = (): void => undefined;
    const held = (name: string, result: unknown) => () => {
      steps.push(`${name} starts`);
      return new Promise<unknown>((resolve) => {
        release = () => {
          steps.push(`${name} ends`);
          resolve(result);
        };
      });
    };
    hoisted.inbox = held('reading', read(0));
    hoisted.undo = held('undo', 'refused');
    await open();
    await vi.waitFor(() => expect(steps).toEqual(['reading starts']));
    location.hash = '#/cronologia';
    await vi.waitFor(() => expect(hoisted.notifications).toBeDefined());
    const undone = hoisted.notifications?.onUndo('op-apt');
    await vi.waitFor(() => expect(toastText()).toContain('annulla appena ha finito'));
    await new Promise((done) => setTimeout(done, 20));
    expect(steps).toEqual(['reading starts']);
    release();
    await vi.waitFor(() => expect(steps).toHaveLength(3));
    // The other way: the button of «Da rivedere» during the undo.
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(off()).toBe(false));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    rescan()?.click();
    await new Promise((done) => setTimeout(done, 20));
    expect(steps).toHaveLength(3);
    release();
    await undone;
    await vi.waitFor(() => expect(steps).toHaveLength(5));
    release();
    expect(steps).toEqual([
      'reading starts',
      'reading ends',
      'undo starts',
      'undo ends',
      'reading starts',
      'reading ends',
    ]);
  });

  it('turns the button off after a reading at start that only emptied Da_smistare (R610)', async () => {
    fs.put(`${INBOX}/copia.pdf`, new TextEncoder().encode('%PDF copia'));
    let release = (): void => undefined;
    hoisted.inbox = () =>
      new Promise<unknown>((resolve) => {
        release = () => {
          fs.files.delete(`${INBOX}/copia.pdf`);
          resolve({ ...read(0), trashed: 1 });
        };
      });
    await open();
    await vi.waitFor(() => expect(off()).toBe(false));
    await new Promise((done) => setTimeout(done, 20));
    release();
    await vi.waitFor(() => expect(off()).toBe(true));
  });

  it('keeps on this computer what stays in Da_smistare, and points to it once (R610)', async () => {
    fs.put(`${INBOX}/note.txt`, 'x');
    await open();
    await vi.waitFor(() => expect(toastText()).toContain('C’è 1 avviso in «Da rivedere».'));
    const saved = JSON.parse(hoisted.saved ?? '{}') as { folder: string; leftovers: object };
    expect(saved.folder).toBe(ROOT);
    expect(Object.values(saved.leftovers)).toMatchObject([{ why: 'other' }]);
    expect(hoisted.saved).not.toContain('note.txt');
    document.querySelector('.toast-region')?.replaceChildren();
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    rescan()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('Nessun documento nuovo.'));
    expect(toastText()).not.toContain('avviso');
    expect(document.querySelector('.review-strip')?.textContent).toContain('note.txt (Bilocale)');
  });

  it('is busy during the reading at start, and stops with it', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    let release = (): void => undefined;
    const inbox = vi.fn(
      () => new Promise<unknown>((resolve) => (release = () => resolve(read(0)))),
    );
    hoisted.inbox = inbox;
    await open();
    expect(rescan()?.getAttribute('aria-busy')).toBe('true');
    rescan()?.click();
    release();
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    // The press during the reading at start did nothing.
    expect(inbox).toHaveBeenCalledOnce();
  });

  it('reads Da_smistare when «Da rivedere» is next opened after an undo brought a PDF back, never between the undos (VISUAL-12)', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    const inbox = vi.fn(() => Promise.resolve<unknown>(read(1)));
    hoisted.inbox = inbox;
    await open();
    // The reading of the start.
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    // Two registrations undone in a row from Cronologia: the PDFs are back, nothing is read.
    await undoFrom('#/cronologia', 'undone');
    await drawn()?.onUndo('op-apt');
    await settled();
    expect(inbox).toHaveBeenCalledTimes(1);
    // «Da rivedere» opened: one reading, as its button would start, and what it found is said.
    document.querySelector('.toast-region')?.replaceChildren();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(toastText()).toContain('1 documento nuovo.'));
    // Once: the page drawn again with the new data, and opened again, reads nothing more.
    await settled();
    location.hash = '#/cronologia';
    await settled();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
    await settled();
    expect(inbox).toHaveBeenCalledTimes(2);
    // An undo that brings no PDF back to Da_smistare leaves «Da rivedere» as it is.
    for (const result of ['undone-change', 'undone-not-moved', 'refused']) {
      await undoFrom('#/cronologia', result);
      location.hash = '#/da-rivedere';
      await vi.waitFor(() => expect(rescan()).not.toBeNull());
      await settled();
    }
    expect(inbox).toHaveBeenCalledTimes(2);
  }, 20_000);

  it('reads it also when «Da rivedere» is opened on «Movimenti» (review M1)', async () => {
    const inbox = await undone(read(1));
    location.hash = '#/movimenti';
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(toastText()).toContain('1 documento nuovo.'));
  });

  it('does not read it again after an import from another folder has read Da_smistare (review M2)', async () => {
    const inbox = await undone(read(1));
    hoisted.pdfs = {
      files: [{ name: 'altra.pdf', bytes: new TextEncoder().encode('%PDF altra') }],
      unreadable: 0,
    };
    location.hash = '#/appartamenti/apt-1/bollette';
    const importOther = () =>
      [...document.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent === 'Importa da un’altra cartella',
      );
    await vi.waitFor(() => expect(importOther()).toBeDefined());
    importOther()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('1 documento nuovo.'));
    expect(inbox).toHaveBeenCalledTimes(2);
    // The import is over: «Da rivedere» would read now, if something were still to read.
    await settled();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
    await settled();
    expect(inbox).toHaveBeenCalledTimes(2);
  });

  it('says nothing when the reading nobody asked for found nothing; the button still says so (review M2)', async () => {
    fs.put(`${INBOX}/nuova.pdf`, new TextEncoder().encode('%PDF nuova'));
    const inbox = await undone();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(rescan()?.hasAttribute('aria-busy')).toBe(false));
    await settled();
    expect(toastText()).toBe('');
    rescan()?.click();
    await vi.waitFor(() => expect(toastText()).toContain('Nessun documento nuovo.'));
    expect(inbox).toHaveBeenCalledTimes(3);
    // What that reading did is still said, without the count.
    await undoFrom('#/cronologia', 'undone');
    document.querySelector('.toast-region')?.replaceChildren();
    inbox.mockImplementation(() => Promise.resolve({ ...read(0), trashed: 1 }));
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(toastText()).toContain('Cestino'));
    expect(toastText()).not.toContain('Nessun documento nuovo.');
  });

  it('tries again at the next opening when that reading failed, never while the page stays (review M3)', async () => {
    const inbox = await undone();
    // The reading stops: the data are read and the page drawn again, and it is not tried again.
    let release = (): void => undefined;
    inbox.mockImplementation(
      () => new Promise((resolve) => (release = () => resolve({ ...read(0), status: 'refused' }))),
    );
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(inbox).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
    const before = rescan();
    release();
    await vi.waitFor(() => expect(rescan()).not.toBe(before));
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
    await settled();
    expect(inbox).toHaveBeenCalledTimes(2);
    // The next opening tries. It fails: the person is told, and the opening after it tries again.
    inbox.mockImplementation(() => Promise.reject(new Error('EIO')));
    location.hash = '#/cronologia';
    await settled();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() =>
      expect(toastText()).toContain('Robin non è riuscito a leggere Da_smistare.'),
    );
    await settled();
    expect(inbox).toHaveBeenCalledTimes(3);
    // Read at last, once.
    inbox.mockImplementation(() => Promise.resolve(read(1)));
    location.hash = '#/movimenti';
    await vi.waitFor(() => expect(toastText()).toContain('1 documento nuovo.'));
    await settled();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(rescan()).not.toBeNull());
    await settled();
    expect(inbox).toHaveBeenCalledTimes(4);
  }, 20_000);
});

// UI audit B 8: an import from another folder says how many documents are new, as «Controlla
// Da_smistare» does: both use one message.
describe('the message of a reading of Da_smistare', () => {
  it('says how many are new, and nothing of it when a reading stopped with none', async () => {
    const { scanSaid } = await import('../src/shell-demo');
    const read = {
      status: 'read',
      registered: [],
      waiting: 2,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    } as never;
    expect(scanSaid(read)).toContain('2 documenti nuovi.');
    const none = {
      status: 'read',
      registered: [],
      waiting: 0,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    } as never;
    expect(scanSaid(none)).toContain('Nessun documento nuovo.');
    // A reading that stopped does not know whether something is new: no count.
    const stopped = {
      status: 'refused',
      registered: [],
      waiting: 0,
      trashed: 0,
      filed: 0,
      emptyFiles: [],
      skipped: [],
    } as never;
    expect(scanSaid(stopped)).not.toContain('Nessun documento nuovo.');
  });
});

describe('«Da rivedere» while it loads, and when the movements fail (UI audit B 30, 39)', () => {
  async function at(hash: string): Promise<void> {
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    hoisted.inbox = () =>
      Promise.resolve({
        status: 'read',
        registered: [],
        waiting: 0,
        trashed: 0,
        filed: 0,
        emptyFiles: [],
        skipped: [],
      });
    history.replaceState(null, '', hash);
    await showShellDemo(false);
  }

  it('keeps the tabs of «Da rivedere» while the documents are read', async () => {
    hoisted.reviewDocs = () => new Promise(() => undefined);
    await at('/#/da-rivedere');
    // R606: the grey shapes of the document (preview and fields), the sentence for screen readers.
    await vi.waitFor(() =>
      expect(document.querySelectorAll('.review-body > .placeholder')).toHaveLength(2),
    );
    expect(
      [...document.querySelectorAll('main p.visually-hidden[role=status]')].map(
        (p) => p.textContent,
      ),
    ).toEqual(['Carico i documenti…']);
    expect(document.querySelector('.loading-robin')).toBeNull();
    expect(document.querySelector('nav.tabs [aria-current="page"]')?.textContent).toBe('Documenti');
  });

  it('documents that cannot be read: the tabs stay, the line is an alert, «Riprova» reads again (SCREENS-7)', async () => {
    hoisted.reviewDocs = () => Promise.reject(new Error('x'));
    await at('/#/da-rivedere');
    const alert = () => document.querySelector('main p.banner-error[role=alert]')?.textContent;
    await vi.waitFor(() =>
      expect(alert()).toBe('Non è stato possibile leggere i documenti da rivedere.'),
    );
    expect(document.querySelector('nav.tabs [aria-current="page"]')?.textContent).toBe('Documenti');
    hoisted.reviewDocs = () => Promise.resolve([]);
    const retry = [...document.querySelectorAll<HTMLButtonElement>('main button')].find(
      (b) => b.textContent === 'Riprova',
    );
    retry?.click();
    await vi.waitFor(() => expect(alert()).toBeUndefined());
    expect(document.querySelector('nav.tabs [aria-current="page"]')?.textContent).toBe('Documenti');
  });

  it('the chip of the other tab is the count of its list once read, not the one of the dashboard (R606 F, review round 2)', async () => {
    // The list shows what the dashboard does not count (here: three documents, none counted).
    hoisted.reviewDocs = () => Promise.resolve(DEMO_REVIEW);
    await at('/#/da-rivedere');
    const chip = () =>
      document.querySelector('nav.tabs a[data-tab="documenti"] .review-count')?.textContent;
    await vi.waitFor(() => expect(chip()).toBe(String(DEMO_REVIEW.length)));
    location.hash = '#/movimenti';
    await vi.waitFor(() =>
      expect(document.querySelector('nav.tabs [aria-current="page"]')?.textContent).toContain(
        'Movimenti',
      ),
    );
    expect(chip()).toBe(String(DEMO_REVIEW.length));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(chip()).toBe(String(DEMO_REVIEW.length));
  });

  it('a dashboard that changed after a list was read wins for the other tab: new work is not hidden (R606 F)', async () => {
    hoisted.review = { documents: 0, movements: 0 };
    let found = (): void => undefined;
    await group();
    hoisted.saved = JSON.stringify({ folder: ROOT, userId: 'u-1' });
    hoisted.tauri = true;
    // The reading of Da_smistare at start, which this test ends later.
    hoisted.inbox = () =>
      new Promise((resolve) => {
        found = () =>
          resolve({
            status: 'read',
            registered: [],
            waiting: 1,
            trashed: 0,
            filed: 0,
            emptyFiles: [],
            skipped: [],
          });
      });
    history.replaceState(null, '', '/#/movimenti');
    await showShellDemo(false);
    const chip = () =>
      document.querySelector('nav.tabs a[data-tab="movimenti"] .review-count')?.textContent;
    // The list of «Movimenti» is read: nothing waits.
    await vi.waitFor(() => {
      expect(document.querySelector('nav.tabs')).not.toBeNull();
      expect(document.querySelector('main .placeholder')).toBeNull();
    });
    expect(chip()).toBeUndefined();
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(document.querySelector('.rescan-button')).not.toBeNull());
    expect(chip()).toBeUndefined();
    // Something arrives meanwhile: the data read again count five movements.
    hoisted.review = { documents: 0, movements: 5 };
    found();
    await vi.waitFor(() => expect(chip()).toBe('5'));
  });

  it('the chip of «Movimenti» counts the rows an import set aside, listed on the page (audit BANK-1)', async () => {
    // Invented: one row held as a possible duplicate, and no movement to review.
    hoisted.setAside = [
      {
        statementId: 'st-1',
        row: 2,
        reason: 'possible-duplicate',
        apartmentName: 'Appartamento A',
        date: '2026-10-10',
        amount: -5000,
        description: 'SDD GAS SPA',
        twins: [{ description: 'SDD LUCE SRL', excluded: false }],
      },
    ];
    // The dashboard counts the row too (review I2): the tab says 1 before it is opened, and
    // still 1, not 2, once its list is read.
    hoisted.review = { documents: 0, movements: 1 };
    await at('/#/da-rivedere');
    const tab = () => document.querySelector('nav.tabs a[data-tab="movimenti"]');
    await vi.waitFor(() => expect(tab()?.querySelector('.review-count')?.textContent).toBe('1'));
    location.hash = '#/movimenti';
    await vi.waitFor(() =>
      expect(
        document.querySelectorAll('main [aria-label="Righe messe da parte"] tbody tr'),
      ).toHaveLength(1),
    );
    expect(tab()?.querySelector('.review-count')?.textContent).toBe('1');
    // Rows to decide: Robin does not sleep over them.
    expect(document.querySelector('main .empty-state')).toBeNull();
    // Decided, the list is read again and the chip goes with the row.
    hoisted.setAside = [];
    hoisted.review = { documents: 0, movements: 0 };
    location.hash = '#/da-rivedere';
    await vi.waitFor(() => expect(document.querySelector('.rescan-button')).not.toBeNull());
    location.hash = '#/movimenti';
    await vi.waitFor(() => {
      expect(document.querySelector('nav.tabs [aria-current="page"]')?.textContent).toBe(
        'Movimenti',
      );
      expect(document.querySelector('main .empty-state')).not.toBeNull();
    });
    expect(document.querySelector('main [aria-label="Righe messe da parte"]')).toBeNull();
    expect(tab()?.querySelector('.review-count')).toBeNull();
  });

  it('says a movement list that cannot be read with «Riprova», as the other pages', async () => {
    hoisted.movementsFail = true;
    await at('/#/movimenti');
    await vi.waitFor(() => expect(document.querySelector('.page-error')).not.toBeNull());
    const retry = [...document.querySelectorAll('.page-error button')].find(
      (b) => b.textContent === 'Riprova',
    );
    expect(retry).toBeDefined();
    // Choice 4 (R603): «Importa estratto conto» stays the one primary; «Riprova» is secondary.
    expect(retry?.classList.contains('btn-secondary')).toBe(true);
    expect([...document.querySelectorAll('main .btn-primary')].map((b) => b.textContent)).toEqual([
      'Importa estratto conto',
    ]);
    hoisted.movementsFail = false;
    (retry as HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('.page-error')).toBeNull());
  });
});
