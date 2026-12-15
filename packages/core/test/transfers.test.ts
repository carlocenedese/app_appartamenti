import { describe, expect, it } from 'vitest';
import {
  AccountSchema,
  BankTransactionSchema,
  NAME_LEG_DAYS,
  TRANSFER_LEG_DAYS,
  TransferSchema,
  cents,
  reconcileTransfers,
} from '../src/index';
import type { Account, BankTransaction, Transfer } from '../src/index';

// Synthetic records only: the test IBANs of fixtures/README.md (own accounts …0301, …0302, a
// supplier …0401).
const APT_A = 'IT85X0542811101000000000301';
const APT_B = 'IT58X0542811101000000000302';
const SUPPLIER = 'IT04X0542811101000000000401';
const base = { v: 1 as const, rev: 1 };

const account = (id: string, iban: string | undefined, extra = {}): Account =>
  AccountSchema.parse({
    ...base,
    id,
    apartmentId: id.replace('acc-', ''),
    label: 'Conto',
    bankProfileId: 'bp',
    ...(iban === undefined ? {} : { iban }),
    ...extra,
  });
const accounts = [account('acc-app-a', APT_A), account('acc-app-b', APT_B)];

/** A movement of `accountId`; `iban` is the counterparty's, as the statement writes it. */
const tx = (
  id: string,
  accountId: string,
  date: string,
  amount: number,
  iban?: string,
  extra = {},
): BankTransaction =>
  BankTransactionSchema.parse({
    ...base,
    id,
    apartmentId: accountId.replace('acc-', ''),
    accountId,
    date,
    amount,
    description: 'BONIFICO',
    statementHash: 's',
    ...(iban === undefined ? {} : { counterparty: { name: 'Conto', iban } }),
    ...extra,
  });

const transfer = (id: string, extra: Record<string, unknown> = {}): Transfer =>
  TransferSchema.parse({
    ...base,
    id,
    fromAccountId: 'acc-app-b',
    toAccountId: 'acc-app-a',
    amount: 20000,
    date: '2027-03-01',
    outTransactionId: id.replace('tr-', ''),
    purpose: 'saldo',
    source: 'confirmed',
    ...extra,
  });

const run = (transactions: BankTransaction[], transfers: Transfer[] = [], used: string[] = []) =>
  reconcileTransfers({ byHand: new Set(), accounts, transactions, transfers, used: new Set(used) });

// −200,00 € from the account of Appartamento B, the IBAN of Appartamento A written with spaces and small letters.
const out = (date = '2027-04-02', id = 'o') =>
  tx(id, 'acc-app-b', date, -20000, 'it85 x054 2811 1010 0000 0000 301');
const inn = (date: string, id = 'i') => tx(id, 'acc-app-a', date, 20000);

describe('reconcileTransfers: the legs (plan 3c, task 5)', () => {
  it('pairs the outgoing with the incoming of the other account within 5 days', () => {
    expect(TRANSFER_LEG_DAYS).toBe(5);
    expect(run([out(), inn('2027-04-07')])).toEqual({
      transfers: [],
      dropped: [],
      completed: [],
      proposals: [
        {
          id: 'p-giro-o',
          transactionId: 'o',
          fromAccountId: 'acc-app-b',
          toAccountId: 'acc-app-a',
          legIds: ['i'],
          reason: 'new-pair',
        },
      ],
    });
  });

  it.each([
    ['2027-04-07', ['i']],
    ['2027-04-08', []],
    ['2027-03-28', ['i']],
    ['2027-03-27', []],
  ])('an incoming on %s: legs %j (5 days yes, 6 no, both ways)', (date, legIds) => {
    expect(run([out(), inn(date)]).proposals).toMatchObject([{ id: 'p-giro-o', legIds }]);
  });

  it.each([
    ['2027-12-30', '2028-01-03', ['i']],
    ['2027-12-30', '2028-01-04', ['i']],
    ['2027-12-30', '2028-01-05', []],
    ['2028-01-03', '2027-12-29', ['i']],
    ['2028-01-03', '2027-12-28', []],
  ])('across the year: out %s, in %s: legs %j', (outDate, inDate, legIds) => {
    expect(run([out(outDate), inn(inDate)]).proposals).toMatchObject([{ legIds }]);
  });

  it('several candidate legs: several-legs, sorted, never linked by themselves', () => {
    const result = run([out(), inn('2027-04-04', 'i2'), inn('2027-04-03', 'i1')]);
    expect(result.transfers).toEqual([]);
    expect(result.proposals).toEqual([
      expect.objectContaining({ id: 'p-giro-o', legIds: ['i1', 'i2'], reason: 'several-legs' }),
    ]);
  });

  it('the same amount with the same sign, another amount or the same account is no leg', () => {
    const result = run([
      out(),
      tx('same-sign', 'acc-app-a', '2027-04-03', -20000),
      tx('other-amount', 'acc-app-a', '2027-04-03', 20001),
      tx('same-account', 'acc-app-b', '2027-04-03', 20000),
    ]);
    expect(result.proposals).toMatchObject([{ id: 'p-giro-o', legIds: [] }]);
  });

  it('an incoming with the IBAN of the other account: from the other account, one leg is enough', () => {
    expect(run([tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B)]).proposals).toEqual([
      {
        id: 'p-giro-i',
        transactionId: 'i',
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        legIds: [],
        reason: 'new-pair',
      },
    ]);
  });

  it('outgoings first: a movement taken as a leg is no candidate any more', () => {
    // Both legs name the other account; the incoming comes first by date, the outgoing first by sign.
    const result = run([tx('i', 'acc-app-a', '2027-04-01', 20000, APT_B), out()]);
    expect(result.proposals.map((p) => [p.id, p.legIds])).toEqual([['p-giro-o', ['i']]]);
  });

  it('two outgoings and one incoming: the earlier outgoing takes it, by date then id', () => {
    const result = run([out('2027-04-03', 'o2'), out('2027-04-02', 'o1'), inn('2027-04-04')]);
    expect(result.proposals.map((p) => [p.id, p.legIds])).toEqual([
      ['p-giro-o1', ['i']],
      ['p-giro-o2', []],
    ]);
  });

  it('never a transfer: a supplier, a wrong check digit, a name with no holder known, its own account', () => {
    const result = run([
      tx('supplier', 'acc-app-b', '2027-04-02', -20000, SUPPLIER),
      // The IBAN of Appartamento A with a check digit changed: not valid, so never an own account.
      tx('wrong-check', 'acc-app-b', '2027-04-02', -20000, APT_A.replace('IT85', 'IT86')),
      tx('name-only', 'acc-app-b', '2027-04-02', -20000, undefined, {
        counterparty: { name: 'Conto Appartamento A' },
      }),
      // The spaced form of the brief has one 0 too many (28 characters): not the same IBAN.
      tx('extra-zero', 'acc-app-b', '2027-04-02', -20000, 'it85 x054 2811 1010 0000 0000 0301'),
      tx('own', 'acc-app-b', '2027-04-02', -20000, APT_B),
      tx('zero', 'acc-app-b', '2027-04-02', 0, APT_A),
      inn('2027-04-03'),
    ]);
    expect(result).toEqual({ transfers: [], completed: [], dropped: [], proposals: [] });
  });

  it('skips deleted or used movements, movements without a live account and deleted accounts', () => {
    expect(run([out('2027-04-02', 'gone')].map((t) => ({ ...t, deleted: true })))).toEqual({
      transfers: [],
      dropped: [],
      completed: [],
      proposals: [],
    });
    expect(run([out()], [], ['o']).proposals).toEqual([]);
    expect(run([out(), inn('2027-04-03')], [], ['i']).proposals).toMatchObject([{ legIds: [] }]);
    expect(run([out(), { ...inn('2027-04-03', 'i-gone'), deleted: true }]).proposals).toMatchObject(
      [{ legIds: [] }],
    );
    expect(run([{ ...out(), accountId: undefined }]).proposals).toEqual([]);
    const closed = [accounts[0] as Account, { ...(accounts[1] as Account), deleted: true }];
    expect(
      reconcileTransfers({
        byHand: new Set(),
        accounts: closed,
        transactions: [out(), tx('to-closed', 'acc-app-a', '2027-04-02', -100, APT_B)],
        transfers: [],
        used: new Set(),
      }).proposals,
    ).toEqual([]);
  });
});

describe('reconcileTransfers: completing a transfer with one leg (fix round 1)', () => {
  // Confirmed with the incoming of Appartamento A only; the statement of Appartamento B comes in later.
  const half = (extra: Record<string, unknown> = {}) =>
    transfer('tr-i', {
      outTransactionId: undefined,
      inTransactionId: 'i',
      date: '2027-04-07',
      ...extra,
    });
  const later = (transactions: BankTransaction[], transfers: Transfer[] = [half()]) =>
    run([inn('2027-04-07'), ...transactions], transfers, ['i']);

  it('the missing outgoing completes it: no new transfer, no proposal', () => {
    expect(later([out('2027-04-02')])).toEqual({
      transfers: [],
      dropped: [],
      completed: [
        {
          id: 'tr-i',
          v: 1,
          rev: 1,
          fromAccountId: 'acc-app-b',
          toAccountId: 'acc-app-a',
          amount: 20000,
          date: '2027-04-07',
          outTransactionId: 'o',
          inTransactionId: 'i',
          purpose: 'saldo',
          source: 'confirmed',
        },
      ],
      proposals: [],
    });
  });

  it('a missing incoming completes a transfer with the outgoing only, one-off too', () => {
    const outOnly = transfer('tr-o', { oneOff: true, date: '2027-04-02' });
    const result = run([out(), tx('i', 'acc-app-a', '2027-04-07', 20000, APT_B)], [outOnly], ['o']);
    expect(result.completed).toEqual([
      expect.objectContaining({ id: 'tr-o', outTransactionId: 'o', inTransactionId: 'i' }),
    ]);
    expect(result.transfers).toEqual([]);
    expect(result.proposals).toEqual([]);
  });

  it.each([
    ['6 days before', [out('2027-04-01')], [half()]],
    ['another amount', [{ ...out('2027-04-02'), amount: cents(-20001) }], [half()]],
    [
      'the other direction',
      [out('2027-04-02')],
      [half({ fromAccountId: 'acc-app-a', toAccountId: 'acc-app-b' })],
    ],
    ['a transfer with both legs', [out('2027-04-02')], [half({ outTransactionId: 'x' })]],
    ['a deleted transfer', [out('2027-04-02')], [half({ deleted: true })]],
  ])('not completed with %s', (_, transactions, transfers) => {
    expect(later(transactions as BankTransaction[], transfers as Transfer[]).completed).toEqual([]);
  });

  it('5 days is still the window, across the year too', () => {
    const across = half({ date: '2028-01-03' });
    const result = run([{ ...inn('2028-01-03'), id: 'i' }, out('2027-12-29')], [across], ['i']);
    expect(result.completed).toHaveLength(1);
  });

  it('an earlier movement is no late leg of a half another completes in time', () => {
    const far = half({ date: '2027-03-20' });
    const result = run(
      [{ ...inn('2027-03-20'), id: 'i' }, { ...out('2027-03-01'), id: 'early' }, out('2027-03-21')],
      [far],
      ['i'],
    );
    expect(result.completed).toMatchObject([{ id: far.id, outTransactionId: 'o' }]);
    expect(result.proposals.filter((p) => p.reason === 'late-leg')).toEqual([]);
    // Two halves and one in time: the other is asked, never a second automatic transfer.
    const remembered = transfer('tr-old', { date: '2027-01-01', inTransactionId: 'x' });
    const early = { ...out('2027-03-01'), id: 'early' };
    const two = run(
      [early, out('2027-03-21')],
      [remembered, far, half({ id: 'tr-b', date: '2027-03-19' })],
    );
    expect(two.transfers).toEqual([]);
    expect(two.proposals).toMatchObject([{ transactionId: 'early', reason: 'late-leg' }]);
    // The one in time was taken off by hand: both are asked.
    const undone = reconcileTransfers({
      byHand: new Set(),
      accounts,
      transactions: [early, out('2027-03-21')],
      transfers: [remembered, far],
      used: new Set<string>(),
      undone: new Set(['o']),
    });
    expect(undone.transfers).toEqual([]);
    expect(undone.proposals.map((p) => p.reason).sort()).toEqual(['late-leg', 'undone']);
  });

  it('come later than 5 days: a proposal to complete it, never automatic (plan 67)', () => {
    const remembered = transfer('tr-old', { date: '2027-01-01', inTransactionId: 'x' });
    const far = half({ date: '2027-03-20' });
    const result = run(
      [{ ...inn('2027-03-20'), id: 'i' }, out('2027-04-02')],
      [remembered, far, half({ id: 'tr-older', date: '2027-01-02' })],
      ['i'],
    );
    expect(result.transfers).toEqual([]);
    expect(result.completed).toEqual([]);
    expect(result.proposals).toMatchObject([
      { id: 'p-giro-o', reason: 'late-leg', completes: far.id, legIds: [], purpose: far.purpose },
    ]);
    // With its own leg it is another transfer: automatic as before.
    const own = run([out('2027-04-02'), inn('2027-04-03', 'i2')], [remembered, far]);
    expect(own.transfers).toMatchObject([{ outTransactionId: 'o', inTransactionId: 'i2' }]);
  });

  it('one transfer is completed once: a second outgoing is a candidate as usual', () => {
    const result = later([out('2027-04-02', 'o1'), out('2027-04-03', 'o2')]);
    expect(result.completed.map((t) => t.outTransactionId)).toEqual(['o1']);
    expect(result.transfers.map((t) => t.id)).toEqual(['tr-o2']);
  });
});

describe('reconcileTransfers: automatic after the first confirmation (question 4)', () => {
  const may = [out('2027-05-03', 'o2'), inn('2027-05-05', 'i2')].map((t) => ({
    ...t,
    amount: t.amount < 0 ? -15000 : 15000,
  })) as BankTransaction[];

  it('the same pair and direction, one purpose: an automatic transfer with its two legs', () => {
    expect(run(may, [transfer('tr-o')])).toEqual({
      transfers: [
        {
          id: 'tr-o2',
          fromAccountId: 'acc-app-b',
          toAccountId: 'acc-app-a',
          amount: 15000,
          date: '2027-05-03',
          outTransactionId: 'o2',
          inTransactionId: 'i2',
          purpose: 'saldo',
          source: 'auto',
        },
      ],
      completed: [],
      dropped: [],
      proposals: [],
    });
  });

  it('an automatic transfer with one leg only, from the incoming: dated on it', () => {
    const only = tx('i3', 'acc-app-a', '2027-06-01', 9000, APT_B);
    expect(run([only], [transfer('tr-o', { purpose: 'mutuo' })]).transfers).toEqual([
      {
        id: 'tr-i3',
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        amount: 9000,
        date: '2027-06-01',
        inTransactionId: 'i3',
        purpose: 'mutuo',
        source: 'auto',
      },
    ]);
  });

  it('the other direction, a one-off, an automatic or deleted transfer: still new-pair', () => {
    const back = [tx('b', 'acc-app-a', '2027-05-03', -15000, APT_B)];
    expect(run(back, [transfer('tr-o')]).proposals).toMatchObject([{ reason: 'new-pair' }]);
    for (const extra of [
      { oneOff: true as const },
      { source: 'auto' as const },
      { deleted: true },
    ]) {
      const result = run(may, [transfer('tr-o', extra)]);
      expect(result.transfers).toEqual([]);
      expect(result.proposals).toMatchObject([{ id: 'p-giro-o2', reason: 'new-pair' }]);
      expect(result.proposals[0]).not.toHaveProperty('purpose');
    }
  });

  it('two purposes for the pair: purpose-conflict, without a purpose', () => {
    const result = run(may, [transfer('tr-o'), transfer('tr-x', { purpose: 'altro' })]);
    expect(result.transfers).toEqual([]);
    expect(result.proposals).toEqual([
      expect.objectContaining({ id: 'p-giro-o2', legIds: ['i2'], reason: 'purpose-conflict' }),
    ]);
    expect(result.proposals[0]).not.toHaveProperty('purpose');
  });

  it('several legs on a known pair: several-legs with the purpose of the pair', () => {
    const extra = tx('i2b', 'acc-app-a', '2027-05-06', 15000);
    expect(run([...may, extra], [transfer('tr-o')])).toEqual({
      transfers: [],
      dropped: [],
      completed: [],
      proposals: [expect.objectContaining({ reason: 'several-legs', purpose: 'saldo' })],
    });
  });

  it('an automatic transfer takes its leg: no second candidate on it', () => {
    const both = [
      { ...(may[0] as BankTransaction) },
      tx('i2', 'acc-app-a', '2027-05-05', 15000, APT_B),
    ];
    const result = run(both, [transfer('tr-o')]);
    expect(result.transfers.map((t) => t.id)).toEqual(['tr-o2']);
    expect(result.proposals).toEqual([]);
  });
});

describe('reconcileTransfers: without the IBAN, by amount, days and holder (R517)', () => {
  // Both accounts are only known as accounts of the group: the statement has no IBAN.
  const apartments = [
    { id: 'app-a', locatore: 'Locatore Uno' },
    { id: 'app-b', locatore: 'Locatore Due' },
    { id: 'app-c', locatore: 'Locatore Uno' },
  ];
  const three = [...accounts, account('acc-app-c', undefined)];
  const named = (id: string, accountId: string, date: string, amount: number, name?: string) =>
    tx(
      id,
      accountId,
      date,
      amount,
      undefined,
      name === undefined ? {} : { counterparty: { name } },
    );
  // −200,00 € from Appartamento B to the holder of Appartamento A, and its incoming the day after.
  const out2 = (date = '2027-04-02', id = 'o') =>
    named(id, 'acc-app-b', date, -20000, 'LOCATORE UNO');
  const in2 = (date = '2027-04-03', id = 'i') =>
    named(id, 'acc-app-a', date, 20000, 'Due Locatore');
  const byName = (
    transactions: BankTransaction[],
    transfers: Transfer[] = [],
    extra: {
      accounts?: Account[];
      undone?: string[];
      apartments?: { id: string; locatore: string }[];
    } = {},
  ) =>
    reconcileTransfers({
      byHand: new Set(),
      accounts: extra.accounts ?? accounts,
      apartments: extra.apartments ?? apartments,
      transactions,
      transfers,
      used: new Set(),
      ...(extra.undone === undefined ? {} : { undone: new Set(extra.undone) }),
    });

  it('a new pair is a proposal with its leg, from the outgoing', () => {
    expect(NAME_LEG_DAYS).toBe(4);
    expect(byName([in2(), out2()])).toEqual({
      transfers: [],
      dropped: [],
      completed: [],
      proposals: [
        {
          id: 'p-giro-o',
          transactionId: 'o',
          fromAccountId: 'acc-app-b',
          toAccountId: 'acc-app-a',
          legIds: ['i'],
          reason: 'new-pair',
        },
      ],
    });
  });

  it.each([
    ['2027-04-06', ['p-giro-o']],
    ['2027-04-07', []],
    ['2027-03-29', ['p-giro-o']],
    ['2027-03-28', []],
  ])('an incoming on %s: %j (4 days yes, 5 no, both ways)', (date, ids) => {
    expect(byName([out2(), in2(date)]).proposals.map((p) => p.id)).toEqual(ids);
  });

  it('a remembered pair with one leg: an automatic transfer with its purpose', () => {
    expect(byName([out2(), in2()], [transfer('tr-x', { purpose: 'mutuo' })]).transfers).toEqual([
      {
        id: 'tr-o',
        fromAccountId: 'acc-app-b',
        toAccountId: 'acc-app-a',
        amount: 20000,
        date: '2027-04-02',
        outTransactionId: 'o',
        inTransactionId: 'i',
        purpose: 'mutuo',
        source: 'auto',
      },
    ]);
    // Taken off by hand before: asked again, never automatic.
    const undone = byName([out2(), in2()], [transfer('tr-x')], { undone: ['o'] });
    expect(undone.transfers).toEqual([]);
    expect(undone.proposals).toMatchObject([{ id: 'p-giro-o', legIds: ['i'], reason: 'undone' }]);
  });

  it('several legs on the other account: several-legs, never automatic', () => {
    const result = byName([out2(), in2(), in2('2027-04-04', 'i2')], [transfer('tr-x')]);
    expect(result.transfers).toEqual([]);
    expect(result.proposals).toMatchObject([
      { id: 'p-giro-o', legIds: ['i', 'i2'], reason: 'several-legs', purpose: 'saldo' },
    ]);
  });

  it('legs on two other accounts: Robin cannot tell which, so no transfer', () => {
    const toC = named('ic', 'acc-app-c', '2027-04-03', 20000, 'Locatore Due');
    expect(byName([out2(), in2(), toC], [], { accounts: three })).toEqual({
      transfers: [],
      dropped: [],
      completed: [],
      proposals: [],
    });
  });

  it('a name fits any owner of the group, either way round (review C1)', () => {
    // An account holder is an owner as well as every landlord.
    const held = [account('acc-app-a', APT_A, { holder: 'Mario Rossi' }), accounts[1] as Account];
    const toMario = named('o', 'acc-app-b', '2027-04-02', -20000, 'ROSSI MARIO');
    expect(byName([toMario, in2()], [], { accounts: held }).proposals).toHaveLength(1);
    expect(byName([out2(), in2()], [], { accounts: held }).proposals).toHaveLength(1);
    // Two co-owners as landlord, the bank prints one of them.
    const both = [
      { id: 'app-a', locatore: 'Anna Rossi e Bruno Rossi' },
      { id: 'app-b', locatore: 'Bruno Rossi' },
    ];
    const toAnna = named('o', 'acc-app-b', '2027-04-02', -20000, 'ANNA ROSSI');
    const fromBruno = named('i', 'acc-app-a', '2027-04-03', 20000, 'ROSSI BRUNO');
    expect(byName([toAnna, fromBruno], [], { apartments: both }).proposals).toMatchObject([
      { id: 'p-giro-o', legIds: ['i'], reason: 'new-pair' },
    ]);
    // The other co-owner printed for the account, landlord of another apartment; a middle name.
    const one = [
      { id: 'app-a', locatore: 'Anna Rossi' },
      { id: 'app-b', locatore: 'Bruno Rossi' },
    ];
    const toBruno = named('o', 'acc-app-b', '2027-04-02', -20000, 'BRUNO MARIA ROSSI');
    expect(byName([toBruno, fromBruno], [], { apartments: one }).proposals).toHaveLength(1);
  });

  it('a remembered pair: one incoming between two outgoings is asked, never automatic (review I1)', () => {
    const result = byName(
      [out2('2027-04-02', 'o1'), out2('2027-04-04', 'o2'), in2()],
      [transfer('tr-x')],
    );
    expect(result.transfers).toEqual([]);
    expect(result.proposals).toMatchObject([
      { id: 'p-giro-o1', legIds: ['i'], reason: 'several-legs', purpose: 'saldo' },
    ]);
  });

  it('one side without a name is enough; neither, or another name, is no transfer', () => {
    const bare = named('o', 'acc-app-b', '2027-04-02', -20000);
    expect(byName([bare, in2()]).proposals).toHaveLength(1);
    expect(byName([bare, named('i', 'acc-app-a', '2027-04-03', 20000)]).proposals).toEqual([]);
    // An outgoing to a supplier and the rent of a new tenant, the pair remembered: nothing.
    const rent = named('i', 'acc-app-a', '2027-04-02', 20000, 'Luca Verdi');
    const supplier = named('o', 'acc-app-b', '2027-04-02', -20000, 'Fornitore Inventato');
    expect(byName([supplier, rent], [transfer('tr-x')])).toEqual({
      transfers: [],
      dropped: [],
      completed: [],
      proposals: [],
    });
    expect(byName([out2(), rent], [transfer('tr-x')]).proposals).toEqual([]);
  });

  it('an IBAN that is no account of the group never pairs by name', () => {
    const paid = tx('o', 'acc-app-b', '2027-04-02', -20000, undefined, {
      counterparty: { name: 'Locatore Uno', iban: SUPPLIER },
    });
    expect(byName([paid, in2()]).proposals).toEqual([]);
  });
});

describe('reconcileTransfers: a repayment recorded by hand takes its statement transfer (#43)', () => {
  // € 300,00 from Appartamento B to Appartamento A, written by hand on 3 March 2026.
  const manual = (id = 'tr-m', date = '2026-03-03', extra: Record<string, unknown> = {}) =>
    TransferSchema.parse({
      ...base,
      id,
      fromAccountId: 'acc-app-b',
      toAccountId: 'acc-app-a',
      amount: 30000,
      date,
      purpose: 'saldo',
      source: 'manual',
      ...extra,
    });
  const out3 = (date = '2026-03-05', id = 'o') => tx(id, 'acc-app-b', date, -30000, APT_A);
  const in3 = (date = '2026-03-05', id = 'i', iban?: string) =>
    tx(id, 'acc-app-a', date, 30000, iban);
  // The pair is remembered: a confirmed transfer of January.
  const remembered = (purpose = 'saldo') =>
    transfer('tr-old', { date: '2026-01-10', outTransactionId: 'old', purpose });
  const link = (
    transactions: BankTransaction[],
    transfers: Transfer[],
    extra: { used?: string[]; undone?: string[]; byHand?: string[] } = {},
  ) =>
    reconcileTransfers({
      accounts,
      transactions,
      transfers,
      used: new Set(extra.used ?? []),
      undone: new Set(extra.undone ?? []),
      byHand: new Set(extra.byHand ?? []),
    });
  const linked = (extra: Record<string, unknown>): Transfer => ({
    ...manual(),
    ...extra,
    source: 'auto',
  });

  it.each([
    ['a remembered pair', [remembered()]],
    ['a pair never seen', []],
  ])('%s: the repayment takes both legs, its date and purpose stay', (_, known) => {
    expect(link([out3(), in3()], [manual(), ...known])).toEqual({
      transfers: [],
      completed: [
        {
          ...manual(),
          outTransactionId: 'o',
          inTransactionId: 'i',
          source: 'auto',
          date: '2026-03-03',
        },
      ],
      dropped: [],
      proposals: [],
    });
  });

  it('D1 A: 5 days either way, the nearest by date, never a movement taken back', () => {
    // On 20 March: as before, a new transfer to confirm.
    const late = link([out3('2026-03-20'), in3('2026-03-20')], [manual()]);
    expect(late.completed).toEqual([]);
    expect(late.proposals).toMatchObject([{ transactionId: 'o', reason: 'new-pair' }]);
    expect(link([out3('2026-02-26'), in3('2026-02-26')], [manual()]).completed).toEqual([
      linked({ outTransactionId: 'o', inTransactionId: 'i' }),
    ]);
    // Two repayments: the one of 4 March, nearer to the 5th.
    const two = link([out3(), in3()], [manual(), manual('tr-m2', '2026-03-04')]);
    expect(two.completed).toEqual([
      {
        ...manual('tr-m2', '2026-03-04'),
        outTransactionId: 'o',
        inTransactionId: 'i',
        source: 'auto',
      },
    ]);
    // On the same day, the first by id.
    expect(
      link([out3(), in3()], [manual('tr-z'), manual('tr-b')]).completed.map((t) => t.id),
    ).toEqual(['tr-b']);
    // Taken back by hand, the movement or its leg: to confirm, never linked again.
    for (const undone of [['o'], ['i']]) {
      const back = link([out3(), in3()], [manual()], { undone });
      expect(back.completed).toEqual([]);
      expect(back.proposals).toMatchObject([{ transactionId: 'o', reason: 'undone' }]);
    }
  });

  it('two legs possible: the several-legs proposal of today, nothing linked', () => {
    const result = link([out3(), in3(), in3('2026-03-06', 'i2')], [manual()]);
    expect(result.completed).toEqual([]);
    expect(result.proposals).toMatchObject([
      { transactionId: 'o', legIds: ['i', 'i2'], reason: 'several-legs' },
    ]);
  });

  it('only the statement of Appartamento A: linked by its incoming, completed by the outgoing later', () => {
    const first = link([in3('2026-03-05', 'i', APT_B)], [manual()]);
    expect(first).toEqual({
      transfers: [],
      completed: [linked({ inTransactionId: 'i' })],
      dropped: [],
      proposals: [],
    });
    const stored = TransferSchema.parse(first.completed[0]);
    const next = link([in3('2026-03-05', 'i', APT_B), out3()], [stored], {
      used: ['i'],
      byHand: ['tr-m'],
    });
    expect(next).toEqual({
      transfers: [],
      completed: [{ ...stored, outTransactionId: 'o' }],
      dropped: [],
      proposals: [],
    });
  });

  it('both legs in one run, more than 5 days apart: each within 5 days of the repayment', () => {
    // Outgoings come first: the one of 28 February takes the repayment, the incoming of 8 March completes it.
    expect(
      link([in3('2026-03-08', 'i', APT_B), out3('2026-02-28')], [manual(), remembered()]),
    ).toEqual({
      transfers: [],
      completed: [linked({ outTransactionId: 'o', inTransactionId: 'i' })],
      dropped: [],
      proposals: [],
    });
  });

  it('D3 A: a pair remembered as mutuo links too, with the purpose written by hand', () => {
    expect(link([out3(), in3()], [manual(), remembered('mutuo')]).completed).toEqual([
      linked({ outTransactionId: 'o', inTransactionId: 'i', purpose: 'saldo' }),
    ]);
  });

  it('without the IBAN (R517): the name of user1 on both sides links both legs; one statement does not', () => {
    const apartments = [
      { id: 'app-a', locatore: 'user1' },
      { id: 'app-b', locatore: 'user1' },
    ];
    const named = (id: string, accountId: string, date: string, amount: number) =>
      tx(id, accountId, date, amount, undefined, { counterparty: { name: 'USER1' } });
    const legs = [
      named('o', 'acc-app-b', '2026-03-04', -30000),
      named('i', 'acc-app-a', '2026-03-05', 30000),
    ];
    const byName = (transactions: BankTransaction[]) =>
      reconcileTransfers({
        byHand: new Set(),
        accounts,
        apartments,
        transactions,
        transfers: [manual()],
        used: new Set(),
      });
    expect(byName(legs).completed).toEqual([
      linked({ outTransactionId: 'o', inTransactionId: 'i' }),
    ]);
    // Limit: one statement only, nothing tells where the money went.
    expect(byName(legs.slice(0, 1))).toEqual({
      transfers: [],
      completed: [],
      dropped: [],
      proposals: [],
    });
  });

  describe('D2 B: the doubles already recorded', () => {
    const auto = (source = 'auto') =>
      transfer('tr-x', {
        amount: 30000,
        date: '2026-03-04',
        outTransactionId: 'o',
        inTransactionId: 'i',
        source,
      });

    it('an automatic transfer: the repayment takes its legs and it is dropped', () => {
      expect(link([out3('2026-03-04'), in3()], [manual(), auto()], { used: ['o', 'i'] })).toEqual({
        transfers: [],
        completed: [linked({ outTransactionId: 'o', inTransactionId: 'i' })],
        dropped: [auto()],
        proposals: [],
      });
    });

    it('a double with one leg: the other leg, come in the same run, completes the repayment', () => {
      const half = transfer('tr-x', {
        amount: 30000,
        date: '2026-03-05',
        outTransactionId: undefined,
        inTransactionId: 'i',
        source: 'auto',
      });
      expect(link([in3(), out3()], [manual(), remembered(), half], { used: ['i'] })).toEqual({
        transfers: [],
        completed: [linked({ outTransactionId: 'o', inTransactionId: 'i' })],
        dropped: [half],
        proposals: [],
      });
    });

    it('two automatic halves of the same money: the repayment takes both legs, both dropped (M5)', () => {
      const outHalf = transfer('tr-x', {
        amount: 30000,
        date: '2026-03-04',
        outTransactionId: 'o',
        source: 'auto',
      });
      const inHalf = transfer('tr-y', {
        amount: 30000,
        date: '2026-03-05',
        outTransactionId: undefined,
        inTransactionId: 'i',
        source: 'auto',
      });
      expect(
        link([out3('2026-03-04'), in3()], [manual(), outHalf, inHalf], { used: ['o', 'i'] }),
      ).toEqual({
        transfers: [],
        completed: [linked({ outTransactionId: 'o', inTransactionId: 'i' })],
        dropped: [outHalf, inHalf],
        proposals: [],
      });
    });

    it('a merge the person took back (its legs undone) is not made again (M3)', () => {
      const result = link([out3('2026-03-04'), in3()], [manual(), auto()], {
        used: ['o', 'i'],
        undone: ['o', 'i'],
      });
      expect([result.completed, result.dropped]).toEqual([[], []]);
    });

    it('a confirmed transfer, or one more than 5 days off, is left as it is', () => {
      const confirmed = link([out3('2026-03-04'), in3()], [manual(), auto('confirmed')], {
        used: ['o', 'i'],
      });
      expect([confirmed.completed, confirmed.dropped]).toEqual([[], []]);
      const far = link([out3('2026-03-04'), in3()], [manual('tr-m', '2026-02-26'), auto()], {
        used: ['o', 'i'],
      });
      expect([far.completed, far.dropped]).toEqual([[], []]);
    });

    it('a repayment linked already is no automatic transfer: a second repayment changes nothing', () => {
      const done = linked({ outTransactionId: 'o', inTransactionId: 'i' });
      const result = link([out3(), in3()], [done, manual('tr-m2', '2026-03-04')], {
        used: ['o', 'i'],
        byHand: ['tr-m'],
      });
      expect([result.completed, result.dropped, result.transfers]).toEqual([[], [], []]);
    });
  });
});

describe('TransferSchema (plan 3c, task 5)', () => {
  const valid = {
    ...base,
    id: 'tr-o',
    fromAccountId: 'acc-app-b',
    toAccountId: 'acc-app-a',
    amount: 20000,
    date: '2027-04-02',
    outTransactionId: 'o',
    purpose: 'saldo',
    source: 'confirmed',
  };
  it('accepts a transfer with one or two legs, and a manual one without', () => {
    expect(TransferSchema.safeParse(valid).success).toBe(true);
    expect(TransferSchema.safeParse({ ...valid, inTransactionId: 'i', oneOff: true }).success).toBe(
      true,
    );
    const manual = { ...valid, outTransactionId: undefined, source: 'manual' };
    expect(TransferSchema.safeParse(manual).success).toBe(true);
  });
  it.each([
    ['the same account', { toAccountId: 'acc-app-b' }],
    ['an amount of zero', { amount: 0 }],
    ['a negative amount', { amount: -1 }],
    ['manual with a movement', { source: 'manual' }],
    ['confirmed without a movement', { outTransactionId: undefined }],
    ['oneOff false', { oneOff: false }],
    ['another purpose', { purpose: 'regalo' }],
  ])('refuses %s', (_, extra) => {
    expect(TransferSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
  });
});
