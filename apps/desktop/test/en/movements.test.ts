import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rentParts } from '@bollette/core';
import type { RentMonth, YearMonth } from '@bollette/core';
import {
  EXCLUDE_REASONS,
  OUTGOING_KINDS,
  excludedCard,
  renderMovements,
} from '../../src/movements';
import type { MovementsInput } from '../../src/movements';
import type { MovementRow } from '../../src/movements-data';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const proposalCell = (n = 0): HTMLElement =>
  document.querySelectorAll('tbody tr')[n]?.querySelectorAll('td')[4] ?? document.body;
const seen = (n = 0) => proposalCell(n).querySelector('.list-detail')?.textContent;
const why = (n = 0): string =>
  [...proposalCell(n).querySelectorAll('[role=tooltip] .legend-paragraph')]
    .map((p) => p.textContent)
    .join('\n');

// Invented apartments, tenants and movements.
const income: MovementRow = {
  transactionId: 'tx-1',
  apartmentId: 'a1',
  apartmentName: 'Flat One',
  date: '2026-11-05' as MovementRow['date'],
  amount: 96000 as MovementRow['amount'],
  description: 'Bonifico «affitto»',
  counterparty: 'Payer One',
  proposal: {
    kind: 'income',
    id: 'p-1',
    reason: 'new-payer',
    tenants: [{ id: 't-1', name: 'Tenant One' }],
    newPayer: true,
    noGuess: false,
  },
};
const debit: MovementRow = {
  transactionId: 'tx-2',
  apartmentId: 'a1',
  apartmentName: 'Flat One',
  date: '2026-11-12' as MovementRow['date'],
  amount: -2990 as MovementRow['amount'],
  description: 'Addebito diretto',
  proposal: {
    kind: 'match',
    itemType: 'bill',
    itemId: 'b-1',
    reason: 'amount-differs',
    what: 'Fibre bill · October 2026',
    expected: 2790 as MovementRow['amount'],
  },
};
const giro: MovementRow = {
  transactionId: 'tx-3',
  apartmentId: 'a2',
  apartmentName: 'Flat Two',
  date: '2026-11-18' as MovementRow['date'],
  amount: -36200 as MovementRow['amount'],
  description: 'GIROCONTO',
  proposal: {
    kind: 'transfer',
    id: 'p-giro-tx-3',
    reason: 'new-pair',
    from: 'Flat Two · Conto',
    to: 'Flat One · Conto',
    legs: [{ id: 'tx-4', date: '2026-11-19' as MovementRow['date'], description: 'GIROCONTO' }],
    sameFlat: false,
    manual: ['2026-10-02' as MovementRow['date'], '2026-10-09' as MovementRow['date']],
  },
};
const expense: MovementRow = {
  transactionId: 'tx-6',
  apartmentId: 'a1',
  apartmentName: 'Flat One',
  date: '2026-11-13' as MovementRow['date'],
  amount: -12000 as MovementRow['amount'],
  description: 'BONIFICO',
  counterparty: 'Plumber Alfa',
  proposal: {
    kind: 'outgoing',
    id: 'p-uscita-tx-6',
    f24: false,
    reason: 'rule-conflict',
    apartments: [
      { id: 'a2', name: 'Flat Two' },
      { id: 'a1', name: 'Flat One' },
    ],
    canRemember: true,
    toTenant: false,
    tenants: [],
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
  onConfirmExpense: ReturnType<typeof vi.fn>;
  onExclude: ReturnType<typeof vi.fn>;
  toast: ReturnType<typeof vi.fn<(text: string) => void>>;
};
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  input = {
    rows: [income, debit, giro, expense],
    monthsFor: () =>
      Promise.resolve({ months, proposed: ['2026-11' as YearMonth, '2026-12' as YearMonth] }),
    partsOf: (all, chosen, amount) => rentParts(all, chosen, amount),
    onConfirmMonths: vi.fn(() =>
      Promise.resolve({
        status: 'done' as const,
        warnings: [{ code: 'month-already-paid' as const, month: '2026-11' as YearMonth }],
      }),
    ),
    onConfirmBill: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onRejectBill: vi.fn(() => Promise.resolve({ ok: true, text: 'Done.', undo: ['op-1'] })),
    onConfirmTransfer: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onConfirmExpense: vi.fn(() =>
      Promise.resolve({ status: 'refused' as const, reason: 'unknown-apartment' }),
    ),
    onConfirmTenant: vi.fn(() => Promise.resolve({ status: 'done' as const })),
    onExclude: vi.fn(() => Promise.resolve(['tx-2'] as string[])),
    toast: vi.fn<(text: string) => void>(),
    onDone: vi.fn<() => void>(),
  };
});
const draw = () => renderMovements(outlet, input);
const button = (name: string) =>
  [...outlet.querySelectorAll('button')].find((b) => b.textContent === name) as HTMLButtonElement;
const effect = () => outlet.querySelector('.effect') as HTMLElement;

describe('«Da rivedere · Movimenti» in English', () => {
  it('says when there is nothing to review', () => {
    input.rows = [];
    draw();
    expect(outlet.querySelector('.card.empty-state p')?.textContent).toBe(
      'No transactions to review here.',
    );
  });

  it('shows each row with its proposal, reason and action in English', () => {
    draw();
    // The state words are in the legend of «Robin’s proposal» (choice 19, R603).
    expect(outlet.querySelector('thead th.state [role=tooltip]')?.textContent).toContain(
      'To confirm',
    );
    expect(
      [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent),
    ).toEqual([
      'Select',
      'Date',
      'Transaction',
      'Amount',
      'Robin’s proposal',
      'Action',
      'More actions',
    ]);
    expect(outlet.querySelector('tbody tr')?.textContent).toContain('Flat One account');
    expect([seen(0), why(0)]).toEqual(['Tenant One', 'payer never seen before']);
    expect([seen(1), why(1)]).toEqual([
      'Fibre bill · October 2026 · € 27,90 (+ € 2,00)',
      'different amount',
    ]);
    expect([seen(2), why(2)]).toEqual([
      'Internal transfer from Flat Two · Conto to Flat One · Conto',
      'no purpose remembered between these two accounts in this direction',
    ]);
    expect(why(3)).toBe('different rules remembered for this counterparty');
    expect(button('Choose the months').getAttribute('aria-label')).toBe(
      'Choose the months of the bank transfer of 05/11/2026 for € 960,00',
    );
    expect(button('Match').getAttribute('aria-label')).toBe('Match to Fibre bill · October 2026');
    expect(button('Not this bill')).toBeDefined();
    expect(button('Classify').getAttribute('aria-label')).toBe(
      'Classify the transaction of 13/11/2026 for - € 120,00',
    );
    expect(outlet.querySelector('.selection-count')?.textContent).toBe('No transaction selected');
    expect(OUTGOING_KINDS.condominio).toBe('Building fees');
    expect(EXCLUDE_REASONS.doppione).toBe('Duplicate');
  });

  it('several tenants who may have paid are listed with «or»', () => {
    input.rows = [
      {
        ...income,
        proposal: {
          ...income.proposal,
          reason: 'multi-tenant',
          tenants: [
            { id: 't-1', name: 'Tenant One' },
            { id: 't-2', name: 'Tenant Two' },
            { id: 't-3', name: 'Tenant Three' },
          ],
        },
      } as MovementRow,
    ];
    draw();
    expect([seen(0), why(0)]).toEqual([
      'Tenant to choose',
      'Tenant One, Tenant Two or Tenant Three\nthe payer pays for several tenants',
    ]);
  });

  it('proposes the months and says what they take, in English', async () => {
    draw();
    button('Choose the months').click();
    await flush();
    expect(effect().querySelector('h2')?.textContent).toBe('What confirming does');
    expect([...outlet.querySelectorAll('.chip-toggle')].map((c) => c.textContent)).toEqual([
      'October 2026 · already paid',
      'November 2026',
      'December 2026',
      'January 2027',
    ]);
    expect(effect().querySelector('.list-title')?.textContent).toBe(
      '€ 960,00 = 2 months of rent and flat-rate contribution of Tenant One',
    );
    expect(effect().querySelector('label[for=ricorda-pagante]')?.textContent).toBe(
      'Remember this payer for Tenant One',
    );
    button('Confirm the proposal').click();
    await flush();
    expect(input.toast).toHaveBeenCalledWith(
      'Bank transfer recorded for Tenant One. Check November 2026: already paid.',
    );
  });

  it('classifies an outgoing in English and says the refusal of the core in English', async () => {
    input.rows = [expense];
    draw();
    button('Classify').click();
    expect(effect().querySelector('h2')?.textContent).toBe('Classify the transaction');
    expect(effect().textContent).toContain('13/11/2026 · - € 120,00 · account of Flat One');
    expect([...effect().querySelectorAll('label')].map((l) => l.textContent)).toEqual([
      'It is an F24',
      'Type *',
      'Apartment *',
      'Remember this counterparty',
    ]);
    expect(effect().querySelector('#spesa-ricorda-aiuto')?.textContent).toMatch(
      /^The other identical outgoings on this account .* If a different rule was remembered before, it ends the day before this transaction and the new one applies from then on\.$/,
    );
    const type = effect().querySelector('#spesa-tipo') as HTMLSelectElement;
    expect([...type.options].map((o) => o.textContent)).toEqual([
      'Choose the type',
      'Utilities',
      'Taxes',
      'Building fees',
      'Mortgage',
      'Other',
    ]);
    type.value = 'altro';
    type.dispatchEvent(new Event('change'));
    const flat = effect().querySelector('#spesa-appartamento') as HTMLSelectElement;
    flat.value = 'a2';
    flat.dispatchEvent(new Event('change'));
    expect(effect().querySelector('#spesa-appartamento-effetto')?.textContent).toBe(
      'It goes into «Balance between accounts»: Flat Two owes this amount to Flat One.',
    );
    button('Classify the transaction').click();
    await flush();
    expect(effect().querySelector('.banner-error')?.textContent).toBe(
      'This apartment is no longer in the group: choose another one.',
    );
  });

  it('confirms an internal transfer with its purpose and warns about repayments by hand', () => {
    input.rows = [giro];
    draw();
    button('Confirm').click();
    expect(effect().querySelector('h2')?.textContent).toBe('Confirm the internal transfer');
    const purpose = effect().querySelector('#giro-scopo') as HTMLSelectElement;
    expect([...purpose.options].map((o) => o.textContent)).toEqual([
      'Choose the purpose',
      'Repayment between accounts',
      'Mortgage',
      'Other',
    ]);
    // The «i» of «Purpose» says what each purpose does.
    expect(effect().querySelector('#giro-scopo-info')?.textContent).toContain(
      '«Mortgage»: does not touch the balance between accounts.',
    );
    expect(effect().querySelector('.giro-warning')?.textContent).toBe(
      'Note: between these two accounts there are already 2 repayments recorded by hand for the same amount (02/10/2026 and 09/10/2026). If one of them is this same internal transfer, undo it from History before confirming this one as a repayment, or confirm this one as «Other» without «Remember these two accounts»: otherwise it would count twice.',
    );
  });

  it('says in English what could not be excluded', async () => {
    draw();
    const box = outlet.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]')[1];
    if (box === undefined) throw new Error('no box');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(outlet.querySelector('.selection-count')?.textContent).toBe('1 transaction selected');
    button('Exclude with reason').click();
    await flush();
    expect(outlet.querySelector('.movements-selection [role="alert"]')?.textContent).toBe(
      'One transaction cannot be excluded: maybe it is already used elsewhere, or the folder needs checking.',
    );
  });

  it('shows an excluded transaction with its reason and the way back', () => {
    const card = excludedCard(
      {
        transactionId: 'tx-9',
        title: 'Plumber Alfa',
        date: '2026-11-13' as never,
        amount: -12000 as never,
        apartment: 'Flat One',
        reason: 'privato',
        operationId: 'op-1',
      },
      () => undefined,
    );
    expect(card.querySelector('h2')?.textContent).toBe('Excluded transaction');
    expect(card.textContent).toContain('Excluded: Private. It does not count in the data.');
    expect(card.querySelector('button')?.textContent).toBe('Send back for review');
  });
});

describe('the rows an import set aside, in English (audit BANK-1)', () => {
  it('names the list, the two actions, what the row looks like, the messages and the refusal', async () => {
    const row = {
      statementId: 'st-2',
      row: 3,
      reason: 'possible-duplicate' as const,
      apartmentName: 'Flat One',
      date: '2026-10-10' as MovementRow['date'],
      amount: -5000 as MovementRow['amount'],
      description: 'SDD GAS SPA',
      twins: [{ description: 'SDD LUCE SRL', excluded: true }],
    };
    const onDecide = vi.fn<NonNullable<MovementsInput['onDecide']>>(() =>
      Promise.resolve({ status: 'done' as const }),
    );
    input.rows = [];
    input.setAside = [row, { ...row, row: 4, reason: 'pending', twins: [] }];
    input.onDecide = onDecide;
    draw();
    const box = outlet.querySelector('[aria-label="Rows set aside"]');
    const lines = [...(box?.querySelectorAll('tbody tr') ?? [])];
    expect(box?.querySelector('.list-title')?.textContent).toBe('Rows set aside');
    expect([...(box?.querySelectorAll('th') ?? [])].map((th) => th.textContent)).toEqual([
      'Date',
      'Transaction',
      'Amount',
      'Action',
    ]);
    expect(
      [...(lines[0]?.querySelectorAll('.list-detail') ?? [])].map((x) => x.textContent),
    ).toEqual([
      'Flat One account',
      'Already in Robin, same day and amount: SDD LUCE SRL (excluded)',
    ]);
    expect(lines[1]?.textContent).toContain('Row still pending at the bank.');
    expect(
      [...(lines[0]?.querySelectorAll('button') ?? [])].map((b) => [
        b.textContent,
        b.getAttribute('aria-label'),
      ]),
    ).toEqual([
      ['Keep', 'Keep the row of 10/10/2026 for - € 50,00: SDD GAS SPA'],
      ['Exclude', 'Exclude the row of 10/10/2026 for - € 50,00: SDD GAS SPA'],
    ]);
    expect(
      [...(box?.querySelectorAll('[role=tooltip] .legend-paragraph') ?? [])].map(
        (p) => p.textContent,
      ),
    ).toEqual([
      'While importing a bank statement, Robin set these rows aside: they have the same account, day and amount as a transaction it already has, or the bank still marks them as pending.',
      '«Keep»: it is another transaction, and Robin records it. «Exclude»: it is the same transaction, and the row is not recorded.',
      'Kept by mistake: exclude the transaction the row wrote, with «Exclude with reason» and the reason «Duplicate»; if it is already matched or classified, first undo that confirmation from History.',
      'Excluded by mistake: undo the import of the bank statement from History and import it again; if some of its transactions are already confirmed, those confirmations must be undone first. A later bank statement with the same row also brings it back here.',
    ]);
    expect(box?.querySelector('p.muted')?.textContent).toBe('«Keep» and «Exclude» have no «Undo».');
    button('Keep').click();
    await flush();
    expect(onDecide.mock.calls).toEqual([[row, 'keep']]);
    expect(input.toast.mock.calls).toEqual([['Row kept: the transaction has been recorded.']]);
    // After a write the page is drawn again (`onDone`): here by hand.
    draw();
    onDecide.mockResolvedValue({ status: 'refused', reason: 'not-decidable' });
    button('Exclude').click();
    await flush();
    expect(outlet.querySelector('.set-aside tbody [role=alert]')?.textContent).toBe(
      'This row no longer needs a decision: reload the page.',
    );
    onDecide.mockResolvedValue({ status: 'done' });
    button('Exclude').click();
    await flush();
    expect(input.toast.mock.calls.at(-1)).toEqual(['Row excluded.']);
  });
});
