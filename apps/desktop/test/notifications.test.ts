import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FILTER, renderNotifications } from '../src/notifications';
import type {
  LogFilter,
  NotificationsInput,
  RecentOperation,
  SelectionConflict,
  UndoAutomaticResult,
} from '../src/notifications';
import { localTime } from '../src/folder-status';
import { infoText } from './helpers/info';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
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
  toast = vi.fn();
});
function render(
  operations: RecentOperation[],
  result: Promise<UndoAutomaticResult> = Promise.resolve('undone'),
) {
  const onUndo = vi.fn(() => result);
  renderNotifications(outlet, { operations, onUndo, toast });
  return onUndo;
}
const undoButton = () =>
  outlet.querySelector('button:not(.info-button)') as HTMLButtonElement | null;
const menus = () => [...outlet.querySelectorAll<HTMLButtonElement>('.row-menu-button')];
/** An item of the «⋯» of the `n`th row that has one. */
function menuItem(n: number, label: string) {
  const button = menus()[n];
  button?.click();
  const item = [
    ...(button?.parentElement?.querySelectorAll<HTMLButtonElement>('.row-menu-item') ?? []),
  ].find((b) => b.textContent === label);
  item?.click();
  return item;
}
/** «⋯», «Seleziona» on the first row that can be undone: it is ticked. */
const selectFirst = () => menuItem(0, 'Seleziona');
const checks = () => [...outlet.querySelectorAll<HTMLInputElement>('.log-check')];
const undoChosen = () => outlet.querySelector('.log-undo') as HTMLButtonElement;
/** «Seleziona» from the first row, then «Annulla 1 modifica». */
async function undoFirst() {
  selectFirst();
  undoChosen().click();
  await flush();
}

describe('renderNotifications', () => {
  it('«Mostra altre» asks for more, and is there only when there are (R453, 21)', () => {
    const onMore = vi.fn();
    renderNotifications(outlet, {
      operations: [op()],
      onUndo: () => Promise.resolve('undone'),
      toast,
      onMore,
    });
    const more = undoButton();
    expect(more?.textContent).toBe('Mostra altre');
    more?.click();
    more?.click();
    expect(onMore).toHaveBeenCalledOnce();
    render([op()]);
    expect(undoButton()).toBeNull();
  });

  it('lists the changes with who and when, and Robin for what it did by itself', () => {
    render([op(), op({ id: 'op-2', automatic: true, who: 'Elena', apartmentName: 'Via Uno' })]);
    expect(outlet.querySelector('h1')?.textContent).toBe('Notifiche');
    // What the page is goes in the «i» beside the title (R542).
    expect(
      infoText(outlet.querySelector('.title-info') ?? outlet, 'Informazioni su Notifiche'),
    ).toBe('Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, per giorno.');
    expect(outlet.querySelector('.page-head p')).toBeNull();
    const details = [...outlet.querySelectorAll('.list-detail')].map((d) => d.textContent);
    // The day is the group's: a row says the hour alone.
    expect(details[0]).toMatch(/^Elena · \d\d:\d\d$/);
    expect(details[1]).toMatch(/^Automatico · .+ · Via Uno$/);
    expect(undoButton()).toBeNull();
    expect(outlet.querySelector('.list-title')?.textContent).toBe(
      'Registrata bolletta Fornitore Luce 01/10/2026–31/10/2026',
    );
  });

  it('groups the changes by day, newest first, each day an accordion (17 Dec 2026)', () => {
    // 10:00 and 10:30 UTC fall on the same day from Auckland to Los Angeles.
    render([
      op({ id: 'a', at: '2026-11-30T10:30:00.000Z' }),
      op({ id: 'b', at: '2026-11-30T10:00:00.000Z' }),
      op({ id: 'c', at: '2026-11-28T10:00:00.000Z' }),
    ]);
    const days = [...outlet.querySelectorAll<HTMLDetailsElement>('details.log-day')];
    expect(days.map((d) => d.querySelector('.log-day-date')?.textContent)).toEqual([
      'lunedì 30/11/2026',
      'sabato 28/11/2026',
    ]);
    expect(days.map((d) => d.querySelector('.log-day-count')?.textContent)).toEqual([
      '2 modifiche',
      '1 modifica',
    ]);
    expect(days.map((d) => d.querySelectorAll('li').length)).toEqual([2, 1]);
    // The newest day open, the others closed.
    expect(days.map((d) => d.open)).toEqual([true, false]);
    // A day heading for each, to jump from day to day.
    expect(outlet.querySelectorAll('details.log-day summary h3')).toHaveLength(2);
  });

  it('takes the day of the computer, not of UTC', () => {
    // 23:30 UTC: the 30th in Auckland, the 29th in Los Angeles.
    const at = '2026-11-29T23:30:00.000Z';
    render([op({ at })]);
    expect(outlet.querySelector('.log-day-date')?.textContent).toMatch(
      new RegExp(`^\\S+ ${localTime(at).slice(0, 10)}$`),
    );
  });

  it('keeps the days opened or closed by hand when the page is drawn again', () => {
    const ops = [
      op({ id: 'a', at: '2026-11-30T10:00:00.000Z' }),
      op({ id: 'c', at: '2026-11-28T10:00:00.000Z' }),
      op({ id: 'd', at: '2026-11-27T10:00:00.000Z' }),
    ];
    render(ops);
    const days = () => [...outlet.querySelectorAll<HTMLDetailsElement>('details.log-day')];
    const [first, second] = days();
    if (first === undefined || second === undefined) throw new Error('no days');
    first.open = false;
    second.open = true;
    render([...ops, op({ id: 'e', at: '2026-11-20T10:00:00.000Z' })]);
    expect(days().map((d) => d.open)).toEqual([false, true, false, false]);
  });

  it('has a «⋯» with «Annulla» and «Seleziona» on each row that can be undone (R560)', () => {
    render([
      op({ id: 'a', undoable: true }),
      op({ id: 'b' }),
      op({ id: 'c', undoable: true }),
      op({
        id: 'd',
        undoable: true,
        locked: { apartmentId: 'ap-1', apartmentName: 'Uno', label: '2025-2026' },
      }),
    ]);
    // No «Seleziona» beside the title any more.
    expect(outlet.querySelector('.log-head')?.textContent).not.toContain('Seleziona');
    const rows = [...outlet.querySelectorAll('li')];
    expect(rows.map((row) => row.querySelector('.row-menu-button') !== null)).toEqual([
      true,
      false,
      true,
      false,
    ]);
    // The locked row keeps its lock, no «⋯».
    expect(rows[3]?.querySelector('.is-locked')).not.toBeNull();
    const button = menus()[0];
    expect(button?.getAttribute('aria-label')).toBe(
      'Azioni: Registrata bolletta Fornitore Luce 01/10/2026–31/10/2026',
    );
    expect(
      [...(button?.parentElement?.querySelectorAll('.row-menu-item') ?? [])].map(
        (b) => b.textContent,
      ),
    ).toEqual(['Annulla', 'Seleziona']);
    // Not selecting yet.
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(false);
    expect(undoChosen().hidden).toBe(true);
    // «Seleziona» from the third row: the boxes appear, that row ticked, the «⋯» hidden.
    menuItem(1, 'Seleziona');
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(true);
    expect(checks().filter((c) => !c.classList.contains('is-locked'))).toHaveLength(2);
    expect(checks().map((c) => c.checked)).toEqual([false, true, false]);
    expect([...outlet.querySelectorAll<HTMLElement>('.row-menu')].every((m) => m.hidden)).toBe(
      true,
    );
    expect(undoChosen().textContent).toBe('Annulla 1 modifica');
    expect(undoChosen().disabled).toBe(false);
    checks()[0]?.click();
    expect(undoChosen().textContent).toBe('Annulla 2 modifiche');
    checks()[0]?.click();
    checks()[1]?.click();
    expect(undoChosen().textContent).toBe('Annulla le modifiche');
    expect(undoChosen().disabled).toBe(true);
    // «Fine» leaves the choice, the boxes emptied, the «⋯» back.
    const done = outlet.querySelector('.log-done') as HTMLButtonElement;
    expect(done.textContent).toBe('Fine');
    checks()[0]?.click();
    done.click();
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(false);
    expect(checks().every((c) => !c.checked)).toBe(true);
    expect([...outlet.querySelectorAll<HTMLElement>('.row-menu')].every((m) => !m.hidden)).toBe(
      true,
    );
  });

  it('«Annulla» of the «⋯» undoes that row alone (R560)', async () => {
    document.body.append(outlet);
    const onUndo = render(
      [op({ id: 'a', undoable: true }), op({ id: 'b', undoable: true })],
      Promise.resolve('undone-change'),
    );
    menuItem(1, 'Annulla');
    await flush();
    expect(onUndo.mock.calls).toEqual([['b']]);
    expect(toast).toHaveBeenCalledWith('Annullato: la voce è tornata com’era prima.');
    // Refused: said under the title, the focus back on its «⋯».
    render([op({ id: 'a', undoable: true })], Promise.resolve('refused-change'));
    menuItem(0, 'Annulla');
    await flush();
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(
      'Non si può annullare: prima vanno annullate le modifiche fatte dopo su questa voce, o la cartella va controllata.',
    );
    expect(document.activeElement).toBe(menus()[0]);
    outlet.remove();
  });

  it('undoes newest first also when the oldest are shown first (R560)', async () => {
    const onUndo = vi.fn<(id: string) => Promise<UndoAutomaticResult>>(() =>
      Promise.resolve('undone-change'),
    );
    renderNotifications(outlet, {
      operations: [
        op({ id: 'old', at: '2026-11-30T09:00:00.000Z', undoable: true }),
        op({ id: 'mid', at: '2026-11-30T10:00:00.000Z', undoable: true }),
        op({ id: 'new', at: '2026-11-30T11:00:00.000Z', undoable: true }),
      ],
      onUndo,
      toast,
      filter: { ...NO_FILTER, order: 'old' },
    });
    selectFirst();
    checks()[2]?.click();
    checks()[1]?.click();
    undoChosen().click();
    await flush();
    expect(onUndo.mock.calls.map(([id]) => id)).toEqual(['new', 'mid', 'old']);
    expect(toast).toHaveBeenLastCalledWith('Annullate 3 modifiche.');
  });

  it('checks the chosen ones, warns of a conflict and offers to add what it needs (R560)', async () => {
    let answer: (found: SelectionConflict[]) => void = () => undefined;
    const onCheck = vi.fn(
      (ids: string[]) =>
        new Promise<SelectionConflict[]>((resolve) => {
          answer = resolve;
          void ids;
        }),
    );
    const onUndo = vi.fn<(id: string) => Promise<UndoAutomaticResult>>(() =>
      Promise.resolve('undone-change'),
    );
    renderNotifications(outlet, {
      operations: [
        op({ id: 'b', at: '2026-11-30T11:00:00.000Z', summary: 'Dopo', undoable: true }),
        op({
          id: 'a',
          at: '2026-11-30T10:00:00.000Z',
          summary: 'Prima 2026-10-01',
          undoable: true,
        }),
      ],
      onUndo,
      toast,
      onCheck,
    });
    menuItem(1, 'Seleziona');
    expect(onCheck).toHaveBeenLastCalledWith(['a']);
    // While checking: not yet.
    expect(undoChosen().disabled).toBe(true);
    answer([
      {
        id: 'a',
        needs: [{ id: 'b', at: '2026-11-30T11:00:00.000Z', summary: 'Dopo', offer: true }],
      },
    ]);
    await flush();
    const warning = outlet.querySelector('.log-conflicts');
    expect(warning?.getAttribute('role')).toBe('status');
    expect(warning?.querySelector('p')?.textContent).toBe(
      '«Prima 01/10/2026» si annulla solo insieme a «Dopo», fatta dopo. Aggiungi alla selezione',
    );
    expect(undoChosen().disabled).toBe(true);
    const add = warning?.querySelector('button') as HTMLButtonElement;
    expect(add.textContent).toBe('Aggiungi alla selezione');
    add.click();
    expect(checks().map((c) => c.checked)).toEqual([true, true]);
    expect(onCheck).toHaveBeenLastCalledWith(['a', 'b']);
    expect(undoChosen().textContent).toBe('Annulla 2 modifiche');
    expect(undoChosen().disabled).toBe(true);
    answer([]);
    await flush();
    expect(outlet.querySelector('.log-conflicts')?.textContent).toBe('');
    expect(undoChosen().disabled).toBe(false);
    undoChosen().click();
    await flush();
    expect(onUndo.mock.calls.map(([id]) => id)).toEqual(['b', 'a']);
  });

  it('says which chosen ones are not shown, and drops them with the row that needed them (R560)', async () => {
    const answers: ((found: SelectionConflict[]) => void)[] = [];
    const onCheck = vi.fn<(ids: string[]) => Promise<SelectionConflict[]>>(
      () =>
        new Promise((resolve) => {
          answers.push(resolve);
        }),
    );
    renderNotifications(outlet, {
      operations: [
        op({ id: 'b', summary: 'Dopo', undoable: true }),
        op({ id: 'a', summary: 'Prima', undoable: true }),
      ],
      onUndo: vi.fn(),
      toast,
      onCheck,
    });
    menuItem(1, 'Seleziona');
    // Its need is not on the page (filtered out, or further down).
    answers.at(-1)?.([
      {
        id: 'a',
        needs: [{ id: 'x', at: '2026-12-01T10:00:00.000Z', summary: 'Altro', offer: true }],
      },
    ]);
    await flush();
    outlet.querySelector<HTMLButtonElement>('.log-add')?.click();
    expect(onCheck).toHaveBeenLastCalledWith(['a', 'x']);
    answers.at(-1)?.([]);
    await flush();
    // What will be undone, also what is not shown.
    expect([...outlet.querySelectorAll('.log-conflicts p')].map((p) => p.textContent)).toEqual([
      'Scelta anche: «Altro».',
    ]);
    expect(undoChosen().textContent).toBe('Annulla 2 modifiche');
    // Another one ticked: the hidden one stays, as «a» still needs it.
    checks()[0]?.click();
    expect(onCheck).toHaveBeenLastCalledWith(['a', 'x', 'b']);
    answers.at(-1)?.([]);
    await flush();
    expect(undoChosen().textContent).toBe('Annulla 3 modifiche');
    // «a» unticked: nothing needs «x» any more, it goes too.
    checks()[1]?.click();
    expect(onCheck).toHaveBeenLastCalledWith(['b']);
    answers.at(-1)?.([]);
    await flush();
    expect(outlet.querySelector('.log-conflicts')?.textContent).toBe('');
    expect(undoChosen().textContent).toBe('Annulla 1 modifica');
  });

  it('«Fine» goes back to the «⋯» of the row that started, or the first one shown (R560)', () => {
    document.body.append(outlet);
    render([
      op({ id: 'a', at: '2026-11-30T10:00:00.000Z', undoable: true }),
      op({ id: 'b', at: '2026-11-30T09:00:00.000Z', undoable: true }),
      op({ id: 'c', at: '2026-11-27T10:00:00.000Z', undoable: true }),
    ]);
    const done = () => outlet.querySelector('.log-done') as HTMLButtonElement;
    for (const day of outlet.querySelectorAll('details')) day.open = true;
    menuItem(1, 'Seleziona');
    done().click();
    expect(document.activeElement).toBe(menus()[1]);
    // The row that started is in a closed day: the first «⋯» of an open day.
    menus()[0]?.closest('details')?.removeAttribute('open');
    menuItem(0, 'Seleziona');
    done().click();
    expect(document.activeElement).toBe(menus()[2]);
    outlet.remove();
  });

  it('says a refused one, offers nothing it cannot add, and ignores a stale answer (R560)', async () => {
    const answers: ((found: SelectionConflict[]) => void)[] = [];
    const onCheck = vi.fn(
      () =>
        new Promise<SelectionConflict[]>((resolve) => {
          answers.push(resolve);
        }),
    );
    renderNotifications(outlet, {
      operations: [
        op({ id: 'b', summary: 'Dopo', undoable: true }),
        op({ id: 'a', summary: 'Prima', undoable: true }),
      ],
      onUndo: vi.fn(),
      toast,
      onCheck,
    });
    menuItem(0, 'Seleziona');
    checks()[1]?.click();
    // The first answer comes after the second: it is not shown.
    answers[1]?.([
      { id: 'a', needs: [], refused: true },
      {
        id: 'b',
        needs: [{ id: 'x', at: '2026-12-01T10:00:00.000Z', summary: 'Altro', offer: false }],
      },
    ]);
    answers[0]?.([]);
    await flush();
    const lines = [...outlet.querySelectorAll('.log-conflicts p')].map((p) => p.textContent);
    expect(lines).toEqual([
      '«Prima» non si può annullare ora.',
      '«Dopo» si annulla solo insieme a «Altro», fatta dopo.',
    ]);
    expect(outlet.querySelector('.log-conflicts button')).toBeNull();
    expect(undoChosen().disabled).toBe(true);
  });

  it('undoes the chosen ones together, newest first, and stops at the first refusal', async () => {
    const results: UndoAutomaticResult[] = ['undone-change', 'refused-change'];
    const onUndo = vi.fn<(id: string) => Promise<UndoAutomaticResult>>(() =>
      Promise.resolve(results.shift() ?? 'refused'),
    );
    const ops = [
      op({ id: 'new', at: '2026-11-30T11:00:00.000Z', undoable: true }),
      op({ id: 'mid', at: '2026-11-30T10:00:00.000Z', undoable: true }),
      op({ id: 'old', at: '2026-11-30T09:00:00.000Z', undoable: true }),
    ];
    renderNotifications(outlet, { operations: ops, onUndo, toast });
    menuItem(2, 'Seleziona');
    checks()[0]?.click();
    undoChosen().click();
    await flush();
    expect(onUndo.mock.calls.map(([id]) => id)).toEqual(['new', 'old']);
    // Something changed: said in a message, as the page is drawn again.
    expect(toast).toHaveBeenCalledWith(
      'Annullato in parte. Non si può annullare: prima vanno annullate le modifiche fatte dopo su questa voce, o la cartella va controllata.',
    );
    onUndo.mockClear();
    results.push('undone-change', 'undone-change');
    renderNotifications(outlet, { operations: ops, onUndo, toast });
    selectFirst();
    checks()[1]?.click();
    undoChosen().click();
    await flush();
    expect(onUndo.mock.calls.map(([id]) => id)).toEqual(['new', 'mid']);
    // All of them: how many.
    expect(toast).toHaveBeenLastCalledWith('Annullate 2 modifiche.');
    // One went back, then the undo failed: the page is drawn again, so a message says it.
    const failing = vi
      .fn<(id: string) => Promise<UndoAutomaticResult>>()
      .mockResolvedValueOnce('undone-change')
      .mockRejectedValueOnce(new Error('disk'));
    document.body.append(outlet);
    renderNotifications(outlet, { operations: ops, onUndo: failing, toast });
    selectFirst();
    // The keyboard goes on from the box of that row.
    expect(document.activeElement).toBe(checks()[0]);
    checks()[1]?.click();
    undoChosen().click();
    // Drawn again meanwhile: no second undo at the same time.
    renderNotifications(outlet, { operations: ops, onUndo: failing, toast });
    expect(menus().every((m) => m.disabled)).toBe(true);
    await flush();
    expect(toast).toHaveBeenLastCalledWith(
      'Annullato in parte. Non è stato possibile annullare. Riprova tra poco.',
    );
    expect(menus().every((m) => !m.disabled)).toBe(true);
    outlet.remove();
  });

  it('keeps the box of a row held by a closed period from being ticked', () => {
    render([
      op({
        undoable: true,
        locked: { apartmentId: 'ap-1', apartmentName: 'Uno', label: '2025-2026' },
      }),
      op({ id: 'free', undoable: true }),
    ]);
    selectFirst();
    const [box] = checks();
    expect(box?.classList.contains('is-locked')).toBe(true);
    expect(box?.getAttribute('aria-disabled')).toBe('true');
    box?.click();
    expect(box?.checked).toBe(false);
    // Only the row chosen from its «⋯».
    expect(undoChosen().textContent).toBe('Annulla 1 modifica');
  });

  it('filters by apartment, by who and orders, pills up to three, a choice above (R560)', () => {
    const onFilter = vi.fn<(filter: LogFilter) => void>();
    const draw = (
      apartments: number,
      people: number,
      over: Partial<NotificationsInput> = {},
    ): void => {
      renderNotifications(outlet, {
        operations: [op()],
        onUndo: vi.fn(),
        toast,
        filter: NO_FILTER,
        onFilter,
        choices: {
          apartments: Array.from({ length: apartments }, (_, i) => ({
            id: `a${String(i)}`,
            name: `Casa ${String(i)}`,
          })),
          people: Array.from({ length: people }, (_, i) => ({
            id: `u${String(i)}`,
            name: `Persona ${String(i)}`,
          })),
        },
        ...over,
      });
    };
    // A group named by its label.
    const group = (name: string) =>
      [...outlet.querySelectorAll<HTMLElement>('.log-filters [role="group"]')].find(
        (g) =>
          g.querySelector(`#${g.getAttribute('aria-labelledby') ?? 'none'}`)?.textContent === name,
      );
    const pills = (name: string) =>
      [...(group(name)?.querySelectorAll<HTMLButtonElement>('.chip-toggle') ?? [])].map(
        (b) => `${b.textContent ?? ''}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`,
      );
    draw(3, 2);
    // Below the title, before the days.
    const filters = outlet.querySelector('.log-filters');
    expect(filters?.compareDocumentPosition(outlet.querySelector('.log-day') as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(pills('Appartamento')).toEqual([
      'Tutti*',
      'Casa 0',
      'Casa 1',
      'Casa 2',
      'Senza appartamento',
    ]);
    expect(pills('Chi')).toEqual(['Tutti*', 'Automatico', 'Persona 0', 'Persona 1']);
    expect(outlet.querySelector('.log-filters select')).toBeNull();
    [...(group('Chi')?.querySelectorAll('button') ?? [])][1]?.click();
    expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, who: 'auto' });
    [...(group('Appartamento')?.querySelectorAll('button') ?? [])][4]?.click();
    expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, apartment: '-' });
    // The order: one button, the other order on a press.
    const order = outlet.querySelector('.log-order') as HTMLButtonElement;
    expect(order.textContent).toBe('Più recenti prima');
    order.click();
    expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, order: 'old' });
    draw(3, 2, { filter: { apartment: 'a1', who: 'u0', order: 'old' } });
    expect(pills('Appartamento')[2]).toBe('Casa 1*');
    expect(pills('Chi')[2]).toBe('Persona 0*');
    expect((outlet.querySelector('.log-order') as HTMLElement).textContent).toBe(
      'Più vecchie prima',
    );
    // Four apartments, four among Robin and people: a choice each.
    draw(4, 3, { filter: { apartment: '-', who: 'u2', order: 'new' } });
    expect(outlet.querySelectorAll('.log-filters .chip-toggle')).toHaveLength(0);
    const [where, who] = [...outlet.querySelectorAll<HTMLSelectElement>('.log-filters select')];
    expect(where?.className).toBe('field-input select-small');
    expect(where?.getAttribute('aria-label')).toBe('Appartamento');
    expect([...(where?.options ?? [])].map((o) => o.textContent)).toEqual([
      'Tutti',
      'Casa 0',
      'Casa 1',
      'Casa 2',
      'Casa 3',
      'Senza appartamento',
    ]);
    expect(where?.value).toBe('-');
    expect(who?.getAttribute('aria-label')).toBe('Chi');
    expect(who?.value).toBe('u2');
    if (where === undefined) throw new Error('no choice');
    where.value = 'a3';
    where.dispatchEvent(new Event('change'));
    expect(onFilter).toHaveBeenLastCalledWith({ apartment: 'a3', who: 'u2', order: 'new' });
    // With a filter and nothing in it: said so, the filters still there.
    draw(1, 1, { operations: [], filter: { ...NO_FILTER, who: 'auto' } });
    expect(outlet.textContent).toContain('Nessuna modifica con questi filtri.');
    expect(outlet.querySelector('.log-filters')).not.toBeNull();
    // Without `onFilter`, no filters.
    render([op()]);
    expect(outlet.querySelector('.log-filters')).toBeNull();
  });

  it('says when there is nothing yet', () => {
    render([]);
    expect(outlet.textContent).toContain('Ancora nessuna modifica.');
  });

  it('undoes a bill registered by itself and confirms with a message', async () => {
    const onUndo = render([op({ automatic: true, undoable: true })]);
    selectFirst();
    expect(checks()[0]?.getAttribute('aria-label')).toMatch(/^Scegli: Registrata bolletta/);
    undoChosen().click();
    expect(undoChosen().disabled).toBe(true);
    await flush();
    expect(onUndo).toHaveBeenCalledWith('op-1');
    expect(toast).toHaveBeenCalledWith('Registrazione annullata: il PDF è tornato in Da_smistare.');
  });

  it('says why an undo was refused and lets the person try again', async () => {
    document.body.append(outlet);
    render([op({ automatic: true, undoable: true })], Promise.resolve('refused'));
    await undoFirst();
    expect(toast).not.toHaveBeenCalled();
    expect(outlet.querySelector('[role="alert"]')?.textContent).toMatch(/^Non si può annullare/);
    // The choice stays, to try again.
    expect(checks()[0]?.checked).toBe(true);
    expect(undoChosen().disabled).toBe(false);
    expect(document.activeElement).toBe(undoChosen());
    outlet.remove();
  });

  it('says what the undo of a classification did, and what holds it when its rule worked since', async () => {
    document.body.append(outlet);
    render([op({ undoable: true })], Promise.resolve('undone-class'));
    await undoFirst();
    expect(toast).toHaveBeenCalledWith(
      'Annullato: il movimento torna in Da rivedere, e le regole ricordate tornano com’erano prima.',
    );
    render([op({ undoable: true })], Promise.resolve('undone-class-rule-2'));
    await undoFirst();
    expect(toast).toHaveBeenLastCalledWith(
      'Annullato: il movimento torna in Da rivedere, e le regole ricordate tornano com’erano prima. Tornano da classificare anche le 2 uscite che Robin aveva classificato con questa regola.',
    );
    render([op({ undoable: true })], Promise.resolve('refused-class'));
    await undoFirst();
    // The way out, and what it costs.
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(
      'Non si può annullare: un’uscita che Robin aveva classificato con la regola ricordata qui è stata cambiata dopo (per esempio con «Cambia appartamento»). Annulla prima quella modifica da Notifiche, poi riprova.',
    );
    outlet.remove();
  });

  it('says what the undo of the parts of a «Tasse» debit did, and what holds a classification (plan 53)', async () => {
    document.body.append(outlet);
    for (const [result, text] of [
      ['undone-tax-payment', 'Annullato: l’uscita è assegnata come prima.'],
      ['undone-settings', 'Annullato: le impostazioni sono come prima.'],
      ['undone-tenant-payment', 'Annullato: il pagamento all’inquilino non c’è più.'],
      ['undone-keep', 'Annullato: la caparra non risulta più trattenuta.'],
      [
        'undone-keep-mark',
        'Annullato: la caparra non risulta più trattenuta, e il saldo segnato con lei è tolto.',
      ],
      ['undone-tax-payment-new', 'Annullato: l’uscita è senza assegnazione.'],
    ] as const) {
      render([op({ undoable: true })], Promise.resolve(result));
      await undoFirst();
      expect(toast).toHaveBeenCalledWith(text);
    }
    for (const [result, text] of [
      [
        'refused-tax-payment',
        'Non si può annullare: è già stato annullato, l’assegnazione è stata cambiata dopo, o la cartella va controllata.',
      ],
      [
        'refused-settings',
        'Non si può annullare: è già stato annullato, questa impostazione è cambiata dopo, o la cartella va controllata.',
      ],
      [
        'refused-tenant-payment',
        'Non si può annullare: è già stato annullato, altri dati dipendono da questo pagamento, è in un periodo chiuso (prima va riaperto), o la cartella va controllata.',
      ],
      [
        'refused-class-payable',
        'Non si può annullare: questa uscita paga una voce di «Scadenze e pagamenti». Prima va annullato il pagamento di quella voce.',
      ],
      [
        'refused-class-recovery',
        'Non si può annullare: questa uscita è la spesa di un recupero dagli inquilini. Prima va annullato quel recupero.',
      ],
      [
        'refused-class-tax',
        'Non si può annullare: questa uscita è assegnata a una tassa in «Tasse e stime». Prima va tolta lì l’assegnazione («Cambia», poi «Togli l’assegnazione»).',
      ],
    ] as const) {
      render([op({ undoable: true })], Promise.resolve(result));
      await undoFirst();
      expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(text);
    }
    outlet.remove();
  });

  it('Q1 A: says what the undo of a closing, a reopening and a mark did, and why one was refused (R538)', async () => {
    document.body.append(outlet);
    for (const [result, text] of [
      ['undone-period-close', 'Annullato: il conguaglio è di nuovo provvisorio.'],
      [
        'undone-period-close-mark',
        'Annullato: il conguaglio è di nuovo provvisorio; il saldo segnato con la caparra è tolto.',
      ],
      ['undone-period-reopen', 'Annullato: il periodo è di nuovo chiuso.'],
      ['undone-period-send', 'Annullato: il conguaglio risulta di nuovo da inviare.'],
      ['undone-period-flat-check', 'Annullato: il forfait da verificare è di nuovo da verificare.'],
      ['undone-period-rent-mark', 'Annullato: il canone non incassato non è più segnato.'],
    ] as const) {
      render([op({ undoable: true, summary: 'Chiusura' })], Promise.resolve(result));
      expect(outlet.querySelector('.log-check')?.getAttribute('aria-label')).toBe(
        'Scegli: Chiusura',
      );
      await undoFirst();
      expect(toast).toHaveBeenCalledWith(text);
    }
    for (const [result, text] of [
      [
        'refused-period-later',
        'Non si può annullare: dopo è stata fatta un’altra operazione su questo conguaglio. Annulla prima quella, dalla più recente.',
      ],
      [
        'refused-deposit-marked',
        'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Notifiche la chiusura e quello che è venuto dopo, poi la restituzione.',
      ],
    ] as const) {
      render([op({ undoable: true })], Promise.resolve(result));
      await undoFirst();
      expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(text);
      expect(undoChosen().disabled).toBe(false);
    }
    outlet.remove();
  });

  it('cancels the payments of an automatic run, and says when only some or none could be', async () => {
    document.body.append(outlet);
    render([op({ automatic: true, undoable: true })], Promise.resolve('partial-run'));
    await undoFirst();
    expect(toast).toHaveBeenCalledWith(
      'Annullato in parte: quello che è cambiato dopo, da cui dipendono altri dati o che è in un periodo chiuso resta com’è.',
    );
    render([op({ automatic: true, undoable: true })], Promise.resolve('refused-run'));
    await undoFirst();
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(
      'Non si può annullare: è cambiato dopo, altri dati dipendono da questi movimenti, il periodo è chiuso, o la cartella va controllata.',
    );
    expect(document.activeElement).toBe(undoChosen());
    outlet.remove();
  });

  it('shows a fixed message when the undo fails', async () => {
    render([op({ automatic: true, undoable: true })], Promise.reject(new Error('/percorso/x')));
    await undoFirst();
    expect(outlet.textContent).not.toContain('percorso');
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(
      'Non è stato possibile annullare. Riprova tra poco.',
    );
  });

  it('changes the purpose of a confirmed transfer from its row (R-G9)', async () => {
    const onPurpose = vi.fn(() =>
      Promise.resolve({ ok: false, text: 'Il giroconto ha già questo scopo.' }),
    );
    renderNotifications(outlet, {
      operations: [
        op({ summary: 'Confermato un giroconto.', transfer: { id: 'tr-1', purpose: 'saldo' } }),
      ],
      onUndo: () => Promise.resolve('undone'),
      onPurpose,
      toast,
    });
    const choice = outlet.querySelector('select') as HTMLSelectElement;
    expect(choice.value).toBe('saldo');
    choice.value = 'altro';
    const change = outlet.querySelector('.log-purpose button') as HTMLButtonElement;
    expect(change.textContent).toBe('Cambia lo scopo');
    change.click();
    expect(change.disabled).toBe(true);
    await flush();
    expect(onPurpose).toHaveBeenCalledWith('tr-1', 'altro');
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(
      'Il giroconto ha già questo scopo.',
    );
    expect(change.disabled).toBe(false);
    onPurpose.mockResolvedValueOnce({ ok: true, text: 'Scopo cambiato.' });
    change.click();
    await flush();
    expect(toast).toHaveBeenCalledWith('Scopo cambiato.');
    // A failure lets the person try again.
    onPurpose.mockRejectedValueOnce(new Error('disk'));
    change.disabled = false;
    change.click();
    await flush();
    expect(outlet.querySelector('.log-purpose')?.previousElementSibling?.textContent).toBeDefined();
    expect([...outlet.querySelectorAll('[role="alert"]')].map((a) => a.textContent)).toContain(
      'Non è stato possibile cambiare lo scopo. Riprova tra poco.',
    );
    expect(change.disabled).toBe(false);
    // Without a folder and a profile it is not offered.
    render([op({ transfer: { id: 'tr-1', purpose: 'saldo' } })]);
    expect(outlet.querySelector('.log-purpose')).toBeNull();
  });

  it('has no updates of the app: they are in Impostazioni alone (16 Dec 2026)', () => {
    renderNotifications(outlet, { operations: [], onUndo: vi.fn(), toast });
    expect([...outlet.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Registro delle modifiche',
    ]);
    // The clock turning back, beside the title of the history (17 Dec 2026).
    expect(outlet.querySelector('h2 .icon-history')?.getAttribute('aria-hidden')).toBe('true');
  });
});
