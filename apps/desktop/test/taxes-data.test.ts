import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace, isoDate } from '@bollette/core';
import type { Cents, TaxpayerTable } from '@bollette/core';
import { recentOperations, undoAutomatic } from '../src/notifications';
import {
  assignTaxParts,
  confirmDifference,
  copyEstimates,
  exportTaxes,
  loadTaxes,
  saveEstimates,
  taxDebits,
  taxYears,
  taxesView,
} from '../src/taxes-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const APARTMENTS = [
  { id: 'a1', name: 'Appartamento Uno' },
  { id: 'a2', name: 'Appartamento Due' },
  { id: 'a3', name: 'Appartamento Tre' },
];
const table = (over: Partial<TaxpayerTable>): TaxpayerTable =>
  ({ taxpayer: 'Elena', apartmentIds: ['a1', 'a2'], rows: [], ...over }) as TaxpayerTable;

describe('taxDebits (plan 53)', () => {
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
    taxDebits(
      { classes: [], transactions: [], taxPayments: [], payables: [], ...movements } as never,
      APARTMENTS.slice(0, 2),
      year,
    );

  it('lists the debits the core calls unassigned, and no other movement', () => {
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
      // Marked paid with its movement: the payable says what it is.
      payables: [
        {
          id: 'p1',
          apartmentId: 'a1',
          kind: 'cedolare',
          dueDate: '2026-06-30',
          taxYear: 2026,
          paid: { date: '2026-06-16', transactionId: 't-paid' },
        },
        // A payable of another taxpayer says nothing about this one's debit.
        {
          id: 'p2',
          apartmentId: 'a3',
          kind: 'cedolare',
          dueDate: '2026-06-30',
          taxYear: 2026,
          paid: { date: '2026-06-15', transactionId: 't-paid-elsewhere' },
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
        apartment: 'Appartamento Uno',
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
        apartment: 'Appartamento Due',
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
      ],
      classes: [
        cls('t-split'),
        cls('t-late'),
        cls('t-wrong'),
        cls('t-imu', imu),
        cls('t-imu-whole', imu),
        cls('t-unclassed', { kind: 'spesa' }),
      ],
      taxPayments: [
        parts('t-split', ['cedolare', '2026', 20000], ['registro', '2026', 10000]),
        parts('t-late', ['cedolare', '2026', 20000]),
        parts('t-wrong', ['registro', '2026', 9000]),
        parts('t-imu-whole', ['cedolare', '2026', 500]),
        parts('t-unclassed', ['cedolare', '2026', 700]),
        { ...parts('t-imu', ['cedolare', '2026', 1]), deleted: true },
      ],
    };
    expect(
      debits(movements).map((d) => [d.transactionId, d.parts.length, d.imu, d.stale, d.gone]),
    ).toEqual([
      // Paid in January 2027 for 2026: a part of the year.
      ['t-late', 1, false, false, false],
      // On an IMU rate the parts must leave something to it.
      ['t-imu-whole', 1, true, true, false],
      // An F24 on a rate with no live parts: it may be split.
      ['t-imu', 0, true, false, false],
      ['t-split', 2, false, false, false],
      // The parts no longer make the debit.
      ['t-wrong', 1, false, true, false],
      // No longer «Tasse»: the parts are stale and nothing can be written.
      ['t-unclassed', 1, false, true, true],
    ]);
    // By its day too, in the year it left the account.
    expect(debits(movements, '2027').map((d) => d.transactionId)).toEqual(['t-late']);
    expect(debits(movements, '2025')).toEqual([]);
  });
});

describe('taxesView', () => {
  it('keeps the voci, the states and the amounts of the core, and names the apartments', () => {
    const [view] = taxesView({
      apartments: APARTMENTS,
      year: '2026',
      // Of the taxpayer, the year and the voce only.
      estimates: [
        { apartmentId: 'a1', year: '2026', voce: 'imu', amount: 100000 },
        { apartmentId: 'a2', year: '2026', voce: 'imu', amount: 60000 },
        { apartmentId: 'a1', year: '2025', voce: 'imu', amount: 1 },
        { apartmentId: 'a3', year: '2026', voce: 'imu', amount: 2 },
      ] as never,
      tables: [
        table({
          rows: [
            {
              voce: 'cedolare',
              state: 'da-verificare',
              reasons: ['missing-estimate', 'no-expected-source'],
              paid: 0,
              cedolareProposals: [
                { apartmentId: 'a1', amount: 216000 },
                { apartmentId: 'a2', amount: 144000 },
              ],
            },
            {
              voce: 'imu',
              state: 'discrepanza',
              reasons: [],
              estimate: 160000,
              paid: 80000,
              expected: 86700,
              difference: 6700,
              annualDifference: -300,
              discrepancyCauses: ['estimate', 'annual-total'],
            },
            {
              voce: 'tari',
              state: 'confermata',
              reasons: [],
              estimate: 20000,
              paid: 20208,
              expected: 0,
              difference: 208,
              discrepancyCauses: ['estimate'],
              confirmationId: 'taxc-a1-2026-tari',
              confirmationNote: 'Arrotondamento',
            },
          ] as never,
        }),
      ],
    });
    expect([view?.taxpayer, view?.apartments, view?.noEstimates]).toEqual([
      'Elena',
      // By name, as the Home lists them.
      [
        { id: 'a2', name: 'Appartamento Due' },
        { id: 'a1', name: 'Appartamento Uno' },
      ],
      false,
    ]);
    expect(view?.rows).toEqual([
      {
        voce: 'cedolare',
        state: 'da-verificare',
        reasons: ['missing-estimate', 'no-expected-source'],
        paid: 0,
        // The suggestion of the contracts, with the name of each apartment: never an estimate.
        // By name, as the line of the apartments above the table.
        proposals: [
          { apartmentId: 'a2', apartment: 'Appartamento Due', amount: 144000 },
          { apartmentId: 'a1', apartment: 'Appartamento Uno', amount: 216000 },
        ],
        estimates: {},
      },
      {
        voce: 'imu',
        state: 'discrepanza',
        reasons: [],
        estimate: 160000,
        paid: 80000,
        expected: 86700,
        difference: 6700,
        annualDifference: -300,
        causes: ['estimate', 'annual-total'],
        proposals: [],
        // What the panel of the voce starts from: one for each apartment.
        estimates: { a1: 100000, a2: 60000 },
      },
      {
        voce: 'tari',
        state: 'confermata',
        reasons: [],
        estimate: 20000,
        paid: 20208,
        expected: 0,
        difference: 208,
        causes: ['estimate'],
        note: 'Arrotondamento',
        proposals: [],
        estimates: {},
      },
    ]);
  });

  it('marks the taxpayer the start-of-year warning of the core is about', () => {
    const views = taxesView({
      apartments: APARTMENTS,
      year: '2026',
      estimates: [],
      tables: [
        table({}),
        {
          ...table({ taxpayer: 'Paolo', apartmentIds: ['a3'] }),
          startOfYear: { year: '2026', canCopy: true },
        },
      ],
    });
    // «Si può copiare» is the core's word, with its warning.
    expect(views.map((v) => [v.taxpayer, v.noEstimates, v.canCopy])).toEqual([
      ['Elena', false, false],
      ['Paolo', true, true],
    ]);
  });

  it('offers the year of today and every year with data, newest first, each once', () => {
    expect(taxYears('2026', ['2025', '2027', '2026', '2025'])).toEqual(['2027', '2026', '2025']);
    expect(taxYears('2026', [])).toEqual(['2026']);
  });
});

describe('loadTaxes', () => {
  const ROOT = '/Dropbox/Gruppo';
  const TODAY = isoDate('2026-11-24');
  let fs: MemoryFs;
  let store: TauriStore;
  const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
    fs.put(
      `${ROOT}/_app/dati/${kind}/${value.id}.json`,
      JSON.stringify({ v: 1, rev: 1, ...value }),
    );
  const estimate = (apartmentId: string, year: string, voce: string, amount: number) =>
    put('taxEstimate', {
      id: `tax-${apartmentId}-${year}-${voce}`,
      apartmentId,
      year,
      voce,
      amount,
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
    for (const [id, name, locatore] of [
      ['a1', 'Appartamento Uno', 'Elena'],
      ['a2', 'Appartamento Due', 'Paolo'],
    ] as const) {
      put('apartment', { id, name, locatore, posti: 3, annualitaStart: { month: 10, day: 1 } });
    }
  });

  it('reads a table for each taxpayer, on the year of today when none is asked', async () => {
    estimate('a1', '2026', 'tari', 10000);
    estimate('a1', '2025', 'tari', 9000);
    const data = await loadTaxes(store, { today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect([data.year, data.thisYear, data.years]).toEqual(['2026', '2026', ['2026', '2025']]);
    expect(data.tables.map((t) => [t.taxpayer, t.apartments, t.noEstimates])).toEqual([
      ['Elena', [{ id: 'a1', name: 'Appartamento Uno' }], false],
      // No estimate at all this year: the warning of the core.
      ['Paolo', [{ id: 'a2', name: 'Appartamento Due' }], true],
    ]);
    const tari = data.tables[0]?.rows.find((r) => r.voce === 'tari');
    // Nothing paid and nothing expected against an estimate of 100 euro.
    expect([tari?.state, tari?.estimate, tari?.difference]).toEqual(['discrepanza', 10000, -10000]);
    expect(data.tables[1]?.rows.find((r) => r.voce === 'tari')).toMatchObject({
      state: 'da-verificare',
      reasons: ['missing-estimate'],
    });
  });

  it('reads another year when asked, and keeps it among the years to choose from', async () => {
    estimate('a1', '2025', 'tari', 9000);
    const data = await loadTaxes(store, { today: TODAY, year: '2025' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect([data.year, data.thisYear, data.years]).toEqual(['2025', '2026', ['2026', '2025']]);
    expect(data.tables[0]?.rows.find((r) => r.voce === 'tari')?.estimate).toBe(9000);
    const far = await loadTaxes(store, { today: TODAY, year: '2024' });
    expect(far.status === 'loaded' && far.years).toEqual(['2026', '2025', '2024']);
  });

  // --- The writes (plan 50), on the core itself ---------------------------------------------------
  let n = 100;
  const io = () => ({
    store,
    profileId: 'u-1',
    clock: () => '2026-11-24T10:00:00.000Z',
    newId: () => `op-${String(n++)}`,
  });
  const tari = async (taxpayer: number, year?: string) => {
    const data = await loadTaxes(store, { today: TODAY, ...(year === undefined ? {} : { year }) });
    if (data.status !== 'loaded') throw new Error(data.status);
    return data.tables[taxpayer]?.rows.find((r) => r.voce === 'tari');
  };
  const A1 = { apartmentId: 'a1', apartment: 'Appartamento Uno' };

  it('saves the estimate of each apartment given, zero too, and Notifiche takes it back', async () => {
    expect(
      await saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, amount: 0 as never }],
      }),
    ).toEqual({ ok: true, text: 'Stima salvata. Si annulla da Notifiche.' });
    // Zero is an estimate: the voce is compared.
    expect([(await tari(0))?.estimate, (await tari(0))?.estimates]).toEqual([0, { a1: 0 }]);
    expect(
      await saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, amount: 12000 as never }],
      }),
    ).toMatchObject({ ok: true });
    expect((await tari(0))?.estimates).toEqual({ a1: 12000 });
    // The same amount again, or nothing to write: said, not written.
    expect(
      await saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, amount: 12000 as never }],
      }),
    ).toEqual({ ok: false, text: 'Nessuna stima cambiata.' });
    expect(await saveEstimates(io(), { year: '2026', voce: 'tari', changes: [] })).toEqual({
      ok: false,
      text: 'Nessuna stima cambiata.',
    });
    // «Annulla», newest first: the first write waits for the change made after it.
    const ops = (await recentOperations(store)).filter((o) => o.undoable);
    expect(ops).toHaveLength(2);
    expect(await undoAutomatic(store, ops[1]?.id ?? '', io())).toBe('refused-tax');
    expect(await undoAutomatic(store, ops[0]?.id ?? '', io())).toBe('undone-estimate');
    expect((await tari(0))?.estimates).toEqual({ a1: 0 });
    expect(await undoAutomatic(store, ops[1]?.id ?? '', io())).toBe('undone-estimate');
    expect((await tari(0))?.estimates).toEqual({});
  });

  it('takes an estimate away, once, and Notifiche brings it back (plan 63)', async () => {
    const write = (amount?: number) =>
      saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, ...(amount === undefined ? {} : { amount: amount as never }) }],
      });
    await write(12000);
    expect(await write()).toEqual({ ok: true, text: 'Stima tolta. Si annulla da Notifiche.' });
    expect((await tari(0))?.estimates).toEqual({});
    expect(await write()).toEqual({ ok: false, text: 'Nessuna stima cambiata.' });
    // One operation of the estimates (plan 84): its own words in Notifiche.
    const [last] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, last?.id ?? '', io())).toBe('undone-estimate');
    expect((await tari(0))?.estimates).toEqual({ a1: 12000 });
  });

  it('writes several estimates in one operation, or none when the core refuses one (plan 84)', async () => {
    put('apartment', {
      id: 'a3',
      name: 'Appartamento Tre',
      locatore: 'Elena',
      posti: 3,
      annualitaStart: { month: 10, day: 1 },
    });
    const A3 = { apartmentId: 'a3', apartment: 'Appartamento Tre' };
    const ghost = { apartmentId: 'a9', apartment: 'Appartamento Nove', amount: 5000 as never };
    // A refused one: nothing written, not even the good one before it.
    expect(
      await saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, amount: 7000 as never }, ghost],
      }),
    ).toEqual({ ok: false, text: 'Un appartamento non c’è più: ricarica la pagina.' });
    expect((await tari(0))?.estimates).toEqual({});
    expect(
      await saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [
          { ...A1, amount: 7000 as never },
          { ...A3, amount: 3000 as never },
        ],
      }),
    ).toEqual({ ok: true, text: 'Stime cambiate: 2. Si annullano insieme da Notifiche.' });
    expect((await tari(0))?.estimates).toEqual({ a1: 7000, a3: 3000 });
    const ops = (await recentOperations(store)).filter((o) => o.undoable);
    expect(ops).toHaveLength(1);
    expect(await undoAutomatic(store, ops[0]?.id ?? '', io())).toBe('undone-estimate');
    expect((await tari(0))?.estimates).toEqual({});
  });

  it('copies the year before for the apartments of the taxpayer, in one operation, never over an estimate', async () => {
    put('apartment', {
      id: 'a3',
      name: 'Appartamento Tre',
      locatore: 'Elena',
      posti: 3,
      annualitaStart: { month: 10, day: 1 },
    });
    const flats = [
      { id: 'a1', name: 'Appartamento Uno' },
      { id: 'a3', name: 'Appartamento Tre' },
    ];
    expect(await copyEstimates(io(), { year: '2026', apartments: flats })).toEqual({
      ok: false,
      text: 'Nel 2025 non ci sono stime da copiare.',
    });
    estimate('a1', '2025', 'tari', 9000);
    estimate('a1', '2025', 'imu', 50000);
    // Of the other taxpayer: never copied from here.
    estimate('a2', '2025', 'tari', 4000);
    expect(await copyEstimates(io(), { year: '2026', apartments: flats })).toEqual({
      ok: true,
      text: 'Copiate le stime del 2025 per Appartamento Uno: controllale. Si annullano da Notifiche. Nel 2025 non c’erano stime per Appartamento Tre.',
    });
    expect((await tari(0))?.estimates).toEqual({ a1: 9000 });
    expect((await tari(1))?.estimates).toEqual({});
    // Asked again (an old page): nothing written, said, and the page is read again.
    expect(await copyEstimates(io(), { year: '2026', apartments: flats })).toEqual({
      ok: true,
      text: 'Le stime del 2025 erano già copiate: la pagina è aggiornata.',
    });
    // One operation; it waits for a change made since on a copied estimate.
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    await saveEstimates(io(), {
      year: '2026',
      voce: 'tari',
      changes: [{ ...A1, amount: 9500 as never }],
    });
    expect(await undoAutomatic(store, op?.id ?? '', io())).toBe('refused-tax');
    const [change] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, change?.id ?? '', io())).toBe('undone-estimate');
    // One «Annulla» takes both copied estimates back.
    expect(await undoAutomatic(store, op?.id ?? '', io())).toBe('undone-estimate');
    expect((await tari(0))?.estimates).toEqual({});
    // An estimate typed since on one of them: nothing is copied, and the page is read again.
    estimate('a3', '2026', 'registro', 100);
    expect(await copyEstimates(io(), { year: '2026', apartments: flats })).toEqual({
      ok: true,
      text: 'C’è già una stima nel 2026: non si copia nulla, per non sovrascrivere. La pagina è aggiornata.',
    });
    expect((await tari(0))?.estimates).toEqual({});
  });

  it('confirms a discrepancy with a note; a row that is no longer one is said and read again', async () => {
    estimate('a1', '2026', 'tari', 10000);
    expect((await tari(0))?.state).toBe('discrepanza');
    const input = {
      apartmentId: 'a1',
      year: '2026',
      voce: 'tari' as const,
      note: 'Avviso atteso.',
    };
    expect(await confirmDifference(io(), input)).toEqual({
      ok: true,
      text: 'Differenza confermata. Si annulla da Notifiche.',
    });
    expect((await tari(0))?.state).toBe('confermata');
    // «Cambia la nota» (plan 84, #55): the same write, its own words; the row reads the new note.
    const change = { ...input, note: 'Commissione della banca.', change: true };
    expect(await confirmDifference(io(), change)).toEqual({
      ok: true,
      text: 'Nota cambiata. Si annulla da Notifiche.',
    });
    expect(await tari(0)).toMatchObject({ state: 'confermata', note: 'Commissione della banca.' });
    expect(await confirmDifference(io(), change)).toEqual({
      ok: true,
      text: 'La nota è già questa.',
    });
    const [noteOp] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, noteOp?.id ?? '', io())).toBe('undone-confirmation');
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, op?.id ?? '', io())).toBe('undone-confirmation');
    expect((await tari(0))?.state).toBe('discrepanza');
    // The other taxpayer has no estimate: nothing to confirm there.
    expect(await confirmDifference(io(), { ...input, apartmentId: 'a2' })).toEqual({
      ok: true,
      text: 'Questa voce non è più una discrepanza: la pagina è aggiornata.',
    });
  });

  it('writes the file for the commercialista once, and says when it is there already', async () => {
    const first = await exportTaxes(io(), { year: '2026', today: TODAY });
    expect(first.ok).toBe(true);
    expect(first.text).toMatch(
      /^File per il commercialista salvato in Riservato_proprietari\/.+2026.*\.xlsx\.$/,
    );
    expect(await exportTaxes(io(), { year: '2026', today: TODAY })).toEqual({
      ok: false,
      text: 'Il file del 2026 c’è già: spostalo o rinominalo per farne uno nuovo.',
    });
    // In the journal once (the refused one wrote nothing), and not to undo.
    const exported = (await recentOperations(store)).filter((o) =>
      o.summary.startsWith('Esportato'),
    );
    expect(exported).toMatchObject([
      { summary: 'Esportato il file per il commercialista del 2026.', undoable: false },
    ]);
  });

  it('says when the folder is not there, cannot be read or must be checked', async () => {
    const empty = new MemoryFs();
    empty.dirs.add('/Altrove');
    expect(await loadTaxes(new TauriStore('/Altrove', empty), { today: TODAY })).toEqual({
      status: 'unreachable',
    });
    fs.put(`${ROOT}/_app/dati/taxEstimate/tax-rotta.json`, '{ not json');
    expect(await loadTaxes(store, { today: TODAY })).toEqual({ status: 'unreadable' });
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await loadTaxes(store, { today: TODAY })).toEqual({ status: 'inconsistent' });
    // Nothing is written on a folder to check (plan 53).
    expect(
      await assignTaxParts(io(), {
        transactionId: 't-1',
        parts: [{ voce: 'cedolare', year: '2026', amount: 100 as Cents }],
        amount: 100 as Cents,
        imu: false,
      }),
    ).toEqual({ ok: false, text: 'La cartella va controllata: per ora non si può scrivere.' });
  });
});
