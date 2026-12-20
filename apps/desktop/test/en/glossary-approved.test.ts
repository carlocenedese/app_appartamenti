import { describe, expect, it } from 'vitest';
import { TEXT as CONDO } from '../../src/condo.text';
import { TEXT as MOVEMENTS } from '../../src/movements.text';
import { TEXT as SETTLEMENT } from '../../src/settlement.text';

describe('the screen words user1 changed when approving the glossary (R597)', () => {
  it('uses the approved wording', () => {
    expect(MOVEMENTS.tenantKinds.rimborso[0]).toBe('Refund of overpaid rent');
    expect(MOVEMENTS.monthsTitle).toBe('What confirming does');
    expect(CONDO.lines).toBe('Item-by-item details');
    expect(SETTLEMENT.steps).toBe('Settlement status');
  });
});
