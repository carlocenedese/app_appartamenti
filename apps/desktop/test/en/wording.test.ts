import { describe, expect, it } from 'vitest';
import { TEXT as APARTMENT } from '../../src/apartment-new-data.text';
import { TEXT as HISTORY } from '../../src/history.text';
import { TEXT as INBOX } from '../../src/inbox.text';
import { TEXT as PANEL } from '../../src/payment-panel.text';
import { TEXT as TENANTS } from '../../src/tenants.text';
import { NEXT_STEP_SENTENCES } from '../helpers/next-step-sentences';

describe('English wording (pre-release audit WORDS-3, -9)', () => {
  it('every help text of the payment panel says «In euros»', () => {
    expect(PANEL.secondAmountHelp('€ 10,00')).toMatch(/^In euros\./);
  });
  it('lists in prose end with «and»', () => {
    const three = ['Aa', 'Bb', 'Cc'];
    expect(INBOX.names(three)).toBe('Aa, Bb and Cc.');
    expect(TENANTS.partialMissing(['a', 'b'])).toBe('Documents incomplete: a and b are missing');
    expect(APARTMENT.roomsInUse(['A', 'B'])).toContain('have a tenant');
    expect(HISTORY.counted(1)).toBe('1 item counted');
  });
});

describe('a sentence said after a failure says what to do next (pre-release audit WORDS-5)', () => {
  it.each(NEXT_STEP_SENTENCES)('%s', (_where, now, _italian, english) => {
    expect(now).toBe(english);
  });
});
