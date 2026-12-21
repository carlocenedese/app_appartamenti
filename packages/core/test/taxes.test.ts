import { describe, expect, it } from 'vitest';
import {
  TAX_DISCREPANCY_TOLERANCE,
  buildTaxWorkbook,
  isoDate,
  taxFilePath,
  recordSchemas,
  taxDebits,
  taxTable,
  taxTotals,
  taxYearWarnings,
} from '../src/index';
import type { RecordKind, TaxTableInput } from '../src/index';
import { cents } from '../src/money';

// Invented apartments, taxpayers (user1, user2) and amounts only (plan 10).
const base = { v: 1, rev: 1 };
const parse = <K extends RecordKind>(kind: K, list: Record<string, unknown>[]) =>
  list.map((r) => recordSchemas[kind].parse({ ...base, ...r })) as never;

const apartment = (id: string, locatore: string) => ({
  id,
  name: id,
  locatore,
  posti: 4,
  annualitaStart: { month: 10, day: 1 },
});
const estimates = (apartmentId: string, amounts: Record<string, number>, year = '2026') =>
  Object.entries(amounts).map(([voce, amount]) => ({
    id: `tax-${apartmentId}-${year}-${voce}`,
    apartmentId,
    year,
    voce,
    amount,
  }));
const tx = (id: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id,
  apartmentId: 'nord',
  accountId: 'acc-nord',
  date: '2026-06-16',
  amount,
  description: 'F24',
  statementHash: 'h1',
  ...extra,
});
const tasse = (transactionId: string, extra: Record<string, unknown> = {}) => ({
  id: `mc-${transactionId}`,
  transactionId,
  kind: 'tasse',
  apartmentId: 'nord',
  f24: true,
  ...extra,
});
const tari = (id: string, apartmentId: string, rateIndex: number, rata: number) => ({
  id,
  apartmentId,
  kind: 'tari',
  esercizio: '2026',
  rateIndex,
  rateCount: 3,
  dueDate: '2026-04-16',
  rata,
  quotaProprieta: 0,
  conguaglioPrec: 0,
  coversFrom: '2026-01',
  coversTo: '2026-04',
});
const match = (
  id: string,
  itemId: string,
  amount: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  itemType: 'instalment',
  itemId,
  transactionId: `tx-${id}`,
  transactionDate: '2026-04-16',
  amount,
  part: 'amount',
  confirmed: true,
  by: 'auto',
  ...extra,
});

/** user1 has nord and est, user2 has sud; every voce of user1 checks except the cedolare. */
function input(changes: Partial<Record<keyof TaxTableInput, unknown>> = {}): TaxTableInput {
  return {
    year: '2026',
    tolerance: TAX_DISCREPANCY_TOLERANCE,
    apartments: parse('apartment', [
      apartment('nord', 'user1'),
      apartment('est', 'user1'),
      apartment('sud', 'user2'),
    ]),
    estimates: parse('taxEstimate', [
      ...estimates('nord', {
        cedolare: 50000,
        imu: 60000,
        registro: 500,
        tari: 20005,
        condominio: 1,
      }),
      ...estimates('est', { cedolare: 30011, imu: 40000, registro: 0, tari: 0, condominio: 2 }),
      // Another year and a deleted record do not count.
      ...estimates('nord', { cedolare: 999 }, '2025'),
      { ...estimates('sud', { imu: 5 })[0], deleted: true },
    ]),
    imuYears: parse('imuYear', [
      {
        id: 'imu-nord-2026',
        apartmentId: 'nord',
        year: '2026',
        f24Group: 'g1',
        rates: [
          { index: 1, expected: 30000 },
          { index: 2, expected: 30000 },
        ],
      },
      {
        id: 'imu-est-2026',
        apartmentId: 'est',
        year: '2026',
        f24Group: 'g1',
        rates: [
          { index: 1, expected: 20000 },
          { index: 2, expected: 20000 },
        ],
      },
    ]),
    transactions: parse('transaction', [
      tx('tx-imu1', -50000),
      tx('tx-ced', -100000),
      tx('tx-in', 7000),
    ]),
    classes: parse('movementClass', [
      tasse('tx-imu1', { imu: { f24Group: 'g1', year: '2026', rateIndex: 1 } }),
      tasse('tx-ced'),
      tasse('tx-in'),
    ]),
    instalments: parse('instalment', [
      tari('tari-n1', 'nord', 1, 10000),
      tari('tari-n2', 'nord', 2, 10000),
      { ...tari('tari-old', 'nord', 1, 777), esercizio: '2025' },
    ]),
    matches: parse('match', [
      match('m1', 'tari-n1', 10000),
      match('m1c', 'tari-n1', 80, { part: 'commission' }),
      match('m-old', 'tari-old', 777),
    ]),
    taxPayments: parse('taxPayment', [
      {
        id: 'taxp-tx-ced',
        transactionId: 'tx-ced',
        parts: [
          { voce: 'cedolare', year: '2025', amount: 60000 },
          { voce: 'cedolare', year: '2026', amount: 40000 },
        ],
      },
    ]),
    contracts: parse('contract', [
      {
        id: 'ctr-nord',
        apartmentId: 'nord',
        type: '1+1',
        start: '2025-10',
        end: '2027-09',
        settlement: 'annuale',
        taxRegime: 'cedolare',
        cedolareRateBp: 1000,
      },
    ]),
    rentYears: parse('rentYear', [
      { id: 'rent-nord-2026', apartmentId: 'nord', year: '2026', totalRent: 1000000 },
    ]),
    expectedItems: [
      { apartmentId: 'est', voce: 'cedolare', year: '2026', amount: cents(40000) },
      { apartmentId: 'sud', voce: 'cedolare', year: '2026', amount: cents(5) },
      { apartmentId: 'nord', voce: 'registro', year: '2026', amount: cents(500) },
      { apartmentId: 'est', voce: 'registro', year: '2027', amount: cents(5) },
    ],
    ...changes,
  } as TaxTableInput;
}

const rowOf = (tables: ReturnType<typeof taxTable>, taxpayer: string, voce: string) =>
  tables.find((t) => t.taxpayer === taxpayer)?.rows.find((r) => r.voce === voce);

describe('taxTable (plan 10, task 3)', () => {
  it('gives one table per taxpayer, with every voce: estimate, paid, expected, difference, state', () => {
    const tables = taxTable(input());
    expect(tables.map((t) => [t.taxpayer, t.apartmentIds])).toEqual([
      ['user1', ['est', 'nord']],
      ['user2', ['sud']],
    ]);
    const [user1] = tables;
    expect(user1?.rows).toEqual([
      {
        voce: 'cedolare',
        state: 'discrepanza',
        reasons: [],
        estimate: 80011,
        paid: 40000,
        expected: 40000,
        difference: -11,
        discrepancyCauses: ['estimate'],
        cedolareProposals: [{ apartmentId: 'nord', amount: 100000 }],
      },
      {
        voce: 'imu',
        state: 'in-linea',
        reasons: [],
        estimate: 100000,
        paid: 50000,
        expected: 50000,
        difference: 0,
      },
      {
        voce: 'registro',
        state: 'in-linea',
        reasons: [],
        estimate: 500,
        paid: 0,
        expected: 500,
        difference: 0,
      },
      // The TARI of the esercizio 2026 (answer of user1): checked as the other voci, with the
      // bank commission in the paid (answer of 17 November 2026, R306).
      {
        voce: 'tari',
        state: 'discrepanza',
        reasons: [],
        estimate: 20005,
        paid: 10080,
        expected: 10000,
        difference: 75,
        discrepancyCauses: ['estimate'],
      },
      // No condominium instalment: nothing paid or expected; the amount is always to be checked
      // (section 42, 4 December 2026).
      {
        voce: 'condominio',
        state: 'da-verificare',
        reasons: ['owner-share-to-check'],
        estimate: 3,
        paid: 0,
        expected: 0,
      },
    ]);
    // user2 typed nothing: every voce is missing its estimate.
    expect(rowOf(tables, 'user2', 'cedolare')).toEqual({
      voce: 'cedolare',
      state: 'da-verificare',
      reasons: ['missing-estimate'],
      paid: 0,
      expected: 5,
    });
  });

  it('is a discrepancy only above the threshold: 0,10 € is in line, 0,11 € is not', () => {
    const at = (cedolare: number) =>
      rowOf(
        taxTable(
          input({
            estimates: parse('taxEstimate', [
              ...estimates('nord', { cedolare }),
              ...estimates('est', { cedolare: 0 }),
            ]),
          }),
        ),
        'user1',
        'cedolare',
      );
    expect(at(80010)).toMatchObject({ state: 'in-linea', difference: -10 });
    expect(at(79990)).toMatchObject({ state: 'in-linea', difference: 10 });
    expect(at(79989)).toMatchObject({ state: 'discrepanza', difference: 11 });
    expect(() => taxTable(input({ tolerance: -1 }))).toThrow(RangeError);
    expect(() => taxTable(input({ tolerance: 0.5 }))).toThrow(RangeError);
  });

  it('without the source of the payables, cedolare and registro are da verificare', () => {
    const tables = taxTable(input({ expectedItems: undefined }));
    for (const voce of ['cedolare', 'registro']) {
      expect(rowOf(tables, 'user1', voce)).toMatchObject({
        state: 'da-verificare',
        reasons: ['no-expected-source'],
      });
      expect(rowOf(tables, 'user1', voce)).not.toHaveProperty('expected');
      expect(rowOf(tables, 'user1', voce)).not.toHaveProperty('difference');
    }
    expect(rowOf(tables, 'user1', 'imu')).toMatchObject({ state: 'in-linea' });
  });

  it('a payable without reference year or without amount never counts as zero (plan 13)', () => {
    const tables = taxTable(
      input({
        expectedItems: [
          { apartmentId: 'est', voce: 'cedolare', year: '2026', amount: cents(40000) },
          // No year: it could be of any year, so every year is da verificare.
          { apartmentId: 'est', voce: 'cedolare' },
          { apartmentId: 'nord', voce: 'registro', year: '2026' },
          { apartmentId: 'nord', voce: 'registro', year: '2025' },
        ],
      }),
    );
    expect(rowOf(tables, 'user1', 'cedolare')).toMatchObject({
      state: 'da-verificare',
      reasons: ['no-expected-source'],
      paid: 40000,
    });
    expect(rowOf(tables, 'user1', 'cedolare')).not.toHaveProperty('expected');
    expect(rowOf(tables, 'user1', 'registro')).toEqual({
      voce: 'registro',
      state: 'da-verificare',
      reasons: ['expected-amount-missing'],
      estimate: 500,
      paid: 0,
      expected: 0,
    });
    // No payable of user2 for the voce and year: the expected is not known, never zero.
    expect(rowOf(tables, 'user2', 'registro')?.reasons).toEqual([
      'missing-estimate',
      'no-expected-source',
    ]);
    expect(rowOf(tables, 'user2', 'registro')).not.toHaveProperty('expected');
    expect(rowOf(taxTable(input({ expectedItems: [] })), 'user1', 'cedolare')).toMatchObject({
      state: 'da-verificare',
      reasons: ['no-expected-source'],
    });
    expect(
      rowOf(
        taxTable(
          input({ year: '2030', expectedItems: [{ apartmentId: 'est', voce: 'cedolare' }] }),
        ),
        'user1',
        'cedolare',
      )?.reasons,
    ).toEqual(['missing-estimate', 'no-expected-source']);
  });

  it('a payable paid outside the paid of the table is da verificare, unless its F24 is assigned', () => {
    const at = (paid: { transactionId?: string }, changes: Record<string, unknown> = {}) =>
      rowOf(
        taxTable(
          input({
            expectedItems: [
              { apartmentId: 'est', voce: 'cedolare', year: '2026', amount: cents(40000) },
              { apartmentId: 'nord', voce: 'registro', year: '2026', amount: cents(500), paid },
            ],
            ...changes,
          }),
        ),
        'user1',
        'registro',
      );
    // A: paid by hand, no movement: its amount is in the paid (answer of 17 November 2026, R303).
    expect(at({})).toMatchObject({ reasons: [], paid: 500, expected: 0 });
    // Paid by hand beside an assigned payment of the same voce and year: never added twice (I6).
    const both = rowOf(
      taxTable(
        input({
          expectedItems: [
            { apartmentId: 'nord', voce: 'cedolare', year: '2026', amount: cents(40000), paid: {} },
          ],
        }),
      ),
      'user1',
      'cedolare',
    );
    expect(both).toMatchObject({ reasons: ['payable-and-payment'], paid: 40000 });
    // B: paid by a movement assigned to another voce: to be checked.
    expect(at({ transactionId: 'tx-ced' })?.reasons).toEqual(['payable-paid-outside']);
    // The movement is assigned to the registro of the year: in the paid, nothing to check.
    const assigned = parse('taxPayment', [
      {
        id: 'taxp-tx-ced',
        transactionId: 'tx-ced',
        parts: [
          { voce: 'cedolare', year: '2026', amount: 40000 },
          { voce: 'registro', year: '2026', amount: 60000 },
        ],
      },
    ]);
    expect(at({ transactionId: 'tx-ced' }, { taxPayments: assigned })).toMatchObject({
      reasons: [],
      paid: 60000,
      expected: 0,
    });
    // Assigned to another year: still outside.
    expect(
      at(
        { transactionId: 'tx-ced' },
        {
          taxPayments: parse('taxPayment', [
            {
              id: 'taxp-tx-ced',
              transactionId: 'tx-ced',
              parts: [{ voce: 'registro', year: '2025', amount: 100000 }],
            },
          ]),
        },
      )?.reasons,
    ).toEqual(['payable-paid-outside']);
    // C: a movement not booked is not paid from the CSV (R2).
    expect(
      at(
        { transactionId: 'tx-ced' },
        {
          taxPayments: assigned,
          transactions: parse('transaction', [
            tx('tx-imu1', -50000),
            tx('tx-ced', -100000, { booked: false }),
          ]),
        },
      )?.reasons,
    ).toEqual(['payable-paid-outside', 'stale-assignment']);
  });

  it('a payable still to pay beside an assigned payment of the same voce, year and apartment is da verificare', () => {
    const tables = taxTable(
      input({
        expectedItems: [
          { apartmentId: 'nord', voce: 'cedolare', year: '2026', amount: cents(40000) },
          { apartmentId: 'nord', voce: 'registro', year: '2026', amount: cents(500) },
        ],
      }),
    );
    // tx-ced pays 400,00 € of the cedolare 2026 of nord, and the payable of nord still expects it.
    expect(rowOf(tables, 'user1', 'cedolare')).toMatchObject({
      state: 'da-verificare',
      reasons: ['payable-and-payment'],
      paid: 40000,
      expected: 40000,
    });
    const other = taxTable(
      input({
        expectedItems: [
          { apartmentId: 'est', voce: 'cedolare', year: '2026', amount: cents(40000) },
          { apartmentId: 'nord', voce: 'registro', year: '2026', amount: cents(500) },
        ],
      }),
    );
    expect(rowOf(other, 'user1', 'cedolare')?.reasons).toEqual([]);
  });

  it('an estimate missing for one apartment of the taxpayer is da verificare, never a partial sum', () => {
    const tables = taxTable(
      input({
        estimates: parse('taxEstimate', [...estimates('nord', { imu: 100000 })]),
      }),
    );
    expect(rowOf(tables, 'user1', 'imu')).toEqual({
      voce: 'imu',
      state: 'da-verificare',
      reasons: ['missing-estimate'],
      paid: 50000,
      expected: 50000,
    });
  });

  it('IMU: a group of two taxpayers stays out, rates without amount or out of 1% are flagged', () => {
    const imuYear = (apartmentId: string, f24Group: string, rates: unknown[]) => ({
      id: `imu-${apartmentId}-2026`,
      apartmentId,
      year: '2026',
      f24Group,
      rates,
    });
    const tables = taxTable(
      input({
        imuYears: parse('imuYear', [
          imuYear('nord', 'g1', [{ index: 1, expected: 30000 }, { index: 2 }]),
          imuYear('est', 'g2', [{ index: 1, expected: 20000 }]),
          imuYear('sud', 'g2', [{ index: 1, expected: 20000 }]),
        ]),
        classes: parse('movementClass', [
          tasse('tx-imu1', { imu: { f24Group: 'g1', year: '2026', rateIndex: 1 } }),
          tasse('tx-ced'),
        ]),
      }),
    );
    // tx-imu1 pays 500,00 € on an expected 300,00 €: counted, to be checked.
    expect(rowOf(tables, 'user1', 'imu')).toEqual({
      voce: 'imu',
      state: 'da-verificare',
      reasons: ['imu-expected-missing', 'imu-mixed-taxpayers', 'imu-to-check'],
      estimate: 100000,
      paid: 50000,
      expected: 0,
    });
    expect(rowOf(tables, 'user2', 'imu')?.reasons).toEqual([
      'imu-mixed-taxpayers',
      'missing-estimate',
    ]);
  });

  it('TARI: an assumed match is not paid from the CSV and is flagged', () => {
    const tables = taxTable(
      input({
        matches: parse('match', [
          match('m1', 'tari-n1', 10000, { by: 'assumed' }),
          match('m2', 'tari-n2', 4000, { confirmed: false }),
        ]),
      }),
    );
    expect(rowOf(tables, 'user1', 'tari')).toEqual({
      voce: 'tari',
      state: 'da-verificare',
      reasons: ['assumed-payment'],
      estimate: 20005,
      paid: 0,
      expected: 10000,
    });
  });

  it('R612: an unpaid shared TARI notice counts for the share of its debit', () => {
    const shared = {
      groupId: 'g1',
      groupTotal: 15000,
      weight: 20000,
      outside: [{ label: '00000000000002', amount: 10000 }],
    };
    const tables = taxTable(
      input({
        matches: [],
        instalments: parse('instalment', [{ ...tari('tari-n1', 'nord', 3, 20000), shared }]),
      }),
    );
    expect(rowOf(tables, 'user1', 'tari')?.expected).toBe(10000);
  });

  it('a «tasse» debit of the year without assignment flags cedolare, IMU and registro', () => {
    const tables = taxTable(
      input({
        transactions: parse('transaction', [
          tx('tx-imu1', -50000),
          tx('tx-ced', -100000),
          tx('tx-free', -6700),
          tx('tx-old', -6700, { date: '2025-12-31' }),
          tx('tx-pending', -6700, { booked: false }),
        ]),
        classes: parse('movementClass', [
          tasse('tx-imu1', { imu: { f24Group: 'g1', year: '2026', rateIndex: 1 } }),
          tasse('tx-ced'),
          tasse('tx-free'),
          tasse('tx-old'),
          tasse('tx-pending'),
        ]),
      }),
    );
    for (const voce of ['cedolare', 'imu', 'registro']) {
      expect(rowOf(tables, 'user1', voce)?.reasons).toEqual(['unassigned-tax-movement']);
    }
    expect(rowOf(tables, 'user1', 'tari')?.reasons).toEqual([]);
    expect(rowOf(tables, 'user2', 'cedolare')?.reasons).toEqual(['missing-estimate']);
  });

  it('an assignment on a movement that is no longer «tasse» does not count and is flagged', () => {
    const tables = taxTable(
      input({
        classes: parse('movementClass', [
          tasse('tx-imu1', { imu: { f24Group: 'g1', year: '2026', rateIndex: 1 } }),
          tasse('tx-ced', { kind: 'altro', f24: undefined }),
        ]),
      }),
    );
    expect(rowOf(tables, 'user1', 'cedolare')).toMatchObject({
      state: 'da-verificare',
      reasons: ['stale-assignment'],
      paid: 0,
    });
    expect(rowOf(tables, 'user1', 'registro')?.state).toBe('in-linea');
  });

  it('IMU with only the annual total: paid as it is, checked on the year once every rate has an F24 (plan 13)', () => {
    const annualOnly = (apartmentId: string, annualTotal: number) => ({
      id: `imu-${apartmentId}-2026`,
      apartmentId,
      year: '2026',
      f24Group: 'g1',
      annualTotal,
      rates: [{ index: 1 }, { index: 2 }],
    });
    const at = (second: number | undefined, extra: Record<string, unknown> = {}) =>
      rowOf(
        taxTable(
          input({
            imuYears: parse('imuYear', [annualOnly('nord', 60000), annualOnly('est', 40000)]),
            transactions: parse('transaction', [
              tx('tx-imu1', -50000),
              tx('tx-ced', -100000),
              ...(second === undefined ? [] : [tx('tx-imu2', -second, extra)]),
            ]),
            classes: parse('movementClass', [
              tasse('tx-imu1', { imu: { f24Group: 'g1', year: '2026', rateIndex: 1 } }),
              tasse('tx-ced'),
              ...(second === undefined
                ? []
                : [tasse('tx-imu2', { imu: { f24Group: 'g1', year: '2026', rateIndex: 2 } })]),
            ]),
          }),
        ),
        'user1',
        'imu',
      );
    // Before the last rate: the paid as it is, no expected missing, no comparison yet.
    expect(at(undefined)).toEqual({
      voce: 'imu',
      state: 'da-verificare',
      reasons: ['imu-year-open'],
      estimate: 100000,
      paid: 50000,
      expected: 0,
    });
    expect(at(50000)).toEqual({
      voce: 'imu',
      state: 'in-linea',
      reasons: [],
      estimate: 100000,
      paid: 100000,
      expected: 0,
      difference: 0,
      annualDifference: 0,
    });
    // 0,10 € off the annual total is in line, 0,11 € is not (the threshold of the table, not 1%).
    expect(at(50010)).toMatchObject({ state: 'in-linea', annualDifference: 10 });
    expect(at(50011)).toMatchObject({
      state: 'discrepanza',
      reasons: [],
      annualDifference: 11,
      // The estimate is 1000,00 € too: both comparisons are 0,11 € off.
      discrepancyCauses: ['estimate', 'annual-total'],
    });
    // Out of the 1% of imu.ts: still the paid as it is, a discrepancy, never imu-to-check.
    expect(at(70000)).toMatchObject({
      state: 'discrepanza',
      reasons: [],
      paid: 120000,
      annualDifference: 20000,
      discrepancyCauses: ['estimate', 'annual-total'],
    });
    // An F24 not booked is not paid from the CSV (R2): to be checked.
    expect(at(50000, { booked: false })).toMatchObject({
      state: 'da-verificare',
      reasons: ['imu-to-check'],
      paid: 50000,
    });
  });

  it('IMU: the annual total is checked even when the estimate agrees with the paid', () => {
    const tables = taxTable(
      input({
        estimates: parse('taxEstimate', [
          ...estimates('nord', { imu: 60000 }),
          ...estimates('est', { imu: 40011 }),
        ]),
        imuYears: parse('imuYear', [
          {
            id: 'imu-nord-2026',
            apartmentId: 'nord',
            year: '2026',
            f24Group: 'g1',
            annualTotal: 100000,
            rates: [{ index: 1 }],
          },
        ]),
        apartments: parse('apartment', [apartment('nord', 'user1'), apartment('est', 'user1')]),
        transactions: parse('transaction', [tx('tx-imu1', -100011), tx('tx-ced', -100000)]),
      }),
    );
    expect(rowOf(tables, 'user1', 'imu')).toMatchObject({
      state: 'discrepanza',
      difference: 0,
      annualDifference: 11,
      discrepancyCauses: ['annual-total'],
    });
  });

  it('IMU: an F24 not yet booked is not paid and is to be checked', () => {
    const tables = taxTable(
      input({
        transactions: parse('transaction', [
          tx('tx-imu1', -50000, { booked: false }),
          tx('tx-ced', -100000),
        ]),
      }),
    );
    expect(rowOf(tables, 'user1', 'imu')).toMatchObject({
      state: 'da-verificare',
      reasons: ['imu-to-check'],
      paid: 0,
      expected: 50000,
    });
  });

  it('one taxpayer even with other spaces or another Unicode form of the same name', () => {
    const tables = taxTable(
      input({
        apartments: parse('apartment', [
          apartment('nord', 'Società Inventata'),
          apartment('est', ' Societa\u0300 Inventata '),
          apartment('sud', 'user2'),
        ]),
      }),
    );
    expect(tables.map((t) => [t.taxpayer, t.apartmentIds])).toEqual([
      ['Società Inventata', ['est', 'nord']],
      ['user2', ['sud']],
    ]);
  });

  it('the cedolare estimate of R182 is shown beside, never in the amounts', () => {
    const without = taxTable(input({ rentYears: [] }));
    expect(rowOf(without, 'user1', 'cedolare')).not.toHaveProperty('cedolareProposals');
    expect(rowOf(without, 'user1', 'cedolare')).toMatchObject({ paid: 40000, expected: 40000 });
  });
});

describe('taxYearWarnings (plan 10, task 3; plan 17, R308)', () => {
  const apartments = parse('apartment', [
    apartment('nord', 'user1'),
    apartment('est', 'user1'),
    apartment('sud', 'user2'),
  ]);
  const list = parse('taxEstimate', [
    ...estimates('nord', { imu: 1 }, '2026'),
    ...estimates('est', { imu: 1 }, '2028'),
  ]);

  it('any month, per taxpayer, while none of its apartments has an estimate in the year', () => {
    for (const today of ['2027-01-15', '2027-06-30', '2027-12-31']) {
      expect(taxYearWarnings({ today: isoDate(today), apartments, estimates: list })).toEqual([
        { apartmentIds: ['est', 'nord'], year: '2027', canCopy: true },
        { apartmentIds: ['sud'], year: '2027', canCopy: false },
      ]);
    }
  });

  it('nothing once one apartment of the taxpayer has an estimate', () => {
    expect(taxYearWarnings({ today: isoDate('2028-02-01'), apartments, estimates: list })).toEqual([
      { apartmentIds: ['sud'], year: '2028', canCopy: false },
    ]);
  });
});

describe('taxTable, answers of 17 November 2026 (plan 17)', () => {
  const condo = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    apartmentId: 'nord',
    kind: 'condominio',
    esercizio: '2025-26',
    rateIndex: 1,
    rateCount: 1,
    dueDate: '2026-12-20',
    rata: 40000,
    quotaProprieta: 10000,
    conguaglioPrec: 0,
    coversFrom: '2026-01',
    coversTo: '2026-12',
    ...extra,
  });

  it('condominio: the owners part in the year of the debit, else of the due date (R305)', () => {
    const row = (year: string) =>
      rowOf(
        taxTable(
          input({
            year,
            instalments: parse('instalment', [
              condo('c-paid', { dueDate: '2025-12-20' }),
              condo('c-due'),
              condo('c-str', { straordinaria: true, rata: 30000, quotaProprieta: 0 }),
            ]),
            matches: parse('match', [
              match('mc', 'c-paid', 40000, { transactionDate: '2026-01-07' }),
              match('ms', 'c-str', 30000, { transactionDate: '2026-03-01' }),
            ]),
            recoveries: parse('tenantRecovery', [
              {
                id: 'rec-1',
                apartmentId: 'nord',
                instalmentId: 'c-str',
                amount: 5000,
                shares: [{ tenantId: 'ten-1', amount: 5000 }],
                status: 'da-recuperare',
              },
            ]),
          }),
        ),
        'user1',
        'condominio',
      );
    // 2026: 100,00 € of c-paid (debited in January) + 250,00 € of the extraordinary less the
    // recovery; 100,00 € of c-due expected.
    expect(row('2026')).toMatchObject({
      reasons: ['owner-share-to-check'],
      paid: 35000,
      expected: 10000,
    });
    expect(row('2025')).toMatchObject({ paid: 0, expected: 0 });
  });

  it('a discrepancy confirmed with a note no longer warns, until the difference changes (R304)', () => {
    const confirmation = (difference: number) =>
      parse('taxConfirmation', [
        {
          id: 'taxc-est-2026-cedolare',
          apartmentId: 'est',
          year: '2026',
          voce: 'cedolare',
          difference,
          note: 'Arrotondamento',
        },
      ]);
    const row = (difference: number) =>
      rowOf(taxTable(input({ confirmations: confirmation(difference) })), 'user1', 'cedolare');
    expect(row(-11)).toMatchObject({
      state: 'confermata',
      difference: -11,
      discrepancyCauses: ['estimate'],
      confirmationId: 'taxc-est-2026-cedolare',
      confirmationNote: 'Arrotondamento',
    });
    expect(row(-12)).toMatchObject({ state: 'discrepanza' });
    expect(row(-12)).not.toHaveProperty('confirmationId');
    expect(row(-12)).not.toHaveProperty('confirmationNote');
  });

  it('parts that no longer make the debit, once the IMU rate is gone, are stale (R307)', () => {
    const row = rowOf(
      taxTable(
        input({
          classes: parse('movementClass', [tasse('tx-imu1'), tasse('tx-ced'), tasse('tx-in')]),
          taxPayments: parse('taxPayment', [
            {
              id: 'taxp-tx-ced',
              transactionId: 'tx-ced',
              parts: [{ voce: 'cedolare', year: '2026', amount: 100000 }],
            },
            {
              id: 'taxp-tx-imu1',
              transactionId: 'tx-imu1',
              parts: [{ voce: 'cedolare', year: '2026', amount: 10000 }],
            },
          ]),
        }),
      ),
      'user1',
      'cedolare',
    );
    expect(row?.reasons).toContain('stale-assignment');
    expect(row?.paid).toBe(100000);
  });

  it('a mixed F24: its cedolare part counts, the IMU rate gets the rest (R307)', () => {
    const tables = taxTable(
      input({
        taxPayments: parse('taxPayment', [
          {
            id: 'taxp-tx-ced',
            transactionId: 'tx-ced',
            parts: [{ voce: 'cedolare', year: '2025', amount: 100000 }],
          },
          {
            id: 'taxp-tx-imu1',
            transactionId: 'tx-imu1',
            parts: [{ voce: 'cedolare', year: '2026', amount: 10000 }],
          },
        ]),
      }),
    );
    expect(rowOf(tables, 'user1', 'cedolare')).toMatchObject({ paid: 10000 });
    // 500,00 € debited, 100,00 € of cedolare: 400,00 € for the IMU rate of 500,00 €, out of 1%.
    expect(rowOf(tables, 'user1', 'imu')).toMatchObject({ reasons: ['imu-to-check'] });
  });
});

describe('buildTaxWorkbook and taxFilePath (plan 10, task 5)', () => {
  const apartments = parse('apartment', [
    {
      ...apartment('nord', 'user1'),
      address: 'Via Inventata 1',
      cadastre: [
        { sheet: '1', parcel: '2', sub: '3' },
        { sheet: '1', parcel: '2', sub: '4' },
      ],
    },
    apartment('sud', 'user2'),
    { ...apartment('vecchio', 'user1'), deleted: true },
  ]);
  const contracts = parse('contract', [
    {
      id: 'ctr-sud',
      apartmentId: 'sud',
      type: '3+2',
      start: '2024-04',
      end: '2029-03',
      settlement: 'intero-contratto',
      taxRegime: 'ordinario',
    },
    {
      id: 'ctr-nord',
      apartmentId: 'nord',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
      agreedRent: true,
      forStudents: true,
      durationMonths: 12,
      signedOn: '2025-09-20',
      registration: { code: 'CODICE-INVENTATO', date: '2025-10-05' },
      taxRegime: 'cedolare',
      cedolareRateBp: 1050,
      rent: [
        { from: '2025-10', monthlyRent: 150000, monthlyAdvance: 20000 },
        { from: '2026-10', monthlyRent: 155000, monthlyAdvance: 20000 },
      ],
    },
    {
      id: 'ctr-del',
      apartmentId: 'nord',
      type: 'altro',
      start: '2020-01',
      end: '2020-12',
      settlement: 'annuale',
      deleted: true,
    },
  ]);
  const text = (value: string) => ({ kind: 'text', value });

  it('lists every live property, contract and rent entry, as data', () => {
    const workbook = buildTaxWorkbook({ apartments, contracts });
    expect(workbook.sheets.map((s) => s.name)).toEqual(['Immobili', 'Contratti', 'Canoni']);
    // R408: the header of each sheet bold and frozen.
    expect(workbook.sheets.map((s) => s.header)).toEqual([0, 0, 0]);
    const [immobili, contratti, canoni] = workbook.sheets;
    expect(immobili?.rows).toEqual([
      ['Appartamento', 'Nome', 'Locatore', 'Indirizzo', 'Dati catastali'].map(text),
      [
        text('nord'),
        text('nord'),
        text('user1'),
        text('Via Inventata 1'),
        text('foglio 1, particella 2, sub 3; foglio 1, particella 2, sub 4'),
      ],
      [text('sud'), text('sud'), text('user2'), null, null],
    ]);
    expect(contratti?.rows[0]).toEqual(
      [
        'Appartamento',
        'Contratto',
        'Tipo',
        'Inizio',
        'Fine',
        'Durata (mesi)',
        'Firmato il',
        'Codice di registrazione',
        'Registrato il',
        'Canone concordato',
        'Per studenti',
        'Regime',
        'Aliquota cedolare (%)',
      ].map(text),
    );
    expect(contratti?.rows.slice(1)).toEqual([
      [
        text('nord'),
        text('ctr-nord'),
        text('1+1'),
        text('10/2025'),
        text('09/2027'),
        { kind: 'int', value: 12 },
        { kind: 'date', value: '2025-09-20' },
        text('CODICE-INVENTATO'),
        { kind: 'date', value: '2025-10-05' },
        text('sì'),
        text('sì'),
        text('cedolare'),
        text('10,50'),
      ],
      [
        text('sud'),
        text('ctr-sud'),
        text('3+2'),
        text('04/2024'),
        text('03/2029'),
        null,
        null,
        null,
        null,
        text('no'),
        text('no'),
        text('ordinario'),
        null,
      ],
    ]);
    expect(canoni?.rows).toEqual([
      ['Contratto', 'Dal', 'Canone mensile', 'Acconto mensile'].map(text),
      [
        text('ctr-nord'),
        text('10/2025'),
        { kind: 'euro', value: 150000 },
        { kind: 'euro', value: 20000 },
      ],
      [
        text('ctr-nord'),
        text('10/2026'),
        { kind: 'euro', value: 155000 },
        { kind: 'euro', value: 20000 },
      ],
    ]);
  });

  it('goes to Riservato_proprietari/Tasse/<anno>', () => {
    expect(taxFilePath('2026')).toBe('Riservato_proprietari/Tasse/2026/Tasse_2026.xlsx');
    expect(() => taxFilePath('26')).toThrow(RangeError);
  });
});

describe('taxDebits (plan 53, in the core since plan 84, R-G24)', () => {
  const tx = (id: string, date: string, amount: number, over: Record<string, unknown> = {}) => ({
    id,
    apartmentId: 'a1',
    date,
    amount,
    description: `BANCA ${id}`,
    ...over,
  });
  const cls = (transactionId: string, over: Record<string, unknown> = {}) => ({
    id: `c-${transactionId}`,
    transactionId,
    kind: 'tasse',
    apartmentId: 'a1',
    ...over,
  });
  const parts = (transactionId: string, ...list: [string, string, number][]) => ({
    id: `taxp-${transactionId}`,
    transactionId,
    parts: list.map(([voce, year, amount]) => ({ voce, year, amount })),
  });
  const debits = (movements: Record<string, unknown[]>, year = '2026') =>
    taxDebits({
      year,
      apartmentIds: ['a1', 'a2'],
      classes: [],
      transactions: [],
      taxPayments: [],
      expectedItems: [],
      ...movements,
    } as never);

  it('lists the debits taxTable calls unassigned, and no other movement', () => {
    const list = debits({
      transactions: [
        tx('t-ok', '2026-06-16', -30000),
        tx('t-f24', '2026-06-17', -5000),
        tx('t-other-year', '2025-06-16', -100),
        tx('t-other-taxpayer', '2026-06-16', -100),
        tx('t-pending', '2026-06-16', -100, { booked: false }),
        tx('t-credit', '2026-06-16', 100),
        tx('t-paid', '2026-06-16', -100),
        tx('t-paid-elsewhere', '2026-06-15', -100),
        tx('t-same-day', '2026-06-16', -100),
        tx('t-deleted', '2026-06-16', -100, { deleted: true }),
        tx('t-not-tax', '2026-06-16', -100),
        tx('t-deleted-class', '2026-06-16', -100),
        tx('t-no-class', '2026-06-16', -100),
      ],
      classes: [
        cls('t-same-day'),
        cls('t-ok', { apartmentId: 'a2' }),
        cls('t-f24', { f24: true }),
        cls('t-other-year'),
        cls('t-other-taxpayer', { apartmentId: 'a3' }),
        cls('t-pending'),
        cls('t-credit'),
        cls('t-paid'),
        cls('t-paid-elsewhere'),
        cls('t-deleted'),
        cls('t-not-tax', { kind: 'spesa' }),
        cls('t-deleted-class', { deleted: true }),
        cls('t-gone-movement'),
      ],
      // Marked paid with its movement: the payable says what it is (of this taxpayer only).
      expectedItems: [
        { apartmentId: 'a1', voce: 'cedolare', year: '2026', paid: { transactionId: 't-paid' } },
        {
          apartmentId: 'a3',
          voce: 'cedolare',
          year: '2026',
          paid: { transactionId: 't-paid-elsewhere' },
        },
      ],
    });
    // Newest first; the same day by the id of the movement.
    expect(list.map((d) => d.transactionId)).toEqual([
      't-f24',
      't-ok',
      't-same-day',
      't-paid-elsewhere',
    ]);
    expect(list.slice(0, 2)).toEqual([
      {
        transactionId: 't-f24',
        date: '2026-06-17',
        amount: 5000,
        apartmentId: 'a1',
        description: 'BANCA t-f24',
        imu: false,
        f24: true,
        parts: [],
        shares: [],
        stale: false,
        gone: false,
      },
      {
        transactionId: 't-ok',
        date: '2026-06-16',
        amount: 30000,
        // The apartment of the class, not of the account.
        apartmentId: 'a2',
        description: 'BANCA t-ok',
        imu: false,
        f24: false,
        parts: [],
        shares: [],
        stale: false,
        gone: false,
      },
    ]);
  });

  it('carries the parts, by the day of the debit or the year of a part, and says when they are stale', () => {
    const imu = { imu: { f24Group: 'a1', year: '2026', rateIndex: 1 }, f24: true };
    const movements = {
      transactions: [
        tx('t-split', '2026-06-16', -30000),
        tx('t-late', '2027-01-10', -20000),
        tx('t-wrong', '2026-03-01', -10000),
        tx('t-imu', '2026-06-18', -80000),
        tx('t-imu-whole', '2026-06-19', -500),
        tx('t-unclassed', '2026-02-01', -700),
        tx('t-bollo', '2026-05-02', -1600),
        tx('t-imu-other', '2026-05-01', -900),
      ],
      classes: [
        cls('t-split'),
        cls('t-late'),
        cls('t-wrong'),
        cls('t-imu', imu),
        cls('t-imu-whole', imu),
        cls('t-unclassed', { kind: 'spesa' }),
        cls('t-bollo'),
        cls('t-imu-other', imu),
      ],
      taxPayments: [
        parts('t-split', ['cedolare', '2026', 20000], ['registro', '2026', 10000]),
        parts('t-late', ['cedolare', '2026', 20000]),
        parts('t-wrong', ['registro', '2026', 9000]),
        parts('t-imu-whole', ['cedolare', '2026', 500]),
        parts('t-unclassed', ['cedolare', '2026', 700]),
        { ...parts('t-imu', ['cedolare', '2026', 1]), deleted: true },
        // R464: «paga altro» holds on a plain «Tasse» debit, never on an F24 of an IMU rate.
        { ...parts('t-bollo'), other: 'bollo' },
        { ...parts('t-imu-other'), other: 'bollo' },
      ],
    };
    expect(
      debits(movements).map((d) => [d.transactionId, d.parts.length, d.imu, d.stale, d.gone]),
    ).toEqual([
      ['t-late', 1, false, false, false],
      ['t-imu-whole', 1, true, true, false],
      ['t-imu', 0, true, false, false],
      ['t-split', 2, false, false, false],
      ['t-bollo', 0, false, false, false],
      ['t-imu-other', 0, true, true, false],
      ['t-wrong', 1, false, true, false],
      ['t-unclassed', 1, false, true, true],
    ]);
    expect(debits(movements, '2027').map((d) => d.transactionId)).toEqual(['t-late']);
    expect(debits(movements, '2025')).toEqual([]);
  });
});

describe('taxTotals (plan 98, #51)', () => {
  it('sums each column over the rows that have the amount, and counts the others', () => {
    expect(
      taxTotals([
        { estimate: 100000, paid: 50000, expected: 50000, difference: 0 },
        { paid: 20000 },
        { estimate: 30000, expected: 10000, difference: -20000 },
      ] as never),
    ).toEqual({
      estimate: { amount: 130000, missing: 1 },
      paid: { amount: 70000, missing: 1 },
      expected: { amount: 60000, missing: 1 },
      difference: { amount: -20000, missing: 1 },
    });
  });

  it('is all zero with no rows', () => {
    const zero = { amount: 0, missing: 0 };
    expect(taxTotals([])).toEqual({
      estimate: zero,
      paid: zero,
      expected: zero,
      difference: zero,
    });
  });
});
