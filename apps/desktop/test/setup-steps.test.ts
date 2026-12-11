import { describe, expect, it, vi } from 'vitest';
import { settleStep, setupStepView, setupStrip } from '../src/setup-steps';
import type { SetupFacts } from '../src/setup-steps';

// A new group: nothing in it yet.
const none: SetupFacts = { apartments: 0, tenants: 0, movements: 0, bills: 0 };
const flat: SetupFacts = { ...none, apartments: 1, apartmentId: 'apt 1' };

describe('setupStepView', () => {
  it('names each step as the steps bar of the first start does, and leads to its screen', () => {
    const views = ([2, 3, 4, 5] as const).map((step) => setupStepView(step, flat));
    expect(views.map((v) => (v === 'next' ? v : v.title))).toEqual([
      'next',
      'PASSO 3 DI 5 · INQUILINI',
      'PASSO 4 DI 5 · ESTRATTO CONTO',
      'PASSO 5 DI 5 · BOLLETTE',
    ]);
    expect(setupStepView(2, none)).toMatchObject({
      title: 'PASSO 2 DI 5 · APPARTAMENTO',
      action: { hash: '#/appartamenti' },
    });
    expect(views.map((v) => (v === 'next' ? v : v.action.hash))).toEqual([
      'next',
      '#/appartamenti/apt%201/inquilini',
      '#/movimenti',
      '#/home',
    ]);
    for (const v of [setupStepView(2, none), ...views]) {
      if (v !== 'next') expect(v.text).not.toBe('');
    }
  });

  it('a step closes by itself once its thing exists', () => {
    expect(setupStepView(2, flat)).toBe('next');
    expect(setupStepView(3, { ...flat, tenants: 1 })).toBe('next');
    expect(setupStepView(4, { ...flat, movements: 1 })).toBe('next');
    expect(setupStepView(5, { ...flat, bills: 1 })).toBe('next');
  });

  it('without an apartment the steps 3–5 have nothing to lead to and are passed', () => {
    for (const step of [3, 4, 5] as const) expect(setupStepView(step, none)).toBe('next');
  });
});

describe('settleStep', () => {
  it('stays on a step to do, passes the ones done, and is done after the 5th', () => {
    expect(settleStep(2, none)).toMatchObject({ step: 2 });
    expect(settleStep(2, flat)).toMatchObject({ step: 3 });
    expect(settleStep(2, { ...flat, tenants: 2, movements: 9 })).toMatchObject({ step: 5 });
    expect(settleStep(3, { ...flat, tenants: 1, movements: 1, bills: 1 })).toBe('done');
    // A step left for later (`step` already past it) is not offered again.
    expect(settleStep(4, flat)).toMatchObject({ step: 4 });
  });
});

describe('setupStrip', () => {
  it('announces the step politely, keeps its buttons and their focus, and hides the way to the page one is on', () => {
    const onLater = vi.fn();
    const strip = setupStrip(onLater);
    document.body.replaceChildren(strip.box);
    const view = setupStepView(2, none);
    if (view === 'next') throw new Error('step 2 of an empty group');
    strip.show(2, view, '#/home');
    const live = strip.box.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain('PASSO 2 DI 5 · APPARTAMENTO');
    // Only the words are announced: the buttons stay out of the live region.
    expect(live?.querySelector('a, button')).toBeNull();
    const go = strip.box.querySelector('a') as HTMLAnchorElement;
    expect(go.getAttribute('href')).toBe('#/appartamenti');
    expect(go.hidden).toBe(false);
    expect(strip.box.querySelectorAll('.setup-strip-step')).toHaveLength(5);
    expect(strip.box.querySelectorAll('.setup-strip-done')).toHaveLength(2);
    const later = [...strip.box.querySelectorAll('button')].find(
      (b) => b.textContent === 'Lo faccio dopo',
    ) as HTMLButtonElement;
    later.focus();
    later.click();
    expect(onLater).toHaveBeenCalledOnce();
    // A double click is one «Lo faccio dopo», not two steps.
    later.dispatchEvent(new MouseEvent('click', { detail: 2 }));
    expect(onLater).toHaveBeenCalledOnce();
    const next = setupStepView(3, flat);
    if (next === 'next') throw new Error('step 3 with an apartment');
    strip.show(3, next, '#/appartamenti');
    expect(live?.textContent).toContain('PASSO 3 DI 5 · INQUILINI');
    expect(document.activeElement).toBe(later);
    // Already on the page of the step: no link to it.
    strip.show(2, view, '#/appartamenti');
    expect(go.hidden).toBe(true);
  });
});
