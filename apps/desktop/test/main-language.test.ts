import { CORE_VERSION } from '@bollette/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  history.replaceState(null, '', '/');
  document.documentElement.removeAttribute('lang');
  document.body.replaceChildren();
  vi.doUnmock('../src/shell-demo');
  vi.doUnmock('../src/first-run');
});

/** main.ts as the window loads it, at `address`; the modules it loaded, once the language is set. */
async function start(address: string) {
  history.replaceState(null, '', address);
  const line = document.createElement('p');
  line.id = 'version';
  document.body.replaceChildren(line);
  vi.resetModules();
  // Whatever the address, main.ts starts no view here: nothing runs after the assertions.
  vi.doMock('../src/shell-demo', () => ({ showShellDemo: () => Promise.resolve() }));
  vi.doMock('../src/first-run', () => ({ renderFirstRun: () => ({ stop: () => undefined }) }));
  const main = await import('../src/main');
  await vi.waitFor(() => expect(document.documentElement.lang).not.toBe(''));
  return { main, line, i18n: await import('../src/i18n') };
}

describe('the language as the window starts (plan 106)', () => {
  it('is Italian with nothing in the address, and says so on <html>', async () => {
    const { main, line, i18n } = await start('/');
    expect(document.documentElement.lang).toBe('it');
    expect(i18n.language()).toBe('it');
    expect(line.textContent).toBe(`Robin, motore ${CORE_VERSION}`);
    expect(main.renderVersion()).toBe(`Robin, motore ${CORE_VERSION}`);
  });

  it('?lingua=en in the development browser: set before a view is loaded', async () => {
    const { line, i18n } = await start('/?lingua=en');
    expect(document.documentElement.lang).toBe('en');
    expect(i18n.language()).toBe('en');
    expect(line.textContent).toBe(`Robin, engine ${CORE_VERSION}`);
    // A view imported from here on has its module constants in English.
    expect((await import('../src/theme.text')).TEXT.title).toBe('Appearance');
  });
});
