import { beforeEach, describe, expect, it } from 'vitest';
import { RECOVERY_WAITING, UNVERIFIED, createWorkspace } from '@bollette/core';
import type { BillMatch, ConguaglioInput, ConguaglioResult, Instalment } from '@bollette/core';
import { billPeriod, billsList, leaseYearList, leaseYears, loadBillsData } from '../src/bills-data';
import type { BillRow, BillsList } from '../src/bills-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  fs.put(`${ROOT}/_app/dati/${kind}/${value.id}.json`, JSON.stringify({ v: 1, rev: 1, ...value }));

const bill = (id: string, extra: Record<string, unknown>) =>
  put('bill', {
    id,
    apartmentId: 'a1',
    category: 'elettricita',
    supplier: 'Fornitore Luce',
    periodStart: '2026-10-01',
    periodEnd: '2026-11-30',
    amount: 14280,
    includedInConguaglio: true,
    sharedWithTenants: true,
    fileHash: `hash-${id}`,
    filePath: `Appartamento Uno/Bollette/${id}.pdf`,
    ...extra,
  });
const match = (id: string, itemId: string, amount: number, date: string) =>
  put('match', {
    id,
    itemType: 'bill',
    itemId,
    transactionId: `tx-${id}`,
    transactionDate: date,
    amount,
    part: 'amount',
    confirmed: true,
    by: 'manual',
  });

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  let n = 0;
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
    [],
    () => '2026-11-13T10:00:00.000Z',
    () => `op-${String(n++)}`,
  );
  put('apartment', {
    id: 'a1',
    name: 'Appartamento Uno',
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  put('contract', {
    id: 'c1',
    apartmentId: 'a1',
    type: '1+1',
    start: '2026-10',
    end: '2027-09',
    settlement: 'annuale',
  });
  put('tenancy', {
    id: 'n1',
    apartmentId: 'a1',
    tenantId: 't1',
    from: '2026-10',
    monthlyRent: 40000,
    monthlyForfait: 8000,
  });
  put('tenant', { id: 't1', name: 'Inquilino Uno' });
  // A statement over the due dates: an item with no debit waits, it is not «da verificare» (B1).
  put('account', { id: 'acc1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'bp1' });
  put('statement', {
    id: 's1',
    accountId: 'acc1',
    bankProfileId: 'bp1',
    fileName: 'estratto.csv',
    suggestedPath: 'Appartamento Uno/Estratti/estratto.csv',
    from: '2026-10-01',
    to: '2026-12-31',
    periodSource: 'manual',
    rowCount: 0,
    transactionIds: [],
    held: [],
  });
});

const loaded = async (): Promise<BillsList> => {
  const data = await loadBillsData(store, { apartmentId: 'a1', periodLabel: '2026-27' });
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.list;
};

describe('loadBillsData', () => {
  it('a bill paid by hand is paid on the day of the mark, with its note; a debit wins (R547)', async () => {
    bill('b1', { dueDate: '2026-12-10', paidByHand: { date: '2026-12-05', note: 'In posta' } });
    bill('b2', { dueDate: '2026-11-10', paidByHand: { date: '2026-11-08' } });
    match('m2', 'b2', 14280, '2026-11-12');
    const list = await loaded();
    expect(list.rows.find((r) => r.id === 'b1')).toMatchObject({
      state: 'paid',
      debitDates: ['2026-12-05'],
      byHand: { date: '2026-12-05', note: 'In posta' },
    });
    const b2 = list.rows.find((r) => r.id === 'b2');
    expect(b2).toMatchObject({ state: 'paid', debitDates: ['2026-11-12'] });
    expect(b2?.byHand).toBeUndefined();
    expect(list.counted).toEqual({ amount: 28560, count: 2 });
    const year = leaseYearList({ label: '2026-27', from: list.from, to: list.to }, [list]);
    expect(year.rows.find((r) => r.id === 'b1')?.byHand).toEqual({
      date: '2026-12-05',
      note: 'In posta',
    });
  });

  it('gives each bill the state the settlement gives it, most recent first', async () => {
    bill('b1', { dueDate: '2026-12-10' });
    bill('b2', {
      category: 'gas',
      supplier: 'Fornitore Gas',
      number: 'G-1',
      amount: 3840,
      dueDate: '2026-11-05',
    });
    match('m2', 'b2', 3840, '2026-11-18');
    bill('b3', {
      category: 'internet',
      supplier: 'Fornitore Rete',
      amount: 2790,
      dueDate: '2026-11-01',
    });
    match('m3', 'b3', 2990, '2026-11-12');
    // Only the owner's: out of the settlement, still listed.
    bill('b4', {
      category: 'altro',
      supplier: 'Fornitore Altro',
      amount: 5000,
      dueDate: '2026-10-20',
      sharedWithTenants: false,
    });
    // Another lease year: not listed.
    bill('b5', { periodStart: '2025-10-01', periodEnd: '2025-11-30', dueDate: '2025-12-10' });

    const list = await loaded();
    expect(list).toMatchObject({ label: '2026-27', from: '2026-10', to: '2027-09' });
    expect(list.rows.map((r) => [r.id, r.state])).toEqual([
      ['b1', 'waiting'],
      ['b2', 'paid'],
      ['b3', 'different'],
      ['b4', 'excluded'],
    ]);
    expect(list.rows[1]).toMatchObject({
      supplier: 'Fornitore Gas',
      number: 'G-1',
      debitDates: ['2026-11-18'],
    });
    expect(list.rows[2]).toMatchObject({ amount: 2790, debited: 2990, debitDates: ['2026-11-12'] });
    expect(list.rows[0]).toMatchObject({ from: '2026-10', to: '2026-11', dueDate: '2026-12-10' });
    // The amounts of the documents: total is always counted plus waiting.
    expect(list.total).toEqual({ amount: 14280 + 3840 + 2790, count: 3 });
    expect(list.counted).toEqual({ amount: 3840 + 2790, count: 2 });
    expect(list.waiting).toEqual({ amount: 14280, count: 1 });
  });

  it('gives a bill the PDF where Robin filed it, an instalment none (plan 80)', async () => {
    bill('b1', { dueDate: '2026-12-10' });
    bill('b2', {
      dueDate: '2026-12-01',
      folder: 'Esempio/03.Bollette',
      filePath: '01.2026-2027/b2.pdf',
    });
    put('instalment', {
      id: 'i1',
      apartmentId: 'a1',
      kind: 'tari',
      esercizio: '2026',
      rateIndex: 3,
      rateCount: 3,
      dueDate: '2026-11-16',
      rata: 8947,
      quotaProprieta: 0,
      conguaglioPrec: 0,
      coversFrom: '2026-09',
      coversTo: '2026-12',
    });
    // One document of a file with several: its PDF never moves, so no «Documento».
    bill('b3', { dueDate: '2026-11-20', fileDocument: { pages: [1, 1], documentKind: 'bill' } });
    const rows = (await loaded()).rows;
    const of = (id: string) => rows.find((r) => r.id === id)?.document;
    expect(of('b3')).toBeUndefined();
    expect(of('b1')).toEqual({
      path: 'Appartamento-Uno/Appartamento Uno/Bollette/b1.pdf',
      fileHash: 'hash-b1',
    });
    expect(of('b2')).toEqual({
      path: 'Esempio/03.Bollette/01.2026-2027/b2.pdf',
      fileHash: 'hash-b2',
    });
    expect(of('i1')).toBeUndefined();
  });

  it('gives a bill without a PDF no «Documento» and lets a PDF be linked (plan 87)', async () => {
    bill('b1', { dueDate: '2026-11-20', fileHash: undefined, filePath: undefined });
    bill('b2', { dueDate: '2026-11-10' });
    const rows = (await loaded()).rows;
    expect(rows.map((r) => [r.id, r.document === undefined, r.linkable])).toEqual([
      ['b1', true, true],
      ['b2', false, undefined],
    ]);
    // It counts as one with its PDF: same state, same amounts.
    expect(rows[0]?.state).toBe(rows[1]?.state);
  });

  it('plan 88: says the period is closed, never when reopened or of another period', async () => {
    const close = (periodLabel: string, extra: Record<string, unknown> = {}) =>
      put('periodClose', {
        id: `chiusura-a1-${periodLabel}`,
        apartmentId: 'a1',
        periodLabel,
        from: '2026-10',
        to: '2027-09',
        closedAt: '2026-11-13T10:00:00.000Z',
        engineVersion: '0.1.0',
        snapshot: { tenants: [], emptyBeds: 0 },
        ...extra,
      });
    expect((await loaded()).closed).toBeUndefined();
    close('2025-26');
    expect((await loaded()).closed).toBeUndefined();
    close('2026-27', { reopened: { on: '2026-11-13', reason: 'Correzione' } });
    expect((await loaded()).closed).toBeUndefined();
    close('2026-27');
    expect((await loaded()).closed).toBe(true);
  });

  it('review M2: a bill counted by a live closing is locked by its label; a late one is not', async () => {
    bill('b1', { fileHash: undefined, filePath: undefined });
    bill('b2', { fileHash: undefined, filePath: undefined });
    const close = (extra: Record<string, unknown> = {}) =>
      put('periodClose', {
        id: 'chiusura-a1-2026-27',
        apartmentId: 'a1',
        periodLabel: '2026-27',
        from: '2026-10',
        to: '2027-09',
        closedAt: '2026-11-13T10:00:00.000Z',
        engineVersion: '0.1.0',
        snapshot: { tenants: [], emptyBeds: 0 },
        inputs: ['bill/b1'],
        ...extra,
      });
    close();
    expect((await loaded()).rows.map((r) => [r.id, r.locked])).toEqual([
      ['b1', '2026-27'],
      ['b2', undefined],
    ]);
    // Reopened: nothing is locked.
    close({ reopened: { on: '2026-11-14', reason: 'Correzione' } });
    expect((await loaded()).rows.map((r) => r.locked)).toEqual([undefined, undefined]);
    // shortcut: a closing without `inputs` (before plan 20) locks every bill its months touch.
    close({ inputs: undefined });
    expect((await loaded()).rows.map((r) => r.locked)).toEqual(['2026-27', '2026-27']);
  });

  it('plan 88: a bill of two periods is in both, a cavallo, and its two shares make its total', async () => {
    put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
    });
    put('tenancy', {
      id: 'n1',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2025-10',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    });
    // 30 days of September and 31 of October: 61 days, split by day (R1).
    bill('bx', { periodStart: '2026-09-01', periodEnd: '2026-10-31', amount: 6100 });
    match('mx', 'bx', 6100, '2026-11-20');
    bill('b-in', { periodStart: '2026-10-01', periodEnd: '2026-10-31', amount: 1000 });
    const read = async (periodLabel: string) => {
      const data = await loadBillsData(store, { apartmentId: 'a1', periodLabel });
      if (data.status !== 'loaded') throw new Error(data.status);
      return data.list.rows.find((r) => r.id === 'bx');
    };
    const before = await read('2025-26');
    const after = await read('2026-27');
    expect(before?.crossing).toEqual({ inPeriod: 3000 });
    expect(after?.crossing).toEqual({ inPeriod: 3100 });
    expect((before?.crossing?.inPeriod ?? 0) + (after?.crossing?.inPeriod ?? 0)).toBe(6100);
    // Inside one period: no mark.
    const data = await loadBillsData(store, { apartmentId: 'a1', periodLabel: '2026-27' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.list.rows.find((r) => r.id === 'b-in')?.crossing).toBeUndefined();
  });

  it('says an item no statement covers is to check', async () => {
    bill('b1', { dueDate: '2027-02-10' });
    expect((await loaded()).rows.map((r) => r.state)).toEqual(['unchecked']);
  });

  it('lists the instalments with their year and position', async () => {
    put('instalment', {
      id: 'i1',
      apartmentId: 'a1',
      kind: 'tari',
      esercizio: '2026',
      rateIndex: 3,
      rateCount: 3,
      dueDate: '2026-11-16',
      rata: 8947,
      quotaProprieta: 0,
      conguaglioPrec: 0,
      coversFrom: '2026-09',
      coversTo: '2026-12',
    });
    const list = await loaded();
    expect(list.rows).toEqual([
      expect.objectContaining({
        itemType: 'instalment',
        category: 'tari',
        instalment: { index: 3, count: 3, esercizio: '2026' },
        amount: 8947,
        state: 'waiting',
      }),
    ]);
  });

  it('gives a TARI instalment the data of its note once its debit is known (R609)', async () => {
    put('apartment', {
      id: 'a2',
      name: 'Appartamento Due',
      locatore: 'Locatore',
      posti: 1,
      annualitaStart: { month: 10, day: 1 },
    });
    const rate = (id: string, apartmentId: string, weight: number) =>
      put('instalment', {
        id,
        apartmentId,
        ...(apartmentId === 'a1' ? {} : { paidFromApartmentId: 'a1' }),
        kind: 'tari',
        esercizio: '2026',
        rateIndex: 3,
        rateCount: 3,
        dueDate: '2026-11-16',
        issueDate: '2026-10-05',
        rata: weight,
        quotaProprieta: 0,
        conguaglioPrec: 0,
        shared: { groupId: 'g1', groupTotal: 16500, weight },
        coversFrom: '2026-09',
        coversTo: '2026-12',
      });
    rate('i1', 'a1', 9003);
    rate('i2', 'a2', 7600);
    // R612: the share of the debit, not the part in the notice (since January).
    expect((await loaded()).rows[0]).toMatchObject({ amount: 8947, state: 'waiting' });
    expect((await loaded()).rows[0]?.tari).toBeUndefined();
    put('transaction', {
      id: 'tx',
      apartmentId: 'a1',
      accountId: 'acc1',
      date: '2026-11-16',
      amount: -16500,
      description: 'PAGOPA TARI',
      statementHash: 'hash-s1',
    });
    for (const [id, amount] of [
      ['i1', 8947],
      ['i2', 7553],
    ] as const) {
      put('match', {
        id: `m-${id}`,
        itemType: 'instalment',
        itemId: id,
        transactionId: 'tx',
        transactionDate: '2026-11-16',
        amount,
        part: 'amount',
        confirmed: true,
        by: 'auto',
      });
    }
    const [row] = (await loaded()).rows;
    // The same amount once paid; the part in the notice is in the note.
    expect(row).toMatchObject({ id: 'i1', amount: 8947, state: 'paid' });
    expect(row?.tari).toMatchObject({
      issueDate: '2026-10-05',
      total: 16500,
      date: '2026-11-16',
      payer: { name: 'Appartamento Uno' },
      parts: [
        { apartmentName: 'Appartamento Uno', inNotice: 9003, share: 8947 },
        { apartmentName: 'Appartamento Due', inNotice: 7600, share: 7553 },
      ],
    });
  });

  it('says so for a folder with no group, an unknown apartment or period, records that do not read', async () => {
    expect(await loadBillsData(store, { apartmentId: 'a9', periodLabel: '2026-27' })).toEqual({
      status: 'missing',
    });
    expect(await loadBillsData(store, { apartmentId: 'a1', periodLabel: '2030-31' })).toEqual({
      status: 'no-period',
    });
    const gone = new TauriStore('/Dropbox/Altrove', new MemoryFs());
    expect(await loadBillsData(gone, { apartmentId: 'a1', periodLabel: '2026-27' })).toEqual({
      status: 'unreachable',
    });
    fs.put(`${ROOT}/_app/dati/bill/bx.json`, '{"id":"bx"}');
    expect(await loadBillsData(store, { apartmentId: 'a1', periodLabel: '2026-27' })).toEqual({
      status: 'unreadable',
    });
  });
});

describe('a lease year cut by a change of contract and of tenants (R550)', () => {
  it('lists its two parts and groups them in their lease year', async () => {
    put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '3+2',
      start: '2026-10',
      end: '2027-03',
      settlement: 'annuale',
      tenancyIds: ['n1'],
    });
    put('contract', {
      id: 'c2',
      apartmentId: 'a1',
      type: '4+4',
      start: '2027-04',
      end: '2031-03',
      settlement: 'annuale',
    });
    bill('b1', { dueDate: '2026-12-10' });
    bill('b2', { periodStart: '2027-04-01', periodEnd: '2027-05-31', dueDate: '2027-06-10' });
    const data = await loadBillsData(store, {
      apartmentId: 'a1',
      periodLabel: 'annualita:2026-27',
    });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.periods.slice(0, 2)).toEqual([
      {
        label: '2026-27, fino a marzo',
        from: '2026-10',
        to: '2027-03',
        settlement: 'annuale',
        split: { of: '2026-27', kind: 'until' },
      },
      {
        label: '2026-27, da aprile',
        from: '2027-04',
        to: '2027-09',
        settlement: 'annuale',
        split: { of: '2026-27', kind: 'from' },
      },
    ]);
    expect(leaseYears(data.periods)[0]).toEqual({
      label: '2026-27',
      from: '2026-10',
      to: '2027-09',
      periods: ['2026-27, fino a marzo', '2026-27, da aprile'],
    });
    expect(data.list).toMatchObject({ label: 'annualita:2026-27', from: '2026-10', to: '2027-09' });
    expect(data.list.rows.map((r) => r.id).sort()).toEqual(['b1', 'b2']);
    const part = await loadBillsData(store, {
      apartmentId: 'a1',
      periodLabel: '2026-27, da aprile',
    });
    if (part.status !== 'loaded') throw new Error(part.status);
    expect(part.list.rows.map((r) => r.id)).toEqual(['b2']);
  });
});

describe('a lease year of quarters, whole (user1, 16 Dec 2026)', () => {
  it('lists every bill of its quarters once, a bill across two as counted, with the figures', async () => {
    put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2026-10',
      end: '2027-09',
      settlement: 'trimestrale',
    });
    bill('b1', { periodStart: '2026-12-01', periodEnd: '2027-01-31', dueDate: '2027-02-10' });
    match('m1', 'b1', 14280, '2026-12-20');
    bill('b2', { amount: 1000, dueDate: '2026-12-01' });
    bill('b3', { periodStart: '2027-02-01', periodEnd: '2027-03-31', amount: 2000 });
    const data = await loadBillsData(store, {
      apartmentId: 'a1',
      periodLabel: 'annualita:2026-27',
    });
    if (data.status !== 'loaded') throw new Error(data.status);
    const { list } = data;
    expect(list).toMatchObject({ label: 'annualita:2026-27', from: '2026-10', to: '2027-09' });
    expect(list.rows.map((r) => [r.id, r.state, r.crossing])).toEqual([
      ['b3', 'unchecked', undefined],
      ['b1', 'paid', undefined],
      ['b2', 'waiting', undefined],
    ]);
    expect([list.total, list.counted, list.waiting]).toEqual([
      { amount: 17280, count: 3 },
      { amount: 14280, count: 1 },
      { amount: 3000, count: 2 },
    ]);
    expect(
      (await loadBillsData(store, { apartmentId: 'a1', periodLabel: 'annualita:2030-31' })).status,
    ).toBe('no-period');
    // A bill added from the year stays in its view; another year's opens its own period.
    const periods = data.periods;
    const months = (from: string, to: string) => ({
      periodStart: `${from}-01` as never,
      periodEnd: `${to}-28` as never,
    });
    expect(billPeriod(periods, months('2027-01', '2027-02'), 'annualita:2026-27')).toBe(
      'annualita:2026-27',
    );
    expect(billPeriod(periods, months('2027-01', '2027-02'), '2026-27, 1° trimestre')).toBe(
      '2026-27, 2° trimestre',
    );
  });

  it('shows an instalment beyond the year as it is, never a cavallo', () => {
    const row = (over: Partial<BillRow>): BillRow => ({
      itemType: 'bill',
      id: 'x',
      category: 'tari',
      from: '2026-09' as never,
      to: '2026-12' as never,
      amount: 100 as never,
      debitDates: [],
      state: 'waiting',
      ...over,
    });
    const quarter = (rows: BillRow[]): BillsList => ({
      label: 'q',
      from: '2026-10' as never,
      to: '2026-12' as never,
      rows,
      total: { amount: 0 as never, count: 0 },
      counted: { amount: 0 as never, count: 0 },
      waiting: { amount: 0 as never, count: 0 },
    });
    const year = { label: '2026-27', from: '2026-10' as never, to: '2027-09' as never };
    const list = leaseYearList(year, [
      quarter([row({ id: 'i', itemType: 'instalment' }), row({ id: 'b', state: 'excluded' })]),
      quarter([row({ id: 'b', crossing: { inPeriod: 50 as never } })]),
    ]);
    expect(list.rows.map((r) => [r.id, r.state, r.crossing])).toEqual([
      ['b', 'waiting', {}],
      ['i', 'waiting', undefined],
    ]);
    expect([list.total.count, list.waiting.count, list.counted.count]).toEqual([2, 2, 0]);
  });
});

describe('billsList', () => {
  const instalment = (id: string, extra: Record<string, unknown> = {}): Instalment =>
    ({
      id,
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      kind: 'condominio',
      esercizio: '2026-27',
      rateIndex: 1,
      rateCount: 3,
      dueDate: '2026-10-10',
      rata: 30000,
      quotaProprieta: 0,
      conguaglioPrec: 6200,
      coversFrom: '2026-10',
      coversTo: '2027-01',
      ...extra,
    }) as Instalment;
  const input = {
    apartment: { id: 'a1' },
    period: { label: '2026-27', from: '2026-10', to: '2027-09' },
    bills: [],
    instalments: [
      instalment('i1'),
      instalment('i2', { straordinaria: true, rata: 200000, conguaglioPrec: 0 }),
    ],
    matches: [
      {
        id: 'm1',
        itemType: 'instalment',
        itemId: 'i1',
        transactionId: 'tx1',
        transactionDate: '2026-10-09',
        amount: 30000,
        part: 'amount',
        confirmed: true,
        by: 'manual',
      } as BillMatch,
    ],
    tenancies: [],
    payments: [],
  } as unknown as ConguaglioInput;
  const result = (pending: ConguaglioResult['pending']) =>
    ({ tenants: [], unassigned: 0, pending, warnings: [] }) as unknown as ConguaglioResult;

  it('keeps an extraordinary instalment out of the amounts, even with a recovery waiting', () => {
    const list = billsList(
      input,
      result([
        { itemType: 'instalment', itemId: 'i1', reason: 'importo diverso' },
        { itemType: 'instalment', itemId: 'i2', reason: RECOVERY_WAITING },
      ]),
    );
    expect(list.rows.map((r) => [r.id, r.state])).toEqual([
      ['i1', 'different'],
      ['i2', 'excluded'],
    ]);
    // Debited with another amount: the date of the debit, not «Scade il».
    expect(list.rows[0]?.debitDates).toEqual(['2026-10-09']);
    expect(list.total).toEqual({ amount: 36200, count: 1 });
    expect(list.waiting).toEqual({ amount: 36200, count: 1 });
  });

  it('says to check a reason of the core it does not know, and to verify an unverified item', () => {
    const list = billsList(
      input,
      result([
        {
          itemType: 'instalment',
          itemId: 'i1',
          reason: 'parte della proprietà maggiore della rata',
        },
        { itemType: 'instalment', itemId: 'i2', reason: UNVERIFIED },
      ]),
    );
    expect(list.rows.map((r) => r.state)).toEqual(['check', 'unchecked']);
  });
});
