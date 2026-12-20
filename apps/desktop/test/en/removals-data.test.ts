import { describe, expect, it } from 'vitest';
import { loadAll, PayableSchema } from '@bollette/core';
import { removeItem } from '../../src/removals-data';
import { openTrialFolder } from '../../src/trial-folder';

describe('«Togli» in English', () => {
  it('the outcome of a removal and of a record no longer there', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    const payable = (await loadAll(folder.store, 'payable', PayableSchema)).records.find(
      (p) => p.paid === undefined && p.deleted !== true,
    );
    expect(await removeItem(io, 'payable', payable?.id ?? '')).toEqual({
      ok: true,
      text: 'Item removed. It can be undone from History.',
    });
    expect(await removeItem(io, 'payable', 'not-there')).toEqual({
      ok: false,
      text: 'It is no longer there: reload the page.',
    });
  });
});
