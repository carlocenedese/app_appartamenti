import { describe, expect, it } from 'vitest';
import { TEXT as APARTMENT } from '../src/apartment-new-data.text';
import { TEXT as CONDO } from '../src/condo.text';
import { TEXT as HISTORY } from '../src/history.text';
import { TEXT as INBOX } from '../src/inbox.text';
import { TEXT as MODULES } from '../src/modules-data.text';
import { TEXT as MOVEMENTS } from '../src/movements.text';
import { TEXT as PAST } from '../src/past-import-data.text';
import { TEXT as TAXES } from '../src/taxes.text';
import { TEXT as TENANTS } from '../src/tenants.text';
import { NEXT_STEP_SENTENCES } from './helpers/next-step-sentences';

describe('Italian wording of plurals and lists (pre-release audit WORDS-2, -3, -8)', () => {
  it('«1 voce contata», «2 voci contate»', () => {
    expect(HISTORY.counted(1)).toBe('1 voce contata');
    expect(HISTORY.counted(2)).toBe('2 voci contate');
  });
  it('the verb agrees with the number of items missing or in use', () => {
    expect(TENANTS.partialMissing(['contratto'])).toBe('Documenti incompleti: manca contratto');
    expect(TENANTS.partialMissing(['contratto', 'ricevuta'])).toBe(
      'Documenti incompleti: mancano contratto e ricevuta',
    );
    expect(TENANTS.unsignedMissing(['contratto', 'ricevuta'])).toBe(
      'Firma mancante · mancano contratto e ricevuta',
    );
    expect(APARTMENT.roomsInUse(['Camera 1'])).toContain('Camera 1 ha un inquilino');
    expect(APARTMENT.roomsInUse(['Camera 1', 'Camera 2'])).toBe(
      'Camera 1 e Camera 2 hanno un inquilino: non si tolgono e non cambiano nome.',
    );
  });
  it('lists in prose end with «e», as English ends with «and»', () => {
    const three = ['Aa', 'Bb', 'Cc'];
    for (const s of [
      CONDO.also(three),
      INBOX.names(three),
      INBOX.emptyFiles(three),
      INBOX.samePeriod(three),
      MODULES.unknownFields(three),
      MODULES.badValue(three),
      MOVEMENTS.manualWarning(three),
      PAST.overlap(three),
      TAXES.proposed(three),
    ]) {
      expect(s).toContain('Aa, Bb e Cc');
    }
  });
});

describe('a sentence said after a failure says what to do next (pre-release audit WORDS-5)', () => {
  it.each(NEXT_STEP_SENTENCES)('%s', (_where, now, italian) => {
    expect(now).toBe(italian);
  });
});
