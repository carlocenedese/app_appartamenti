import { ClosedPeriodError, ClosingUndoError, OlderFormatError, formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { language } from './i18n';
import { TEXT as FOLDER } from './folder-status.text';
import { TEXT } from './view-util.text';

/** Basis points from what the user typed («33,33»): at most two decimals, empty means 0. */
export function parsePercent(text: string): number | undefined {
  const t = text.trim();
  if (t === '') return 0;
  const match = /^(\d{1,3})(?:[,.](\d{1,2}))?$/.exec(t);
  if (match === null) return undefined;
  const basisPoints = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return basisPoints > 10000 ? undefined : basisPoints;
}

/** Display only: basis points as «33,33%». */
export function formatPercent(basisPoints: number): string {
  return `${Math.trunc(basisPoints / 100)},${String(basisPoints % 100).padStart(2, '0')}%`;
}

/**
 * Plan 88, R1-I4: a change refused by closed periods (`ClosedPeriodError.periodLabels`), for the
 * screen: never the core's text, which names an id, a data path and a command of the command
 * line. `apartmentName` when the screen does not say it already. `settlement` (re-review N1): the
 * settlement of a contract, where reopening leads nowhere, so no advice to reopen.
 */
export const closedPeriodText = (
  labels: readonly string[],
  apartmentName?: string,
  settlement = false,
): string => TEXT.closed(labels, apartmentName, settlement);

/**
 * The message under a failed save. The text of an error is never shown: a closed period (F5) and
 * a refused undo of a closing are worded here (R1-I4).
 */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'StaleWriteError') return TEXT.stale;
  if (error instanceof ClosedPeriodError) {
    return closedPeriodText(error.periodLabels, undefined, error.settlement);
  }
  if (error instanceof ClosingUndoError) return TEXT.undoRefused(error.reason, error.periodLabel);
  return readOnlyText(error) ?? TEXT.notSaved;
}

/**
 * The words for a save the core refused because the folder still has an older data format (the
 * banner's «Aggiorna i dati» first): never «try again in a moment», which cannot help. `undefined`
 * for any other error, which keeps the words of its screen.
 */
export function readOnlyText(error: unknown): string | undefined {
  return error instanceof OlderFormatError ? TEXT.readOnly(FOLDER.labels.raise) : undefined;
}

/** Creates an element with a class and text. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

/** A column header cell of a table. */
export function th(label: string, className = ''): HTMLElement {
  const cell = el('th', className, label);
  cell.scope = 'col';
  return cell;
}

/** An amount in euro, red when negative. */
export const money = (amount: Cents, className = 'amount'): HTMLElement =>
  el('span', amount < 0 ? `${className} negative` : className, formatEuro(amount));

/** A house button (audit L12): secondary, or primary; a caller may still set its own classes. */
export function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const b = el('button', primary ? 'btn btn-primary' : 'btn btn-secondary', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Robin above the words of an empty page, decorative: asleep when there is nothing to do (user1,
 * 18 December 2026), confused when the page has nothing to work on (R573).
 */
export function robinBox(mood: 'sleep' | 'confused', ...words: HTMLElement[]): HTMLElement {
  const box = el('section', 'card empty-state');
  const robin = el('span', `robin-${mood}`);
  robin.setAttribute('aria-hidden', 'true');
  box.append(robin, ...words);
  return box;
}

/** «novembre» for `2026-11`; «November» in English. */
export const monthOnly = (m: string): string => TEXT.months[Number(m.slice(5, 7)) - 1] ?? m;
/** «novembre 2026» for `2026-11`. */
export const monthName = (m: string): string => `${monthOnly(m)} ${m.slice(0, 4)}`;

/**
 * `gennaio–aprile 2026`, `dicembre 2025–gennaio 2026`, `maggio 2026`, as `monthRangeLabel` of the
 * core (which stays Italian for the notes and Excel); month names in the language of the screens.
 */
export const monthRange = (from: string, to: string): string =>
  from === to
    ? monthName(from)
    : from.slice(0, 4) === to.slice(0, 4)
      ? `${monthOnly(from)}–${monthName(to)}`
      : `${monthName(from)}–${monthName(to)}`;

/** Text still written in Italian (the journal, the Guide, core errors): said so to screen readers when the screens are not (plan 106). */
export function italian<T extends HTMLElement>(node: T): T {
  if (language() !== 'it') node.lang = 'it';
  return node;
}

/** «A», «A e B», «A, B e C»; «A, B and C» in English. */
export const list = (words: readonly string[]): string =>
  words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')} ${TEXT.and} ${words.at(-1) ?? ''}`;

/** `2026-11-12` as `12/11/2026`, in every language (user1, 20 December 2026). */
export const day = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * The locale for the names of days and months in `Intl.DateTimeFormat` (`it-IT`, `en-GB`): only
 * for names, a date in figures stays `12/11/2026`.
 */
export const DATE_LOCALE: string = TEXT.dateLocale;
