import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isSidebarKey,
  parseRoute,
  plainHash,
  renderShell,
  routeHash,
  selectorTarget,
} from '../src/shell';
import type { Route, ShellInput } from '../src/shell';
import shellCss from '../src/shell.css?raw';

const apartments = [
  { id: 'a1', name: 'Appartamento Uno' },
  { id: 'a 2', name: 'Appartamento Due' },
];

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
});
function render(route: Route, over: Partial<ShellInput> = {}) {
  return renderShell(root, { route, apartments, onApartment: () => undefined, ...over });
}
const current = (within: string) =>
  [...root.querySelectorAll(`${within} [aria-current="page"]`)].map((a) => a.textContent);

describe('routes', () => {
  it('round-trips every page and every apartment tab', () => {
    const routes: Route[] = [
      { page: 'home' },
      { page: 'da-rivedere' },
      { page: 'appartamenti' },
      { page: 'scadenze' },
      { page: 'saldo-tra-conti' },
      { page: 'tasse' },
      { page: 'impostazioni' },
      { page: 'cronologia' },
      { page: 'appartamento', apartmentId: 'a 2', tab: 'conguaglio' },
      // R518 (review I4): one excluded movement, opened from Cerca.
      { page: 'movimenti', movement: 'tx 1' },
      // R528: the guide, its index and one page.
      { page: 'guida' },
      { page: 'guida', slug: '05-bollette' },
    ];
    for (const route of routes) expect(parseRoute(routeHash(route))).toEqual(route);
    expect(routeHash({ page: 'movimenti', movement: 'tx 1' })).toBe('#/movimenti/tx%201');
    expect(parseRoute('#/movimenti/a/b')).toEqual({ page: 'home' });
    expect(routeHash({ page: 'appartamento', apartmentId: 'a 2', tab: 'storico' })).toBe(
      '#/appartamenti/a%202/storico',
    );
  });

  it('opens «Cronologia» also from its old address #/notifiche (R562)', () => {
    expect(parseRoute('#/notifiche')).toEqual({ page: 'cronologia' });
    expect(routeHash({ page: 'cronologia' })).toBe('#/cronologia');
  });

  it('opens an apartment on its first tab and anything unknown on the Home', () => {
    expect(parseRoute('#/appartamenti/a1')).toEqual({
      page: 'appartamento',
      apartmentId: 'a1',
      tab: 'affitti',
    });
    expect(parseRoute('#/appartamenti/a1/')).toEqual(parseRoute('#/appartamenti/a1'));
    expect(parseRoute('#/tasse/')).toEqual({ page: 'tasse' });
    expect(parseRoute('#/appartamenti/a1/boh')).toEqual({ page: 'home' });
    // A settlement period after «conguaglio» only (plan 41).
    const named: Route = {
      page: 'appartamento',
      apartmentId: 'a1',
      tab: 'conguaglio',
      period: '2025-26',
    };
    expect(routeHash(named)).toBe('#/appartamenti/a1/conguaglio/2025-26');
    expect(parseRoute(routeHash(named))).toEqual(named);
    expect(parseRoute('#/appartamenti/a1/bollette/2025-26')).toEqual({ page: 'home' });
    expect(parseRoute('#/appartamenti/a1/conguaglio/2025-26/x')).toEqual({ page: 'home' });
    expect(parseRoute('#/appartamenti/a1/conguaglio//')).toEqual({ page: 'home' });
    // The page of a tenant, under «Inquilini» (plan 42): it stays in the address.
    const tenant: Route = {
      page: 'appartamento',
      apartmentId: 'a1',
      tab: 'inquilini',
      tenant: 't 4',
    };
    expect(routeHash(tenant)).toBe('#/appartamenti/a1/inquilini/t%204');
    expect(parseRoute(routeHash(tenant))).toEqual(tenant);
    expect(plainHash(tenant)).toBe(routeHash(tenant));
    expect(parseRoute('#/appartamenti/a1/affitti/t4')).toEqual({ page: 'home' });
    expect(parseRoute('#/appartamenti/a1/conguaglio/%E0%A4%A')).toEqual({ page: 'home' });
    // The frame keeps the address without the period; a period on another tab is not written.
    expect(plainHash(named)).toBe('#/appartamenti/a1/conguaglio');
    expect(plainHash({ page: 'tasse' })).toBe('#/tasse');
    expect(routeHash({ ...named, tab: 'bollette' })).toBe('#/appartamenti/a1/bollette');
    expect(parseRoute('')).toEqual({ page: 'home' });
    expect(parseRoute('#primo-avvio')).toEqual({ page: 'home' });
    expect(parseRoute('#/appartamenti/%E0%A4%A')).toEqual({ page: 'home' });
    // A page of the guide that can't be one opens the guide, not the Home.
    expect(parseRoute('#/guida/../x')).toEqual({ page: 'guida' });
    expect(parseRoute('#/guida/Bollette')).toEqual({ page: 'guida' });
    expect(routeHash({ page: 'guida', slug: '05-bollette' })).toBe('#/guida/05-bollette');
  });
});

describe('renderShell', () => {
  it('draws the side bar with its two groups and marks the current page', () => {
    render({ page: 'scadenze' });
    const nav = root.querySelector('nav.sidebar') as HTMLElement;
    expect(nav.getAttribute('aria-label')).toBe('Navigazione principale');
    expect([...nav.querySelectorAll('.nav-item')].map((a) => a.getAttribute('href'))).toEqual([
      '#/home',
      '#/da-rivedere',
      '#/appartamenti',
      '#/cronologia',
      '#/scadenze',
      '#/saldo-tra-conti',
      '#/tasse',
      '#/guida',
    ]);
    // The guide sits over the account row, apart from the two groups (R528).
    expect(nav.querySelector('.account')?.previousElementSibling?.getAttribute('href')).toBe(
      '#/guida',
    );
    expect(nav.querySelector('a[href="#/guida"]')?.textContent).toBe('Guida');
    expect(nav.querySelector('.nav-group')?.textContent).toBe('Banca e fisco');
    expect(current('nav.sidebar')).toEqual(['Scadenze e pagamenti']);
    expect(nav.querySelector('.brand-name')?.textContent).toBe('Robin');
    const note = nav.querySelector('.brand-note');
    expect(note?.textContent).toBe('2');
    expect(note?.getAttribute('aria-label')).toBe('2 appartamenti');
    expect(note?.querySelector('.icon-home')).not.toBeNull();
    // m-A29: symbol, name and count are one link to «Appartamenti»; the size button stays apart.
    const brand = nav.querySelector('.brand > a.brand-link') as HTMLAnchorElement;
    expect(brand.getAttribute('href')).toBe('#/appartamenti');
    expect(brand.getAttribute('aria-label')).toBe('Robin · 2 appartamenti');
    expect(brand.querySelector('.symbol')).not.toBeNull();
    expect(brand.contains(note)).toBe(true);
    expect(brand.querySelector('button')).toBeNull();
    expect(nav.querySelector('.brand > .sidebar-toggle')).not.toBeNull();
    // R562: «Cronologia», with the clock turning back.
    const log = nav.querySelector('a[href="#/cronologia"]');
    expect(log?.textContent).toBe('Cronologia');
    expect(log?.querySelector('.icon')?.className).toBe('icon icon-history');
  });

  it('keeps «Guida» current on a page of the guide (R528)', () => {
    render({ page: 'guida', slug: '05-bollette' });
    expect(current('nav.sidebar')).toEqual(['Guida']);
  });

  it('keeps «Appartamenti» current inside an apartment', () => {
    render({ page: 'appartamento', apartmentId: 'a1', tab: 'bollette' });
    expect(current('nav.sidebar')).toEqual(['Appartamenti']);
  });

  it('shows the counter only when there is something to review, with its meaning', () => {
    render({ page: 'home' });
    expect(root.querySelector('.counter')).toBeNull();
    render({ page: 'home' }, { reviewCount: 0 });
    expect(root.querySelector('.counter')).toBeNull();
    render({ page: 'home' }, { reviewCount: 5 });
    const item = root.querySelector('a[href="#/da-rivedere"]') as HTMLElement;
    expect(item.querySelector('.counter')?.textContent).toBe('5');
    expect(item.getAttribute('aria-label')).toBe('Da rivedere, 5 voci');
    render({ page: 'home' }, { reviewCount: 1 });
    expect(root.querySelector('a[href="#/da-rivedere"]')?.getAttribute('aria-label')).toBe(
      'Da rivedere, 1 voce',
    );
  });

  it('hides what it was not given: apartments count and user', () => {
    render({ page: 'home' }, { apartments: [] });
    expect(root.querySelector('.brand-note')).toBeNull();
    expect(root.querySelector('.brand-link')?.getAttribute('aria-label')).toBe(
      'Robin · Appartamenti',
    );
    const account = root.querySelector('a.account') as HTMLElement;
    expect(account.getAttribute('href')).toBe('#/impostazioni');
    expect(account.textContent).toBe('Impostazioni');
    expect(account.querySelector('.avatar')).toBeNull();
  });

  it('opens the settings from the account row, with the name of who is using the app', () => {
    render({ page: 'impostazioni' }, { userName: 'elena' });
    const account = root.querySelector('a.account') as HTMLElement;
    expect(account.querySelector('.avatar')?.textContent).toBe('E');
    expect(account.querySelector('.account-name')?.textContent).toBe('elena');
    expect(account.getAttribute('aria-label')).toBe('Impostazioni, elena');
    expect(account.getAttribute('aria-current')).toBe('page');
    expect(current('nav.sidebar .nav-list')).toEqual([]);
  });

  it('has the apartment select only on the pages of an apartment (m-A28)', () => {
    for (const page of ['home', 'appartamenti', 'scadenze', 'tasse', 'impostazioni'] as const) {
      render({ page }, { onSearch: () => undefined });
      expect(root.querySelector('.topbar .select-pill')).toBeNull();
      expect(root.querySelector('.topbar .search-open')).not.toBeNull();
    }
  });

  it('lets the top bar choose an apartment or all of them', () => {
    const chosen: (string | null)[] = [];
    render(
      { page: 'appartamento', apartmentId: 'zz', tab: 'affitti' },
      { onApartment: (id) => chosen.push(id) },
    );
    const select = root.querySelector('.topbar select') as HTMLSelectElement;
    expect(select.getAttribute('aria-label')).toBe('Appartamento');
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Tutti gli appartamenti',
      'Appartamento Uno',
      'Appartamento Due',
    ]);
    expect(select.value).toBe('');
    select.value = 'a 2';
    select.dispatchEvent(new Event('change'));
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(chosen).toEqual(['a 2', null]);
  });

  it('has no apartment to choose on Cronologia, the search stays (R560)', () => {
    render({ page: 'cronologia' }, { onSearch: () => undefined });
    expect(root.querySelector('.topbar select')).toBeNull();
    expect(root.querySelector('.topbar .select-pill')).toBeNull();
    expect(root.querySelector('.topbar .search-open')).not.toBeNull();
  });

  it('shows «Tutti gli appartamenti» for an apartment that is not there', () => {
    render({ page: 'appartamento', apartmentId: 'boh', tab: 'affitti' });
    const select = root.querySelector('.topbar select') as HTMLSelectElement;
    expect(select.selectedOptions[0]?.textContent).toBe('Tutti gli appartamenti');
  });

  it('leaves head and tabs of the apartment to the page of a tenant', () => {
    render({ page: 'appartamento', apartmentId: 'a 2', tab: 'inquilini', tenant: 't1' });
    expect(root.querySelector('nav.breadcrumbs')).toBeNull();
    expect(root.querySelector('nav.tabs')).toBeNull();
    expect((root.querySelector('.topbar select') as HTMLSelectElement).value).toBe('a 2');
  });

  it('draws breadcrumbs, name and the eight tabs of an apartment', () => {
    render({ page: 'appartamento', apartmentId: 'a 2', tab: 'bollette' });
    expect((root.querySelector('.topbar select') as HTMLSelectElement).value).toBe('a 2');
    const crumbs = root.querySelector('nav.breadcrumbs') as HTMLElement;
    expect(crumbs.getAttribute('aria-label')).toBe('Percorso');
    expect(crumbs.querySelector('a')?.getAttribute('href')).toBe('#/appartamenti');
    expect(crumbs.querySelector('[aria-current="page"]')?.textContent).toBe('Appartamento Due');
    expect(root.querySelector('h1')?.textContent).toBe('Appartamento Due');
    expect(root.querySelector('.apartment-head .avatar')?.textContent).toBe('A');
    const tabs = [...root.querySelectorAll('nav.tabs a')];
    expect(tabs.map((a) => a.textContent)).toEqual([
      'Affitti e pagamenti',
      'Bollette',
      'Conguaglio',
      'Inquilini',
      'Condominio',
      'Moduli',
      'Excel',
      'Storico',
    ]);
    expect(tabs[2]?.getAttribute('href')).toBe('#/appartamenti/a%202/conguaglio');
    expect(current('nav.tabs')).toEqual(['Bollette']);
  });

  it('has no apartment header outside an apartment, or for an apartment that is not there', () => {
    render({ page: 'appartamenti' });
    expect(root.querySelector('.apartment-head')).toBeNull();
    render({ page: 'appartamento', apartmentId: 'gone', tab: 'bollette' });
    expect(root.querySelector('.apartment-head')).toBeNull();
    expect(root.querySelector('nav.tabs')).toBeNull();
    // Said, with the way back to the list.
    expect(root.querySelector('main h1')?.textContent).toBe('Appartamento non trovato');
    expect(root.querySelector('main p a')?.getAttribute('href')).toBe('#/appartamenti');
    // Not before the apartments are known.
    render({ page: 'appartamento', apartmentId: 'gone', tab: 'bollette' }, { apartments: [] });
    expect(root.querySelector('main h1')).toBeNull();
  });

  it('gives the page a main area that can take the focus, and a way to jump to it', () => {
    const { outlet } = render({ page: 'home' });
    expect(outlet.tagName).toBe('DIV');
    const main = root.querySelector('main') as HTMLElement;
    expect(main.contains(outlet)).toBe(true);
    expect(main.tabIndex).toBe(-1);
    const skip = root.querySelector('button.skip') as HTMLButtonElement;
    expect(skip.textContent).toBe('Vai al contenuto');
    // Its own look only, not the one of a house button (review of R600).
    expect(skip.className).toBe('skip');
    expect(root.firstElementChild).toBe(skip);
    document.body.append(root);
    skip.click();
    expect(document.activeElement).toBe(main);
    root.remove();
  });

  it('replaces what it drew before', () => {
    render({ page: 'home' });
    render({ page: 'tasse' });
    expect(root.querySelectorAll('nav.sidebar')).toHaveLength(1);
  });

  it('puts «Modifica» next to the name of the apartment, when it can be changed (R479)', () => {
    const edited: string[] = [];
    render(
      { page: 'appartamento', apartmentId: 'a1', tab: 'bollette' },
      { onEdit: (id) => edited.push(id) },
    );
    // The pencil with its tooltip (owner rule of 21 Dec 2026, R602).
    const edit = root.querySelector('.apartment-head button.icon-action') as HTMLButtonElement;
    expect(edit.querySelector('.icon-pencil')).not.toBeNull();
    expect(edit.closest('.icon-action-host')?.querySelector('[role=tooltip]')?.textContent).toBe(
      'Modifica',
    );
    expect(edit.getAttribute('aria-label')).toBe('Modifica Appartamento Uno');
    edit.click();
    expect(edited).toEqual(['a1']);
    render({ page: 'appartamento', apartmentId: 'a1', tab: 'bollette' });
    expect(root.querySelector('.apartment-head button')).toBeNull();
  });

  it('keeps only «Modifica» in the head: «Nuovo contratto» is in Inquilini (choice 5)', () => {
    render(
      { page: 'appartamento', apartmentId: 'a1', tab: 'affitti' },
      { onEdit: () => undefined },
    );
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.apartment-head button')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Modifica Appartamento Uno']);
  });

  describe('side bar size (R478)', () => {
    const toggle = () => root.querySelector('nav.sidebar .sidebar-toggle') as HTMLButtonElement;
    const show = () => root.querySelector('.topbar .sidebar-show') as HTMLButtonElement;

    it('starts full, with the way to shrink it and, hidden, the way back', () => {
      render({ page: 'home' });
      expect(root.dataset.sidebar).toBe('full');
      expect(toggle().getAttribute('aria-label')).toBe('Riduci a icone');
      expect(show().getAttribute('aria-label')).toBe('Mostra la barra');
      expect(root.querySelector('.nav-item')?.hasAttribute('title')).toBe(false);
    });

    it('goes full, icons, hidden and back to full, saying each choice', () => {
      document.body.append(root);
      const chosen: string[] = [];
      render({ page: 'home' }, { onSidebar: (mode) => chosen.push(mode) });
      toggle().click();
      expect(root.dataset.sidebar).toBe('icons');
      expect(toggle().getAttribute('aria-label')).toBe('Nascondi la barra');
      // Only the icons are left: their names come on hover.
      expect(root.querySelector('.nav-item')?.getAttribute('title')).toBe('Home');
      expect(root.querySelector('.account')?.getAttribute('title')).toBe('Impostazioni');
      expect(root.querySelector('.brand-link')?.getAttribute('title')).toBe(
        'Robin · 2 appartamenti',
      );
      toggle().click();
      expect(root.dataset.sidebar).toBe('hidden');
      expect(document.activeElement).toBe(show());
      show().click();
      expect(root.dataset.sidebar).toBe('full');
      expect(document.activeElement).toBe(toggle());
      expect(root.querySelector('.nav-item')?.hasAttribute('title')).toBe(false);
      expect(root.querySelector('.brand-link')?.hasAttribute('title')).toBe(false);
      expect(chosen).toEqual(['icons', 'hidden', 'full']);
      root.remove();
    });

    it('names the settings on hover when only the icons are left and there is no user', () => {
      render({ page: 'home' }, { sidebar: 'icons' });
      expect(root.querySelector('.account')?.getAttribute('title')).toBe('Impostazioni');
      expect(toggle().getAttribute('aria-controls')).toBe(root.querySelector('nav.sidebar')?.id);
      expect(show().getAttribute('aria-controls')).toBe('barra-laterale');
    });

    it('draws the size it is given', () => {
      render({ page: 'home' }, { sidebar: 'icons' });
      expect(root.dataset.sidebar).toBe('icons');
      expect(toggle().getAttribute('aria-label')).toBe('Nascondi la barra');
    });

    it('takes a shortcut that does the step of the visible button (plan 85)', () => {
      document.body.append(root);
      const chosen: string[] = [];
      const { sidebar } = render({ page: 'home' }, { onSidebar: (mode) => chosen.push(mode) });
      const away = document.createElement('button');
      document.body.append(away);
      away.focus();
      sidebar.step();
      expect(root.dataset.sidebar).toBe('icons');
      // The keyboard stays where it was.
      expect(document.activeElement).toBe(away);
      toggle().focus();
      sidebar.step();
      expect(root.dataset.sidebar).toBe('hidden');
      // What had the keyboard is hidden: it goes to the button that shows the bar again.
      expect(document.activeElement).toBe(show());
      sidebar.step();
      expect(root.dataset.sidebar).toBe('full');
      expect(chosen).toEqual(['icons', 'hidden', 'full']);
      expect(toggle().getAttribute('aria-keyshortcuts')).toMatch(/^Control\+/);
      away.remove();
      root.remove();
    });

    it('shows the icons alone in a narrow window, without saving it (plan 85)', () => {
      const chosen: string[] = [];
      const { sidebar } = render(
        { page: 'home' },
        { autoIcons: true, onSidebar: (mode) => chosen.push(mode) },
      );
      expect(root.dataset.sidebar).toBe('icons');
      expect(root.querySelector('.nav-item')?.getAttribute('title')).toBe('Home');
      sidebar.autoIcons(false);
      expect(root.dataset.sidebar).toBe('full');
      sidebar.autoIcons(true);
      expect(root.dataset.sidebar).toBe('icons');
      expect(chosen).toEqual([]);
      // A choice made in the narrow window is kept: «Mostra la barra» opens it full.
      toggle().click();
      expect(root.dataset.sidebar).toBe('hidden');
      show().click();
      expect(root.dataset.sidebar).toBe('full');
      expect(chosen).toEqual(['hidden', 'full']);
    });

    it('leaves a bar hidden or in icons as it is in a narrow window', () => {
      render({ page: 'home' }, { sidebar: 'hidden', autoIcons: true });
      expect(root.dataset.sidebar).toBe('hidden');
    });

    it('knows the shortcut on a Mac and elsewhere', () => {
      const key = (key: string, over: Partial<KeyboardEvent> = {}) => ({
        key,
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...over,
      });
      expect(isSidebarKey(key('s', { metaKey: true }), true)).toBe(true);
      expect(isSidebarKey(key('S', { metaKey: true }), true)).toBe(true);
      expect(isSidebarKey(key('s'), true)).toBe(false);
      expect(isSidebarKey(key('s', { metaKey: true, shiftKey: true }), true)).toBe(false);
      expect(isSidebarKey(key('\\'), false)).toBe(true);
      expect(isSidebarKey(key('\\', { altKey: true }), false)).toBe(false);
      expect(isSidebarKey(key('\\', { ctrlKey: false }), false)).toBe(false);
      expect(isSidebarKey(key('s', { metaKey: true }), false)).toBe(false);
    });
  });
});

describe('the window does not scroll as a whole', () => {
  it('keeps hidden absolute elements inside the frame, so only the content scrolls', () => {
    // Visually hidden legends and radio inputs deep in a long screen are positioned absolutely:
    // with the viewport as their containing block they made the document taller than the window,
    // and a click on a side bar entry scrolled the whole page, leaving a white band.
    expect(shellCss).toMatch(
      /\.shell:not\(\.first-run\) \{[^}]*position: relative;[^}]*overflow: clip;/,
    );
  });
});

describe('the names of the side bar (VISUAL-8)', () => {
  it('are read whole: a long one takes a second line, never an ellipsis', () => {
    // «Due dates and payments» and «Balance between accounts» were cut at 240 px.
    const label = /\n\.nav-label \{[^}]*\}/.exec(shellCss)?.[0] ?? '';
    expect(label).not.toBe('');
    expect(label).not.toMatch(/nowrap|ellipsis|overflow: hidden/);
    // One line keeps the height of Figma; two make the row taller.
    const item = /\n\.shell \.nav-item \{[^}]*\}/.exec(shellCss)?.[0] ?? '';
    expect(item).toMatch(/\n {2}min-height: var\(--barra-voce\);/);
    expect(item).not.toMatch(/\n {2}height:/);
    expect(item).toMatch(/\n {2}font-size: var\(--tipo-voce\);/);
  });
});

describe('selectorTarget (#67)', () => {
  it('keeps the tab inside an apartment, drops tenant and period; the list off an apartment', () => {
    const at = (route: Route) => selectorTarget(route, 'a2');
    expect(at({ page: 'appartamento', apartmentId: 'a1', tab: 'bollette' })).toEqual({
      page: 'appartamento',
      apartmentId: 'a2',
      tab: 'bollette',
    });
    expect(
      at({ page: 'appartamento', apartmentId: 'a1', tab: 'conguaglio', period: '2025-26' }),
    ).toEqual({ page: 'appartamento', apartmentId: 'a2', tab: 'conguaglio' });
    expect(at({ page: 'appartamento', apartmentId: 'a1', tab: 'inquilini', tenant: 't1' })).toEqual(
      { page: 'appartamento', apartmentId: 'a2', tab: 'inquilini' },
    );
    // The select is only on the pages of an apartment (m-A28): elsewhere, the list.
    expect(at({ page: 'home' })).toEqual({ page: 'appartamenti' });
    expect(
      selectorTarget({ page: 'appartamento', apartmentId: 'a1', tab: 'bollette' }, null),
    ).toEqual({
      page: 'appartamenti',
    });
  });
});

// Plan 104 Task 5: the group selector under the brand.
describe('group selector', () => {
  const groups = [
    { folder: '/Dropbox/Gruppo', label: 'Gruppo A', current: true },
    { folder: '/Dropbox/Gruppo B', label: 'Gruppo B', current: false },
  ];
  const pick = () => root.querySelector<HTMLSelectElement>('.sidebar .group-pill select');
  const need = () => pick() ?? expect.fail('no group selector');

  it('shows the labels and the open group, and tells which one was chosen', () => {
    const chosen: string[] = [];
    render({ page: 'home' }, { groups, onGroup: (f) => chosen.push(f) });
    const select = need();
    expect(select.getAttribute('aria-label')).toBe('Gruppo');
    expect([...select.options].map((o) => o.textContent)).toEqual(['Gruppo A', 'Gruppo B']);
    expect(select.value).toBe('/Dropbox/Gruppo');
    select.value = '/Dropbox/Gruppo B';
    select.dispatchEvent(new Event('change'));
    expect(chosen).toEqual(['/Dropbox/Gruppo B']);
  });

  it('is not there with one group or none, nor without a way to choose', () => {
    const onGroup = vi.fn();
    render({ page: 'home' }, { groups: groups.slice(0, 1), onGroup });
    expect(pick()).toBeNull();
    render({ page: 'home' }, { onGroup });
    expect(pick()).toBeNull();
    render({ page: 'home' }, { groups });
    expect(pick()).toBeNull();
  });

  it('keeps the labels it is given, twins included, and hides with the icons-only bar', () => {
    const twins = [
      { folder: '/Dropbox/Gruppo', label: 'Gruppo A (Dropbox › Gruppo)', current: true },
      { folder: '/Dropbox/Copia', label: 'Gruppo A (Dropbox › Copia)', current: false },
    ];
    render({ page: 'home' }, { groups: twins, onGroup: vi.fn() });
    expect([...need().options].map((o) => o.textContent)).toEqual(twins.map((t) => t.label));
    expect(shellCss).toMatch(/\.shell\[data-sidebar='icons'\] \.group-pill\s*\{\s*display: none/);
  });
});
