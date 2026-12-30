import { describe, expect, it } from 'vitest';
import {
  AccountSchema,
  BillMatchSchema,
  MATCH_WINDOW,
  StatementSchema,
  accountBalances,
  cents,
  expectedDebit,
  isoDate,
  matchId,
  matchToTransactions,
  splitSharedDebit,
  statementPeriodsOf,
  tariDebits,
  tariNote,
  tariTenantNote,
  validateMatches,
  yearMonth,
} from '../src/index';
import type {
  Account,
  BankTransaction,
  Bill,
  BillMatch,
  Instalment,
  TariDebit,
} from '../src/index';

type MatchInput = Parameters<typeof matchToTransactions>[0];

const WINDOW = { daysBefore: 5, daysAfter: 10 };
// A period covers one account only, so the tests cover the three apartments of the fixtures.
function covering(from: string, to: string): MatchInput['statementPeriods'] {
  return ['app-a', 'app-b', 'app-c'].map((apartmentId) => ({
    apartmentId,
    from: isoDate(from),
    to: isoDate(to),
  }));
}

const ALL_OF_2026 = covering('2026-01-01', '2026-12-31');

function bill(id: string, extra: Partial<Bill> = {}): Bill {
  return {
    id,
    v: 1,
    rev: 1,
    apartmentId: 'app-a',
    category: 'elettricita',
    supplier: 'Luce Srl',
    dueDate: isoDate('2026-11-10'),
    periodStart: isoDate('2026-07-01'),
    periodEnd: isoDate('2026-09-30'),
    amount: cents(21460),
    includedInConguaglio: true,
    sharedWithTenants: true,
    fileHash: `hash-${id}`,
    filePath: `bollette/${id}.pdf`,
    ...extra,
  };
}

function tx(id: string, date: string, amount: number, extra: Partial<BankTransaction> = {}) {
  const transaction: BankTransaction = {
    id,
    v: 1,
    rev: 1,
    apartmentId: 'app-a',
    date: isoDate(date),
    amount: cents(amount),
    description: 'ADDEBITO DIRETTO SDD LUCE SRL',
    statementHash: 'statement-1',
    ...extra,
  };
  return transaction;
}

function instalment(id: string, extra: Partial<Instalment> = {}): Instalment {
  return {
    id,
    v: 1,
    rev: 1,
    apartmentId: 'app-a',
    kind: 'condominio',
    esercizio: '2026-27',
    rateIndex: 1,
    rateCount: 3,
    dueDate: isoDate('2026-10-10'),
    rata: cents(15000),
    quotaProprieta: cents(2400),
    conguaglioPrec: cents(4800),
    coversFrom: yearMonth('2026-10'),
    coversTo: yearMonth('2027-01'),
    ...extra,
  };
}

function recorded(
  itemId: string,
  transactionId: string,
  amount: number,
  extra: Partial<BillMatch> = {},
): BillMatch {
  return {
    id: `rec-${itemId}-${transactionId}`,
    v: 1,
    rev: 1,
    itemType: 'bill',
    itemId,
    transactionId,
    transactionDate: isoDate('2026-11-12'),
    amount: cents(amount),
    part: 'amount',
    confirmed: true,
    by: 'manual',
    ...extra,
  };
}

function run(input: Partial<MatchInput>): ReturnType<typeof matchToTransactions> {
  return matchToTransactions({
    bills: [],
    instalments: [],
    transactions: [],
    window: WINDOW,
    statementPeriods: ALL_OF_2026,
    existing: [],
    ...input,
  });
}

// The common TARI notice of Appartamento A and Appartamento B, paid from Appartamento A's account.
function tariShared(): Instalment[] {
  const common = {
    kind: 'tari' as const,
    esercizio: '2026',
    rateIndex: 1,
    rateCount: 3,
    dueDate: isoDate('2026-03-16'),
    quotaProprieta: cents(0),
    conguaglioPrec: cents(0),
    coversFrom: yearMonth('2026-01'),
    coversTo: yearMonth('2026-04'),
  };
  return [
    instalment('tari-app-a', {
      ...common,
      apartmentId: 'app-a',
      rata: cents(9003),
      shared: { groupId: 'avviso-90000', groupTotal: cents(16500), weight: cents(9003) },
    }),
    instalment('tari-app-b', {
      ...common,
      apartmentId: 'app-b',
      paidFromApartmentId: 'app-a',
      rata: cents(7600),
      shared: { groupId: 'avviso-90000', groupTotal: cents(16500), weight: cents(7600) },
    }),
  ];
}

/** mulberry32: a tiny seeded generator, so the permutations are the same on every run. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

describe('matchToTransactions: exact matches', () => {
  it('matches a bill with the debit of the same amount inside the window', () => {
    const result = run({ bills: [bill('b1')], transactions: [tx('t1', '2026-11-12', -21460)] });
    expect(result.matches).toEqual([
      {
        id: 'm-bill-b1-amount-t1',
        v: 1,
        rev: 1,
        itemType: 'bill',
        itemId: 'b1',
        transactionId: 't1',
        transactionDate: '2026-11-12',
        amount: 21460,
        part: 'amount',
        confirmed: true,
        by: 'auto',
      },
    ]);
    expect(result.pending).toEqual([]);
    expect(result.ambiguous).toEqual([]);
    expect(result.unmatchedTransactions).toEqual([]);
    for (const match of result.matches) expect(() => BillMatchSchema.parse(match)).not.toThrow();
  });

  it('leaves a bill without debit in pending', () => {
    const result = run({ bills: [bill('b1')] });
    expect(result.matches).toEqual([]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
  });

  it('uses the due date, not the end of the period, when the bill has one', () => {
    const result = run({
      bills: [bill('b1', { dueDate: isoDate('2026-11-10'), periodEnd: isoDate('2026-09-30') })],
      transactions: [tx('t1', '2026-11-12', -21460)],
    });
    expect(result.matches.map((m) => m.transactionId)).toEqual(['t1']);
  });

  it('uses the end of the period when the bill has no due date', () => {
    const withoutDue: Bill = { ...bill('b1') };
    delete withoutDue.dueDate;
    const near = run({ bills: [withoutDue], transactions: [tx('t1', '2026-10-03', -21460)] });
    expect(near.matches).toHaveLength(1);
    const far = run({ bills: [withoutDue], transactions: [tx('t1', '2026-11-12', -21460)] });
    expect(far.matches).toEqual([]);
  });

  it('matches a credit note with an incoming credit, never with a debit', () => {
    const note = bill('nc1', { amount: cents(-3000) });
    const credited = run({ bills: [note], transactions: [tx('t1', '2026-11-10', 3000)] });
    expect(credited.matches).toHaveLength(1);
    expect(credited.matches[0]?.amount).toBe(-3000);
    const debited = run({ bills: [note], transactions: [tx('t1', '2026-11-10', -3000)] });
    expect(debited.matches).toEqual([]);
    expect(debited.pending).toEqual([{ itemType: 'bill', itemId: 'nc1' }]);
    expect(debited.unmatchedTransactions).toEqual(['t1']);
  });

  it('expects rata + conguaglioPrec for a condominium instalment, never net of the owner share', () => {
    const rata = instalment('cond-1');
    const whole = run({ instalments: [rata], transactions: [tx('t1', '2026-10-10', -19800)] });
    expect(whole.matches).toHaveLength(1);
    expect(whole.matches[0]).toMatchObject({ itemType: 'instalment', itemId: 'cond-1' });
    expect(whole.matches[0]?.amount).toBe(19800);
    for (const amount of [-19200, -15000]) {
      const other = run({ instalments: [rata], transactions: [tx('t1', '2026-10-10', amount)] });
      expect(other.matches).toEqual([]);
      expect(other.pending).toEqual([{ itemType: 'instalment', itemId: 'cond-1' }]);
    }
  });

  it('expects rata alone for a TARI instalment', () => {
    const tari = instalment('tari-app-c', {
      kind: 'tari',
      apartmentId: 'app-c',
      rata: cents(13772),
      conguaglioPrec: cents(0),
    });
    const result = run({
      instalments: [tari],
      transactions: [tx('t1', '2026-10-11', -13772, { apartmentId: 'app-c' })],
    });
    expect(result.matches).toHaveLength(1);
  });

  it('looks for a debit only on the paying account', () => {
    const rata = instalment('cond-1', { apartmentId: 'app-b', paidFromApartmentId: 'app-a' });
    const onAptB = run({
      instalments: [rata],
      transactions: [tx('t1', '2026-10-10', -19800, { apartmentId: 'app-b' })],
    });
    expect(onAptB.matches).toEqual([]);
    const onAptA = run({ instalments: [rata], transactions: [tx('t1', '2026-10-10', -19800)] });
    expect(onAptA.matches).toHaveLength(1);
  });

  it('never assigns one debit compatible with two bills of the same amount', () => {
    const result = run({
      bills: [bill('b1', { amount: cents(8830) }), bill('b2', { amount: cents(8830) })],
      transactions: [tx('t1', '2026-11-11', -8830)],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([
      { itemId: 'b1', transactionIds: ['t1'] },
      { itemId: 'b2', transactionIds: ['t1'] },
    ]);
    expect(result.pending).toEqual([
      { itemType: 'bill', itemId: 'b1' },
      { itemType: 'bill', itemId: 'b2' },
    ]);
    expect(result.unmatchedTransactions).toEqual(['t1']);
  });

  it('matches two bills of the same amount when the dates allow one combination only', () => {
    const result = run({
      bills: [
        bill('b1', { amount: cents(8830), dueDate: isoDate('2026-03-10') }),
        bill('b2', { amount: cents(8830), dueDate: isoDate('2026-06-10') }),
      ],
      transactions: [tx('t-june', '2026-06-12', -8830), tx('t-march', '2026-03-11', -8830)],
    });
    expect(result.matches.map((m) => [m.itemId, m.transactionId])).toEqual([
      ['b1', 't-march'],
      ['b2', 't-june'],
    ]);
    expect(result.ambiguous).toEqual([]);
  });

  it('does not assign a group where one item has two candidates, even if one pairing fits', () => {
    // b1 can take t1 or t2, b2 only t2: a single perfect pairing exists, but it is a choice.
    const result = run({
      bills: [
        bill('b1', { amount: cents(8830), dueDate: isoDate('2026-03-10') }),
        bill('b2', { amount: cents(8830), dueDate: isoDate('2026-03-20') }),
      ],
      transactions: [tx('t1', '2026-03-08', -8830), tx('t2', '2026-03-17', -8830)],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([
      { itemId: 'b1', transactionIds: ['t1', 't2'] },
      { itemId: 'b2', transactionIds: ['t2'] },
    ]);
  });

  it('leaves a bill in pending and the debit unmatched when the debit is outside the window', () => {
    const result = run({ bills: [bill('b1')], transactions: [tx('t1', '2026-11-21', -21460)] });
    expect(result.matches).toEqual([]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(result.unmatchedTransactions).toEqual(['t1']);
  });

  it('includes both ends of the window', () => {
    const b = bill('b1');
    expect(
      run({ bills: [b], transactions: [tx('t1', '2026-11-05', -21460)] }).matches,
    ).toHaveLength(1);
    expect(
      run({ bills: [b], transactions: [tx('t1', '2026-11-20', -21460)] }).matches,
    ).toHaveLength(1);
    expect(run({ bills: [b], transactions: [tx('t1', '2026-11-04', -21460)] }).matches).toEqual([]);
  });

  it('gives the same result for 20 seeded permutations of the input', () => {
    const input: MatchInput = {
      bills: [
        bill('b1'),
        bill('b2', { amount: cents(8830), dueDate: isoDate('2026-03-10') }),
        bill('b3', { amount: cents(8830), dueDate: isoDate('2026-06-10') }),
        bill('b4', { amount: cents(4500), dueDate: isoDate('2026-05-01') }),
        bill('b5', { amount: cents(4500), dueDate: isoDate('2026-05-02') }),
        bill('b6', { amount: cents(21460), dueDate: isoDate('2026-08-01') }),
        bill('b7', { amount: cents(3000), dueDate: isoDate('2026-09-01') }),
      ],
      instalments: [instalment('cond-1'), ...tariShared()],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D1' }),
        tx('t1c', '2026-11-12', -80, { dispCode: 'D1' }),
        tx('t2', '2026-03-11', -8830),
        tx('t3', '2026-06-12', -8830),
        tx('t4', '2026-05-03', -4500),
        tx('t5', '2026-08-02', -21406),
        tx('t6', '2026-10-10', -19800),
        tx('t7', '2026-03-16', -16500),
        tx('t8', '2026-09-02', -3000, { dispCode: 'D8' }),
        tx('t8c', '2026-09-03', -80, { dispCode: 'D8' }),
        tx('bollo', '2026-12-31', -200, { description: 'IMPOSTA DI BOLLO' }),
      ],
      window: WINDOW,
      statementPeriods: [
        ...covering('2026-01-01', '2026-06-30'),
        ...covering('2026-06-01', '2026-12-31'),
      ],
      existing: [
        recorded('b7', 't8', 3000),
        recorded('b1', 't-old', 21000, { confirmed: false, by: 'auto' }),
        recorded('b6', 'assumed-b6', 21460, { by: 'assumed' }),
      ],
    };
    const expected = matchToTransactions(input);
    expect(expected.matches.length).toBeGreaterThan(0);
    expect(expected.ambiguous.length).toBeGreaterThan(0);
    const next = mulberry32(20261110);
    for (let i = 0; i < 20; i += 1) {
      const permuted: MatchInput = {
        ...input,
        bills: shuffled(input.bills, next),
        instalments: shuffled(input.instalments, next),
        transactions: shuffled(input.transactions, next),
        statementPeriods: shuffled(input.statementPeriods, next),
        existing: shuffled(input.existing, next),
      };
      expect(matchToTransactions(permuted)).toEqual(expected);
    }
  });
});

describe('matchToTransactions: supplier in the description of an exact match', () => {
  const enel = () => bill('b-enel', { supplier: 'Enel Energia', amount: cents(2990) });

  it('proposes, unconfirmed, a debit of the right amount whose description lacks the supplier', () => {
    const result = run({
      bills: [enel()],
      transactions: [tx('t1', '2026-11-12', -2990, { description: 'ADDEBITO SDD FASTWEB' })],
    });
    expect(result.matches).toEqual([
      {
        id: 'm-bill-b-enel-amount-t1',
        v: 1,
        rev: 1,
        itemType: 'bill',
        itemId: 'b-enel',
        transactionId: 't1',
        transactionDate: '2026-11-12',
        amount: 2990,
        part: 'amount',
        confirmed: false,
        by: 'auto',
      },
    ]);
    // A proposal to confirm by hand is neither pending nor ambiguous, and it uses the movement.
    expect(result.pending).toEqual([]);
    expect(result.ambiguous).toEqual([]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('confirms the same debit when the supplier is in the description', () => {
    const result = run({
      bills: [enel()],
      transactions: [tx('t1', '2026-11-12', -2990, { description: 'ADDEBITO SDD ENEL ENERGIA' })],
    });
    expect(result.matches).toEqual([
      expect.objectContaining({
        itemId: 'b-enel',
        transactionId: 't1',
        confirmed: true,
        by: 'auto',
      }),
    ]);
    expect(result.pending).toEqual([]);
  });

  it('finds the supplier whatever its case, spaces and non-breaking spaces', () => {
    const result = run({
      bills: [bill('b-enel', { supplier: '  enel   ENERGIA ', amount: cents(2990) })],
      transactions: [
        tx('t1', '2026-11-12', -2990, { description: 'ADDEBITO SDD Enel\u00a0\u00a0Energia SpA' }),
      ],
    });
    expect(result.matches.map((m) => m.confirmed)).toEqual([true]);
  });

  it('confirms an instalment and a shared notice whatever their description says', () => {
    const rata = run({
      instalments: [instalment('cond-1')],
      transactions: [tx('t1', '2026-10-10', -19800, { description: 'BONIFICO A CONDOMINIO' })],
    });
    expect(rata.matches.map((m) => m.confirmed)).toEqual([true]);
    const tari = run({
      instalments: tariShared(),
      transactions: [tx('t1', '2026-03-16', -16500, { description: 'PAGOPA' })],
    });
    expect(tari.matches.map((m) => m.confirmed)).toEqual([true, true]);
  });

  it('keeps an ambiguous component ambiguous, supplier or not', () => {
    const result = run({
      bills: [enel(), bill('b-enel-2', { supplier: 'Enel Energia', amount: cents(2990) })],
      transactions: [tx('t1', '2026-11-12', -2990, { description: 'ADDEBITO SDD FASTWEB' })],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((entry) => entry.itemId)).toEqual(['b-enel', 'b-enel-2']);
  });

  it('keeps a proposal out of the commission until a person confirms it', () => {
    const transactions = [
      tx('t1', '2026-11-12', -2990, { description: 'ADDEBITO SDD FASTWEB', dispCode: 'D1' }),
      tx('t1c', '2026-11-12', -80, { description: 'COMMISSIONI E SPESE', dispCode: 'D1' }),
    ];
    const proposed = run({ bills: [enel()], transactions });
    expect(proposed.matches.map((m) => [m.part, m.confirmed])).toEqual([['amount', false]]);
    const confirmed = run({
      bills: [enel()],
      transactions,
      existing: [recorded('b-enel', 't1', 2990)],
    });
    expect(confirmed.matches.map((m) => `${m.part}:${m.confirmed}`).sort()).toEqual([
      'amount:true',
      'commission:true',
    ]);
  });
});

describe('matchToTransactions: same amount, paired by the supplier named (exception to R15)', () => {
  // Invented suppliers; both bills due on 10 November for the same amount.
  const luce = () => bill('b-luce', { supplier: 'Luce Srl', amount: cents(5000) });
  const gas = () => bill('b-gas', { supplier: 'Gas Spa', category: 'gas', amount: cents(5000) });
  const debit = (id: string, description: string) => tx(id, '2026-11-10', -5000, { description });
  const pairs = (result: ReturnType<typeof run>) =>
    result.matches.map((m) => [m.itemId, m.transactionId, m.confirmed]);

  it('pairs Luce and Gas, each with the debit that names it, never crossed', () => {
    const result = run({
      bills: [luce(), gas()],
      // Sorted by id the debits come the other way round: the names decide, not the order.
      transactions: [debit('t1', 'SDD GAS SPA'), debit('t2', 'SDD LUCE SRL')],
    });
    expect(pairs(result)).toEqual([
      ['b-gas', 't1', true],
      ['b-luce', 't2', true],
    ]);
    expect(result.ambiguous).toEqual([]);
    expect(result.pending).toEqual([]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('only one debit names its supplier: both stay ambiguous, none by elimination', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'SDD LUCE SRL'), debit('t2', 'ADDEBITO DIRETTO')],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([
      { itemId: 'b-gas', transactionIds: ['t1', 't2'] },
      { itemId: 'b-luce', transactionIds: ['t1', 't2'] },
    ]);
  });

  it('both debits name the same supplier: ambiguous', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'SDD LUCE SRL'), debit('t2', 'SDD LUCE SRL RIF 2')],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-gas', 'b-luce']);
  });

  it('a debit that names two suppliers: ambiguous', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'SDD LUCE SRL E GAS SPA'), debit('t2', 'SDD GAS SPA')],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-gas', 'b-luce']);
  });

  it('a supplier whose name is inside another one is named by both debits: ambiguous', () => {
    const result = run({
      bills: [
        bill('b-enel', { supplier: 'Enel', amount: cents(5000) }),
        bill('b-enel-energia', { supplier: 'Enel Energia', amount: cents(5000) }),
      ],
      transactions: [debit('t1', 'SDD ENEL'), debit('t2', 'SDD ENEL ENERGIA')],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-enel', 'b-enel-energia']);
  });

  it('three and three with a strict assignment: three matches', () => {
    const result = run({
      bills: [luce(), gas(), bill('b-acqua', { supplier: 'Acqua Spa', amount: cents(5000) })],
      transactions: [
        debit('t1', 'SDD GAS SPA'),
        debit('t2', 'SDD ACQUA SPA'),
        debit('t3', 'SDD LUCE SRL'),
      ],
    });
    expect(pairs(result)).toEqual([
      ['b-acqua', 't2', true],
      ['b-gas', 't1', true],
      ['b-luce', 't3', true],
    ]);
    expect(result.ambiguous).toEqual([]);
  });

  it('three and three with one debit that names no one: all three stay ambiguous', () => {
    const result = run({
      bills: [luce(), gas(), bill('b-acqua', { supplier: 'Acqua Spa', amount: cents(5000) })],
      transactions: [
        debit('t1', 'SDD GAS SPA'),
        debit('t2', 'ADDEBITO DIRETTO'),
        debit('t3', 'SDD LUCE SRL'),
      ],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-acqua', 'b-gas', 'b-luce']);
  });

  it('more debits than bills: ambiguous, whatever they name', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [
        debit('t1', 'SDD GAS SPA'),
        debit('t2', 'SDD LUCE SRL'),
        debit('t3', 'ADDEBITO DIRETTO'),
      ],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-gas', 'b-luce']);
  });

  it('the debit that names a bill is outside its window: ambiguous', () => {
    // b-luce (due 1 Nov) can only take t1; t2, which names it, is 11 days after its due date.
    const result = run({
      bills: [{ ...luce(), dueDate: isoDate('2026-11-01') }, gas()],
      transactions: [
        tx('t1', '2026-11-06', -5000, { description: 'SDD GAS SPA' }),
        tx('t2', '2026-11-12', -5000, { description: 'SDD LUCE SRL' }),
      ],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([
      { itemId: 'b-gas', transactionIds: ['t1', 't2'] },
      { itemId: 'b-luce', transactionIds: ['t1'] },
    ]);
  });

  it('an instalment in the component has no supplier to name: ambiguous', () => {
    const result = run({
      bills: [luce()],
      instalments: [
        instalment('cond-1', {
          dueDate: isoDate('2026-11-10'),
          rata: cents(5000),
          conguaglioPrec: cents(0),
        }),
      ],
      transactions: [debit('t1', 'SDD LUCE SRL'), debit('t2', 'BONIFICO A CONDOMINIO')],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-luce', 'cond-1']);
  });

  it('a movement a person took back is paired by its name only as a proposal', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'SDD GAS SPA'), debit('t2', 'SDD LUCE SRL')],
      takenBack: { movements: new Set(['t1']), matchIds: new Set() },
    });
    expect(pairs(result)).toEqual([
      ['b-gas', 't1', false],
      ['b-luce', 't2', true],
    ]);
  });

  it('the result does not depend on the order of the input', () => {
    const bills = [luce(), gas()];
    const transactions = [debit('t1', 'SDD GAS SPA'), debit('t2', 'SDD LUCE SRL')];
    expect(run({ bills: [...bills].reverse(), transactions: [...transactions].reverse() })).toEqual(
      run({ bills, transactions }),
    );
  });

  // Review of 30 Dec 2026 (M2): here a name is found only as whole words of the bank's words.
  const named = (supplier: string, words: string) =>
    run({
      bills: [luce(), bill('b-other', { supplier, amount: cents(5000) })],
      transactions: [debit('t1', 'SDD LUCE SRL'), debit('t2', words)],
    });

  it.each([
    ['Tim', 'PAGAMENTO POS OTTIMO BAR'],
    ['Eni', 'SPESA CONVENIENZA MARKET'],
    // A letter with an accent is a letter, and a digit is part of its word.
    ['Gas', 'GASÒLIO RISCALDAMENTO'],
    ['Gas', 'ADDEBITO GAS2000'],
  ])('«%s» inside another word of «%s» is not a name: ambiguous', (supplier, words) => {
    const result = named(supplier, words);
    expect(result.matches).toEqual([]);
    expect(result.ambiguous.map((a) => a.itemId)).toEqual(['b-luce', 'b-other']);
  });

  it.each([
    // Several words, other capitals and spaces, signs around the name.
    ['Acqua e Gas  Italia', 'sdd/Acqua E Gas Italia-RIF.12'],
    ['Tim', 'ADDEBITO TIM'],
    ['Tim', 'TIM: FATTURA 3'],
    // Capitals with an accent are the same letters.
    ['Società Acqua', 'SDD SOCIETÀ ACQUA'],
  ])('«%s» as whole words of «%s» is a name: paired', (supplier, words) => {
    expect(pairs(named(supplier, words))).toEqual([
      ['b-luce', 't1', true],
      ['b-other', 't2', true],
    ]);
  });

  it('an accent the bank does not write is another word: ambiguous, as before', () => {
    expect(named('Società Acqua', 'SDD SOCIETA ACQUA').matches).toEqual([]);
  });
});

describe('matchToTransactions: a debit taken back that names another bill (review of 30 Dec 2026, I1)', () => {
  const luce = () => bill('b-luce', { supplier: 'Luce Srl', amount: cents(5000) });
  const gas = () => bill('b-gas', { supplier: 'Gas Spa', category: 'gas', amount: cents(5000) });
  const debit = (id: string, description: string) => tx(id, '2026-11-10', -5000, { description });
  const pairs = (result: ReturnType<typeof run>) =>
    result.matches.map((m) => [m.itemId, m.transactionId, m.confirmed]);
  const cancelled = (itemId: string, transactionId: string) =>
    matchId({ itemType: 'bill', itemId }, 'amount', transactionId);

  it('both pairs taken back: no crossed proposal, the bills wait and the debits stay free', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'SDD GAS SPA'), debit('t2', 'SDD LUCE SRL')],
      // As `cancelAutomaticMatch` leaves it: each bill has lost its own debit.
      takenBack: {
        movements: new Set(['t1', 't2']),
        matchIds: new Set([cancelled('b-gas', 't1'), cancelled('b-luce', 't2')]),
      },
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([]);
    expect(result.pending).toEqual([
      { itemType: 'bill', itemId: 'b-gas' },
      { itemType: 'bill', itemId: 'b-luce' },
    ]);
    expect(result.unmatchedTransactions).toEqual(['t1', 't2']);
  });

  it('one pair taken back, the other bill has no debit yet: its debit is not offered to it', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t2', 'SDD LUCE SRL')],
      takenBack: { movements: new Set(['t2']), matchIds: new Set([cancelled('b-luce', 't2')]) },
    });
    expect(result.matches).toEqual([]);
    expect(result.pending.map((p) => p.itemId)).toEqual(['b-gas', 'b-luce']);
  });

  it('a debit taken back that names no supplier at all is proposed, as before', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'ADDEBITO DIRETTO')],
      takenBack: { movements: new Set(['t1']), matchIds: new Set([cancelled('b-gas', 't1')]) },
    });
    expect(pairs(result)).toEqual([['b-luce', 't1', false]]);
  });

  it('a debit taken back that names its own supplier is proposed, as before', () => {
    const result = run({
      bills: [luce(), gas()],
      transactions: [debit('t1', 'SDD LUCE SRL E GAS SPA')],
      takenBack: { movements: new Set(['t1']), matchIds: new Set([cancelled('b-gas', 't1')]) },
    });
    expect(pairs(result)).toEqual([['b-luce', 't1', false]]);
  });

  it('a debit never taken back that names another bill is proposed, as before', () => {
    const result = run({
      // Gas is due in another month: the debit of 10 November is a candidate of Luce only.
      bills: [luce(), { ...gas(), dueDate: isoDate('2026-08-10') }],
      transactions: [debit('t1', 'SDD GAS SPA')],
    });
    expect(pairs(result)).toEqual([['b-luce', 't1', false]]);
  });

  it('a debit taken back from a transfer or a payment, not from a bill, is proposed, as before', () => {
    const result = run({
      bills: [luce(), { ...gas(), dueDate: isoDate('2026-08-10') }],
      transactions: [debit('t1', 'SDD GAS SPA')],
      // As `transfer.cancel-auto` or `payment.detach` leave it: the movement, no match.
      takenBack: { movements: new Set(['t1']), matchIds: new Set() },
    });
    expect(pairs(result)).toEqual([['b-luce', 't1', false]]);
  });

  it('the other bill is a word inside the bank’s words only: proposed, as before', () => {
    const result = run({
      bills: [luce(), bill('b-tim', { supplier: 'Tim', amount: cents(5000) })],
      transactions: [debit('t1', 'PAGAMENTO POS OTTIMO BAR')],
      takenBack: { movements: new Set(['t1']), matchIds: new Set([cancelled('b-tim', 't1')]) },
    });
    expect(pairs(result)).toEqual([['b-luce', 't1', false]]);
  });
});

describe('matchToTransactions: unconfirmed proposals', () => {
  it('proposes a debit of another amount with the supplier in the description, unconfirmed', () => {
    const result = run({
      bills: [bill('b1', { supplier: '  luce   SRL ' })],
      transactions: [tx('t1', '2026-11-12', -21406)],
    });
    expect(result.matches).toEqual([
      expect.objectContaining({
        itemId: 'b1',
        transactionId: 't1',
        amount: 21406,
        part: 'amount',
        confirmed: false,
        by: 'auto',
      }),
    ]);
    expect(result.pending).toEqual([]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('proposes nothing when the supplier is not in the description', () => {
    const result = run({
      bills: [bill('b1', { supplier: 'Gas Spa' })],
      transactions: [tx('t1', '2026-11-12', -21406)],
    });
    expect(result.matches).toEqual([]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
  });

  it('proposes nothing for a debit outside the window or with the wrong direction', () => {
    expect(
      run({ bills: [bill('b1')], transactions: [tx('t1', '2026-12-30', -21406)] }).matches,
    ).toEqual([]);
    expect(
      run({ bills: [bill('b1')], transactions: [tx('t1', '2026-11-12', 21406)] }).matches,
    ).toEqual([]);
  });

  it('keeps an item in pending when two debits could be the different-amount one', () => {
    const result = run({
      bills: [bill('b1')],
      transactions: [tx('t1', '2026-11-12', -21406), tx('t2', '2026-11-13', -21000)],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(result.unmatchedTransactions).toEqual(['t1', 't2']);
  });

  it('recomputes unconfirmed existing matches instead of keeping them', () => {
    const stale: BillMatch = {
      id: 'm-bill-b1-amount-t-old',
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'b1',
      transactionId: 't-old',
      transactionDate: isoDate('2026-11-12'),
      amount: cents(21000),
      part: 'amount',
      confirmed: false,
      by: 'auto',
    };
    const result = run({
      bills: [bill('b1')],
      transactions: [tx('t1', '2026-11-12', -21460)],
      existing: [stale],
    });
    expect(result.matches.map((m) => m.id)).toEqual(['m-bill-b1-amount-t1']);
  });
});

describe('matchToTransactions: existing matches', () => {
  it('changes nothing when run again with the confirmed matches as existing', () => {
    const input: Partial<MatchInput> = {
      bills: [bill('b1'), bill('b2', { amount: cents(4500), dueDate: isoDate('2026-05-01') })],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D1' }),
        tx('t1c', '2026-11-12', -80, { dispCode: 'D1' }),
      ],
    };
    const first = run(input);
    expect(first.matches).toHaveLength(2);
    const second = run({ ...input, existing: first.matches });
    expect(second).toEqual(first);
  });

  it('returns confirmed existing matches unchanged and never reuses their debit', () => {
    const manual: BillMatch = {
      id: 'manual-1',
      v: 1,
      rev: 3,
      itemType: 'bill',
      itemId: 'b-other',
      transactionId: 't1',
      transactionDate: isoDate('2026-11-12'),
      amount: cents(21460),
      part: 'amount',
      confirmed: true,
      by: 'manual',
    };
    const result = run({
      bills: [bill('b1'), bill('b-other')],
      transactions: [tx('t1', '2026-11-12', -21460)],
      existing: [manual],
    });
    expect(result.matches).toEqual([manual]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('skips an item already covered by confirmed existing matches', () => {
    const halves: BillMatch[] = ['t1', 't2'].map((id) => ({
      id: `manual-${id}`,
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'b1',
      transactionId: id,
      transactionDate: isoDate('2026-11-12'),
      amount: cents(10730),
      part: 'amount',
      confirmed: true,
      by: 'manual',
    }));
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -10730),
        tx('t2', '2026-11-12', -10730),
        tx('t3', '2026-11-12', -21460),
      ],
      existing: halves,
    });
    expect(result.matches).toEqual(halves);
    expect(result.unmatchedTransactions).toEqual(['t3']);
  });
});

describe('matchToTransactions: periods without a statement', () => {
  const firstHalf = covering('2026-01-01', '2026-06-30');

  it('keeps a bill due in a covered period without debit in pending', () => {
    const result = run({
      bills: [bill('b1', { dueDate: isoDate('2026-03-10') })],
      statementPeriods: firstHalf,
    });
    expect(result.matches).toEqual([]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
  });

  it('B1: a bill due outside every covered period is to verify, never assumed paid', () => {
    const result = run({ bills: [bill('b1')], statementPeriods: firstHalf });
    expect(result.matches).toEqual([]);
    expect(result.unverified).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(result.pending).toEqual([]);
  });

  it('C1: a gap item with a candidate debit in a statement of its window is proposed, not assumed', () => {
    // Due 31/01, statement from 01/02, the debit of 220,00 on 03/02 names the supplier (R2: the
    // debit counts): a proposal «amount-differs», not an assumed 214,60.
    const late = run({
      bills: [bill('b1', { dueDate: isoDate('2026-01-31') })],
      transactions: [tx('t1', '2026-02-03', -22000)],
      statementPeriods: covering('2026-02-01', '2026-02-28'),
    });
    expect(late.matches.map((m) => [m.by, m.transactionId, m.amount, m.confirmed])).toEqual([
      ['auto', 't1', 22000, false],
    ]);
  });

  it('B1: a bill of 100,00 due 31/01, statement from 01/02, no debit found: to verify', () => {
    const r = run({
      bills: [bill('b1', { dueDate: isoDate('2026-01-31'), amount: cents(10000) })],
      transactions: [tx('t1', '2026-02-03', -5000, { description: 'BONIFICO ALTRO' })],
      statementPeriods: covering('2026-02-01', '2026-02-28'),
    });
    expect(r.matches).toEqual([]);
    expect(r.unverified).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(r.pending).toEqual([]);
    expect(r.unmatchedTransactions).toEqual(['t1']);
  });

  it('C1, B1: a gap item whose only candidate another gap item took is to verify, in any order', () => {
    // Statement from 02/02; b1 Luce 50,00 due 28/01, b2 Gas 70,00 due 27/01; one debit of 70,00
    // on 03/02 naming LUCE SRL: b2 takes it, b1 has nothing left and is to verify (B1).
    const bills = [
      bill('b1', { dueDate: isoDate('2026-01-28'), amount: cents(5000) }),
      bill('b2', {
        dueDate: isoDate('2026-01-27'),
        amount: cents(7000),
        supplier: 'Gas Spa',
        fileHash: 'hash-b2',
      }),
    ];
    const transactions = [tx('t1', '2026-02-03', -7000)];
    const statementPeriods = covering('2026-02-02', '2026-02-28');
    const first = run({ bills, transactions, statementPeriods });
    expect(first.matches.map((m) => [m.itemId, m.by, m.transactionId, m.confirmed])).toEqual([
      ['b2', 'auto', 't1', false],
    ]);
    expect(first.unverified).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(first.pending).toEqual([]);
    expect(run({ bills: [...bills].reverse(), transactions, statementPeriods })).toEqual(first);
  });

  it('C1: a debit taken by a covered item is no candidate for a gap item (as before)', () => {
    // Two bills of 50,00 due 28/01 (gap) and 05/02 (covered), one debit on 03/02.
    const r = run({
      bills: [
        bill('b1', { dueDate: isoDate('2026-01-28'), amount: cents(5000) }),
        bill('b2', {
          dueDate: isoDate('2026-02-05'),
          amount: cents(5000),
          supplier: 'Gas Spa',
          fileHash: 'hash-b2',
        }),
      ],
      transactions: [tx('t1', '2026-02-03', -5000, { description: 'ADDEBITO LUCE SRL GAS SPA' })],
      statementPeriods: covering('2026-02-01', '2026-02-28'),
    });
    expect(r.matches.map((m) => [m.itemId, m.by, m.transactionId])).toEqual([['b2', 'auto', 't1']]);
    expect(r.unverified).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    expect(r.ambiguous).toEqual([]);
  });

  it('B1: every member of a shared notice without a statement is to verify', () => {
    const result = run({ instalments: tariShared(), statementPeriods: [] });
    expect(result.matches).toEqual([]);
    expect(result.unverified.map((r) => r.itemId)).toEqual(['tari-app-a', 'tari-app-b']);
  });

  it('drops an assumed match stored before B1 and matches the item again', () => {
    const b = bill('b1');
    const old = {
      id: 'm-bill-b1-amount-assumed-b1',
      v: 1 as const,
      rev: 1,
      itemType: 'bill' as const,
      itemId: 'b1',
      transactionId: 'assumed-b1',
      transactionDate: isoDate('2026-11-10'),
      amount: cents(21460),
      part: 'amount' as const,
      confirmed: true,
      by: 'assumed' as const,
    };
    const second = run({
      bills: [b],
      transactions: [tx('t1', '2026-11-12', -21460)],
      existing: [old],
    });
    expect(second.matches.map((m) => [m.by, m.transactionId])).toEqual([['auto', 't1']]);
    expect(second.unmatchedTransactions).toEqual([]);
    const unpaid = run({ bills: [b], existing: [old] });
    expect(unpaid.matches).toEqual([]);
    expect(unpaid.pending).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
    const uncovered = run({ bills: [b], statementPeriods: [], existing: [old] });
    expect(uncovered.matches).toEqual([]);
    expect(uncovered.unverified).toEqual([{ itemType: 'bill', itemId: 'b1' }]);
  });

  it('counts a movement only once when two statements overlap', () => {
    const overlapping = [
      ...covering('2026-10-01', '2026-11-30'),
      ...covering('2026-11-01', '2026-12-31'),
    ];
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -21460, { statementHash: 'statement-oct-nov' }),
        tx('t1', '2026-11-12', -21460, { statementHash: 'statement-nov-dec' }),
      ],
      statementPeriods: overlapping,
    });
    expect(result.matches.map((m) => m.id)).toEqual(['m-bill-b1-amount-t1']);
    expect(result.ambiguous).toEqual([]);
    expect(result.unmatchedTransactions).toEqual([]);
  });
});

describe('matchToTransactions: periods per account', () => {
  const aptAOnly = [
    { apartmentId: 'app-a', from: isoDate('2026-01-01'), to: isoDate('2026-12-31') },
  ];

  it("leaves Appartamento C's bill to verify when only Appartamento A's account has a statement (B1)", () => {
    const result = run({
      bills: [
        bill('b-app-c', { apartmentId: 'app-c' }),
        bill('b-app-a', { fileHash: 'hash-other' }),
      ],
      statementPeriods: aptAOnly,
    });
    expect(result.matches).toEqual([]);
    expect(result.unverified).toEqual([{ itemType: 'bill', itemId: 'b-app-c' }]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'b-app-a' }]);
  });

  it('covers an instalment paid from another account with the period of that account', () => {
    const [aptA, aptB] = tariShared() as [Instalment, Instalment];
    const result = run({ instalments: [aptA, aptB], statementPeriods: aptAOnly });
    expect(result.matches).toEqual([]);
    expect(result.pending.map((ref) => ref.itemId)).toEqual(['tari-app-a', 'tari-app-b']);
    const aptBOnly = [{ ...aptAOnly[0], apartmentId: 'app-b' }] as typeof aptAOnly;
    const elsewhere = run({ instalments: [aptA, aptB], statementPeriods: aptBOnly });
    expect(elsewhere.matches).toEqual([]);
    expect(elsewhere.unverified.map((ref) => ref.itemId)).toEqual(['tari-app-a', 'tari-app-b']);
  });
});

describe('matchToTransactions: commissions', () => {
  it('never makes a commission of an unrelated debit that shares the disposition code', () => {
    const result = run({
      bills: [
        bill('jan', { amount: cents(5000), dueDate: isoDate('2026-01-10') }),
        bill('feb', { amount: cents(6000), dueDate: isoDate('2026-02-10') }),
      ],
      transactions: [
        tx('tjan', '2026-01-12', -5000, { dispCode: 'M' }),
        tx('tfeb', '2026-02-12', -6000, { dispCode: 'M' }),
      ],
    });
    expect(result.matches.map((m) => [m.itemId, m.part, m.transactionId, m.amount])).toEqual([
      ['feb', 'amount', 'tfeb', 6000],
      ['jan', 'amount', 'tjan', 5000],
    ]);
    expect(result.pending).toEqual([]);
  });

  it('does not tie a row more than two days away from the debit', () => {
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('t2', '2026-11-14', -80, { dispCode: 'D42' }),
        tx('t3', '2026-11-15', -80, { dispCode: 'D42' }),
      ],
    });
    expect(result.matches.map((m) => [m.part, m.transactionId])).toEqual([
      ['amount', 't1'],
      ['commission', 't2'],
    ]);
    expect(result.unmatchedTransactions).toEqual(['t3']);
  });

  it('does not tie a row when two larger debits with the code are close to it', () => {
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('t2', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('t1c', '2026-11-12', -80, { dispCode: 'D42' }),
      ],
    });
    expect(result.matches).toEqual([]);
    expect(result.ambiguous).toEqual([{ itemId: 'b1', transactionIds: ['t1', 't2'] }]);
    expect(result.unmatchedTransactions).toEqual(['t1', 't1c', 't2']);
  });

  it('keeps a refund with the code of a debit as a candidate for a credit note', () => {
    const result = run({
      bills: [
        bill('b1', { dueDate: isoDate('2026-03-10') }),
        bill('nc', { amount: cents(-3000), dueDate: isoDate('2026-03-10') }),
      ],
      transactions: [
        tx('d', '2026-03-11', -21460, { dispCode: 'X' }),
        tx('r', '2026-03-12', 3000, { dispCode: 'X' }),
      ],
    });
    expect(result.matches.map((m) => [m.itemId, m.part, m.transactionId])).toEqual([
      ['b1', 'amount', 'd'],
      ['nc', 'amount', 'r'],
    ]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('splits the commission of a debit split by hand in proportion to its parts', () => {
    const result = run({
      bills: [bill('a', { amount: cents(3000) }), bill('b', { amount: cents(1000) })],
      transactions: [
        tx('d', '2026-11-12', -4000, { dispCode: 'D1' }),
        tx('dc', '2026-11-12', -80, { dispCode: 'D1' }),
      ],
      existing: [recorded('a', 'd', 3000), recorded('b', 'd', 1000)],
    });
    expect(
      result.matches.filter((m) => m.part === 'commission').map((m) => [m.itemId, m.amount]),
    ).toEqual([
      ['a', 60],
      ['b', 20],
    ]);
  });

  it('ties a commission with the same disposition code to the bill of the debit', () => {
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('t1c', '2026-11-12', -80, { dispCode: 'D42', description: 'COMMISSIONI E SPESE' }),
      ],
    });
    expect(result.matches).toEqual([
      expect.objectContaining({ itemId: 'b1', transactionId: 't1', part: 'amount', amount: 21460 }),
      expect.objectContaining({
        id: 'm-bill-b1-commission-t1c',
        itemId: 'b1',
        transactionId: 't1c',
        part: 'commission',
        amount: 80,
        confirmed: true,
        by: 'auto',
      }),
    ]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('never matches a commission row as the amount of an item of the same value', () => {
    const result = run({
      bills: [bill('b1'), bill('small', { amount: cents(80) })],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('t1c', '2026-11-12', -80, { dispCode: 'D42' }),
      ],
    });
    expect(result.matches.map((m) => [m.itemId, m.part, m.transactionId])).toEqual([
      ['b1', 'amount', 't1'],
      ['b1', 'commission', 't1c'],
    ]);
    expect(result.pending).toEqual([{ itemType: 'bill', itemId: 'small' }]);
  });

  it('ties a commission to the item of a confirmed existing match', () => {
    const manual: BillMatch = {
      id: 'manual-1',
      v: 1,
      rev: 1,
      itemType: 'bill',
      itemId: 'b1',
      transactionId: 't1',
      transactionDate: isoDate('2026-11-12'),
      amount: cents(21460),
      part: 'amount',
      confirmed: true,
      by: 'manual',
    };
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('t1c', '2026-11-12', -80, { dispCode: 'D42' }),
      ],
      existing: [manual],
    });
    expect(result.matches.map((m) => m.id)).toEqual(['m-bill-b1-commission-t1c', 'manual-1']);
  });

  it('leaves a commission without linked debit and the stamp duty unmatched', () => {
    const result = run({
      bills: [bill('b1')],
      transactions: [
        tx('t1', '2026-11-12', -21460, { dispCode: 'D42' }),
        tx('orphan', '2026-11-12', -80, { dispCode: 'D99' }),
        tx('bollo', '2026-12-31', -200, { description: 'IMPOSTA DI BOLLO' }),
      ],
    });
    expect(result.matches.map((m) => m.transactionId)).toEqual(['t1']);
    expect(result.unmatchedTransactions).toEqual(['bollo', 'orphan']);
  });
});

describe('matchToTransactions: the direct-debit fee of the bank profile (R515)', () => {
  // The fee as the profile configures it, 0,80 € in the tests; nothing in the code.
  const FEE = cents(80);
  const fee = () => FEE;
  const fees = (input: Partial<MatchInput>) => run({ directDebitFee: fee, ...input });
  const debit = (id: string, amount: number, extra: Partial<BankTransaction> = {}) =>
    tx(id, '2026-11-12', amount, {
      description: 'Addebito diretto disposto a favore di LUCE SRL',
      ...extra,
    });
  const feeRow = (id: string, extra: Partial<BankTransaction> = {}) =>
    tx(id, '2026-11-12', -80, {
      description: 'Commissioni E Spese Adue - Nome Luce Srl',
      ...extra,
    });
  const parts = (result: ReturnType<typeof run>) =>
    result.matches.map((m) => [m.itemId, m.part, m.transactionId, m.amount, m.confirmed]);

  it('ties the one fee of the day to the one debit of a bill, without a code', () => {
    const result = fees({
      bills: [bill('b1')],
      transactions: [debit('t1', -21460), feeRow('t1c')],
    });
    expect(parts(result)).toEqual([
      ['b1', 'amount', 't1', 21460, true],
      ['b1', 'commission', 't1c', 80, true],
    ]);
    expect(result.unmatchedTransactions).toEqual([]);
  });

  it('without the configured fee keeps today: the fee row is left alone', () => {
    const result = run({ bills: [bill('b1')], transactions: [debit('t1', -21460), feeRow('t1c')] });
    expect(parts(result)).toEqual([['b1', 'amount', 't1', 21460, true]]);
    expect(result.unmatchedTransactions).toEqual(['t1c']);
  });

  it('never ties one fee when two debits of bills are on the same day and account', () => {
    const result = fees({
      bills: [bill('b1'), bill('b2', { amount: cents(3000), supplier: 'Rete Srl' })],
      transactions: [
        debit('t1', -21460),
        debit('t2', -3000, { description: 'Addebito diretto disposto a favore di RETE SRL' }),
        feeRow('t1c'),
      ],
    });
    expect(result.matches.filter((m) => m.part === 'commission')).toEqual([]);
    expect(result.unmatchedTransactions).toEqual(['t1c']);
  });

  it('never ties one fee to one of two debits of the day, even with one bill entered', () => {
    // The bill of the other debit is not in Robin yet: the fee still has two possible owners.
    const result = fees({
      bills: [bill('b1')],
      transactions: [
        debit('t1', -21460),
        debit('t2', -3000, { description: 'Addebito diretto disposto a favore di RETE SRL' }),
        feeRow('t1c'),
      ],
    });
    expect(result.matches.filter((m) => m.part === 'commission')).toEqual([]);
    expect(result.unmatchedTransactions).toEqual(['t1c', 't2']);
  });

  it('never makes a commission of a debit with the code and a counterparty', () => {
    // A code read from free text could repeat: a debit that names someone is no fee row.
    const named = { counterparty: { name: 'RETE SRL' } };
    const result = fees({
      bills: [bill('b1'), bill('b2', { amount: cents(3000), dueDate: isoDate('2026-11-11') })],
      transactions: [
        debit('t1', -21460, { dispCode: 'X' }),
        debit('t2', -3000, { dispCode: 'X', ...named }),
      ],
    });
    expect(parts(result)).toEqual([
      ['b1', 'amount', 't1', 21460, true],
      ['b2', 'amount', 't2', 3000, true],
    ]);
  });

  it('counts a fee tied by its code at its real amount, not the configured one (R7)', () => {
    const result = fees({
      bills: [bill('b1')],
      transactions: [
        debit('t1', -21460, { dispCode: 'X' }),
        feeRow('t1c', { amount: cents(-100), dispCode: 'X' }),
      ],
    });
    expect(parts(result)).toEqual([
      ['b1', 'amount', 't1', 21460, true],
      ['b1', 'commission', 't1c', 100, true],
    ]);
  });

  it('never gives a fee tied by its code to a condominium rate (review I4)', () => {
    const rate = instalment('i1', { dueDate: isoDate('2026-11-12') });
    const result = fees({
      instalments: [rate],
      transactions: [
        debit('t1', -expectedDebit(rate), { dispCode: 'X' }),
        feeRow('t1c', { dispCode: 'X' }),
      ],
    });
    expect(result.matches.map((m) => m.part)).toEqual(['amount']);
    expect(result.unmatchedTransactions).toEqual(['t1c']);
  });

  it('never gives a fee to a debit that pays no bill, an F24 or another payment (review I4)', () => {
    const result = fees({
      transactions: [debit('t1', -21460, { dispCode: 'X' }), feeRow('t1c', { dispCode: 'X' })],
    });
    expect(result.matches).toEqual([]);
    expect(result.unmatchedTransactions).toEqual(['t1', 't1c']);
  });

  it('never counts the fee twice: a fee row of its own wins over the difference (review M1)', () => {
    const result = fees({
      bills: [bill('b1')],
      transactions: [debit('t1', -21540, { dispCode: 'X' }), feeRow('t1c', { dispCode: 'X' })],
    });
    // The fee row wins: the debit is 0,80 more than the bill, an «importo diverso» to look at.
    expect(parts(result)).toEqual([['b1', 'amount', 't1', 21540, false]]);
  });

  it('never ties a fee by the day to a debit of a condominium rate, nor adds one to it', () => {
    const rate = instalment('i1', { dueDate: isoDate('2026-11-12') });
    const expected = expectedDebit(rate);
    const tied = fees({
      instalments: [rate],
      transactions: [debit('t1', -expected), feeRow('t1c')],
    });
    expect(tied.matches.map((m) => m.part)).toEqual(['amount']);
    const inside = fees({
      instalments: [rate],
      transactions: [debit('t1', -(expected + 80))],
      existing: [recorded('i1', 't1', expected, { itemType: 'instalment' })],
    });
    expect(inside.matches.map((m) => m.part)).toEqual(['amount']);
  });

  it('ties by the code first: two debits and two fees of the same day (conguaglio-rules (e))', () => {
    const result = fees({
      bills: [bill('b1'), bill('b2', { amount: cents(3000), supplier: 'Rete Srl' })],
      transactions: [
        debit('t1', -21460, { dispCode: '11' }),
        debit('t2', -3000, { dispCode: '22', description: 'Addebito diretto RETE SRL' }),
        feeRow('c2', { dispCode: '22' }),
        feeRow('c1', { dispCode: '11' }),
      ],
    });
    expect(parts(result).filter((p) => p[1] === 'commission')).toEqual([
      ['b1', 'commission', 'c1', 80, true],
      ['b2', 'commission', 'c2', 80, true],
    ]);
  });

  it('never ties a fee whose code is another debit’s, nor one of another day or account', () => {
    for (const row of [
      feeRow('t1c', { dispCode: '99' }),
      feeRow('t1c', { date: isoDate('2026-11-13') }),
      feeRow('t1c', { apartmentId: 'app-b' }),
      feeRow('t1c', { counterparty: { name: 'Qualcuno' } }),
    ]) {
      const result = fees({
        bills: [bill('b1')],
        transactions: [debit('t1', -21460, { dispCode: '11' }), row],
      });
      expect(result.unmatchedTransactions).toEqual(['t1c']);
    }
  });

  it('never ties a fee to a debit that is not of a confirmed bill', () => {
    const result = fees({
      bills: [bill('b1', { supplier: 'Altro Fornitore' })],
      transactions: [debit('t1', -21460), feeRow('t1c')],
    });
    expect(parts(result)).toEqual([['b1', 'amount', 't1', 21460, false]]);
    expect(result.unmatchedTransactions).toEqual(['t1c']);
  });

  it('never proposes a fee row as another amount of a bill that names it', () => {
    const result = fees({ bills: [bill('b1')], transactions: [feeRow('t1c')] });
    expect(result.matches).toEqual([]);
  });

  it('matches one debit of bill plus fee: the bill for its amount, the fee as its commission', () => {
    const result = fees({ bills: [bill('b1')], transactions: [debit('t1', -21540)] });
    expect(parts(result)).toEqual([
      ['b1', 'amount', 't1', 21460, true],
      ['b1', 'commission', 't1', 80, true],
    ]);
    expect(result.pending).toEqual([]);
    // Another difference keeps today: a proposal of another amount.
    const other = fees({ bills: [bill('b1')], transactions: [debit('t1', -21541)] });
    expect(parts(other)).toEqual([['b1', 'amount', 't1', 21541, false]]);
  });

  it('prefers the debit of the exact amount to the one with the fee', () => {
    const result = fees({
      bills: [bill('b1')],
      transactions: [debit('t1', -21460), debit('t2', -21540)],
    });
    expect(parts(result)).toEqual([['b1', 'amount', 't1', 21460, true]]);
  });

  it('adds the fee once a person confirms a bill plus fee proposed without the supplier', () => {
    const t1 = debit('t1', -21540, { description: 'Addebito diretto' });
    const proposed = fees({ bills: [bill('b1')], transactions: [t1] });
    expect(parts(proposed)).toEqual([['b1', 'amount', 't1', 21460, false]]);
    const confirmed = fees({
      bills: [bill('b1')],
      transactions: [t1],
      existing: [recorded('b1', 't1', 21460)],
    });
    expect(parts(confirmed)).toEqual([
      ['b1', 'commission', 't1', 80, true],
      ['b1', 'amount', 't1', 21460, true],
    ]);
    const check = validateMatches({
      items: [{ itemType: 'bill', itemId: 'b1', expected: cents(21460) }],
      transactions: [t1],
      matches: confirmed.matches,
    });
    expect(check.errors).toEqual([]);
  });

  it('adds nothing to a debit confirmed for its whole amount', () => {
    const result = fees({
      bills: [bill('b1')],
      transactions: [debit('t1', -21540)],
      existing: [recorded('b1', 't1', 21540)],
    });
    expect(parts(result)).toEqual([['b1', 'amount', 't1', 21540, true]]);
  });
});

describe('splitSharedDebit', () => {
  it('splits the TARI debit by supply totals, with the sign of the items', () => {
    const shares = splitSharedDebit(cents(-16500), [
      { itemId: 'tari-app-a', weight: cents(9003) },
      { itemId: 'tari-app-b', weight: cents(7600) },
    ]);
    expect(shares).toEqual([
      { itemId: 'tari-app-a', amount: 8947 },
      { itemId: 'tari-app-b', amount: 7553 },
    ]);
    expect(shares.reduce((sum, { amount }) => sum + amount, 0)).toBe(16500);
  });

  it('B3: splits the second notice in proportion to the year-to-date totals of the supplies', () => {
    // Section 15: second notice 250,00 €, totals 200,00 and 250,00 → 111,11 and 138,89.
    expect(
      splitSharedDebit(cents(-25000), [
        { itemId: 'tari-a', weight: cents(20000) },
        { itemId: 'tari-b', weight: cents(25000) },
      ]),
    ).toEqual([
      { itemId: 'tari-a', amount: 11111 },
      { itemId: 'tari-b', amount: 13889 },
    ]);
  });

  it('gives the odd cent to the first item when the weights are equal', () => {
    expect(
      splitSharedDebit(cents(-1001), [
        { itemId: 'a', weight: cents(500) },
        { itemId: 'b', weight: cents(500) },
      ]),
    ).toEqual([
      { itemId: 'a', amount: 501 },
      { itemId: 'b', amount: 500 },
    ]);
  });

  it('splits an incoming credit into negative shares', () => {
    expect(
      splitSharedDebit(cents(300), [
        { itemId: 'a', weight: cents(1) },
        { itemId: 'b', weight: cents(2) },
      ]),
    ).toEqual([
      { itemId: 'a', amount: -100 },
      { itemId: 'b', amount: -200 },
    ]);
  });

  it('rejects weights that are not positive', () => {
    expect(() => splitSharedDebit(cents(-100), [{ itemId: 'a', weight: cents(0) }])).toThrow(
      RangeError,
    );
    expect(() => splitSharedDebit(cents(-100), [{ itemId: 'a', weight: cents(-5) }])).toThrow(
      RangeError,
    );
    expect(() => splitSharedDebit(cents(-100), [])).toThrow(RangeError);
  });
});

describe('matchToTransactions: shared TARI notice', () => {
  it('matches the single debit on Appartamento A to both instalments, split by supply', () => {
    const result = run({
      instalments: tariShared(),
      transactions: [tx('t-tari', '2026-03-16', -16500, { description: 'PAGOPA TARI' })],
    });
    expect(result.matches).toEqual([
      expect.objectContaining({
        id: 'm-instalment-tari-app-a-amount-t-tari',
        itemId: 'tari-app-a',
        amount: 8947,
        confirmed: true,
        by: 'auto',
      }),
      expect.objectContaining({
        id: 'm-instalment-tari-app-b-amount-t-tari',
        itemId: 'tari-app-b',
        amount: 7553,
        confirmed: true,
        by: 'auto',
      }),
    ]);
    expect(result.pending).toEqual([]);
  });

  it('never matches the instalment of Appartamento B to a debit on the account of Appartamento B', () => {
    const result = run({
      instalments: tariShared(),
      transactions: [
        tx('t-lov', '2026-03-16', -16500, { apartmentId: 'app-b' }),
        tx('t-lov-share', '2026-03-16', -7553, { apartmentId: 'app-b' }),
        tx('t-lov-weight', '2026-03-16', -7600, { apartmentId: 'app-b' }),
      ],
    });
    expect(result.matches).toEqual([]);
    expect(result.pending).toEqual([
      { itemType: 'instalment', itemId: 'tari-app-a' },
      { itemType: 'instalment', itemId: 'tari-app-b' },
    ]);
  });

  it('reports a shared notice compatible with two debits under its group id', () => {
    const result = run({
      instalments: tariShared(),
      transactions: [tx('t1', '2026-03-16', -16500), tx('t2', '2026-03-17', -16500)],
    });
    expect(result.ambiguous).toEqual([{ itemId: 'avviso-90000', transactionIds: ['t1', 't2'] }]);
  });

  it('splits the commission of a shared debit over the group by weight', () => {
    const result = run({
      instalments: tariShared(),
      transactions: [
        tx('t1', '2026-03-16', -16500, { dispCode: 'D7' }),
        tx('t1c', '2026-03-16', -80, { dispCode: 'D7' }),
      ],
    });
    const expected = splitSharedDebit(cents(-80), [
      { itemId: 'tari-app-a', weight: cents(9003) },
      { itemId: 'tari-app-b', weight: cents(7600) },
    ]);
    expect(expected.map(({ amount }) => amount)).toEqual([43, 37]);
    expect(
      result.matches
        .filter((m) => m.part === 'commission')
        .map((m) => ({ itemId: m.itemId, amount: m.amount })),
    ).toEqual(expected);
  });

  it('leaves a shared notice with one instalment only pending, never matched nor assumed', () => {
    const [aptA] = tariShared() as [Instalment, Instalment];
    const debit = tx('t-tari', '2026-03-16', -16500);
    const result = run({ instalments: [aptA], transactions: [debit] });
    expect(result.matches).toEqual([]);
    expect(result.pending).toEqual([{ itemType: 'instalment', itemId: 'tari-app-a' }]);
    expect(result.invalidGroups).toEqual([{ groupId: 'avviso-90000', reason: 'incomplete' }]);
    expect(result.unmatchedTransactions).toEqual(['t-tari']);
    // Outside every statement it is not taken as paid either.
    const outside = run({ instalments: [aptA], statementPeriods: [] });
    expect(outside.matches).toEqual([]);
    expect(outside.pending).toEqual([{ itemType: 'instalment', itemId: 'tari-app-a' }]);
  });

  // Invented: a notice of 150,00, with 80,00 of app-a and 40,00 of a utility that is not in Robin.
  const aloneInRobin = (): Instalment => {
    const [aptA] = tariShared() as [Instalment, Instalment];
    return {
      ...aptA,
      shared: {
        ...(aptA.shared as NonNullable<Instalment['shared']>),
        groupTotal: cents(15000),
        weight: cents(8000),
        outside: [{ label: '00000000000002', amount: cents(4000) }],
      },
    };
  };

  it('R611: matches the whole debit and gives the one apartment in Robin only its share', () => {
    const result = run({
      instalments: [aloneInRobin()],
      transactions: [
        tx('t1', '2026-03-16', -15000, { dispCode: 'D7' }),
        tx('t1c', '2026-03-16', -80, { dispCode: 'D7' }),
      ],
    });
    expect(result.invalidGroups).toEqual([]);
    expect(result.pending).toEqual([]);
    // As with both apartments in Robin: the rest of the debit and of the fee is nobody's here.
    expect(result.matches.map((m) => [m.part, m.amount, m.confirmed])).toEqual([
      ['amount', 10000, true],
      ['commission', 53, true],
    ]);
  });

  it('R611: a debit of the share alone is not the debit of the notice', () => {
    const result = run({
      instalments: [aloneInRobin()],
      transactions: [tx('t1', '2026-03-16', -10000)],
    });
    expect(result.matches).toEqual([]);
  });

  it('leaves an inconsistent group pending and reports it', () => {
    const [aptA, aptB] = tariShared() as [Instalment, Instalment];
    const ownAccount: Instalment = { ...aptB };
    delete ownAccount.paidFromApartmentId;
    const otherDay: Instalment = { ...aptB, dueDate: isoDate('2026-03-20') };
    const otherTotal: Instalment = {
      ...aptB,
      shared: { groupId: 'avviso-90000', groupTotal: cents(18700), weight: cents(7600) },
    };
    const zeroWeight: Instalment = {
      ...aptB,
      shared: { groupId: 'avviso-90000', groupTotal: cents(16500), weight: cents(0) },
    };
    const debit = tx('t-tari', '2026-03-16', -16500);
    for (const broken of [ownAccount, otherDay, otherTotal, zeroWeight]) {
      for (const statementPeriods of [ALL_OF_2026, []]) {
        const result = run({
          instalments: [aptA, broken],
          transactions: [debit],
          statementPeriods,
        });
        expect(result.matches).toEqual([]);
        expect(result.pending).toEqual([
          { itemType: 'instalment', itemId: 'tari-app-a' },
          { itemType: 'instalment', itemId: 'tari-app-b' },
        ]);
        expect(result.invalidGroups).toEqual([{ groupId: 'avviso-90000', reason: 'inconsistent' }]);
      }
    }
  });

  it('still matches the other items when a group is invalid, and sorts the groups', () => {
    const [aptA] = tariShared() as [Instalment, Instalment];
    const lone: Instalment = {
      ...aptA,
      id: 'tari-other',
      shared: { groupId: 'avviso-00001', groupTotal: cents(5000), weight: cents(5000) },
    };
    const result = run({
      bills: [bill('b-lov', { apartmentId: 'app-b' })],
      instalments: [aptA, lone, instalment('i-app-c', { apartmentId: 'app-c' })],
      transactions: [
        tx('t-lov', '2026-11-12', -21460, { apartmentId: 'app-b' }),
        tx('t-app-c', '2026-10-10', -19800, { apartmentId: 'app-c' }),
      ],
    });
    expect(result.matches.map((m) => m.id)).toEqual([
      'm-bill-b-lov-amount-t-lov',
      'm-instalment-i-app-c-amount-t-app-c',
    ]);
    expect(result.invalidGroups).toEqual([
      { groupId: 'avviso-00001', reason: 'incomplete' },
      { groupId: 'avviso-90000', reason: 'incomplete' },
    ]);
    expect(result.pending).toEqual([
      { itemType: 'instalment', itemId: 'tari-app-a' },
      { itemType: 'instalment', itemId: 'tari-other' },
    ]);
  });

  it('reports no invalid group when every notice is complete', () => {
    expect(run({ instalments: tariShared() }).invalidGroups).toEqual([]);
  });
});

describe('expectedDebit', () => {
  it('is the amount of a bill', () => {
    expect(expectedDebit(bill('b1', { amount: cents(21460) }))).toBe(21460);
    expect(expectedDebit(bill('credit', { amount: cents(-1500) }))).toBe(-1500);
  });

  it("is the whole condominium instalment plus last year's settlement, not the owner's share", () => {
    expect(expectedDebit(instalment('i1'))).toBe(19800);
    expect(expectedDebit(instalment('i2', { conguaglioPrec: cents(-4800) }))).toBe(10200);
  });

  it('is the instalment of a TARI notice, also when the notice is shared', () => {
    const [aptA] = tariShared() as [Instalment, Instalment];
    expect(expectedDebit(aptA)).toBe(9003);
    expect(expectedDebit({ ...aptA, conguaglioPrec: cents(999) })).toBe(9003);
  });
});

describe('validateMatches', () => {
  const tariItem = { itemType: 'instalment' as const, itemId: 'tari-1', expected: cents(13772) };
  const transactions = [
    tx('t1', '2026-03-16', -6886),
    tx('t2', '2026-05-16', -6886),
    tx('t3', '2026-07-16', -10000),
    tx('t4', '2026-09-16', -10000),
  ];
  const part = (id: string, amount: number, extra: Partial<BillMatch> = {}): BillMatch => ({
    id: `m-${id}`,
    v: 1,
    rev: 1,
    itemType: 'instalment',
    itemId: 'tari-1',
    transactionId: id,
    transactionDate: isoDate('2026-03-16'),
    amount: cents(amount),
    part: 'amount',
    confirmed: true,
    by: 'manual',
    ...extra,
  });

  it('accepts a TARI covered by two confirmed parts', () => {
    const matches = [part('t1', 6886), part('t2', 6886)];
    expect(validateMatches({ items: [tariItem], transactions, matches })).toEqual({ errors: [] });
  });

  it('reports item-under with one part only, or none, and ignores unconfirmed parts', () => {
    expect(
      validateMatches({ items: [tariItem], transactions, matches: [part('t1', 6886)] }).errors,
    ).toEqual([{ code: 'item-under', id: 'tari-1' }]);
    expect(validateMatches({ items: [tariItem], transactions, matches: [] }).errors).toEqual([
      { code: 'item-under', id: 'tari-1' },
    ]);
    const unconfirmed = [part('t1', 6886), part('t2', 6886, { confirmed: false })];
    expect(
      validateMatches({ items: [tariItem], transactions, matches: unconfirmed }).errors,
    ).toEqual([{ code: 'item-under', id: 'tari-1' }]);
  });

  it('reports item-over with two parts of 100,00 € on an item of 137,72 €', () => {
    const matches = [part('t3', 10000), part('t4', 10000)];
    expect(validateMatches({ items: [tariItem], transactions, matches }).errors).toEqual([
      { code: 'item-over', id: 'tari-1' },
    ]);
  });

  it('compares a credit note by its magnitude', () => {
    const note = { itemType: 'bill' as const, itemId: 'nc', expected: cents(-3000) };
    const credit = [tx('c1', '2026-03-16', 5000)];
    const match = (amount: number): BillMatch =>
      part('c1', amount, { itemType: 'bill', itemId: 'nc' });
    expect(
      validateMatches({ items: [note], transactions: credit, matches: [match(-3000)] }),
    ).toEqual({ errors: [] });
    expect(
      validateMatches({ items: [note], transactions: credit, matches: [match(-4000)] }).errors,
    ).toEqual([{ code: 'item-over', id: 'nc' }]);
    expect(
      validateMatches({ items: [note], transactions: credit, matches: [match(-1000)] }).errors,
    ).toEqual([{ code: 'item-under', id: 'nc' }]);
  });

  it('reports transaction-over when the parts of a debit, commission included, exceed it', () => {
    const items = [
      { itemType: 'bill' as const, itemId: 'a', expected: cents(5000) },
      { itemType: 'bill' as const, itemId: 'b', expected: cents(5000) },
    ];
    const debit = [tx('d1', '2026-03-16', -10000)];
    const matches = [
      part('d1', 5000, { id: 'm1', itemType: 'bill', itemId: 'a' }),
      part('d1', 5000, { id: 'm2', itemType: 'bill', itemId: 'b' }),
    ];
    expect(validateMatches({ items, transactions: debit, matches })).toEqual({ errors: [] });
    const withCommission = [
      ...matches,
      part('d1', 80, { id: 'm3', itemType: 'bill', itemId: 'a', part: 'commission' }),
    ];
    expect(validateMatches({ items, transactions: debit, matches: withCommission }).errors).toEqual(
      [{ code: 'transaction-over', id: 'd1' }],
    );
  });

  it('does not let a part with the wrong sign make room on a movement', () => {
    const items = [
      { itemType: 'bill' as const, itemId: 'a', expected: cents(10000) },
      { itemType: 'bill' as const, itemId: 'nc', expected: cents(-2000) },
    ];
    const debit = [tx('d1', '2026-03-16', -10000)];
    const matches = [
      part('d1', 10000, { id: 'm1', itemType: 'bill', itemId: 'a' }),
      part('d1', -2000, { id: 'm2', itemType: 'bill', itemId: 'nc' }),
    ];
    expect(validateMatches({ items, transactions: debit, matches }).errors).toEqual([
      { code: 'transaction-over', id: 'd1' },
    ]);
  });

  it('counts an item listed twice once, and rejects it with two amounts', () => {
    const matches = [part('t1', 6886), part('t2', 6886)];
    expect(validateMatches({ items: [tariItem, tariItem], transactions, matches })).toEqual({
      errors: [],
    });
    const other = { ...tariItem, expected: cents(100) };
    expect(() => validateMatches({ items: [tariItem, other], transactions, matches })).toThrow(
      RangeError,
    );
  });

  it('sorts the errors', () => {
    const items = [
      { itemType: 'bill' as const, itemId: 'z', expected: cents(100) },
      { itemType: 'bill' as const, itemId: 'a', expected: cents(100) },
    ];
    const debit = [tx('d1', '2026-03-16', -50)];
    const matches = [part('d1', 200, { itemType: 'bill', itemId: 'z' })];
    expect(validateMatches({ items, transactions: debit, matches }).errors).toEqual([
      { code: 'item-over', id: 'z' },
      { code: 'item-under', id: 'a' },
      { code: 'transaction-over', id: 'd1' },
    ]);
  });
});

describe('tariNote', () => {
  const months = { from: yearMonth('2026-01'), to: yearMonth('2026-04') };
  const part = (name: string, inNotice: number, share: number, over = {}) => ({
    apartmentId: name,
    apartmentName: `Appartamento ${name}`,
    ...months,
    inNotice: cents(inNotice),
    share: cents(share),
    ...over,
  });
  const debt = (name: string, amount: number, commission = 0) => ({
    apartmentId: name,
    apartmentName: `Appartamento ${name}`,
    amount: cents(amount),
    commission: cents(commission),
  });
  const alone: TariDebit = {
    number: '2026/1/00000',
    period: { start: isoDate('2026-01-01'), end: isoDate('2026-04-30') },
    ...months,
    total: cents(16500),
    commission: cents(0),
    date: isoDate('2026-03-16'),
    share: cents(16500),
    payer: { id: 'A', name: 'Appartamento A' },
    parts: [part('A', 16500, 16500)],
    debts: [],
  };
  const common: TariDebit = {
    ...alone,
    share: cents(8947),
    parts: [part('A', 9003, 8947), part('B', 7600, 7553)],
    debts: [debt('B', 7553)],
  };

  it('explains the common notice of Appartamento A and Appartamento B, with the transfer between accounts', () => {
    expect(tariNote(common)).toBe(
      'Avviso 2026/1/00000, periodo gennaio–aprile 2026, mesi assegnati gennaio–aprile 2026. ' +
        'Addebito 165,00 € il 16/03/2026 sul conto di Appartamento A. ' +
        "Utenze: Appartamento A 90,03 €, Appartamento B 76,00 €; riparto dell'addebito in proporzione: " +
        'Appartamento A 89,47 €, Appartamento B 75,53 €. Storno: Appartamento B deve 75,53 € a Appartamento A.',
    );
  });

  it('says the commission in the debt, as the screen does (R609)', () => {
    expect(tariNote({ ...common, debts: [debt('B', 7590, 37)] })).toMatch(
      / Storno: Appartamento B deve 75,90 € a Appartamento A \(di cui 0,37 € di commissione\)\.$/,
    );
  });

  it('writes the issue date of the notice after its number when it is known', () => {
    const note = tariNote({ ...alone, issueDate: isoDate('2026-02-05') });
    expect(note).toMatch(/^Avviso 2026\/1\/00000 del 05\/02\/2026, periodo gennaio–aprile 2026, /);
    // The date of the debit never replaces the issue date.
    expect(note).not.toContain('16/03/2026, periodo');
  });

  it('leaves out what a notice registered before does not have (R609)', () => {
    const old = { number: undefined, period: undefined };
    expect(tariNote({ ...alone, ...old })).toBe(
      'Avviso TARI, mesi assegnati gennaio–aprile 2026. ' +
        'Addebito 165,00 € il 16/03/2026 sul conto di Appartamento A. Utenze: Appartamento A 165,00 €.',
    );
    expect(tariNote({ ...alone, number: undefined })).toMatch(
      /^Avviso TARI, periodo gennaio–aprile 2026, mesi assegnati gennaio–aprile 2026\. /,
    );
    expect(tariNote({ ...alone, period: undefined })).toMatch(
      /^Avviso 2026\/1\/00000, mesi assegnati gennaio–aprile 2026\. /,
    );
    expect(tariNote({ ...alone, ...old, issueDate: isoDate('2026-02-05') })).toMatch(
      /^Avviso TARI del 05\/02\/2026, mesi assegnati /,
    );
  });

  it('writes a declared period that is not whole months with its days (R609)', () => {
    const period = { start: isoDate('2026-01-15'), end: isoDate('2026-04-30') };
    expect(tariNote({ ...alone, period })).toContain(
      ', periodo dal 15/01/2026 al 30/04/2026, mesi assegnati ',
    );
    const other = { start: isoDate('2026-01-01'), end: isoDate('2026-12-31') };
    expect(tariNote({ ...alone, period: other })).toContain(', periodo gennaio–dicembre 2026, ');
  });

  it('has no transfer for a notice of Appartamento C', () => {
    const own = { from: yearMonth('2026-09'), to: yearMonth('2026-12') };
    const note = tariNote({
      ...alone,
      ...own,
      number: '2026/1/12345',
      period: { start: isoDate('2026-09-01'), end: isoDate('2026-12-31') },
      total: cents(123456),
      date: isoDate('2026-11-16'),
      payer: { id: 'C', name: 'Appartamento C' },
      parts: [part('C', 123456, 123456, own)],
    });
    expect(note).toBe(
      'Avviso 2026/1/12345, periodo settembre–dicembre 2026, mesi assegnati settembre–dicembre 2026. ' +
        'Addebito 1.234,56 € il 16/11/2026 sul conto di Appartamento C. Utenze: Appartamento C 1.234,56 €.',
    );
    expect(note).not.toContain('Storno');
  });

  it('names both years when the months span two years, and one month alone', () => {
    const over = (from: string, to: string) => {
      const own = { from: yearMonth(from), to: yearMonth(to) };
      return tariNote({ ...alone, ...own, parts: [part('A', 1, 1, own)] });
    };
    expect(over('2025-12', '2026-01')).toContain('mesi assegnati dicembre 2025–gennaio 2026.');
    expect(over('2026-05', '2026-05')).toContain('mesi assegnati maggio 2026.');
  });

  it('sums the stretches of an apartment, and says the months of the whole notice (R609)', () => {
    const note = tariNote({
      ...common,
      to: yearMonth('2026-02'),
      parts: [
        part('A', 8250, 8250, { to: yearMonth('2026-02') }),
        part('A', 4125, 4125, { from: yearMonth('2026-03') }),
        part('B', 4125, 4125, { from: yearMonth('2026-03') }),
      ],
      debts: [debt('B', 4125)],
    });
    expect(note).toContain('mesi assegnati gennaio–aprile 2026.');
    expect(note).toContain('Utenze: Appartamento A 123,75 €, Appartamento B 41,25 €; ');
  });

  it('writes a debt for each apartment when the payer is outside the notice (R609)', () => {
    const payer = { id: 'D', name: 'Appartamento D' };
    expect(tariNote({ ...alone, payer, debts: [debt('A', 16500)] })).toBe(
      'Avviso 2026/1/00000, periodo gennaio–aprile 2026, mesi assegnati gennaio–aprile 2026. ' +
        'Addebito 165,00 € il 16/03/2026 sul conto di Appartamento D. ' +
        'Utenze: Appartamento A 165,00 €. Storno: Appartamento A deve 165,00 € a Appartamento D.',
    );
    const both = tariNote({ ...common, payer, debts: [debt('A', 8947), debt('B', 7553)] });
    expect(both.match(/Storno: /g)).toHaveLength(2);
  });
});

describe('tariDebits and tariTenantNote (R609)', () => {
  const names = [
    { id: 'app-a', name: 'Appartamento A' },
    { id: 'app-b', name: 'Appartamento B' },
  ];
  const debit = tx('t-tari', '2026-03-16', -16500);
  const input = (over: Partial<Parameters<typeof tariDebits>[0]> = {}) => {
    const instalments = [...(over.instalments ?? tariShared())];
    const transactions = [...(over.transactions ?? [debit])];
    return {
      instalments,
      transactions,
      matches: run({ instalments, transactions }).matches,
      accounts: [],
      apartments: names,
      ...over,
    };
  };

  it('gives both instalments of a shared notice the debit, its account and the parts', () => {
    const [a, b] = tariShared() as [Instalment, Instalment];
    const issueDate = isoDate('2026-02-05');
    const declaredPeriod = { start: isoDate('2026-01-01'), end: isoDate('2026-04-30') };
    const read = { issueDate, noticeNumber: '2026/1/00000', declaredPeriod };
    const found = tariDebits(input({ instalments: [b, { ...a, ...read }] }));
    expect(found.get('tari-app-a')).toEqual({
      number: '2026/1/00000',
      period: declaredPeriod,
      issueDate,
      from: '2026-01',
      to: '2026-04',
      total: 16500,
      commission: 0,
      date: '2026-03-16',
      share: 8947,
      payer: { id: 'app-a', name: 'Appartamento A' },
      parts: [
        {
          apartmentId: 'app-a',
          apartmentName: 'Appartamento A',
          from: '2026-01',
          to: '2026-04',
          inNotice: 9003,
          share: 8947,
        },
        {
          apartmentId: 'app-b',
          apartmentName: 'Appartamento B',
          from: '2026-01',
          to: '2026-04',
          inNotice: 7600,
          share: 7553,
        },
      ],
      debts: [
        {
          apartmentId: 'app-b',
          apartmentName: 'Appartamento B',
          amount: 7553,
          commission: 0,
        },
      ],
    });
    expect(found.get('tari-app-b')?.share).toBe(7553);
    // Not read for this one: absent, not taken from the other.
    expect(found.get('tari-app-b')).not.toHaveProperty('issueDate');
    expect(found.get('tari-app-b')).not.toHaveProperty('number');
    expect(found.get('tari-app-b')).not.toHaveProperty('period');
  });

  it('R611: says what part of the debit is of a utility not in Robin', () => {
    const [aptA] = tariShared() as [Instalment, Instalment];
    const alone: Instalment = {
      ...aptA,
      shared: {
        ...(aptA.shared as NonNullable<Instalment['shared']>),
        groupTotal: cents(15000),
        weight: cents(8000),
        outside: [{ label: '00000000000002', amount: cents(4000) }],
      },
    };
    const transactions = [tx('t1', '2026-03-16', -15000)];
    const { matches } = run({ instalments: [alone], transactions });
    const debit = tariDebits({
      instalments: [alone],
      matches,
      transactions,
      accounts: [],
      apartments: [{ id: 'app-a', name: 'Appartamento A' }],
    }).get('tari-app-a') as TariDebit;
    expect(debit).toMatchObject({
      total: 15000,
      share: 10000,
      outside: { inNotice: 4000, share: 5000 },
      debts: [],
    });
    expect(tariNote(debit)).toContain(
      "Utenze: Appartamento A 80,00 €, non in Robin 40,00 €; riparto dell'addebito in proporzione: Appartamento A 100,00 €, non in Robin 50,00 €.",
    );
    // The tenants read the share of their apartment, not the whole debit as if it were theirs.
    expect(tariTenantNote(debit)).toContain(
      'quota di questo appartamento per questi mesi 100,00 €',
    );
  });

  it('takes the paying apartment from the account of the debit, as the balances do', () => {
    const transactions = [{ ...debit, accountId: 'acc-1' }];
    const found = tariDebits(
      input({ transactions, accounts: [{ id: 'acc-1', apartmentId: 'app-b' }] }),
    );
    expect(found.get('tari-app-a')?.payer.name).toBe('Appartamento B');
    // The apartment that paid comes first.
    expect(found.get('tari-app-a')?.parts.map((p) => p.apartmentId)).toEqual(['app-b', 'app-a']);
  });

  it('says nothing when a datum is missing, and never throws', () => {
    const { matches } = input();
    const only = (over: Partial<Parameters<typeof tariDebits>[0]>) => tariDebits(input(over)).size;
    expect(only({})).toBe(2);
    // No debit, or one that is no movement (confirmed by hand for a past year).
    expect(only({ matches: [] })).toBe(0);
    expect(only({ matches, transactions: [] })).toBe(0);
    expect(only({ matches, transactions: [{ ...debit, deleted: true }] })).toBe(0);
    // Not confirmed, assumed, deleted.
    expect(only({ matches: matches.map((m) => ({ ...m, confirmed: false })) })).toBe(0);
    expect(only({ matches: matches.map((m) => ({ ...m, by: 'assumed' as const })) })).toBe(0);
    expect(only({ matches: matches.map((m) => ({ ...m, deleted: true })) })).toBe(0);
    // One of the two not matched, or gone; the parts do not make the debit.
    expect(only({ matches: matches.slice(1) })).toBe(0);
    expect(only({ matches, instalments: tariShared().slice(1) })).toBe(0);
    expect(only({ matches, transactions: [{ ...debit, amount: cents(-20000) }] })).toBe(0);
    // Two debits for one instalment.
    const [first] = matches as [BillMatch, BillMatch];
    const twice = [...matches, { ...first, id: 'm-2', transactionId: 't-2' }];
    expect(only({ matches: twice })).toBe(0);
    // An apartment without a name.
    expect(only({ apartments: names.slice(1) })).toBe(0);
  });

  it('keeps one part for each stretch of months of an apartment', () => {
    const [a, b] = tariShared() as [Instalment, Instalment];
    const shared = (weight: number) => ({
      groupId: 'g',
      groupTotal: cents(16500),
      weight: cents(weight),
    });
    const instalments = [
      { ...a, coversTo: yearMonth('2026-02'), shared: shared(8250) },
      { ...a, id: 'tari-app-a-2', coversFrom: yearMonth('2026-03'), shared: shared(4125) },
      { ...b, coversFrom: yearMonth('2026-03'), shared: shared(4125) },
    ];
    const note = tariDebits(input({ instalments })).get('tari-app-a-2');
    expect(note?.parts.map((p) => [p.apartmentId, p.from, p.share])).toEqual([
      ['app-a', '2026-01', 8250],
      ['app-a', '2026-03', 4125],
      ['app-b', '2026-03', 4125],
    ]);
    expect(note?.share).toBe(4125);
    expect(note?.debts).toEqual([
      { apartmentId: 'app-b', apartmentName: 'Appartamento B', amount: 4125, commission: 0 },
    ]);
  });

  /** What the note says each apartment owes, checked against «Saldo tra conti» on the same data. */
  const debtsAsBalances = (data: ReturnType<typeof input>, id: string) => {
    const note = tariDebits(data).get(id);
    const debts = (note?.debts ?? []).map((x) => [x.apartmentId, x.amount, x.commission]);
    const { pairs } = accountBalances({
      accounts: data.accounts as Account[],
      instalments: [...data.instalments],
      matches: [...data.matches],
      transactions: [...data.transactions],
      bills: [],
      unverified: [],
      classes: [],
      transfers: [],
      imuYears: [],
    });
    expect(pairs.map((x) => [x.debtorApartmentId, x.creditorApartmentId, x.amount]).sort()).toEqual(
      debts.map(([debtor, amount]) => [debtor, note?.payer.id, amount]).sort(),
    );
    return debts;
  };
  const fee = tx('t-fee', '2026-03-16', -80, { dispCode: 'D7' });
  const withFee = [{ ...debit, dispCode: 'D7' }, fee];

  it('counts the bank commission in what an apartment owes, as the balances do', () => {
    expect(debtsAsBalances(input({ transactions: withFee }), 'tari-app-a')).toEqual([
      ['app-b', 7590, 37],
    ]);
    expect(debtsAsBalances(input(), 'tari-app-a')).toEqual([['app-b', 7553, 0]]);
    // The commission is no part of the debit of the notice, nor of the share.
    expect(tariDebits(input({ transactions: withFee })).get('tari-app-b')).toMatchObject({
      total: 16500,
      share: 7553,
      // The one of the whole notice, the part of the payer too.
      commission: 80,
    });
    // A commission whose movement is gone counts in neither.
    const { matches } = input({ transactions: withFee });
    expect(
      debtsAsBalances(
        input({ matches, transactions: [debit, { ...fee, deleted: true }] }),
        'tari-app-a',
      ),
    ).toEqual([['app-b', 7553, 0]]);
  });

  it('a notice of one apartment on the account of another is a debt too', () => {
    const b = tariShared()[1] as Instalment;
    const alone = { ...b, shared: undefined, rata: cents(9800) };
    const transactions = [{ ...debit, amount: cents(-9800) }];
    expect(debtsAsBalances(input({ instalments: [alone], transactions }), 'tari-app-b')).toEqual([
      ['app-b', 9800, 0],
    ]);
  });

  it('three apartments, and a payer outside the notice: one debt for each that owes', () => {
    const [a, b] = tariShared() as [Instalment, Instalment];
    const instalments = [
      a,
      { ...b, rata: cents(4000), shared: { ...a.shared, weight: cents(4000) } },
      {
        ...b,
        id: 'tari-app-c',
        apartmentId: 'app-c',
        rata: cents(4471),
        shared: { ...a.shared, weight: cents(4471) },
      },
    ] as Instalment[];
    const apartments = [
      ...names,
      { id: 'app-c', name: 'Appartamento C' },
      { id: 'app-d', name: 'Appartamento D' },
    ];
    const three = input({ instalments, apartments, transactions: withFee });
    expect(debtsAsBalances(three, 'tari-app-a').map(([id]) => id)).toEqual(['app-b', 'app-c']);
    const outside = {
      ...three,
      transactions: withFee.map((t) => ({ ...t, accountId: 'acc-d' })),
      accounts: [{ id: 'acc-d', apartmentId: 'app-d' }],
    };
    const debts = debtsAsBalances(outside, 'tari-app-a');
    expect(debts.map(([id]) => id)).toEqual(['app-a', 'app-b', 'app-c']);
    // The whole debit and its commission.
    expect(debts.reduce((sum, x) => sum + Number(x[1]), 0)).toBe(16580);
  });

  it('writes the tenants the notice, the months, the debit and this share only', () => {
    const [a, b] = tariShared() as [Instalment, Instalment];
    const found = tariDebits(
      input({ instalments: [a, { ...b, issueDate: isoDate('2026-02-05') }] }),
    );
    const note = tariTenantNote(found.get('tari-app-b') as TariDebit);
    expect(note).toBe(
      'Avviso TARI del 05/02/2026, mesi assegnati gennaio–aprile 2026. ' +
        "Addebito 165,00 € il 16/03/2026 per l'intero avviso; " +
        'quota di questo appartamento per questi mesi 75,53 €.',
    );
    expect(note).not.toMatch(/Appartamento [AB]|deve|Storno|conto/);
    // R609: the number when it is known, nothing else more.
    const numbered = { ...(found.get('tari-app-b') as TariDebit), number: '2026/1/00000' };
    expect(tariTenantNote(numbered)).toBe(
      note.replace('Avviso TARI del', 'Avviso TARI 2026/1/00000 del'),
    );
    expect(tariTenantNote(found.get('tari-app-a') as TariDebit)).toMatch(
      /^Avviso TARI, mesi assegnati gennaio–aprile 2026\. /,
    );
  });

  it('writes a notice of one apartment without a share', () => {
    const [a] = tariShared() as [Instalment, Instalment];
    const alone = { ...a, shared: undefined, rata: cents(9800) };
    const found = tariDebits(
      input({ instalments: [alone], transactions: [{ ...debit, amount: cents(-9800) }] }),
    );
    expect(tariTenantNote(found.get('tari-app-a') as TariDebit)).toBe(
      'Avviso TARI, mesi assegnati gennaio–aprile 2026. Addebito 98,00 € il 16/03/2026.',
    );
  });
});

describe('MATCH_WINDOW, matchId and statementPeriodsOf (plan 3c, task 3)', () => {
  it('the window of R30 and the id format of the matches', () => {
    expect(MATCH_WINDOW).toEqual({ daysBefore: 5, daysAfter: 10 });
    expect(matchId({ itemType: 'bill', itemId: 'b1' }, 'commission', 't9')).toBe(
      'm-bill-b1-commission-t9',
    );
    const [made] = run({
      bills: [bill('b1')],
      transactions: [tx('t1', '2026-11-12', -21460)],
    }).matches;
    expect(made?.id).toBe(matchId({ itemType: 'bill', itemId: 'b1' }, 'amount', 't1'));
  });

  const account = (id: string, apartmentId: string, deleted?: true) =>
    AccountSchema.parse({ id, v: 1, rev: 1, apartmentId, label: id, bankProfileId: 'bp', deleted });
  const statement = (id: string, accountId: string, from: string, to: string, deleted?: true) =>
    StatementSchema.parse({
      id,
      v: 1,
      rev: 1,
      accountId,
      bankProfileId: 'bp',
      fileName: `${id}.csv`,
      suggestedPath: `estratti/${id}.csv`,
      from,
      to,
      periodSource: 'file',
      rowCount: 0,
      transactionIds: [],
      held: [],
      deleted,
    });

  it('one period per live statement of a live account, never merged, sorted', () => {
    expect(
      statementPeriodsOf(
        [account('acc-l', 'app-b'), account('acc-b', 'app-a'), account('acc-x', 'app-c', true)],
        [
          statement('s3', 'acc-b', '2027-03-01', '2027-03-31'),
          statement('s1', 'acc-b', '2027-01-01', '2027-01-31'),
          statement('s2', 'acc-b', '2027-02-01', '2027-02-28', true),
          statement('s4', 'acc-x', '2027-01-01', '2027-12-31'),
          statement('s5', 'acc-l', '2027-01-01', '2027-06-30'),
          statement('s6', 'acc-unknown', '2027-01-01', '2027-06-30'),
        ],
      ),
    ).toEqual([
      { apartmentId: 'app-a', from: '2027-01-01', to: '2027-01-31' },
      { apartmentId: 'app-a', from: '2027-03-01', to: '2027-03-31' },
      { apartmentId: 'app-b', from: '2027-01-01', to: '2027-06-30' },
    ]);
  });
});
