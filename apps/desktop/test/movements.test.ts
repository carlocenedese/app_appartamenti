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
  onConfirmTransfer: ReturnType<typeof vi.fn>;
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
    onConfirmTransfer: vi.fn(() => Promise.resolve({ status: 'done' as const })),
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
    const cells = [...outlet.querySelectorAll('tbody tr td')].map((td) => td.textContent);
    expect(cells[4]).toBe(
      'Da confermareGiroconto da Appartamento Due · Conto a Appartamento Uno · Conto · nessuno scopo ricordato tra questi due conti in questo verso',
    );
    expect(button('Conferma').getAttribute('aria-label')).toBe(
      'Conferma il giroconto del 18/11/2026 di - € 362,00',
    );
    for (const [reason, words] of [
      ['several-legs', 'più movimenti possibili sull’altro conto'],
      ['purpose-conflict', 'tra questi conti ci sono giroconti con scopi diversi'],
    ] as const) {
      input.rows = [giroWith({ reason })];
      draw();
      expect(outlet.querySelectorAll('tbody tr td')[4]?.textContent).toContain(words);
    }
  });

  it('asks for the purpose, says what each one does, and sends the choice', async () => {
    open();
    expect(effect().querySelector('h2')?.textContent).toBe('Conferma il giroconto');
    expect(document.activeElement).toBe(effect().querySelector('h2'));
    expect(effect().textContent).toContain(
      'Movimento del 18/11/2026 di - € 362,00: da Appartamento Due · Conto a Appartamento Uno · Conto.',
    );
    expect(button('Conferma').closest('tr')?.getAttribute('aria-current')).toBe('true');
    // No purpose is Robin's to choose.
    expect([field('giro-scopo').value, button('Conferma il giroconto').disabled]).toEqual([
      '',
      true,
    ]);
    expect(effect().querySelector('label[for=giro-scopo]')?.textContent).toBe('Scopo *');
    expect(effect().textContent).toContain('* Campo obbligatorio');
    expect(effect().textContent).toContain(
      'Va insieme al movimento del 19/11/2026 sull’altro conto.',
    );
    choose('giro-scopo', 'altro');
    expect(effect().querySelector('#giro-scopo-effetto')?.textContent).toBe(
      'Non tocca il saldo tra conti.',
    );
    choose('giro-scopo', 'saldo');
    expect(effect().querySelector('#giro-scopo-effetto')?.textContent).toBe(
      'Conta in «Saldo tra conti» come restituzione dal primo conto al secondo.',
    );
    // Remembered unless the person says «only this once», as on the command line.
    expect((field('giro-ricorda') as HTMLInputElement).checked).toBe(true);
    expect(effect().querySelector('label[for=giro-ricorda]')?.textContent).toBe(
      'Ricorda questi due conti: finché in questo verso hanno un solo scopo, gli altri giroconti tra loro (quelli già in elenco, alla prossima apertura di Robin, e i prossimi) si registrano da soli con quello, senza «Annulla».',
    );
    button('Conferma il giroconto').click();
    await flush();
    expect(input.onConfirmTransfer).toHaveBeenCalledExactlyOnceWith(giro, {
      purpose: 'saldo',
      rememberPair: true,
    });
    expect(input.toast).toHaveBeenCalledExactlyOnceWith(
      'Giroconto confermato. Si annulla da Notifiche.',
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
      true,
    ]);
    expect([...field('giro-gamba').querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Scegli il movimento',
      '18/11/2026 · GIROCONTO A',
      '19/11/2026 · GIROCONTO B',
    ]);
    expect(effect().querySelector('#giro-gamba-aiuto')?.textContent).toBe(
      'Se nessuno è l’altro movimento, sistema prima quei movimenti nelle loro righe: poi qui non saranno più proposti.',
    );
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

  it('says when the other movement is not in a statement yet, and warns of a repayment by hand', () => {
    open(giroWith({ legs: [], manual: ['2026-11-17', '2026-11-20'] }));
    expect(effect().textContent).toContain(
      'Robin non trova l’altro movimento negli estratti. Se l’altro estratto lo riporta come giroconto da questo conto, con lo stesso importo e una data entro 5 giorni da questo movimento, si collega da solo.',
    );
    expect(effect().querySelector('.giro-warning')?.textContent).toBe(
      'Attenzione: tra questi due conti ci sono già 2 restituzioni registrate a mano dello stesso importo (17/11/2026, 20/11/2026). Se una è questo stesso giroconto, annullala da Notifiche prima di confermarlo come restituzione, oppure confermalo come «Altro» senza «Ricorda questi due conti»: altrimenti conterebbe due volte.',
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
    const said = () => effect().querySelector('[role=alert]')?.textContent;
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
      'Giroconto confermato. Si annulla da Notifiche.',
    );
  });

  it('between two accounts of one apartment no purpose counts in the balance', () => {
    open(giroWith({ sameFlat: true }));
    choose('giro-scopo', 'saldo');
    expect(effect().querySelector('#giro-scopo-effetto')?.textContent).toBe(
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
