import { describe, expect, it } from 'vitest';
import { monthRangeLabel } from '@bollette/core';
import type { YearMonth } from '@bollette/core';
import { monthRange } from '../src/view-util';

describe('monthRange (plan 106)', () => {
  it('is the core’s monthRangeLabel in Italian', () => {
    const cases: [string, string][] = [
      ['2026-05', '2026-05'],
      ['2026-01', '2026-04'],
      ['2025-12', '2026-01'],
    ];
    for (const [from, to] of cases) {
      expect(monthRange(from, to)).toBe(monthRangeLabel(from as YearMonth, to as YearMonth));
    }
  });
});
