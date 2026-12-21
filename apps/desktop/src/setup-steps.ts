/**
 * The steps 2–5 of «Inizia da zero» (plan 97 Task 4, choice of user1 of 11 December 2026, R527):
 * no screens of their own, a strip over the pages of the frame that leads to the screens there
 * are already. A step closes by itself once its thing exists; the counts come from the core
 * (`setupCounts`), the strip only compares them with zero.
 */
import { parseRoute, routeHash } from './shell';
import { TEXT } from './setup-steps.text';
import { el } from './view-util';

/** The page an address shows, written one way: «», «#/» and «#/home» are the Home (choice 16). */
const pageOf = (hash: string): string => {
  const route = parseRoute(hash);
  // A movement opens over the list of «Movimenti», the same page.
  return routeHash('movement' in route ? { page: 'movimenti' } : route);
};

export type SetupStep = 2 | 3 | 4 | 5;

/** What the group has (`setupCounts`), and the apartment the tenants step leads to. */
export interface SetupFacts {
  apartments: number;
  tenants: number;
  movements: number;
  bills: number;
  apartmentId?: string;
}

export interface SetupView {
  title: string;
  /** What to do, and where. */
  text: string;
  action: { label: string; hash: string };
}

/**
 * The strip of `step`, or `'next'` when the step is done. Without an apartment the steps 3–5 are
 * passed too: a tenant, an account and a bill each belong to one (R527).
 */
export function setupStepView(step: SetupStep, facts: SetupFacts): SetupView | 'next' {
  const done = [facts.apartments, facts.tenants, facts.movements, facts.bills][step - 2] ?? 0;
  if (done > 0 || (step > 2 && facts.apartments === 0)) return 'next';
  const title = TEXT.stepOf(step, TEXT.names[step]);
  if (step === 2)
    return {
      title,
      text: TEXT.apartment,
      action: { label: TEXT.goApartments, hash: '#/appartamenti' },
    };
  if (step === 3)
    return {
      title,
      text: TEXT.tenants,
      action: {
        label: TEXT.goTenants,
        hash: `#/appartamenti/${encodeURIComponent(facts.apartmentId ?? '')}/inquilini`,
      },
    };
  if (step === 4)
    return {
      title,
      text: TEXT.statement,
      action: { label: TEXT.goMovements, hash: '#/movimenti' },
    };
  return {
    title,
    text: TEXT.bills,
    action: { label: TEXT.goHome, hash: '#/home' },
  };
}

/** From `step` on, the first step still to do; `'done'` past the 5th. */
export function settleStep(
  step: SetupStep,
  facts: SetupFacts,
): { step: SetupStep; view: SetupView } | 'done' {
  for (let n = step; n <= 5; n++) {
    const view = setupStepView(n as SetupStep, facts);
    if (view !== 'next') return { step: n as SetupStep, view };
  }
  return 'done';
}

/** What the strip says once the steps are done by themselves (R527, review round 1, I1). */
export const SETUP_DONE = {
  title: TEXT.doneTitle,
  text: TEXT.doneText,
};

/**
 * The strip, made once and kept over every drawing of the frame: its words change in a polite
 * live region, its buttons stay the same elements, so the focus is never taken from the page or
 * lost from «Lo faccio dopo». `done` is the state after the last step closed by itself: Robin
 * never leaves the page on its own, the person opens the summary or closes the strip.
 */
export function setupStrip(on: { later: () => void; summary: () => void; close: () => void }): {
  box: HTMLElement;
  /** `run`: at step 5 with one apartment waiting, the import of its card (choice 16, R602). */
  show: (step: SetupStep, view: SetupView, hash: string, run?: () => void) => void;
  done: () => void;
} {
  const box = el('section', 'setup-strip');
  box.setAttribute('aria-label', TEXT.strip);
  // Shown with its live region empty, the words come a moment later: a region that appears
  // already full is not read (review round 1, M2).
  box.hidden = true;
  const words = el('div', 'setup-strip-text');
  words.setAttribute('aria-live', 'polite');
  const label = el('p', 'setup-strip-label');
  const text = el('p', 'setup-strip-sentence');
  words.append(label, text);
  const bar = el('div', 'setup-strip-bar');
  bar.setAttribute('aria-hidden', 'true');
  const segments = [1, 2, 3, 4, 5].map(() => el('span', 'setup-strip-step'));
  bar.append(...segments);
  const go = el('a', 'btn btn-secondary btn-small');
  const press = (label: string, className: string, run: () => void): HTMLButtonElement => {
    const b = el('button', `btn ${className} btn-small`, label);
    b.type = 'button';
    b.addEventListener('click', (event) => {
      // A double click is one click, not two steps.
      if (event.detail <= 1) run();
    });
    return b;
  };
  let importNow: (() => void) | undefined;
  const imports = press(TEXT.importBills, 'btn-secondary', () => importNow?.());
  const later = press(TEXT.later, 'btn-link', on.later);
  const summary = press(TEXT.summary, 'btn-secondary', on.summary);
  const close = press(TEXT.close, 'btn-link', on.close);
  const actions = el('div', 'setup-strip-actions');
  actions.append(go, imports, later, summary, close);
  // Each state shows its own buttons when its words come: none before (no empty flash, N2).
  for (const b of [go, imports, later, summary, close]) b.hidden = true;
  box.append(words, bar, actions);
  let latest = (): void => undefined;
  const apply = (fill: () => void): void => {
    latest = () => {
      const had = document.activeElement;
      fill();
      // A button gone from under the focus hands it to the first one left.
      if (had instanceof HTMLElement && actions.contains(had) && had.hidden) {
        [...actions.children]
          .find((b): b is HTMLElement => b instanceof HTMLElement && !b.hidden)
          ?.focus();
      }
    };
    if (!box.hidden) {
      latest();
      return;
    }
    box.hidden = false;
    setTimeout(() => latest(), 0);
  };
  const say = (title: string, sentence: string, reached: number): void => {
    // Set only when they change: the same words again would be read again.
    if (label.textContent !== title) label.textContent = title;
    if (text.textContent !== sentence) text.textContent = sentence;
    segments.forEach((s, i) => s.classList.toggle('setup-strip-done', i < reached));
  };
  let finished = false;
  return {
    box,
    show: (step, view, hash, run) =>
      apply(() => {
        finished = false;
        say(view.title, view.text, step);
        go.textContent = view.action.label;
        go.href = view.action.hash;
        importNow = run;
        imports.hidden = run === undefined;
        // On the page of the step already, or the import at hand: nothing to go to.
        go.hidden = run !== undefined || pageOf(hash) === pageOf(view.action.hash);
        later.hidden = false;
        summary.hidden = true;
        close.hidden = true;
      }),
    done: () =>
      apply(() => {
        say(SETUP_DONE.title, SETUP_DONE.text, 5);
        go.hidden = true;
        imports.hidden = true;
        importNow = undefined;
        later.hidden = true;
        summary.hidden = false;
        close.hidden = false;
        // The last step closes after a save, maybe low on a long page: the strip comes into view
        // once, not at every drawing of the frame.
        if (!finished) box.scrollIntoView({ block: 'nearest' });
        finished = true;
      }),
  };
}
