import { describe, expect, it } from 'vitest';
import {
  AccountSchema,
  BankProfileSchema,
  BankTransactionSchema,
  BillMatchSchema,
  BillSchema,
  ImuRuleSchema,
  ImuYearSchema,
  MovementClassSchema,
  MovementRuleSchema,
  PayerSchema,
  TenantSchema,
  isF24,
  isoDate,
  reconcileOutgoing,
} from '../src/index';
import type { MovementRule } from '../src/index';

// Synthetic records only: the own accounts and the invented supplier of fixtures/README.md.
const APT_A = 'IT85X0542811101000000000301';
const APT_C = 'IT52A9999999999000000000001';
const SUPPLIER = 'IT04X0542811101000000000401';
/** The IBAN of the supplier with a check digit changed: not valid, so the name is the key. */
const WRONG_CHECK = SUPPLIER.replace('IT04', 'IT05');
const base = { v: 1, rev: 1 };

const accounts = [
  AccountSchema.parse({
    ...base,
    id: 'acc-app-a',
    apartmentId: 'app-a',
    label: 'Conto',
    bankProfileId: 'bp',
    iban: APT_A,
  }),
  AccountSchema.parse({
    ...base,
    id: 'acc-app-c',
    apartmentId: 'app-c',
    label: 'Conto',
    bankProfileId: 'bp',
    iban: APT_C,
  }),
];
const tx = (
  id: string,
  amount: number,
  counterparty?: { name?: string; iban?: string },
  extra: Record<string, unknown> = {},
) =>
  BankTransactionSchema.parse({
    ...base,
    id,
    apartmentId: 'app-a',
    accountId: 'acc-app-a',
    date: '2028-02-10',
    amount,
    description: 'BONIFICO',
    statementHash: 's',
    ...(counterparty === undefined ? {} : { counterparty }),
    ...extra,
  });
const supplier = { name: 'Fornitore Inventato', iban: SUPPLIER };
const rule = (id: string, extra: Partial<Record<keyof MovementRule, unknown>> = {}) =>
  MovementRuleSchema.parse({
    ...base,
    id,
    direction: 'out',
    accountId: 'acc-app-a',
    key: `iban:${SUPPLIER}`,
    kind: 'altro',
    apartmentId: 'app-a',
    ...extra,
  });

const run = (over: Partial<Parameters<typeof reconcileOutgoing>[0]> = {}) =>
  reconcileOutgoing({
    accounts,
    transactions: [],
    classes: [],
    rules: [],
    payers: [],
    tenants: [],
    bills: [],
    supplierProfiles: [],
    matches: [],
    used: new Set(),
    operations: [],
    bankProfiles: [],
    ...over,
  });

describe('MovementRuleSchema (plan 3c, task 6)', () => {
  it('an incoming rule needs an iban key; an outgoing one may have a name key', () => {
    expect(rule('r', { key: 'name:fornitore inventato' }).key).toBe('name:fornitore inventato');
    expect(rule('r', { direction: 'in' }).direction).toBe('in');
    expect(() => rule('r', { direction: 'in', key: 'name:fornitore inventato' })).toThrow();
    expect(() => rule('r', { kind: 'escluso' })).toThrow();
    expect(() => rule('r', { validFrom: '2028-02-11', validTo: '2028-02-10' })).toThrow();
    expect(rule('r', { validFrom: '2028-02-10', validTo: '2028-02-10' }).validTo).toBe(
      '2028-02-10',
    );
    expect(() => rule('r', { key: `iban:${SUPPLIER.toLowerCase()}` })).toThrow();
  });
});

describe('reconcileOutgoing (plan 3c, task 6)', () => {
  it('a valid rule classifies an outgoing whatever its amount; on another account it is a proposal', () => {
    const result = run({
      transactions: [
        tx('b', -4200, supplier),
        tx('p', -4200, supplier, { accountId: 'acc-app-c', apartmentId: 'app-c' }),
      ],
      rules: [rule('rule-a')],
    });
    expect(result).toEqual({
      classes: [
        { id: 'mc-b', transactionId: 'b', kind: 'altro', apartmentId: 'app-a', ruleId: 'rule-a' },
      ],
      proposals: [
        {
          id: 'p-uscita-p',
          transactionId: 'p',
          step: 'uscita',
          reason: 'new-counterparty',
          canRemember: true,
        },
      ],
      missingDocument: [],
    });
  });

  it('an incoming movement from an unknown IBAN is a refund to classify, with its reason (R-G19)', () => {
    const back = [tx('r', 810, supplier)];
    expect(run({ transactions: back })).toEqual({
      classes: [],
      proposals: [],
      missingDocument: [],
      refunds: [
        {
          id: 'p-chi-r',
          transactionId: 'r',
          step: 'uscita',
          reason: 'new-counterparty',
          canRemember: true,
        },
      ],
    });
    const inRule = (id: string, kind: string) =>
      rule(id, { direction: 'in', kind, apartmentId: 'app-a' });
    expect(
      run({ transactions: back, rules: [inRule('r1', 'utenze'), inRule('r2', 'altro')] }).refunds,
    ).toEqual([
      {
        id: 'p-chi-r',
        transactionId: 'r',
        step: 'uscita',
        reason: 'rule-conflict',
        canRemember: true,
      },
    ]);
    // Classified by its rule: no refund to ask about.
    expect(run({ transactions: back, rules: [inRule('r1', 'utenze')] }).refunds).toBeUndefined();
  });

  it('a proposal says whether a rule can be remembered and whether it may go to a tenant (#40)', () => {
    const payer = PayerSchema.parse({
      ...base,
      id: 'payer-x',
      key: `iban:${SUPPLIER}`,
      tenantId: 't-mario',
      validFrom: '2028-01-01',
      source: 'confirmed',
    });
    const proposals = run({
      transactions: [
        tx('n', -100, { name: 'Ditta Inventata' }),
        tx('z', -100),
        tx('t', -100, supplier),
      ],
      payers: [payer],
    }).proposals;
    const flags = (id: string) => {
      const p = proposals.find((x) => x.transactionId === id);
      return { canRemember: p?.canRemember, toTenant: p?.toTenant };
    };
    expect(flags('n')).toEqual({ canRemember: true, toTenant: undefined });
    expect(flags('z')).toEqual({ canRemember: undefined, toTenant: undefined });
    expect(flags('t')).toEqual({ canRemember: undefined, toTenant: true });
  });

  it('a rule holds up to its validTo, never when deleted or for the other direction', () => {
    const cases: [Partial<Record<keyof MovementRule, unknown>>, boolean][] = [
      [{ validTo: '2028-02-10' }, true],
      [{ validTo: '2028-02-09' }, false],
      [{ validFrom: '2028-02-10' }, true],
      [{ validFrom: '2028-02-11' }, false],
      [{ deleted: true }, false],
      [{ direction: 'in' }, false],
      [{ key: 'name:fornitore inventato' }, false],
    ];
    for (const [extra, holds] of cases) {
      const result = run({ transactions: [tx('b', -4000, supplier)], rules: [rule('r', extra)] });
      expect(result.classes.length === 1).toBe(holds);
    }
  });

  it('a dirty counterparty (review focus 4)', () => {
    const result = run({
      transactions: [
        // Spaces and lower case: the same IBAN key.
        tx('spaced', -4000, { iban: 'it04 x054 2811 1010 0000 0000 401' }),
        // An own account with spaces and lower case: a transfer, never an outgoing.
        tx('own', -4000, { iban: 'it52 a999 9999 9990 0000 0000 001' }),
        // A wrong check digit: the name is the key, so only the name rule holds.
        tx('wrong', -4000, { name: ' FORNITORE   inventato ', iban: WRONG_CHECK }),
        // A blank name and no IBAN: no counterparty.
        tx('blank', -4000, { name: '   ' }),
        tx('none', -4000),
      ],
      rules: [
        rule('rule-iban'),
        rule('rule-name', { key: 'name:fornitore inventato', kind: 'utenze' }),
      ],
    });
    expect(result.classes).toEqual([
      {
        id: 'mc-spaced',
        transactionId: 'spaced',
        kind: 'altro',
        apartmentId: 'app-a',
        ruleId: 'rule-iban',
      },
      {
        id: 'mc-wrong',
        transactionId: 'wrong',
        kind: 'utenze',
        apartmentId: 'app-a',
        ruleId: 'rule-name',
      },
    ]);
    expect(result.proposals).toEqual([
      { id: 'p-uscita-blank', transactionId: 'blank', step: 'uscita', reason: 'no-counterparty' },
      { id: 'p-uscita-none', transactionId: 'none', step: 'uscita', reason: 'no-counterparty' },
    ]);
  });

  it('rules with different categories conflict; with the same, the first by id', () => {
    const t = [tx('b', -4000, supplier)];
    expect(run({ transactions: t, rules: [rule('r1'), rule('r2', { kind: 'utenze' })] })).toEqual({
      classes: [],
      proposals: [
        {
          id: 'p-uscita-b',
          transactionId: 'b',
          step: 'uscita',
          reason: 'rule-conflict',
          canRemember: true,
        },
      ],
      missingDocument: [],
    });
    expect(
      run({ transactions: t, rules: [rule('r1', { apartmentId: 'app-c' }), rule('r2')] }).proposals,
    ).toEqual([
      {
        id: 'p-uscita-b',
        transactionId: 'b',
        step: 'uscita',
        reason: 'rule-conflict',
        canRemember: true,
      },
    ]);
    expect(run({ transactions: t, rules: [rule('r2'), rule('r1')] }).classes).toEqual([
      { id: 'mc-b', transactionId: 'b', kind: 'altro', apartmentId: 'app-a', ruleId: 'r1' },
    ]);
  });

  it('skips used, deleted and zero movements and those of a deleted or missing account', () => {
    const result = run({
      transactions: [
        tx('used', -4000, supplier),
        tx('gone', -4000, supplier, { deleted: true }),
        tx('zero', 0, supplier),
        tx('noacc', -4000, supplier, { accountId: undefined }),
        tx('other', -4000, supplier, { accountId: 'acc-app-b' }),
      ],
      used: new Set(['used']),
    });
    expect(result).toEqual({ classes: [], proposals: [], missingDocument: [] });
  });

  it('an incoming movement: only by an iban rule and only without a valid payer (question 2)', () => {
    const payer = PayerSchema.parse({
      ...base,
      id: 'payer-x',
      key: `iban:${SUPPLIER}`,
      tenantId: 't-mario',
      validFrom: '2028-01-01',
      source: 'confirmed',
    });
    const inRule = rule('rule-in', { direction: 'in', kind: 'utenze', apartmentId: 'app-c' });
    const refund = [tx('r', 810, supplier)];
    expect(run({ transactions: refund, rules: [inRule] }).classes).toEqual([
      { id: 'mc-r', transactionId: 'r', kind: 'utenze', apartmentId: 'app-c', ruleId: 'rule-in' },
    ]);
    // A payer with that key: the movement is the income's, never classified.
    expect(run({ transactions: refund, rules: [inRule], payers: [payer] })).toEqual({
      classes: [],
      proposals: [],
      missingDocument: [],
    });
    // A payer of a deleted tenant is not valid (R119), one not yet valid neither.
    const deleted = TenantSchema.parse({ ...base, id: 't-mario', name: 'Mario', deleted: true });
    expect(
      run({ transactions: refund, rules: [inRule], payers: [payer], tenants: [deleted] }).classes,
    ).toHaveLength(1);
    expect(
      run({
        transactions: refund,
        rules: [inRule],
        payers: [{ ...payer, validFrom: isoDate('2028-03-01') }],
      }).classes,
    ).toHaveLength(1);
    // No rule: no class and no proposal of the outgoings (the «chi» of the income), a refund to
    // classify by its «chi» (R-G19).
    expect(run({ transactions: refund })).toEqual({
      classes: [],
      proposals: [],
      missingDocument: [],
      refunds: [
        {
          id: 'p-chi-r',
          transactionId: 'r',
          step: 'uscita',
          reason: 'new-counterparty',
          canRemember: true,
        },
      ],
    });
    expect(
      run({
        transactions: [tx('n', 810, { name: 'Fornitore Inventato', iban: WRONG_CHECK })],
        rules: [rule('rule-out-name', { key: 'name:fornitore inventato' })],
      }),
    ).toEqual({
      classes: [],
      proposals: [],
      missingDocument: [],
      // By the name alone (R517): a refund to confirm, never a rule.
      refunds: [{ id: 'p-chi-n', transactionId: 'n', step: 'uscita', reason: 'new-counterparty' }],
    });
    expect(run({ transactions: refund, rules: [rule('rule-out')] }).classes).toEqual([]);
  });

  it('an incoming movement with a name only: always a refund to confirm (R517)', () => {
    const named = [tx('n', 810, { name: 'Fornitore Inventato' }, { description: 'ENEL RIMBORSO' })];
    const bill = BillSchema.parse({
      ...base,
      id: 'bill-enel',
      apartmentId: 'app-a',
      category: 'elettricita',
      supplier: 'Enel',
      periodStart: '2027-11-01',
      periodEnd: '2027-12-31',
      amount: 4820,
      includedInConguaglio: true,
      sharedWithTenants: true,
    });
    expect(run({ transactions: named, bills: [bill] })).toEqual({
      classes: [],
      proposals: [],
      missingDocument: [],
      refunds: [
        {
          id: 'p-chi-n',
          transactionId: 'n',
          step: 'uscita',
          reason: 'new-counterparty',
          suggestedKind: 'utenze',
        },
      ],
    });
    // The name of a valid payer: the income's, never a refund.
    const payer = PayerSchema.parse({
      ...base,
      id: 'payer-n',
      key: 'name:fornitore inventato',
      tenantId: 't-mario',
      validFrom: '2028-01-01',
      source: 'confirmed',
    });
    expect(run({ transactions: named, payers: [payer] }).refunds).toBeUndefined();
    // No name at all: still nothing.
    expect(run({ transactions: [tx('x', 810)] }).refunds).toBeUndefined();
  });

  it('suggests utenze only for a known supplier in the description (question 7)', () => {
    const bill = BillSchema.parse({
      ...base,
      id: 'bill-enel',
      apartmentId: 'app-b',
      category: 'elettricita',
      supplier: 'Enel',
      periodStart: '2027-11-01',
      periodEnd: '2027-12-31',
      amount: 4820,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'h',
      filePath: 'bollette/b.pdf',
    });
    const result = run({
      transactions: [
        tx('enel', -4820, undefined, { description: 'ADDEBITO DIRETTO  ENEL' }),
        tx('rossi', -12000, undefined, { description: 'BONIFICO A ROSSI IDRAULICO' }),
      ],
      bills: [bill],
    });
    expect(result.proposals).toEqual([
      {
        id: 'p-uscita-enel',
        transactionId: 'enel',
        step: 'uscita',
        reason: 'no-counterparty',
        suggestedKind: 'utenze',
      },
      { id: 'p-uscita-rossi', transactionId: 'rossi', step: 'uscita', reason: 'no-counterparty' },
    ]);
    // A deleted bill suggests nothing; a supplier profile does.
    expect(
      run({
        transactions: [tx('enel', -4820, undefined, { description: 'ADDEBITO DIRETTO ENEL' })],
        bills: [{ ...bill, deleted: true }],
      }).proposals[0],
    ).not.toHaveProperty('suggestedKind');
    expect(
      run({
        transactions: [tx('enel', -4820, undefined, { description: 'ADDEBITO DIRETTO ENEL' })],
        supplierProfiles: [{ supplier: 'enel' } as never],
      }).proposals[0],
    ).toMatchObject({ suggestedKind: 'utenze' });
  });

  it('lists the live utenze and condominio classes without a confirmed match (question 8)', () => {
    const cls = (id: string, kind: string, extra = {}) =>
      MovementClassSchema.parse({
        ...base,
        id: `mc-${id}`,
        transactionId: id,
        kind,
        apartmentId: 'app-a',
        ...extra,
      });
    const match = (transactionId: string, extra = {}) =>
      BillMatchSchema.parse({
        ...base,
        id: `m-${transactionId}`,
        itemType: 'bill',
        itemId: 'b',
        transactionId,
        transactionDate: '2028-02-10',
        amount: 100,
        part: 'amount',
        confirmed: true,
        by: 'manual',
        ...extra,
      });
    const result = run({
      transactions: [tx('auto', -4000, supplier)],
      rules: [rule('rule-a', { kind: 'condominio' })],
      classes: [
        cls('u', 'utenze'),
        cls('c', 'condominio'),
        cls('a', 'altro'),
        cls('gone', 'utenze', { deleted: true }),
        cls('m', 'utenze'),
        cls('p', 'utenze'),
        cls('x', 'utenze'),
      ],
      matches: [match('m'), match('p', { confirmed: false }), match('x', { deleted: true })],
      used: new Set(['u', 'c', 'a', 'm', 'p', 'x']),
    });
    expect(result.missingDocument).toEqual(['auto', 'c', 'p', 'u', 'x']);
  });

  it('gives the same result in any order of its arrays', () => {
    const input = {
      transactions: [
        tx('b', -4000, supplier),
        tx('a', -4000, { name: 'Altro' }),
        tx('c', 900, supplier),
        tx('d', -100, undefined, { description: 'ENEL' }),
      ],
      rules: [rule('r2'), rule('r1', { direction: 'in', kind: 'utenze' })],
      bills: [] as never[],
      supplierProfiles: [{ supplier: 'Enel' } as never, { supplier: 'Hera' } as never],
    };
    const reversed = {
      transactions: [...input.transactions].reverse(),
      rules: [...input.rules].reverse(),
      bills: [],
      supplierProfiles: [...input.supplierProfiles].reverse(),
      accounts: [...accounts].reverse(),
    };
    expect(run(reversed)).toEqual(run(input));
    expect(run(input).classes.map((c) => c.id)).toEqual(['mc-b', 'mc-c']);
  });
});

describe('F24 (plan 3c, task 7, decision 5)', () => {
  // An invented description: the real text of an F24 at the bank is not verified yet (R129).
  const profile = BankProfileSchema.parse({
    ...base,
    id: 'bp',
    bank: 'Banca inventata',
    validFrom: '2020-01-01',
    container: 'csv',
    header: { allOf: ['Data'] },
    columns: { date: 'Data', description: ['Descrizione'], amount: 'Importo' },
    dateFormat: 'DD/MM/YYYY',
    f24Pattern: '^PAGAMENTO F24\\b',
  });
  const f24 = tx('f', -6700, supplier, { description: 'PAGAMENTO F24 DELEGA 0001' });
  const proposal = {
    id: 'p-f24-f',
    transactionId: 'f',
    step: 'f24',
    reason: 'f24',
    suggestedKind: 'tasse',
    canRemember: true,
  };

  it('isF24 tests the description with the pattern of the profile, none without one', () => {
    expect(isF24(f24, profile)).toBe(true);
    expect(isF24(tx('b', -6700, supplier, { description: 'PAGAMENTO F245' }), profile)).toBe(false);
    expect(isF24(f24, undefined)).toBe(false);
    expect(isF24(f24, { ...profile, f24Pattern: undefined })).toBe(false);
  });

  it('always a p-f24- proposal, even with a valid rule; never an automatic class', () => {
    expect(run({ transactions: [f24], bankProfiles: [profile] })).toEqual({
      classes: [],
      proposals: [proposal],
      missingDocument: [],
    });
    expect(run({ transactions: [f24], bankProfiles: [profile], rules: [rule('rule-a')] })).toEqual({
      classes: [],
      proposals: [proposal],
      missingDocument: [],
    });
    // Rules in conflict: still the F24 proposal, not rule-conflict.
    expect(
      run({
        transactions: [f24],
        bankProfiles: [profile],
        rules: [rule('r1'), rule('r2', { kind: 'tasse' })],
      }),
    ).toEqual({ classes: [], proposals: [proposal], missingDocument: [] });
  });

  it('a description longer than 300 characters is tried on its first 300 (R102)', () => {
    const ids = (description: string, p = profile) =>
      run({
        transactions: [tx('f', -6700, supplier, { description })],
        bankProfiles: [p],
      }).proposals.map((x) => x.id);
    const head = `PAGAMENTO F24 ${'X'.repeat(386)}`;
    expect(head).toHaveLength(400);
    expect(ids(head)).toEqual(['p-f24-f']);
    // Unanchored, the text after character 300 is never seen.
    const late = { ...profile, f24Pattern: 'PAGAMENTO F24' };
    const tail = `${'X'.repeat(300)}PAGAMENTO F24${'X'.repeat(87)}`;
    expect(tail).toHaveLength(400);
    expect(ids(tail, late)).toEqual(['p-uscita-f']);
    expect(ids(`${'X'.repeat(287)}PAGAMENTO F24${'X'.repeat(100)}`, late)).toEqual(['p-f24-f']);
  });

  it('a profile without f24Pattern, deleted or of another account recognises no F24', () => {
    const plain = {
      id: 'p-uscita-f',
      transactionId: 'f',
      step: 'uscita',
      reason: 'new-counterparty',
      canRemember: true,
    };
    for (const bankProfiles of [
      [{ ...profile, f24Pattern: undefined }],
      [{ ...profile, deleted: true as const }],
      [{ ...profile, id: 'bp-other' }],
      [],
    ]) {
      expect(run({ transactions: [f24], bankProfiles }).proposals).toEqual([plain]);
    }
    // An incoming movement is never an F24: it keeps the path of the income.
    expect(
      run({
        transactions: [tx('in', 6700, supplier, { description: 'PAGAMENTO F24 RIMBORSO' })],
        bankProfiles: [profile],
      }),
    ).toEqual({
      classes: [],
      proposals: [],
      missingDocument: [],
      refunds: [
        {
          id: 'p-chi-in',
          transactionId: 'in',
          step: 'uscita',
          reason: 'new-counterparty',
          canRemember: true,
        },
      ],
    });
  });

  it('a learnt IMU rule suggests the group, the year and the lowest open rate (plan 3d, task 5)', () => {
    const imuRule = (extra: Record<string, unknown> = {}) =>
      ImuRuleSchema.parse({
        ...base,
        id: 'imur-x',
        accountId: 'acc-app-a',
        key: `iban:${SUPPLIER}`,
        f24Group: 'app-a-app-b',
        ...extra,
      });
    const year = ImuYearSchema.parse({
      ...base,
      id: 'imu-app-a-2028',
      apartmentId: 'app-a',
      year: '2028',
      f24Group: 'app-a-app-b',
      rates: [{ index: 1 }, { index: 2 }],
    });
    const paid = MovementClassSchema.parse({
      ...base,
      id: 'mc-old',
      transactionId: 'old',
      kind: 'tasse',
      apartmentId: 'app-a',
      f24: true,
      imu: { f24Group: 'app-a-app-b', year: '2028', rateIndex: 1 },
    });
    const old = tx('old', -6700, undefined, { description: 'PAGAMENTO F24 X', date: '2028-01-10' });
    const suggestion = (over: Partial<Parameters<typeof reconcileOutgoing>[0]>) =>
      run({ transactions: [f24], bankProfiles: [profile], ...over }).proposals[0]?.imuSuggestion;
    expect(suggestion({ imuRules: [imuRule()], imuYears: [year] })).toEqual({
      f24Group: 'app-a-app-b',
      year: '2028',
      rateIndex: 1,
    });
    // Rate 1 paid: rate 2. Every rate paid or no year: the group only.
    const more = { transactions: [f24, old], classes: [paid], imuRules: [imuRule()] };
    expect(suggestion({ ...more, imuYears: [year] })).toMatchObject({ rateIndex: 2 });
    expect(suggestion({ imuRules: [imuRule()] })).toEqual({ f24Group: 'app-a-app-b' });
    // Another key, another account, out of its dates, deleted, or two groups: none.
    for (const rules of [
      [imuRule({ key: 'name:altro' })],
      [imuRule({ key: undefined })],
      [imuRule({ accountId: 'acc-app-c' })],
      [imuRule({ validTo: '2028-02-09' })],
      [imuRule({ validFrom: '2028-02-11' })],
      [imuRule({ deleted: true })],
      [imuRule(), imuRule({ id: 'imur-y', f24Group: 'altro' })],
    ]) {
      expect(suggestion({ imuRules: rules, imuYears: [year] })).toBeUndefined();
    }
    // A rule without a key covers an F24 without a counterparty.
    const bare = tx('f', -6700, undefined, { description: 'PAGAMENTO F24 DELEGA 0001' });
    expect(
      run({
        transactions: [bare],
        bankProfiles: [profile],
        imuRules: [imuRule({ key: undefined })],
      }).proposals[0]?.imuSuggestion,
    ).toEqual({ f24Group: 'app-a-app-b' });
    // Never a class.
    expect(
      run({ transactions: [f24], bankProfiles: [profile], imuRules: [imuRule()] }).classes,
    ).toEqual([]);
  });
});
