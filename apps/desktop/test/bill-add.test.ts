// Plan 87: «Aggiungi bolletta» and «Collega il PDF» in «Bollette».
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { billsAdd } from '../src/bill-add';
import type { BillAddActions } from '../src/bill-add';
import { renderBills } from '../src/bills';
import type { BillRow, BillsList } from '../src/bills-data';
import { infoText } from './helpers/info';

const row = (over: Partial<BillRow>): BillRow => ({
  itemType: 'bill',
  id: 'b',
  category: 'elettricita',
  supplier: 'Fornitore Luce',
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
  rows: [row({ id: 'b1', linkable: true }), row({ id: 'b2', supplier: 'Con PDF' })],
  total: { amount: 0 as Cents, count: 2 },
  counted: { amount: 0 as Cents, count: 0 },
  waiting: { amount: 0 as Cents, count: 2 },
});

let outlet: HTMLElement;
let actions: BillAddActions & {
  [K in 'add' | 'link' | 'toast' | 'reload']: ReturnType<typeof vi.fn>;
};
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  actions = {
    add: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Bolletta aggiunta.' })),
    link: vi.fn(() => Promise.resolve({ ok: true as const, text: 'PDF collegato alla bolletta.' })),
    toast: vi.fn<(text: string) => void>(),
    reload: vi.fn<() => void>(),
  };
});
const buttons = (text: string) =>
  [...outlet.querySelectorAll<HTMLButtonElement>('button')].filter(
    (b) => b.textContent === text || b.getAttribute('aria-label')?.startsWith(`${text}:`) === true,
  );
const type = (id: string, value: string) => {
  const input = outlet.querySelector<HTMLInputElement>(`#${id}`);
  if (input === null) throw new Error(id);
  input.value = value;
};
const submit = () =>
  outlet.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('«Aggiungi bolletta»', () => {
  it('is there only with the action, also without a period', () => {
    renderBills(outlet, { kind: 'no-period' });
    expect(buttons('Aggiungi bolletta')).toHaveLength(0);
    renderBills(outlet, { kind: 'no-period' }, undefined, undefined, undefined, billsAdd(actions));
    expect(buttons('Aggiungi bolletta')).toHaveLength(1);
  });

  it('opens one panel, says what is missing, and saves the fields typed', async () => {
    renderBills(
      outlet,
      { kind: 'ready', list: list(), annual: true },
      undefined,
      undefined,
      undefined,
      billsAdd(actions),
    );
    buttons('Aggiungi bolletta')[0]?.click();
    buttons('Aggiungi bolletta')[0]?.click();
    expect(outlet.querySelectorAll('.bill-add-panel')).toHaveLength(1);
    expect(
      infoText(
        outlet.querySelector('.bill-add-panel') ?? outlet,
        'Informazioni su Aggiungi bolletta',
      ),
    ).toBe(
      'Una bolletta scritta a mano, con o senza PDF: conta nel conguaglio come una bolletta letta da Robin.',
    );
    // No PDF to pick outside the app.
    expect(buttons('Scegli il PDF…')).toHaveLength(0);
    submit();
    expect(actions.add).not.toHaveBeenCalled();
    expect(outlet.querySelector('#bolletta-fornitore')?.getAttribute('aria-invalid')).toBe('true');
    // The end before the start is said under the end, with the other fields (prova app).
    type('bolletta-dal', '01/10/2026');
    type('bolletta-al', '30/09/2026');
    type('bolletta-importo', '12,50');
    submit();
    await flush();
    expect(actions.add).not.toHaveBeenCalled();
    expect(actions.toast).not.toHaveBeenCalled();
    expect(outlet.querySelector('#bolletta-fornitore')?.getAttribute('aria-invalid')).toBe('true');
    expect(outlet.querySelector('#bolletta-al-errore')?.textContent).toBe(
      'Il periodo finisce prima di cominciare.',
    );
    expect(outlet.querySelector('#bolletta-al')?.getAttribute('aria-invalid')).toBe('true');
    // Leaving the end date as it is keeps the error; a start moved back takes it away.
    const blur = (id: string) => outlet.querySelector(`#${id}`)?.dispatchEvent(new Event('blur'));
    blur('bolletta-al');
    expect(outlet.querySelector('#bolletta-al-errore')?.textContent).toBe(
      'Il periodo finisce prima di cominciare.',
    );
    type('bolletta-dal', '01/09/2026');
    blur('bolletta-dal');
    expect(outlet.querySelector('#bolletta-al-errore')?.textContent).toBe('');
    type('bolletta-dal', '01/10/2026');
    blur('bolletta-dal');
    expect(outlet.querySelector('#bolletta-al-errore')?.textContent).toBe(
      'Il periodo finisce prima di cominciare.',
    );
    type('bolletta-fornitore', 'Fornitore Gas');
    submit();
    await flush();
    expect(actions.add).not.toHaveBeenCalled();
    type('bolletta-al', '30/11/2026');
    const select = outlet.querySelector<HTMLSelectElement>('#bolletta-tipo');
    if (select !== null) select.value = 'gas';
    submit();
    await flush();
    expect(actions.add).toHaveBeenCalledWith(
      {
        category: 'gas',
        supplier: 'Fornitore Gas',
        periodStart: '2026-10-01',
        periodEnd: '2026-11-30',
        amount: 1250,
      },
      undefined,
    );
    expect(actions.reload).toHaveBeenCalled();
  });

  it('says what is wrong with an amount with a dot or three decimals (prova app)', () => {
    renderBills(
      outlet,
      { kind: 'ready', list: list(), annual: true },
      undefined,
      undefined,
      undefined,
      billsAdd(actions),
    );
    buttons('Aggiungi bolletta')[0]?.click();
    const said = (value: string) => {
      type('bolletta-importo', value);
      submit();
      return outlet.querySelector('#bolletta-importo-errore')?.textContent;
    };
    expect(said('67.50')).toBe("Scrivi l'importo con la virgola, come 67,50.");
    expect(said('67,005')).toBe('Al massimo due cifre dopo la virgola, come 67,50.');
    expect(said('dieci')).toBe('Scrivi un importo maggiore di zero, come 67,00.');
    // The dot between thousands is still an amount; the dot alone is still refused.
    expect(said('1.234,56')).toBe('');
    expect(actions.add).not.toHaveBeenCalled();
  });

  it('saves a bill out of the conguaglio, not shared, or a credit note (plan 87, addendum)', async () => {
    renderBills(outlet, { kind: 'no-period' }, undefined, undefined, undefined, billsAdd(actions));
    buttons('Aggiungi bolletta')[0]?.click();
    const labels = [...outlet.querySelectorAll('.check-row label')].map((l) => l.textContent);
    expect(labels).toEqual([
      'Fuori conguaglio',
      'Non condivisa con gli inquilini',
      'Nota di credito',
    ]);
    type('bolletta-fornitore', 'Fornitore Gas');
    type('bolletta-dal', '01/10/2026');
    type('bolletta-al', '30/11/2026');
    type('bolletta-importo', '12,50');
    const tick = (id: string) => {
      const box = outlet.querySelector<HTMLInputElement>(`#${id}`);
      if (box !== null) box.checked = true;
    };
    tick('bolletta-fuori-conguaglio');
    tick('bolletta-non-condivisa');
    tick('bolletta-nota-credito');
    submit();
    await flush();
    expect(actions.add).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: -1250,
        includedInConguaglio: false,
        sharedWithTenants: false,
      }),
      undefined,
    );
  });

  it('sends the PDF picked with the bill', async () => {
    const pdf = { name: 'scelto.pdf', bytes: new Uint8Array([1]) };
    actions.pick = vi.fn(() => Promise.resolve(pdf));
    renderBills(outlet, { kind: 'no-period' }, undefined, undefined, undefined, billsAdd(actions));
    buttons('Aggiungi bolletta')[0]?.click();
    buttons('Scegli il PDF…')[0]?.click();
    await flush();
    expect(outlet.textContent).toContain('scelto.pdf');
    type('bolletta-fornitore', 'Fornitore Gas');
    type('bolletta-dal', '01/10/2026');
    type('bolletta-al', '30/11/2026');
    type('bolletta-importo', '12,50');
    submit();
    await flush();
    expect(actions.add).toHaveBeenCalledWith(expect.objectContaining({ amount: 1250 }), pdf);
  });

  it('says an unreadable PDF under its field, and the rules behind «i» (UI audit B 5)', async () => {
    const pick = vi.fn<NonNullable<BillAddActions['pick']>>(() => Promise.resolve(undefined));
    actions.pick = pick;
    renderBills(outlet, { kind: 'no-period' }, undefined, undefined, undefined, billsAdd(actions));
    buttons('Aggiungi bolletta')[0]?.click();
    const panel = outlet.querySelector<HTMLElement>('.bill-add-panel') ?? outlet;
    // No help paragraph that explains a rule: each is in the «i» of its field.
    expect([...panel.querySelectorAll('.field .field-help')].map((p) => p.textContent)).toEqual([]);
    expect(infoText(panel, 'Informazioni su Nota di credito')).toBe(
      'Una nota di credito si scrive con l’importo positivo: Robin lo conta in meno.',
    );
    expect(infoText(panel, 'Informazioni su PDF')).toBe(
      'Robin ne mette una copia nella cartella Bollette dell’appartamento; il file scelto resta dov’è.',
    );
    buttons('Scegli il PDF…')[0]?.click();
    await flush();
    expect(actions.toast).not.toHaveBeenCalled();
    const error = panel.querySelector('#bolletta-pdf-errore');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(error?.textContent).not.toBe('');
    // A good one afterwards takes the error away.
    pick.mockResolvedValueOnce({ name: 'buono.pdf', bytes: new Uint8Array([1]) });
    buttons('Scegli il PDF…')[0]?.click();
    await flush();
    expect(error?.textContent).toBe('');
  });
});

describe('«Collega il PDF»', () => {
  const draw = () =>
    renderBills(
      outlet,
      { kind: 'ready', list: list(), annual: true },
      undefined,
      undefined,
      undefined,
      billsAdd(actions),
    );

  it('is offered only for a bill without a PDF, and only when a PDF can be picked', () => {
    draw();
    expect(buttons('Collega il PDF')).toHaveLength(0);
    actions.pick = vi.fn(() => Promise.resolve(null));
    draw();
    expect(
      [...outlet.querySelectorAll('button[aria-label^="Collega il PDF"]')].map((b) =>
        b.getAttribute('aria-label'),
      ),
    ).toEqual(['Collega il PDF: Fornitore Luce']);
    // An icon, a file with «+», named on hover (user1, 20 Dec 2026) by the house tooltip, as the
    // PDF beside it (R603 round 1, m6).
    const link = buttons('Collega il PDF')[0];
    expect([
      link?.textContent,
      link?.hasAttribute('title'),
      link?.className,
      !!link?.querySelector('.icon-file-plus'),
      link?.parentElement?.querySelector('[role=tooltip]')?.textContent,
    ]).toEqual(['', false, 'icon-action', true, 'Collega il PDF']);
  });

  it('locked by a closed period, says why in the house tooltip and links nothing (round 2)', () => {
    actions.pick = vi.fn(() => Promise.resolve(null));
    renderBills(
      outlet,
      {
        kind: 'ready',
        list: { ...list(), rows: [row({ id: 'b1', linkable: true, locked: '2025-26' })] },
        annual: true,
      },
      undefined,
      undefined,
      undefined,
      billsAdd(actions),
    );
    const link = buttons('Collega il PDF')[0];
    expect([
      link?.getAttribute('aria-label'),
      link?.getAttribute('aria-disabled'),
      link?.parentElement?.querySelector('[role=tooltip]')?.textContent,
      link?.querySelector('.icon-file-plus + .icon-lock') !== null,
    ]).toEqual([
      'Collega il PDF: Fornitore Luce',
      'true',
      'Il conguaglio 2025-26 è chiuso: per cambiare quello che contava riaprilo dal Conguaglio 2025-26.',
      true,
    ]);
    link?.click();
    expect(actions.pick).not.toHaveBeenCalled();
  });

  it('links the PDF picked, and does nothing when none is picked', async () => {
    const pdf = { name: 'scelto.pdf', bytes: new Uint8Array([1]) };
    actions.pick = vi.fn(() => Promise.resolve(null));
    draw();
    buttons('Collega il PDF')[0]?.click();
    await flush();
    expect(actions.link).not.toHaveBeenCalled();
    actions.pick = vi.fn(() => Promise.resolve(pdf));
    draw();
    buttons('Collega il PDF')[0]?.click();
    await flush();
    expect(actions.link).toHaveBeenCalledWith('b1', pdf);
    expect(actions.toast).toHaveBeenCalledWith('PDF collegato alla bolletta.');
    expect(actions.reload).toHaveBeenCalled();
  });
});

describe('«Segna pagata» on a bill (R547)', () => {
  const rows = (): BillsList => ({
    ...list(),
    rows: [
      row({ id: 'b1', dueDate: '2026-12-10' as ISODate }),
      row({ id: 'b2', supplier: 'Gas', state: 'unchecked', dueDate: '2026-11-05' as ISODate }),
      row({ id: 'b3', supplier: 'Rete', state: 'check' }),
      row({ id: 'b4', supplier: 'Pagata', state: 'paid' }),
      row({ id: 'b5', supplier: 'Chiusa', locked: '2025-26' }),
      row({ id: 'b6', supplier: 'Fuori', state: 'excluded' }),
      row({ id: 'b7', supplier: 'Diversa', state: 'different' }),
      row({ id: 'b8', supplier: 'Nota', amount: -500 as never }),
      row({
        id: 'i1',
        itemType: 'instalment',
        category: 'tari',
        instalment: { index: 1, count: 3, esercizio: '2026' },
      }),
    ],
  });
  const draw = () =>
    renderBills(
      outlet,
      { kind: 'ready', list: rows(), annual: true },
      undefined,
      undefined,
      undefined,
      billsAdd(actions),
    );
  const marks = () => [
    ...outlet.querySelectorAll<HTMLButtonElement>('button[aria-label^="Segna pagata:"]'),
  ];
  const paid = vi.fn(() =>
    Promise.resolve({
      ok: true as const,
      text: 'Bolletta segnata pagata a mano. Si annulla da Cronologia.',
    }),
  );

  it('is offered only on a bill waiting, to verify or to check, not locked', () => {
    draw();
    expect(buttons('Segna pagata')).toHaveLength(0);
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    expect(
      [...outlet.querySelectorAll('button[aria-label^="Segna pagata:"]:not([aria-disabled])')].map(
        (b) => b.getAttribute('aria-label'),
      ),
    ).toEqual(['Segna pagata: Fornitore Luce', 'Segna pagata: Gas', 'Segna pagata: Rete']);
    // B-41 (R603): a bill counted by a closed period shows its € with the lock; on hover and on
    // focus the reason only, never «Segna pagata» (round 1, I3).
    const locked = outlet.querySelector<HTMLButtonElement>('td.state button.is-locked');
    expect([
      locked?.getAttribute('aria-label'),
      locked?.getAttribute('aria-disabled'),
      locked?.hasAttribute('title'),
      locked?.querySelector('.icon-lock')?.getAttribute('aria-hidden'),
      locked?.querySelector('.bill-euro') !== null,
    ]).toEqual(['Chiusa: In attesa di pagamento', 'true', false, 'true', true]);
    const reason = outlet.querySelector(`#${locked?.getAttribute('aria-describedby') ?? ''}`);
    expect([reason?.getAttribute('role'), reason?.textContent]).toEqual([
      'tooltip',
      'Il conguaglio 2025-26 è chiuso: per cambiare quello che contava riaprilo dal Conguaglio 2025-26.',
    ]);
    locked?.click();
    expect(outlet.querySelector('.bill-paid-panel')).toBeNull();
    // R585: the € of the column «Stato» is the button, its word and the action in the house
    // tooltip, never `title` (audit SCREENS-4).
    const mark = marks()[1];
    expect([
      mark?.closest('td')?.className,
      mark?.getAttribute('title'),
      mark?.parentElement?.querySelector('[role=tooltip]')?.textContent,
      mark?.querySelector('.bill-euro')?.getAttribute('aria-label'),
    ]).toEqual(['state', null, 'Da verificare · Segna pagata', 'Da verificare']);
    // A credit note still open: grey, with its own state in the word.
    expect(
      [...outlet.querySelectorAll('tbody .bill-euro-none')].map((e) =>
        e.getAttribute('aria-label'),
      ),
    ).toContain('Nota di credito · In attesa di pagamento');
    // No word «Segna pagata» under the title any more.
    expect(outlet.querySelectorAll('.bill-text button')).toHaveLength(0);
  });

  it('proposes the due date, never a day after today, and sends date and note', async () => {
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    marks()[1]?.click();
    const panel = outlet.querySelector('.bill-paid-panel');
    expect(panel?.querySelector('h2')?.textContent).toBe('Segna pagata · Gas');
    expect(outlet.querySelector<HTMLInputElement>('#bolletta-pagata-data')?.value).toBe(
      '05/11/2026',
    );
    // One panel at a time: another row replaces it.
    marks()[0]?.click();
    expect(outlet.querySelectorAll('.bill-paid-panel')).toHaveLength(1);
    expect(outlet.querySelector('.bill-paid-panel h2')?.textContent).toBe(
      'Segna pagata · Fornitore Luce',
    );
    // Due after today: today is proposed.
    expect(outlet.querySelector<HTMLInputElement>('#bolletta-pagata-data')?.value).toBe(
      '20/11/2026',
    );
    type('bolletta-pagata-data', '21/11/2026');
    submit();
    await flush();
    expect(paid).not.toHaveBeenCalled();
    expect(outlet.querySelector('#bolletta-pagata-data-errore')?.textContent).toBe(
      'La data non può essere dopo oggi.',
    );
    type('bolletta-pagata-data', '18/11/2026');
    type('bolletta-pagata-nota', ' In posta ');
    submit();
    await flush();
    expect(paid).toHaveBeenCalledWith('b1', { date: '2026-11-18', note: 'In posta' });
    expect(actions.toast).toHaveBeenCalledWith(
      'Bolletta segnata pagata a mano. Si annulla da Cronologia.',
    );
    expect(actions.reload).toHaveBeenCalled();
  });

  it('choice 11: the € panel opens under its row, marked, and gives the keyboard back', () => {
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    document.body.append(outlet);
    draw();
    const mark = marks()[1];
    mark?.click();
    const row = mark?.closest('tr');
    const holder = row?.nextElementSibling;
    expect([
      holder?.classList.contains('effect-row'),
      holder?.querySelector('.bill-paid-panel') !== null,
      (holder?.firstElementChild as HTMLTableCellElement | null)?.colSpan,
      row?.getAttribute('aria-current'),
      document.activeElement?.textContent,
    ]).toEqual([true, true, row?.children.length, 'true', 'Segna pagata · Gas']);
    [...(holder?.querySelectorAll('button') ?? [])]
      .find((b) => b.textContent === 'Annulla')
      ?.click();
    expect(outlet.querySelector('tr.effect-row')).toBeNull();
    expect(row?.hasAttribute('aria-current')).toBe(false);
    expect(document.activeElement).toBe(mark);
    outlet.remove();
  });

  it('sends no note when none is typed', async () => {
    paid.mockClear();
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    marks()[2]?.click();
    submit();
    await flush();
    expect(paid).toHaveBeenCalledWith('b3', { date: '2026-11-20' });
  });
});

describe('«Segna pagate» on several bills (R585)', () => {
  const rows = (): BillsList => ({
    ...list(),
    rows: [
      row({ id: 'b1', dueDate: '2026-12-10' as ISODate }),
      row({ id: 'b2', supplier: 'Gas', state: 'unchecked', dueDate: '2026-11-05' as ISODate }),
      row({ id: 'b3', supplier: 'Rete', category: 'internet', state: 'check' }),
      row({ id: 'b4', supplier: 'Pagata', state: 'paid' }),
      row({ id: 'b5', supplier: 'Chiusa', locked: '2025-26' }),
      row({ id: 'b8', supplier: 'Nota', amount: -500 as never }),
    ],
  });
  const draw = () =>
    renderBills(
      outlet,
      { kind: 'ready', list: rows(), annual: true },
      undefined,
      undefined,
      undefined,
      billsAdd(actions),
    );
  const boxes = () => [
    ...outlet.querySelectorAll<HTMLInputElement>('.bills-table input[type="checkbox"]'),
  ];
  const tick = (...at: number[]) => {
    for (const i of at) boxes()[i]?.click();
  };
  const bar = () => outlet.querySelector<HTMLElement>('.selection-bar');
  const run = () => bar()?.querySelector<HTMLButtonElement>('button');
  const when = (value: string) => {
    const choice = bar()?.querySelector<HTMLSelectElement>('select');
    if (choice === null || choice === undefined) throw new Error('select');
    choice.value = value;
    choice.dispatchEvent(new Event('change'));
  };
  let n = 0;
  const paid = vi.fn((id: string) => {
    n += 1;
    return Promise.resolve({ ok: true as const, text: 'ok', undo: [`op-${id}-${String(n)}`] });
  });
  beforeEach(() => {
    n = 0;
    paid.mockClear();
  });

  it('is there only with the action, a box on each bill that can be marked paid', () => {
    draw();
    expect(boxes()).toHaveLength(0);
    expect(bar()).toBeNull();
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    expect(boxes().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Seleziona: Fornitore Luce',
      'Seleziona: Gas',
      'Seleziona: Rete',
    ]);
    expect(bar()?.querySelector('.selection-count')?.textContent).toBe(
      'Nessuna bolletta selezionata',
    );
    expect(run()?.disabled).toBe(true);
  });

  it('«alla scadenza»: each on its due date, today when due later; one message for all', async () => {
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    tick(0, 1);
    expect(bar()?.querySelector('.selection-count')?.textContent).toBe('2 bollette selezionate');
    expect(run()?.textContent).toBe('Segna pagate le 2');
    // One primary on the page, «Aggiungi bolletta»: the bar is an outline, as in «Movimenti»
    // (UI audit B 4).
    expect(run()?.classList.contains('btn-secondary')).toBe(true);
    expect([...outlet.querySelectorAll('.btn-primary')].map((b) => b.textContent)).toEqual([
      'Aggiungi bolletta',
    ]);
    run()?.click();
    await flush();
    expect(paid.mock.calls).toEqual([
      ['b1', { date: '2026-11-20' }],
      ['b2', { date: '2026-11-05' }],
    ]);
    expect(actions.toast).toHaveBeenCalledTimes(1);
    expect(actions.toast).toHaveBeenCalledWith(
      '2 bollette segnate pagate a mano. Si annulla da Cronologia.',
      ['op-b1-1', 'op-b2-2'],
    );
    expect(actions.reload).toHaveBeenCalledTimes(1);
  });

  it('«oggi» and «altra data…», never after today', async () => {
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    tick(1);
    expect(run()?.textContent).toBe('Segna pagata');
    when('today');
    run()?.click();
    await flush();
    expect(paid).toHaveBeenCalledWith('b2', { date: '2026-11-20' });
    paid.mockClear();
    draw();
    tick(1, 2);
    expect(outlet.querySelector<HTMLElement>('.bills-other-date')?.hidden).toBe(true);
    when('other');
    expect(outlet.querySelector<HTMLElement>('.bills-other-date')?.hidden).toBe(false);
    type('bollette-pagate-data', '21/11/2026');
    run()?.click();
    await flush();
    expect(paid).not.toHaveBeenCalled();
    expect(outlet.querySelector('#bollette-pagate-data-errore')?.textContent).toBe(
      'La data non può essere dopo oggi.',
    );
    type('bollette-pagate-data', '02/11/2026');
    run()?.click();
    await flush();
    expect(paid.mock.calls).toEqual([
      ['b2', { date: '2026-11-02' }],
      ['b3', { date: '2026-11-02' }],
    ]);
  });

  it('a filter empties the selection: nothing hidden is marked', () => {
    Object.assign(actions, { paid, today: () => '2026-11-20' });
    draw();
    tick(0, 1);
    const type = outlet.querySelector<HTMLSelectElement>('select[aria-label="Tipologia"]');
    if (type === null) throw new Error('Tipologia');
    type.value = 'internet';
    type.dispatchEvent(new Event('change'));
    expect(boxes()).toHaveLength(1);
    expect(bar()?.querySelector('.selection-count')?.textContent).toBe(
      'Nessuna bolletta selezionata',
    );
    expect(run()?.disabled).toBe(true);
    // Nothing left to mark: no bar.
    const state = outlet.querySelector<HTMLSelectElement>('select[aria-label="Stato"]');
    if (state === null) throw new Error('Stato');
    type.value = '';
    type.dispatchEvent(new Event('change'));
    state.value = 'paid';
    state.dispatchEvent(new Event('change'));
    expect(bar()?.hidden).toBe(true);
  });

  it('says what was not marked; with nothing marked, an error in the bar and no reload', async () => {
    const half = vi.fn((id: string) =>
      Promise.resolve(
        id === 'b1'
          ? { ok: false as const, text: 'Questa bolletta risulta già pagata.' }
          : { ok: true as const, text: 'ok', undo: ['op-2'] },
      ),
    );
    Object.assign(actions, { paid: half, today: () => '2026-11-20' });
    draw();
    tick(0, 1);
    run()?.click();
    await flush();
    expect(actions.toast).toHaveBeenCalledWith(
      'Bolletta segnata pagata a mano. Si annulla da Cronologia. Fornitore Luce non segnata: Questa bolletta risulta già pagata.',
      ['op-2'],
    );
    expect(actions.reload).toHaveBeenCalledTimes(1);
    const none = vi.fn(() =>
      Promise.resolve({ ok: false as const, text: 'La cartella è in sola lettura.' }),
    );
    Object.assign(actions, { paid: none });
    actions.toast.mockClear();
    actions.reload.mockClear();
    draw();
    tick(1);
    run()?.click();
    await flush();
    expect(actions.toast).not.toHaveBeenCalled();
    expect(actions.reload).not.toHaveBeenCalled();
    expect(bar()?.querySelector('.bills-selection-error')?.textContent).toBe(
      'La cartella è in sola lettura.',
    );
    expect(run()?.disabled).toBe(false);
  });
});

describe('choice 34 (R603): the fields in groups', () => {
  it('puts period, amount, dates and options under their heads, in the same order', () => {
    renderBills(outlet, { kind: 'no-period' }, undefined, undefined, undefined, billsAdd(actions));
    buttons('Aggiungi bolletta')[0]?.click();
    const form = outlet.querySelector('form') as HTMLElement;
    const groups = [...form.querySelectorAll<HTMLElement>('[role=group]')];
    expect(groups.map((g) => g.querySelector('.overline')?.textContent)).toEqual([
      'Periodo',
      'Importo',
      'Date',
      'Opzioni',
    ]);
    // Named by their head for a screen reader.
    expect(groups.map((g) => g.getAttribute('aria-labelledby'))).toEqual(
      groups.map((g) => g.querySelector('.overline')?.id),
    );
    expect(groups.map((g) => [...g.querySelectorAll('input')].map((i) => i.id))).toEqual([
      ['bolletta-dal', 'bolletta-al'],
      ['bolletta-importo'],
      ['bolletta-emissione', 'bolletta-scadenza'],
      ['bolletta-fuori-conguaglio', 'bolletta-non-condivisa', 'bolletta-nota-credito'],
    ]);
    // The order of the keyboard is the one of before.
    expect(
      [...form.querySelectorAll('input, select')].map((i) => i.id).filter((id) => id !== ''),
    ).toEqual([
      'bolletta-tipo',
      'bolletta-fornitore',
      'bolletta-numero',
      'bolletta-dal',
      'bolletta-al',
      'bolletta-importo',
      'bolletta-emissione',
      'bolletta-scadenza',
      'bolletta-fuori-conguaglio',
      'bolletta-non-condivisa',
      'bolletta-nota-credito',
    ]);
  });
});
