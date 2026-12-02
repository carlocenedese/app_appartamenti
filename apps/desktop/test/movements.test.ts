import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rentParts } from '@bollette/core';
import type { RentMonth, YearMonth } from '@bollette/core';
import { renderMovements } from '../src/movements';
import type { MovementsInput } from '../src/movements';
import type { MovementRow } from '../src/movements-data';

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
const months: RentMonth[] = ['2026-10', '2026-11', '2026-12', '2027-01'].map((month, i) => ({
  month: month as YearMonth,
  due: 48000 as RentMonth['due'],
  paid: (i === 0 ? 48000 : 0) as RentMonth['paid'],
}));

let outlet: HTMLElement;
let input: MovementsInput & {
  onConfirmMonths: ReturnType<typeof vi.fn>;
  onConfirmBill: ReturnType<typeof vi.fn>;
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
  });

  it('shows each movement with date, account, amount and Robin’s proposal, one action each', () => {
    draw();
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelector('.date')?.textContent).toBe('05/11/2026');
    expect(rows[0]?.textContent).toContain('Conto Appartamento Uno');
    expect(rows[0]?.textContent).toContain('Giulia R. · pagante mai visto');
    expect(rows[1]?.querySelector('.amount')?.textContent).toBe('- € 29,90');
    expect(rows[1]?.querySelector('.amount')?.classList.contains('negative')).toBe(true);
    expect(rows[1]?.textContent).toContain('€ 27,90 (+ € 2,00)');
    // «Importo diverso» has the half disc, the others the triangle (signs.ts).
    expect(rows.map((r) => r.querySelector('.status .sign')?.className)).toEqual([
      'sign sign-todo',
      'sign sign-partial',
    ]);
    expect(rows.map((r) => r.querySelectorAll('td.action button').length)).toEqual([1, 1]);
  });

  it('matches a debit to its bill', async () => {
    draw();
    button('Abbina').click();
    await flush();
    expect(input.onConfirmBill).toHaveBeenCalledWith(debit);
    expect(input.toast).toHaveBeenCalledWith('Abbinato a Bolletta Fibra · ottobre 2026.');
    expect(input.onDone).toHaveBeenCalledOnce();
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
    expect(input.onExclude).toHaveBeenCalledWith(['tx-1'], 'privato');
    expect(input.toast).toHaveBeenCalledWith('Movimento escluso.');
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
    expect(outlet.querySelector('[role="alert"]')?.textContent).toMatch(
      /^Un movimento non si può escludere/,
    );
    expect(box.checked).toBe(true);
    expect(button('Escludi con motivo').disabled).toBe(false);
    expect(document.activeElement).toBe(button('Escludi con motivo'));
  });

  it('names the transfer of the panel, marks its row and closes with Annulla or Escape', async () => {
    draw();
    const opener = button('Scegli i mesi');
    opener.click();
    await flush();
    const effect = outlet.querySelector('.effect') as HTMLElement;
    expect(effect.textContent).toMatch(/Bonifico del \d\d\/\d\d\/\d{4} di € /);
    expect(opener.closest('tr')?.getAttribute('aria-current')).toBe('true');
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
      'Il movimento è già usato altrove.',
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
