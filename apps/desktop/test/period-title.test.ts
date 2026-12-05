import { describe, expect, it } from 'vitest';
import { shownLabel } from '../src/period-title';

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
});
