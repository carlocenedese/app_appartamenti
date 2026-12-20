import { describe, expect, it } from 'vitest';
import { MODULE_TITLES } from '@bollette/core';
import { TEXT } from '../src/modules-data.text';

describe('the names of the forms on screen (plan 106)', () => {
  it('in Italian are the ones of the core, section 26', () => {
    expect(TEXT.titles).toEqual(MODULE_TITLES);
  });
});
