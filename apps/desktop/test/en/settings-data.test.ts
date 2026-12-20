import { describe, expect, it } from 'vitest';
import { readJournal } from '@bollette/core';
import { saveRate } from '../../src/settings-data';
import { openTrialFolder } from '../../src/trial-folder';

describe('the saves of «Impostazioni» in English', () => {
  it('the message is English, the journal stays Italian', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    expect(await saveRate(io, { year: '2031', bp: 200 })).toMatchObject({
      ok: true,
      text: 'Statutory interest rate saved. It can be undone from History.',
    });
    expect(await saveRate(io, { year: '2031', bp: 200 })).toEqual({
      ok: true,
      text: 'No changes to save.',
    });
    const summaries = (await readJournal(folder.store)).operations.map((o) => o.summary);
    expect(summaries).toContain('Tasso legale salvato.');
  });
});
