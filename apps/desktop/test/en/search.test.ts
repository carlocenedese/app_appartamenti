import { describe, expect, it, vi } from 'vitest';
import { excludeMovement, listMovements } from '@bollette/core';
import { openSearch } from '../../src/search';
import type { SearchEntry } from '../../src/search-data';
import { movementEntries, searchIndex } from '../../src/search-data';
import { openTrialFolder } from '../../src/trial-folder';
import { demoBalances, demoPayables } from '../../src/demo-data';

const entry = (over: Partial<SearchEntry>): SearchEntry => ({
  group: 'Bollette',
  title: 'Luce',
  detail: '',
  href: '#/b',
  ...over,
});

describe('«Cerca» in English', () => {
  it('the dialog, the groups and the counts, singular and plural', async () => {
    document.body.replaceChildren();
    const list = Array.from({ length: 8 }, (_, i) =>
      entry({ title: `Luce ${String(i)}`, href: `#/b${String(i)}` }),
    );
    openSearch(
      document.body,
      () => Promise.resolve({ entries: list, partial: false }),
      vi.fn(),
      document.createElement('div'),
    );
    await new Promise((done) => setTimeout(done));
    const input = document.querySelector<HTMLInputElement>('.search input') as HTMLInputElement;
    expect(input.placeholder).toBe('Search bills, tenants, amounts');
    const status = () => document.querySelector('.search-status')?.textContent;
    expect(status()).toBe('Type a name, a supplier, a date or an amount.');
    input.value = 'luce';
    input.dispatchEvent(new Event('input'));
    expect(document.querySelector('.search-group')?.getAttribute('aria-label')).toBe('Bills');
    expect(status()).toBe('8 results, 6 shown');
    expect(document.querySelector('.search-more')?.textContent).toBe(
      '2 more: add a word to narrow the search.',
    );
    input.value = 'luce 3';
    input.dispatchEvent(new Event('input'));
    expect(status()).toBe('1 result');
  });

  it('the details of the index', async () => {
    const index = await searchIndex({
      apartments: [{ id: 'demo-1', name: 'Flat' }],
      payables: () => Promise.resolve(demoPayables()),
      balances: () => Promise.resolve(demoBalances()),
    });
    const details = index.entries.map((e) => e.detail);
    expect(details).toContain('Rents and payments');
    expect(details.some((d) => d.startsWith('due on ') || d.includes(' · due on '))).toBe(true);
  });

  it('an excluded transaction says its reason in English', async () => {
    const { store, clock, newId } = await openTrialFolder();
    const [tx] = await listMovements(store);
    if (tx === undefined) throw new Error('no transaction');
    const done = await excludeMovement(
      store,
      { transactionId: tx.transactionId, reason: 'doppione' },
      'u-1',
      clock,
      newId,
    );
    expect(done.status).toBe('excluded');
    const found = (await movementEntries(store)).filter((m) => m.detail.includes('excluded'));
    expect(found.map((m) => m.detail.endsWith(' · excluded: Duplicate'))).toEqual([true]);
  });
});
