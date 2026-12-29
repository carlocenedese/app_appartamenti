import { describe, expect, it } from 'vitest';
import {
  loadMachineSettings,
  moved,
  sameFolder,
  saveMachineSettings,
  updateMachineSettings,
} from '../src/machine-settings';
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
      language: 'it' as const,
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

  it('keeps the text size and reads an unknown one as no choice (R574)', async () => {
    expect(await loadMachineSettings(memoryBackend('{"textSize":"large"}'))).toEqual({
      textSize: 'large',
    });
    expect(await loadMachineSettings(memoryBackend('{"folder":"/x","textSize":"huge"}'))).toEqual({
      folder: '/x',
    });
  });

  it('keeps the language and reads an unknown one as no choice, keeping the rest (plan 106)', async () => {
    expect(await loadMachineSettings(memoryBackend('{"language":"en"}'))).toEqual({
      language: 'en',
    });
    expect(await loadMachineSettings(memoryBackend('{"folder":"/x","language":"fr"}'))).toEqual({
      folder: '/x',
    });
    expect(await loadMachineSettings(memoryBackend('{"folder":"/x","language":7}'))).toEqual({
      folder: '/x',
    });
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

  it('reads a bad pending creation as none, keeping the rest (STORE-5)', async () => {
    const pendingWorkspace = { folder: '/D', workspaceId: 'w-1', userId: 'u-1' };
    expect(
      await loadMachineSettings(memoryBackend(JSON.stringify({ folder: '/D', pendingWorkspace }))),
    ).toEqual({ folder: '/D', pendingWorkspace });
    for (const bad of [7, { folder: '/D' }, { ...pendingWorkspace, userId: '' }])
      expect(
        await loadMachineSettings(
          memoryBackend(JSON.stringify({ folder: '/D', theme: 'dark', pendingWorkspace: bad })),
        ),
      ).toEqual({ folder: '/D', theme: 'dark' });
  });

  it('refuses to save settings of the wrong shape', async () => {
    const backend = memoryBackend();
    await expect(saveMachineSettings(backend, { folder: '' })).rejects.toThrow();
    expect(backend.text).toBeUndefined();
  });

  const entry = (folder: string, name: string) => ({
    folder,
    workspaceId: `ws-${name}`,
    name,
    userId: 'u-1',
  });

  it('reads back the list of group folders, and a file without it as before (plan 104)', async () => {
    const backend = memoryBackend();
    const groups = [entry('/Dropbox/Gruppo', 'Gruppo A'), entry('/Dropbox/Gruppo B', 'Gruppo B')];
    await saveMachineSettings(backend, { folder: '/Dropbox/Gruppo', groups });
    expect(await loadMachineSettings(backend)).toEqual({ folder: '/Dropbox/Gruppo', groups });
    expect(await loadMachineSettings(memoryBackend('{"folder":"/D","userId":"u-1"}'))).toEqual({
      folder: '/D',
      userId: 'u-1',
    });
  });

  it('drops a bad entry of the list, or a list that is no list, never the folder', async () => {
    const good = entry('/Dropbox/Gruppo', 'Gruppo A');
    const bad = { folder: '/Dropbox/Gruppo B', name: 'Gruppo B', userId: 'u-1' };
    const text = JSON.stringify({ folder: '/D', userId: 'u-1', groups: [bad, good] });
    expect(await loadMachineSettings(memoryBackend(text))).toEqual({
      folder: '/D',
      userId: 'u-1',
      groups: [good],
    });
    const seven = await loadMachineSettings(memoryBackend('{"folder":"/D","groups":7}'));
    expect(seven).toEqual({ folder: '/D' });
    expect(seven.groups).toBeUndefined();
  });

  it('keeps a field of a newer version in an entry', async () => {
    const group = { ...entry('/Dropbox/Gruppo', 'Gruppo A'), color: 'blu' };
    const back = await loadMachineSettings(memoryBackend(JSON.stringify({ groups: [group] })));
    expect(back.groups).toEqual([group]);
  });

  it('sameFolder: NFC on both, Windows paths also without case', () => {
    expect(sameFolder('/Dropbox/Città', '/Dropbox/Citta\u0300')).toBe(true);
    expect(sameFolder('C:\\Dropbox\\Gruppo', 'c:\\dropbox\\gruppo')).toBe(true);
    expect(sameFolder('/Dropbox/Gruppo', '/dropbox/gruppo')).toBe(false);
  });

  it('moved: the same folder in NFD keeps the steps, another folder drops them', () => {
    const here = { folder: '/Dropbox/Città', setupStep: 3 as const };
    expect(moved(here, '/Dropbox/Citta\u0300')).toBe(here);
    expect(moved(here, '/Dropbox/Altra')).toEqual({ folder: '/Dropbox/Altra' });
    expect(moved({}, '/Dropbox/Altra')).toEqual({ folder: '/Dropbox/Altra' });
  });
});

describe('updateMachineSettings', () => {
  /** A file half written while it is being saved, as the real one (in place, not atomic). */
  const slow = (text: string) => {
    const b = memoryBackend(text);
    b.writeText = async (next) => {
      b.text = next.slice(0, 5);
      await new Promise((done) => setTimeout(done, 2));
      b.text = next;
    };
    return b;
  };

  it('writes one at a time: choices made in the same instant are all kept (R610)', async () => {
    const backend = slow('{"folder":"/Dropbox/Gruppo"}');
    const writes = [
      updateMachineSettings(backend, { leftovers: {} }),
      updateMachineSettings(backend, { theme: 'dark' }),
      updateMachineSettings(backend, { checkUpdates: false }),
      updateMachineSettings(backend, { language: 'en' }),
    ];
    // Read in the middle of a write: never as a file that does not read.
    await new Promise((done) => setTimeout(done, 1));
    expect((await loadMachineSettings(backend)).folder).toBe('/Dropbox/Gruppo');
    await Promise.all(writes);
    expect(await loadMachineSettings(backend)).toEqual({
      folder: '/Dropbox/Gruppo',
      leftovers: {},
      theme: 'dark',
      checkUpdates: false,
      language: 'en',
    });
  });

  it('never writes over a file that does not read, and goes on after a failure', async () => {
    const backend = memoryBackend('{"folder": "/Dropbox/Gru');
    await expect(updateMachineSettings(backend, { theme: 'dark' })).rejects.toThrow();
    expect(backend.text).toBe('{"folder": "/Dropbox/Gru');
    backend.text = '{"folder":"/Dropbox/Gruppo"}';
    await updateMachineSettings(backend, { theme: 'dark' });
    expect(await loadMachineSettings(backend)).toEqual({
      folder: '/Dropbox/Gruppo',
      theme: 'dark',
    });
  });
});
