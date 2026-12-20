import { describe, expect, it, vi } from 'vitest';
import { readJournal } from '@bollette/core';
import { avatarPicker } from '../../src/avatar';
import { removeAvatarLook, saveAvatarLook } from '../../src/avatar-data';
import { openTrialFolder } from '../../src/trial-folder';

describe('the image panel in English', () => {
  it('names, colours and buttons', () => {
    const host = avatarPicker(
      { kind: 'user', id: 'u-1' },
      { kind: 'robin', color: 'laguna' },
      'user1',
      '',
      {
        save: vi.fn(() => Promise.resolve({ ok: true as const, text: '' })),
        remove: vi.fn(() => Promise.resolve({ ok: true as const, text: '' })),
        toast: vi.fn(),
        remember: vi.fn(),
      },
    );
    document.body.replaceChildren(host);
    const open = host.querySelector('button') as HTMLButtonElement;
    expect(open.getAttribute('aria-label')).toBe('Change the image of user1');
    open.click();
    const panel = host.querySelector('[role="dialog"]') as HTMLElement;
    expect(panel.getAttribute('aria-label')).toBe('Image of user1');
    expect(panel.querySelector('[role="group"], .avatar-grid')?.getAttribute('aria-label')).toBe(
      'Colour of the robin',
    );
    expect(panel.querySelector('[aria-pressed="true"]')?.getAttribute('aria-label')).toBe('Lagoon');
    const buttons = [...panel.querySelectorAll('button')].map((b) => b.textContent);
    expect(buttons).toContain('Initial');
    expect(buttons).toContain('Upload photo');
  });

  it('the messages of a save, and the journal stays Italian', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    const target = { kind: 'apartment', id: 'demo-1' } as const;
    expect(await saveAvatarLook(io, target, { kind: 'robin', color: 'cielo' })).toMatchObject({
      ok: true,
      text: 'Image changed.',
    });
    expect(await saveAvatarLook(io, target, { kind: 'robin', color: 'cielo' })).toEqual({
      ok: true,
      text: 'No changes to save.',
    });
    expect(await removeAvatarLook(io, { kind: 'apartment', id: 'nessuno' })).toEqual({
      ok: false,
      text: 'No longer in the group: reload the page.',
    });
    // Written in the shared folder: the same words whatever the language of the screens.
    const summaries = (await readJournal(folder.store)).operations.map((o) => o.summary);
    expect(summaries).toContain('Cambiata l’immagine di un appartamento.');
  });
});
