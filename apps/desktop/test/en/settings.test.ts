import { describe, expect, it, vi } from 'vitest';
import { renderSettings } from '../../src/settings';
import type { SettingsState } from '../../src/settings';

const ok = () => Promise.resolve({ ok: true, text: '' });
const state = (rates: { year: string; bp: number }[]): SettingsState => ({
  kind: 'ready',
  view: {
    groupName: 'Group',
    people: [
      { id: 'u-1', name: 'user1', you: true },
      { id: 'u-2', name: 'user2', you: false },
    ],
    imuTolerance: { bp: 100, isDefault: true },
    thresholds: [{ apartmentId: 'a-1', name: 'Flat' }],
    rates,
    rules: [],
  },
  writable: true,
  actions: {
    tolerance: vi.fn(ok),
    thresholds: vi.fn(ok),
    rate: vi.fn(ok),
    removeRule: vi.fn(ok),
    removeThresholds: vi.fn(ok),
    removeRate: vi.fn(ok),
    toast: vi.fn(),
    reload: vi.fn(),
  },
});

describe('«Impostazioni» in English', () => {
  it('title, cards, buttons and phrases', () => {
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    renderSettings(outlet, state([{ year: '2026', bp: 160 }]), []);
    expect(outlet.querySelector('h1')?.textContent).toBe('Settings');
    expect([...outlet.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Group folders',
      'People in the group',
      'Rules and checks',
      'Consumption thresholds',
      'Statutory interest rate',
    ]);
    const text = outlet.textContent;
    expect(text).toContain('this computer · no changes');
    expect(text).toContain('Same as the others');
    expect(text).toContain('1,60% · interest on the deposit');
    const labels = [...outlet.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Custom thresholds', 'Remove', 'Add a rate']));
    // «Edit» is the pencil, its word in the tooltip (R601).
    expect(outlet.querySelector('.icon-action-host [role=tooltip]')?.textContent).toBe('Edit');
    renderSettings(outlet, state([]), []);
    expect(outlet.textContent).toContain(
      'No rate written: without one, the interest on the deposit is not calculated.',
    );
  });

  it('a remembered rule says its kind in English', () => {
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    const base = state([]);
    if (base.kind !== 'ready') throw new Error('not ready');
    const rules = [
      {
        kind: 'movementRule' as const,
        id: 'rule-1',
        counterparty: 'supplier',
        incoming: false,
        as: 'condominio' as const,
        apartments: ['Flat'],
        account: 'Conto',
        from: '2026-03-01',
      },
    ];
    renderSettings(outlet, { ...base, view: { ...base.view, rules } }, []);
    expect(outlet.textContent).toContain('Building fees of Flat');
  });
});
