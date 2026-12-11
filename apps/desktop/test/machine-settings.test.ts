import { describe, expect, it } from 'vitest';
import { loadMachineSettings, saveMachineSettings } from '../src/machine-settings';
import type { SettingsBackend } from '../src/machine-settings';

/** One text file in memory; reading a missing file fails like the file plugin does. */
function memoryBackend(text?: string): SettingsBackend & { text?: string } {
  const b: SettingsBackend & { text?: string } = {
    exists: () => Promise.resolve(b.text !== undefined),
    readText: () =>
      b.text === undefined ? Promise.reject(new Error('not found')) : Promise.resolve(b.text),
    writeText: (t) => {
      b.text = t;
      return Promise.resolve();
    },
  };
  if (text !== undefined) b.text = text;
  return b;
}

describe('machine settings', () => {
  it('reads back what it saved', async () => {
    const backend = memoryBackend();
    const settings = {
      folder: '/Dropbox/Gruppo',
      userId: 'u-1',
      language: 'it',
      theme: 'system' as const,
      pendingWorkspace: { folder: '/Dropbox/Altro', workspaceId: 'ws-1', userId: 'u-2' },
    };
    await saveMachineSettings(backend, settings);
    expect(await loadMachineSettings(backend)).toEqual(settings);
  });

  it('gives {} for a missing file, text that is not JSON, or JSON of another shape', async () => {
    expect(await loadMachineSettings(memoryBackend())).toEqual({});
    expect(await loadMachineSettings(memoryBackend('{"folder": '))).toEqual({});
    expect(await loadMachineSettings(memoryBackend('{"folder": 7}'))).toEqual({});
    expect(await loadMachineSettings(memoryBackend('[]'))).toEqual({});
  });

  it('reads an unknown theme as no choice, keeping the rest', async () => {
    const backend = memoryBackend('{"folder":"/Dropbox/Gruppo","theme":"seppia"}');
    expect(await loadMachineSettings(backend)).toEqual({ folder: '/Dropbox/Gruppo' });
  });

  it('keeps the side bar choice and reads an unknown one as no choice', async () => {
    expect(await loadMachineSettings(memoryBackend('{"sidebar":"icons"}'))).toEqual({
      sidebar: 'icons',
    });
    expect(await loadMachineSettings(memoryBackend('{"sidebar":"wide"}'))).toEqual({});
  });

  it('keeps the step of «Inizia da zero» and reads an unknown one as no step (plan 97)', async () => {
    for (const step of [2, 3, 4, 5, 'done'])
      expect(await loadMachineSettings(memoryBackend(JSON.stringify({ setupStep: step })))).toEqual(
        { setupStep: step },
      );
    for (const step of [1, 6, '2', 'fatto'])
      expect(
        await loadMachineSettings(memoryBackend(JSON.stringify({ folder: '/D', setupStep: step }))),
      ).toEqual({ folder: '/D' });
  });

  it('refuses to save settings of the wrong shape', async () => {
    const backend = memoryBackend();
    await expect(
      saveMachineSettings(backend, { pendingWorkspace: { workspaceId: '' } } as never),
    ).rejects.toThrow();
    expect(backend.text).toBeUndefined();
  });
});
