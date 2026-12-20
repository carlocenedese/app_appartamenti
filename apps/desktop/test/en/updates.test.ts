import { describe, expect, it, vi } from 'vitest';
import type { SettingsBackend } from '../../src/machine-settings';
import { renderUpdatesPanel } from '../../src/updates';
import type { UpdateBackend } from '../../src/updates';

describe('«Aggiornamenti» in English', () => {
  it('title, buttons and an update on offer', async () => {
    sessionStorage.clear();
    const settings: SettingsBackend = {
      exists: () => Promise.resolve(true),
      readText: () => Promise.resolve('{"checkUpdates":true}'),
      writeText: () => Promise.resolve(),
    };
    const updater: UpdateBackend = {
      check: vi.fn(() =>
        Promise.resolve({
          version: '0.2.0',
          currentVersion: '0.1.9',
          install: () => Promise.resolve(),
          close: () => Promise.resolve(),
        }),
      ),
      restart: () => Promise.resolve(),
    };
    const root = document.createElement('section');
    await renderUpdatesPanel(root, { settings, updater });
    expect(root.querySelector('h2')?.textContent).toBe('Updates');
    expect(root.querySelector('label')?.textContent).toBe('Check at start');
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Check now')?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(root.querySelector('.updates-status')?.textContent).toBe(
      'Version 0.2.0 is available (in use: 0.1.9).',
    );
    expect([...root.querySelectorAll('button')].map((b) => b.textContent)).toContain(
      'Install and restart',
    );
  });
});
