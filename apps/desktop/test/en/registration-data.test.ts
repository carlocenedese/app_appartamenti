import { describe, expect, it } from 'vitest';
import { ContractSchema, loadAll, readJournal } from '@bollette/core';
import type { Cents, YearMonth } from '@bollette/core';
import { createApartment } from '../../src/apartment-new-data';
import { refusalText, registrationLines, saveRegistration } from '../../src/registration-data';
import { openTrialFolder } from '../../src/trial-folder';
import type { TrialFolder } from '../../src/trial-folder';

const io = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});

async function setup() {
  const t = await openTrialFolder();
  await createApartment(io(t), {
    name: 'Flat reg',
    locatore: 'user1',
    rooms: [
      {
        name: 'room 1',
        tenant: {
          who: { name: 'Person one' },
          from: '2026-10' as YearMonth,
          rent: 40000 as Cents,
          forfait: 0 as Cents,
        },
      },
    ],
    startMonth: 10,
    condoDifferenceTo: 'owner',
    contract: {
      type: '1+1',
      start: '2026-10' as YearMonth,
      end: '2027-09' as YearMonth,
      settlement: 'annuale',
    },
  });
  const contract = (await loadAll(t.store, 'contract', ContractSchema)).records.find(
    (c) => !c.apartmentId.startsWith('demo'),
  );
  if (contract === undefined) throw new Error('no contract');
  return { t, contract };
}

describe('the registration of a contract in English', () => {
  it('says a refusal in its own words, never the command line', () => {
    expect(refusalText('inconsistent-store')).toBe(
      'The folder needs checking: nothing can be written for now.',
    );
    expect(refusalText('unknown-apartment')).toBe('Refused: unknown apartment.');
    expect(refusalText('takeover-unlinked')).toBe(
      'The change could not be saved. Try again in a moment.',
    );
    expect(refusalText('nope')).toBe('The change could not be saved. Try again in a moment.');
  });

  it('names the months in English; the journal stays Italian', async () => {
    const { t, contract } = await setup();
    const lines = await registrationLines(
      io(t),
      { read: () => Promise.reject(new Error('none')) },
      contract.apartmentId,
      { from: '2026-10' as YearMonth, to: '2027-09' as YearMonth },
    );
    expect(lines.map((l) => l.months)).toEqual(['Oct 2026 – Sep 2027']);
    expect(
      await saveRegistration(io(t), contract.id, {
        code: 'CODICE-PROVA-0001',
        date: '2026-10-29' as never,
      }),
    ).toEqual({ ok: true, text: 'Registration saved.' });
    const last = (await readJournal(t.store)).operations.at(-1);
    expect(last?.summary).toBe('Contratto salvato.');
  });
});
