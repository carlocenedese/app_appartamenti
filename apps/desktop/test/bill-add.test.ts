// Plan 87: «Aggiungi bolletta» and «Collega il PDF» in «Bollette».
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, YearMonth } from '@bollette/core';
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
  [...outlet.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.textContent === text);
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
