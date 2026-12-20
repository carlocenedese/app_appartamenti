import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { billsAdd } from '../../src/bill-add';
import type { BillAddActions } from '../../src/bill-add';
import { renderBills } from '../../src/bills';
import type { BillRow, BillsList } from '../../src/bills-data';

const row = (over: Partial<BillRow>): BillRow => ({
  itemType: 'bill',
  id: 'b',
  category: 'elettricita',
  supplier: 'Power One',
  from: '2026-10' as YearMonth,
  to: '2026-11' as YearMonth,
  amount: 14280 as Cents,
  debitDates: [],
  state: 'waiting',
  ...over,
});
const list = (): BillsList => ({
  label: '2026-27',
  from: '2026-10' as YearMonth,
  to: '2027-09' as YearMonth,
  rows: [
    row({ id: 'b1', dueDate: '2026-12-10' as ISODate, linkable: true }),
    row({ id: 'b2', supplier: 'Gas', state: 'unchecked', dueDate: '2026-11-05' as ISODate }),
  ],
  total: { amount: 0 as Cents, count: 2 },
  counted: { amount: 0 as Cents, count: 0 },
  waiting: { amount: 0 as Cents, count: 2 },
});

let outlet: HTMLElement;
let actions: BillAddActions & {
  [K in 'add' | 'link' | 'toast' | 'reload']: ReturnType<typeof vi.fn>;
};
let n = 0;
const paid = vi.fn((id: string) => {
  n += 1;
  return Promise.resolve(
    id === 'b2'
      ? { ok: false as const, text: 'This bill is already paid.' }
      : { ok: true as const, text: 'ok', undo: [`op-${String(n)}`] },
  );
});
beforeEach(() => {
  n = 0;
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  actions = {
    add: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Bill added.' })),
    link: vi.fn(() => Promise.resolve({ ok: true as const, text: 'PDF linked to the bill.' })),
    toast: vi.fn<(text: string) => void>(),
    reload: vi.fn<() => void>(),
    paid,
    today: () => '2026-11-20' as ISODate,
  };
  renderBills(
    outlet,
    { kind: 'ready', list: list(), annual: true },
    undefined,
    undefined,
    undefined,
    billsAdd(actions),
  );
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const labels = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((b) => b.getAttribute('aria-label'));

describe('«Aggiungi bolletta» and «Segna pagata» in English', () => {
  it('the panel of a new bill', () => {
    [...outlet.querySelectorAll('button')].find((b) => b.textContent === 'Add bill')?.click();
    const panel = outlet.querySelector('.bill-add-panel');
    expect(panel?.querySelector('h2, h3')?.textContent).toBe('Add bill');
    const text = panel?.textContent ?? '';
    for (const word of [
      'Supplier',
      'Start of the period',
      'Issue date',
      'Due date',
      'Outside the settlement',
      'Not shared with tenants',
      'Credit note',
    ]) {
      expect(text).toContain(word);
    }
  });

  it('the buttons of a row and the bar of the selection', async () => {
    expect(labels('button[aria-label^="Mark as paid:"]')).toEqual([
      'Mark as paid: Power One',
      'Mark as paid: Gas',
    ]);
    const bar = outlet.querySelector<HTMLElement>('.selection-bar');
    expect(bar?.querySelector('.selection-count')?.textContent).toBe('No bill selected');
    expect([...(bar?.querySelectorAll('option') ?? [])].map((o) => o.textContent)).toEqual([
      'on the due date',
      'today',
      'another date…',
    ]);
    for (const box of outlet.querySelectorAll<HTMLInputElement>(
      '.bills-table input[type="checkbox"]',
    ))
      box.click();
    expect(bar?.querySelector('.selection-count')?.textContent).toBe('2 bills selected');
    const run = bar?.querySelector('button');
    expect(run?.textContent).toBe('Mark all 2 as paid');
    expect(run?.getAttribute('aria-label')).toBe('Mark the 2 selected bills as paid');
    run?.click();
    await flush();
    expect(actions.toast.mock.calls[0]?.[0]).toBe(
      'Bill marked as paid by hand. It can be undone from History. Gas not marked: This bill is already paid.',
    );
  });
});
