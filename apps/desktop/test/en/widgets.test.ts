import { describe, expect, it } from 'vitest';
import { closedNote } from '../../src/closed-note';
import { tabInfo, withInfo } from '../../src/info-tip';
import { periodName } from '../../src/period-title';
import { rowMenu } from '../../src/row-menu';
import type { PeriodChoice } from '../../src/settlement-data';

describe('the shared pieces in English', () => {
  it('the «i» of a heading and of a tab are named after them', () => {
    const h2 = document.createElement('h2');
    h2.textContent = 'Bills';
    const row = withInfo(h2, 'x-info', ['Text.']);
    expect(row.querySelector('button')?.getAttribute('aria-label')).toBe('About Bills');
    expect(
      tabInfo('Tenants', 'y-info', []).querySelector('button')?.getAttribute('aria-label'),
    ).toBe('About Tenants');
  });

  it('the «⋯» of a row', () => {
    const menu = rowMenu('Bill 12', [['Undo', () => undefined]]);
    const button = menu.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('Actions: Bill 12');
    // The house tooltip, not `title` (R601).
    expect(button?.hasAttribute('title')).toBe(false);
    expect(menu.querySelector('[role="tooltip"]')?.textContent).toBe('More actions');
    expect(menu.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
      'Actions: Bill 12',
    );
  });

  it('the line of a closed period, with and without its link', () => {
    expect(closedNote('2025-26', 'x', undefined, true).textContent).toBe(
      'Closed period: to change it, reopen it from Settlement.',
    );
    const note = closedNote('2025-26', 'x', (l) => `#/c/${l}`, false, { id: 'a', name: 'Flat 1' });
    expect(note.textContent).toBe(
      'The 2025-26 settlement of Flat 1 is closed: to change what counted, reopen it from Settlement 2025-26.',
    );
    expect(note.querySelector('a')?.textContent).toBe('Settlement 2025-26');
    expect(closedNote('2025-26', 'x').textContent).toBe(
      'The 2025-26 settlement is closed: to change what counted, reopen it from Settlement 2025-26.',
    );
  });

  it('the names of the periods', () => {
    const p = (label: string, settlement: PeriodChoice['settlement']) =>
      periodName({ label, settlement, from: '2025-10', to: '2026-09' } as PeriodChoice);
    expect(p('2025-26', 'annuale')).toBe('Lease year 2025-26');
    expect(p('2025-27', 'intero-contratto')).toBe('Contract 2025-27');
  });
});
