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
});
