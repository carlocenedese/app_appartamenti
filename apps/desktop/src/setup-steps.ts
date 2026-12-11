/**
 * The steps 2–5 of «Inizia da zero» (plan 97 Task 4, choice of user1 of 11 December 2026, R527):
 * no screens of their own, a strip over the pages of the frame that leads to the screens there
 * are already. A step closes by itself once its thing exists; the counts come from the core
 * (`setupCounts`), the strip only compares them with zero.
 */
import './first-run.css';
import { el } from './view-util';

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

const NAMES = { 2: 'APPARTAMENTO', 3: 'INQUILINI', 4: 'ESTRATTO CONTO', 5: 'BOLLETTE' } as const;

/**
 * The strip of `step`, or `'next'` when the step is done. Without an apartment the steps 3–5 are
 * passed too: a tenant, an account and a bill each belong to one (R527).
 */
export function setupStepView(step: SetupStep, facts: SetupFacts): SetupView | 'next' {
  const done = [facts.apartments, facts.tenants, facts.movements, facts.bills][step - 2] ?? 0;
  if (done > 0 || (step > 2 && facts.apartments === 0)) return 'next';
  const title = `PASSO ${String(step)} DI 5 · ${NAMES[step]}`;
  if (step === 2)
    return {
      title,
      text: 'Aggiungi il primo appartamento: in Appartamenti, «Aggiungi appartamento».',
      action: { label: 'Vai ad Appartamenti', hash: '#/appartamenti' },
    };
  if (step === 3)
    return {
      title,
      text: 'Aggiungi chi abita nell’appartamento: in Inquilini, «Aggiungi inquilino».',
      action: {
        label: 'Vai agli inquilini',
        hash: `#/appartamenti/${encodeURIComponent(facts.apartmentId ?? '')}/inquilini`,
      },
    };
  if (step === 4)
    return {
      title,
      text: 'Importa l’estratto conto della banca: in Da rivedere · Movimenti, «Importa estratto conto».',
      action: { label: 'Vai ai movimenti', hash: '#/movimenti' },
    };
  return {
    title,
    text: 'Importa le bollette dell’anno in corso dalla Home, o mettine i PDF nella cartella Da_smistare dell’appartamento.',
    action: { label: 'Vai alla Home', hash: '#/home' },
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

/**
 * The strip, made once and kept over every drawing of the frame: its words change in a polite
 * live region, its buttons stay the same elements, so the focus is never taken from the page or
 * lost from «Lo faccio dopo».
 */
export function setupStrip(onLater: () => void): {
  box: HTMLElement;
  show: (step: SetupStep, view: SetupView, hash: string) => void;
} {
  const box = el('section', 'setup-strip');
  box.setAttribute('aria-label', 'Primi passi');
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
  const later = el('button', 'btn btn-link btn-small', 'Lo faccio dopo');
  later.type = 'button';
  later.addEventListener('click', (event) => {
    // A double click is one «Lo faccio dopo», not two steps.
    if (event.detail <= 1) onLater();
  });
  const actions = el('div', 'setup-strip-actions');
  actions.append(go, later);
  box.append(words, bar, actions);
  return {
    box,
    show: (step, view, hash) => {
      // Set only when they change: the same words again would be read again.
      if (label.textContent !== view.title) label.textContent = view.title;
      if (text.textContent !== view.text) text.textContent = view.text;
      segments.forEach((s, i) => s.classList.toggle('setup-strip-done', i < step));
      go.textContent = view.action.label;
      go.href = view.action.hash;
      // On the page of the step already: nothing to go to.
      go.hidden = hash === view.action.hash;
    },
  };
}
