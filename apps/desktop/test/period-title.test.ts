import { describe, expect, it } from 'vitest';
import { periodName, shownLabel } from '../src/period-title';
import type { PeriodChoice } from '../src/settlement-data';

describe('the label of a period as shown', () => {
  it('shows the year alone when the lease year is a calendar year', () => {
    expect(shownLabel('2026-27', '2026-01', '2026-12')).toBe('2026');
    expect(shownLabel('2026-27', '2026-03', '2026-12')).toBe('2026');
  });
  it('keeps the label of a lease year across two years, or of a whole contract', () => {
    expect(shownLabel('2025-26', '2025-10', '2026-09')).toBe('2025-26');
    expect(shownLabel('2025-26', '2026-01', '2026-09')).toBe('2025-26');
    expect(shownLabel('2025-27', '2025-10', '2027-09')).toBe('2025-27');
  });
  it('names each kind of period for the selectors (R515)', () => {
    const p = (label: string, settlement: PeriodChoice['settlement']) =>
      periodName({ label, settlement, from: '2025-10', to: '2026-09' } as PeriodChoice);
    expect(p('2025-26', 'annuale')).toBe('Annualità 2025-26');
    expect(p('2025-27', 'intero-contratto')).toBe('Contratto 2025-27');
    expect(p('2025-26, 2° semestre', 'semestrale')).toBe('2025-26, 2° semestre');
    expect(p('2025-26, 1° trimestre', 'trimestrale')).toBe('2025-26, 1° trimestre');
  });
});
