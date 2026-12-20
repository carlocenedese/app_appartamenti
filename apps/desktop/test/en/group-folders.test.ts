import { describe, expect, it } from 'vitest';
import { refusalText } from '../../src/group-folders';

describe('the refusals of a group folder in English', () => {
  it('each case', () => {
    expect(refusalText({ kind: 'listed', name: 'Home' }, 'Flat', 'move')).toBe(
      'This folder is already in the list as «Home»: open it from there.',
    );
    expect(refusalText({ kind: 'no-group' }, '', 'move')).toBe(
      'This folder does not hold a Robin group. Choose the moved folder of the group.',
    );
    expect(refusalText({ kind: 'unreadable' }, 'Flat', 'open')).toBe(
      'Robin cannot reach the folder of «Flat». Check that the disk is connected and that Dropbox is on, or use «Change location».',
    );
  });
});
