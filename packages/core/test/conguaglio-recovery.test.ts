// Recoveries from tenants in the settlement (plan 8, group B, task 8). Invented amounts: an
// extraordinary expense of 200,00 €, 150,01 € to recover from two tenants of a 4-bed apartment.
import { describe, expect, it } from 'vitest';
import { buildConguaglioWorkbook, calcConguaglio, cents, EXCEL_HEADERS } from '../src/index';
import type { ConguaglioInput, TenantRecovery } from '../src/index';
import { apartment, bill, instalment, match, period, tenancy } from './helpers/conguaglio-builders';
import { fixtureInput } from './helpers/excel-fixture';

const expense = instalment('str-1', {
  straordinaria: true,
  rateCount: 1,
  rata: cents(20000),
  coversFrom: '2026-11' as never,
  coversTo: '2026-11' as never,
});
const recovery = (extra: Partial<TenantRecovery> = {}): TenantRecovery => ({
  id: 'rec-1',
  v: 1,
  rev: 1,
  apartmentId: 'apt',
  instalmentId: 'str-1',
  amount: cents(15001),
  shares: [
    { tenantId: 'b', amount: cents(7501) },
    { tenantId: 'a', amount: cents(7500) },
  ],
  status: 'da-recuperare',
  periodLabel: '2026-27',
  ...extra,
});
const light = bill('luce', '2026-10-01', '2026-10-31', 4000);
const input = (extra: Partial<ConguaglioInput> = {}): ConguaglioInput => ({
  apartment: apartment(),
  period: period('2026-10', '2027-09', '2026-27'),
  bills: [light],
  instalments: [expense],
  matches: [match(light, 4000), match(expense, 20000)],
  tenancies: [tenancy('a', '2026-10', undefined), tenancy('b', '2026-10', undefined)],
  payments: [],
  ...extra,
});

describe('recoveries in calcConguaglio (plan 8, task 8, R197)', () => {
  it('without recoveries the result is identical, and with none of this period too', () => {
    const plain = calcConguaglio(input());
    expect(calcConguaglio(input({ recoveries: [] }))).toEqual(plain);
    expect(calcConguaglio(input({ recoveries: [recovery({ periodLabel: '2027-28' })] }))).toEqual(
      plain,
    );
    expect(calcConguaglio(input({ recoveries: [recovery({ periodLabel: undefined })] }))).toEqual(
      plain,
    );
    expect(
      calcConguaglio(input({ recoveries: [recovery({ status: 'non-recuperabile' })] })),
    ).toEqual(plain);
    expect(calcConguaglio(input({ recoveries: [recovery({ deleted: true })] }))).toEqual(plain);
    expect(calcConguaglio(input({ recoveries: [recovery({ apartmentId: 'altro' })] }))).toEqual(
      plain,
    );
    expect(plain.tenants.every((t) => !('recupero' in t))).toBe(true);
  });

  it('adds each share to the tenant chosen, as a line of its own and in the amount due', () => {
    const plain = calcConguaglio(input());
    for (const status of ['da-recuperare', 'recuperata'] as const) {
      const result = calcConguaglio(input({ recoveries: [recovery({ status })] }));
      const row = (id: string) => result.tenants.find((t) => t.tenantId === id);
      const before = (id: string) => plain.tenants.find((t) => t.tenantId === id);
      expect(row('a')?.recupero).toBe(7500);
      expect(row('b')?.recupero).toBe(7501);
      expect(row('a')?.due).toBe((before('a')?.due ?? 0) + 7500);
      expect(row('a')?.spese).toBe(before('a')?.spese);
      expect(result.unassigned).toBe(plain.unassigned);
    }
  });

  it('waits for the debit of the expense (R2): pending, nothing charged', () => {
    const result = calcConguaglio(
      input({ matches: [match(light, 4000)], recoveries: [recovery()] }),
    );
    expect(result.tenants.every((t) => t.recupero === undefined)).toBe(true);
    expect(result.pending).toContainEqual({
      itemType: 'instalment',
      itemId: 'str-1',
      reason: 'recupero in attesa del pagamento',
    });
    // I10/B19, lotto 10: an assumed match (no statement) is not a payment for the recovery.
    const assumed = calcConguaglio(
      input({
        matches: [match(light, 4000), match(expense, 20000, { by: 'assumed' })],
        recoveries: [recovery()],
      }),
    );
    expect(assumed.tenants.every((t) => t.recupero === undefined)).toBe(true);
    expect(assumed.pending).toContainEqual({
      itemType: 'instalment',
      itemId: 'str-1',
      reason: 'recupero in attesa del pagamento',
    });
  });

  it('refuses a tenant who is not in the period', () => {
    const away = recovery({
      amount: cents(100),
      shares: [{ tenantId: 'z', amount: cents(100) }],
    });
    expect(() => calcConguaglio(input({ recoveries: [away] }))).toThrow(
      expect.objectContaining({
        name: 'SettlementInputError',
        code: 'recovery-tenant-absent',
        tenantId: 'z',
      }),
    );
  });

  it("the tenants' Excel shows a recovery as a section of «Bollette» and in its own column «Recupero»", () => {
    const fixture = fixtureInput();
    expect(() => buildConguaglioWorkbook(fixture)).not.toThrow();
    const tenantId = calcConguaglio(fixture).tenants[0]?.tenantId ?? '';
    const str = instalment('str-x', {
      apartmentId: fixture.apartment.id,
      straordinaria: true,
      rateCount: 1,
      rata: cents(1000),
      coversFrom: fixture.period.from,
      coversTo: fixture.period.from,
    });
    const withRecovery = {
      ...fixture,
      instalments: [...fixture.instalments, str],
      matches: [...fixture.matches, match(str, 1000)],
      recoveries: [
        recovery({
          apartmentId: fixture.apartment.id,
          instalmentId: 'str-x',
          amount: cents(500),
          shares: [{ tenantId, amount: cents(500) }],
          periodLabel: fixture.period.label,
        }),
      ],
    };
    const sheets = buildConguaglioWorkbook(withRecovery).sheets;
    const rows = sheets[0]?.rows ?? [];
    const at = rows.findIndex(
      (r) => r[0]?.kind === 'text' && r[0].value === 'Recuperi dagli inquilini',
    );
    expect(at).toBeGreaterThan(0);
    expect(rows[at + 2]?.[1]).toEqual({ kind: 'euro', value: 500 });
    // Waiting for the debit of its expense: listed among the pending items with the reason.
    const waiting = buildConguaglioWorkbook({ ...withRecovery, matches: fixture.matches });
    const texts = (waiting.sheets[0]?.rows ?? [])
      .flat()
      .map((c) => (c?.kind === 'text' ? c.value : ''));
    expect(texts).toContain('recupero in attesa del pagamento');
    expect(texts).not.toContain('Recuperi dagli inquilini');

    // Decided by user1 on 30 Dec 2026: «Spese» is the bills again, the recovery has its column.
    const read = (input: typeof withRecovery) => {
      const plain = (name: string) =>
        (buildConguaglioWorkbook(input).sheets.find((s) => s.name === name)?.rows ?? []).map((r) =>
          r.map((c) => c?.value ?? null),
        );
      const conguagli = plain('Conguagli');
      const headers = conguagli[1] ?? [];
      const named = (who: string) => conguagli.find((r) => r[0] === who || r[1] === who) ?? [];
      const cell = (who: string, column: string) => named(who)[headers.indexOf(column)];
      const nameOf = (id: string) => fixture.tenants.find((t) => t.id === id)?.name ?? '';
      const settled = calcConguaglio(input).tenants;
      return {
        headers,
        cell,
        bills: plain('Bollette').find((r) => r[0] === 'Totale')?.[9],
        // Every tenant: the cells of the row and what `calcConguaglio` says is due.
        tenants: settled.map((t) => ({
          id: t.tenantId,
          due: t.due,
          conguaglio: cell(nameOf(t.tenantId), 'Conguaglio'),
          spese: cell(nameOf(t.tenantId), 'Spese'),
          recupero: cell(nameOf(t.tenantId), 'Recupero'),
        })),
      };
    };
    const now = read(withRecovery);
    const without = read({ ...withRecovery, recoveries: [] });
    expect(now.headers).toEqual(EXCEL_HEADERS.Conguagli);
    expect(now.headers.slice(4, 8)).toEqual([
      'Spese',
      'Condominio',
      'Recupero',
      'Forfait incassato',
    ]);
    expect(Number(now.cell('Totale', 'Spese')) + Number(now.cell('Totale', 'Condominio'))).toBe(
      now.bills,
    );
    expect(now.bills).toBe(without.bills);
    expect(now.cell('Totale', 'Recupero')).toBe(500);
    expect(now.cell('Mesi senza inquilini', 'Recupero')).toBeUndefined();
    expect(now.tenants.map((t) => [t.id, t.recupero])).toEqual(
      now.tenants.map((t) => [t.id, t.id === tenantId ? 500 : 0]),
    );
    // Not one cent moves: «Conguaglio» is what `calcConguaglio` says, «Spese» what it was.
    expect(now.tenants.map((t) => t.conguaglio)).toEqual(now.tenants.map((t) => t.due));
    expect(now.tenants.map((t) => t.spese)).toEqual(without.tenants.map((t) => t.spese));
    expect(now.tenants.map((t) => t.due)).toEqual(
      without.tenants.map((t) => t.due + (t.id === tenantId ? 500 : 0)),
    );
    // Without recoveries the sheet has no such column and the totals are those of before.
    expect(without.headers).toEqual(EXCEL_HEADERS.Conguagli.filter((h) => h !== 'Recupero'));
    expect(without.tenants.map((t) => t.conguaglio)).toEqual(without.tenants.map((t) => t.due));
    expect(without.tenants.map((t) => t.recupero)).toEqual(without.tenants.map(() => undefined));
  });
});

describe('recoveries of plan 17 in calcConguaglio (R300)', () => {
  const dated = (extra: Partial<TenantRecovery> = {}) =>
    recovery({ periodLabel: undefined, date: '2026-11-30' as never, ...extra });

  it('without a period, the period of the day of the expense', () => {
    const counted = calcConguaglio(input({ recoveries: [dated()] }));
    expect(counted.tenants.find((t) => t.tenantId === 'a')?.recupero).toBe(7500);
    // Before the period: another period's (as R177, the last period also takes later months).
    const earlier = calcConguaglio(input({ recoveries: [dated({ date: '2026-09-30' as never })] }));
    expect(earlier).toEqual(calcConguaglio(input()));
  });

  it('a movement paid to a supplier counts at once; a negative recovery is a credit', () => {
    const supplier = dated({ instalmentId: undefined, transactionId: 'tx-1' });
    const result = calcConguaglio(
      input({
        matches: [match(light, 4000)],
        recoveries: [supplier],
        recoverableMovements: new Set(['tx-1']),
      }),
    );
    expect(result.tenants.find((t) => t.tenantId === 'b')?.recupero).toBe(7501);
    // A movement that is no live, booked, classified expense of the apartment: never counted.
    const without = input({ matches: [match(light, 4000)], recoveries: [supplier] });
    expect(calcConguaglio(without)).toEqual(calcConguaglio({ ...without, recoveries: [] }));
    const credit = dated({
      instalmentId: undefined,
      amount: cents(-3000),
      shares: [{ tenantId: 'a', amount: cents(-3000) }],
    });
    const plain = calcConguaglio(input());
    const withCredit = calcConguaglio(input({ recoveries: [credit] }));
    const a = withCredit.tenants.find((t) => t.tenantId === 'a');
    expect(a?.recupero).toBe(-3000);
    expect(a?.due).toBe((plain.tenants.find((t) => t.tenantId === 'a')?.due ?? 0) - 3000);
  });

  it('a tenant already gone from the period of the expense is left out, not refused', () => {
    const gone = dated({ shares: [{ tenantId: 'z', amount: cents(15001) }] });
    expect(calcConguaglio(input({ recoveries: [gone] }))).toEqual(calcConguaglio(input()));
  });
});

describe('a recovery without period counts in one period only (R300, settlementPeriodOf)', () => {
  it('with overlapping periods, only the one settlementPeriodOf gives', () => {
    const recovery2 = recovery({ periodLabel: undefined, date: '2026-11-30' as never });
    const periods = [
      { from: '2026-10' as never, to: '2027-09' as never },
      { from: '2026-11' as never, to: '2027-09' as never },
    ];
    const first = calcConguaglio(input({ recoveries: [recovery2], periods }));
    const second = calcConguaglio(
      input({
        period: period('2026-11', '2027-09', '2026-27b'),
        recoveries: [recovery2],
        periods,
      }),
    );
    const counted = [first, second].filter((r) => r.tenants.some((t) => t.recupero !== undefined));
    expect(counted).toHaveLength(1);
  });
});
