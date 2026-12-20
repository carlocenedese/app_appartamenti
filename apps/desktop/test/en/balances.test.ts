import { describe, expect, it, vi } from 'vitest';
import type { BalanceItem, BalancePair, Cents, ISODate } from '@bollette/core';
import { cardDetail, renderBalances } from '../../src/balances';
import { balancesView } from '../../src/balances-data';
import type { BalanceCard } from '../../src/balances-data';

const item = (over: Partial<BalanceItem>): BalanceItem =>
  ({
    date: '2026-06-16',
    kind: 'rata',
    payerApartmentId: 'a1',
    forApartmentId: 'a2',
    amount: 10000,
    refId: 'i1',
    ...over,
  }) as BalanceItem;
const view = (items: BalanceItem[], amount: number) =>
  balancesView({
    balances: {
      pairs: [
        { creditorApartmentId: 'a1', debtorApartmentId: 'gone', amount, items } as BalancePair,
      ],
      toSplit: [],
      unverified: [],
      mixedF24: [],
    },
    apartments: [{ id: 'a1', name: 'Flat One' }],
    accounts: [],
    instalments: [
      { id: 'i1', kind: 'condominio', rateIndex: 1, rateCount: 3, esercizio: '2026-27' },
      { id: 'i2', kind: 'tari', rateIndex: 3, rateCount: 3, esercizio: '2026', shared: {} },
    ] as never,
    bills: [{ id: 'b1', supplier: 'Elettra Energia', number: '123' }] as never,
    transfers: [{ id: 'tr-2', source: 'manual' }] as never,
    classes: [],
    imuYears: [],
  });
const card = (over: Partial<BalanceCard>): BalanceCard =>
  ({
    creditorId: 'a1',
    debtorId: 'a2',
    creditor: 'Flat One',
    debtor: 'Flat Two',
    amount: 0,
    oneWay: false,
    lines: [],
    ...over,
  }) as BalanceCard;

describe('«Saldo tra conti» in English', () => {
  it('names the items of a pair', () => {
    const [found] = view(
      [
        item({ refId: 'i1', forApartmentId: 'gone' }),
        item({ refId: 'i2', forApartmentId: 'gone' }),
        item({ kind: 'bolletta', refId: 'b1', forApartmentId: 'gone' }),
        item({ kind: 'giroconto', refId: 'tr-2', amount: -100 as Cents }),
        item({ kind: 'commissione', refId: 'x' }),
        item({ kind: 'uscita', refId: 'y', amount: -50 as Cents }),
      ],
      100,
    ).cards;
    expect(found?.debtor).toBe('Apartment no longer in the group');
    expect(found?.lines.map((l) => [l.title, l.note])).toEqual([
      ['Refund received on the account', undefined],
      ['Bank fee', undefined],
      ['Repayment recorded by hand', undefined],
      ['Elettra Energia · No. 123', undefined],
      ['TARI · notice 3/3 2026', 'share of Apartment no longer in the group'],
      ['Building fees · instalment 1/3 2026-27', undefined],
    ]);
  });

  it('the detail of a card, singular and plural', () => {
    const line = { date: '2026-06-16' as ISODate, title: 'x', amount: 1 as Cents };
    expect(cardDetail(card({ amount: 100 as Cents, oneWay: true, lines: [line] }))).toBe(
      '1 item paid from the account of Flat One',
    );
    expect(cardDetail(card({ amount: 100 as Cents, lines: [line, line] }))).toBe(
      '2 items between the two accounts',
    );
    expect(
      cardDetail(
        card({ last: { amount: 12000 as Cents, date: '2026-09-30' as ISODate, manual: true } }),
      ),
    ).toBe('last repayment € 120,00 on 30/09/2026');
    expect(cardDetail(card({}))).toBe('no shared expenses');
    expect(cardDetail(card({ lines: [line] }))).toBe('the items cancel each other out');
  });

  it('the page, its cards and the repayment panel', () => {
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    renderBalances(outlet, {
      kind: 'ready',
      cards: [card({ amount: 100 as Cents, evenOn: '2026-01-10' as ISODate })],
      accounts: [
        { id: 'acc-1', apartmentId: 'a1', name: 'Flat One · Conto' },
        { id: 'acc-2', apartmentId: 'a2', name: 'Flat Two · Conto' },
      ],
      pending: 2,
      today: '2026-11-20' as ISODate,
      actions: { repay: vi.fn(), toast: vi.fn(), reload: vi.fn() },
    });
    expect(outlet.querySelector('h1')?.textContent).toBe('Balance between accounts');
    expect(outlet.querySelector('.balance-title')?.textContent).toBe('Flat Two owes Flat One');
    expect(outlet.textContent).toContain('2 items still to clarify: the balance may change.');
    expect(outlet.textContent).toContain('Items since nothing was owed, on 10/01/2026');
    outlet.querySelector<HTMLButtonElement>('.page-head .btn-primary')?.click();
    expect(outlet.querySelector('.payables-slot h2')?.textContent).toBe('Record repayment');
    expect(outlet.textContent).toContain('The account of the person paying back.');
    renderBalances(outlet, {
      kind: 'ready',
      cards: [],
      accounts: [],
      pending: 0,
      today: '2026-11-20' as ISODate,
      actions: { repay: vi.fn(), toast: vi.fn(), reload: vi.fn() },
    });
    expect(outlet.textContent).toContain(
      'At least two apartments are needed for a balance between accounts.',
    );
  });
});
