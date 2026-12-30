import { describe, expect, it, vi } from 'vitest';
import { FileAccessError, UnreadableRecordsError, createWorkspace } from '@bollette/core';
import { presenceText, renderFirstRun } from '../../src/first-run';
import type { FirstRunInput } from '../../src/first-run';
import { TEXT } from '../../src/first-run.text';
import type { SettingsBackend } from '../../src/machine-settings';
import { TauriStore } from '../../src/tauri-store';
import { MemoryFs } from '../helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
const NOW = '2026-11-13T10:00:00.000Z';

function setup() {
  const fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  const store = new TauriStore(ROOT, fs);
  let saved: string | undefined;
  const settings: SettingsBackend = {
    exists: () => Promise.resolve(saved !== undefined),
    readText: () =>
      saved === undefined ? Promise.reject(new Error('missing')) : Promise.resolve(saved),
    writeText: (text) => {
      saved = text;
      return Promise.resolve();
    },
  };
  let ids = 0;
  const input = (over: Partial<FirstRunInput> = {}): FirstRunInput => ({
    settings,
    pickFolder: vi.fn(() => Promise.resolve(ROOT)),
    openStore: () => store,
    seeds: () => Promise.resolve([]),
    clock: () => NOW,
    newId: () => `id-${String(ids++)}`,
    schedule: () => () => undefined,
    onReady: vi.fn(),
    mode: 'new',
    ...over,
  });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  sessionStorage.clear();
  const save = (text: string) => {
    saved = text;
  };
  return { fs, store, root, input, save };
}

describe('the first start in English', () => {
  it('«Crea il gruppo»: title, step, fields and buttons', async () => {
    const { root, input } = setup();
    renderFirstRun(root, input());
    await vi.waitFor(() => expect(root.querySelector('h2')?.textContent).toBe('Create the group'));
    expect(root.querySelector('.first-run-subtitle')?.textContent).toBe('First time with Robin');
    expect(root.querySelector('.steps-label')?.textContent).toBe('STEP 1 OF 5 · GROUP AND FOLDER');
    expect([...root.querySelectorAll('.field-label')].map((l) => l.textContent)).toEqual([
      'Group name *',
      'Your name *',
      'Group folder *',
    ]);
    expect(
      [...root.querySelectorAll('button:not(.info-button)')].map((b) => b.textContent),
    ).toEqual(['Choose', 'Next', 'Open it']);
    // Choice 33: the intro is in the «i» of the title.
    const info = root.querySelector('.first-run-titles [aria-label="About Create the group"]');
    expect(document.getElementById(info?.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'The group is the folder where Robin saves everything. Whoever shares it with you is part of it and sees the same data.',
    );
  });

  it('«Apri una cartella di Robin»: the group found, with its counts', async () => {
    const { fs, root, input } = setup();
    let n = 0;
    await createWorkspace(
      new TauriStore(ROOT, fs),
      { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'user1' } },
      [],
      () => NOW,
      () => `seed-op-${String(n++)}`,
    );
    renderFirstRun(root, input({ mode: 'join' }));
    await vi.waitFor(() =>
      expect(root.querySelector('h2')?.textContent).toBe('Open a Robin folder'),
    );
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Choose')?.click();
    await vi.waitFor(() =>
      expect(root.querySelector('.banner-ok .banner-title')?.textContent).toBe(
        'Group «Gruppo» found',
      ),
    );
    expect(root.querySelector('.banner-ok .banner-detail')?.textContent).toMatch(
      /^0 apartments · 0 tenants · updated by user1 on \d\d\/\d\d\/2026 \d\d:\d\d$/,
    );
  });

  it('who else is working, singular and plural', () => {
    const names = new Map([
      ['a', 'user1'],
      ['b', 'user2'],
    ]);
    expect(presenceText(['a'], names)).toBe('user1 is working');
    expect(presenceText(['a', 'b'], names)).toBe('user1 and user2 are working');
    expect(presenceText(['x'], names)).toBe('Another user is working');
  });

  it('a core error of reading is worded in English, without path or code (WORDS-1)', async () => {
    for (const error of [
      new FileAccessError('_app/workspace.json', 'EACCES'),
      new UnreadableRecordsError('user', [
        { id: 'u-1', path: '_app/dati/user/u-1.json', reason: 'forked' },
      ]),
      new UnreadableRecordsError('user', [
        { id: 'u-1', path: '_app/dati/user/u-1.json', reason: 'unreadable' },
        { id: 'u-2', path: '_app/dati/user/u-2.json', reason: 'future-version' },
      ]),
    ]) {
      const { fs, store, root, input, save } = setup();
      let n = 0;
      await createWorkspace(
        new TauriStore(ROOT, fs),
        { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'user1' } },
        [],
        () => NOW,
        () => `seed-op-${String(n++)}`,
      );
      save(JSON.stringify({ folder: ROOT, userId: 'u-1' }));
      store.list = () => Promise.reject(error);
      renderFirstRun(root, input({ mode: undefined }));
      await vi.waitFor(() => expect(root.querySelector('h2')?.textContent).toBe('Read-only'));
      const notNow =
        'A file of the folder cannot be read now: wait for the sync to finish and try again.';
      const expected =
        error instanceof FileAccessError
          ? [notNow]
          : error.records.length === 1
            ? [
                'Some data were changed on two computers at almost the same time. 1 item: choose the version to keep.',
              ]
            : [
                notNow,
                'Some data are from a newer version of Robin: the folder is read-only. Update Robin to change them.',
              ];
      for (const sentence of expected) expect(root.textContent).toContain(sentence);
      expect(root.querySelector('[lang="it"]')).toBeNull();
      for (const internal of ['_app', 'EACCES', 'u-1', 'u-2', 'pnpm']) {
        expect(root.textContent).not.toContain(internal);
      }
    }
  });
});

describe('the read-only texts of the first start in English', () => {
  it('a damaged file of the change log: what to do, also outside Dropbox (STORE-4)', () => {
    expect(TEXT.readOnly['damaged-journal']).toBe(
      'A file of the change log is empty or damaged. Wait for the sync to finish and check again; if the message persists, restore the file, without deleting it, from an earlier version (for example from the version history of Dropbox) or from a backup.',
    );
  });
});
