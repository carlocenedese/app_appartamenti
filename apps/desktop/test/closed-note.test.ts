import { describe, expect, it } from 'vitest';
import { lockedButton } from '../src/closed-note';

describe('lockedButton (B-41, R603 round 1)', () => {
  it('shows the lock on a button, never inside a box', () => {
    const button = lockedButton(document.createElement('button'), '2025-26');
    expect(button.querySelector('.icon-lock')?.getAttribute('aria-hidden')).toBe('true');
    const box = lockedButton(document.createElement('input'), '2025-26');
    expect([box.childNodes.length, box.getAttribute('aria-disabled')]).toEqual([0, 'true']);
  });
});
