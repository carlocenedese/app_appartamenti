import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rentParts } from '@bollette/core';
import type { RentMonth, YearMonth } from '@bollette/core';
import { renderMovements } from '../src/movements';
import type { MovementsInput } from '../src/movements';
import type { MovementRow, SetAsideRow } from '../src/movements-data';
import movementsCss from '../src/movements.css?raw';

/** The cell «Proposta di Robin» of row `n`: what is in sight, and the reason in its tip (R543). */
const proposalCell = (n = 0): HTMLElement =>
  document.querySelectorAll('tbody tr')[n]?.querySelectorAll('td')[4] ?? document.body;
const seen = (n = 0): string | null | undefined =>
  proposalCell(n).querySelector('.list-detail')?.textContent;
const why = (n = 0): string =>
  [...proposalCell(n).querySelectorAll('[role=tooltip] .legend-paragraph')]
    .map((p) => p.textContent)
    .join('\n');

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const income: MovementRow = {
  transactionId: 'tx-1',
  apartmentId: 'a1',
  apartmentName: 'Appartamento Uno',
  date: '2026-11-05' as MovementRow['date'],
  amount: 96000 as MovementRow['amount'],
  description: 'Bonifico «affitto»',
  counterparty: 'M. Rossi',
  proposal: {
    kind: 'income',
    id: 'p-1',
    reason: 'new-payer',
    tenants: [{ id: 't-1', name: 'Giulia R.' }],
    newPayer: true,
    noGuess: false,
  },
};
const debit: MovementRow = {
  transactionId: 'tx-2',
  apartmentId: 'a1',
  apartmentName: 'Appartamento Uno',
  date: '2026-11-12' as MovementRow['date'],
  amount: -2990 as MovementRow['amount'],
  description: 'Addebito diretto',
  proposal: {
    kind: 'match',
    itemType: 'bill',
    itemId: 'b-1',
    reason: 'amount-differs',
    what: 'Bolletta Fibra · ottobre 2026',
    expected: 2790 as MovementRow['amount'],
  },
};
const giro: MovementRow = {
  transactionId: 'tx-3',
  apartmentId: 'a2',
  apartmentName: 'Appartamento Due',
  date: '2026-11-18' as MovementRow['date'],
  amount: -36200 as MovementRow['amount'],
  description: 'GIROCONTO',
  proposal: {
    kind: 'transfer',
    id: 'p-giro-tx-3',
    reason: 'new-pair',
    from: 'Appartamento Due · Conto',
    to: 'Appartamento Uno · Conto',
    legs: [{ id: 'tx-4', date: '2026-11-19' as MovementRow['date'], description: 'GIROCONTO' }],
    sameFlat: false,
    manual: [],
  },
};
const expense: MovementRow = {
  transactionId: 'tx-6',
  apartmentId: 'a1',
  apartmentName: 'Appartamento Uno',
  date: '2026-11-13' as MovementRow['date'],
  amount: -12000 as MovementRow['amount'],
  description: 'BONIFICO',
  counterparty: 'Termoidraulica Alfa',
  proposal: {
    kind: 'outgoing',
    id: 'p-uscita-tx-6',
    f24: false,
    reason: 'new-counterparty',
    apartments: [
      { id: 'a2', name: 'Appartamento Due' },
      { id: 'a1', name: 'Appartamento Uno' },
    ],
    canRemember: true,
    toTenant: false,
    tenants: [],
  },
};
const expenseWith = (over: Record<string, unknown>): MovementRow =>
  ({ ...expense, proposal: { ...expense.proposal, ...over } }) as MovementRow;
/** The same transfer with other facts of its proposal. */
const giroWith = (over: Record<string, unknown>): MovementRow =>
  ({ ...giro, proposal: { ...giro.proposal, ...over } }) as MovementRow;
const months: RentMonth[] = ['2026-10', '2026-11', '2026-12', '2027-01'].map((month, i) => ({
  month: month as YearMonth,
  due: 48000 as RentMonth['due'],
  paid: (i === 0 ? 48000 : 0) as RentMonth['paid'],
}));

let outlet: HTMLElement;
let input: MovementsInput & {
  onConfirmMonths: ReturnType<typeof vi.fn>;
  onConfirmBill: ReturnType<typeof vi.fn>;
  onRejectBill: ReturnType<typeof vi.fn>;
  onConfirmTransfer: ReturnType<typeof vi.fn>;
  onConfirmExpense: ReturnType<typeof vi.fn>;
  onConfirmTenant: ReturnType<typeof vi.fn>;
  onExclude: ReturnType<typeof vi.fn>;
  onDone: ReturnType<typeof vi.fn<() => void>>;
  toast: ReturnType<typeof vi.fn<(text: string) => void>>;
};
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  input = {
    rows: [income, debit],
    monthsFor: () =>
      Promise.resolve({ months, proposed: ['2026-11' as YearMonth, '2026-12' as YearMonth] }),
    partsOf: (all, chosen, amount) => rentParts(all, chosen, amount),
    onConfirmMonths: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onConfirmBill: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onRejectBill: vi.fn(() => Promise.resolve({ ok: true, text: 'Tolta.', undo: ['op-1'] })),
    onConfirmTransfer: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onConfirmExpense: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onConfirmTenant: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onExclude: vi.fn(() => Promise.resolve([] as string[])),
    toast: vi.fn<(text: string) => void>(),
    onDone: vi.fn<() => void>(),
  };
});
const draw = () => renderMovements(outlet, input);
const button = (name: string) =>
  [...outlet.querySelectorAll('button')].find((b) => b.textContent === name) as HTMLButtonElement;

describe('renderMovements', () => {
  it('says when there is nothing to review', () => {
    input.rows = [];
    draw();
    expect(outlet.textContent).toContain('Nessun movimento da rivedere');
    // Robin sleeps, as in «Documenti» (R573).
    const box = outlet.querySelector('.card.empty-state');
    expect(box?.querySelector('.robin-sleep')?.getAttribute('aria-hidden')).toBe('true');
    expect(box?.querySelector('p')?.textContent).toBe('Nessun movimento da rivedere qui.');
  });

  it('lists the outgoings without their document, with no action, rows or not (plan 80)', () => {
    const missing = [
      {
        transactionId: 'tx-9',
        apartmentName: 'Appartamento Uno',
        date: '2026-11-13' as never,
        amount: -4820 as never,
        description: 'ADDEBITO FORNITORE LUCE',
      },
    ];
    for (const rows of [[], [income, debit]]) {
      input.rows = rows;
      renderMovements(outlet, { ...input, missing });
      const box = outlet.querySelector('[aria-label="Documento mancante"]');
      expect(box?.textContent).toContain('13/11/2026');
      expect(box?.textContent).toContain('- € 48,20');
      expect(box?.textContent).toContain('ADDEBITO FORNITORE LUCE');
      expect(box?.textContent).toContain('Appartamento Uno');
      // Only the «i» of what it means (finding 23).
      expect(box?.querySelectorAll('button:not(.info-button)')).toHaveLength(0);
    }
    renderMovements(outlet, input);
    expect(outlet.querySelector('[aria-label="Documento mancante"]')).toBeNull();
  });

  it('says why a fee of a bill of a closed period is not counted (R515, review N2)', () => {
    const held = [
      {
        transactionId: 'tx-fee',
        apartmentName: 'Appartamento Uno',
        date: '2026-10-26' as never,
        amount: -80 as never,
        description: 'Commissioni E Spese Adue',
      },
    ];
    renderMovements(outlet, { ...input, held });
    const box = outlet.querySelector('[aria-label="Commissioni di periodi chiusi"]');
    expect(box?.textContent).toContain(
      'Commissione di una bolletta di un periodo chiuso: non contata.',
    );
    expect(box?.textContent).toContain('26/10/2026 · Appartamento Uno · - € 0,80');
    expect(box?.querySelectorAll('button:not(.info-button)')).toHaveLength(0);
    renderMovements(outlet, input);
    expect(outlet.querySelector('[aria-label="Commissioni di periodi chiusi"]')).toBeNull();
  });

  it('shows each movement with date, account, amount and Robin’s proposal, one action each', () => {
    draw();
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelector('.date')?.textContent).toBe('05/11/2026');
    expect(rows[0]?.textContent).toContain('Conto Appartamento Uno');
    expect([seen(0), why(0)]).toEqual(['Giulia R.', 'pagante mai visto']);
    // The state is the button of the reason, named by the state; its word is in the legend
    // (choice 19, R603).
    const state = proposalCell(0).querySelector('button.info-button');
    expect(state?.getAttribute('aria-label')).toBe('Da confermare');
    expect(state?.textContent).toBe('');
    expect(proposalCell(0).querySelector('[role=tooltip]')?.id).toBe(
      state?.getAttribute('aria-describedby'),
    );
    expect(proposalCell(1).querySelector('button.info-button')?.getAttribute('aria-label')).toBe(
      'Importo diverso',
    );
    expect(why(1)).toBe('importo diverso');
    expect(rows[1]?.querySelector('.amount')?.textContent).toBe('- € 29,90');
    expect(rows[1]?.querySelector('.amount')?.classList.contains('negative')).toBe(true);
    expect(rows[1]?.textContent).toContain('€ 27,90 (+ € 2,00)');
    // «Importo diverso» has the half disc, the others the triangle (signs.ts).
    expect(rows.map((r) => r.querySelector('.status .sign')?.className)).toEqual([
      'sign sign-todo',
      'sign sign-partial',
    ]);
    // The match row has «Abbina» in sight and «Non è questa bolletta» in «⋯» (#39).
    expect(rows.map((r) => r.querySelectorAll('td.action .row-action').length)).toEqual([1, 1]);
    expect(rows.map((r) => r.querySelectorAll('td.more [role=menuitem]').length)).toEqual([0, 1]);
  });

  it('names up to two tenants, past two says to choose and names them in the tip (R543)', () => {
    const many = (names: string[]): MovementRow => ({
      ...income,
      proposal: {
        ...income.proposal,
        tenants: names.map((name, i) => ({ id: `t-${String(i)}`, name })),
      } as MovementRow['proposal'],
    });
    input.rows = [many(['A', 'B'])];
    draw();
    expect([seen(), why()]).toEqual(['A o B', 'pagante mai visto']);
    input.rows = [many(['A', 'B', 'C'])];
    draw();
    expect([seen(), why()]).toEqual(['Inquilino da scegliere', 'A o B o C\npagante mai visto']);
    // The note on the bank's categories is in the «i» of the page, not under the table.
    expect(outlet.textContent).not.toContain('Robin ignora');
  });

  it('says before matching that the class given by hand goes away', () => {
    const at = (over: Record<string, unknown>) => {
      input.rows = [{ ...debit, proposal: { ...debit.proposal, ...over } } as MovementRow];
      draw();
      return outlet.textContent;
    };
    const says = 'abbinando, la classificazione data a mano viene tolta';
    expect(at({ replacesClass: true })).toContain(says);
    expect(at({})).not.toContain(says);
  });

  it('matches a debit to its bill', async () => {
    draw();
    button('Abbina').click();
    await flush();
    expect(input.onConfirmBill).toHaveBeenCalledWith(debit);
    expect(input.toast).toHaveBeenCalledWith(
      'Abbinato a Bolletta Fibra · ottobre 2026. Si annulla da Cronologia.',
    );
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('sets a proposed bill aside with «Non è questa bolletta» (#39)', async () => {
    draw();
    const set = button('Non è questa bolletta');
    // In the «⋯» of the row, named by the movement.
    expect(set.closest('[role=menu]')?.getAttribute('aria-label')).toBe(
      'Azioni: 12/11/2026 · - € 29,90 · conto di Appartamento Uno',
    );
    expect(set.getAttribute('role')).toBe('menuitem');
    set.click();
    await flush();
    expect(input.onRejectBill).toHaveBeenCalledWith(debit);
    expect(input.toast).toHaveBeenCalledWith('Tolta.', ['op-1']);
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('keeps the row and says why when the bill could not be set aside', async () => {
    input.onRejectBill.mockResolvedValueOnce({ ok: false, text: 'La proposta non c’è più.' });
    draw();
    button('Non è questa bolletta').click();
    await flush();
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe('La proposta non c’è più.');
    expect(input.onDone).not.toHaveBeenCalled();
  });

  it('offers it on every match row, a classified one too, and on no other', () => {
    const matchRow = (reason: string): MovementRow =>
      ({ ...debit, proposal: { ...debit.proposal, reason } }) as MovementRow;
    input.rows = [matchRow('classified'), matchRow('has-dependents'), income];
    draw();
    expect(
      [...outlet.querySelectorAll('button')].filter(
        (b) => b.textContent === 'Non è questa bolletta',
      ),
    ).toHaveLength(2);
  });

  it('proposes the months from the oldest, shows the effect and confirms with the payer', async () => {
    draw();
    button('Scegli i mesi').click();
    await flush();
    expect(outlet.querySelector('.effect h2')?.textContent).toBe('Effetto della conferma');
    const chips = [...outlet.querySelectorAll<HTMLButtonElement>('.chip-toggle')];
    expect(chips.map((c) => [c.textContent, c.disabled, c.getAttribute('aria-pressed')])).toEqual([
      ['ottobre 2026 · già pagato', true, 'false'],
      ['novembre 2026', false, 'true'],
      ['dicembre 2026', false, 'true'],
      ['gennaio 2027', false, 'false'],
    ]);
    expect(outlet.querySelector('.effect .list-title')?.textContent).toBe(
      '€ 960,00 = 2 mesi di affitto e forfait di Giulia R.',
    );
    button('Conferma la proposta').click();
    await flush();
    expect(input.onConfirmMonths).toHaveBeenCalledWith(income, {
      tenantId: 't-1',
      chosen: ['2026-11', '2026-12'],
      rememberPayer: true,
    });
    expect(input.toast).toHaveBeenCalledWith('Bonifico registrato per Giulia R.');
  });

  it('proposes no one for a payer tied to no tenant, and does not remember it unasked (R490)', async () => {
    const blind: MovementRow = {
      ...income,
      proposal: { ...income.proposal, noGuess: true } as MovementRow['proposal'],
    };
    input.rows = [blind];
    const monthsFor = vi.fn(input.monthsFor);
    input.monthsFor = monthsFor;
    draw();
    expect([seen(), why()]).toEqual(['Inquilino da scegliere', 'pagante mai visto']);
    button('Scegli i mesi').click();
    await flush();
    expect(monthsFor).not.toHaveBeenCalled();
    expect(button('Conferma la proposta')).toBeUndefined();
    const select = outlet.querySelector<HTMLSelectElement>('.effect select');
    expect(select?.value).toBe('');
    expect(select?.getAttribute('aria-describedby')).toBe(
      'pagante-da-scegliere mesi-inquilino-errore',
    );
    // Short in sight, the reason behind its «i» (R592).
    expect(outlet.querySelector('.effect .list-detail')?.textContent).toBe(
      'Robin non sa chi ha pagato.',
    );
    expect(outlet.querySelector('#pagante-da-scegliere')?.textContent).toBe(
      'Né il nome né l’importo portano a un inquilino. Scegli chi è; se non è nella lista, aggiungilo prima nell’appartamento.',
    );
    expect([...(select?.options ?? [])].map((o) => o.textContent)).toEqual([
      'Scegli l’inquilino',
      'Giulia R.',
    ]);
    if (select === null) throw new Error('no select');
    select.focus();
    select.value = 't-1';
    select.dispatchEvent(new Event('change'));
    await flush();
    expect(monthsFor).toHaveBeenCalledWith(blind, 't-1');
    // The keyboard stays on the list of tenants.
    expect(document.activeElement).toBe(outlet.querySelector('.effect select'));
    expect(outlet.querySelector<HTMLInputElement>('#ricorda-pagante')?.checked).toBe(false);
    // A short label, what it means behind its «i» (R592).
    expect(outlet.querySelector('label[for=ricorda-pagante]')?.textContent).toBe(
      'Ricorda questo pagante per Giulia R.',
    );
    expect(outlet.querySelector('#ricorda-pagante')?.getAttribute('aria-describedby')).toBe(
      'ricorda-pagante-aiuto',
    );
    expect(outlet.querySelector('#ricorda-pagante-aiuto')?.textContent).toBe(
      'I prossimi bonifici uguali si registrano da soli, con Annulla.',
    );
    button('Conferma la proposta').click();
    await flush();
    expect(input.onConfirmMonths).toHaveBeenCalledWith(blind, {
      tenantId: 't-1',
      chosen: ['2026-11', '2026-12'],
      rememberPayer: false,
    });
  });

  it('closes the choice of the tenant with Annulla, back on the button that opened it', async () => {
    input.rows = [
      { ...income, proposal: { ...income.proposal, noGuess: true } as MovementRow['proposal'] },
    ];
    draw();
    const opener = button('Scegli i mesi');
    opener.click();
    await flush();
    button('Annulla').click();
    expect(outlet.querySelector('.effect')?.childElementCount ?? 0).toBe(0);
    expect(document.activeElement).toBe(opener);
  });

  it('does not confirm while the months chosen do not take the whole transfer', async () => {
    draw();
    button('Scegli i mesi').click();
    await flush();
    const dec = [
      ...outlet.querySelectorAll<HTMLButtonElement>('.chip-toggle'),
    ][2] as HTMLButtonElement;
    dec.click();
    expect(outlet.querySelector('.effect .list-title')?.textContent).toBe(
      '€ 960,00 = 1 mese di affitto e forfait di Giulia R.; restano € 480,00: scegli un altro mese.',
    );
    expect(button('Conferma la proposta').disabled).toBe(true);
  });

  it('says when a chosen month takes nothing, and when no month is chosen', async () => {
    draw();
    button('Scegli i mesi').click();
    await flush();
    const chips = () => [...outlet.querySelectorAll<HTMLButtonElement>('.chip-toggle')];
    chips()[3]?.click();
    expect(outlet.querySelector('.effect .list-title')?.textContent).toBe(
      '€ 960,00 = 2 mesi di affitto e forfait di Giulia R.; gennaio 2027 resta senza importo: toglilo.',
    );
    expect(button('Conferma la proposta').disabled).toBe(true);
    for (const i of [1, 2, 3]) chips()[i]?.click();
    expect(outlet.querySelector('.effect .list-title')?.textContent).toBe(
      'Scegli almeno un mese per € 960,00.',
    );
    expect(button('Conferma la proposta').disabled).toBe(true);
  });

  it('excludes the selected movements with the reason chosen', async () => {
    // R518 (answer 26): the operations written go with the message, for its «Annulla».
    input.onExclude.mockImplementationOnce((_ids: string[], _r: string, wrote: string[]) => {
      wrote.push('op-escluso');
      return Promise.resolve([]);
    });
    draw();
    expect(button('Escludi con motivo').disabled).toBe(true);
    const box = outlet.querySelector<HTMLInputElement>(
      'tbody input[type="checkbox"]',
    ) as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(outlet.querySelector('.selection-count')?.textContent).toBe('1 movimento selezionato');
    (outlet.querySelector('.selection-bar select') as HTMLSelectElement).value = 'privato';
    button('Escludi con motivo').click();
    await flush();
    expect(input.onExclude).toHaveBeenCalledWith(['tx-1'], 'privato', ['op-escluso']);
    expect(input.toast).toHaveBeenCalledWith('Movimento escluso.', ['op-escluso']);
  });

  it('says in the page when nothing could be excluded, and keeps the selection', async () => {
    input.onExclude.mockResolvedValueOnce(['tx-1']);
    draw();
    const box = outlet.querySelector<HTMLInputElement>(
      'tbody input[type="checkbox"]',
    ) as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    button('Escludi con motivo').click();
    await flush();
    expect(input.toast).not.toHaveBeenCalled();
    expect(input.onDone).not.toHaveBeenCalled();
    // Round 1 of R606: said in the bar, beside the button that failed, not above a long table.
    expect(outlet.querySelector('.movements-selection [role="alert"]')?.textContent).toMatch(
      /^Un movimento non si può escludere/,
    );
    expect(box.checked).toBe(true);
    expect(button('Escludi con motivo').disabled).toBe(false);
    expect(document.activeElement).toBe(button('Escludi con motivo'));
  });

  it('moves the panel under the row of the movement opened next', async () => {
    input.rows = [income, debit, { ...income, transactionId: 'tx-9' }];
    draw();
    const [first, second] = [...outlet.querySelectorAll<HTMLButtonElement>('button')].filter(
      (b) => b.textContent === 'Scegli i mesi',
    );
    first?.click();
    await flush();
    second?.click();
    await flush();
    const panel = outlet.querySelectorAll('.effect-row');
    expect(panel).toHaveLength(1);
    expect(second?.closest('tr')?.nextElementSibling).toBe(panel[0]);
    expect(panel[0]?.querySelector('td')?.colSpan).toBe(7);
  });

  it('names the transfer of the panel, marks its row and closes with Annulla or Escape', async () => {
    draw();
    const opener = button('Scegli i mesi');
    opener.click();
    await flush();
    const effect = outlet.querySelector('.effect') as HTMLElement;
    expect(effect.textContent).toMatch(/Bonifico del \d\d\/\d\d\/\d{4} di € /);
    // How the months are proposed is behind the «i» of the title (R592).
    expect(effect.querySelector('#mesi-info')?.textContent).toBe(
      'Robin propone i mesi scoperti, dal più vecchio. Puoi cambiarli prima di confermare.',
    );
    expect(effect.querySelector('.list-detail')).toBeNull();
    expect(opener.closest('tr')?.getAttribute('aria-current')).toBe('true');
    // Right under its row, not under the whole table.
    expect(opener.closest('tr')?.nextElementSibling?.querySelector('.effect')).toBe(effect);
    button('Annulla').click();
    expect(effect.childElementCount).toBe(0);
    expect(opener.closest('tr')?.hasAttribute('aria-current')).toBe(false);
    expect(document.activeElement).toBe(opener);
    opener.click();
    await flush();
    effect.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(effect.childElementCount).toBe(0);
    // Closed while the months are read: it does not come back.
    opener.click();
    effect.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    expect(effect.childElementCount).toBe(0);
    // A second click on the same transfer keeps what was chosen.
    opener.click();
    await flush();
    const chip = effect.querySelector<HTMLButtonElement>('.chip-toggle:not([disabled])');
    const pressed = chip?.getAttribute('aria-pressed');
    chip?.click();
    opener.click();
    await flush();
    expect(
      effect.querySelector('.chip-toggle:not([disabled])')?.getAttribute('aria-pressed'),
    ).not.toBe(pressed);
  });

  it('reads an exclusion against what was sent, whatever is unticked meanwhile', async () => {
    draw();
    const box = outlet.querySelector<HTMLInputElement>(
      'tbody input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(box.closest('label')?.className).toBe('check-target');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    button('Escludi con motivo').click();
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(button('Escludi con motivo').disabled).toBe(true);
    await flush();
    expect(input.toast).toHaveBeenCalledWith('Movimento escluso.');
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('says why a confirmation was refused, and keeps the focus', async () => {
    input.onConfirmBill.mockResolvedValueOnce({ status: 'refused', reason: 'transaction-used' });
    draw();
    button('Abbina').focus();
    button('Abbina').click();
    await flush();
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe(
      'Il movimento è già usato altrove: ricarica la pagina.',
    );
    expect(document.activeElement).toBe(button('Abbina'));
    expect(input.onDone).not.toHaveBeenCalled();
  });

  it('reads the months again when they no longer take the whole transfer', async () => {
    input.onConfirmMonths.mockResolvedValueOnce({ status: 'refused', reason: 'leftover' });
    const monthsFor = vi.fn(input.monthsFor);
    input.monthsFor = monthsFor;
    draw();
    button('Scegli i mesi').click();
    await flush();
    const remember = () => outlet.querySelector('#ricorda-pagante') as HTMLInputElement;
    remember().checked = false;
    remember().dispatchEvent(new Event('change'));
    button('Conferma la proposta').click();
    await flush();
    // Beside the button, inside the panel.
    expect(outlet.querySelector('.effect [role="alert"]')?.textContent).toBe(
      'Un mese è stato pagato nel frattempo: Robin ha riletto i mesi, controlla la proposta.',
    );
    expect(monthsFor).toHaveBeenCalledTimes(2);
    // The payer the person declined stays declined.
    expect(remember().checked).toBe(false);
    expect(input.onDone).not.toHaveBeenCalled();
  });
});

describe('the months panel drawn again (R592 review)', () => {
  it('another tenant chosen while the months are written: the new «Annulla» is held too (review M4)', async () => {
    const two = {
      ...income,
      proposal: {
        ...(income.proposal as Extract<MovementRow['proposal'], { kind: 'income' }>),
        tenants: [
          { id: 't-1', name: 'Giulia R.' },
          { id: 't-2', name: 'Marco T.' },
        ],
      },
    };
    input.rows = [two];
    input.onConfirmMonths.mockReturnValueOnce(new Promise(() => undefined));
    draw();
    button('Scegli i mesi').click();
    await flush();
    (outlet.querySelector('.effect form') as HTMLFormElement).requestSubmit();
    const select = outlet.querySelector('.effect select') as HTMLSelectElement;
    select.value = 't-2';
    select.dispatchEvent(new Event('change'));
    await flush();
    expect(input.onConfirmMonths).toHaveBeenCalledTimes(1);
    const cancel = [
      ...outlet.querySelectorAll<HTMLButtonElement>('.effect .review-actions .btn-secondary'),
    ];
    expect(cancel.length).toBeGreaterThan(0);
    expect(cancel.every((b) => b.disabled)).toBe(true);
    // No second write for the other tenant while the first is out.
    expect(button('Conferma la proposta').disabled).toBe(true);
  });

  it('another tenant redraws the panel under its «i» title', async () => {
    const two = {
      ...income,
      proposal: {
        ...(income.proposal as Extract<MovementRow['proposal'], { kind: 'income' }>),
        tenants: [
          { id: 't-1', name: 'Giulia R.' },
          { id: 't-2', name: 'Marco T.' },
        ],
      },
    };
    input.rows = [two];
    draw();
    button('Scegli i mesi').click();
    await flush();
    const summary = () => outlet.querySelector('.effect .list-title')?.textContent ?? '';
    expect(summary()).toContain('Giulia R.');
    const select = outlet.querySelector('.effect select') as HTMLSelectElement;
    select.value = 't-2';
    select.dispatchEvent(new Event('change'));
    await flush();
    expect(summary()).toContain('Marco T.');
    expect(outlet.querySelectorAll('.effect h2')).toHaveLength(1);
  });
});

describe('a transfer between two accounts to confirm (plan 47)', () => {
  const effect = () => outlet.querySelector('.effect') as HTMLElement;
  const field = (id: string) => {
    const node = outlet.querySelector<HTMLSelectElement | HTMLInputElement>(`#${id}`);
    if (node === null) throw new Error(`no ${id}`);
    return node;
  };
  const choose = (id: string, value: string) => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('change'));
  };
  const open = (row: MovementRow = giro) => {
    input.rows = [income, row];
    draw();
    button('Conferma').click();
  };

  it('is a row with the two accounts, the reason and one action', () => {
    input.rows = [giro];
    draw();
    expect([seen(), why()]).toEqual([
      'Giroconto da Appartamento Due · Conto a Appartamento Uno · Conto',
      'nessuno scopo ricordato tra questi due conti in questo verso',
    ]);
    expect(button('Conferma').getAttribute('aria-label')).toBe(
      'Conferma il giroconto del 18/11/2026 di - € 362,00',
    );
    for (const [reason, words] of [
      ['several-legs', 'più movimenti possono formare questo giroconto'],
      ['purpose-conflict', 'tra questi conti ci sono giroconti con scopi diversi'],
    ] as const) {
      input.rows = [giroWith({ reason })];
      draw();
      expect(why()).toBe(words);
    }
  });

  it('asks for the purpose, says what each one does, and sends the choice', async () => {
    open();
    expect(effect().querySelector('h2')?.textContent).toBe('Conferma il giroconto');
    expect(document.activeElement).toBe(effect().querySelector('h2'));
    expect(effect().textContent).toContain(
      '18/11/2026 · - € 362,00 · da Appartamento Due · Conto a Appartamento Uno · Conto',
    );
    // What each purpose does is behind the «i» of «Scopo» (R592).
    expect(effect().querySelector('#giro-scopo-info')?.textContent).toBe(
      '«Restituzione tra conti»: conta in «Saldo tra conti» come restituzione dal primo conto al secondo. «Mutuo»: non tocca il saldo tra conti. «Altro»: non tocca il saldo tra conti.',
    );
    expect(field('giro-scopo').getAttribute('aria-describedby')).toBe(
      'giro-scopo-effetto giro-scopo-info giro-scopo-errore',
    );
    expect(button('Conferma').closest('tr')?.getAttribute('aria-current')).toBe('true');
    // No purpose is Robin's to choose; the button stays on (choice 10, R603).
    expect([field('giro-scopo').value, button('Conferma il giroconto').disabled]).toEqual([
      '',
      false,
    ]);
    expect(effect().querySelector('label[for=giro-scopo]')?.textContent).toBe('Scopo *');
    expect(effect().textContent).toContain('* Campo obbligatorio');
    expect(effect().textContent).toContain(
      'Va insieme al movimento del 19/11/2026 sull’altro conto.',
    );
    choose('giro-scopo', 'altro');
    // Only what touches the balance is said in sight.
    expect(effect().querySelector('#giro-scopo-effetto')?.textContent).toBe('');
    choose('giro-scopo', 'saldo');
    expect(effect().querySelector('#giro-scopo-effetto')?.textContent).toBe(
      'Conta in «Saldo tra conti» come restituzione dal primo conto al secondo.',
    );
    // Remembered unless the person says «only this once», as on the command line.
    expect((field('giro-ricorda') as HTMLInputElement).checked).toBe(true);
    expect(effect().querySelector('label[for=giro-ricorda]')?.textContent).toBe(
      'Ricorda questi due conti',
    );
    expect(field('giro-ricorda').getAttribute('aria-describedby')).toBe('giro-ricorda-aiuto');
    expect(effect().querySelector('#giro-ricorda-aiuto')?.textContent).toBe(
      'Finché in questo verso hanno un solo scopo, gli altri giroconti tra loro (quelli già in elenco, alla prossima apertura di Robin, e i prossimi) si registrano da soli con quello; se poi cambi lo scopo di uno di loro da Cronologia, i prossimi prendono quello nuovo.',
    );
    button('Conferma il giroconto').click();
    await flush();
    expect(input.onConfirmTransfer).toHaveBeenCalledExactlyOnceWith(giro, {
      purpose: 'saldo',
      rememberPair: true,
    });
    expect(input.toast).toHaveBeenCalledExactlyOnceWith(
      'Giroconto confermato. Si annulla da Cronologia.',
    );
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('with several movements on the other account it asks which', async () => {
    open(
      giroWith({
        reason: 'several-legs',
        purpose: 'mutuo',
        legs: [
          { id: 'tx-4', date: '2026-11-18', description: 'GIROCONTO A' },
          { id: 'tx-5', date: '2026-11-19', description: 'GIROCONTO B' },
        ],
      }),
    );
    // The purpose the pair already has is there; the movement is the person's to say.
    expect([field('giro-scopo').value, button('Conferma il giroconto').disabled]).toEqual([
      'mutuo',
      false,
    ]);
    expect([...field('giro-gamba').querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Scegli il movimento',
      '18/11/2026 · GIROCONTO A',
      '19/11/2026 · GIROCONTO B',
    ]);
    expect(effect().querySelector('#giro-gamba-aiuto')?.textContent).toBe(
      'Se nessuno è l’altro movimento, sistema prima quei movimenti nelle loro righe: poi qui non saranno più proposti.',
    );
    expect(field('giro-gamba').getAttribute('aria-describedby')).toBe(
      'giro-gamba-aiuto giro-gamba-errore',
    );
    expect(
      effect().querySelector('[aria-describedby=giro-gamba-aiuto].info-button'),
    ).not.toBeNull();
    choose('giro-gamba', 'tx-5');
    (field('giro-ricorda') as HTMLInputElement).click();
    button('Conferma il giroconto').click();
    await flush();
    expect(input.onConfirmTransfer.mock.calls[0]?.[1]).toEqual({
      purpose: 'mutuo',
      otherLegId: 'tx-5',
      rememberPair: false,
    });
  });

  it('asks whether a late movement completes a transfer or is another one (plan 67)', async () => {
    open(
      giroWith({
        reason: 'late-leg',
        purpose: 'saldo',
        legs: [],
        completes: { id: 'tr-1', date: '2026-10-01' },
      }),
    );
    expect(button('Conferma il giroconto').disabled).toBe(false);
    expect([...field('giro-tardivo').querySelectorAll('option')].map((o) => o.textContent)).toEqual(
      ['Scegli', 'È l’altro movimento del giroconto del 01/10/2026', 'È un altro giroconto'],
    );
    expect(effect().querySelector('#giro-tardivo-aiuto')?.textContent).toBe(
      'Tra questi due conti c’è un giroconto dello stesso importo a cui manca l’altro movimento. Se è quello, lo stesso denaro si conta una volta sola, con lo scopo scelto qui.',
    );
    expect(field('giro-tardivo').getAttribute('aria-describedby')).toBe(
      'giro-tardivo-aiuto giro-tardivo-errore',
    );
    choose('giro-tardivo', 'nuovo');
    button('Conferma il giroconto').click();
    await flush();
    expect(input.onConfirmTransfer.mock.calls[0]?.[1]).toEqual({
      purpose: 'saldo',
      rememberPair: true,
      asNew: true,
    });
  });

  it('says when the other movement is not in a statement yet, and warns of a repayment by hand', () => {
    open(giroWith({ legs: [], manual: ['2026-11-17', '2026-11-20'] }));
    expect(effect().querySelector('.list-detail')?.textContent).toBe(
      'Robin non trova l’altro movimento negli estratti.',
    );
    expect(effect().querySelector('#giro-altro-info')?.textContent).toBe(
      'Se l’altro estratto lo riporta come giroconto da questo conto, con lo stesso importo e una data entro 5 giorni da questo movimento, si collega da solo.',
    );
    expect(effect().querySelector('.giro-warning')?.textContent).toBe(
      'Attenzione: tra questi due conti ci sono già 2 restituzioni registrate a mano dello stesso importo (17/11/2026 e 20/11/2026). Se una è questo stesso giroconto, annullala da Cronologia prima di confermarlo come restituzione, oppure confermalo come «Altro» senza «Ricorda questi due conti»: altrimenti conterebbe due volte.',
    );
    // Heard on the way to the button too.
    expect(button('Conferma il giroconto').getAttribute('aria-describedby')).toBe('giro-avviso');
    open(giroWith({ manual: ['2026-11-17'] }));
    expect(effect().querySelector('.giro-warning')?.textContent).toContain(
      'c’è già una restituzione registrata a mano dello stesso importo (17/11/2026). Se è questo',
    );
    open();
    expect(effect().querySelector('.giro-warning')).toBeNull();
  });

  it('says why a confirmation was refused, and lets the person try again', async () => {
    input.onConfirmTransfer
      .mockResolvedValueOnce({ status: 'refused', reason: 'unknown-proposal' })
      .mockResolvedValueOnce({ status: 'refused', reason: 'leg-not-allowed' })
      .mockRejectedValueOnce(new Error('disk'));
    open();
    choose('giro-scopo', 'saldo');
    const confirm = button('Conferma il giroconto');
    const said = () => effect().querySelector('.banner-error')?.textContent;
    confirm.click();
    await flush();
    expect(said()).toBe('La proposta non c’è più: ricarica la pagina.');
    expect([confirm.disabled, document.activeElement, input.onDone.mock.calls.length]).toEqual([
      false,
      confirm,
      0,
    ]);
    confirm.click();
    await flush();
    expect(said()).toBe(
      'Quel movimento non può più essere l’altra parte di questo giroconto: ricarica la pagina.',
    );
    confirm.click();
    await flush();
    expect(said()).toBe('Non è stato possibile confermare. Riprova tra poco.');
  });

  it('is not sent twice while it is on its way, nor changed meanwhile', async () => {
    let answer: (result: { status: 'done' }) => void = () => undefined;
    input.onConfirmTransfer.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    open();
    choose('giro-scopo', 'saldo');
    const confirm = button('Conferma il giroconto');
    confirm.click();
    // What is on its way is what the panel shows: nothing can be changed, nor sent again.
    expect([confirm.disabled, field('giro-scopo').disabled]).toEqual([true, true]);
    confirm.click();
    expect(input.onConfirmTransfer).toHaveBeenCalledOnce();
    answer({ status: 'done' });
    await flush();
    expect(input.toast).toHaveBeenCalledExactlyOnceWith(
      'Giroconto confermato. Si annulla da Cronologia.',
    );
  });

  it('between two accounts of one apartment no purpose counts in the balance', () => {
    open(giroWith({ sameFlat: true }));
    choose('giro-scopo', 'saldo');
    expect(effect().querySelector('#giro-scopo-effetto')?.textContent).toBe('');
    expect(effect().querySelector('#giro-scopo-info')?.textContent).toBe(
      'Non tocca il saldo tra conti: i due conti sono dello stesso appartamento.',
    );
  });

  it('closes with Annulla or Escape, and a second click keeps what was chosen', () => {
    open();
    const opener = button('Conferma');
    choose('giro-scopo', 'saldo');
    opener.click();
    expect(field('giro-scopo').value).toBe('saldo');
    button('Annulla').click();
    expect(effect().childElementCount).toBe(0);
    expect(opener.closest('tr')?.hasAttribute('aria-current')).toBe(false);
    expect(document.activeElement).toBe(opener);
    opener.click();
    effect().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(effect().childElementCount).toBe(0);
    // The panel of another movement takes its place, and the mark of the row with it.
    opener.click();
    button('Scegli i mesi').click();
    expect(opener.closest('tr')?.hasAttribute('aria-current')).toBe(false);
    expect(effect().querySelector('h2')?.textContent).toBe('Effetto della conferma');
  });
});

describe('an outgoing to classify (plan 48)', () => {
  const effect = () => outlet.querySelector('.effect') as HTMLElement;
  const field = (id: string) => {
    const node = outlet.querySelector<HTMLSelectElement | HTMLInputElement>(`#${id}`);
    if (node === null) throw new Error(`no ${id}`);
    return node;
  };
  const choose = (id: string, value: string) => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('change'));
  };
  const tick = (id: string) => (field(id) as HTMLInputElement).click();
  const does = () => effect().querySelector('#spesa-appartamento-effetto')?.textContent;
  const open = (row: MovementRow = expense) => {
    input.rows = [income, row];
    draw();
    button('Classifica').click();
  };
  const sent = (n = 0) => input.onConfirmExpense.mock.calls[n]?.[1] as unknown;

  it('is a row with its reason and one action', () => {
    input.rows = [expense];
    draw();
    expect([seen(), why()]).toEqual([
      'Uscita',
      'nessuna regola ricordata per questa controparte su questo conto',
    ]);
    expect(button('Classifica').getAttribute('aria-label')).toBe(
      'Classifica il movimento del 13/11/2026 di - € 120,00',
    );
    for (const [over, words] of [
      [{ reason: 'no-counterparty' }, ['Uscita', 'senza controparte']],
      [{ reason: 'rule-conflict' }, ['Uscita', 'regole diverse ricordate per questa controparte']],
      [{ reason: 'undone' }, ['Uscita', 'un collegamento automatico è stato annullato']],
      [{ reason: 'f24', f24: true }, ['F24', 'sempre da confermare']],
    ] as const) {
      input.rows = [expenseWith(over)];
      draw();
      expect([seen(), why()]).toEqual(words);
    }
  });

  it('asks what it is and whose, says what that does to the balance, and sends the choice', async () => {
    open();
    expect(effect().querySelector('h2')?.textContent).toBe('Classifica il movimento');
    expect(effect().textContent).toContain('13/11/2026 · - € 120,00 · conto di Appartamento Uno');
    // The explanations are behind an «i» (R590, user1): data first.
    expect(
      effect()
        .querySelector('[aria-label="Informazioni su Classifica il movimento"]')
        ?.getAttribute('aria-describedby'),
    ).toBe('spesa-info');
    // Short: the rare cases are in the Guida (finding 22).
    expect(effect().querySelector('#spesa-info')?.textContent).toBe(
      'Dice di che cosa è la spesa e di quale appartamento. Non crea costi nel conguaglio e non registra pagamenti agli inquilini.',
    );
    expect(effect().querySelector('p.list-detail')).toBeNull();
    expect([...effect().querySelectorAll('label')].map((l) => l.textContent?.slice(0, 22))).toEqual(
      ['È un F24', 'Tipo *', 'Appartamento *', 'Ricorda questa controp'],
    );
    // No kind is Robin's to choose; the apartment starts on the one of the account.
    expect([
      field('spesa-tipo').value,
      field('spesa-appartamento').value,
      button('Classifica il movimento').disabled,
    ]).toEqual(['', 'a1', false]);
    // Nothing to warn about with the apartment of the account.
    expect(does()).toBe('');
    choose('spesa-appartamento', 'a2');
    expect(does()).toBe(
      'Entra in «Saldo tra conti»: Appartamento Due deve questo importo a Appartamento Uno.',
    );
    choose('spesa-tipo', 'altro');
    expect((field('spesa-ricorda') as HTMLInputElement).checked).toBe(true);
    expect(effect().querySelector('label[for=spesa-ricorda]')?.textContent).toBe(
      'Ricorda questa controparte',
    );
    expect(field('spesa-ricorda').getAttribute('aria-describedby')).toBe('spesa-ricorda-aiuto');
    expect(effect().querySelector('#spesa-ricorda-aiuto')?.textContent).toBe(
      'Le altre uscite uguali su questo conto (quelle già in elenco, alla prossima apertura di Robin, e le prossime) si classificano da sole così, tranne quelle di cui è stata annullata una classificazione automatica.',
    );
    button('Classifica il movimento').click();
    await flush();
    expect(input.onConfirmExpense).toHaveBeenCalledExactlyOnceWith(expense, {
      kind: 'altro',
      apartmentId: 'a2',
      rememberRule: true,
      f24: false,
    });
    expect(input.toast).toHaveBeenCalledExactlyOnceWith(
      'Movimento classificato. Si annulla da Cronologia.',
    );
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('says the counterparty is remembered only when the core saved the rule', async () => {
    input.onConfirmExpense.mockResolvedValueOnce({ status: 'done', remembered: true });
    open();
    choose('spesa-tipo', 'utenze');
    button('Classifica il movimento').click();
    await flush();
    expect(input.toast).toHaveBeenCalledExactlyOnceWith(
      'Movimento classificato e controparte ricordata. Si annulla da Cronologia.',
    );
  });

  it('the kind the core suggests only comes first in the list', () => {
    open(expenseWith({ suggested: 'condominio' }));
    expect([...field('spesa-tipo').querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Scegli il tipo',
      'Condominio',
      'Utenze',
      'Tasse',
      'Mutuo',
      'Altro',
    ]);
    expect(field('spesa-tipo').value).toBe('');
  });

  it('an F24 is always «Tasse», leaves no rule, and says what each apartment means', async () => {
    open(expenseWith({ id: 'p-f24-tx-6', reason: 'f24', f24: true, suggested: 'tasse' }));
    expect([
      (field('spesa-f24') as HTMLInputElement).checked,
      field('spesa-tipo').value,
      field('spesa-tipo').disabled,
      field('spesa-ricorda').closest('.check-row')?.hasAttribute('hidden'),
      button('Classifica il movimento').disabled,
    ]).toEqual([true, 'tasse', true, true, false]);
    expect(does()).toBe(
      'Resta sul conto che l’ha pagato, tra le voci ancora da chiarire di «Saldo tra conti». Se paga l’IMU di più appartamenti andrà diviso tra loro dalla rata dell’IMU: Robin non lo fa ancora.',
    );
    choose('spesa-appartamento', 'a2');
    expect(does()).toBe(
      'Conta per intero in «Saldo tra conti»: Appartamento Due deve questo importo a Appartamento Uno. Poi non si potrà più assegnare a una rata dell’IMU.',
    );
    button('Classifica il movimento').click();
    await flush();
    expect(sent()).toEqual({ kind: 'tasse', apartmentId: 'a2', rememberRule: false, f24: true });
    // The pattern of the bank was wrong: an ordinary outgoing, with the kind the person says.
    open(expenseWith({ id: 'p-f24-tx-6', reason: 'f24', f24: true }));
    tick('spesa-f24');
    // Free again, and empty: «Tasse» was the F24's, not a choice of the person.
    expect([
      field('spesa-tipo').disabled,
      field('spesa-tipo').value,
      button('Classifica il movimento').disabled,
    ]).toEqual([false, '', false]);
    choose('spesa-tipo', 'altro');
    button('Classifica il movimento').click();
    await flush();
    expect(sent(1)).toEqual({ kind: 'altro', apartmentId: 'a1', rememberRule: true, f24: false });
  });

  it('an F24 the bank profile did not tell is said by hand', async () => {
    open();
    // Why the kind goes off and nothing is remembered is said under the box.
    expect(field('spesa-f24').getAttribute('aria-describedby')).toBe('spesa-f24-aiuto');
    expect(effect().querySelector('#spesa-f24-aiuto')?.textContent).toBe(
      'Un F24 è sempre «Tasse» e si conferma ogni volta: non si ricorda. Se paga l’IMU, confermalo per l’appartamento del conto: poi, se l’IMU dell’anno è inserita, lo assegni alla sua rata in «Scadenze e pagamenti».',
    );
    choose('spesa-tipo', 'altro');
    tick('spesa-f24');
    expect([field('spesa-tipo').value, field('spesa-tipo').disabled]).toEqual(['tasse', true]);
    // Taken away: the kind the person had chosen is back.
    tick('spesa-f24');
    expect([field('spesa-tipo').value, field('spesa-tipo').disabled]).toEqual(['altro', false]);
    tick('spesa-f24');
    button('Classifica il movimento').click();
    await flush();
    expect(sent()).toEqual({ kind: 'tasse', apartmentId: 'a1', rememberRule: false, f24: true });
  });

  it('a new payer by IBAN is classified too, as money coming in (R-G19)', async () => {
    const refund = {
      ...expense.proposal,
      id: 'p-chi-tx-7',
    } as Extract<MovementRow['proposal'], { kind: 'outgoing' }>;
    const back: MovementRow = {
      ...income,
      transactionId: 'tx-7',
      amount: 2500 as MovementRow['amount'],
      proposal: {
        ...(income.proposal as Extract<MovementRow['proposal'], { kind: 'income' }>),
        refund,
      },
    };
    input.rows = [back];
    draw();
    // Both ways: a rent, or a supplier giving money back.
    expect(button('Scegli i mesi')).toBeDefined();
    button('Classifica').click();
    expect(effect().textContent).toContain('Dice di che cosa è l’entrata');
    expect(effect().querySelector('#spesa-f24')).toBeNull();
    choose('spesa-tipo', 'utenze');
    choose('spesa-appartamento', 'a2');
    expect(does()).toBe(
      'Entra in «Saldo tra conti»: Appartamento Uno deve questo importo a Appartamento Due.',
    );
    expect(effect().querySelector('#spesa-ricorda-aiuto')?.textContent).toContain(
      'Le altre entrate uguali',
    );
    button('Classifica il movimento').click();
    await flush();
    expect((input.onConfirmExpense.mock.calls[0]?.[0] as MovementRow).proposal).toBe(refund);
    // On at first, as for an outgoing (R517, user1: answer 14); the person can untick it.
    expect((field('spesa-ricorda') as HTMLInputElement).checked).toBe(true);
    expect(sent()).toEqual({ kind: 'utenze', apartmentId: 'a2', rememberRule: true, f24: false });
  });

  it('offers to remember only where the core can, and says what a conflict of rules means', () => {
    open(expenseWith({ canRemember: false, reason: 'no-counterparty' }));
    expect(effect().querySelector('#spesa-ricorda')).toBeNull();
    // A rule is already there (several in conflict, or one cancelled): the new one closes it.
    for (const reason of ['rule-conflict', 'undone']) {
      open(expenseWith({ reason }));
      expect(effect().querySelector('#spesa-ricorda-aiuto')?.textContent).toContain(
        'Se prima era ricordata una regola diversa, finisce il giorno prima di questo movimento e la nuova vale da lì in poi.',
      );
    }
    open();
    expect(effect().querySelector('#spesa-ricorda-aiuto')?.textContent).not.toContain(
      'regola diversa',
    );
  });

  it('when the apartment of the account left the group, the person says whose it is', () => {
    open({ ...expense, apartmentId: 'a9', apartmentName: '' });
    expect(effect().textContent).toContain('conto di un appartamento non più nel gruppo');
    expect([
      field('spesa-appartamento').value,
      field('spesa-appartamento').querySelector('option')?.textContent,
    ]).toEqual(['', 'Scegli l’appartamento']);
    choose('spesa-tipo', 'altro');
    expect([does(), button('Classifica il movimento').disabled]).toEqual(['', false]);
    choose('spesa-appartamento', 'a2');
    // Nobody to name as the one who is owed.
    expect([does(), button('Classifica il movimento').disabled]).toEqual([
      'Entra in «Saldo tra conti».',
      false,
    ]);
  });

  it('warns when the counterparty is the account of a tenant', () => {
    open(expenseWith({ canRemember: false, toTenant: true }));
    expect(effect().querySelector('.giro-warning')?.textContent).toBe(
      'Attenzione: la controparte è un conto da cui paga un inquilino. Se è una restituzione di caparra o di conguaglio, non classificarla qui: Robin non la registra da questo conto.',
    );
    open(
      expenseWith({
        canRemember: false,
        toTenant: true,
        tenants: [{ id: 't1', name: 'Anna V.', months: [], credits: [] }],
      }),
    );
    expect(effect().querySelector('.giro-warning')?.textContent).toContain(
      'scegli «Pagamento a inquilino». Ci trovi solo',
    );
    expect(button('Classifica il movimento').getAttribute('aria-describedby')).toBe('spesa-avviso');
    open();
    expect(effect().querySelector('.giro-warning')).toBeNull();
  });

  it('says why a classification was refused, and is not sent twice while on its way', async () => {
    let answer: (result: { status: 'refused'; reason: string }) => void = () => undefined;
    input.onConfirmExpense
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        }),
      )
      .mockResolvedValueOnce({ status: 'refused', reason: 'unknown-apartment' })
      .mockRejectedValueOnce(new Error('disk'));
    open();
    choose('spesa-tipo', 'altro');
    const confirm = button('Classifica il movimento');
    const said = () => effect().querySelector('.banner-error')?.textContent;
    confirm.click();
    expect([confirm.disabled, field('spesa-tipo').disabled, field('spesa-f24').disabled]).toEqual([
      true,
      true,
      true,
    ]);
    confirm.click();
    expect(input.onConfirmExpense).toHaveBeenCalledOnce();
    answer({ status: 'refused', reason: 'rule-conflict-dates' });
    await flush();
    expect(said()).toBe(
      'Per questa controparte c’è già una regola che comincia da questo giorno o dopo: conferma senza «Ricorda questa controparte».',
    );
    expect([confirm.disabled, field('spesa-tipo').disabled, document.activeElement]).toEqual([
      false,
      false,
      confirm,
    ]);
    confirm.click();
    await flush();
    expect(said()).toBe('Questo appartamento non è più nel gruppo: scegline un altro.');
    confirm.click();
    await flush();
    expect(said()).toBe('Non è stato possibile confermare. Riprova tra poco.');
    expect(input.onDone).not.toHaveBeenCalled();
  });

  it('stays open while the confirmation is written, so a late refusal is said (audit SCREENS-6)', async () => {
    let answer: (result: { status: 'refused'; reason: string }) => void = () => undefined;
    input.onConfirmExpense.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    open();
    choose('spesa-tipo', 'altro');
    button('Classifica il movimento').click();
    const cancel = button('Annulla');
    expect(cancel.disabled).toBe(true);
    cancel.click();
    effect().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(effect().childElementCount).toBeGreaterThan(0);
    answer({ status: 'refused', reason: 'unknown-apartment' });
    await flush();
    expect(effect().querySelector('.banner-error')?.textContent).toBe(
      'Questo appartamento non è più nel gruppo: scegline un altro.',
    );
    // Answered: it can be left again.
    expect(cancel.disabled).toBe(false);
    effect().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(effect().childElementCount).toBe(0);
  });

  it('closes with Annulla or Escape, and takes the place of another panel', () => {
    open();
    const opener = button('Classifica');
    expect(opener.closest('tr')?.getAttribute('aria-current')).toBe('true');
    button('Annulla').click();
    expect(effect().childElementCount).toBe(0);
    expect(document.activeElement).toBe(opener);
    opener.click();
    effect().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(effect().childElementCount).toBe(0);
    opener.click();
    button('Scegli i mesi').click();
    expect(opener.closest('tr')?.hasAttribute('aria-current')).toBe(false);
  });
});

describe('an outgoing paid to a tenant (plan 54)', () => {
  const effect = () => outlet.querySelector('.effect') as HTMLElement;
  const field = (id: string) => {
    const node = outlet.querySelector<HTMLSelectElement>(`#${id}`);
    if (node === null) throw new Error(`no ${id}`);
    return node;
  };
  const choose = (id: string, value: string) => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('change'));
  };
  const tenants = [
    {
      id: 't1',
      name: 'Anna V.',
      months: ['2026-11', '2026-10', '2026-09'],
      credits: [{ month: '2026-10', amount: 4000 }],
    },
    { id: 't2', name: 'Bruno M.', months: ['2026-11'], credits: [] },
    { id: 't3', name: 'Carla N.', months: [], credits: [] },
  ];
  const open = () => {
    input.rows = [expenseWith({ tenants })];
    draw();
    button('Classifica').click();
    toWay('tenant');
  };
  // «Spesa · Pagamento a inquilino» (choice 23, R603).
  const toWay = (value: string) =>
    outlet.querySelector<HTMLInputElement>(`.segmented input[value="${value}"]`)?.click();
  const options = (id: string) => [...field(id).options].map((o) => o.textContent);
  const confirm = () => button('Registra il pagamento');
  const monthShown = () => !(field('pagamento-mese').closest('.field') as HTMLElement).hidden;

  it('is offered only when the apartment has tenants to pay, and leads back to the expense', () => {
    input.rows = [expense];
    draw();
    button('Classifica').click();
    expect(outlet.querySelector('.segmented')).toBeNull();
    input.rows = [expenseWith({ tenants })];
    draw();
    button('Classifica').click();
    // Under the movement line, before «È un F24» and the fields (R590 review).
    // The panel is a form (finding 17): its children are those of the form.
    const children = [...(effect().querySelector('form')?.children ?? [])];
    expect([
      children[0]?.querySelector('h2')?.textContent,
      children[1]?.textContent,
      children[2]?.querySelector('legend')?.textContent,
      children[3]?.querySelector('input')?.id,
    ]).toEqual([
      'Classifica il movimento',
      '13/11/2026 · - € 120,00 · conto di Appartamento Uno',
      'Che cos’è',
      'spesa-f24',
    ]);
    open();
    expect(effect().querySelector('h2')?.textContent).toBe('Pagamento a un inquilino');
    // The keyboard stays on the switch.
    expect(document.activeElement).toBe(effect().querySelector('input[value="tenant"]'));
    // Data in sight, the explanation behind the «i» of the title (R592).
    expect(effect().textContent).toContain('13/11/2026 · - € 120,00 · conto di Appartamento Uno');
    expect(effect().querySelector('#pagamento-info')?.textContent).toBe(
      'Registra tutto il movimento come pagamento a un inquilino di questo appartamento. Non si ricorda: si conferma ogni volta.',
    );
    expect(effect().querySelector('.list-detail')).toBeNull();
    expect(outlet.querySelectorAll('tr.current')).toHaveLength(1);
    toWay('expense');
    expect(effect().querySelector('h2')?.textContent).toBe('Classifica il movimento');
    // Esc closes the second panel too, and the keyboard goes back to the row.
    toWay('tenant');
    effect().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect([effect().textContent, document.activeElement]).toEqual(['', button('Classifica')]);
  });

  it('chooses nobody and nothing, asks the month only where it counts, and sends the choice', async () => {
    open();
    expect([field('pagamento-inquilino').value, field('pagamento-tipo').value]).toEqual(['', '']);
    expect([confirm().disabled, monthShown()]).toEqual([false, false]);
    choose('pagamento-inquilino', 't2');
    // No open credit: no refund of rent to choose.
    expect(options('pagamento-tipo')).toEqual([
      'Scegli che cosa',
      'Caparra restituita',
      'Conguaglio restituito',
      'Caparra e conguaglio insieme',
      'Altro',
    ]);
    choose('pagamento-tipo', 'caparra');
    expect([confirm().disabled, monthShown()]).toEqual([false, false]);
    // What each choice does is behind the «i» of «Che cosa» (R592).
    expect(effect().querySelector('#pagamento-effetto')).toBeNull();
    expect(field('pagamento-tipo').getAttribute('aria-describedby')).toBe(
      'pagamento-tipo-info pagamento-tipo-errore',
    );
    const meaning = effect().querySelector('#pagamento-tipo-info')?.textContent ?? '';
    expect(meaning).toContain(
      '«Caparra restituita»: se il versamento della caparra è registrato, Robin la conta restituita',
    );
    expect(meaning).toContain('«Altro»: resta tra i pagamenti dell’inquilino');
    // One sentence per choice (finding 22), and for a settlement what is still to do by hand when
    // its period is closed: no message says it afterwards (review B 1).
    const paragraphs = [...effect().querySelectorAll('#pagamento-tipo-info .legend-paragraph')].map(
      (p) => p.textContent ?? '',
    );
    expect(paragraphs.map((p) => p.split('. ').length)).toEqual([1, 2, 1, 1, 1]);
    expect(paragraphs[1]).toContain('il saldo va segnato anche in «Conguaglio»');
    choose('pagamento-tipo', 'conguaglio');
    expect([confirm().disabled, monthShown()]).toEqual([false, true]);
    // No month of presence: no settlement to choose.
    choose('pagamento-inquilino', 't3');
    expect([options('pagamento-tipo'), monthShown()]).toEqual([
      ['Scegli che cosa', 'Caparra restituita', 'Altro'],
      false,
    ]);
    choose('pagamento-inquilino', 't2');
    choose('pagamento-tipo', 'conguaglio');
    choose('pagamento-mese', '2026-11');
    choose('pagamento-inquilino', 't1');
    // The month is chosen again for another tenant, and for another kind.
    expect([field('pagamento-tipo').value, field('pagamento-mese').value]).toEqual([
      'conguaglio',
      '',
    ]);
    choose('pagamento-mese', '2026-10');
    choose('pagamento-tipo', 'rimborso');
    expect(field('pagamento-mese').value).toBe('');
    // Only the months with a credit, with how much.
    expect(options('pagamento-mese')).toEqual(['Scegli il mese', 'ottobre 2026 · € 40,00']);
    // On, and pressed it says the month is missing (choice 10).
    confirm().click();
    expect(input.onConfirmTenant).not.toHaveBeenCalled();
    expect(effect().querySelector('#pagamento-mese-errore')?.textContent).toBe(
      'Scegli una voce dell’elenco.',
    );
    choose('pagamento-mese', '2026-10');
    // Above the credit: said, and a note is asked (plan 67).
    expect(effect().querySelector('.giro-warning')?.textContent).toContain('€ 40,00');
    confirm().click();
    expect(input.onConfirmTenant).not.toHaveBeenCalled();
    (field('pagamento-nota') as unknown as HTMLInputElement).value = ' accordo ';
    confirm().click();
    confirm().click();
    expect(input.onConfirmTenant).toHaveBeenCalledExactlyOnceWith(input.rows[0], {
      tenantId: 't1',
      kind: 'rimborso',
      note: 'accordo',
      month: '2026-10',
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(input.toast).toHaveBeenCalledWith(
      'Pagamento all’inquilino registrato. Si annulla da Cronologia.',
    );
    expect(input.onDone).toHaveBeenCalledOnce();
  });

  it('asks a note for a refund above the credit, and two amounts for deposit and settlement', async () => {
    open();
    choose('pagamento-inquilino', 't1');
    choose('pagamento-tipo', 'rimborso');
    expect(effect().querySelector<HTMLElement>('.giro-warning')?.hidden).toBe(true);
    choose('pagamento-tipo', 'insieme');
    choose('pagamento-mese', '2026-10');
    const write = (id: string, text: string) => {
      (field(id) as unknown as HTMLInputElement).value = text;
    };
    const whole = Math.abs(input.rows[0]?.amount ?? 0);
    write('pagamento-caparra', '1,00');
    write('pagamento-conguaglio', '1,00');
    confirm().click();
    expect(input.onConfirmTenant).not.toHaveBeenCalled();
    expect(effect().textContent).toContain('devono fare insieme');
    write('pagamento-conguaglio', ((whole - 100) / 100).toFixed(2).replace('.', ','));
    confirm().click();
    expect(input.onConfirmTenant).toHaveBeenCalledExactlyOnceWith(input.rows[0], {
      tenantId: 't1',
      kind: 'insieme',
      split: { caparra: 100, conguaglio: whole - 100 },
      month: '2026-10',
    });
    await Promise.resolve();
  });

  it('#31: the toast after a deposit return says what was marked and offers Annulla', async () => {
    open();
    choose('pagamento-inquilino', 't2');
    choose('pagamento-tipo', 'caparra');
    input.onConfirmTenant.mockResolvedValueOnce({
      status: 'done',
      undo: ['op-caparra'],
      settlement: { periodLabel: '2025-26', left: { main: 4900, supplementary: 0 } },
    });
    confirm().click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(input.toast).toHaveBeenCalledExactlyOnceWith(
      'Pagamento all’inquilino registrato. Conguaglio 2025-26 segnato in parte con la caparra: restano € 49,00 da segnare in «Conguaglio». Si annulla da Cronologia.',
      ['op-caparra'],
    );
  });

  it('drops a refund of rent when the tenant has no credit, sends no month with a deposit', async () => {
    open();
    choose('pagamento-inquilino', 't1');
    choose('pagamento-tipo', 'rimborso');
    choose('pagamento-inquilino', 't2');
    expect([field('pagamento-tipo').value, confirm().disabled, monthShown()]).toEqual([
      '',
      false,
      false,
    ]);
    input.onConfirmTenant
      .mockResolvedValueOnce({ status: 'refused', reason: 'tenant-not-allowed' })
      .mockRejectedValueOnce(new Error('disk'));
    choose('pagamento-tipo', 'caparra');
    const problem = () => effect().querySelector('.banner-error')?.textContent;
    confirm().click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(input.onConfirmTenant.mock.calls[0]?.[1]).toEqual({ tenantId: 't2', kind: 'caparra' });
    expect(problem()).toBe(
      'Questo inquilino non è ammesso per questo movimento: ricarica la pagina.',
    );
    // What was chosen is still there.
    expect([field('pagamento-inquilino').value, confirm().disabled]).toEqual(['t2', false]);
    confirm().click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(problem()).toBe('Non è stato possibile confermare. Riprova tra poco.');
    expect(input.onDone).not.toHaveBeenCalled();
  });
});

describe('the rows and panels as the rest of the app (UI audit B)', () => {
  const cell = (n: number) => outlet.querySelectorAll('tbody tr')[n]?.querySelector('td.action');
  // «⋯» in a column of its own, as in Scadenze: the links line up (review B 5).
  const moreCell = (n: number) => outlet.querySelectorAll('tbody tr')[n]?.querySelector('td.more');
  const menuItems = (n: number) =>
    [...(moreCell(n)?.querySelectorAll('[role=menuitem]') ?? [])].map((b) => b.textContent);

  it('has a title in the empty state, as «Documenti» (finding 28)', () => {
    input.rows = [];
    draw();
    expect(outlet.querySelector('.empty-state h2')?.textContent).toBe('Niente da rivedere');
  });

  it('shows the missing documents as a short label with the rule behind «i» (finding 23)', () => {
    const missing = [
      {
        transactionId: 'tx-9',
        apartmentName: 'Appartamento Uno',
        date: '2026-11-13' as never,
        amount: -4820 as never,
        description: 'ADDEBITO FORNITORE LUCE',
      },
    ];
    renderMovements(outlet, { ...input, missing });
    const box = outlet.querySelector('[aria-label="Documento mancante"]');
    expect(box?.querySelector('.title-info')?.textContent).toContain('Documento mancante');
    expect(box?.querySelector('[role=tooltip]')?.textContent).toContain('non conta nel conguaglio');
    // The rule is not in sight: only in the tooltip.
    expect(box?.querySelector(':scope > p')).toBeNull();
  });

  it('keeps one action in the cell as a link, the other in «⋯» (findings 2 and 3)', async () => {
    const refund = {
      ...expense.proposal,
      id: 'p-chi-tx-7',
    } as Extract<MovementRow['proposal'], { kind: 'outgoing' }>;
    const back: MovementRow = {
      ...income,
      transactionId: 'tx-7',
      proposal: {
        ...(income.proposal as Extract<MovementRow['proposal'], { kind: 'income' }>),
        refund,
      },
    };
    input.rows = [back, debit, giro, expense];
    draw();
    for (const n of [0, 1, 2, 3]) {
      expect(cell(n)?.querySelectorAll('.row-action')).toHaveLength(1);
      expect(cell(n)?.querySelectorAll('.btn-secondary')).toHaveLength(0);
      expect(cell(n)?.querySelector('.row-menu')).toBeNull();
      expect(moreCell(n)).not.toBeNull();
    }
    expect([0, 1, 2, 3].map((n) => cell(n)?.querySelector('.row-action')?.textContent)).toEqual([
      'Scegli i mesi',
      'Abbina',
      'Conferma',
      'Classifica',
    ]);
    expect([menuItems(0), menuItems(1), menuItems(2), menuItems(3)]).toEqual([
      ['Classifica'],
      ['Non è questa bolletta'],
      [],
      [],
    ]);
    // A refusal gives the keyboard back to «⋯», the item is gone with its list.
    input.onRejectBill.mockResolvedValueOnce({ ok: false, text: 'La proposta non c’è più.' });
    const more = moreCell(1)?.querySelector<HTMLButtonElement>('.row-menu-button');
    more?.click();
    moreCell(1)?.querySelector<HTMLButtonElement>('[role=menuitem]')?.click();
    await flush();
    expect(document.activeElement).toBe(more);
    expect(outlet.querySelector('[role="alert"]')?.textContent).toBe('La proposta non c’è più.');
    // From the menu the panel of «Classifica» opens, and gives the keyboard back to «⋯».
    const moreIncome = moreCell(0)?.querySelector<HTMLButtonElement>('.row-menu-button');
    moreCell(0)?.querySelector<HTMLButtonElement>('[role=menuitem]')?.click();
    expect(outlet.querySelector('.effect h2')?.textContent).toBe('Classifica il movimento');
    button('Annulla').click();
    expect(document.activeElement).toBe(moreIncome);
  });

  it('keeps a single action in the cell with no «⋯» (finding 2)', () => {
    // An instalment of another amount cannot be matched: «Non è questa bolletta» alone.
    input.rows = [
      { ...debit, proposal: { ...debit.proposal, itemType: 'instalment' } } as MovementRow,
    ];
    draw();
    expect(cell(0)?.querySelector('.row-action')?.textContent).toBe('Non è questa bolletta');
    expect(moreCell(0)?.querySelector('.row-menu')).toBeNull();
    // The head names the column of «⋯» for a screen reader.
    expect([...outlet.querySelectorAll('thead th')].at(-1)?.classList.contains('more')).toBe(true);
  });

  it('confirms a panel with Enter, as a form (finding 17)', async () => {
    input.rows = [giro];
    draw();
    button('Conferma').click();
    const form = outlet.querySelector<HTMLFormElement>('.effect form');
    expect(form).not.toBeNull();
    const purpose = outlet.querySelector<HTMLSelectElement>('#giro-scopo');
    if (purpose === null || form === null) throw new Error('no panel');
    // Without a purpose a submit sends nothing: it says what is missing (choice 10).
    form.requestSubmit();
    await flush();
    expect(input.onConfirmTransfer).not.toHaveBeenCalled();
    purpose.value = 'saldo';
    purpose.dispatchEvent(new Event('change'));
    form.requestSubmit();
    await flush();
    expect(input.onConfirmTransfer).toHaveBeenCalledOnce();
  });

  it('labels the tenant list of «Scegli i mesi» in sight, with «*» (finding 36)', async () => {
    input.rows = [
      { ...income, proposal: { ...income.proposal, noGuess: true } as MovementRow['proposal'] },
    ];
    draw();
    button('Scegli i mesi').click();
    await flush();
    const select = outlet.querySelector<HTMLSelectElement>('.effect select');
    expect(select?.labels?.[0]?.textContent).toBe('Inquilino *');
    expect(select?.getAttribute('aria-required')).toBe('true');
  });
});

describe('wave 2 of the UI review (R603)', () => {
  const field = (id: string) => {
    const node = outlet.querySelector<HTMLSelectElement>(`#${id}`);
    if (node === null) throw new Error(`no ${id}`);
    return node;
  };
  const choose = (id: string, value: string) => {
    field(id).value = value;
    field(id).dispatchEvent(new Event('change'));
  };
  const errorOf = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent;
  const stale: MovementRow = {
    ...income,
    transactionId: 'tx-5',
    proposal: { kind: 'exclude', suggested: 'privato' } as MovementRow['proposal'],
  };

  it('choice 10: a choice filled by Robin itself loses its error (round 1, m2)', async () => {
    input.rows = [expense];
    draw();
    button('Classifica').click();
    button('Classifica il movimento').click();
    await flush();
    expect(errorOf('spesa-tipo')).toBe('Scegli una voce dell’elenco.');
    const f24 = outlet.querySelector<HTMLInputElement>('#spesa-f24');
    f24?.click();
    expect([field('spesa-tipo').value, errorOf('spesa-tipo')]).toEqual(['tasse', '']);
    expect(field('spesa-tipo').hasAttribute('aria-invalid')).toBe(false);
  });

  it('choice 10: Classifica stays on and says under the field what is missing', async () => {
    input.rows = [expense];
    draw();
    button('Classifica').click();
    const confirm = button('Classifica il movimento');
    expect(confirm.disabled).toBe(false);
    confirm.click();
    await flush();
    expect(input.onConfirmExpense).not.toHaveBeenCalled();
    expect(errorOf('spesa-tipo')).toBe('Scegli una voce dell’elenco.');
    expect(field('spesa-tipo').getAttribute('aria-invalid')).toBe('true');
    expect(field('spesa-tipo').getAttribute('aria-describedby')).toContain('spesa-tipo-errore');
    expect(document.activeElement).toBe(field('spesa-tipo'));
    choose('spesa-tipo', 'altro');
    expect([errorOf('spesa-tipo'), field('spesa-tipo').hasAttribute('aria-invalid')]).toEqual([
      '',
      false,
    ]);
    // The help of the apartment still describes it, with its error.
    expect(field('spesa-appartamento').getAttribute('aria-describedby')).toContain(
      'spesa-appartamento-effetto',
    );
    confirm.click();
    await flush();
    expect(input.onConfirmExpense).toHaveBeenCalledExactlyOnceWith(expense, {
      kind: 'altro',
      apartmentId: 'a1',
      rememberRule: true,
      f24: false,
    });
  });

  it('choice 10: a transfer and a payment to a tenant say the missing choice too', async () => {
    input.rows = [giro];
    draw();
    button('Conferma').click();
    button('Conferma il giroconto').click();
    await flush();
    expect(input.onConfirmTransfer).not.toHaveBeenCalled();
    expect(errorOf('giro-scopo')).toBe('Scegli una voce dell’elenco.');
    expect(document.activeElement).toBe(field('giro-scopo'));
    expect(field('giro-scopo').getAttribute('aria-describedby')).toContain('giro-scopo-effetto');

    input.rows = [
      expenseWith({ tenants: [{ id: 't1', name: 'Anna V.', months: [], credits: [] }] }),
    ];
    draw();
    button('Classifica').click();
    outlet.querySelector<HTMLInputElement>('input[value="tenant"]')?.click();
    button('Registra il pagamento').click();
    await flush();
    expect(input.onConfirmTenant).not.toHaveBeenCalled();
    expect(errorOf('pagamento-inquilino')).toBe('Scegli una voce dell’elenco.');
    expect(document.activeElement).toBe(field('pagamento-inquilino'));
  });

  it('choice 19: the proposal shows the sign and its text, the state word is in the legend', () => {
    draw();
    const state = proposalCell(0).querySelector('button.info-button');
    // Named by its state for a screen reader, with no word in sight.
    expect(state?.getAttribute('aria-label')).toBe('Da confermare');
    expect(state?.textContent).toBe('');
    expect(seen(0)).toBe('Giulia R.');
    const legend = outlet.querySelector('thead th.state [role=tooltip]')?.textContent ?? '';
    // One line for the one sign of the three states, as in Bollette (round 1, m1).
    expect(legend).toContain('Da confermare · Da classificare · Da escludere');
    expect(legend).toContain('Importo diverso');
    input.rows = [stale];
    draw();
    // The row to exclude has a named sign too.
    expect(proposalCell(0).querySelector('[aria-label="Da escludere"]')).not.toBeNull();
    expect(proposalCell(0).querySelector('.status')?.textContent).toBe('');
  });

  it('choice 21: «Escludi» on the row writes as the bar with that row ticked', async () => {
    input.rows = [stale, income];
    draw();
    // No tick, no bar.
    const bar = outlet.querySelector('.selection-bar') as HTMLElement;
    expect(bar.hidden).toBe(true);
    // R606: hidden it takes no room (no band kept above the table); it comes after the table, so
    // no row moves and the keyboard reaches it right after the rows; held at the bottom of the
    // window while the list is longer. Its count is said when it changes.
    expect(movementsCss).toMatch(/\.selection-bar\[hidden\] \{\n {2}display: none;\n\}/);
    expect(movementsCss).not.toContain('visibility: hidden');
    expect(movementsCss).toMatch(/\.movements-selection \{\n {2}position: sticky;\n {2}bottom: /);
    expect(bar.classList.contains('movements-selection')).toBe(true);
    expect(outlet.querySelector('.table-wrap')?.nextElementSibling).toBe(bar);
    // The count is said by a status that is there before the bar: the first tick is heard too.
    const said = outlet.querySelector('p.visually-hidden[role=status].selection-said');
    expect([said?.textContent, bar.contains(said ?? null)]).toEqual(['', false]);
    expect(bar.querySelector('.selection-count')?.hasAttribute('aria-live')).toBe(false);
    // With the bar in sight what scrolls into view stops above it, and the message goes above it.
    expect(movementsCss).toMatch(
      /\.shell-content:has\(\.movements-selection:not\(\[hidden\]\)\) \{\n {2}scroll-padding-bottom: /,
    );
    expect(movementsCss).toMatch(
      /body:has\(\.movements-selection:not\(\[hidden\]\)\) \.toast-region \{\n {2}bottom: /,
    );
    expect(
      [...bar.querySelectorAll('select, button')].map(
        (c) => c.getAttribute('aria-label') ?? c.textContent,
      ),
    ).toEqual(['Motivo', 'Escludi con motivo']);
    const row = outlet.querySelectorAll('tbody tr')[0] as HTMLElement;
    const exclude = row.querySelector<HTMLButtonElement>('td.action .row-action');
    expect(exclude?.textContent).toBe('Escludi');
    exclude?.click();
    const reason = field('escludi-motivo');
    // The suggested reason is chosen, under the row.
    expect(reason.value).toBe('privato');
    expect(row.nextElementSibling?.contains(reason)).toBe(true);
    expect(document.activeElement).toBe(outlet.querySelector('.effect h2'));
    button('Escludi il movimento').click();
    await flush();
    const fromRow = input.onExclude.mock.calls[0];

    input.onExclude.mockClear();
    draw();
    const box = outlet.querySelector<HTMLInputElement>('tbody input[type="checkbox"]');
    if (box === null) throw new Error('no box');
    // The bar appears: the row just ticked is brought above it if it was under it, once.
    const shown = vi.fn();
    const row0 = box.closest('tr') as HTMLElement;
    row0.scrollIntoView = shown;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect((outlet.querySelector('.selection-bar') as HTMLElement).hidden).toBe(false);
    expect(shown.mock.calls).toEqual([[{ block: 'nearest' }]]);
    expect(outlet.querySelector('.selection-said')?.textContent).toBe('1 movimento selezionato');
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(outlet.querySelector('.selection-said')?.textContent).toBe('');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(shown).toHaveBeenCalledTimes(2);
    button('Escludi con motivo').click();
    await flush();
    expect(input.onExclude.mock.calls[0]).toEqual(fromRow);
    expect(fromRow?.slice(0, 2)).toEqual([['tx-5'], 'privato']);
  });

  it('choice 23: «Spesa · Pagamento a inquilino» swaps the two panels', () => {
    input.rows = [
      expenseWith({ tenants: [{ id: 't1', name: 'Anna V.', months: [], credits: [] }] }),
    ];
    draw();
    button('Classifica').click();
    const radios = () => [...outlet.querySelectorAll<HTMLInputElement>('.effect .segmented input')];
    expect(radios().map((r) => [r.labels?.[0]?.textContent, r.checked])).toEqual([
      ['Spesa', true],
      ['Pagamento a inquilino', false],
    ]);
    radios()[1]?.click();
    expect(outlet.querySelector('.effect h2')?.textContent).toBe('Pagamento a un inquilino');
    expect(radios().map((r) => r.checked)).toEqual([false, true]);
    expect(document.activeElement).toBe(radios()[1]);
    radios()[0]?.click();
    expect(outlet.querySelector('.effect h2')?.textContent).toBe('Classifica il movimento');
    expect(document.activeElement).toBe(radios()[0]);
    // No tenant to pay: no switch.
    input.rows = [expense];
    draw();
    button('Classifica').click();
    expect(radios()).toHaveLength(0);
  });
});

describe('the rows an import set aside (audit BANK-1)', () => {
  // Invented: the bank wrote one debit in other words, and a real one has its amount and day.
  const row = (over: Partial<SetAsideRow> = {}): SetAsideRow => ({
    statementId: 'st-2',
    row: 3,
    reason: 'possible-duplicate',
    apartmentName: 'Appartamento Uno',
    date: '2026-10-10' as SetAsideRow['date'],
    amount: -5000 as SetAsideRow['amount'],
    description: 'SDD GAS SPA',
    twins: [{ description: 'SDD LUCE SRL', excluded: false }],
    ...over,
  });
  const luce = row({ row: 2, description: 'SDD LUCE SRL RIF 0001' });
  const box = () => outlet.querySelector<HTMLElement>('[aria-label="Righe messe da parte"]');
  const lines = () => [...(box()?.querySelectorAll('tbody tr') ?? [])];
  const act = (n: number, name: string) =>
    [...(lines()[n]?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent === name,
    ) as HTMLButtonElement;
  const said = (n: number) => lines()[n]?.querySelector('[role=alert]')?.textContent;
  let onDecide: ReturnType<typeof vi.fn<NonNullable<MovementsInput['onDecide']>>>;
  beforeEach(() => {
    onDecide = vi.fn<NonNullable<MovementsInput['onDecide']>>(() =>
      Promise.resolve({ status: 'done' as const }),
    );
    input.setAside = [luce, row()];
    input.onDecide = onDecide;
  });

  it('shows each row with its day, the words of the bank, the amount in red and the movement it looks like', () => {
    draw();
    expect(lines()).toHaveLength(2);
    const [first, second] = lines();
    expect(first?.querySelector('.date')?.textContent).toBe('10/10/2026');
    expect(first?.querySelector('.list-title')?.textContent).toBe('SDD LUCE SRL RIF 0001');
    expect([...(second?.querySelectorAll('.list-detail') ?? [])].map((x) => x.textContent)).toEqual(
      ['Conto Appartamento Uno', 'Già in Robin, stesso giorno e importo: SDD LUCE SRL'],
    );
    const amount = second?.querySelector('.amount');
    expect(amount?.textContent).toBe('- € 50,00');
    expect(amount?.classList.contains('negative')).toBe(true);
    // The two words the owner approved, as links of the row, each named with its row.
    expect([...(second?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual([
      'Tieni',
      'Escludi',
    ]);
    // Rows that look alike share day and amount: the bank's words tell their buttons apart.
    expect(
      [...(box()?.querySelectorAll('button.row-action') ?? [])].map((b) =>
        b.getAttribute('aria-label'),
      ),
    ).toEqual([
      'Tieni la riga del 10/10/2026 di - € 50,00: SDD LUCE SRL RIF 0001',
      'Escludi la riga del 10/10/2026 di - € 50,00: SDD LUCE SRL RIF 0001',
      'Tieni la riga del 10/10/2026 di - € 50,00: SDD GAS SPA',
      'Escludi la riga del 10/10/2026 di - € 50,00: SDD GAS SPA',
    ]);
    expect(act(1, 'Tieni').className).toBe('btn-link row-action');
    expect(outlet.querySelectorAll('.btn-primary')).toHaveLength(0);
    // What the list is, what the two actions do and how a mistake is repaired: behind the «i»
    // of its title.
    const tip = [...(box()?.querySelectorAll('[role=tooltip] .legend-paragraph') ?? [])].map(
      (p) => p.textContent,
    );
    expect(tip).toEqual([
      'Importando un estratto, Robin ha messo da parte queste righe: hanno lo stesso conto, giorno e importo di un movimento che ha già, oppure la banca le segna ancora come prenotate.',
      '«Tieni»: è un altro movimento, e Robin lo registra. «Escludi»: è lo stesso movimento, e la riga non viene registrata.',
      'Tenuta per errore: escludi il movimento che la riga ha scritto, con «Escludi con motivo» e il motivo «Doppione»; se è già abbinato o classificato, prima annulla quella conferma da Cronologia.',
      'Esclusa per errore: annulla l’importazione dell’estratto da Cronologia e importalo di nuovo; se dei suoi movimenti sono già confermati, prima vanno annullate quelle conferme. Anche un estratto successivo con la stessa riga la riporta qui.',
    ]);
    // In sight, before the click, only that neither action has an «Annulla».
    expect(box()?.querySelector('p.muted')?.textContent).toBe(
      '«Tieni» ed «Escludi» non hanno «Annulla».',
    );
    // The movements keep their own table, under it.
    expect(outlet.querySelectorAll('.table-wrap')).toHaveLength(2);
  });

  it('is not there, title included, without rows; alone, it takes the place of «nothing to review»', () => {
    input.setAside = [];
    draw();
    expect(box()).toBeNull();
    expect(outlet.textContent).not.toContain('Righe messe da parte');
    input.setAside = [row()];
    input.rows = [];
    draw();
    expect(lines()).toHaveLength(1);
    expect(outlet.querySelector('.empty-state')).toBeNull();
    input.setAside = [];
    draw();
    expect(outlet.querySelector('.empty-state')).not.toBeNull();
  });

  it('a stored movement that a person excluded is said so, not as one that counts (review M5)', () => {
    input.setAside = [
      row({
        twins: [
          { description: 'SDD LUCE SRL', excluded: true },
          { description: 'SDD ACQUA SPA', excluded: false },
        ],
      }),
    ];
    draw();
    expect(lines()[0]?.querySelectorAll('.list-detail')[1]?.textContent).toBe(
      'Già in Robin, stesso giorno e importo: SDD LUCE SRL (escluso) · SDD ACQUA SPA',
    );
  });

  it('a row not booked yet says so where the movement to compare would be', () => {
    input.setAside = [row({ reason: 'pending', twins: [] })];
    draw();
    expect(
      [...(lines()[0]?.querySelectorAll('.list-detail') ?? [])].map((x) => x.textContent),
    ).toEqual(['Conto Appartamento Uno', 'Riga ancora prenotata dalla banca.']);
  });

  it('«Tieni» writes: every button of the list waits, then the message and the list read again', async () => {
    let done: (result: { status: 'done' }) => void = () => undefined;
    onDecide.mockReturnValue(new Promise((resolve) => (done = resolve)));
    draw();
    act(1, 'Tieni').click();
    expect(onDecide.mock.calls).toEqual([[row(), 'keep']]);
    // Each decision rewrites the same statement: none of the others starts meanwhile.
    expect(
      [...(box()?.querySelectorAll<HTMLButtonElement>('button.row-action') ?? [])].map(
        (b) => b.disabled,
      ),
    ).toEqual([true, true, true, true]);
    expect(input.toast).not.toHaveBeenCalled();
    done({ status: 'done' });
    await flush();
    // No «Annulla» in the message: «Cronologia» has none for a decision.
    expect(input.toast.mock.calls).toEqual([['Riga tenuta: il movimento è stato registrato.']]);
    expect(input.onDone).toHaveBeenCalledTimes(1);
  });

  it('«Escludi» drops the row', async () => {
    draw();
    act(0, 'Escludi').click();
    await flush();
    expect(onDecide.mock.calls).toEqual([[luce, 'exclude']]);
    expect(input.toast.mock.calls).toEqual([['Riga esclusa.']]);
    expect(input.onDone).toHaveBeenCalledTimes(1);
  });

  it('a refusal is said on its row, and the keyboard goes back to the button pressed', async () => {
    onDecide.mockResolvedValue({ status: 'refused', reason: 'not-decidable' });
    draw();
    act(1, 'Escludi').click();
    await flush();
    expect(said(1)).toBe('Questa riga non è più da decidere: ricarica la pagina.');
    expect(said(0)).toBe('');
    expect(document.activeElement).toBe(act(1, 'Escludi'));
    expect(
      [...(box()?.querySelectorAll<HTMLButtonElement>('button.row-action') ?? [])].some(
        (b) => b.disabled,
      ),
    ).toBe(false);
    expect(input.toast).not.toHaveBeenCalled();
    expect(input.onDone).not.toHaveBeenCalled();
    // A folder to check, in the words of the other refusals of this page.
    onDecide.mockResolvedValue({ status: 'refused', reason: 'inconsistent-store' });
    act(1, 'Tieni').click();
    await flush();
    expect(said(1)).toBe('La cartella va controllata: per ora non si scrive.');
  });

  it('a read-only folder is said in the words of the banner; any other failure, in general', async () => {
    const { OlderFormatError } = await import('@bollette/core');
    onDecide.mockRejectedValue(new OlderFormatError());
    draw();
    act(0, 'Tieni').click();
    await flush();
    expect(said(0)).toBe(
      'La cartella è in sola lettura: premi «Aggiorna i dati» nell’avviso in alto, poi riprova.',
    );
    expect(document.activeElement).toBe(act(0, 'Tieni'));
    onDecide.mockRejectedValue(new Error('disk'));
    act(0, 'Tieni').click();
    await flush();
    expect(said(0)).toBe('Non è stato possibile salvare. Riprova tra poco.');
    expect(input.onDone).not.toHaveBeenCalled();
  });
});
