import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closePeriod, createWorkspace, isoDate } from '@bollette/core';
import type { Cents } from '@bollette/core';
import {
  documentText,
  loadSettlementData,
  markSent,
  markSettled,
  namesList,
  saveMessage,
  tenantMessage,
} from '../src/settlement-data';
import type { SettlementIo, SettlementView, TenantRow } from '../src/settlement-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
let io: SettlementIo;
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  fs.put(`${ROOT}/_app/dati/${kind}/${value.id}.json`, JSON.stringify({ v: 1, rev: 1, ...value }));
const TODAY = isoDate('2026-12-01');

/** Rent and flat charge of every month of `from..to` for the tenant, confirmed. */
function paid(tenantId: string, from: number, count: number, amount: number) {
  for (let i = 0; i < count; i++) {
    const n = from + i;
    const month = `${String(2025 + Math.floor((9 + n) / 12))}-${String(((9 + n) % 12) + 1).padStart(2, '0')}`;
    put('payment', {
      id: `p-${tenantId}-${month}`,
      apartmentId: 'a1',
      tenantId,
      date: `${month}-03`,
      amount,
      confirmed: true,
      kind: 'canone',
      forMonth: month,
      source: 'manual',
    });
  }
}

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  let n = 0;
  const clock = () => '2026-11-13T10:00:00.000Z';
  const newId = () => `op-${String(n++)}`;
  io = { store, profileId: 'u-1', clock, newId };
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
    [],
    clock,
    newId,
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
    start: '2025-10',
    end: '2027-09',
    settlement: 'annuale',
  });
  // Uno stays; Due leaves in March: what is given back to Due goes with the deposit.
  put('tenancy', {
    id: 'n1',
    apartmentId: 'a1',
    tenantId: 't1',
    from: '2025-10',
    monthlyRent: 40000,
    monthlyForfait: 1000,
  });
  put('tenancy', {
    id: 'n2',
    apartmentId: 'a1',
    tenantId: 't2',
    from: '2025-10',
    to: '2026-03',
    monthlyRent: 40000,
    monthlyForfait: 3000,
  });
  put('tenant', { id: 't1', name: 'Marco Uno' });
  put('tenant', { id: 't2', name: 'Anna Due' });
  paid('t1', 0, 12, 41000);
  paid('t2', 0, 6, 43000);
  put('bill', {
    id: 'b1',
    apartmentId: 'a1',
    category: 'elettricita',
    supplier: 'Fornitore Luce',
    periodStart: '2025-11-01',
    periodEnd: '2025-11-30',
    dueDate: '2025-12-10',
    amount: 30000,
    includedInConguaglio: true,
    sharedWithTenants: true,
    fileHash: 'hash-b1',
    filePath: 'Appartamento Uno/Bollette/b1.pdf',
  });
  put('match', {
    id: 'm1',
    itemType: 'bill',
    itemId: 'b1',
    transactionId: 'tx-1',
    transactionDate: '2025-12-12',
    amount: 30000,
    part: 'amount',
    confirmed: true,
    by: 'manual',
  });
  put('account', { id: 'acc1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'bp1' });
  put('statement', {
    id: 's1',
    accountId: 'acc1',
    bankProfileId: 'bp1',
    fileName: 'estratto.csv',
    suggestedPath: 'Appartamento Uno/Estratti/estratto.csv',
    from: '2025-10-01',
    to: '2026-11-30',
    periodSource: 'manual',
    rowCount: 0,
    transactionIds: [],
    held: [],
  });
});

const load = async (periodLabel?: string) => {
  const data = await loadSettlementData(store, {
    apartmentId: 'a1',
    today: TODAY,
    ...(periodLabel === undefined ? {} : { periodLabel }),
  });
  if (data.status !== 'loaded') throw new Error(data.status);
  return data;
};
const rowOf = (view: SettlementView, id: string): TenantRow => {
  const row = view.rows.find((r) => r.tenantId === id);
  if (row === undefined) throw new Error(id);
  return row;
};

describe('loadSettlementData', () => {
  it('opens on the latest period over and not settled, provisional while open', async () => {
    const data = await load();
    expect(data.periods.map((p) => p.label)).toEqual(['2025-26', '2026-27']);
    expect(data.apartmentName).toBe('Appartamento Uno');
    const { view } = data;
    expect(view).toMatchObject({ label: '2025-26', step: { state: 'provisional' }, items: 1 });
    // The bill of November is split between the two tenants present then.
    const uno = rowOf(view, 't1');
    const due = rowOf(view, 't2');
    expect(uno).toMatchObject({ name: 'Marco Uno', months: 12, forfait: 12000, state: 'due' });
    expect(due).toMatchObject({ name: 'Anna Due', months: 6, forfait: 18000, state: 'deposit' });
    expect(uno.costs + due.costs).toBe(30000);
    expect(uno.due).toBe(uno.costs - uno.forfait);
    expect(uno.remaining).toBe(uno.due);
    expect(uno.paid).toBeUndefined();
    expect(view).toMatchObject({
      costs: 30000,
      forfait: 30000,
      difference: 0,
      toReceive: { amount: uno.due, names: ['Marco Uno'] },
      toReturn: { amount: -due.due, names: ['Anna Due'], withDeposit: true },
      categories: [{ category: 'elettricita', amount: 30000, count: 1 }],
    });
  });

  it('follows the closing: steps, marks and what is left, then the period in course', async () => {
    const closed = await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      io.clock,
      io.newId,
    );
    expect(closed.status).toBe('closed');
    let { view } = await load();
    expect(view.step).toEqual({ state: 'closed', closedOn: '2026-11-13', settled: 0 });

    expect(await markSent(io, { apartmentId: 'a1', periodLabel: '2025-26', on: TODAY })).toEqual({
      ok: true,
      text: 'Conguaglio segnato come inviato.',
    });
    const uno = rowOf(view, 't1');
    const outcome = await markSettled(io, {
      apartmentId: 'a1',
      periodLabel: '2025-26',
      row: uno,
      on: TODAY,
    });
    expect(outcome).toEqual({ ok: true, text: 'Saldo di Marco Uno segnato.' });
    ({ view } = await load('2025-26'));
    expect(view.step).toMatchObject({ state: 'sent', sentOn: '2026-12-01', settled: 1 });
    expect(rowOf(view, 't1')).toMatchObject({ state: 'settled', remaining: 0, paid: uno.due });
    expect(view.toReceive).toEqual({ amount: 0, names: [] });

    // Anna's too: the period is settled, so the tab opens on the one in course.
    await markSettled(io, {
      apartmentId: 'a1',
      periodLabel: '2025-26',
      row: rowOf(view, 't2'),
      on: TODAY,
    });
    expect((await load()).view.label).toBe('2026-27');
  });

  it('says why it cannot show a period, never with the words of the core', async () => {
    expect((await loadSettlementData(store, { apartmentId: 'nessuno', today: TODAY })).status).toBe(
      'missing',
    );
    fs.files.delete(`${ROOT}/_app/workspace.json`);
    expect((await loadSettlementData(store, { apartmentId: 'a1', today: TODAY })).status).toBe(
      'unreachable',
    );
  });

  it('refuses a mark on an open period with a sentence of its own', async () => {
    const { view } = await load();
    expect(
      await markSettled(io, {
        apartmentId: 'a1',
        periodLabel: '2025-26',
        row: rowOf(view, 't1'),
        on: TODAY,
      }),
    ).toEqual({
      ok: false,
      text: 'Il conguaglio non è chiuso: il saldo si segna dopo la chiusura.',
    });
  });

  it('saves the message beside the Excel folder, dated, never over a file', async () => {
    const input = {
      apartmentName: 'Appartamento Uno',
      periodLabel: '2025-26',
      today: TODAY,
      text: 'Ciao',
    };
    const path =
      'Appartamento-Uno/2025-26/Messaggio_conguaglio_Appartamento-Uno_2025-26_2026-12-01.txt';
    expect(await saveMessage(io, input)).toEqual({
      ok: true,
      text: `Messaggio salvato in ${path}.`,
    });
    expect(new TextDecoder().decode(fs.files.get(`${ROOT}/${path}`))).toBe('Ciao');
    expect(await saveMessage(io, input)).toEqual({
      ok: false,
      text: "Il messaggio di oggi c'è già: spostalo o rinominalo per farne uno nuovo.",
    });
  });
});

describe('words of the tab', () => {
  const row = (over: Partial<TenantRow>): TenantRow => ({
    tenantId: 't',
    name: 'Marco T.',
    months: 12,
    costs: 41860 as Cents,
    forfait: 36000 as Cents,
    due: 5860 as Cents,
    remaining: 5860 as Cents,
    mainRemaining: 5860 as Cents,
    state: 'due',
    ...over,
  });
  const view = (rows: TenantRow[]): SettlementView => ({
    label: '2025-26',
    from: '2025-10' as SettlementView['from'],
    to: '2026-09' as SettlementView['to'],
    step: { state: 'provisional' },
    costs: 187300 as Cents,
    forfait: 174000 as Cents,
    difference: 13300 as Cents,
    items: 31,
    pending: 0,
    unassigned: 0 as Cents,
    toReceive: { amount: 0 as Cents, names: [] },
    toReturn: { amount: 0 as Cents, names: [], withDeposit: false },
    rows,
    categories: [],
  });

  it('writes the message with who pays, who gets money back and the deposit', () => {
    expect(
      tenantMessage(
        view([
          row({}),
          row({ name: 'Sofia B.', remaining: 2215 as Cents, paid: 2000 as Cents }),
          row({ name: 'Anna V.', remaining: -5460 as Cents, state: 'deposit' }),
          row({ name: 'Irene C.', remaining: -100 as Cents, state: 'refund' }),
        ]),
        'Via dei Tigli',
      ),
    ).toBe(
      'Ciao a tutti, ecco il conguaglio 2025-26 di Via dei Tigli: costi € 1.873,00, forfait versati € 1.740,00. ' +
        'Da pagare: Marco € 58,60, Sofia € 22,15 (già versati € 20,00). ' +
        'Ad Anna restituisco € 54,60 insieme alla caparra. A Irene restituisco € 1,00.',
    );
    expect(tenantMessage(view([row({ remaining: 0 as Cents })]), 'X')).toContain(
      'Nessuno deve niente.',
    );
  });

  it('lists first names, and words a document written or refused', () => {
    expect(namesList(['Marco T.'])).toBe('Marco');
    expect(namesList(['Marco T.', 'Sofia B.', 'Luca P.'])).toBe('Marco, Sofia e Luca');
    expect(documentText({ status: 'written', path: 'A/x.xlsx' }, "L'Excel")).toEqual({
      ok: true,
      text: "L'Excel salvato in A/x.xlsx.",
    });
    expect(documentText({ status: 'rejected', reason: 'file-exists' }, "L'Excel").text).toBe(
      "L'Excel c'è già: spostalo o rinominalo per farne uno nuovo.",
    );
    expect(documentText({ status: 'failed', reason: 'failed' }, "L'Excel").text).toBe(
      "Non è stato possibile creare l'excel.",
    );
    vi.restoreAllMocks();
  });
});
