import { describe, expect, it, vi } from 'vitest';
import { renderFolderStatus } from '../../src/folder-status';
import type { ForkVersion } from '../../src/folder-status';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the banners of a read-only folder in English', () => {
  const draw = (paths: string[]) => {
    const root = document.createElement('div');
    const versions: ForkVersion[] = [
      { opId: 'a', who: 'user1', at: '2026-11-23T10:02:00.000Z', summary: 'Canone cambiato.' },
    ];
    renderFolderStatus(root, {
      reasons: [
        { code: 'conflict-copies', paths },
        { code: 'forked', paths },
      ],
      actions: {
        recheck: vi.fn(),
        raise: vi.fn(() => Promise.resolve()),
        repair: vi.fn(() => Promise.resolve('repaired' as const)),
        canKeep: true,
        versions: vi.fn(() => Promise.resolve(versions)),
        keep: vi.fn(() => Promise.resolve()),
      },
      toast: vi.fn(),
    });
    return root;
  };

  it('titles, buttons and counts, singular and plural', async () => {
    const one = draw(['_app/dati/bill/b1.json']);
    expect([...one.querySelectorAll('.banner-title')].map((p) => p.textContent)).toEqual([
      'Dropbox has created conflicted copies.',
      'Some data were changed on two computers at almost the same time.',
    ]);
    expect([...one.querySelectorAll('.banner-detail')].map((p) => p.textContent)).toEqual([
      '1 copy in _app: Robin does not use it. Compare it with the original file and, if it is not needed, move it out of _app; Robin does not choose by itself.',
      '1 item: choose the version to keep. Until then the folder is read-only.',
    ]);
    expect([...one.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Check again',
      'Choose the version',
    ]);
    const two = draw(['_app/dati/bill/b1.json', '_app/dati/bill/b2.json']);
    expect(two.querySelectorAll('.banner-detail')[1]?.textContent).toBe(
      '2 items: choose the version to keep, one at a time. Until then the folder is read-only.',
    );
    // The version chosen: the journal line stays as it is written.
    [...one.querySelectorAll('button')]
      .find((b) => b.textContent === 'Choose the version')
      ?.click();
    await flush();
    expect(one.querySelector('h2')?.textContent).toBe('Choose the version to keep');
    expect(one.querySelector('.fork-summary')?.textContent).toBe('Canone cambiato.');
    expect(one.querySelector('.fork-summary')?.getAttribute('lang')).toBe('it');
    expect(one.querySelector('.fork-version button')?.textContent).toBe('Keep this one');
  });

  it('a damaged file of the change log: what to do, «Set aside» and its messages (STORE-4)', async () => {
    const draw = (
      canSetAside: boolean,
      result: 'set-aside' | 'not-moved' = 'set-aside',
      paths = ['_app/journal/x.json'],
    ) => {
      const root = document.createElement('div');
      const toast = vi.fn();
      renderFolderStatus(root, {
        reasons: [
          {
            code: 'damaged-journal',
            paths,
            ...(canSetAside ? { canSetAside } : {}),
          },
        ],
        actions: {
          recheck: vi.fn(),
          raise: vi.fn(() => Promise.resolve()),
          repair: vi.fn(() => Promise.resolve('repaired' as const)),
          canKeep: true,
          versions: vi.fn(() => Promise.resolve([])),
          keep: vi.fn(() => Promise.resolve()),
          setAside: () => Promise.resolve(result),
        },
        toast,
      });
      const buttons = [...root.querySelectorAll('button')];
      const aside = buttons.find((b) => b.textContent === 'Set aside');
      const detail = root.querySelector('.banner-detail')?.textContent;
      return { root, toast, buttons, aside, detail };
    };
    const plain = draw(false);
    expect(plain.root.querySelector('.banner-title')?.textContent).toBe(
      'A file of the change log is empty or damaged.',
    );
    expect(plain.detail).toBe(
      'Wait for the sync to finish and check again. If it persists, restore it, without deleting it, from an earlier version (for example from the version history of Dropbox) or from a backup.',
    );
    expect(plain.buttons.map((b) => b.textContent)).toEqual(['Check again']);

    const safe = draw(true);
    expect(safe.detail).toBe(
      'Wait for the sync to finish and check again. If it persists, set it aside: Robin moves it out of the change log without deleting it; then check the last change you had made and, if it is missing, make it again.',
    );
    expect(safe.buttons.map((b) => b.textContent)).toEqual(['Set aside', 'Check again']);
    safe.aside?.click();
    await flush();
    expect(safe.toast).toHaveBeenCalledWith('File set aside.');

    const stuck = draw(true, 'not-moved');
    stuck.aside?.click();
    await flush();
    expect(stuck.root.querySelector('[role="alert"]')?.textContent).toBe(
      'The file could not be set aside. Try again in a moment.',
    );

    const both = ['_app/journal/x.json', '_app/journal/y.json'];
    const two = draw(true, 'set-aside', both);
    expect(two.detail).toBe(
      'Wait for the sync to finish and check again. If they persist, set them aside: Robin moves them out of the change log without deleting them; then check the last changes you had made and, if one is missing, make it again.',
    );
    two.aside?.click();
    await flush();
    expect(two.toast).toHaveBeenCalledWith('2 files set aside.');
    const twoStuck = draw(true, 'not-moved', both);
    twoStuck.aside?.click();
    await flush();
    expect(twoStuck.root.querySelector('[role="alert"]')?.textContent).toBe(
      'Not all the files could be set aside. Try again in a moment.',
    );
  });
});
