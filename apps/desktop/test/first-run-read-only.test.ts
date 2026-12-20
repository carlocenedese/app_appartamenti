import { describe, expect, it } from 'vitest';
import { readOnlyMessage } from '@bollette/core';
import type { ReadOnlyCode } from '@bollette/core';
import { TEXT } from '../src/first-run.text';

describe('the read-only texts of the first start (plan 106)', () => {
  it('in Italian, the same as the core keeps for the command line', () => {
    const codes = Object.keys(TEXT.readOnly) as ReadOnlyCode[];
    expect(codes).toHaveLength(9);
    for (const code of codes) expect(TEXT.readOnly[code]).toBe(readOnlyMessage(code));
  });
});
