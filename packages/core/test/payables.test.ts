import { describe, expect, it } from 'vitest';
import {
  commitChange,
  isoDate,
  loadScadenzario,
  DEFAULT_SOON_DAYS,
  payableExpectedItems,
  payableState,
  recordPath,
  recordSchemas,
  scadenzario,
} from '../src/index';
import type { RecordKind, ScadenzarioInput } from '../src/index';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Invented apartments, landlords, amounts and dates only (plan 9).
const base = { v: 1, rev: 1 };
const apartment = (id: string, locatore: string) =>
  recordSchemas.apartment.parse({
    ...base,
    id,
    name: id,
    locatore,
    posti: 3,
    annualitaStart: { month: 10, day: 1 },
  });
const apartments = [
  apartment('app-a', 'Locatore Uno'),
  apartment('app-b', 'Locatore Uno'),
  apartment('app-c', 'Locatore Due'),
];
const imuYear = (apartmentId: string, rates: unknown[]) =>
  recordSchemas.imuYear.parse({
    ...base,
    id: `imu-${apartmentId}-2026`,
    apartmentId,
    year: '2026',
    f24Group: apartmentId === 'app-c' ? 'app-c' : 'bl',
    rates,
  });
const tx = (id: string, amount: number, date = '2026-06-15') =>
  recordSchemas.transaction.parse({
    ...base,
    id,
    apartmentId: 'app-a',
    date,
    amount,
    description: 'x',
    statementHash: 'h',
  });
const f24Class = (transactionId: string, rateIndex: number, extra: object = {}) =>
  recordSchemas.movementClass.parse({
    ...base,
    id: `mc-${transactionId}`,
    transactionId,
    kind: 'tasse',
    apartmentId: 'app-a',
    f24: true,
    imu: { f24Group: 'bl', year: '2026', rateIndex },
    ...extra,
  });
const instalment = (id: string, extra: object = {}) =>
  recordSchemas.instalment.parse({
    ...base,
    id,
    apartmentId: 'app-b',
    kind: 'condominio',
    esercizio: '2026',
    rateIndex: 1,
    rateCount: 4,
    dueDate: '2026-03-31',
    rata: 30000,
    quotaProprieta: 0,
    conguaglioPrec: 0,
    coversFrom: '2026-01',
    coversTo: '2026-03',
    ...extra,
  });
const match = (itemId: string, transactionId: string, amount: number, extra: object = {}) =>
  recordSchemas.match.parse({
    ...base,
    id: `m-${itemId}-${transactionId}`,
    itemType: 'instalment',
    itemId,
    transactionId,
    transactionDate: '2026-03-30',
    amount,
    part: 'amount',
    confirmed: true,
    by: 'manual',
    ...extra,
  });
const payable = (id: string, extra: object = {}) =>
  recordSchemas.payable.parse({
    ...base,
    id,
    apartmentId: 'app-c',
    kind: 'registro',
    dueDate: '2026-11-16',
    ...extra,
  });
const contract = (id: string, end: string) =>
  recordSchemas.contract.parse({
    ...base,
    id,
    apartmentId: 'app-c',
    type: '3+2',
    start: '2022-10',
    end,
    settlement: 'annuale',
  });

const empty: ScadenzarioInput = {
  today: isoDate('2026-11-16'),
  apartments,
  imuYears: [],
  classes: [],
  transactions: [],
  instalments: [],
  matches: [],
  payables: [],
  contracts: [],
  statementPeriods: [],
};

describe('payableState (plan 9, decision 1 of user1)', () => {
  const due = isoDate('2026-11-16');
  it('is late from the day after the due date, never on it, and paid wins', () => {
    expect(payableState(due, false, isoDate('2026-11-16'))).toBe('da-pagare');
    expect(payableState(due, false, isoDate('2026-11-17'))).toBe('in-ritardo');
    expect(payableState(due, true, isoDate('2027-01-01'))).toBe('pagata');
    expect(payableState(undefined, false, isoDate('2027-01-01'))).toBe('da-pagare');
  });

  it('counts whole days across a leap February', () => {
    const leap = isoDate('2028-02-29');
    expect(payableState(leap, false, isoDate('2028-02-29'))).toBe('da-pagare');
    expect(payableState(leap, false, isoDate('2028-03-01'))).toBe('in-ritardo');
    expect(payableState(isoDate('2026-02-28'), false, isoDate('2026-03-01'))).toBe('in-ritardo');
  });

  it('is in-scadenza only with an explicit window', () => {
    expect(payableState(due, false, isoDate('2026-11-06'))).toBe('da-pagare');
    expect(payableState(due, false, isoDate('2026-11-06'), 10)).toBe('in-scadenza');
    expect(payableState(due, false, isoDate('2026-11-05'), 10)).toBe('da-pagare');
    expect(payableState(due, false, isoDate('2026-11-16'), 0)).toBe('in-scadenza');
    expect(payableState(due, false, isoDate('2026-11-17'), 10)).toBe('in-ritardo');
    expect(() => payableState(due, false, due, -1)).toThrow(RangeError);
    expect(() => payableState(due, false, due, 1.5)).toThrow(RangeError);
  });
});

describe('scadenzario (plan 9, task 2)', () => {
  it('gives one IMU item per group rate: paid within the tolerance, else unpaid with a check', () => {
    const { items } = scadenzario({
      ...empty,
      imuYears: [
        imuYear('app-a', [
          { index: 1, expected: 40000, dueDate: '2026-06-16' },
          { index: 2, expected: 40000, dueDate: '2026-12-16' },
        ]),
        imuYear('app-b', [
          { index: 1, expected: 60000, dueDate: '2026-06-16' },
          { index: 2, expected: 60000, dueDate: '2026-12-16' },
        ]),
        imuYear('app-c', [{ index: 1 }]),
      ],
      transactions: [tx('t1', -100000), tx('t2', -150000), tx('t3', -5000)],
      classes: [
        f24Class('t1', 1),
        f24Class('t2', 2),
        f24Class('t3', 1, {
          apartmentId: 'app-c',
          imu: { f24Group: 'app-c', year: '2026', rateIndex: 1 },
        }),
      ],
    });
    expect(items).toEqual([
      {
        source: 'imu',
        id: 'bl/2026/1',
        kind: 'imu',
        apartmentIds: ['app-a', 'app-b'],
        taxpayers: ['Locatore Uno'],
        dueDate: '2026-06-16',
        expected: 100000,
        state: 'pagata',
        paidOn: '2026-06-15',
        transactionId: 't1',
      },
      {
        source: 'imu',
        id: 'bl/2026/2',
        kind: 'imu',
        apartmentIds: ['app-a', 'app-b'],
        taxpayers: ['Locatore Uno'],
        dueDate: '2026-12-16',
        expected: 100000,
        state: 'da-pagare',
        check: 'da-riconciliare',
        transactionId: 't2',
      },
      {
        source: 'imu',
        id: 'app-c/2026/1',
        kind: 'imu',
        apartmentIds: ['app-c'],
        taxpayers: ['Locatore Due'],
        state: 'da-pagare',
        check: 'importo-mancante',
        transactionId: 't3',
      },
    ]);
  });

  it('pays an instalment with confirmed real debits summing to the expected debit', () => {
    const { items } = scadenzario({
      ...empty,
      instalments: [
        instalment('i-paid'),
        instalment('i-diff', { dueDate: '2026-06-30' }),
        instalment('i-assumed', { dueDate: '2026-09-30', kind: 'tari', esercizio: '2026' }),
        instalment('i-gone', { dueDate: '2026-12-31', deleted: true }),
      ],
      matches: [
        match('i-paid', 't1', 20000),
        match('i-paid', 't2', 10000, { transactionDate: '2026-04-02' }),
        match('i-paid', 't2', 150, { id: 'm-c', part: 'commission' }),
        match('i-diff', 't3', 29000),
        match('i-assumed', 'assumed-i-assumed', 30000, { by: 'assumed' }),
      ],
    });
    expect(items.map((i) => [i.id, i.kind, i.state, i.check, i.paidOn, i.expected])).toEqual([
      ['i-paid', 'condominio', 'pagata', undefined, '2026-04-02', 30000],
      ['i-diff', 'condominio', 'in-ritardo', 'importo-diverso', undefined, 30000],
      ['i-assumed', 'tari', 'in-ritardo', 'periodo-senza-estratto', undefined, 30000],
    ]);
  });

  it('flags an unpaid instalment whose due date no statement covers, leaving its state (question 7)', () => {
    const { items } = scadenzario({
      ...empty,
      instalments: [
        instalment('i-in', { dueDate: '2026-03-31' }),
        instalment('i-out', { dueDate: '2026-06-30' }),
        instalment('i-other', { dueDate: '2026-03-31', paidFromApartmentId: 'app-a' }),
      ],
      statementPeriods: [
        { apartmentId: 'app-b', from: isoDate('2026-01-01'), to: isoDate('2026-03-31') },
      ],
    });
    expect(items.map((i) => [i.id, i.state, i.check])).toEqual([
      ['i-in', 'in-ritardo', undefined],
      ['i-other', 'in-ritardo', 'periodo-senza-estratto'],
      ['i-out', 'in-ritardo', 'periodo-senza-estratto'],
    ]);
  });

  it('R612: expects of a shared notice the share of its debit, not the part since January', () => {
    const shared = (weight: number, over = {}) => ({
      groupId: 'g1',
      groupTotal: 15000,
      weight,
      ...over,
    });
    const rate = (id: string, weight: number, over = {}) =>
      instalment(id, { kind: 'tari', rata: weight, shared: shared(weight, over) });
    const expected = (...instalments: ReturnType<typeof instalment>[]) =>
      scadenzario({ ...empty, instalments }).items.map((i) => [i.id, i.expected]);
    // The third notice of a year: 300,00 since January, 150,00 to pay.
    expect(expected(rate('i-a', 20000), rate('i-b', 10000))).toEqual([
      ['i-a', 10000],
      ['i-b', 5000],
    ]);
    const outside = [{ label: '00000000000002', amount: 10000 }];
    expect(expected(rate('i-a', 20000, { outside }))).toEqual([['i-a', 10000]]);
    // An incomplete notice has no share: its own part, as before.
    expect(expected(rate('i-a', 20000))).toEqual([['i-a', 20000]]);
  });

  it('takes a confirmed debit on a shared notice as paid (sums checked when confirmed)', () => {
    const shared = { groupId: 'g1', groupTotal: 50000, weight: 1 };
    const { items } = scadenzario({
      ...empty,
      instalments: [instalment('i-shared', { kind: 'tari', shared })],
      matches: [match('i-shared', 't1', 12345)],
    });
    expect(items[0]?.state).toBe('pagata');
  });

  it('pays a payable by hand, or by a movement only while it and its class are live', () => {
    const { items } = scadenzario({
      ...empty,
      transactions: [
        tx('t1', -6700, '2026-11-10'),
        tx('t2', -1600, '2026-11-11'),
        tx('t-out', -1600, '2026-11-12'),
      ],
      classes: [
        recordSchemas.movementClass.parse({
          ...base,
          id: 'mc-t1',
          transactionId: 't1',
          kind: 'tasse',
          apartmentId: 'app-c',
        }),
        recordSchemas.movementClass.parse({
          ...base,
          id: 'mc-t-out',
          transactionId: 't-out',
          kind: 'escluso',
          excludeReason: 'doppione',
        }),
        // A class left on a movement that is gone.
        recordSchemas.movementClass.parse({
          ...base,
          id: 'mc-t-missing',
          transactionId: 't-missing',
          kind: 'tasse',
          apartmentId: 'app-c',
        }),
      ],
      payables: [
        payable('scad-a', { expected: 6700, paid: { date: '2026-11-10', transactionId: 't1' } }),
        payable('scad-b', {
          paid: { date: '2026-11-01', note: 'in posta' },
          kind: 'bollo',
          repeatYearly: true,
        }),
        payable('scad-c', { paid: { date: '2026-11-11', transactionId: 't2' } }),
        payable('scad-d', { previousId: 'scad-b', dueDate: '2027-11-16', kind: 'bollo' }),
        payable('scad-e', { deleted: true }),
        payable('scad-f', { paid: { date: '2026-11-12', transactionId: 't-out' } }),
        payable('scad-g', { paid: { date: '2026-11-12', transactionId: 't-missing' } }),
      ],
    });
    expect(items).toEqual([
      expect.objectContaining({
        id: 'scad-a',
        source: 'payable',
        state: 'pagata',
        paidOn: '2026-11-10',
        transactionId: 't1',
        expected: 6700,
      }),
      expect.objectContaining({
        id: 'scad-b',
        state: 'pagata',
        paidOn: '2026-11-01',
        // R607: the note of the payment, as a bill paid by hand shows its own.
        paidNote: 'in posta',
        repeatYearly: true,
        repeated: true,
      }),
      // The movement has no class any more: not a proof of payment.
      expect.objectContaining({ id: 'scad-c', state: 'in-scadenza' }),
      expect.objectContaining({ id: 'scad-f', state: 'in-scadenza' }),
      expect.objectContaining({ id: 'scad-g', state: 'in-scadenza' }),
      expect.objectContaining({ id: 'scad-d', kind: 'bollo', state: 'da-pagare' }),
    ]);
    expect(items[2]).not.toHaveProperty('paidOn');
    expect(items[0]).not.toHaveProperty('paidNote');
    expect(items[1]?.taxpayers).toEqual(['Locatore Due']);
  });

  it('sorts by due date (none last), then source and id', () => {
    const { items } = scadenzario({
      ...empty,
      imuYears: [imuYear('app-c', [{ index: 1 }, { index: 2, dueDate: '2026-11-16' }])],
      instalments: [instalment('i1', { dueDate: '2026-11-16' })],
      payables: [payable('scad-z', { dueDate: '2026-01-01' }), payable('scad-a')],
    });
    expect(items.map((i) => i.id)).toEqual([
      'scad-z',
      'app-c/2026/2',
      'i1',
      'scad-a',
      'app-c/2026/1',
    ]);
  });

  it('lists the live contracts that end from the month of today, without a state', () => {
    const { contractEnds } = scadenzario({
      ...empty,
      contracts: [
        contract('c-old', '2026-10'),
        contract('c-now', '2026-11'),
        contract('c-later', '2027-09'),
        { ...contract('c-del', '2027-09'), deleted: true },
      ],
    });
    expect(contractEnds).toEqual([
      { contractId: 'c-now', apartmentId: 'app-c', end: '2026-11' },
      { contractId: 'c-later', apartmentId: 'app-c', end: '2027-09' },
    ]);
  });
});

describe('plan 17: voce of a bollo or F24 (R303), «in scadenza» in 15 days (R309)', () => {
  it('a bollo or an F24 goes to the voce chosen at creation, a payable without one nowhere', () => {
    const items = payableExpectedItems({
      transactions: [],
      classes: [],
      payables: [
        payable('scad-b', { kind: 'bollo', taxYear: 2026, expected: 1600, taxVoice: 'registro' }),
        payable('scad-f', { kind: 'f24', taxYear: 2026, expected: 900, taxVoice: 'cedolare' }),
        payable('scad-x', { kind: 'f24', taxYear: 2026, expected: 5 }),
      ],
    });
    expect(items).toEqual([
      { apartmentId: 'app-c', voce: 'registro', year: '2026', amount: 1600 },
      { apartmentId: 'app-c', voce: 'cedolare', year: '2026', amount: 900 },
    ]);
    expect(() => payable('scad-r', { kind: 'registro', taxVoice: 'cedolare' })).toThrow();
  });

  it('without a window from the caller, 15 days: in scadenza on the 15th day, not on the 16th', () => {
    const state = (dueDate: string) =>
      scadenzario({ ...empty, payables: [payable('scad-a', { dueDate })] }).items[0]?.state;
    expect(DEFAULT_SOON_DAYS).toBe(15);
    expect(state('2026-12-01')).toBe('in-scadenza');
    expect(state('2026-12-02')).toBe('da-pagare');
  });
});

describe('payableExpectedItems (plan 13, answer 4 of user1)', () => {
  it('takes the cedolare and registro payables, with reference year, amount and payment', () => {
    const items = payableExpectedItems({
      transactions: [tx('t-out', -1600, '2026-11-12')],
      classes: [
        recordSchemas.movementClass.parse({
          ...base,
          id: 'mc-t-out',
          transactionId: 't-out',
          kind: 'escluso',
          excludeReason: 'doppione',
        }),
      ],
      payables: [
        payable('scad-a', { taxYear: 2026, expected: 6700 }),
        payable('scad-b', { kind: 'cedolare', taxYear: 2025 }),
        payable('scad-c', { kind: 'cedolare', expected: 100 }),
        // Paid by hand: given as paid; paid by an excluded movement: still expected.
        payable('scad-d', { taxYear: 2026, expected: 1, paid: { date: '2026-11-01' } }),
        payable('scad-e', {
          taxYear: 2026,
          expected: 1600,
          paid: { date: '2026-11-12', transactionId: 't-out' },
        }),
        payable('scad-f', { kind: 'bollo', taxYear: 2026, expected: 1600 }),
        payable('scad-g', { taxYear: 2026, expected: 5, deleted: true }),
      ],
    });
    expect(items).toEqual([
      { apartmentId: 'app-c', voce: 'registro', year: '2026', amount: 6700 },
      { apartmentId: 'app-c', voce: 'cedolare', year: '2025' },
      { apartmentId: 'app-c', voce: 'cedolare', amount: 100 },
      { apartmentId: 'app-c', voce: 'registro', year: '2026', amount: 1, paid: {} },
      { apartmentId: 'app-c', voce: 'registro', year: '2026', amount: 1600 },
    ]);
    expect(
      payableExpectedItems({
        transactions: [tx('t1', -6700)],
        classes: [
          recordSchemas.movementClass.parse({
            ...base,
            id: 'mc-t1',
            transactionId: 't1',
            kind: 'tasse',
            apartmentId: 'app-c',
          }),
        ],
        payables: [
          payable('scad-p', { taxYear: 2026, paid: { date: '2026-11-10', transactionId: 't1' } }),
        ],
      }),
    ).toEqual([
      { apartmentId: 'app-c', voce: 'registro', year: '2026', paid: { transactionId: 't1' } },
    ]);
    expect(
      payableExpectedItems({
        transactions: [],
        classes: [],
        payables: [payable('scad-y', { taxYear: 7 })],
      }),
    ).toEqual([{ apartmentId: 'app-c', voce: 'registro', year: '0007' }]);
  });
});

describe('loadScadenzario', () => {
  async function seed(store: MemoryStore, kind: RecordKind, records: { id: string }[]) {
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.seed',
        summary: 'Dati di prova.',
        changes: records.map((r) => ({ path: recordPath(kind, r.id), after: r })),
      },
      clock,
      ids(kind),
    );
  }

  it('reads the records and computes the list; refuses an inconsistent store', async () => {
    const store = new MemoryStore();
    await seed(store, 'apartment', apartments);
    await seed(store, 'payable', [payable('scad-a', { dueDate: '2026-11-15' })]);
    const result = await loadScadenzario(store, { today: isoDate('2026-11-16') });
    expect(result).toEqual({
      status: 'computed',
      items: [expect.objectContaining({ id: 'scad-a', state: 'in-ritardo' })],
      contractEnds: [],
    });
    await store.writeJsonAtomic(recordPath('payable', 'scad-a'), { ...payable('scad-a'), rev: 5 });
    expect(await loadScadenzario(store, { today: isoDate('2026-11-16') })).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
  });
});
