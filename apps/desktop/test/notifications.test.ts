import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderNotifications } from '../src/notifications';
import type { RecentOperation, UndoAutomaticResult } from '../src/notifications';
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
const selectButton = () => outlet.querySelector<HTMLButtonElement>('.log-select');
const checks = () => [...outlet.querySelectorAll<HTMLInputElement>('.log-check')];
const undoChosen = () => outlet.querySelector('.log-undo') as HTMLButtonElement;
/** «Seleziona», the first row that can be undone, «Annulla 1 modifica». */
async function undoFirst() {
  selectButton()?.click();
  checks()[0]?.click();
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
    ).toBe(
      'Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, dalla più recente.',
    );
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

  it('has one «Seleziona» beside the title, no «Annulla» on each row (17 Dec 2026)', () => {
    render([op({ id: 'a', undoable: true }), op({ id: 'b' }), op({ id: 'c', undoable: true })]);
    const select = selectButton();
    expect(select?.textContent).toBe('Seleziona');
    expect(select?.closest('.log-head')?.querySelector('h2')).not.toBeNull();
    expect([...outlet.querySelectorAll('li button')]).toEqual([]);
    // The boxes are there only once «Seleziona» is pressed, on the rows that can be undone.
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(false);
    select?.click();
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(true);
    expect(checks()).toHaveLength(2);
    expect(undoChosen().textContent).toBe('Annulla le modifiche');
    expect(undoChosen().disabled).toBe(true);
    checks()[1]?.click();
    expect(undoChosen().textContent).toBe('Annulla 1 modifica');
    checks()[0]?.click();
    expect(undoChosen().textContent).toBe('Annulla 2 modifiche');
    // «Fine» leaves the choice, the boxes emptied.
    const done = outlet.querySelector('.log-done') as HTMLButtonElement;
    expect(done.textContent).toBe('Fine');
    done.click();
    expect(outlet.querySelector('.log-history')?.classList.contains('is-selecting')).toBe(false);
    expect(checks().every((c) => !c.checked)).toBe(true);
    // Nothing to undo: no «Seleziona».
    render([op()]);
    expect(selectButton()).toBeNull();
  });

  it('undoes the chosen ones together, newest first, and stops at the first refusal', async () => {
    const results: UndoAutomaticResult[] = ['undone-change', 'refused-change'];
    const onUndo = vi.fn<(id: string) => Promise<UndoAutomaticResult>>(() =>
      Promise.resolve(results.shift() ?? 'refused'),
    );
    const ops = [
      op({ id: 'new', undoable: true }),
      op({ id: 'mid', undoable: true }),
      op({ id: 'old', undoable: true }),
    ];
    renderNotifications(outlet, { operations: ops, onUndo, toast });
    selectButton()?.click();
    checks()[2]?.click();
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
    selectButton()?.click();
    checks()[0]?.click();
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
    renderNotifications(outlet, { operations: ops, onUndo: failing, toast });
    selectButton()?.click();
    // The keyboard goes on from the first box.
    expect(document.activeElement === checks()[0] || !outlet.isConnected).toBe(true);
    checks()[0]?.click();
    checks()[1]?.click();
    undoChosen().click();
    // Drawn again meanwhile: no second undo at the same time.
    renderNotifications(outlet, { operations: ops, onUndo: failing, toast });
    expect(selectButton()?.disabled).toBe(true);
    await flush();
    expect(toast).toHaveBeenLastCalledWith(
      'Annullato in parte. Non è stato possibile annullare. Riprova tra poco.',
    );
    expect(selectButton()?.disabled).toBe(false);
  });

  it('keeps the box of a row held by a closed period from being ticked', () => {
    render([
      op({
        undoable: true,
        locked: { apartmentId: 'ap-1', apartmentName: 'Uno', label: '2025-2026' },
      }),
    ]);
    selectButton()?.click();
    const [box] = checks();
    expect(box?.getAttribute('aria-disabled')).toBe('true');
    box?.click();
    expect(box?.checked).toBe(false);
    expect(undoChosen().disabled).toBe(true);
  });

  it('says when there is nothing yet', () => {
    render([]);
    expect(outlet.textContent).toContain('Ancora nessuna modifica.');
  });

  it('undoes a bill registered by itself and confirms with a message', async () => {
    const onUndo = render([op({ automatic: true, undoable: true })]);
    selectButton()?.click();
    expect(checks()[0]?.getAttribute('aria-label')).toMatch(/^Scegli: Registrata bolletta/);
    checks()[0]?.click();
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
      selectButton()?.click();
      expect(checks()[0]?.getAttribute('aria-label')).toBe('Scegli: Chiusura');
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
