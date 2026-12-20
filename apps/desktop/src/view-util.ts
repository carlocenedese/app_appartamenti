import { ClosedPeriodError, ClosingUndoError } from '@bollette/core';
import { language } from './i18n';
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

const REOPEN = 'con «Riapri il conguaglio» nella scheda Conguaglio.';

/**
 * Plan 88, R1-I4: a change refused by closed periods (`ClosedPeriodError.periodLabels`), for the
 * screen: never the core's text, which names an id, a data path and a command of the command
 * line. `apartmentName` when the screen does not say it already. `settlement` (re-review N1): the
 * settlement of a contract, where reopening leads nowhere, so no advice to reopen.
 */
export function closedPeriodText(
  labels: readonly string[],
  apartmentName?: string,
  settlement = false,
): string {
  const of = apartmentName === undefined ? '' : ` di ${apartmentName}`;
  const last = labels.at(-1) ?? '';
  if (settlement) {
    return `Il conguaglio ${labels[0] ?? ''}${of} è chiuso: con periodi chiusi il conguaglio del contratto resta quello con cui sono stati chiusi.`;
  }
  return labels.length > 1
    ? `I conguagli ${labels.slice(0, -1).join(', ')} e ${last}${of} sono chiusi: per questa modifica riaprili ${REOPEN}`
    : `Il conguaglio ${last}${of} è chiuso: per questa modifica riaprilo ${REOPEN}`;
}

/** R1-I4: a refused undo of a closing or a reopening, for the screen. */
function closingUndoText(error: ClosingUndoError): string {
  const { periodLabel: label } = error;
  if (error.reason === 'closing-unknown') {
    return `Il conguaglio ${label} ora non si calcola: correggi prima i dati del periodo.`;
  }
  if (error.reason === 'deposit-marked') {
    return 'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.';
  }
  return error.reason === 'reopen-changed'
    ? `Il conguaglio ${label} è cambiato dopo la riapertura: chiudilo di nuovo con «Chiudi il conguaglio» nella scheda Conguaglio.`
    : `Il conguaglio ${label} è cambiato dopo la chiusura: riaprilo ${REOPEN}`;
}

/**
 * The message under a failed save. The text of an error is never shown: a closed period (F5) and
 * a refused undo of a closing are worded here (R1-I4).
 */
export function saveErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'StaleWriteError') {
    return "Un'altra persona ha cambiato questa utenza. Ricarica e riprova.";
  }
  if (error instanceof ClosedPeriodError) {
    return closedPeriodText(error.periodLabels, undefined, error.settlement);
  }
  if (error instanceof ClosingUndoError) return closingUndoText(error);
  return 'Non è stato possibile salvare.';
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

export function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const b = el('button', primary ? 'primary' : '', label);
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
