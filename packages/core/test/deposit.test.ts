import { describe, expect, it } from 'vitest';
import {
  ContractSchema,
  PaymentSchema,
  TenancySchema,
  commitChange,
  continuousStays,
  depositChecks,
  depositParts,
  loadContractStatus,
  loadDepositReturn,
  recordPath,
  recordSchemas,
  saveLegalRate,
  withheldRecoveries,
  yearMonth,
  confirmPastYear,
} from '../src/index';
import type { DepositReturnInput, RecordKind } from '../src/index';
import { cents } from '../src/money';
import { isoDate } from '../src/period';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// Invented names and amounts only (plan 11).
const base = { v: 1, rev: 1 };
const tenancy = (id: string, extra: Record<string, unknown> = {}) =>
  TenancySchema.parse({
    ...base,
    id,
    apartmentId: 'app-c',
    tenantId: 'ten-anna',
    room: 'A',
    from: '2025-10',
    to: '2026-09',
    monthlyRent: 35000,
    monthlyForfait: 3000,
    expectedDeposit: 50000,
    ...extra,
  });
const payment = (id: string, extra: Record<string, unknown> = {}) =>
  PaymentSchema.parse({
    ...base,
    id,
    apartmentId: 'app-c',
    tenantId: 'ten-anna',
    date: '2025-09-25',
    amount: 50000,
    confirmed: true,
    kind: 'caparra',
    source: 'manual',
    ...extra,
  });

describe('depositChecks (plan 11, task 3)', () => {
  it('one status per tenant and apartment', () => {
    const tenancies = [
      tenancy('t-anna'),
      tenancy('t-bruno', { tenantId: 'ten-bruno', room: 'B' }),
      tenancy('t-carla', { tenantId: 'ten-carla', room: 'C' }),
      tenancy('t-dario', { tenantId: 'ten-dario', room: 'D', expectedDeposit: undefined }),
      tenancy('t-del', { tenantId: 'ten-elena', deleted: true }),
    ];
    const payments = [
      payment('p-anna'),
      payment('p-anna-back', { amount: -50000, date: '2026-10-05' }),
      payment('p-bruno', { tenantId: 'ten-bruno', amount: 30000 }),
      payment('p-carla-unconfirmed', { tenantId: 'ten-carla', confirmed: false }),
      payment('p-carla-rent', { tenantId: 'ten-carla', kind: 'canone' }),
      payment('p-carla-del', { tenantId: 'ten-carla', deleted: true }),
      payment('p-carla-other', { tenantId: 'ten-carla', apartmentId: 'app-a' }),
    ];
    expect(depositChecks({ tenancies, payments })).toEqual([
      {
        apartmentId: 'app-c',
        tenantId: 'ten-anna',
        expected: 50000,
        paid: 50000,
        returned: 50000,
        kept: false,
        status: 'versata',
      },
      {
        apartmentId: 'app-c',
        tenantId: 'ten-bruno',
        expected: 50000,
        paid: 30000,
        returned: 0,
        kept: false,
        status: 'diversa',
      },
      {
        apartmentId: 'app-c',
        tenantId: 'ten-carla',
        expected: 50000,
        paid: 0,
        returned: 0,
        kept: false,
        status: 'mancante',
      },
      {
        apartmentId: 'app-c',
        tenantId: 'ten-dario',
        paid: 0,
        returned: 0,
        kept: false,
        status: 'non-impostata',
      },
    ]);
  });

  it('a deposit paid with no expected one is paid (user1, 16 Dec 2026, R551)', () => {
    const tenancies = [tenancy('t-1', { expectedDeposit: undefined })];
    expect(depositChecks({ tenancies, payments: [payment('p')] })[0]?.status).toBe('versata');
    expect(depositChecks({ tenancies, payments: [] })[0]?.status).toBe('non-impostata');
  });

  it('a renewal uses the expected deposit of the latest tenancy, and one deposit', () => {
    const tenancies = [
      tenancy('t-2', { from: '2026-10', to: '2027-09', expectedDeposit: 60000 }),
      tenancy('t-1'),
    ];
    expect(depositChecks({ tenancies, payments: [payment('p')] })).toEqual([
      {
        apartmentId: 'app-c',
        tenantId: 'ten-anna',
        expected: 60000,
        paid: 50000,
        returned: 0,
        kept: false,
        status: 'diversa',
      },
    ]);
  });
});

async function seed(
  store: MemoryStore,
  records: [RecordKind, Record<string, unknown> & { id: string }][],
) {
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'Dati di prova.',
      changes: records.map(([kind, r]) => ({
        path: recordPath(kind, r.id),
        after: recordSchemas[kind].parse(r),
      })),
    },
    clock,
    ids(`s${String(records.length)}`),
  );
}

const returnInput = (extra: Partial<DepositReturnInput> = {}): DepositReturnInput => ({
  apartmentId: 'app-c',
  tenantId: 'ten-anna',
  extraCharges: [{ label: 'Zanzariera', amount: cents(2500) }],
  ...extra,
});

// Plan 17 (R301, R302): rates from the store, dates from the stay, conguaglio from the settlement.
const apartmentRecord = {
  ...base,
  id: 'app-c',
  name: 'app-c',
  locatore: 'user2',
  posti: 2,
  annualitaStart: { month: 10, day: 1 },
};
const contractRecord = (id: string, start: string, end: string, tenancyIds: string[]) => ({
  ...base,
  id,
  apartmentId: 'app-c',
  type: '1+1',
  start,
  end,
  settlement: 'annuale',
  tenancyIds,
});
const rate = (year: string) => ({ ...base, id: `tasso-${year}`, year, rateBp: 200 });
async function depositStore(extra: [RecordKind, Record<string, unknown> & { id: string }][] = []) {
  const store = new MemoryStore();
  await seed(store, [
    ['apartment', apartmentRecord],
    ['contract', contractRecord('ctr-1', '2025-10', '2026-09', ['t-anna'])],
    ['tenancy', tenancy('t-anna', { to: '2026-02' })],
    ['payment', payment('p-anna')],
    ['legalRate', rate('2025')],
    ['legalRate', rate('2026')],
    ...extra,
  ]);
  return store;
}

describe('loadDepositReturn (plan 11, task 3; plan 17, R302)', () => {
  it('interest from entry to exit, conguaglio of the exit period and what is paid apart', async () => {
    const store = await depositStore([
      [
        'bill',
        {
          ...base,
          id: 'luce',
          apartmentId: 'app-c',
          supplier: 'Luce',
          category: 'elettricita',
          periodStart: '2025-10-01',
          periodEnd: '2025-10-31',
          amount: 4000,
          includedInConguaglio: true,
          sharedWithTenants: true,
          filePath: 'luce.pdf',
          fileHash: 'h-luce',
        },
      ],
      [
        'match',
        {
          ...base,
          id: 'm-luce',
          itemType: 'bill',
          itemId: 'luce',
          transactionId: 'tx-luce',
          transactionDate: '2025-11-03',
          amount: 4000,
          part: 'amount',
          confirmed: true,
          by: 'manual',
        },
      ],
      [
        'payment',
        payment('p-cong', {
          kind: 'conguaglio',
          amount: 500,
          date: '2026-03-01',
          forMonth: '2026-01',
        }),
      ],
    ]);
    const before = await snapshot(store);
    // 500,00 € at 2% for October 2025..February 2026 (5 whole months): 4,1666… → 4,17 €. The bill
    // goes all to Anna, alone in two beds (plan 21): 40,00 €; the 5,00 € already paid on a line of
    // its own.
    expect(await loadDepositReturn(store, returnInput())).toEqual({
      status: 'computed',
      statement: {
        total: 50000 + 417 - 4000 + 500 - 2500,
        lines: [
          { label: 'Caparra', amount: 50000 },
          { label: 'Interessi legali', amount: 417 },
          { label: 'Conguaglio bollette', amount: -4000 },
          { label: 'Conguaglio già versato', amount: 500 },
          { label: 'Zanzariera', amount: -2500 },
        ],
      },
      recoveriesWaiting: 0,
      toCheck: [],
      // Rule 5: the months after the only bill, up to the exit, no estimate; water never billed.
      missing: [{ category: 'elettricita', months: ['2025-11', '2025-12', '2026-01', '2026-02'] }],
    });
    const typed = await loadDepositReturn(store, returnInput({ conguaglio: cents(3000) }));
    expect(typed.status === 'computed' && typed.statement.lines[2]?.amount).toBe(-3000);
    expect(typed.status === 'computed' && typed.missing).toEqual([]);
    expect(await snapshot(store)).toEqual(before);
  });

  it('rule 5: a bill not paid yet does not cover its months; one left out is not expected', async () => {
    const bill = (
      id: string,
      extra: Record<string, unknown>,
    ): [RecordKind, Record<string, unknown> & { id: string }] => [
      'bill',
      {
        ...base,
        id,
        apartmentId: 'app-c',
        supplier: 'Gestore',
        category: 'gas',
        periodStart: '2025-12-15',
        periodEnd: '2026-02-28',
        amount: 4000,
        includedInConguaglio: true,
        sharedWithTenants: true,
        filePath: `${id}.pdf`,
        fileHash: `h-${id}`,
        ...extra,
      },
    ];
    const store = await depositStore([
      bill('gas', {}),
      bill('mia', { category: 'internet', sharedWithTenants: false }),
      bill('fuori', { category: 'acqua', includedInConguaglio: false }),
      // Left out on purpose: its month is not asked for later. An `altro` bill expects nothing.
      bill('scelta', {
        includedInConguaglio: false,
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
      }),
      bill('una', { category: 'altro' }),
    ]);
    const result = await loadDepositReturn(store, returnInput());
    expect(result.status === 'computed' && result.missing).toEqual([
      { category: 'gas', months: ['2025-12', '2026-02'] },
    ]);
  });

  it('a renewal keeps the deposit: interest over the whole continuous stay, more payments too', async () => {
    const store = await depositStore([
      ['tenancy', tenancy('t-anna-2', { from: '2026-03', to: '2026-09' })],
      ['payment', payment('p-anna-2', { amount: 10000, date: '2026-03-01' })],
    ]);
    // 600,00 € at 2% for 12 months: 12,00 €.
    const result = await loadDepositReturn(store, returnInput({ conguaglio: cents(0) }));
    expect(result.status === 'computed' && result.statement.lines.slice(0, 2)).toEqual([
      { label: 'Caparra', amount: 60000 },
      { label: 'Interessi legali', amount: 1200 },
    ]);
  });

  it('refuses, until user1 answers, a partial return and several separate stays (R302)', async () => {
    const partial = await depositStore([
      ['payment', payment('p-back', { amount: -20000, date: '2026-03-05' })],
    ]);
    expect(await loadDepositReturn(partial, returnInput({ conguaglio: cents(0) }))).toEqual({
      status: 'refused',
      reason: 'partial-return',
    });
    const twice = await depositStore([
      ['tenancy', tenancy('t-anna-2', { from: '2026-06', to: '2026-08' })],
    ]);
    expect(await loadDepositReturn(twice, returnInput({ conguaglio: cents(0) }))).toEqual({
      status: 'refused',
      reason: 'several-stays',
    });
  });

  it('R554: a tenant who stays across months without a contract does not exit at the old end', async () => {
    const store = new MemoryStore();
    const records: [RecordKind, Record<string, unknown> & { id: string }][] = [
      ['apartment', apartmentRecord],
      ['contract', contractRecord('ctr-1', '2025-10', '2026-09', ['t-anna'])],
      ['contract', contractRecord('ctr-2', '2026-12', '2030-11', ['t-anna-2'])],
      ['tenancy', tenancy('t-anna')],
      ['tenancy', tenancy('t-anna-2', { from: '2026-12', to: undefined })],
      ['payment', payment('p-anna')],
      ['legalRate', rate('2026')],
    ];
    await seed(store, records);
    const input = returnInput({ conguaglio: cents(0), today: isoDate('2027-01-15') });
    // One stay, still running: no exit at the end of the old contract.
    expect(await loadDepositReturn(store, input)).toEqual({ status: 'refused', reason: 'no-exit' });
    // Another tenant's contract in the gap: two stays, as before.
    const other = new MemoryStore();
    await seed(other, [
      ...records,
      ['contract', contractRecord('ctr-3', '2026-10', '2026-11', ['t-bruno'])],
      ['tenancy', tenancy('t-bruno', { tenantId: 'ten-bruno', from: '2026-10', to: '2026-11' })],
    ]);
    expect(await loadDepositReturn(other, input)).toEqual({
      status: 'refused',
      reason: 'several-stays',
    });
  });

  describe('R555: interest only on the months of a running contract with the rent paid', () => {
    const interestLine = (r: Awaited<ReturnType<typeof loadDepositReturn>>) =>
      r.status === 'computed' ? r.statement.lines[1] : r;

    it('earns nothing in the months without a contract that a renewal joins', async () => {
      const store = new MemoryStore();
      await seed(store, [
        ['apartment', apartmentRecord],
        ['contract', contractRecord('ctr-1', '2025-10', '2026-09', ['t-anna'])],
        ['contract', contractRecord('ctr-2', '2026-12', '2027-02', ['t-anna-2'])],
        ['tenancy', tenancy('t-anna')],
        ['tenancy', tenancy('t-anna-2', { from: '2026-12', to: '2027-02' })],
        ['payment', payment('p-anna')],
        ['legalRate', rate('2025')],
        ['legalRate', rate('2026')],
        ['legalRate', rate('2027')],
      ]);
      const result = await loadDepositReturn(
        store,
        returnInput({ conguaglio: cents(0), today: isoDate('2027-06-15') }),
      );
      // 500,00 € at 2%: 15 months of contract (Oct 2025 - Sep 2026, Dec 2026 - Feb 2027), not 17.
      expect(interestLine(result)).toEqual({ label: 'Interessi legali', amount: 1250 });
    });

    it('leaves out a month the statements cover with no rent paid, not one they do not cover', async () => {
      const extra = (
        rentFor: string[],
      ): [RecordKind, Record<string, unknown> & { id: string }][] => [
        [
          'account',
          { ...base, id: 'acc-1', apartmentId: 'app-c', label: 'Conto', bankProfileId: 'bp' },
        ],
        [
          'statement',
          {
            ...base,
            id: 'st-1',
            accountId: 'acc-1',
            bankProfileId: 'bp',
            fileName: 'e.csv',
            suggestedPath: 'e.csv',
            from: '2025-10-01',
            to: '2025-12-31',
            periodSource: 'file',
            rowCount: 0,
            transactionIds: [],
            held: [],
          },
        ],
        ...rentFor.map((m): [RecordKind, Record<string, unknown> & { id: string }] => [
          'payment',
          payment(`rent-${m}`, { kind: 'canone', amount: 38000, date: `${m}-05`, forMonth: m }),
        ]),
      ];
      const run = async (rentFor: string[]) =>
        interestLine(
          await loadDepositReturn(
            await depositStore(extra(rentFor)),
            returnInput({ conguaglio: cents(0) }),
          ),
        );
      // Months: Oct, Nov, Dec 2025 (covered) and Jan, Feb 2026 (not covered: count).
      // Oct paid only: Oct + Jan + Feb = 3 months (1 in 2025, 2 in 2026): 250,00 -> 2,50 EUR.
      expect(await run(['2025-10'])).toEqual({ label: 'Interessi legali', amount: 250 });
      // Nothing paid: Jan and Feb only: 500,00 x 2% x 2 / 12 = 1,67 EUR.
      expect(await run([])).toEqual({ label: 'Interessi legali', amount: 167 });
      // All three covered months paid: the five months of the stay: 4,17 EUR.
      expect(await run(['2025-10', '2025-11', '2025-12'])).toEqual({
        label: 'Interessi legali',
        amount: 417,
      });
    });
  });

  it('keeps from the deposit a recovery of a tenant gone from the period of the expense', async () => {
    const recovery = (id: string, extra: Record<string, unknown>) => ({
      ...base,
      id,
      apartmentId: 'app-c',
      transactionId: 'tx-x',
      amount: 1500,
      shares: [{ tenantId: 'ten-anna', amount: 1500 }],
      status: 'da-recuperare',
      // Its period (`settlementPeriodOf`, R177) is 2026-27, where Anna is not.
      date: '2027-11-15',
      ...extra,
    });
    const store = await depositStore([
      ['contract', contractRecord('ctr-2', '2026-10', '2028-09', [])],
      [
        'transaction',
        {
          ...base,
          id: 'tx-x',
          apartmentId: 'app-c',
          date: '2026-10-15',
          amount: -1500,
          description: 'Fornitore',
          statementHash: 'h',
        },
      ],
      [
        'movementClass',
        { ...base, id: 'mc-tx-x', transactionId: 'tx-x', kind: 'altro', apartmentId: 'app-c' },
      ],
      [
        'instalment',
        {
          ...base,
          id: 'str-1',
          apartmentId: 'app-c',
          kind: 'condominio',
          esercizio: '2026-27',
          rateIndex: 1,
          rateCount: 1,
          dueDate: '2026-10-20',
          rata: 3000,
          quotaProprieta: 0,
          conguaglioPrec: 0,
          coversFrom: '2026-10',
          coversTo: '2026-10',
          straordinaria: true,
        },
      ],
      // No statement covers its debit: to verify (B1), never taken as paid, so it is not in.
      ['tenantRecovery', recovery('rec-6', { transactionId: undefined, instalmentId: 'str-1' })],
      // A movement that is no expense of the apartment: never counted.
      ['tenantRecovery', recovery('rec-7', { transactionId: 'tx-nessuno' })],
      ['tenantRecovery', recovery('rec-1', {})],
      ['tenantRecovery', recovery('rec-2', { status: 'non-recuperabile' })],
      ['tenantRecovery', recovery('rec-3', { periodLabel: '2026-27' })],
      // In a period where she was there: in that conguaglio, not here.
      ['tenantRecovery', recovery('rec-4', { date: '2026-01-15' })],
      [
        'tenantRecovery',
        recovery('rec-5', {
          transactionId: undefined,
          amount: -700,
          shares: [{ tenantId: 'ten-anna', amount: -700 }],
        }),
      ],
    ]);
    const result = await loadDepositReturn(store, returnInput({ conguaglio: cents(0) }));
    expect(result.status === 'computed' && result.statement.lines.slice(3, 5)).toEqual([
      { label: 'Recupero rec-1', amount: -1500 },
      { label: 'Recupero rec-5', amount: 700 },
    ]);
    // rec-6: its instalment is to verify (B1); rec-7: the movement is no expense of the apartment.
    expect(result.status === 'computed' && result.statement.lines).toHaveLength(6);
    // Plan 106: the two recoveries are the lines right before the charge typed (a code, not a label).
    expect(result.status === 'computed' && result.recoveryLines).toBe(2);
    expect(result.status === 'computed' && result.statement.lines.at(-1)?.label).toBe('Zanzariera');
    expect(result.status === 'computed' && result.recoveriesWaiting).toBe(1); // rec-6 waits for its debit
    // Item 6 (G2-I2): the instalment confirmed paid by hand, its recovery is kept as the others.
    await confirmPastYear(store, { year: '2026', today: '2027-11-20' }, 'p1', clock, ids('h'));
    const after = await loadDepositReturn(store, returnInput({ conguaglio: cents(0) }));
    expect(after.status === 'computed' && after.recoveriesWaiting).toBe(0);
    expect(after.status === 'computed' && after.statement.lines.map((l) => l.label)).toContain(
      'Recupero rec-6',
    );
  });

  it('refusals', async () => {
    const store = await depositStore([
      ['tenancy', tenancy('t-bruno', { tenantId: 'ten-bruno', room: 'B', to: '2026-02' })],
      [
        'tenancy',
        tenancy('t-carla', { tenantId: 'ten-carla', room: 'B', from: '2026-03', to: undefined }),
      ],
      ['payment', payment('p-bruno', { tenantId: 'ten-bruno' })],
      ['payment', payment('p-bruno-back', { tenantId: 'ten-bruno', amount: -50000 })],
      ['payment', payment('p-carla', { tenantId: 'ten-carla' })],
      [
        'tenancy',
        tenancy('t-dario', { tenantId: 'ten-dario', room: 'B', from: '2027-01', to: '2027-02' }),
      ],
      ['payment', payment('p-dario', { tenantId: 'ten-dario' })],
    ]);
    const reason = async (extra: Partial<DepositReturnInput>) =>
      ((await loadDepositReturn(store, returnInput(extra))) as { reason?: string }).reason;
    expect(await reason({ tenantId: 'ten-elena' })).toBe('no-deposit');
    expect(await reason({ tenantId: 'ten-bruno' })).toBe('already-returned');
    expect(await reason({ tenantId: 'ten-carla' })).toBe('no-exit');
    expect(await reason({ tenantId: 'ten-dario' })).toBe('missing-rate');
    await seed(store, [['legalRate', rate('2027')]]);
    expect(await reason({ tenantId: 'ten-dario' })).toBe('no-period');
    // A conguaglio typed by user1 needs no settlement period.
    const typed = await loadDepositReturn(
      store,
      returnInput({ tenantId: 'ten-dario', conguaglio: cents(0) }),
    );
    expect(typed.status).toBe('computed');
  });

  it('F9 a: a stay without end linked to a contract leaves at its end, no «no-exit»', async () => {
    const store = new MemoryStore();
    await seed(store, [
      ['apartment', apartmentRecord],
      ['contract', contractRecord('ctr-1', '2025-10', '2026-09', ['t-carla'])],
      [
        'tenancy',
        tenancy('t-carla', { tenantId: 'ten-carla', room: 'B', from: '2026-03', to: undefined }),
      ],
      ['payment', payment('p-carla', { tenantId: 'ten-carla' })],
      ['legalRate', rate('2026')],
    ]);
    // While the contract runs it is no exit yet; without today neither.
    for (const today of [undefined, '2026-09-30']) {
      expect(
        await loadDepositReturn(
          store,
          returnInput({
            tenantId: 'ten-carla',
            extraCharges: [],
            ...(today === undefined ? {} : { today: isoDate(today) }),
          }),
        ),
      ).toEqual({ status: 'refused', reason: 'no-exit' });
    }
    const result = await loadDepositReturn(
      store,
      returnInput({ tenantId: 'ten-carla', extraCharges: [], today: isoDate('2026-10-01') }),
    );
    expect(result.status).toBe('computed');
    // 500,00 at 2% from March to September 2026 (7 months).
    expect(result.status === 'computed' && result.statement.lines[1]).toEqual({
      label: 'Interessi legali',
      amount: 583,
    });
  });
});

describe('saveLegalRate (plan 17, R301)', () => {
  it('saves, then unchanged, then replaced; refuses a bad year', async () => {
    const store = new MemoryStore();
    const save = (year: string, rateBp: number, prefix: string) =>
      saveLegalRate(store, { year, rateBp }, 'p1', clock, ids(prefix));
    expect(await save('2026', 160, 'a')).toEqual({
      status: 'saved',
      operationId: 'a-1',
      rateId: 'tasso-2026',
    });
    expect(await save('2026', 160, 'b')).toEqual({ status: 'unchanged', rateId: 'tasso-2026' });
    expect(await save('2026', 250, 'c')).toMatchObject({ status: 'saved' });
    expect(await save('26', 250, 'd')).toEqual({ status: 'refused', reason: 'invalid-rate' });
    expect(await save('2027', -1, 'e')).toEqual({ status: 'refused', reason: 'invalid-rate' });
  });
});

describe('continuousStays (plan 17, R302)', () => {
  it('joins tenancies one month apart or overlapping, and keeps an open end open', () => {
    expect(
      continuousStays([
        tenancy('a', { from: '2025-10', to: '2026-02' }),
        tenancy('b', { from: '2026-03', to: '2026-09' }),
        tenancy('c', { from: '2026-11', to: undefined }),
        tenancy('d', { from: '2027-01', to: '2027-03' }),
        tenancy('e', { from: '2024-01', to: '2024-02', deleted: true }),
      ]),
    ).toEqual([{ from: '2025-10', to: '2026-09' }, { from: '2026-11' }]);
  });

  it('R554: with the contracts, joins across months without any contract of the apartment', () => {
    const contract = (id: string, start: string, end: string) =>
      ContractSchema.parse(contractRecord(id, start, end, []));
    const stays = [
      tenancy('a', { from: '2025-10', to: '2026-09' }),
      tenancy('b', { from: '2026-12', to: undefined }),
    ];
    const old = contract('c1', '2025-10', '2026-09');
    const renewed = contract('c2', '2026-12', '2030-11');
    // Two months without a contract: one stay.
    expect(continuousStays(stays, [old, renewed])).toEqual([{ from: '2025-10' }]);
    // Without the contracts, as before.
    expect(continuousStays(stays)).toHaveLength(2);
    // A contract on a month of the gap (another tenant was there): two stays.
    const between = contract('c3', '2026-11', '2026-11');
    expect(continuousStays(stays, [old, between, renewed])).toHaveLength(2);
    // A deleted contract or one of another apartment does not count.
    expect(
      continuousStays(stays, [
        old,
        { ...between, deleted: true },
        { ...between, id: 'c4', apartmentId: 'app-x' },
        renewed,
      ]),
    ).toEqual([{ from: '2025-10' }]);
  });
});

describe('loadContractStatus (plan 11, task 3)', () => {
  it('tenancies with their state, takeovers, deposits and checks of each contract', async () => {
    const store = new MemoryStore();
    await seed(store, [
      [
        'apartment',
        {
          ...base,
          id: 'app-c',
          name: 'app-c',
          locatore: 'user2',
          posti: 2,
          annualitaStart: { month: 10, day: 1 },
        },
      ],
      ['tenancy', tenancy('t-anna', { to: '2026-02' })],
      ['tenancy', tenancy('t-bruno', { tenantId: 'ten-bruno', from: '2026-03' })],
      [
        'tenancy',
        tenancy('t-carla', { tenantId: 'ten-carla', room: 'B', from: '2027-01', to: undefined }),
      ],
      ['payment', payment('p-anna')],
      [
        'contract',
        {
          ...base,
          id: 'ctr-app-c',
          apartmentId: 'app-c',
          type: '1+1',
          start: '2025-10',
          end: '2026-09',
          settlement: 'annuale',
          tenancyIds: ['t-anna', 't-bruno', 't-carla'],
          takeovers: [{ month: '2026-03', outTenancyId: 't-anna', inTenancyId: 't-bruno' }],
        },
      ],
    ]);
    const result = await loadContractStatus(store, { asOf: yearMonth('2026-04') });
    expect(result.status).toBe('computed');
    if (result.status !== 'computed') return;
    const [status] = result.contracts;
    expect(status?.tenancies.map((t) => [t.tenancy.id, t.state])).toEqual([
      ['t-anna', 'uscita'],
      ['t-bruno', 'in-corso'],
      ['t-carla', 'futura'],
    ]);
    expect(status?.contract.takeovers).toHaveLength(1);
    expect(status?.deposits.map((d) => [d.tenantId, d.status])).toEqual([
      ['ten-anna', 'versata'],
      ['ten-bruno', 'mancante'],
      ['ten-carla', 'mancante'],
    ]);
    expect(status?.checks.map((c) => c.code)).toEqual(['tenancy-outside-contract']);
  });
});

describe('withheldRecoveries (plan 17, R300)', () => {
  it('counts as waiting a recovery whose instalment is not paid yet', () => {
    const r = recordSchemas.tenantRecovery.parse({
      ...base,
      id: 'rec-w',
      apartmentId: 'app-c',
      instalmentId: 'str-1',
      amount: 1000,
      shares: [{ tenantId: 'ten-anna', amount: 1000 }],
      status: 'da-recuperare',
      date: '2027-01-10',
    });
    const input = {
      recoveries: [r],
      tenantId: 'ten-anna',
      tenancies: [tenancy('t-anna', { to: '2026-02' })],
      periods: [],
      recoverableMovements: new Set<string>(),
    };
    expect(withheldRecoveries({ ...input, paidInstalments: new Set() })).toEqual({
      withheld: [],
      waiting: 1,
    });
    expect(withheldRecoveries({ ...input, paidInstalments: new Set(['str-1']) })).toEqual({
      withheld: [{ label: 'Recupero rec-w', amount: 1000 }],
      waiting: 0,
    });
  });
});

describe('depositParts (#31: what the marks of the return need)', () => {
  const ask = (store: MemoryStore, tenantId = 'ten-anna') =>
    depositParts(store, { apartmentId: 'app-c', tenantId, today: isoDate('2026-12-01') });

  it('the pool is the caparra plus interest as before any return; the transfer is counted apart', async () => {
    const store = await depositStore();
    // 500,00 at 2% for October 2025..February 2026: 4,17.
    expect(await ask(store)).toMatchObject({
      pool: 50417,
      others: 0,
      transferred: 0,
      kept: false,
      exit: { from: '2025-10', to: '2026-09' },
    });
    await seed(store, [['payment', payment('p-back', { amount: -42200, date: '2026-03-05' })]]);
    expect(await ask(store)).toMatchObject({ pool: 50417, transferred: 42200, kept: false });
    // `loadDepositReturn` is as before: a partial return is refused.
    expect(await loadDepositReturn(store, returnInput())).toEqual({
      status: 'refused',
      reason: 'partial-return',
    });
  });

  it('a caparra payment of 0 is «trattenuta»: nothing returned, already-returned', async () => {
    const store = await depositStore([
      ['payment', payment('p-kept', { amount: 0, date: '2026-03-05' })],
    ]);
    expect(await ask(store)).toMatchObject({ pool: 50417, transferred: 0, kept: true });
    expect(await loadDepositReturn(store, returnInput())).toMatchObject({
      status: 'refused',
      reason: 'already-returned',
    });
    expect(
      depositChecks({
        tenancies: [tenancy('t-anna')],
        payments: [payment('p-anna'), payment('p-kept', { amount: 0 })],
      })[0],
    ).toMatchObject({ kept: true, returned: 0 });
  });

  it('every other line of the statement is in `others`, the conguaglio lines are not', async () => {
    const store = await depositStore([
      [
        'tenantRecovery',
        {
          ...base,
          id: 'rec-1',
          apartmentId: 'app-c',
          amount: -700,
          shares: [{ tenantId: 'ten-anna', amount: -700 }],
          status: 'da-recuperare',
          date: '2027-11-15',
        },
      ],
      ['contract', contractRecord('ctr-2', '2026-10', '2028-09', [])],
    ]);
    // A credit of 7,00 kept for the tenant (a deduction of -7,00).
    expect(await ask(store)).toMatchObject({ others: -700 });
  });

  it('undefined when the statement is refused: two separate stays, a missing rate', async () => {
    const store = await depositStore([
      ['tenancy', tenancy('t-anna-2', { from: '2026-06', to: '2026-08' })],
      [
        'tenancy',
        tenancy('t-dario', { tenantId: 'ten-dario', room: 'B', from: '2027-01', to: '2027-02' }),
      ],
      ['payment', payment('p-dario', { tenantId: 'ten-dario' })],
    ]);
    expect(await ask(store)).toBeUndefined();
    expect(await ask(store, 'ten-dario')).toBeUndefined();
  });
});
