import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY } from '../../src/demo-data';
import { localTime } from '../../src/folder-status';
import {
  dayName,
  recentOperations,
  renderNotifications,
  undoAutomatic,
  undoText,
  undoToast,
} from '../../src/notifications';
import type {
  RecentOperation,
  SelectionConflict,
  UndoAutomaticResult,
} from '../../src/notifications';
import { loadPayments, registerPayment } from '../../src/payment-data';
import { openTrialFolder } from '../../src/trial-folder';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const TODAY = '2026-12-18';
const dayOf = (at: string): string => {
  const [d, m, y] = localTime(at).slice(0, 10).split('/');
  return `${String(y)}-${String(m)}-${String(d)}`;
};
const op = (over: Partial<RecentOperation> = {}): RecentOperation => ({
  id: 'op-1',
  at: '2026-11-30T10:00:00.000Z',
  who: 'Elena',
  whoId: 'u-1',
  summary: 'Registrata bolletta Fornitore Luce 2026-10-01–2026-10-31',
  automatic: false,
  undoable: false,
  ...over,
});

let outlet: HTMLElement;
let toast: ReturnType<typeof vi.fn<(text: string) => void>>;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  toast = vi.fn();
});
const menus = () => [...outlet.querySelectorAll<HTMLButtonElement>('.row-menu-button')];
function menuItem(n: number, label: string) {
  const button = menus()[n];
  button?.click();
  const item = [
    ...(button?.parentElement?.querySelectorAll<HTMLButtonElement>('.row-menu-item') ?? []),
  ].find((b) => b.textContent === label);
  item?.click();
  return item;
}

describe('«Cronologia» in English (History)', () => {
  it('the title, a row: the summary as stored, in Italian, the rest in English', () => {
    renderNotifications(outlet, {
      today: TODAY,
      operations: [op(), op({ id: 'op-2', automatic: true, apartmentName: 'Flat One' })],
      onUndo: vi.fn(),
      toast,
    });
    expect(outlet.querySelector('h1')?.textContent).toContain('History');
    const title = outlet.querySelector('.list-title');
    expect(title?.textContent).toBe('Registrata bolletta Fornitore Luce 01/10/2026–31/10/2026');
    expect(title?.getAttribute('lang')).toBe('it');
    const details = [...outlet.querySelectorAll('.list-detail')];
    expect(details[0]?.hasAttribute('lang')).toBe(false);
    expect(details[1]?.textContent).toMatch(/^Robin · \d\d:\d\d · Flat One$/);
  });

  it('the days: Today, Yesterday, then the date in English', () => {
    renderNotifications(outlet, {
      today: dayOf('2026-11-30T10:00:00.000Z'),
      operations: [
        op({ id: 'a', at: '2026-11-30T10:00:00.000Z' }),
        op({ id: 'b', at: '2026-11-29T10:00:00.000Z' }),
        op({ id: 'c', at: '2025-12-16T10:00:00.000Z' }),
      ],
      onUndo: vi.fn(),
      toast,
    });
    const days = [...outlet.querySelectorAll('h2.log-day')].map((d) => d.textContent);
    expect(days.slice(0, 2)).toEqual(['Today', 'Yesterday']);
    expect(dayName('2025-12-16', '2026-12-18')).toBe('Tuesday, 16 December 2025');
    expect(dayName('2026-11-28', '2026-12-18')).toBe('Saturday 28 November');
  });

  it('the empty states', () => {
    renderNotifications(outlet, { today: TODAY, operations: [], onUndo: vi.fn(), toast });
    expect(outlet.querySelector('.muted')?.textContent).toBe('No changes yet.');
    renderNotifications(outlet, {
      today: TODAY,
      operations: [],
      onUndo: vi.fn(),
      toast,
      filter: { apartment: '-', who: '', order: 'new' },
      onFilter: vi.fn(),
    });
    expect(outlet.querySelector('.log-history .muted')?.textContent).toBe(
      'No changes with these filters.',
    );
  });

  it('the filters: «Filter (n)», the groups, the chips', () => {
    renderNotifications(outlet, {
      today: TODAY,
      operations: [op()],
      onUndo: vi.fn(),
      toast,
      filter: { apartment: '-', who: 'auto', order: 'old' },
      onFilter: vi.fn(),
      choices: { apartments: [{ id: 'a1', name: 'Flat One' }], people: [] },
    });
    expect(outlet.querySelector('.log-filter-open')?.textContent).toBe('Filter (3)');
    expect(outlet.querySelector('.log-filter-panel')?.getAttribute('aria-label')).toBe('Filters');
    expect([...outlet.querySelectorAll('.log-filter > .muted')].map((n) => n.textContent)).toEqual([
      'Apartment',
      'Who',
      'Order',
    ]);
    expect([...outlet.querySelectorAll('.chip-toggle')].map((n) => n.textContent)).toEqual([
      'All',
      'Flat One',
      'No apartment',
      'All',
      'Robin',
    ]);
    expect(outlet.querySelector('.log-order')?.textContent).toBe('Oldest first');
    expect(
      [...outlet.querySelectorAll('.log-chip-remove')].map((n) => n.getAttribute('aria-label')),
    ).toEqual([
      'Remove the filter: No apartment',
      'Remove the filter: Robin',
      'Remove the filter: Oldest first',
    ]);
  });

  it('undo, select, a conflict in a whole sentence, with one and with several', async () => {
    let answer: (found: SelectionConflict[]) => void = () => undefined;
    const onCheck = vi.fn(
      () =>
        new Promise<SelectionConflict[]>((resolve) => {
          answer = resolve;
        }),
    );
    renderNotifications(outlet, {
      today: TODAY,
      operations: [
        op({ id: 'b', at: '2026-11-30T11:00:00.000Z', summary: 'Dopo', undoable: true }),
        op({ id: 'a', summary: 'Prima 2026-10-01', undoable: true }),
      ],
      onUndo: vi.fn<(id: string) => Promise<UndoAutomaticResult>>(),
      toast,
      onCheck,
    });
    expect(menuItem(1, 'Select')).toBeDefined();
    const undo = outlet.querySelector<HTMLButtonElement>('.log-undo');
    expect(undo?.textContent).toBe('Undo 1');
    expect(undo?.getAttribute('aria-label')).toBe('Undo 1 change');
    expect(outlet.querySelector('.log-done')?.getAttribute('aria-label')).toBe('Done');
    answer([
      {
        id: 'a',
        needs: [
          { id: 'b', at: '2026-11-30T11:00:00.000Z', summary: 'Dopo', offer: true },
          { id: 'c', at: '2026-11-30T12:00:00.000Z', summary: 'Ancora', offer: true },
        ],
      },
    ]);
    await flush();
    expect(outlet.querySelector('.log-conflict')?.textContent).toBe(
      '«Prima 01/10/2026» can only be undone together with «Dopo» and «Ancora», made after it. Add to the selection',
    );
    outlet.querySelector<HTMLButtonElement>('.log-add')?.click();
    expect(undo?.getAttribute('aria-label')).toBe('Undo 3 changes');
    answer([]);
    await flush();
    expect(outlet.querySelector('.log-conflict')?.textContent).toBe('Also chosen: «Ancora».');
  });

  it('the words of an undo, with the rule that brought back one and several', () => {
    expect(undoText('undone-payment')).toBe('Undone: the payments are back as they were before.');
    expect(undoText('undone-busy')).toBe(
      'Undone: the bill is no longer recorded. The PDF is open in another program and stayed in the folder of the bill: close it and move it to Da_smistare yourself.',
    );
    expect(undoText('undone-class-rule-1')).toMatch(
      /^Undone: .* The outgoing that Robin had classified with this rule must/,
    );
    expect(undoText('undone-class-rule-3')).toMatch(
      / The 3 outgoings that Robin had classified with this rule must/,
    );
  });

  it('records a payment and undoes it from History in English: the journal stays Italian', async () => {
    const t = await openTrialFolder();
    const io = { store: t.store, profileId: t.userId, clock: t.clock, newId: t.newId };
    const today = DEMO_TODAY as ISODate;
    const [payer] = (await loadPayments(t.store, { apartmentId: 'demo-1', today })).payers;
    const done = await registerPayment(
      io,
      'demo-1',
      {
        tenantId: payer?.id ?? '',
        date: today,
        amount: 1000 as never,
        forMonth: payer?.months.at(-1) as YearMonth,
      },
      today,
    );
    expect(done.text).toBe('Payment recorded. It can be undone from History.');
    if (!done.ok) throw new Error(done.text);
    // The message after the action: «Undo», and History said once.
    const show = vi.fn();
    const say = undoToast({ show, store: t.store, undo: vi.fn(), reload: vi.fn(), focus: vi.fn() });
    say(done.text, done.undo);
    await vi.waitFor(() => expect(show).toHaveBeenCalled());
    expect(show).toHaveBeenLastCalledWith('Payment recorded. It can be undone from History.', {
      label: 'Undo',
      ariaLabel: 'Undo the operation just made',
      run: expect.any(Function),
    });
    say('Payment recorded.', done.undo);
    await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(2));
    expect(show.mock.lastCall?.[0]).toBe('Payment recorded. It can also be undone from History.');
    const [latest] = await recentOperations(t.store);
    expect(latest?.summary).toBe('Registrato un pagamento a mano.');
    const result = await undoAutomatic(t.store, latest?.id ?? '', {
      profileId: t.userId,
      clock: t.clock,
      newId: t.newId,
    });
    expect(undoText(result)).toBe('Undone: the payments are back as they were before.');
    const [undone] = await recentOperations(t.store);
    expect(undone?.summary).toBe('Annullata: Registrato un pagamento a mano.');
  });
});
