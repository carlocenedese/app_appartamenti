import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FILTER, operationIcon, renderNotifications } from '../src/notifications';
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
/** A day far from those of the operations below: no «Oggi», no «Ieri». */
const TODAY = '2026-12-18';
/** The day of the computer of `at`, as `YYYY-MM-DD`. */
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
  toast = vi.fn();
});
function render(
  operations: RecentOperation[],
  result: Promise<UndoAutomaticResult> = Promise.resolve('undone'),
) {
  const onUndo = vi.fn(() => result);
  renderNotifications(outlet, { operations, onUndo, toast, today: TODAY });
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
/** «Annulla N», then «Sì, annulla N» on the line that asks (choice 32). */
const undoConfirmed = () => {
  undoChosen().click();
  outlet.querySelector<HTMLButtonElement>('.log-confirm-yes')?.click();
};
/** «Seleziona» from the first row, then «Annulla 1 modifica». */
async function undoFirst() {
  selectFirst();
  undoConfirmed();
  await flush();
}

describe('renderNotifications', () => {
  it('«Mostra altre» asks for more, and is there only when there are (R453, 21)', () => {
    const onMore = vi.fn();
    renderNotifications(outlet, {
      today: TODAY,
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
    expect(outlet.querySelector('h1')?.textContent).toBe('Cronologia');
    // What the page is goes in the «i» beside the title (R542).
    expect(
      infoText(outlet.querySelector('.title-info') ?? outlet, 'Informazioni su Cronologia'),
    ).toBe('Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, per giorno.');
    expect(outlet.querySelector('.page-head p')).toBeNull();
    // R562: the title says it; no «Registro delle modifiche», no accordions.
    expect(outlet.textContent).not.toContain('Registro delle modifiche');
    expect(outlet.querySelector('details')).toBeNull();
    const details = [...outlet.querySelectorAll('.list-detail')].map((d) => d.textContent);
    // The day is the group's: a row says the hour alone.
    expect(details[0]).toMatch(/^Elena · \d\d:\d\d$/);
    expect(details[1]).toMatch(/^Robin · .+ · Via Uno$/);
    expect(undoButton()).toBeNull();
    expect(outlet.querySelector('.list-title')?.textContent).toBe(
      'Registrata bolletta Fornitore Luce 01/10/2026–31/10/2026',
    );
  });

  it('groups the changes by day under plain headings: Oggi, Ieri, then the date (R562)', () => {
    // 10:00 and 10:30 UTC fall on the same day from Auckland to Los Angeles.
    renderNotifications(outlet, {
      today: dayOf('2026-11-30T10:00:00.000Z'),
      operations: [
        op({ id: 'a', at: '2026-11-30T10:30:00.000Z' }),
        op({ id: 'b', at: '2026-11-30T10:00:00.000Z' }),
        op({ id: 'c', at: '2026-11-29T10:00:00.000Z' }),
        op({ id: 'd', at: '2026-11-28T10:00:00.000Z' }),
        op({ id: 'e', at: '2025-12-16T10:00:00.000Z' }),
      ],
      onUndo: vi.fn(),
      toast,
    });
    const days = [...outlet.querySelectorAll('h2.log-day')];
    expect(days.map((d) => d.textContent)).toEqual([
      'Oggi',
      'Ieri',
      'sabato 28 novembre',
      'martedì 16 dicembre 2025',
    ]);
    // Each heading with its list, no count.
    expect(days.map((d) => d.nextElementSibling?.querySelectorAll('li').length)).toEqual([
      2, 1, 1, 1,
    ]);
    expect(outlet.textContent).not.toMatch(/\d modific/);
  });

  it('says «Ieri» across a new year', () => {
    // 08:00 UTC on 31 December: the 31st from Auckland to Los Angeles.
    renderNotifications(outlet, {
      today: '2027-01-01',
      operations: [op({ at: '2026-12-31T08:00:00.000Z' })],
      onUndo: vi.fn(),
      toast,
    });
    expect(outlet.querySelector('h2.log-day')?.textContent).toBe('Ieri');
  });

  it('takes the day of the computer, not of UTC', () => {
    // 23:30 UTC: the 30th in Auckland, the 29th in Los Angeles.
    const at = '2026-11-29T23:30:00.000Z';
    render([op({ at })]);
    expect(outlet.querySelector('h2.log-day')?.textContent).toBe(
      dayOf(at) === '2026-11-30' ? 'lunedì 30 novembre' : 'domenica 29 novembre',
    );
    renderNotifications(outlet, {
      today: dayOf(at),
      operations: [op({ at })],
      onUndo: vi.fn(),
      toast,
    });
    expect(outlet.querySelector('h2.log-day')?.textContent).toBe('Oggi');
  });

  it('puts an icon by kind before each row, hidden from screen readers (R562)', () => {
    render([op({ icon: 'icon-transfers' }), op({ id: 'b' })]);
    const icons = [...outlet.querySelectorAll('li > .log-icon')];
    expect(icons.map((i) => i.className)).toEqual([
      'icon log-icon icon-transfers',
      'icon log-icon icon-history',
    ]);
    expect(icons.every((i) => i.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('picks the icon of an operation from its kind (R562)', () => {
    const bill = (category: string) => [{ after: { id: 'b1', category } }];
    expect(operationIcon('bill.register-auto', bill('gas'))).toBe('bill-gas');
    expect(operationIcon('bill.paid', bill('elettricita'))).toBe('bill-electricity');
    expect(operationIcon('instalment.register', [{ after: { kind: 'tari' } }])).toBe('bill-tari');
    expect(operationIcon('bill.manual', [])).toBe('bill-other');
    expect(operationIcon('payment.manual', [])).toBe('icon-deadlines');
    expect(operationIcon('deposit.keep', [])).toBe('icon-deadlines');
    expect(operationIcon('outgoing.tenant', [])).toBe('icon-deadlines');
    // The runs of the reconciliation go with the movements, whatever they write.
    expect(operationIcon('income.reconcile', [])).toBe('icon-transfers');
    expect(operationIcon('outgoing.reconcile', [])).toBe('icon-transfers');
    expect(operationIcon('transfer.confirm', [])).toBe('icon-transfers');
    expect(operationIcon('statement.import', [])).toBe('icon-transfers');
    expect(operationIcon('imu.assign', [])).toBe('icon-taxes');
    expect(operationIcon('tax.estimate', [])).toBe('icon-taxes');
    expect(operationIcon('tenancy.takeover', [])).toBe('icon-apartments');
    expect(operationIcon('apartment.create', [])).toBe('icon-apartments');
    // The settlement periods of an apartment, changed in «Modifica».
    expect(operationIcon('period.change', [])).toBe('icon-apartments');
    expect(operationIcon('settings.save', [])).toBe('icon-settings');
    expect(operationIcon('bank-profile.save', [])).toBe('icon-settings');
    expect(operationIcon('period.close', [])).toBe('icon-check');
    expect(operationIcon('period.rent-mark', [])).toBe('icon-check');
    expect(operationIcon('annualita.import', [])).toBe('icon-history');
    // Ours beyond the list of the brief.
    expect(operationIcon('condo.document', [])).toBe('bill-condominium');
    expect(operationIcon('payable.save', [])).toBe('icon-deadlines');
    expect(operationIcon('match.reconcile', [])).toBe('icon-transfers');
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
    expect(outlet.querySelector('.page-head')?.textContent).not.toContain('Seleziona');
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
    // R562: «Annulla» and «Fine» on the right of the page head, where «Filtra» was.
    expect(undoChosen().closest('.page-head')).not.toBeNull();
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(true);
    expect(checks().filter((c) => !c.classList.contains('is-locked'))).toHaveLength(2);
    expect(checks().map((c) => c.checked)).toEqual([false, true, false]);
    expect([...outlet.querySelectorAll<HTMLElement>('.row-menu')].every((m) => m.hidden)).toBe(
      true,
    );
    expect(undoChosen().textContent).toBe('Annulla 1');
    expect(undoChosen().disabled).toBe(false);
    checks()[0]?.click();
    expect(undoChosen().textContent).toBe('Annulla 2');
    expect(undoChosen().getAttribute('aria-label')).toBe('Annulla 2 modifiche');
    checks()[0]?.click();
    checks()[1]?.click();
    expect(undoChosen().textContent).toBe('Annulla');
    expect(undoChosen().disabled).toBe(true);
    // «Fine» leaves the choice, the boxes emptied, the «⋯» back.
    const done = outlet.querySelector('.log-done') as HTMLButtonElement;
    expect(done.textContent).toBe('×');
    expect(done.getAttribute('aria-label')).toBe('Fine');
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
      today: TODAY,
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
    undoConfirmed();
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
      today: TODAY,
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
    expect(undoChosen().textContent).toBe('Annulla 2');
    expect(undoChosen().disabled).toBe(true);
    answer([]);
    await flush();
    expect(outlet.querySelector('.log-conflicts')?.textContent).toBe('');
    expect(undoChosen().disabled).toBe(false);
    undoConfirmed();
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
      today: TODAY,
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
    expect(undoChosen().textContent).toBe('Annulla 2');
    // Another one ticked: the hidden one stays, as «a» still needs it.
    checks()[0]?.click();
    expect(onCheck).toHaveBeenLastCalledWith(['a', 'x', 'b']);
    answers.at(-1)?.([]);
    await flush();
    expect(undoChosen().textContent).toBe('Annulla 3');
    // «a» unticked: nothing needs «x» any more, it goes too.
    checks()[1]?.click();
    expect(onCheck).toHaveBeenLastCalledWith(['b']);
    answers.at(-1)?.([]);
    await flush();
    expect(outlet.querySelector('.log-conflicts')?.textContent).toBe('');
    expect(undoChosen().textContent).toBe('Annulla 1');
  });

  it('«Fine» goes back to the «⋯» of the row that started (R560)', () => {
    document.body.append(outlet);
    render([
      op({ id: 'a', at: '2026-11-30T10:00:00.000Z', undoable: true }),
      op({ id: 'b', at: '2026-11-30T09:00:00.000Z', undoable: true }),
      op({ id: 'c', at: '2026-11-27T10:00:00.000Z', undoable: true }),
    ]);
    menuItem(1, 'Seleziona');
    (outlet.querySelector('.log-done') as HTMLButtonElement).click();
    expect(document.activeElement).toBe(menus()[1]);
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
      today: TODAY,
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
    renderNotifications(outlet, { operations: ops, onUndo, toast, today: TODAY });
    menuItem(2, 'Seleziona');
    checks()[0]?.click();
    undoConfirmed();
    await flush();
    expect(onUndo.mock.calls.map(([id]) => id)).toEqual(['new', 'old']);
    // Something changed: said in a message, as the page is drawn again.
    expect(toast).toHaveBeenCalledWith(
      'Annullato in parte. Non si può annullare: prima vanno annullate le modifiche fatte dopo su questa voce, o la cartella va controllata.',
    );
    onUndo.mockClear();
    results.push('undone-change', 'undone-change');
    renderNotifications(outlet, { operations: ops, onUndo, toast, today: TODAY });
    selectFirst();
    checks()[1]?.click();
    undoConfirmed();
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
    renderNotifications(outlet, { operations: ops, onUndo: failing, toast, today: TODAY });
    selectFirst();
    // The keyboard goes on from the box of that row.
    expect(document.activeElement).toBe(checks()[0]);
    checks()[1]?.click();
    undoConfirmed();
    // Drawn again meanwhile: no second undo at the same time.
    renderNotifications(outlet, { operations: ops, onUndo: failing, toast, today: TODAY });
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
    expect(undoChosen().textContent).toBe('Annulla 1');
  });

  it('filters by apartment, by who and orders, pills up to three, a choice above (R560)', () => {
    const onFilter = vi.fn<(filter: LogFilter) => void>();
    const draw = (
      apartments: number,
      people: number,
      over: Partial<NotificationsInput> = {},
    ): void => {
      renderNotifications(outlet, {
        today: TODAY,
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
    // R562: in the panel of «Filtra».
    expect(outlet.querySelector('.log-filter-panel .log-filters')).not.toBeNull();
    expect(pills('Appartamento')).toEqual([
      'Tutti*',
      'Casa 0',
      'Casa 1',
      'Casa 2',
      'Senza appartamento',
    ]);
    expect(pills('Chi')).toEqual(['Tutti*', 'Robin', 'Persona 0', 'Persona 1']);
    expect(outlet.querySelector('.log-filters select')).toBeNull();
    [...(group('Chi')?.querySelectorAll('button') ?? [])][1]?.click();
    expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, who: 'auto' }, true);
    [...(group('Appartamento')?.querySelectorAll('button') ?? [])][4]?.click();
    expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, apartment: '-' }, true);
    // The order: one button, the other order on a press.
    const order = outlet.querySelector('.log-order') as HTMLButtonElement;
    expect(order.textContent).toBe('Più recenti prima');
    order.click();
    expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, order: 'old' }, true);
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
    expect(onFilter).toHaveBeenLastCalledWith({ apartment: 'a3', who: 'u2', order: 'new' }, true);
    // With a filter and nothing in it: said so, the filters and its chip still there.
    draw(1, 1, { operations: [], filter: { ...NO_FILTER, who: 'auto' } });
    expect(outlet.textContent).toContain('Nessuna modifica con questi filtri.');
    expect(outlet.querySelector('.log-filters')).not.toBeNull();
    expect(outlet.querySelector('.log-chip')?.textContent).toContain('Robin');
    // Without `onFilter`, no filters.
    render([op()]);
    expect(outlet.querySelector('.log-filters')).toBeNull();
    expect(outlet.querySelector('.log-filter-open')).toBeNull();
  });

  describe('«Filtra» (R562)', () => {
    const onFilter = vi.fn<(filter: LogFilter) => void>();
    const draw = (
      filter: LogFilter = NO_FILTER,
      operations = [op()],
      over: Partial<NotificationsInput> = {},
    ): void => {
      renderNotifications(outlet, {
        ...over,
        today: TODAY,
        operations,
        onUndo: vi.fn(),
        toast,
        filter,
        onFilter,
        choices: {
          apartments: [
            { id: 'a1', name: 'Lago' },
            { id: 'a2', name: 'Monte' },
          ],
          people: [{ id: 'u1', name: 'Elena' }],
        },
      });
    };
    const open = () => outlet.querySelector('.log-filter-open') as HTMLButtonElement;
    const panel = () => outlet.querySelector('.log-filter-panel') as HTMLElement;
    const chips = () =>
      [...outlet.querySelectorAll('.log-chip')].map((c) => c.firstChild?.textContent);
    beforeEach(() => {
      document.body.append(outlet);
      onFilter.mockClear();
      return () => outlet.remove();
    });

    it('opens a panel beside the title, closed by Esc, a click outside and «Chiudi»', () => {
      draw();
      expect(open().closest('.page-head')).not.toBeNull();
      expect(open().textContent).toBe('Filtra');
      expect(open().getAttribute('aria-haspopup')).toBe('dialog');
      expect(open().getAttribute('aria-expanded')).toBe('false');
      expect(panel().hidden).toBe(true);
      expect(panel().getAttribute('role')).toBe('dialog');
      open().click();
      expect(panel().hidden).toBe(false);
      expect(open().getAttribute('aria-expanded')).toBe('true');
      // The keyboard goes into it.
      expect(panel().contains(document.activeElement)).toBe(true);
      panel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(panel().hidden).toBe(true);
      expect(open().getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(open());
      open().click();
      // A press inside stays open; one outside closes it.
      panel().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect(panel().hidden).toBe(false);
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect(panel().hidden).toBe(true);
      open().click();
      const close = [...panel().querySelectorAll('button')].find(
        (b) => b.getAttribute('aria-label') === 'Chiudi',
      );
      // «×», as every other panel (audit M15).
      expect(close?.textContent).toBe('×');
      // Opening it puts the keyboard on the first filter, not on «×».
      expect(document.activeElement).not.toBe(close);
      expect(panel().contains(document.activeElement)).toBe(true);
      close?.click();
      expect(panel().hidden).toBe(true);
      expect(document.activeElement).toBe(open());
      // A second press on «Filtra» closes it too.
      open().click();
      open().click();
      expect(panel().hidden).toBe(true);
      // WebKit: a press on «Filtra» keeps the focus where it is, so the open panel does not
      // close on its blur and open again on the click (review of R562).
      const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      open().dispatchEvent(press);
      expect(press.defaultPrevented).toBe(true);
      // Tab out of it closes it; moving inside it does not (review of R562).
      open().click();
      const [first, second] = [...panel().querySelectorAll('button')];
      first?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: second }));
      expect(panel().hidden).toBe(false);
      first?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: panel() }));
      expect(panel().hidden).toBe(false);
      const away = document.createElement('button');
      document.body.append(away);
      first?.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: away }));
      expect(panel().hidden).toBe(true);
      expect(open().getAttribute('aria-expanded')).toBe('false');
      away.remove();
    });

    it('says a choice comes from the panel, and opens it when the caller asks', () => {
      draw();
      open().click();
      const robin = [...panel().querySelectorAll('button')].find((b) => b.textContent === 'Robin');
      robin?.click();
      expect(onFilter).toHaveBeenLastCalledWith({ ...NO_FILTER, who: 'auto' }, true);
      // The caller draws it again open after that choice, closed otherwise.
      draw({ ...NO_FILTER, who: 'auto' }, [op()], { filtersOpen: true });
      expect(panel().hidden).toBe(false);
      expect(open().getAttribute('aria-expanded')).toBe('true');
      draw({ ...NO_FILTER, who: 'auto' });
      expect(panel().hidden).toBe(true);
    });

    it('shows the active filters as chips, each removed by its ×, and counts them', () => {
      draw();
      expect(outlet.querySelectorAll('.log-chip')).toHaveLength(0);
      draw({ apartment: 'a1', who: 'auto', order: 'old' });
      expect(open().textContent).toBe('Filtra (3)');
      expect(chips()).toEqual(['Lago', 'Robin', 'Più vecchie prima']);
      const remove = [...outlet.querySelectorAll<HTMLButtonElement>('.log-chip button')];
      expect(remove.map((b) => [b.textContent, b.getAttribute('aria-label')])).toEqual([
        ['×', 'Togli il filtro: Lago'],
        ['×', 'Togli il filtro: Robin'],
        ['×', 'Togli il filtro: Più vecchie prima'],
      ]);
      remove[1]?.click();
      expect(onFilter).toHaveBeenLastCalledWith({ apartment: 'a1', who: '', order: 'old' });
      remove[0]?.click();
      expect(onFilter).toHaveBeenLastCalledWith({ apartment: '', who: 'auto', order: 'old' });
      remove[2]?.click();
      expect(onFilter).toHaveBeenLastCalledWith({ apartment: 'a1', who: 'auto', order: 'new' });
      // Removing a chip leaves the panel closed.
      draw({ apartment: 'a1', who: '', order: 'old' });
      expect(panel().hidden).toBe(true);
      draw({ apartment: '-', who: 'u1', order: 'new' });
      expect(open().textContent).toBe('Filtra (2)');
      expect(chips()).toEqual(['Senza appartamento', 'Elena']);
    });

    it('gives way to «Annulla» and «Fine» while selecting, with its chips', () => {
      draw({ ...NO_FILTER, who: 'auto' }, [op({ undoable: true })]);
      const menu = open().parentElement as HTMLElement;
      const bar = outlet.querySelector('.log-chips') as HTMLElement;
      selectFirst();
      expect(menu.hidden).toBe(true);
      expect(bar.hidden).toBe(true);
      (outlet.querySelector('.log-done') as HTMLButtonElement).click();
      expect(menu.hidden).toBe(false);
      expect(bar.hidden).toBe(false);
    });
  });

  it('«Annulla» in the «⋯» of a row has the undo icon (R601)', () => {
    renderNotifications(outlet, {
      operations: [op({ undoable: true })],
      onUndo: vi.fn(),
      toast,
      today: TODAY,
    });
    const items = [...outlet.querySelectorAll('.row-menu-item')];
    expect(items.map((b) => [b.textContent, b.querySelector('.icon-undo') !== null])).toEqual([
      ['Annulla', true],
      ['Seleziona', false],
    ]);
  });

  it('says when there is nothing yet', () => {
    render([]);
    expect(outlet.textContent).toContain('Ancora nessuna modifica.');
    // L-1: a page with nothing yet has Robin asleep (choice 25); a filter with nothing, a line.
    expect(outlet.querySelector('.empty-state .robin-sleep')).not.toBeNull();
    renderNotifications(outlet, {
      operations: [],
      onUndo: vi.fn(),
      toast,
      today: TODAY,
      filter: { ...NO_FILTER, who: 'x' },
    });
    expect(outlet.querySelector('.empty-state')).toBeNull();
    expect(outlet.querySelector('p.muted')?.textContent).toBe(
      'Nessuna modifica con questi filtri.',
    );
  });

  it('choice 32: «Annulla N» asks first, «No» undoes nothing, «Sì, annulla N» the same ids', async () => {
    document.body.append(outlet);
    const ops = [
      op({ id: 'old', at: '2026-11-30T09:00:00.000Z', undoable: true }),
      op({ id: 'new', at: '2026-11-30T11:00:00.000Z', undoable: true }),
    ];
    const onUndo = vi.fn<(id: string) => Promise<UndoAutomaticResult>>(() =>
      Promise.resolve('undone-change'),
    );
    renderNotifications(outlet, { operations: ops, onUndo, toast, today: TODAY });
    selectFirst();
    checks()[1]?.click();
    const line = () => outlet.querySelector<HTMLElement>('.log-confirm');
    expect(line()?.hidden).toBe(true);
    undoChosen().click();
    await flush();
    expect(onUndo).not.toHaveBeenCalled();
    expect(line()?.hidden).toBe(false);
    expect(line()?.textContent).toBe('Annullare 2 modifiche?NoSì, annulla 2');
    // Named by its question, which a screen reader says on reaching «No».
    expect(line()?.getAttribute('role')).toBe('group');
    expect(
      document.getElementById(line()?.getAttribute('aria-labelledby') ?? '')?.textContent,
    ).toBe('Annullare 2 modifiche?');
    // The red and the «×» of R563 stay.
    expect(undoChosen().textContent).toBe('Annulla 2');
    const no = outlet.querySelector<HTMLButtonElement>('.log-confirm-no');
    expect(document.activeElement).toBe(no);
    no?.click();
    expect(line()?.hidden).toBe(true);
    expect(document.activeElement).toBe(undoChosen());
    expect(onUndo).not.toHaveBeenCalled();
    // A change of the choice takes the question away: its number would be old.
    undoChosen().click();
    checks()[1]?.click();
    expect(line()?.hidden).toBe(true);
    checks()[1]?.click();
    undoConfirmed();
    await flush();
    expect(onUndo.mock.calls.map(([id]) => id)).toEqual(['new', 'old']);
    outlet.remove();
  });

  it('undoes a bill registered by itself and confirms with a message', async () => {
    const onUndo = render([op({ automatic: true, undoable: true })]);
    selectFirst();
    expect(checks()[0]?.getAttribute('aria-label')).toMatch(/^Scegli: Registrata bolletta/);
    undoConfirmed();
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
      'Non si può annullare: un’uscita che Robin aveva classificato con la regola ricordata qui è stata cambiata dopo (per esempio con «Cambia appartamento»). Annulla prima quella modifica da Cronologia, poi riprova.',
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
        'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.',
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

  it('changes the purpose of a confirmed transfer from the «⋯» of its row (R-G9, R562)', async () => {
    document.body.append(outlet);
    const onPurpose = vi.fn(() =>
      Promise.resolve({ ok: false, text: 'Il giroconto ha già questo scopo.' }),
    );
    renderNotifications(outlet, {
      today: TODAY,
      operations: [
        op({ summary: 'Confermato un giroconto.', transfer: { id: 'tr-1', purpose: 'saldo' } }),
      ],
      onUndo: () => Promise.resolve('undone'),
      onPurpose,
      toast,
    });
    const box = outlet.querySelector('.log-purpose') as HTMLElement;
    expect(box.hidden).toBe(true);
    // A row with no undo still has its «⋯», with this alone.
    const button = menus()[0];
    expect(
      [...(button?.parentElement?.querySelectorAll('.row-menu-item') ?? [])].map(
        (b) => b.textContent,
      ),
    ).toEqual(['Cambia lo scopo…']);
    menuItem(0, 'Cambia lo scopo…');
    expect(box.hidden).toBe(false);
    const choice = box.querySelector('select') as HTMLSelectElement;
    expect(document.activeElement).toBe(choice);
    // Esc hides it, the keyboard back on «⋯»; a second choice too.
    choice.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(box.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
    menuItem(0, 'Cambia lo scopo…');
    menuItem(0, 'Cambia lo scopo…');
    expect(box.hidden).toBe(true);
    menuItem(0, 'Cambia lo scopo…');
    expect(choice.value).toBe('saldo');
    choice.value = 'altro';
    const change = box.querySelector('button') as HTMLButtonElement;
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
    expect([...outlet.querySelectorAll('[role="alert"]')].map((a) => a.textContent)).toContain(
      'Non è stato possibile cambiare lo scopo. Riprova tra poco.',
    );
    expect(change.disabled).toBe(false);
    // An undoable one has it after «Annulla» and «Seleziona».
    renderNotifications(outlet, {
      today: TODAY,
      operations: [op({ undoable: true, transfer: { id: 'tr-1', purpose: 'saldo' } })],
      onUndo: vi.fn(),
      onPurpose,
      toast,
    });
    expect([...outlet.querySelectorAll('.row-menu-item')].map((b) => b.textContent)).toEqual([
      'Annulla',
      'Seleziona',
      'Cambia lo scopo…',
    ]);
    // Without a folder and a profile it is not offered.
    render([op({ transfer: { id: 'tr-1', purpose: 'saldo' } })]);
    expect(outlet.querySelector('.log-purpose')).toBeNull();
    expect(menus()).toHaveLength(0);
    outlet.remove();
  });

  it('has no updates of the app: they are in Impostazioni alone (16 Dec 2026)', () => {
    renderNotifications(outlet, { operations: [], onUndo: vi.fn(), toast, today: TODAY });
    // R562: no title of the history either, nor its clock (the side bar has it).
    expect(outlet.querySelectorAll('h2')).toHaveLength(0);
    expect(outlet.querySelector('.icon-history')).toBeNull();
  });
});
