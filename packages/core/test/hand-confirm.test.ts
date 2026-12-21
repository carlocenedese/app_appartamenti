// Item 6 of plan 25 (decided by user1 on 19 Nov 2026): the items «da verificare» of a past year,
// confirmed paid by hand in one operation that can be undone; refused for a closed period.
// Invented data: one bed, rent 450,00 plus flat charge 30,00; no bank statement at all.
import { describe, expect, it } from 'vitest';
import {
  HandConfirmationSchema,
  calcConguaglio,
  closePeriod,
  commitChange,
  confirmPastYear,
  loadAll,
  loadCondo,
  loadExcelInput,
  loadPaidMatches,
  loadScadenzario,
  loadTaxTable,
  planMatch,
  recordPath,
  recordSchemas,
  undoOperationCommand,
  yearMonth,
} from '../src/index';
import type { RecordKind } from '../src/index';
import { isoDate } from '../src/period';
import { apartment, bill, instalment, payment, tenancy } from './helpers/conguaglio-builders';
import { cents } from '../src/money';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const TODAY = '2026-11-19';
const QUERY = { apartmentId: 'apt', periodLabel: '2023-24' };
const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const n = 2023 * 12 + 9 + i;
  return `${String(Math.floor(n / 12))}-${String((n % 12) + 1).padStart(2, '0')}`;
});

async function write(store: MemoryStore, kind: RecordKind, after: { id: string }, prefix = 's') {
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'test.seed',
      summary: 'x',
      changes: [{ path: recordPath(kind, after.id), after: recordSchemas[kind].parse(after) }],
    },
    clock,
    ids(`${prefix}-${kind}-${after.id}`),
  );
}

/** A lease year 2023-24 paid in full; `bills` without any statement, so «da verificare». */
async function pastYear(bills: ReturnType<typeof bill>[]) {
  const store = new MemoryStore();
  await write(store, 'apartment', apartment({ posti: 1, condominioStart: { month: 10, day: 1 } }));
  await write(store, 'tenant', { id: 't-a', v: 1, rev: 1, name: 'Nome Inventato' } as never);
  const stay = tenancy('t-a', '2023-10', '2024-09');
  await write(store, 'tenancy', stay);
  await write(store, 'contract', {
    id: 'ctr',
    v: 1,
    rev: 1,
    apartmentId: 'apt',
    type: '1+1',
    start: '2023-10',
    end: '2024-09',
    settlement: 'annuale',
    tenancyIds: [stay.id],
  } as never);
  for (const m of MONTHS) await write(store, 'payment', payment('t-a', m, 48000, { id: `p-${m}` }));
  for (const b of bills) await write(store, 'bill', b);
  return store;
}

const luce = bill('b-luce', '2024-01-01', '2024-02-29', 9000, { dueDate: isoDate('2024-03-15') });
const gas = bill('b-gas', '2023-11-01', '2023-12-31', 6000, { dueDate: isoDate('2024-01-20') });
const later = bill('b-2025', '2025-01-01', '2025-01-31', 3000, { dueDate: isoDate('2025-02-15') });

describe('confirmPastYear (item 6)', () => {
  it('confirms every item of the year, with the count and the total; the undo takes them back', async () => {
    const store = await pastYear([luce, gas, later]);
    expect((await planMatch(store)).run.unverified.map((r) => r.itemId)).toEqual([
      'b-2025',
      'b-gas',
      'b-luce',
    ]);
    const done = await confirmPastYear(
      store,
      { year: '2024', today: TODAY },
      'p1',
      clock,
      ids('h'),
    );
    expect(done).toEqual({ status: 'confirmed', operationId: 'h-1', count: 2, total: 15000 });
    expect((await loadAll(store, 'handConfirmation', HandConfirmationSchema)).records).toEqual([
      expect.objectContaining({ id: 'hc-bill-b-gas', amount: 6000, date: '2024-01-20' }),
      expect.objectContaining({ id: 'hc-bill-b-luce', amount: 9000, date: '2024-03-15' }),
    ]);
    // Neither to verify nor pending any more: paid in the settlement of the period.
    expect((await planMatch(store)).run.unverified.map((r) => r.itemId)).toEqual(['b-2025']);
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    const result = calcConguaglio(loaded.input);
    expect(result.pending).toEqual([]);
    expect(result.tenants[0]?.spese).toBe(15000);

    await undoOperationCommand(store, 'h-1', { who: 'p1', clock, newId: ids('u') });
    expect((await loadAll(store, 'handConfirmation', HandConfirmationSchema)).records).toEqual([]);
    expect((await planMatch(store)).run.unverified).toHaveLength(3);
  });

  it('R612: a shared TARI notice is confirmed for the share of its debit, with its sign', async () => {
    const store = await pastYear([]);
    await write(store, 'apartment', apartment({ id: 'apt-2', name: 'Altro', posti: 1 }));
    const rate = (id: string, apartmentId: string, weight: number) =>
      write(
        store,
        'instalment',
        instalment(id, {
          apartmentId,
          kind: 'tari',
          esercizio: '2024',
          rata: cents(weight),
          quotaProprieta: cents(0),
          dueDate: isoDate('2024-07-15'),
          coversFrom: yearMonth('2024-05'),
          coversTo: yearMonth('2024-08'),
          shared: { groupId: 'g1', groupTotal: cents(15000), weight: cents(weight) },
          ...(apartmentId === 'apt' ? {} : { paidFromApartmentId: 'apt' }),
        }),
      );
    // The second notice of the year: 300,00 since January, 150,00 to pay.
    await rate('tari-a', 'apt', 20000);
    await rate('tari-b', 'apt-2', 10000);
    await confirmPastYear(store, { year: '2024', today: TODAY }, 'p1', clock, ids('h'));
    const { records } = await loadAll(store, 'handConfirmation', HandConfirmationSchema);
    expect(records.map((r) => [r.itemId, r.amount])).toEqual([
      ['tari-a', 10000],
      ['tari-b', 5000],
    ]);
  });

  it('refuses, writing nothing, the current year and a year with nothing to verify', async () => {
    const store = await pastYear([luce]);
    const before = await snapshot(store);
    const confirm = (year: string) =>
      confirmPastYear(store, { year, today: TODAY }, 'p1', clock, ids('h'));
    expect(await confirm('2026')).toEqual({ status: 'refused', reason: 'not-past-year' });
    expect(await confirm('2023')).toEqual({ status: 'refused', reason: 'nothing-to-confirm' });
    expect(await snapshot(store)).toEqual(before);
  });

  it('leaves out an apartment with a period closed in the year and lists it', async () => {
    const store = await pastYear([]);
    expect((await closePeriod(store, QUERY, 'p1', clock, ids('c'))).status).toBe('closed');
    // A bill of the closed months arrives after the closing (accepted, as a late bill).
    await write(store, 'bill', luce, 'late');
    const before = await snapshot(store);
    expect(
      await confirmPastYear(store, { year: '2024', today: TODAY }, 'p1', clock, ids('h')),
    ).toEqual({ status: 'refused', reason: 'nothing-to-confirm', skippedApartmentIds: ['apt'] });
    expect(await snapshot(store)).toEqual(before);
    // Another apartment of the same year is confirmed, the closed one listed.
    await write(store, 'apartment', apartment({ id: 'apt-2', posti: 1 }));
    await write(
      store,
      'bill',
      bill('b-gas-2', '2023-11-01', '2023-12-31', 6000, {
        apartmentId: 'apt-2',
        dueDate: isoDate('2024-01-20'),
      }),
      'other',
    );
    expect(
      await confirmPastYear(store, { year: '2024', today: TODAY }, 'p1', clock, ids('h')),
    ).toMatchObject({ status: 'confirmed', count: 1, total: 6000, skippedApartmentIds: ['apt'] });
  });

  it('a late bill of a period closed the year before is left out, the rest of the year confirmed', async () => {
    const store = await pastYear([]);
    expect((await closePeriod(store, QUERY, 'p1', clock, ids('c'))).status).toBe('closed');
    // Due in 2025, for August–September 2024 (the closed 2023-24), registered late.
    const late = bill('b-late', '2024-08-01', '2024-09-30', 2000, {
      dueDate: isoDate('2025-01-15'),
    });
    await write(store, 'bill', late, 'late');
    await write(store, 'bill', later, 'after');
    expect(
      await confirmPastYear(store, { year: '2025', today: TODAY }, 'p1', clock, ids('h')),
    ).toMatchObject({ status: 'confirmed', count: 1, total: 3000, skippedApartmentIds: ['apt'] });
  });
});

describe('G2-I2: every reader of «is it paid» counts the confirmations by hand', () => {
  const tari = instalment('tari-1', {
    kind: 'tari',
    esercizio: '2024',
    rateIndex: 1,
    rateCount: 3,
    dueDate: isoDate('2024-03-10'),
    rata: cents(5000),
    coversFrom: yearMonth('2024-01'),
    coversTo: yearMonth('2024-04'),
  });
  const condo = instalment('condo-1', {
    esercizio: '2023-24',
    rateIndex: 1,
    rateCount: 3,
    dueDate: isoDate('2024-02-10'),
    rata: cents(15000),
    coversFrom: yearMonth('2023-10'),
    coversTo: yearMonth('2024-01'),
  });
  async function store() {
    const s = await pastYear([]);
    for (const i of [tari, condo]) await write(s, 'instalment', i);
    expect(
      (await confirmPastYear(s, { year: '2024', today: TODAY }, 'p1', clock, ids('h'))).status,
    ).toBe('confirmed');
    return s;
  }

  it('loadPaidMatches gives the saved matches and the confirmations by hand', async () => {
    const s = await store();
    expect((await loadPaidMatches(s)).map((m) => [m.itemId, m.amount, m.by])).toEqual([
      ['condo-1', 15000, 'manual'],
      ['tari-1', 5000, 'manual'],
    ]);
  });

  it('scadenze: the instalments are paid, not overdue', async () => {
    const s = await store();
    const r = await loadScadenzario(s, { today: isoDate(TODAY) });
    if (r.status !== 'computed') throw new Error(r.status);
    const states = r.items
      .filter((i) => i.id === 'tari-1' || i.id === 'condo-1')
      .map((i) => [i.id, i.state]);
    expect(states).toEqual(
      expect.arrayContaining([
        ['tari-1', 'pagata'],
        ['condo-1', 'pagata'],
      ]),
    );
  });

  it('tasse: the TARI of 2024 is paid', async () => {
    const s = await store();
    const r = await loadTaxTable(s, { year: '2024', today: isoDate(TODAY) });
    if (r.status !== 'computed') throw new Error(r.status);
    const row = r.tables.flatMap((t) => t.rows).find((x) => x.voce === 'tari');
    expect(row?.paid).toBe(5000);
  });

  it('condominio: the instalment is paid', async () => {
    const s = await store();
    const r = await loadCondo(s, { asOf: isoDate(TODAY) });
    if (r.status !== 'computed') throw new Error(r.status);
    expect(r.rates.find((x) => x.instalmentId === 'condo-1')?.status).toBe('pagata');
  });
});
