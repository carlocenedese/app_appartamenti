/**
 * «Robin è pronto» (Figma 01d, plan 97): what the first start found in the folder, then the Home.
 * It formats only: the counts and the first lease year come from the core (`groupCounts`,
 * `historyFrom`), the rows are the first ones of «Cose da fare» of the Home (`homeModel`).
 */
import { groupCounts, historyFrom, isoDate } from '@bollette/core';
import type { Store } from '@bollette/core';
import { sign } from './home';
import { loadHomeData } from './home-data';
import { homeModel } from './home-model';
import type { HomeRow } from './home-model';
import { button, el } from './view-util';

export interface ReadySummary {
  apartments: number;
  tenants: number;
  /** The first lease year of the history, `YYYY-YY`; absent when there is none. */
  historyFrom?: string;
}

/** The line of 01d from the core, on the day `today` of this computer. */
export async function readySummary(store: Store, today: string): Promise<ReadySummary> {
  const [counts, from] = await Promise.all([
    groupCounts(store, isoDate(today)),
    historyFrom(store, isoDate(today)),
  ]);
  return { ...counts, ...(from === undefined ? {} : { historyFrom: from }) };
}

/**
 * What 01d shows, read now: the counts and the first lease year, the rows of the Home. A Home that
 * does not load would leave 01d saying all is well: it throws, and the Home says why instead.
 */
export async function readyData(
  store: Store,
  today: string,
  userId: string,
): Promise<{ summary: ReadySummary; todo: HomeRow[] }> {
  const [summary, home] = await Promise.all([
    readySummary(store, today),
    loadHomeData(store, { today, userId }),
  ]);
  if (home.status !== 'loaded') throw new Error(home.status);
  return { summary, todo: homeModel(home).rows };
}

/** 01d shows this many rows of «Cose da fare»; the others are on the Home. */
export const READY_ROWS = 3;

export const count = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/**
 * The top of a first-start screen: the symbol, the title and its subtitle. The title takes the
 * focus at each change of screen (REGOLE §6): call `focus` once it is in the page.
 */
export function firstRunHead(
  title: string,
  subtitle?: string,
): { head: HTMLElement; focus: () => void } {
  const head = el('header', 'first-run-head');
  const mark = el('span', 'symbol');
  mark.setAttribute('aria-hidden', 'true');
  const titles = el('div', 'first-run-titles');
  const h2 = el('h2', '', title);
  h2.tabIndex = -1;
  titles.append(h2);
  if (subtitle !== undefined) titles.append(el('p', 'first-run-subtitle', subtitle));
  head.append(mark, titles);
  return { head, focus: () => h2.focus() };
}

/** Draws 01d into `root`. One way out only: after a click every button is off. */
export function renderReady(
  root: HTMLElement,
  input: {
    summary: ReadySummary;
    todo: readonly HomeRow[];
    onHome: () => void;
    onOpen: (hash: string) => void;
  },
): void {
  const { summary } = input;
  const once =
    (run: () => void): (() => void) =>
    () => {
      for (const b of root.querySelectorAll('button')) b.disabled = true;
      run();
    };
  const list = el('ul', 'list ready-list');
  const found = el('li', 'ready-row');
  const ok = sign('ok');
  // The line says it all; the green tick only marks it.
  ok.setAttribute('aria-hidden', 'true');
  found.append(
    ok,
    el(
      'span',
      'ready-text',
      [
        count(summary.apartments, 'appartamento', 'appartamenti'),
        count(summary.tenants, 'inquilino', 'inquilini'),
        ...(summary.historyFrom === undefined ? [] : [`storico dal ${summary.historyFrom}`]),
      ].join(', '),
    ),
  );
  list.append(found);
  for (const row of input.todo.slice(0, READY_ROWS)) {
    // The whole row is the target (REGOLE §4 «Card»), as on the Home.
    const go = button(
      '',
      once(() => input.onOpen(row.href)),
    );
    go.className = 'list-row ready-row';
    go.append(
      sign(row.level),
      el('span', 'ready-text', row.detail === '' ? row.title : `${row.title}: ${row.detail}`),
      // «Apri …» as in Figma: the Home's actions say it already, but for «Rivedi».
      el('span', 'list-action', row.icon === 'review' ? 'Apri Da rivedere' : row.action),
    );
    const item = el('li');
    item.append(go);
    list.append(item);
  }
  const home = button('Vai alla Home', once(input.onHome));
  home.className = 'btn btn-primary';
  const actions = el('div', 'first-run-actions');
  actions.append(home);
  const { head, focus } = firstRunHead('Robin è pronto', 'Ecco cosa ha trovato nella cartella');
  root.replaceChildren(
    head,
    list,
    el(
      'p',
      'first-run-note',
      'Le stesse cose le ritrovi sulla Home. Le impostazioni della cartella sono in Impostazioni.',
    ),
    actions,
  );
  focus();
}
