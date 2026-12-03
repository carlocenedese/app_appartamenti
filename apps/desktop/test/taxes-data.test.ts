import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace, isoDate } from '@bollette/core';
import type { TaxYearWarning, TaxpayerTable } from '@bollette/core';
import { loadTaxes, taxYears, taxesView } from '../src/taxes-data';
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
      warnings: [],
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
            },
            {
              voce: 'tari',
              state: 'confermata',
              reasons: [],
              estimate: 20000,
              paid: 20208,
              expected: 0,
              difference: 208,
              confirmationId: 'taxc-a1-2026-tari',
            },
          ] as never,
        }),
      ],
    });
    expect([view?.taxpayer, view?.apartments, view?.noEstimates]).toEqual([
      'Elena',
      // By name, as the Home lists them.
      ['Appartamento Due', 'Appartamento Uno'],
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
          { apartment: 'Appartamento Due', amount: 144000 },
          { apartment: 'Appartamento Uno', amount: 216000 },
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
        proposals: [],
      },
      {
        voce: 'tari',
        state: 'confermata',
        reasons: [],
        estimate: 20000,
        paid: 20208,
        expected: 0,
        difference: 208,
        proposals: [],
      },
    ]);
  });

  it('marks the taxpayer the start-of-year warning of the core is about', () => {
    const warnings = [
      { apartmentIds: ['a3'], year: '2026', canCopy: false },
    ] satisfies TaxYearWarning[];
    const views = taxesView({
      apartments: APARTMENTS,
      warnings,
      tables: [table({}), table({ taxpayer: 'Paolo', apartmentIds: ['a3'] })],
    });
    expect(views.map((v) => [v.taxpayer, v.noEstimates])).toEqual([
      ['Elena', false],
      ['Paolo', true],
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
      ['Elena', ['Appartamento Uno'], false],
      // No estimate at all this year: the warning of the core.
      ['Paolo', ['Appartamento Due'], true],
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
  });
});
