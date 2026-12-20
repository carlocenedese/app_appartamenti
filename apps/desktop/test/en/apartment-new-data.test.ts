import { describe, expect, it } from 'vitest';
import { ApartmentSchema, loadAll, readJournal } from '@bollette/core';
import type { Cents, YearMonth } from '@bollette/core';
import {
  addContract,
  addTenant,
  createApartment,
  periodInUseText,
  saveApartmentEdit,
} from '../../src/apartment-new-data';
import type { ApartmentEdit, NewApartment } from '../../src/apartment-new-data';
import { openTrialFolder } from '../../src/trial-folder';
import type { TrialFolder } from '../../src/trial-folder';

const io = (t: TrialFolder) => ({
  store: t.store,
  readPdf: t.readPdf,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const month = (m: string) => m as YearMonth;
const flat: NewApartment = {
  name: 'Flat to edit',
  locatore: 'user1',
  rooms: [
    {
      name: 'camera 1',
      tenant: {
        who: { name: 'Person one' },
        from: month('2026-10'),
        rent: 40000 as Cents,
        forfait: 0 as Cents,
      },
    },
    { name: 'camera 2' },
  ],
  startMonth: 10,
  condoDifferenceTo: 'owner',
  contract: { type: '1+1', start: month('2026-10'), end: month('2027-09'), settlement: 'annuale' },
};
const edit = (over: Partial<ApartmentEdit> = {}): ApartmentEdit => ({
  locatore: 'user1',
  rooms: ['camera 1', 'camera 2'],
  startMonth: 10,
  condoDifferenceTo: 'owner',
  contract: flat.contract,
  confirmed: false,
  ...over,
});

describe('the writes of an apartment in English', () => {
  it('messages in English, the journal in Italian', async () => {
    const t = await openTrialFolder();
    expect(await createApartment(io(t), flat)).toMatchObject({
      ok: true,
      text: 'Flat to edit is in the group.',
    });
    expect((await createApartment(io(t), flat)).text).toBe(
      'There is already an apartment with this name, or with one that gives the same folder.',
    );
    // A refusal of a room starts with its name in English too: the panel puts it under its field.
    const [room] = flat.rooms;
    if (room?.tenant === undefined) throw new Error('fixture');
    expect(
      (
        await createApartment(io(t), {
          ...flat,
          name: 'Other flat',
          rooms: [{ ...room, tenant: { ...room.tenant, from: month('2025-01') } }],
        })
      ).text,
    ).toBe('camera 1: the tenant moves in outside the months of the contract.');
    const id =
      (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
        (a) => a.name === flat.name,
      )?.id ?? '';
    expect(await saveApartmentEdit(io(t), id, edit({ address: 'Elsewhere' }))).toMatchObject({
      ok: true,
      text: 'Changes saved. They can be undone from History.',
    });
    expect(await saveApartmentEdit(io(t), id, edit({ address: 'Elsewhere' }))).toEqual({
      ok: true,
      text: 'Nothing to save: the data are already these.',
    });
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Person two' },
          from: month('2026-11'),
          to: month('2026-10'),
          rent: 30000 as Cents,
          forfait: 0 as Cents,
        })
      ).text,
    ).toBe('camera 2: the last month comes before the first.');
    expect(
      await addTenant(io(t), id, {
        room: 'camera 2',
        who: { name: 'Person two' },
        from: month('2026-11'),
        rent: 30000 as Cents,
        forfait: 0 as Cents,
      }),
    ).toMatchObject({
      ok: true,
      text: 'Person two is in camera 2. It can be undone from History.',
    });
    expect(
      (
        await addContract(io(t), id, {
          type: '1+1',
          start: month('2027-01'),
          end: month('2027-12'),
        })
      ).text,
    ).toBe(
      'The contract overlaps the one from 10/2026 to 09/2027: the first month must be after 09/2027.',
    );
    expect(
      await addContract(io(t), id, {
        type: '1+1',
        start: month('2027-10'),
        end: month('2028-09'),
        continuing: [],
      }),
    ).toMatchObject({ ok: true, text: 'Contract added. It can be undone from History.' });
    const summaries = (await readJournal(t.store)).operations.map((o) => o.summary);
    expect(summaries).toEqual(
      expect.arrayContaining(['Appartamento modificato.', 'Presenza salvata.']),
    );
  });

  it('the recoveries and closings tied to a period, singular and plural', () => {
    expect(periodInUseText(['2026-27'], ['tenantRecovery/a'])).toBe(
      'A recovery is tied to «2026-27»: with this change that period changes or no longer exists. Choose one of the new periods for the recoveries.',
    );
    expect(
      periodInUseText(
        ['2025-26', '2026-27'],
        ['periodClose/x', 'tenantRecovery/a', 'tenantRecovery/b'],
      ),
    ).toBe(
      '2 recoveries and a closing are tied to «2025-26», «2026-27»: with this change those periods change or no longer exist. Choose one of the new periods for the recoveries. A closing keeps the period it was made with: while it is there, the settlement periods stay as they are.',
    );
  });
});
