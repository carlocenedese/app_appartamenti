import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderTaxes } from '../src/taxes';
import type { TaxesState } from '../src/taxes';
import { createWorkspace, isoDate } from '@bollette/core';
import type { Cents, TaxpayerTable } from '@bollette/core';
import { recentOperations, undoAutomatic } from '../src/notifications';
import {
  assignTaxParts,
  confirmDifference,
  copyEstimates,
  exportTaxes,
  loadTaxes,
  previewReassign,
  reassignF24Debit,
  saveEstimates,
  taxActions,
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
    expect(view?.totals).toEqual({
      estimate: { amount: 180000, missing: 1 },
      paid: { amount: 100208, missing: 0 },
      expected: { amount: 86700, missing: 1 },
      difference: { amount: 6908, missing: 1 },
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

  it('names the apartment of each «Tasse» debit of the core (plan 84)', () => {
    const debit = {
      transactionId: 't-1',
      date: '2026-06-16',
      amount: 30000,
      apartmentId: 'a2',
      description: 'BANCA t-1',
      imu: false,
      f24: false,
      parts: [],
      shares: [],
      stale: false,
      gone: false,
    };
    const [view] = taxesView({
      apartments: APARTMENTS,
      year: '2026',
      estimates: [],
      tables: [{ ...table({}), debits: [debit] as never }],
    });
    expect(view?.debits).toEqual([{ ...debit, apartment: 'Appartamento Due' }]);
  });

  it('offers the year of today and every year with data, newest first, each once', () => {
    expect(taxYears('2026', ['2025', '2027', '2026', '2025'])).toEqual(['2027', '2026', '2025']);
    expect(taxYears('2026', [])).toEqual(['2026']);
  });
});

describe('taxesView: the source of the estimate (#52)', () => {
  const row = (voce: string, estimate?: number) =>
    ({
      voce,
      state: 'in-linea',
      reasons: [],
      ...(estimate === undefined ? {} : { estimate }),
    }) as never;
  const est = (apartmentId: string, voce: string) =>
    ({ apartmentId, year: '2026', voce, amount: 100 }) as never;
  const sourceOf = (voce: string, sources?: ReadonlyMap<string, 'typed' | 'copied'>) =>
    taxesView({
      apartments: APARTMENTS,
      year: '2026',
      estimates: [est('a1', 'imu'), est('a2', 'imu'), est('a1', 'tari'), est('a2', 'tari')],
      tables: [table({ rows: [row('imu', 200), row('tari', 200), row('cedolare')] })],
      ...(sources === undefined ? {} : { sources }),
    })[0]?.rows.find((r) => r.voce === voce)?.source;

  it('is typed, copied or mixed, and absent without estimate or without source', () => {
    const sources = new Map([
      ['tax-a1-2026-imu', 'copied'],
      ['tax-a2-2026-imu', 'copied'],
      ['tax-a1-2026-tari', 'copied'],
      ['tax-a2-2026-tari', 'typed'],
    ] as const);
    expect(sourceOf('imu', sources)).toBe('copied');
    expect(sourceOf('tari', sources)).toBe('mixed');
    expect(
      sourceOf(
        'imu',
        new Map([
          ['tax-a1-2026-imu', 'typed'],
          ['tax-a2-2026-imu', 'typed'],
        ]),
      ),
    ).toBe('typed');
    expect(sourceOf('cedolare', sources)).toBeUndefined();
    expect(sourceOf('imu')).toBeUndefined();
    expect(sourceOf('imu', new Map([['tax-a1-2026-imu', 'typed']]))).toBeUndefined();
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

  it('saves the estimate of each apartment given, zero too, and Cronologia takes it back', async () => {
    expect(
      await saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, amount: 0 as never }],
      }),
    ).toEqual({
      ok: true,
      text: 'Stima salvata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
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

  it('says where the estimate comes from, from the journal (#52)', async () => {
    estimate('a1', '2025', 'tari', 9000);
    estimate('a1', '2026', 'imu', 5000);
    const sourceOf = async (voce: string, year?: string) => {
      const data = await loadTaxes(store, {
        today: TODAY,
        ...(year === undefined ? {} : { year }),
      });
      if (data.status !== 'loaded') throw new Error(data.status);
      return data.tables[0]?.rows.find((r) => r.voce === voce)?.source;
    };
    // Files put by hand have no operation: no source.
    expect(await sourceOf('imu')).toBeUndefined();
    await saveEstimates(io(), {
      year: '2026',
      voce: 'imu',
      changes: [{ ...A1, amount: 6000 as never }],
    });
    expect(await sourceOf('imu')).toBe('typed');
    await copyEstimates(io(), {
      year: '2027',
      apartments: [{ id: 'a1', name: 'Appartamento Uno' }],
    });
    expect(await sourceOf('imu', '2027')).toBe('copied');
  });

  it('an unreadable journal file gives no label and the page still loads (#52)', async () => {
    estimate('a1', '2026', 'imu', 5000);
    await saveEstimates(io(), {
      year: '2026',
      voce: 'imu',
      changes: [{ ...A1, amount: 6000 as never }],
    });
    fs.put(`${ROOT}/_app/journal/rotto.json`, '{ not json');
    const data = await loadTaxes(store, { today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.tables[0]?.rows.find((r) => r.voce === 'imu')?.source).toBeUndefined();
  });

  it('takes an estimate away, once, and Cronologia brings it back (plan 63)', async () => {
    const write = (amount?: number) =>
      saveEstimates(io(), {
        year: '2026',
        voce: 'tari',
        changes: [{ ...A1, ...(amount === undefined ? {} : { amount: amount as never }) }],
      });
    await write(12000);
    expect(await write()).toEqual({
      ok: true,
      text: 'Stima tolta. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect((await tari(0))?.estimates).toEqual({});
    expect(await write()).toEqual({ ok: false, text: 'Nessuna stima cambiata.' });
    // One operation of the estimates (plan 84): its own words in Cronologia.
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
    ).toEqual({
      ok: true,
      text: 'Stime cambiate: 2. Si annullano insieme da Cronologia.',
      undo: [expect.any(String)],
    });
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
      text: 'Copiate le stime del 2025 per Appartamento Uno: controllale. Si annullano da Cronologia. Nel 2025 non c’erano stime per Appartamento Tre.',
      undo: [expect.any(String)],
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
    // An estimate typed since on one of them: nothing is copied, the apartment is named to ask.
    estimate('a3', '2026', 'registro', 100);
    expect(await copyEstimates(io(), { year: '2026', apartments: flats })).toEqual({
      ok: false,
      text: 'Appartamento Tre ha già delle stime nel 2026: non è stato copiato nulla.',
      replaces: ['Appartamento Tre'],
    });
    expect((await tari(0))?.estimates).toEqual({});
    // Asked again with a «yes» (R518, answer 23): copied; the estimate with no copy stays.
    await saveEstimates(io(), {
      year: '2026',
      voce: 'tari',
      changes: [{ ...A1, amount: 7000 as never }],
    });
    expect(await copyEstimates(io(), { year: '2026', apartments: flats, replace: true })).toEqual({
      ok: true,
      text: 'Copiate le stime del 2025 per Appartamento Uno: controllale. Si annullano da Cronologia. Nel 2025 non c’erano stime per Appartamento Tre.',
      undo: [expect.any(String)],
    });
    expect((await tari(0))?.estimates).toEqual({ a1: 9000 });
    const [copied] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, copied?.id ?? '', io())).toBe('undone-estimate');
    expect((await tari(0))?.estimates).toEqual({ a1: 7000 });
  });

  it('«Copia e sostituisci» on the page, with the actions of the app, replaces (review C1, M11)', async () => {
    estimate('a1', '2025', 'tari', 9000);
    await saveEstimates(io(), {
      year: '2026',
      voce: 'tari',
      changes: [{ ...A1, amount: 7000 as never }],
    });
    const page = await loadTaxes(store, { today: TODAY, year: '2026' });
    if (page.status !== 'loaded') throw new Error(page.status);
    const toast = vi.fn();
    const reload = vi.fn();
    const outlet = document.createElement('main');
    document.body.replaceChildren(outlet);
    renderTaxes(outlet, {
      kind: 'ready',
      year: page.year,
      thisYear: page.thisYear,
      years: page.years,
      tables: page.tables,
      actions: {
        ...taxActions(io(), '2026'),
        assign: vi.fn(),
        unassign: vi.fn(),
        exportFile: vi.fn(),
        toast,
        reload,
      },
      onYear: vi.fn(),
      onTaxpayer: vi.fn(),
    } as TaxesState);
    const click = (label: string) =>
      [...outlet.querySelectorAll('button')].find((b) => b.textContent === label)?.click();
    click('Copia le stime del 2025');
    await vi.waitFor(() => expect(outlet.querySelector('[role=dialog]')).not.toBeNull());
    click('Copia e sostituisci');
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
    expect((await tari(0))?.estimates).toEqual({ a1: 9000 });
    const [copied] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(toast).toHaveBeenCalledWith(expect.stringMatching(/^Copiate le stime del 2025/), [
      copied?.id,
    ]);
  });

  it('names the apartments the core copied, not those the page showed (M4)', async () => {
    put('apartment', {
      id: 'a3',
      name: 'Appartamento Tre',
      locatore: 'Elena',
      posti: 3,
      annualitaStart: { month: 10, day: 1 },
    });
    estimate('a1', '2025', 'tari', 9000);
    estimate('a3', '2025', 'tari', 3000);
    // A page drawn before Appartamento Tre was Elena's.
    expect(
      await copyEstimates(io(), {
        year: '2026',
        apartments: [{ id: 'a1', name: 'Appartamento Uno' }],
      }),
    ).toEqual({
      ok: true,
      text: 'Copiate le stime del 2025 per Appartamento Uno e Appartamento Tre: controllale. Si annullano da Cronologia.',
      undo: [expect.any(String)],
    });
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
      text: 'Differenza confermata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect((await tari(0))?.state).toBe('confermata');
    // «Cambia la nota» (plan 84, #55): the same write, its own words; the row reads the new note.
    const change = { ...input, note: 'Commissione della banca.', change: true };
    expect(await confirmDifference(io(), change)).toEqual({
      ok: true,
      text: 'Nota cambiata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await tari(0)).toMatchObject({ state: 'confermata', note: 'Commissione della banca.' });
    expect(await confirmDifference(io(), change)).toEqual({
      ok: true,
      text: 'La nota è già questa.',
    });
    // M1: with the figures changed since the page was drawn, nothing is confirmed by a note.
    estimate('a1', '2026', 'tari', 10500);
    expect(await confirmDifference(io(), { ...change, note: 'Altra nota.' })).toEqual({
      ok: true,
      text: 'Questa differenza è cambiata: la pagina è aggiornata.',
    });
    expect((await tari(0))?.state).toBe('discrepanza');
    estimate('a1', '2026', 'tari', 10000);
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

  describe('reassigning a confirmed F24 (#63, R540)', () => {
    const names = new Map([
      ['a1', 'Appartamento Uno'],
      ['a2', 'Appartamento Due'],
    ]);
    beforeEach(() => {
      put('account', {
        id: 'acc-a1',
        apartmentId: 'a1',
        label: 'Conto',
        bankProfileId: 'bp',
        iban: 'GB82WEST12345698765432',
      });
      put('transaction', {
        id: 't-f24',
        apartmentId: 'a1',
        accountId: 'acc-a1',
        date: '2026-06-16',
        amount: -60000,
        description: 'DELEGA F24',
        statementHash: 's',
      });
      put('movementClass', {
        id: 'mc-t-f24',
        transactionId: 't-f24',
        kind: 'tasse',
        apartmentId: 'a1',
        f24: true,
      });
    });
    const ask = { transactionId: 't-f24', apartmentId: 'a2', names };

    it('says what changes before, writes it once, and Cronologia takes it back', async () => {
      expect(await previewReassign(io(), ask)).toEqual({
        ok: true,
        lines: [
          'Saldo tra conti: Appartamento Due deve € 600,00 ad Appartamento Uno (prima € 0,00).',
          'L’F24 passa nelle tasse di Appartamento Due.',
        ],
      });
      expect((await recentOperations(store)).filter((o) => o.undoable)).toEqual([]);
      const done = await reassignF24Debit(io(), ask);
      expect(done).toEqual({
        ok: true,
        text: 'F24 passato ad Appartamento Due. Si annulla da Cronologia.',
        undo: [expect.any(String)],
      });
      // Back to the payer: the debt goes, and the rate may take it.
      expect(await previewReassign(io(), { ...ask, apartmentId: 'a1' })).toEqual({
        ok: true,
        lines: [
          'Saldo tra conti: Appartamento Uno e Appartamento Due sono pari (prima Appartamento Due deve € 600,00 ad Appartamento Uno).',
          'L’F24 passa nelle tasse di Appartamento Uno.',
          'Potrà essere assegnato a una rata dell’IMU in «Scadenze e pagamenti».',
        ],
      });
      const [op] = (await recentOperations(store)).filter((o) => o.undoable);
      expect(await undoAutomatic(store, op?.id ?? '', io())).toBe('undone-change');
      expect(await previewReassign(io(), ask)).toMatchObject({ ok: true });
    });

    it('has a sentence for each refusal and for the same apartment', async () => {
      expect(await previewReassign(io(), { ...ask, apartmentId: 'a1' })).toEqual({
        ok: true,
        lines: [],
      });
      expect(await reassignF24Debit(io(), { ...ask, apartmentId: 'a1' })).toEqual({
        ok: true,
        text: 'Questo F24 è già di Appartamento Uno.',
      });
      expect(await previewReassign(io(), { ...ask, transactionId: 'nope' })).toEqual({
        ok: false,
        text: 'Questa uscita non è più un F24 confermato: la pagina è aggiornata.',
      });
      put('movementClass', {
        id: 'mc-t-f24',
        rev: 2,
        transactionId: 't-f24',
        kind: 'tasse',
        apartmentId: 'a1',
        f24: true,
        imu: { f24Group: 'g', year: '2026', rateIndex: 1 },
      });
      expect(await reassignF24Debit(io(), ask)).toEqual({
        ok: false,
        text: 'Questo F24 è su una rata dell’IMU: toglilo prima dalla rata (Cronologia).',
      });
    });

    it('says why a recovery from tenants holds the F24', async () => {
      put('tenantRecovery', {
        id: 'rec-1',
        apartmentId: 'a1',
        transactionId: 't-f24',
        amount: 60000,
        shares: [{ tenantId: 't-1', amount: 60000 }],
        status: 'da-recuperare',
      });
      expect(await reassignF24Debit(io(), ask)).toEqual({
        ok: false,
        text: 'Questo F24 è nel recupero dagli inquilini: annulla prima il recupero.',
      });
    });
  });
});
