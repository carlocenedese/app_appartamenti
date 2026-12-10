// Plan 95 (request of user1, 10 Dec 2026): an annualità concluded before Robin, imported from the
// owners' old Excel, read only. Invented apartments, bills and tenants.
import { describe, expect, it } from 'vitest';
import {
  PastAnnualitaSchema,
  importPastAnnualita,
  loadAll,
  loadConsumption,
  loadDashboard,
  loadPastAnnualita,
  pastByCategory,
  pastComparables,
  pastCostCategory,
  pastSummary,
  readJournal,
  recordPath,
  recordSchemas,
  saveConsumptionSettings,
  undoByHand,
} from '../src/index';
import type { ImportPastInput, PastBill, PastSettlement, Store, YearMonth } from '../src/index';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const ym = (m: string) => m as YearMonth;
const base = { v: 1, rev: 1 };
type Kind = 'apartment' | 'contract' | 'bill';
const put = (store: Store, kind: Kind, r: Record<string, unknown> & { id: string }) =>
  store.writeJsonAtomic(recordPath(kind, r.id), recordSchemas[kind].parse({ ...base, ...r }));

async function storeWithApartment(): Promise<MemoryStore> {
  const store = new MemoryStore();
  await put(store, 'apartment', {
    id: 'nord',
    name: 'Nord',
    locatore: 'user1',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  // Robin manages 2025-26 and after.
  await put(store, 'contract', {
    id: 'c1',
    apartmentId: 'nord',
    type: '4+4',
    start: '2025-10',
    end: '2029-09',
    settlement: 'annuale',
  });
  return store;
}

const bills: PastBill[] = [
  {
    row: 2,
    code: 'F-1',
    type: 'Gas',
    category: 'gas',
    amount: 9000 as never,
    finalAmount: 9080 as never,
    issueDate: '2024-02-10' as never,
    periodText: 'Dic - Gen 2024',
    from: ym('2023-12'),
    to: ym('2024-01'),
  },
  { row: 3, type: 'Internet', category: 'internet', amount: 2500 as never, unread: ['issueDate'] },
  { row: 4, amount: 1000 as never },
];
const settlements: PastSettlement[] = [
  {
    row: 6,
    tenant: 'Mario Prova',
    costs: 30000 as never,
    forfait: 25000 as never,
    due: 5000 as never,
  },
];
const input: ImportPastInput = {
  apartmentId: 'nord',
  label: '2023-24',
  from: ym('2023-10'),
  to: ym('2024-09'),
  fileName: 'Lista bollette e conguagli_2024.xlsx',
  bills,
  settlements,
};

describe('importPastAnnualita (plan 95)', () => {
  it('writes one imported annualità in one undoable operation, without names in the summary', async () => {
    const store = await storeWithApartment();
    const done = await importPastAnnualita(store, input, 'p1', clock, ids('op'));
    expect(done).toEqual({
      status: 'imported',
      operationId: 'op-1',
      recordId: 'op-2',
      bills: 3,
      settlements: 1,
      skipped: 0,
    });
    const [record] = (await loadAll(store, 'pastAnnualita', PastAnnualitaSchema)).records;
    expect(record).toEqual({
      id: 'op-2',
      v: 1,
      rev: 1,
      apartmentId: 'nord',
      label: '2023-24',
      from: '2023-10',
      to: '2024-09',
      fileName: 'Lista bollette e conguagli_2024.xlsx',
      bills,
      settlements,
    });
    const [operation] = (await readJournal(store)).operations;
    expect(operation?.kind).toBe('annualita.import');
    expect(operation?.apartmentId).toBe('nord');
    expect(operation?.summary).toBe(
      'Annualità 2023-24 importata da Excel: 3 bollette, 1 riga di conguaglio.',
    );
    expect(operation?.summary).not.toContain('Mario');
    expect(await loadPastAnnualita(store, 'nord')).toEqual([record]);
    expect(await loadPastAnnualita(store, 'altro')).toEqual([]);
    expect((await undoByHand(store, 'op-1', 'p1', clock, ids('u'))).status).toBe('undone');
    expect(await loadPastAnnualita(store, 'nord')).toEqual([]);
  });

  it('refuses months Robin already manages for the apartment, with the period', async () => {
    const store = await storeWithApartment();
    expect(
      await importPastAnnualita(
        store,
        { ...input, label: '2025', from: ym('2025-01'), to: ym('2025-12') },
        'p1',
        clock,
        ids('op'),
      ),
    ).toEqual({ status: 'refused', reason: 'overlap', periodLabels: ['2025-26'] });
    expect((await readJournal(store)).operations).toEqual([]);
  });

  it('refuses an unknown apartment, months backwards, an empty label or no rows', async () => {
    const store = await storeWithApartment();
    const refused = async (change: Partial<ImportPastInput>) =>
      importPastAnnualita(store, { ...input, ...change }, 'p1', clock, ids('op'));
    expect(await refused({ apartmentId: 'sud' })).toEqual({
      status: 'refused',
      reason: 'unknown-apartment',
    });
    expect(await refused({ from: ym('2024-10'), to: ym('2024-09') })).toEqual({
      status: 'refused',
      reason: 'invalid',
    });
    expect(await refused({ label: '  ' })).toEqual({ status: 'refused', reason: 'invalid' });
    expect(await refused({ bills: [], settlements: [] })).toEqual({
      status: 'refused',
      reason: 'empty',
    });
    expect((await readJournal(store)).operations).toEqual([]);
  });

  it('skips the rows already imported and says how many; the earlier import waits for it', async () => {
    const store = await storeWithApartment();
    // Rows that can be told apart (code, issue date or months).
    const told = { ...input, bills: bills.slice(0, 1) };
    await importPastAnnualita(store, told, 'p1', clock, ids('a'));
    expect(await importPastAnnualita(store, told, 'p1', clock, ids('b'))).toEqual({
      status: 'refused',
      reason: 'nothing-new',
    });
    // The same file again with one row more (an overlapping workbook): only that row is new.
    const more: PastBill = {
      row: 9,
      type: 'Gas',
      category: 'gas',
      amount: 4200 as never,
      from: ym('2024-02'),
      to: ym('2024-03'),
    };
    const second = await importPastAnnualita(
      store,
      { ...told, label: '2023-24 bis', bills: [...told.bills, more] },
      'p1',
      clock,
      ids('c'),
    );
    expect(second).toEqual({
      status: 'imported',
      operationId: 'c-1',
      recordId: 'c-2',
      bills: 1,
      settlements: 0,
      skipped: 2,
    });
    const records = await loadPastAnnualita(store, 'nord');
    expect(records.find((r) => r.id === 'c-2')).toMatchObject({
      bills: [more],
      settlements: [],
      dedupedAgainst: ['a-2'],
    });
    // The earlier import is held by the later one, which goes first.
    expect(await undoByHand(store, 'a-1', 'p1', clock, ids('u'))).toMatchObject({
      status: 'refused',
      reason: 'blocked',
    });
    expect((await undoByHand(store, 'c-1', 'p1', clock, ids('v'))).status).toBe('undone');
    expect((await undoByHand(store, 'a-1', 'p1', clock, ids('w'))).status).toBe('undone');
  });

  it('keeps two identical rows of one file (two months of the same flat fee)', async () => {
    const store = await storeWithApartment();
    const same: PastBill = { row: 2, type: 'Internet', amount: 2500 as never };
    const done = await importPastAnnualita(
      store,
      { ...input, bills: [same, { ...same, row: 3 }], settlements: [] },
      'p1',
      clock,
      ids('op'),
    );
    expect(done).toMatchObject({ status: 'imported', bills: 2, skipped: 0 });
  });

  it('keeps the same flat fee of another period, and skips a settlement row imported before', async () => {
    const store = await storeWithApartment();
    const fee = (row: number, periodText: string, month: string): PastBill => ({
      row,
      type: 'Internet',
      amount: 2500 as never,
      periodText,
      from: ym(month),
      to: ym(month),
    });
    const year = {
      ...input,
      bills: [fee(2, 'Ott 2022', '2022-10'), fee(3, 'Nov 2022', '2022-11')],
    };
    await importPastAnnualita(store, year, 'p1', clock, ids('a'));
    // The next year's list: same rows without code and issue date, other months.
    const next = await importPastAnnualita(
      store,
      {
        ...input,
        label: '2023-24 bis',
        bills: [fee(2, 'Ott 2023', '2023-10'), fee(3, 'Nov 2022', '2022-11')],
      },
      'p1',
      clock,
      ids('b'),
    );
    expect(next).toMatchObject({ status: 'imported', bills: 1, settlements: 0, skipped: 2 });
    const records = await loadPastAnnualita(store, 'nord');
    expect(records.find((r) => r.id === 'b-2')?.bills).toEqual([fee(2, 'Ott 2023', '2023-10')]);
  });

  it('compares the months when they are read, and never a row with nothing to tell it apart', async () => {
    const store = await storeWithApartment();
    const row = (r: number, more: Partial<PastBill>): PastBill => ({
      row: r,
      type: 'Gas',
      amount: 3000 as never,
      ...more,
    });
    const first = [
      row(2, { periodText: 'Ott-Nov 2023', from: ym('2023-10'), to: ym('2023-11') }),
      row(3, { periodText: 'gennaio' }),
    ];
    await importPastAnnualita(store, { ...input, bills: first }, 'p1', clock, ids('a'));
    // The same months written another way are the same bill; «gennaio» of another year is not
    // told apart from the first one by anything, so it is never taken for it.
    const second = [
      row(2, { periodText: 'Ott - Nov 2023', from: ym('2023-10'), to: ym('2023-11') }),
      row(3, { periodText: 'gennaio' }),
    ];
    const done = await importPastAnnualita(
      store,
      { ...input, label: 'bis', bills: second },
      'p1',
      clock,
      ids('b'),
    );
    expect(done).toMatchObject({ status: 'imported', bills: 1, skipped: 2 });
    const records = await loadPastAnnualita(store, 'nord');
    expect(records.find((r) => r.id === 'b-2')?.bills).toEqual([second[1]]);
  });

  it('accepts the month before a managed period, refuses one month in common', async () => {
    const store = await storeWithApartment();
    const months = (to: string) => ({ ...input, label: 'x', from: ym('2024-10'), to: ym(to) });
    expect(await importPastAnnualita(store, months('2025-10'), 'p1', clock, ids('a'))).toEqual({
      status: 'refused',
      reason: 'overlap',
      periodLabels: ['2025-26'],
    });
    expect(
      (await importPastAnnualita(store, months('2025-09'), 'p1', clock, ids('b'))).status,
    ).toBe('imported');
  });

  it('refuses while a contract of the apartment has no periods Robin can read', async () => {
    const store = await storeWithApartment();
    await store.writeJsonAtomic(recordPath('apartment', 'nord'), {
      ...base,
      id: 'nord',
      name: 'Nord',
      locatore: 'user1',
      posti: 2,
      annualitaStart: { month: 10, day: 15 },
    });
    expect(await importPastAnnualita(store, input, 'p1', clock, ids('op'))).toEqual({
      status: 'refused',
      reason: 'contracts',
    });
    expect((await readJournal(store)).operations).toEqual([]);
  });
});

describe('what Storico and the alarm read of an imported annualità (plan 95)', () => {
  it('sums what was read and counts what the file lacks', () => {
    const record = PastAnnualitaSchema.parse({ ...base, id: 'x', ...input });
    expect(pastSummary(record)).toEqual({
      bills: 3,
      amount: 12500,
      finalAmount: 9080,
      missing: { type: 1, finalAmount: 2, issueDate: 2, months: 2 },
      settlements: { rows: 1, forfait: 25000, paid: 0, due: 5000 },
    });
    expect(pastSummary({ ...record, settlements: [] }).settlements).toBeUndefined();
  });

  it('totals «Importo» by kind for the comparison, only of the rows that have it (plan 96)', () => {
    const record = PastAnnualitaSchema.parse({
      ...base,
      id: 'x',
      ...input,
      bills: [
        ...bills,
        { row: 5, category: 'gas', amount: -500 },
        { row: 8, category: 'gas', finalAmount: 700 },
        { row: 9, category: 'rifiuti', type: 'TARI' },
        { row: 10, category: 'condominio', amount: 12000 },
      ],
    });
    // In the order of Bollette; «rifiuti» is Robin's «tari»; row 4 has no kind, so is in none.
    expect(pastByCategory(record)).toEqual([
      { category: 'gas', amount: 8500, count: 2, lacking: 1 },
      { category: 'internet', amount: 2500, count: 1, lacking: 0 },
      { category: 'tari', count: 0, lacking: 1 },
      { category: 'condominio', amount: 12000, count: 1, lacking: 0 },
    ]);
    expect(pastByCategory({ bills: [] })).toEqual([]);
    expect(pastCostCategory('rifiuti')).toBe('tari');
    expect(pastCostCategory('elettricita')).toBe('elettricita');
  });

  it('gives the bills with a known kind, months and amount to the consumption alarm', () => {
    const record = PastAnnualitaSchema.parse({ ...base, id: 'x', ...input });
    expect(pastComparables([record])).toEqual([
      {
        id: 'x#2',
        apartmentId: 'nord',
        category: 'gas',
        periodStart: '2023-12-01',
        periodEnd: '2024-01-31',
        amount: 9000,
        amountOnly: true,
      },
    ]);
    // An undone import is no reference.
    expect(pastComparables([{ ...record, deleted: true }])).toEqual([]);
    // A period with both dates gives its exact days.
    const dated = PastAnnualitaSchema.parse({
      ...base,
      id: 'y',
      ...input,
      bills: [
        {
          row: 7,
          category: 'internet',
          amount: 2500,
          from: '2023-10',
          to: '2023-11',
          startDate: '2023-10-14',
          endDate: '2023-11-13',
        },
      ],
    });
    expect(pastComparables([dated])).toMatchObject([
      { id: 'y#7', periodStart: '2023-10-14', periodEnd: '2023-11-13', amountOnly: true },
    ]);
  });

  it('compares a bill with the imported bill of the same months a year before', async () => {
    const store = await storeWithApartment();
    await put(store, 'bill', {
      id: 'b-now',
      apartmentId: 'nord',
      supplier: 'Gas Prova',
      category: 'gas',
      periodStart: '2024-12-01',
      periodEnd: '2025-01-31',
      amount: 18000,
      includedInConguaglio: true,
      sharedWithTenants: true,
    });
    await importPastAnnualita(store, input, 'p1', clock, ids('op'));
    await saveConsumptionSettings(
      store,
      { giallo: { amount: 3000 }, rosso: { amount: 5000 } },
      'p1',
      clock,
      ids('s'),
    );
    const result = await loadConsumption(store, 'b-now');
    expect(result.status === 'computed' && result.comparison.yearBefore).toEqual({
      reference: { billIds: ['op-2#2'], days: 62, amount: 9000 },
      differences: [{ metric: 'amount', differenceBp: 10000, level: 'rosso' }],
    });
  });

  it('gives the Home its level from the imported bill too', async () => {
    const store = await storeWithApartment();
    await put(store, 'bill', {
      id: 'b-now',
      apartmentId: 'nord',
      supplier: 'Gas Prova',
      category: 'gas',
      periodStart: '2024-12-01',
      periodEnd: '2025-01-31',
      amount: 18000,
      includedInConguaglio: true,
      sharedWithTenants: true,
    });
    await importPastAnnualita(store, input, 'p1', clock, ids('op'));
    await saveConsumptionSettings(store, { rosso: { amount: 5000 } }, 'p1', clock, ids('s'));
    const home = await loadDashboard(store, { today: '2025-02-10' as never });
    expect(home.status === 'computed' && home.apartments[0]?.counts['consumi:rosso']).toBe(1);
  });

  it('compares a bill with a consumption with the imported bill by amount per day only', async () => {
    // Answer (a)/(e) of user1, 10 Dec 2026: «Sì, importo al giorno».
    const store = await storeWithApartment();
    await put(store, 'bill', {
      id: 'b-now',
      apartmentId: 'nord',
      supplier: 'Gas Prova',
      category: 'gas',
      periodStart: '2024-12-01',
      periodEnd: '2025-01-31',
      amount: 18000,
      consumption: { quantity: '120', unit: 'Smc' },
      includedInConguaglio: true,
      sharedWithTenants: true,
    });
    await importPastAnnualita(store, input, 'p1', clock, ids('op'));
    await saveConsumptionSettings(store, { rosso: { amount: 5000 } }, 'p1', clock, ids('s'));
    const result = await loadConsumption(store, 'b-now');
    expect(result.status === 'computed' && result.comparison.yearBefore).toEqual({
      reference: { billIds: ['op-2#2'], days: 62, amount: 9000 },
      differences: [{ metric: 'amount', differenceBp: 10000, level: 'rosso' }],
    });
  });

  it('prefers Robin’s own bills: the imported ones count only where Robin has none', async () => {
    const store = await storeWithApartment();
    const gas = (id: string, periodStart: string, periodEnd: string, amount: number, q: string) =>
      put(store, 'bill', {
        id,
        apartmentId: 'nord',
        supplier: 'Gas Prova',
        category: 'gas',
        periodStart,
        periodEnd,
        amount,
        consumption: { quantity: q, unit: 'Smc' },
        includedInConguaglio: true,
        sharedWithTenants: true,
      });
    await gas('b-now', '2024-12-01', '2025-01-31', 18000, '120');
    await gas('b-prev', '2024-10-01', '2024-11-30', 6000, '50');
    await importPastAnnualita(store, input, 'p1', clock, ids('op'));
    const result = await loadConsumption(store, 'b-now');
    // The 12 months before have the imported bill and a bill of Robin: only Robin's, with its Smc.
    expect(result.status === 'computed' && result.comparison.recent?.reference).toEqual({
      billIds: ['b-prev'],
      days: 61,
      amount: 6000,
      consumption: { quantity: '50', unit: 'Smc' },
    });
    // A year before there is only the imported one: compared by amount.
    expect(result.status === 'computed' && result.comparison.yearBefore?.reference.billIds).toEqual(
      ['op-2#2'],
    );
  });

  it('takes the exact days of a period written with dates: no false red (review I1)', async () => {
    const store = await storeWithApartment();
    await put(store, 'bill', {
      id: 'b-net',
      apartmentId: 'nord',
      supplier: 'Rete Prova',
      category: 'internet',
      periodStart: '2024-10-14',
      periodEnd: '2024-11-13',
      amount: 2500,
      includedInConguaglio: true,
      sharedWithTenants: true,
    });
    const net: PastBill = {
      row: 5,
      type: 'Internet',
      category: 'internet',
      amount: 2500 as never,
      periodText: '14/10/2023 - 13/11/2023',
      from: ym('2023-10'),
      to: ym('2023-11'),
      startDate: '2023-10-14' as never,
      endDate: '2023-11-13' as never,
    };
    await importPastAnnualita(store, { ...input, bills: [net] }, 'p1', clock, ids('op'));
    await saveConsumptionSettings(
      store,
      { giallo: { amount: 1000 }, rosso: { amount: 3000 } },
      'p1',
      clock,
      ids('s'),
    );
    const result = await loadConsumption(store, 'b-net');
    expect(result.status === 'computed' && result.comparison.yearBefore).toEqual({
      reference: { billIds: ['op-2#5'], days: 31, amount: 2500 },
      differences: [{ metric: 'amount', differenceBp: 0 }],
    });
  });
});
