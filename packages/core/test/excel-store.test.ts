import { describe, expect, it } from 'vitest';
import {
  buildConguaglioWorkbook,
  buildOwnersWorkbook,
  commitChange,
  loadExcelInput,
  planMatch,
  recordPath,
  writeRecord,
  writeXlsx,
} from '../src/index';
import type { RecordKind } from '../src/index';
import { FIXTURE, fixtureInput, fixtureRecords, statementRecord } from './helpers/excel-fixture';
import type { StoreRecords } from './helpers/excel-fixture';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const QUERY = { apartmentId: 'apt-nord', periodLabel: '2026-27' };

/** The fixture as records of a store, with `extra` in place of a kind. */
async function fixtureStore(extra: StoreRecords = {}) {
  const store = new MemoryStore();
  const records = { ...fixtureRecords(), ...extra };
  for (const [kind, list] of Object.entries(records) as [RecordKind, StoreRecords[RecordKind]][]) {
    for (const record of list ?? []) {
      await writeRecord(store, recordPath(kind, record.id), record, {
        expectedRev: null,
      });
    }
  }
  return store;
}

describe('loadExcelInput', () => {
  it('loads the apartment and the period, with the saved matches only (B1)', async () => {
    const store = await fixtureStore();
    const before = await snapshot(store);
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    expect(loaded.input.period).toEqual({ label: '2026-27', from: '2026-10', to: '2027-09' });
    // The apartment's contracts reach the R34 check of calcConguaglio (R180).
    expect(loaded.input.contracts?.map((c) => c.apartmentId)).toEqual([loaded.input.apartment.id]);
    expect(loaded.input.matches.filter((m) => m.by === 'assumed')).toEqual([]);
    expect(loaded.input.matches.some((m) => m.itemId === 'bill-gas')).toBe(false);
    // The same file as the one built from the fixture.
    expect(writeXlsx(buildConguaglioWorkbook(loaded.input))).toEqual(
      writeXlsx(buildConguaglioWorkbook(fixtureInput())),
    );
    expect(await snapshot(store)).toEqual(before);
  });

  it('writes the note of the TARI on its row, without the other apartment (R609)', async () => {
    // The fixture has no movements: with the debit of its shared notice the note appears.
    const store = await fixtureStore({
      transaction: [
        {
          id: 'tx-tari',
          v: 1,
          rev: 1,
          apartmentId: 'apt-nord',
          accountId: 'acc-nord',
          date: '2026-11-16',
          amount: -18000,
          description: 'PAGOPA TARI',
          statementHash: 'hash-st-1',
        },
      ],
    });
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    const rows = buildConguaglioWorkbook(loaded.input).sheets[0]?.rows ?? [];
    const row = rows.find((r) => r[0]?.value === 'TARI');
    expect(row?.[11]).toEqual({
      kind: 'text',
      value:
        'Avviso TARI, mesi assegnati ottobre 2026–settembre 2027. ' +
        "Addebito 180,00 € il 16/11/2026 per l'intero avviso; " +
        'quota di questo appartamento per questi mesi 100,00 €.',
    });
    // The owners' file has the same notice, with every apartment and the debt.
    const owners = buildOwnersWorkbook(loaded.input).sheets[1]?.rows[2] ?? [];
    expect(owners.at(-1)?.value).toMatch(/ sul conto di Nord\. Utenze: Nord .*Storno: Sud deve /);
    // The share of the note is the amount of the row.
    expect(row?.[7]).toEqual({ kind: 'euro', value: 10000 });
    expect(row?.[11]?.value).not.toMatch(/Nord|Sud|deve/);
    // Only that cell differs from the file without the movement.
    const plain = buildConguaglioWorkbook(fixtureInput()).sheets;
    const now = buildConguaglioWorkbook(loaded.input).sheets;
    const changed = now.flatMap((sheet, k) =>
      sheet.rows.flatMap((cells, r) =>
        cells.flatMap((cell, c) =>
          JSON.stringify(cell) === JSON.stringify(plain[k]?.rows[r]?.[c] ?? null)
            ? []
            : [[sheet.name, r, c]],
        ),
      ),
    );
    expect(changed).toEqual([['Bollette', rows.indexOf(row ?? []), 11]]);
  });

  it('F9 a: a stay without end lasts until the end of the contract that links it', async () => {
    const records = fixtureRecords();
    const [first] = records.tenancy ?? [];
    if (first === undefined) throw new Error('no tenancy');
    const open = { ...first, to: undefined };
    const contracts = (records.contract ?? []).map((c) => ({ ...c, tenancyIds: [first.id] }));
    const store = await fixtureStore({
      tenancy: [open, ...(records.tenancy ?? []).slice(1)],
      contract: contracts,
    });
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    // The fixture's contract goes on until September 2028.
    expect(loaded.input.tenancies.find((t) => t.id === first.id)?.to).toBe('2028-09');
  });

  it('gives every settlement period of the apartment (R177)', async () => {
    const store = await fixtureStore();
    const first = await loadExcelInput(store, QUERY);
    const last = await loadExcelInput(store, { ...QUERY, periodLabel: '2027-28' });
    if (first.status !== 'ok' || last.status !== 'ok') throw new Error('refused');
    const both = [
      { from: '2026-10', to: '2027-09' },
      { from: '2027-10', to: '2028-09' },
    ];
    expect(first.input.periods).toEqual(both);
    expect(last.input.periods).toEqual(both);
  });

  it('leaves the gas bill pending once a statement covers its month', async () => {
    const store = await fixtureStore();
    await writeRecord(
      store,
      recordPath('statement', 'st-3'),
      statementRecord('st-3', '2027-03-01', '2027-03-31'),
      { expectedRev: null },
    );
    const loaded = await loadExcelInput(store, QUERY);
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    const types = buildConguaglioWorkbook(loaded.input).sheets[0]?.rows.map((r) => r[0]?.value);
    // Only in the list of the pending items, after the total.
    expect(types?.slice(types.indexOf('Totale'))).toContain('Gas');
    expect(types?.slice(0, types.indexOf('Totale'))).not.toContain('Gas');
  });

  it('B1: the gas bill with no statement is to verify, never taken as paid', async () => {
    const plan = await planMatch(await fixtureStore());
    expect(plan.run.unverified).toEqual([{ itemType: 'bill', itemId: 'bill-gas' }]);
    expect(plan.written.filter((m) => m.by === 'assumed')).toEqual([]);
  });

  it.each([
    [
      'an unknown apartment',
      { apartmentId: 'apt-ovest', periodLabel: '2026-27' },
      'unknown-apartment',
    ],
    [
      'a deleted apartment',
      { apartmentId: 'apt-sud', periodLabel: '2026-27' },
      'unknown-apartment',
    ],
    [
      'a period of no contract',
      { apartmentId: 'apt-nord', periodLabel: '2030-31' },
      'unknown-period',
    ],
  ])('refuses %s, writing nothing', async (_, query, reason) => {
    const sud = FIXTURE.apartments.find((a) => a.id === 'apt-sud');
    const store = await fixtureStore({
      apartment: FIXTURE.apartments.map((a) => (a === sud ? { ...a, deleted: true } : a)),
    });
    const before = await snapshot(store);
    expect(await loadExcelInput(store, query)).toEqual({ status: 'refused', reason });
    expect(await snapshot(store)).toEqual(before);
  });

  it('refuses two contracts with the same label and other months', async () => {
    const [contract] = FIXTURE.contracts;
    const store = await fixtureStore({
      contract: [
        ...FIXTURE.contracts,
        { ...contract, id: 'ctr-nord-2', start: '2027-01', end: '2027-09' } as {
          id: string;
          rev: number;
        },
      ],
    });
    expect(await loadExcelInput(store, QUERY)).toEqual({
      status: 'refused',
      reason: 'ambiguous-period',
    });
  });

  it('refuses a store whose record diverged from the journal, writing nothing', async () => {
    const store = await fixtureStore();
    const tenant = FIXTURE.tenants[0];
    const path = recordPath('tenant', tenant?.id ?? '');
    await commitChange(
      store,
      {
        profileId: 'p1',
        kind: 'test.write',
        summary: 'Prova.',
        changes: [{ path, before: tenant, after: { ...tenant, rev: 2 } }],
      },
      clock,
      ids('op'),
    );
    store.putRaw(path, (store.getRaw(path) ?? '').replace('Anna Prova', 'Anna Diversa'));
    const before = await snapshot(store);
    expect(await loadExcelInput(store, QUERY)).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await snapshot(store)).toEqual(before);
  });
});
