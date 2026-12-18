/**
 * The frame every screen sits in (REGOLE-FRONTEND §3; Figma components «Barra laterale», «Barra in
 * alto», «Scheda»): side bar, top bar and, inside an apartment, breadcrumbs, name and tabs. Pages
 * are `#/…` addresses, so every entry is a plain link. The shell shows only what it is given:
 * a count, a name or a search the caller does not have are left out, never invented.
 */
import type { AvatarOf } from './avatar';
import { button, el } from './view-util';
import { GUIDE_SLUG } from './guide-markdown';

export const APARTMENT_TABS = [
  ['affitti', 'Affitti e pagamenti'],
  ['bollette', 'Bollette'],
  ['conguaglio', 'Conguaglio'],
  ['inquilini', 'Inquilini'],
  ['condominio', 'Condominio'],
  ['moduli', 'Moduli'],
  ['excel', 'Excel'],
  ['storico', 'Storico'],
] as const;

const PAGES = {
  home: 'Home',
  'da-rivedere': 'Da rivedere',
  appartamenti: 'Appartamenti',
  scadenze: 'Scadenze e pagamenti',
  'saldo-tra-conti': 'Saldo tra conti',
  tasse: 'Tasse e stime',
  impostazioni: 'Impostazioni',
  cronologia: 'Cronologia',
  movimenti: 'Da rivedere',
  guida: 'Guida',
} as const;

export type ApartmentTab = (typeof APARTMENT_TABS)[number][0];
export type Page = keyof typeof PAGES;
export type Route =
  | { page: Page }
  /** R518 (answer 30, review I4): «Da rivedere · Movimenti» showing one excluded movement. */
  | { page: 'movimenti'; movement: string }
  /** R528: one page of the guide (`05-bollette`); without it, the guide's first page. */
  | { page: 'guida'; slug: string }
  /**
   * `period`: the settlement period a link to «Conguaglio» names (Home, plan 41). `tenant`: the
   * page of a tenant, under «Inquilini» (plan 42).
   */
  | {
      page: 'appartamento';
      apartmentId: string;
      tab: ApartmentTab;
      period?: string;
      tenant?: string;
    };

/** The route of a `location.hash`; anything that is not a known address is the Home. */
export function parseRoute(hash: string): Route {
  const home: Route = { page: 'home' };
  if (!hash.startsWith('#/')) return home;
  const parts = hash.slice(2).replace(/\/$/, '').split('/');
  if (parts[0] === 'movimenti' && parts.length === 2 && parts[1] !== '') {
    try {
      return { page: 'movimenti', movement: decodeURIComponent(parts[1] ?? '') };
    } catch {
      return home;
    }
  }
  if (parts[0] === 'guida' && parts.length > 1) {
    // A name that can't be a page of the guide opens the guide, not the Home.
    const slug = parts.slice(1).join('/');
    return GUIDE_SLUG.test(slug) ? { page: 'guida', slug } : { page: 'guida' };
  }
  const [first, id, tab = 'affitti', more, ...rest] = hash.slice(2).replace(/\/$/, '').split('/');
  // R562: the old address of «Cronologia», in links and bookmarks made before.
  if (first === 'notifiche' && id === undefined) return { page: 'cronologia' };
  if (id === undefined)
    return first !== undefined && Object.hasOwn(PAGES, first) ? { page: first as Page } : home;
  if (first !== 'appartamenti' || id === '' || rest.length > 0) return home;
  if (!APARTMENT_TABS.some(([known]) => known === tab)) return home;
  // One more piece only where it means something: a period, or a tenant.
  const key = tab === 'conguaglio' ? 'period' : tab === 'inquilini' ? 'tenant' : undefined;
  if (more !== undefined && (key === undefined || more === '')) return home;
  try {
    return {
      page: 'appartamento',
      apartmentId: decodeURIComponent(id),
      tab: tab as ApartmentTab,
      ...(more === undefined || key === undefined ? {} : { [key]: decodeURIComponent(more) }),
    };
  } catch {
    return home;
  }
}

export function routeHash(route: Route): string {
  if ('movement' in route) return `#/movimenti/${encodeURIComponent(route.movement)}`;
  if ('slug' in route) return `#/guida/${route.slug}`;
  return route.page === 'appartamento'
    ? `#/appartamenti/${encodeURIComponent(route.apartmentId)}/${route.tab}${
        route.tab === 'conguaglio' && route.period !== undefined
          ? `/${encodeURIComponent(route.period)}`
          : route.tab === 'inquilini' && route.tenant !== undefined
            ? `/${encodeURIComponent(route.tenant)}`
            : ''
      }`
    : `#/${route.page}`;
}

/** #67: where the top-bar selector leads. Inside an apartment, the same tab of the one chosen (no tenant, no period); elsewhere its «Affitti» (proposta); `null` the list. */
export function selectorTarget(route: Route, apartmentId: string | null): Route {
  if (apartmentId === null) return { page: 'appartamenti' };
  return {
    page: 'appartamento',
    apartmentId,
    tab: route.page === 'appartamento' ? route.tab : 'affitti',
  };
}

/**
 * The address the frame keeps for a route: the period a link names is taken once, then the choice
 * made in the tab stays (R428, R431).
 */
export const plainHash = (route: Route): string =>
  routeHash(
    route.page === 'appartamento'
      ? {
          page: route.page,
          apartmentId: route.apartmentId,
          tab: route.tab,
          ...(route.tenant === undefined ? {} : { tenant: route.tenant }),
        }
      : route,
  );

/** The title of a page of the side bar, for the screens that show it as their heading. */
export function pageTitle(page: Page): string {
  return PAGES[page];
}

export interface ShellInput {
  route: Route;
  /** The apartments of the group, in the order to show them. */
  apartments: readonly { id: string; name: string }[];
  /** Documents and movements waiting in «Da rivedere»; no counter when missing or zero. */
  reviewCount?: number;
  /** Who is using the app on this computer. */
  userName?: string;
  /** R566: their profile, for their image. */
  userId?: string;
  /** R566: draws the image of a person or an apartment; absent: the initial. */
  avatarOf?: AvatarOf;
  /** The top-bar selector: an apartment, or `null` for «Tutti gli appartamenti». */
  onApartment: (apartmentId: string | null) => void;
  /** «Cerca» (plan 59); absent: no field. */
  onSearch?: () => void;
  /** The size of the side bar (R478); missing means full. */
  sidebar?: SidebarMode;
  /** A new size chosen with the buttons or the shortcut, to keep for this computer. */
  onSidebar?: (mode: SidebarMode) => void;
  /**
   * The window is narrow (plan 85): a full side bar shows the icons only, until a choice is made.
   * Not a choice: nothing is saved.
   */
  autoIcons?: boolean;
  /** «Modifica» in the head of an apartment (R479); absent: no button. */
  onEdit?: (apartmentId: string) => void;
  /** «Nuovo contratto» beside «Modifica» (R549); absent: no button. */
  onNewContract?: (apartmentId: string) => void;
  /** The known groups (R541): with two or more, a selector under the brand. */
  groups?: readonly { folder: string; label: string; current: boolean }[];
  /** Another group chosen in the selector. */
  onGroup?: (folder: string) => void;
}

export type SidebarMode = 'full' | 'icons' | 'hidden';

/** What the frame lets its caller do to the side bar without drawing again (plan 85). */
export interface SidebarControl {
  /** The shortcut: the step of the button that is visible. */
  step: () => void;
  /** The window became narrow (`true`) or wide again. */
  autoIcons: (on: boolean) => void;
}

/** ⌃⌘S on a Mac, as «Mostra/Nascondi barra laterale» in the apps of the system; Ctrl + backslash elsewhere. */
export const SIDEBAR_KEYS = { mac: 'Control+Meta+S', other: 'Control+\\' } as const;

export function isSidebarKey(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
  mac: boolean,
): boolean {
  if (!event.ctrlKey || event.altKey || event.shiftKey) return false;
  return mac
    ? event.metaKey && event.key.toLowerCase() === 's'
    : !event.metaKey && event.key === '\\';
}

/** What the side bar buttons do next, said on them. */
const SIDEBAR_NEXT = {
  full: 'Riduci a icone',
  icons: 'Nascondi la barra',
  hidden: 'Mostra la barra',
} as const;

function icon(name: string): HTMLElement {
  const node = el('span', `icon icon-${name}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function link(className: string, route: Route, current: boolean): HTMLAnchorElement {
  const a = el('a', className);
  a.href = routeHash(route);
  if (current) a.setAttribute('aria-current', 'page');
  return a;
}

function avatar(name: string): HTMLElement {
  const node = el('span', 'avatar', ([...name.trim()][0] ?? '').toLocaleUpperCase('it'));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function sidebar(input: ShellInput): HTMLElement {
  const { route } = input;
  // Inside an apartment the side bar still says «Appartamenti».
  const currentPage =
    route.page === 'appartamento'
      ? 'appartamenti'
      : route.page === 'movimenti'
        ? 'da-rivedere'
        : route.page;
  const nav = el('nav', 'sidebar');
  nav.setAttribute('aria-label', 'Navigazione principale');

  const brand = el('div', 'brand');
  const brandText = el('div', 'brand-text');
  brandText.append(el('span', 'brand-name', 'Robin'));
  const count = input.apartments.length;
  if (count > 0) {
    // user1, 16 Dec 2026 (R553): the number, then a house; the words for screen readers.
    const note = el('span', 'brand-note');
    note.setAttribute('role', 'img');
    note.setAttribute(
      'aria-label',
      `${String(count)} ${count === 1 ? 'appartamento' : 'appartamenti'}`,
    );
    note.append(el('span', '', String(count)), icon('home'));
    brandText.append(note);
  }
  const symbol = el('span', 'symbol');
  symbol.setAttribute('aria-hidden', 'true');
  const toggle = el('button', 'sidebar-toggle');
  toggle.type = 'button';
  toggle.append(icon('sidebar'));
  brand.append(symbol, brandText, toggle);

  const item = (page: Page, iconName: string): HTMLAnchorElement => {
    const a = link('nav-item', { page }, currentPage === page);
    a.append(icon(iconName), el('span', 'nav-label', pageTitle(page)));
    return a;
  };
  const review = item('da-rivedere', 'review');
  const reviewCount = input.reviewCount ?? 0;
  if (reviewCount > 0) {
    review.append(el('span', 'counter', String(reviewCount)));
    review.setAttribute(
      'aria-label',
      `Da rivedere, ${reviewCount} ${reviewCount === 1 ? 'voce' : 'voci'}`,
    );
  }
  const list = el('div', 'nav-list');
  list.append(
    item('home', 'home'),
    review,
    item('appartamenti', 'apartments'),
    // Plan 31: not drawn in Figma yet (R419), asked by user1; «Cronologia» since R562.
    item('cronologia', 'history'),
    el('p', 'nav-group', 'Banca e fisco'),
    item('scadenze', 'deadlines'),
    item('saldo-tra-conti', 'transfers'),
    item('tasse', 'taxes'),
  );

  // The account row is the way into the settings (decision of 26 November 2026).
  const account = link('account', { page: 'impostazioni' }, currentPage === 'impostazioni');
  const userName = input.userName?.trim() ?? '';
  if (userName === '') {
    account.append(el('span', 'account-name', 'Impostazioni'));
  } else {
    const face =
      input.avatarOf !== undefined && input.userId !== undefined
        ? input.avatarOf({ kind: 'user', id: input.userId }, userName)
        : avatar(userName);
    account.append(face, el('span', 'account-name', userName));
    account.setAttribute('aria-label', `Impostazioni, ${userName}`);
    account.title = 'Impostazioni';
  }
  account.append(icon('settings'));

  // R528: the guide over the account row, apart from the pages of the work.
  nav.append(brand);
  const { groups, onGroup } = input;
  if (groups !== undefined && groups.length > 1 && onGroup !== undefined) {
    const pill = el('span', 'select-pill group-pill');
    const select = el('select');
    select.setAttribute('aria-label', 'Gruppo');
    for (const g of groups) {
      const node = el('option', '', g.label);
      node.value = g.folder;
      select.append(node);
    }
    select.value = groups.find((g) => g.current)?.folder ?? '';
    select.addEventListener('change', () => onGroup(select.value));
    pill.append(select, icon('chevron-down'));
    nav.append(pill);
  }
  nav.append(list, item('guida', 'guide'), account);
  return nav;
}

/**
 * The sizes of the side bar (R478): its button goes full, icons, hidden; the top-bar button shows
 * it again. Changed in place, without drawing the page again; the focus follows the button.
 */
function sidebarSize(
  root: HTMLElement,
  nav: HTMLElement,
  show: HTMLButtonElement,
  input: ShellInput,
): SidebarControl {
  const toggle = nav.querySelector('.sidebar-toggle') as HTMLButtonElement;
  // The names say the next step (R478); both buttons act on the side bar.
  nav.id = 'barra-laterale';
  for (const b of [toggle, show]) {
    b.setAttribute('aria-controls', nav.id);
    b.setAttribute('aria-keyshortcuts', onMac() ? SIDEBAR_KEYS.mac : SIDEBAR_KEYS.other);
  }
  const named = [...nav.querySelectorAll<HTMLElement>('.nav-item, .account')];
  const apply = (mode: SidebarMode): void => {
    root.dataset.sidebar = mode;
    const label = SIDEBAR_NEXT[mode === 'hidden' ? 'icons' : mode];
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    // With the icons only, their names come on hover.
    for (const item of named) {
      const name = item.classList.contains('account')
        ? 'Impostazioni'
        : (item.querySelector('.nav-label')?.textContent ?? '');
      // The account row with a name says «Impostazioni» in every size.
      if (mode === 'icons' || item.querySelector('.avatar') !== null) item.title = name;
      else item.removeAttribute('title');
    }
  };
  let chosen = input.sidebar ?? 'full';
  let auto = input.autoIcons === true;
  const shown = (): SidebarMode => (auto && chosen === 'full' ? 'icons' : chosen);
  const choose = (mode: SidebarMode, focus?: HTMLElement): void => {
    chosen = mode;
    auto = false;
    apply(mode);
    focus?.focus();
    input.onSidebar?.(mode);
  };
  const next = (): SidebarMode =>
    shown() === 'full' ? 'icons' : shown() === 'icons' ? 'hidden' : 'full';
  toggle.addEventListener('click', () => {
    const mode = next();
    choose(mode, mode === 'hidden' ? show : toggle);
  });
  show.addEventListener('click', () => choose('full', toggle));
  apply(shown());
  return {
    step: () => {
      const mode = next();
      // The keyboard stays where it is, unless what had it is being hidden.
      const hiding = mode === 'hidden' && nav.contains(document.activeElement);
      choose(mode, hiding ? show : undefined);
    },
    autoIcons: (on) => {
      auto = on;
      apply(shown());
    },
  };
}

/** On a Mac Ctrl K deletes to the end of the line: the search is ⌘ K. */
export const onMac = (): boolean => navigator.userAgent.includes('Mac');

function topbar(input: ShellInput): HTMLElement {
  const bar = el('header', 'topbar');
  const pill = el('span', 'select-pill');
  const select = el('select');
  select.setAttribute('aria-label', 'Appartamento');
  const option = (label: string, value: string): void => {
    const node = el('option', '', label);
    node.value = value;
    select.append(node);
  };
  option('Tutti gli appartamenti', '');
  for (const apartment of input.apartments) option(apartment.name, apartment.id);
  // An apartment that is not there has no option: «Tutti gli appartamenti», not an empty pill.
  const { route } = input;
  select.value =
    route.page === 'appartamento' && input.apartments.some((a) => a.id === route.apartmentId)
      ? route.apartmentId
      : '';
  select.addEventListener('change', () =>
    input.onApartment(select.value === '' ? null : select.value),
  );
  pill.append(select, icon('chevron-down'));
  // R560: on Cronologia it would open an apartment; the history has its own filter.
  if (route.page !== 'cronologia') bar.append(pill);
  const { onSearch } = input;
  if (onSearch !== undefined) {
    const search = el('button', 'search-open');
    search.type = 'button';
    search.setAttribute('aria-haspopup', 'dialog');
    search.setAttribute('aria-keyshortcuts', onMac() ? 'Meta+K' : 'Control+K');
    const keys = el('span', '', onMac() ? '⌘ K' : 'Ctrl K');
    keys.setAttribute('aria-hidden', 'true');
    search.append(el('span', '', 'Cerca bollette, inquilini, importi'), keys);
    search.addEventListener('click', onSearch);
    bar.append(search);
  }
  return bar;
}

function apartmentHead(
  apartment: { id: string; name: string },
  tab: ApartmentTab,
  onEdit?: (apartmentId: string) => void,
  onNewContract?: (apartmentId: string) => void,
  avatarOf?: AvatarOf,
): HTMLElement[] {
  const crumbs = el('nav', 'breadcrumbs');
  crumbs.setAttribute('aria-label', 'Percorso');
  const up = link('', { page: 'appartamenti' }, false);
  up.textContent = 'Appartamenti';
  const here = el('span', '', apartment.name);
  here.setAttribute('aria-current', 'page');
  crumbs.append(up, icon('chevron-right'), here);

  const head = el('div', 'apartment-head');
  // R566: the image of the apartment, changed by pressing it where the folder can be written.
  const face =
    avatarOf?.({ kind: 'apartment', id: apartment.id }, apartment.name, { editable: true }) ??
    avatar(apartment.name);
  head.append(face, el('h1', '', apartment.name));
  if (onNewContract !== undefined) {
    const add = button('Nuovo contratto', () => onNewContract(apartment.id));
    add.className = 'btn btn-secondary btn-small apartment-edit';
    add.setAttribute('aria-label', `Nuovo contratto di ${apartment.name}`);
    head.append(add);
  }
  if (onEdit !== undefined) {
    const edit = button('Modifica', () => onEdit(apartment.id));
    edit.className = 'btn btn-secondary btn-small apartment-edit';
    edit.setAttribute('aria-label', `Modifica ${apartment.name}`);
    edit.prepend(icon('pencil'));
    head.append(edit);
  }

  const tabs = el('nav', 'tabs');
  tabs.setAttribute('aria-label', `Sezioni di ${apartment.name}`);
  for (const [id, label] of APARTMENT_TABS) {
    const a = link('', { page: 'appartamento', apartmentId: apartment.id, tab: id }, id === tab);
    a.textContent = label;
    tabs.append(a);
  }
  return [crumbs, head, tabs];
}

/**
 * Draws the frame into `root`, replacing what was there. `outlet` is where the screen of the
 * route goes; `main` takes the focus after a change of page.
 */
export function renderShell(
  root: HTMLElement,
  input: ShellInput,
): { outlet: HTMLElement; main: HTMLElement; sidebar: SidebarControl } {
  const { route } = input;
  root.classList.add('shell');

  const main = el('main');
  main.tabIndex = -1;
  const apartment =
    route.page === 'appartamento'
      ? input.apartments.find((known) => known.id === route.apartmentId)
      : undefined;
  if (apartment !== undefined && route.page === 'appartamento') {
    // The page of a tenant has its own breadcrumbs and head (Figma 10).
    if (route.tenant === undefined)
      main.append(
        ...apartmentHead(apartment, route.tab, input.onEdit, input.onNewContract, input.avatarOf),
      );
  } else if (route.page === 'appartamento' && input.apartments.length > 0) {
    // An address of an apartment the group does not have (removed, or typed by hand).
    const back = link('', { page: 'appartamenti' }, false);
    back.textContent = 'Vai agli appartamenti';
    const text = el('p', '', 'Questo appartamento non è nel gruppo. ');
    text.append(back);
    main.append(el('h1', '', 'Appartamento non trovato'), text);
  }
  const outlet = el('div', 'page');
  main.append(outlet);

  const skip = button('Vai al contenuto', () => main.focus());
  skip.classList.add('skip');
  const content = el('div', 'shell-content');
  const bar = topbar(input);
  const show = el('button', 'sidebar-show');
  show.type = 'button';
  show.setAttribute('aria-label', SIDEBAR_NEXT.hidden);
  show.title = SIDEBAR_NEXT.hidden;
  show.append(icon('sidebar'));
  bar.prepend(show);
  content.append(bar, main);
  const nav = sidebar(input);
  root.replaceChildren(skip, nav, content);
  return { outlet, main, sidebar: sidebarSize(root, nav, show, input) };
}
