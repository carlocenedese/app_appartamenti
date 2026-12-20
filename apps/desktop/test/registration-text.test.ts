import { describe, expect, it } from 'vitest';
import { COMMAND_MESSAGES } from '@bollette/core';
import { TEXT } from '../src/registration-data.text';

describe('the refusals of a registration (R594)', () => {
  it('say in Italian what the screen showed from the core before', () => {
    for (const [reason, text] of Object.entries(TEXT.refusals)) {
      const core = COMMAND_MESSAGES[reason] ?? '';
      if (reason === 'inconsistent-store') continue;
      expect(text).toBe(/pnpm|--/.test(core) ? TEXT.again : core);
    }
  });
});
