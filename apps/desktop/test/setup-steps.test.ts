import { describe, expect, it, vi } from 'vitest';
import shellCss from '../src/shell.css?raw';
import { SETUP_DONE, settleStep, setupStepView, setupStrip } from '../src/setup-steps';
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
  const named = (box: HTMLElement, text: string) =>
    [...box.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('announces the step politely, keeps its buttons and their focus, and hides the way to the page one is on', async () => {
    const onLater = vi.fn();
    const strip = setupStrip({ later: onLater, summary: vi.fn(), close: vi.fn() });
    document.body.replaceChildren(strip.box);
    expect(strip.box.hidden).toBe(true);
    const view = setupStepView(2, none);
    if (view === 'next') throw new Error('step 2 of an empty group');
    strip.show(2, view, '#/home');
    const live = strip.box.querySelector('[aria-live="polite"]');
    // The region is on screen empty first, then filled: the first step is announced too (M2).
    expect(strip.box.hidden).toBe(false);
    expect(live?.textContent).toBe('');
    // Until the words come, no button shows either: nothing flashes empty (N2).
    expect(
      [...strip.box.querySelectorAll('a, button')].every((b) => (b as HTMLElement).hidden),
    ).toBe(true);
    await tick();
    expect(live?.textContent).toContain('PASSO 2 DI 5 · APPARTAMENTO');
    expect(live?.textContent).toContain('Senza un appartamento gli altri passi si saltano.');
    expect(named(strip.box, 'Vedi il riepilogo').hidden).toBe(true);
    expect(named(strip.box, 'Chiudi').hidden).toBe(true);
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

  it('done by itself: says so, with «Vedi il riepilogo» and «Chiudi», and keeps the focus in the strip', async () => {
    const on = { later: vi.fn(), summary: vi.fn(), close: vi.fn() };
    const strip = setupStrip(on);
    document.body.replaceChildren(strip.box);
    const view = setupStepView(5, flat);
    if (view === 'next') throw new Error('step 5 with an apartment');
    strip.show(5, view, '#/home');
    await tick();
    named(strip.box, 'Lo faccio dopo').focus();
    strip.done();
    const live = strip.box.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe(`${SETUP_DONE.title}${SETUP_DONE.text}`);
    expect(SETUP_DONE.title).toBe('PRIMI PASSI COMPLETATI');
    expect(strip.box.querySelector('a')?.hidden).toBe(true);
    expect(named(strip.box, 'Lo faccio dopo').hidden).toBe(true);
    expect(strip.box.querySelectorAll('.setup-strip-done')).toHaveLength(5);
    // The button under the focus went: the focus goes to the first one left.
    expect(document.activeElement).toBe(named(strip.box, 'Vedi il riepilogo'));
    named(strip.box, 'Vedi il riepilogo').click();
    named(strip.box, 'Chiudi').click();
    expect(on.summary).toHaveBeenCalledOnce();
    expect(on.close).toHaveBeenCalledOnce();
    expect(on.later).not.toHaveBeenCalled();
  });

  it('done by itself: comes into view once, the page may be scrolled past it (T5b)', async () => {
    const strip = setupStrip({ later: vi.fn(), summary: vi.fn(), close: vi.fn() });
    document.body.replaceChildren(strip.box);
    const scroll = vi.spyOn(strip.box, 'scrollIntoView');
    const view = setupStepView(5, flat);
    if (view === 'next') throw new Error('step 5 with an apartment');
    strip.show(5, view, '#/home');
    await tick();
    expect(scroll).not.toHaveBeenCalled();
    strip.done();
    expect(scroll).toHaveBeenCalledOnce();
    expect(scroll.mock.calls[0]?.[0]).toMatchObject({ block: 'nearest' });
    // Every drawing of the frame says «done» again: the page is not pulled back each time.
    strip.done();
    expect(scroll).toHaveBeenCalledOnce();
    // Scrolled up to it, it stops below the sticky top bar, not under it.
    expect(shellCss).toMatch(
      /\.shell \.setup-strip \{[^}]*scroll-margin-top: calc\(64px \+ var\(--spazio-16\)\);/,
    );
  });
});

describe('the strip of step 5 (choice 16, R602)', () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const fifth = () => {
    const view = setupStepView(5, flat);
    if (view === 'next') throw new Error('step 5 with an apartment');
    return view;
  };
  const shown = (box: HTMLElement) =>
    [...box.querySelectorAll<HTMLElement>('.setup-strip-actions > *')]
      .filter((b) => !b.hidden)
      .map((b) => `${b.tagName.toLowerCase()} ${b.textContent ?? ''}`);

  it('with one apartment waiting, its button runs the import, as the card of the Home does', async () => {
    const strip = setupStrip({ later: vi.fn(), summary: vi.fn(), close: vi.fn() });
    document.body.replaceChildren(strip.box);
    const run = vi.fn();
    strip.show(5, fifth(), '#/home', run);
    await tick();
    expect(shown(strip.box)).toEqual(['button Importa le bollette', 'button Lo faccio dopo']);
    const go = [...strip.box.querySelectorAll('button')].find(
      (b) => b.textContent === 'Importa le bollette',
    );
    expect(go?.className).toBe('btn btn-secondary btn-small');
    go?.click();
    expect(run).toHaveBeenCalledOnce();
    // A double click is one import.
    go?.dispatchEvent(new MouseEvent('click', { detail: 2 }));
    expect(run).toHaveBeenCalledOnce();
    // Done: the import goes with the other buttons of the step.
    strip.done();
    expect(go?.hidden).toBe(true);
  });

  it('with several apartments, no button on the Home, however its address is written', async () => {
    const strip = setupStrip({ later: vi.fn(), summary: vi.fn(), close: vi.fn() });
    document.body.replaceChildren(strip.box);
    for (const hash of ['', '#', '#/', '#/home', '#/home/', '#/nowhere']) {
      strip.show(5, fifth(), hash);
      await tick();
      expect(shown(strip.box)).toEqual(['button Lo faccio dopo']);
    }
    // Elsewhere, the way to the Home stays.
    strip.show(5, fifth(), '#/scadenze');
    expect(shown(strip.box)).toEqual(['a Vai alla Home', 'button Lo faccio dopo']);
  });

  it('never links to the page on screen, read by page', async () => {
    const strip = setupStrip({ later: vi.fn(), summary: vi.fn(), close: vi.fn() });
    document.body.replaceChildren(strip.box);
    const movements = setupStepView(4, flat);
    const tenants = setupStepView(3, flat);
    if (movements === 'next' || tenants === 'next') throw new Error('steps 3 and 4 to do');
    strip.show(4, movements, '#/movimenti/m%201');
    await tick();
    expect(shown(strip.box)).toEqual(['button Lo faccio dopo']);
    strip.show(3, tenants, '#/appartamenti/apt%201/inquilini/');
    expect(shown(strip.box)).toEqual(['button Lo faccio dopo']);
    // The page of one tenant is not the list where «Aggiungi inquilino» is.
    strip.show(3, tenants, '#/appartamenti/apt%201/inquilini/t1');
    expect(shown(strip.box)).toEqual(['a Vai agli inquilini', 'button Lo faccio dopo']);
  });
});
