import { describe, expect, it, vi } from 'vitest';
import { TEXT } from '../../src/shell-demo.text';

vi.mock('../../src/machine-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/machine-settings')>()),
  tauriSettingsBackend: {
    exists: () => Promise.resolve(false),
    readText: () => Promise.reject(new Error('missing')),
    writeText: () => Promise.resolve(),
  },
}));
vi.mock('../../src/pdf-view', () => ({
  pdfJsRenderer: { render: () => Promise.resolve({ pages: 1 }) },
}));

describe('the frame with the invented data in English', () => {
  it('the banner of the fixed data, the side bar and the tabs of «Da rivedere»', async () => {
    history.replaceState(null, '', '/?lingua=en#/da-rivedere');
    const { showShellDemo } = await import('../../src/shell-demo');
    await showShellDemo(true);
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('Development version: fixed, invented data.'),
    );
    expect(document.body.textContent).toContain(
      'Nothing is saved here. In the trial folder confirmations and changes work as in the app.',
    );
    expect(document.querySelector('.banner a')?.textContent).toBe('Open the trial folder');
    await vi.waitFor(() =>
      // R606 (F): each tab with the chip of what waits in it, said in its name.
      expect(
        [...document.querySelectorAll('nav.tabs a')].map((a) => [
          a.firstElementChild?.textContent,
          a.querySelector('.review-count')?.textContent,
          a.getAttribute('aria-label'),
        ]),
      ).toEqual([
        ['Documents', '1', 'Documents, 1 to review'],
        ['Transactions', '2', 'Transactions, 2 to review'],
      ]),
    );
    expect(document.querySelector('main h1')?.textContent).toBe('To review');
    history.replaceState(null, '', '/');
  });

  it('a phrase with a count, singular and plural', () => {
    expect(TEXT.namesToRead(1)).toBe(
      'A transaction imported earlier does not have the name of who paid or received: Robin can read it from the description.',
    );
    expect(TEXT.namesToRead(3)).toBe(
      '3 transactions imported earlier do not have the name of who paid or received: Robin can read it from the description.',
    );
  });
});
