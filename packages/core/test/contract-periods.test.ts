// R550 (user1, 16 Dec 2026): a settlement period cut by a change of contract is one, «unico a
// meno di cambio inquilini». Invented data: a 3+2 until March 2027 and a 4+4 from April 2027,
// lease year from October.
import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  ClosedPeriodError,
  ContractSchema,
  PeriodCloseSchema,
  TenancySchema,
  TenantRecoverySchema,
  buildConguaglioWorkbook,
  calcConguaglio,
  closePeriod,
  commitChange,
  contractPeriods,
  endTenancy,
  excelFileName,
  loadAll,
  loadDashboard,
  loadExcelInput,
  loadPeriodClosing,
  readJournal,
  recordPath,
  reopenPeriod,
  saveContract,
  saveTenancy,
  undoBlockedBy,
  writeRecord,
  writeXlsx,
} from '../src/index';
import type { Contract, RecordKind, Tenancy } from '../src/index';
import { isoDate, yearMonth } from '../src/period';
import { apartment, bill, match, payment, tenancy } from './helpers/conguaglio-builders';
import { FIXTURE, fixtureRecords } from './helpers/excel-fixture';
import type { StoreRecords } from './helpers/excel-fixture';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const OCTOBER = { month: 10, day: 1 };

const contract = (
  id: string,
  start: string,
  end: string,
  settlement: Contract['settlement'] = 'annuale',
  extra: Partial<Contract> = {},
): Contract =>
  ({
    id,
    v: 1,
    rev: 1,
    apartmentId: 'apt',
    type: '3+2',
    start: yearMonth(start),
    end: yearMonth(end),
    settlement,
    ...extra,
  }) as Contract;

const OLD = contract('ctr-old', '2022-04', '2027-03');
const NEW = contract('ctr-new', '2027-04', '2035-03', 'annuale', { type: '4+4' });
const around = (periods: { label: string; from: string; to: string }[], year = '2026-27') =>
  periods
    .filter((p) => p.label.startsWith(year))
    .map(({ label, from, to }) => ({ label, from, to }));

describe('contractPeriods (R550)', () => {
  it('one lease year over both contracts when the same tenants stay', () => {
    const stays = [tenancy('t-a', '2025-10', undefined), tenancy('t-b', '2026-01', '2027-09')];
    expect(around(contractPeriods([OLD, NEW], OCTOBER, stays))).toEqual([
      { label: '2026-27', from: '2026-10', to: '2027-09' },
    ]);
  });

  it('two parts when a tenant leaves at the change, each with its months', () => {
    const stays = [tenancy('t-a', '2025-10', undefined), tenancy('t-b', '2026-01', '2027-03')];
    const periods = contractPeriods([OLD, NEW], OCTOBER, stays);
    expect(around(periods)).toEqual([
      { label: '2026-27, fino a marzo', from: '2026-10', to: '2027-03' },
      { label: '2026-27, da aprile', from: '2027-04', to: '2027-09' },
    ]);
    // R595: each part says which part it is, for the screens in another language.
    expect(periods.filter((p) => p.split !== undefined).map((p) => p.split)).toEqual([
      { of: '2026-27', kind: 'until' },
      { of: '2026-27', kind: 'from' },
    ]);
    // The other lease years keep their labels, and every label is once.
    expect(periods.map((p) => p.label)).toContain('2025-26');
    expect(new Set(periods.map((p) => p.label)).size).toBe(periods.length);
    // A tenant who comes in at the change is a change too.
    const incoming = [tenancy('t-a', '2025-10', undefined), tenancy('t-c', '2027-04', undefined)];
    expect(around(contractPeriods([OLD, NEW], OCTOBER, incoming)).map((p) => p.label)).toEqual([
      '2026-27, fino a marzo',
      '2026-27, da aprile',
    ]);
  });

  it('reads the stays as the settlement ends them: a stay ends with the contract linking it', () => {
    const stay = tenancy('t-a', '2025-10', undefined);
    const linkedOld = { ...OLD, tenancyIds: [stay.id] };
    expect(around(contractPeriods([linkedOld, NEW], OCTOBER, [stay])).length).toBe(2);
    const renewed = { ...NEW, tenancyIds: [stay.id] };
    expect(around(contractPeriods([linkedOld, renewed], OCTOBER, [stay]))).toEqual([
      { label: '2026-27', from: '2026-10', to: '2027-09' },
    ]);
  });

  it('splits a quarter with the change inside it, «fino ad aprile»', () => {
    const old = contract('q-old', '2022-04', '2027-04', 'trimestrale');
    const next = contract('q-new', '2027-05', '2031-04', 'trimestrale');
    const same = [tenancy('t-a', '2025-10', undefined)];
    expect(around(contractPeriods([old, next], OCTOBER, same), '2026-27, 3°')).toEqual([
      { label: '2026-27, 3° trimestre', from: '2027-04', to: '2027-06' },
    ]);
    const leaves = [...same, tenancy('t-b', '2026-01', '2027-04')];
    expect(around(contractPeriods([old, next], OCTOBER, leaves), '2026-27, 3°')).toEqual([
      { label: '2026-27, 3° trimestre, fino ad aprile', from: '2027-04', to: '2027-04' },
      { label: '2026-27, 3° trimestre, da maggio', from: '2027-05', to: '2027-06' },
    ]);
  });

  it('keeps a gap inside the period; split, in the part before it', () => {
    const later = contract('ctr-gap', '2027-06', '2027-07');
    const last = contract('ctr-last', '2027-08', '2031-07');
    const stays = [tenancy('t-a', '2025-10', undefined)];
    expect(around(contractPeriods([OLD, later, last], OCTOBER, stays))).toEqual([
      { label: '2026-27', from: '2026-10', to: '2027-09' },
    ]);
    const moves = [
      tenancy('t-a', '2025-10', '2027-03'),
      tenancy('t-b', '2027-06', '2027-07'),
      tenancy('t-c', '2027-08', undefined),
    ];
    const split = contractPeriods([OLD, later, last], OCTOBER, moves);
    expect(around(split)).toEqual([
      { label: '2026-27, fino a maggio', from: '2026-10', to: '2027-05' },
      { label: '2026-27, da giugno a luglio', from: '2027-06', to: '2027-07' },
      { label: '2026-27, da agosto', from: '2027-08', to: '2027-09' },
    ]);
    expect(split.flatMap((p) => (p.split === undefined ? [] : [p.split.kind]))).toEqual([
      'until',
      'between',
      'from',
    ]);
    // A bill or payment of April (no contract) goes to the part before the gap, once.
    const april = yearMonth('2027-04');
    expect(split.filter((p) => p.from <= april && april <= p.to).map((p) => p.label)).toEqual([
      '2026-27, fino a maggio',
    ]);
  });

  it('names a middle part of one month «solo»', () => {
    const one = contract('ctr-one', '2027-04', '2027-04');
    const last = contract('ctr-last', '2027-05', '2031-04');
    const moves = [
      tenancy('t-a', '2025-10', '2027-03'),
      tenancy('t-b', '2027-04', '2027-04'),
      tenancy('t-c', '2027-05', undefined),
    ];
    expect(
      contractPeriods([OLD, one, last], OCTOBER, moves).flatMap((p) => p.split?.kind ?? []),
    ).toEqual(['until', 'only', 'from']);
    expect(around(contractPeriods([OLD, one, last], OCTOBER, moves)).map((p) => p.label)).toEqual([
      '2026-27, fino a marzo',
      '2026-27, solo aprile',
      '2026-27, da maggio',
    ]);
    expect(excelFileName({ name: 'Casa' }, { label: '2026-27, solo aprile' })).toBe(
      'Conguaglio_Casa_2026-27-solo-aprile.xlsx',
    );
  });

  it('reads who is there, not where: room changes and changes away from the boundary', () => {
    // The same tenant changes room at the change of contract: one period.
    const room = [
      tenancy('t-a', '2025-10', '2027-03', { room: 'A' }),
      { ...tenancy('t-a', '2027-04', undefined, { room: 'B' }), id: 'tcy-a-b' },
    ];
    expect(around(contractPeriods([OLD, NEW], OCTOBER, room)).map((p) => p.label)).toEqual([
      '2026-27',
    ]);
    // One leaves and another arrives at the change: two parts.
    const swap = [
      tenancy('t-a', '2025-10', undefined),
      tenancy('t-b', '2026-01', '2027-03'),
      tenancy('t-c', '2027-04', undefined),
    ];
    expect(around(contractPeriods([OLD, NEW], OCTOBER, swap)).map((p) => p.label)).toEqual([
      '2026-27, fino a marzo',
      '2026-27, da aprile',
    ]);
    // A change of tenants in December, away from the change of contract: one period.
    const december = [
      tenancy('t-a', '2025-10', undefined),
      tenancy('t-b', '2026-01', '2026-12'),
      tenancy('t-c', '2027-01', '2027-02'),
    ];
    expect(around(contractPeriods([OLD, NEW], OCTOBER, december)).map((p) => p.label)).toEqual([
      '2026-27',
    ]);
    // Nobody in March nor in April: the same (empty) tenants, one period.
    const empty = [tenancy('t-a', '2025-10', '2027-01'), tenancy('t-b', '2027-06', undefined)];
    expect(around(contractPeriods([OLD, NEW], OCTOBER, empty)).map((p) => p.label)).toEqual([
      '2026-27',
    ]);
  });

  it('leaves apart overlapping contracts and contracts settled differently', () => {
    const stays = [tenancy('t-a', '2025-10', undefined)];
    const overlap = contract('ctr-over', '2027-01', '2027-09');
    expect(around(contractPeriods([OLD, overlap], OCTOBER, stays))).toEqual([
      { label: '2026-27', from: '2026-10', to: '2027-03' },
      { label: '2026-27', from: '2027-01', to: '2027-09' },
    ]);
    const whole = contract('ctr-whole', '2026-01', '2027-03', 'intero-contratto');
    expect(around(contractPeriods([whole, NEW], OCTOBER, stays))).toEqual([
      { label: '2026-27', from: '2026-01', to: '2027-03' },
      { label: '2026-27', from: '2027-04', to: '2027-09' },
    ]);
  });

  it('throws on a contract it cannot read, or leaves it out with skipUnreadable', () => {
    const bad = contract('ctr-bad', '2030-04', '2030-01');
    expect(() => contractPeriods([OLD, bad], OCTOBER, [])).toThrow(RangeError);
    expect(contractPeriods([OLD, bad], OCTOBER, [], { skipUnreadable: true }).at(-1)?.to).toBe(
      '2027-03',
    );
    expect(contractPeriods([OLD, { ...NEW, deleted: true }], OCTOBER, []).at(-1)?.label).toBe(
      '2026-27',
    );
  });
});

/** The Excel fixture with its contract cut in two at April 2027 (records of a store). */
async function cutStore(extra: StoreRecords = {}) {
  const store = new MemoryStore();
  const [whole] = FIXTURE.contracts;
  const records: StoreRecords = {
    ...fixtureRecords(),
    contract: [
      { ...whole, end: '2027-03', type: '3+2' } as { id: string; rev: number },
      { ...whole, id: 'ctr-nord-2', start: '2027-04', type: '4+4' } as {
        id: string;
        rev: number;
      },
    ],
    ...extra,
  };
  for (const [kind, list] of Object.entries(records) as [RecordKind, StoreRecords[RecordKind]][]) {
    for (const record of list ?? []) {
      await writeRecord(store, recordPath(kind, record.id), record, { expectedRev: null });
    }
  }
  return store;
}
const NORD = { apartmentId: 'apt-nord', periodLabel: '2026-27' };

describe('loadExcelInput across two contracts (R550)', () => {
  it('the same tenants: one lease year with its bills and rents, and its Excel', async () => {
    // A rent of April without its month: the lease year takes it, as with one contract (R177).
    const [first] = FIXTURE.payments;
    if (first === undefined) throw new Error('no payment');
    const april: Partial<typeof first> = {
      ...first,
      id: 'pay-aprile',
      date: isoDate('2027-04-08'),
    };
    delete april.forMonth;
    const payment = [...FIXTURE.payments, april] as { id: string; rev: number }[];
    const store = await cutStore({ payment });
    const loaded = await loadExcelInput(store, NORD);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    expect(loaded.input.period).toEqual({ label: '2026-27', from: '2026-10', to: '2027-09' });
    expect(loaded.input.periods).toEqual([
      { from: '2026-10', to: '2027-09' },
      { from: '2027-10', to: '2028-09' },
    ]);
    // The same settlement as with one contract over the year.
    const single = await loadExcelInput(
      await cutStore({ contract: FIXTURE.contracts, payment }),
      NORD,
    );
    expect(loaded.input.payments.some((p) => p.id === 'pay-aprile')).toBe(true);
    if (single.status !== 'ok') throw new Error(single.reason);
    expect(calcConguaglio(loaded.input)).toEqual(calcConguaglio(single.input));
    expect(writeXlsx(buildConguaglioWorkbook(loaded.input)).length).toBeGreaterThan(0);
  });

  it('a tenant leaves at the change: two parts, each with its own months and Excel', async () => {
    const [, b, ...rest] = FIXTURE.tenancies;
    if (b === undefined) throw new Error('no tenancy');
    const store = await cutStore({
      tenancy: [FIXTURE.tenancies[0], { ...b, to: '2027-03' }, ...rest] as Tenancy[],
    });
    expect(await loadExcelInput(store, NORD)).toEqual({
      status: 'refused',
      reason: 'unknown-period',
    });
    const first = await loadExcelInput(store, {
      ...NORD,
      periodLabel: '2026-27, fino a marzo',
    });
    const second = await loadExcelInput(store, { ...NORD, periodLabel: '2026-27, da aprile' });
    if (first.status !== 'ok' || second.status !== 'ok') throw new Error('refused');
    expect(first.input.period).toMatchObject({ from: '2026-10', to: '2027-03' });
    expect(second.input.period).toMatchObject({ from: '2027-04', to: '2027-09' });
    const spans = [
      { from: '2026-10', to: '2027-03' },
      { from: '2027-04', to: '2027-09' },
      { from: '2027-10', to: '2028-09' },
    ];
    expect(first.input.periods).toEqual(spans);
    // The tenant who left is only in the first part; the water bill of April-June in the second.
    const one = calcConguaglio(first.input);
    const two = calcConguaglio(second.input);
    expect(one.tenants.map((t) => t.tenantId)).toContain(b.tenantId);
    expect(two.tenants.map((t) => t.tenantId)).not.toContain(b.tenantId);
    for (const input of [first.input, second.input]) {
      expect(writeXlsx(buildConguaglioWorkbook(input)).length).toBeGreaterThan(0);
    }
    const names = [first.input, second.input].map((i) => excelFileName(i.apartment, i.period));
    expect(new Set(names).size).toBe(2);
  });
});

// Closings: a one-bed apartment, a 3+2 until March 2027 and a 4+4 from April 2027.
const write = (
  store: MemoryStore,
  kind: RecordKind,
  after: { id: string } & Record<string, unknown>,
  before?: { id: string; rev: number },
  when: () => string = clock,
) =>
  commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'x',
      changes: [{ path: recordPath(kind, after.id), before, after }],
    },
    when,
    ids(`w-${kind}-${after.id}-${String(after.rev)}`),
  );
const later = () => '2026-11-20T09:00:00.000Z';

async function twoContracts(leaves: boolean) {
  const store = new MemoryStore();
  await write(store, 'apartment', apartment({ posti: 2 }));
  const rent = (from: string) => [{ from, monthlyRent: 45000, monthlyAdvance: 3000 }];
  await write(store, 'contract', { ...OLD, start: '2026-10', rent: rent('2026-10') });
  await write(store, 'contract', { ...NEW, rent: rent('2027-04') });
  await write(store, 'tenant', { id: 't-a', v: 1, rev: 1, name: 'Nome Inventato' });
  await write(store, 'tenancy', tenancy('t-a', '2026-10', leaves ? '2027-03' : '2027-09'));
  const months = ['10', '11', '12', '01', '02', '03', '04', '05', '06', '07', '08', '09'].map(
    (m, i) => `${i < 3 ? '2026' : '2027'}-${m}`,
  );
  for (const m of months.slice(0, leaves ? 6 : 12)) {
    await write(store, 'payment', payment('t-a', m, 48000));
  }
  const winter = bill('b-inv', '2027-01-01', '2027-02-28', 9000, {
    dueDate: isoDate('2027-03-10'),
  });
  await write(store, 'bill', winter);
  await write(store, 'match', match(winter, 9000));
  return store;
}
const PART_ONE = { apartmentId: 'apt', periodLabel: '2026-27, fino a marzo' };
const PART_TWO = { apartmentId: 'apt', periodLabel: '2026-27, da aprile' };

describe('closing a part (R550)', () => {
  it('the Home looks at the part in course, computed', async () => {
    const store = await twoContracts(true);
    const home = await loadDashboard(store, { today: isoDate('2027-05-10') });
    if (home.status !== 'computed') throw new Error(home.status);
    expect(home.settlements.map((r) => [r.periodLabel, 'problem' in r])).toEqual([
      ['2026-27, da aprile', false],
    ]);
  });

  it('closing one part does not lock the other', async () => {
    const store = await twoContracts(true);
    expect((await closePeriod(store, PART_ONE, 'p1', clock, ids('c'))).status).toBe('closed');
    expect(await loadPeriodClosing(store, PART_TWO, isoDate('2027-10-01'))).toEqual({
      status: 'open',
    });
    // A bill of May is in the open part; the winter bill of the closed one no longer changes.
    const may = bill('b-mag', '2027-05-01', '2027-05-31', 4000);
    await expect(write(store, 'bill', may, undefined, later)).resolves.toBeDefined();
    const [winter] = (await loadAll(store, 'bill', BillSchema)).records.filter(
      (x) => x.id === 'b-inv',
    );
    if (winter === undefined) throw new Error('no bill');
    await expect(
      write(store, 'bill', { ...winter, amount: 9100, rev: 2 }, winter, later),
    ).rejects.toThrow(ClosedPeriodError);
  });

  it('refuses a stay that would join a closed part to the next one, reopened too', async () => {
    const store = await twoContracts(true);
    expect((await closePeriod(store, PART_ONE, 'p1', clock, ids('c'))).status).toBe('closed');
    const [stay] = (await loadAll(store, 'tenancy', TenancySchema)).records;
    if (stay === undefined) throw new Error('no stay');
    // Lengthening t-a's stay into April makes the tenants the same: the closed part would go.
    const longer = () =>
      saveTenancy(store, { ...stay, to: yearMonth('2027-09') }, 'p1', later, ids('t'));
    const refused = {
      status: 'refused',
      reason: 'period-in-use',
      recordIds: ['periodClose/chiusura-apt-2026-27, fino a marzo'],
    };
    expect(await longer()).toMatchObject(refused);
    // A reopened closing keeps its label (R515): a merge is still refused (R554 limit).
    await reopenPeriod(
      store,
      { ...PART_ONE, on: isoDate('2027-05-01'), reason: 'Prova' },
      'p1',
      later,
      ids('r'),
    );
    expect(await longer()).toMatchObject(refused);
  });

  /** The store with only the 3+2, its lease year 2026-27 (October to March) closed. */
  async function closedBeforeRenewal(leaves: boolean) {
    const store = await twoContracts(leaves);
    const renewed = (await loadAll(store, 'contract', ContractSchema)).records.find(
      (c) => c.id === NEW.id,
    );
    if (renewed === undefined) throw new Error('no contract');
    await write(store, 'contract', { ...renewed, deleted: true, rev: 2 }, renewed);
    const closed = await closePeriod(store, YEAR, 'p1', clock, ids('c'));
    expect(closed.status).toBe('closed');
    const input: Partial<typeof renewed> = { ...renewed };
    delete input.rent;
    const renew = () => saveContract(store, input as typeof renewed, 'p1', later, ids('k'));
    const reopen = () =>
      reopenPeriod(
        store,
        { ...YEAR, on: isoDate('2027-05-01'), reason: 'Prova' },
        'p1',
        later,
        ids('r'),
      );
    return { store, renew, reopen };
  }
  const YEAR = { apartmentId: 'apt', periodLabel: '2026-27' };
  const inUse = { status: 'refused', reason: 'period-in-use', periodLabels: ['2026-27'] };

  it('the same tenants: a new contract lengthens a closed lease year only once reopened', async () => {
    const { renew, reopen } = await closedBeforeRenewal(false);
    expect(await renew()).toMatchObject(inUse);
    await reopen();
    expect(await renew()).toMatchObject({ status: 'saved' });
  });

  it('a tenant leaves at the change: the closing becomes the part of its months (R554)', async () => {
    const { store, renew } = await closedBeforeRenewal(true);
    expect(await renew()).toMatchObject({ status: 'saved' });
    const all = (await loadAll(store, 'periodClose', PeriodCloseSchema, { includeDeleted: true }))
      .records;
    expect(all.map((c) => [c.periodLabel, c.from, c.to, c.deleted === true])).toEqual([
      ['2026-27', '2026-10', '2027-03', true],
      ['2026-27, fino a marzo', '2026-10', '2027-03', false],
    ]);
    expect(await loadPeriodClosing(store, PART_ONE, isoDate('2027-10-01'))).toMatchObject({
      status: 'closed',
      changed: false,
      dataChanged: false,
    });
  });

  it('a stay that splits off exactly a reopened closing renames it (R554)', async () => {
    // Reopened, the lease year is lengthened by the renewal (R550); the stay ends at March.
    const { store, renew, reopen } = await closedBeforeRenewal(false);
    await reopen();
    expect(await renew()).toMatchObject({ status: 'saved' });
    const [stay] = (await loadAll(store, 'tenancy', TenancySchema)).records;
    if (stay === undefined) throw new Error('no stay');
    const saved = await endTenancy(
      store,
      { tenancyId: stay.id, lastMonth: yearMonth('2027-03') },
      'p1',
      later,
      ids('e'),
    );
    expect(saved).toMatchObject({ status: 'saved' });
    const live = (await loadAll(store, 'periodClose', PeriodCloseSchema)).records;
    expect(live.map((c) => [c.periodLabel, c.reopened !== undefined])).toEqual([
      ['2026-27, fino a marzo', true],
    ]);
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect(await undoBlockedBy(store, saved.operationId)).toEqual([]);
  });

  it('a split that cuts inside the closed months is refused, reopened too', async () => {
    // The whole lease year 2026-27 closed with both contracts; an exit at March cuts it.
    const store = await twoContracts(false);
    expect((await closePeriod(store, YEAR, 'p1', clock, ids('c'))).status).toBe('closed');
    const [stay] = (await loadAll(store, 'tenancy', TenancySchema)).records;
    if (stay === undefined) throw new Error('no stay');
    const exit = () =>
      endTenancy(
        store,
        { tenancyId: stay.id, lastMonth: yearMonth('2027-03') },
        'p1',
        later,
        ids('e'),
      );
    const operations = (await readJournal(store)).operations.length;
    expect(await exit()).toMatchObject({ status: 'refused', reason: 'period-in-use' });
    await reopenPeriod(
      store,
      { ...YEAR, on: isoDate('2027-10-05'), reason: 'Prova' },
      'p1',
      later,
      ids('r'),
    );
    expect(await exit()).toMatchObject({ status: 'refused', reason: 'period-in-use' });
    expect((await readJournal(store)).operations).toHaveLength(operations + 1);
  });

  it('one contract: lengthening it past a closed, cut last period is refused too', async () => {
    const { store } = await closedBeforeRenewal(false);
    const [old] = (await loadAll(store, 'contract', ContractSchema)).records;
    if (old?.id !== OLD.id) throw new Error('no contract');
    const input: Partial<typeof old> = { ...old, end: yearMonth('2027-09') };
    delete input.rent;
    expect(await saveContract(store, input as typeof old, 'p1', later, ids('e'))).toMatchObject(
      inUse,
    );
  });
});

describe('recoveries of a period a stay splits (R550 review)', () => {
  async function withRecovery() {
    const store = await twoContracts(false);
    await write(store, 'tenantRecovery', {
      id: 'rec-1',
      v: 1,
      rev: 1,
      apartmentId: 'apt',
      // Negative: the tenant paid for the owners (no expense to point at).
      amount: -5000,
      shares: [{ tenantId: 't-a', amount: -5000 }],
      status: 'da-recuperare',
      periodLabel: '2026-27',
      date: '2027-02-10',
    });
    const [stay] = (await loadAll(store, 'tenancy', TenancySchema)).records;
    if (stay === undefined) throw new Error('no stay');
    return { store, stay };
  }
  const exit = { lastMonth: yearMonth('2027-03') };

  it('an exit at the change moves the recovery with it, in one operation', async () => {
    const { store, stay } = await withRecovery();
    // Without a move the recovery would lose its period.
    expect(
      await endTenancy(store, { tenancyId: stay.id, ...exit }, 'p1', later, ids('e')),
    ).toMatchObject({
      status: 'refused',
      reason: 'period-in-use',
      recordIds: ['tenantRecovery/rec-1'],
    });
    // A move to a period the exit does not make, or where the tenant is absent, is refused.
    const to = (periodLabel: string) => [{ recoveryId: 'rec-1', periodLabel }];
    expect(
      await endTenancy(
        store,
        { tenancyId: stay.id, ...exit, moves: to('2026-27') },
        'p1',
        later,
        ids('e'),
      ),
    ).toMatchObject({ status: 'refused', reason: 'unknown-period' });
    expect(
      await endTenancy(
        store,
        { tenancyId: stay.id, ...exit, moves: to('2026-27, da aprile') },
        'p1',
        later,
        ids('e'),
      ),
    ).toMatchObject({ status: 'refused', reason: 'recovery-tenant-absent' });
    const saved = await endTenancy(
      store,
      { tenancyId: stay.id, ...exit, moves: to('2026-27, fino a marzo') },
      'p1',
      later,
      ids('e'),
    );
    expect(saved).toMatchObject({ status: 'saved' });
    const [recovery] = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
    expect(recovery?.periodLabel).toBe('2026-27, fino a marzo');
    // Its undo puts the recovery back with the stay: nothing is left without its period.
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect(await undoBlockedBy(store, saved.operationId)).toEqual([]);
  });

  it('the undo of an exit that would join a closed part to the next one is blocked', async () => {
    const store = await twoContracts(false);
    const [stay] = (await loadAll(store, 'tenancy', TenancySchema)).records;
    if (stay === undefined) throw new Error('no stay');
    const saved = await endTenancy(store, { tenancyId: stay.id, ...exit }, 'p1', later, ids('e'));
    if (saved.status !== 'saved') throw new Error(saved.status);
    expect((await closePeriod(store, PART_ONE, 'p1', later, ids('c'))).status).toBe('closed');
    expect(await undoBlockedBy(store, saved.operationId)).toEqual([
      'periodClose/chiusura-apt-2026-27, fino a marzo',
    ]);
  });

  it('a stay saved with a move does the same, and refuses an unknown recovery', async () => {
    const { store, stay } = await withRecovery();
    const shorter = { ...stay, to: yearMonth('2027-03') };
    expect(
      await saveTenancy(
        store,
        { ...shorter, moves: [{ recoveryId: 'rec-9', periodLabel: '2026-27, fino a marzo' }] },
        'p1',
        later,
        ids('s'),
      ),
    ).toMatchObject({ status: 'refused', reason: 'unknown-recovery' });
    expect(
      await saveTenancy(
        store,
        { ...shorter, moves: [{ recoveryId: 'rec-1', periodLabel: '2026-27, fino a marzo' }] },
        'p1',
        later,
        ids('s'),
      ),
    ).toMatchObject({ status: 'saved' });
  });
});
