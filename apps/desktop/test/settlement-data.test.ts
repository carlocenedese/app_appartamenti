import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closePeriod,
  commitChange,
  confirmRentExcess,
  createWorkspace,
  isoDate,
  markTenantSettled,
  readJournal,
  recordPath,
  reopenPeriod,
  undoOperation,
} from '@bollette/core';
import type {
  Cents,
  CloseMissing,
  ClosePeriodResult,
  ExcelInput,
  ISODate,
  YearMonth,
} from '@bollette/core';
import {
  recentOperations,
  renderNotifications,
  undoAutomatic,
  undoText,
  undoToast,
} from '../src/notifications';
import {
  closeLines,
  closeOutcome,
  closeSettlement,
  depositTenancies,
  excelText,
  loadSettlementData,
  markSent,
  markSettled,
  namesList,
  reopenSettlement,
  saveMessage,
  tenantMessage,
} from '../src/settlement-data';
import type { SettlementIo, SettlementView, TenantRow } from '../src/settlement-data';
import { loadExcelPage, writeExcel } from '../src/excel-data';
import { localStamp } from '../src/documents';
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
    expect(uno).toMatchObject({
      name: 'Marco Uno',
      months: 12,
      forfait: 12000,
      state: 'da-pagare',
    });
    expect(due).toMatchObject({ name: 'Anna Due', months: 6, forfait: 18000, state: 'deposit' });
    expect(uno.costs + due.costs).toBe(30000);
    expect(uno.due).toBe(uno.costs - uno.forfait);
    expect(uno.remaining).toBe(uno.due);
    expect(uno.paid).toBeUndefined();
    // Open: nothing to mark.
    expect(uno.settle).toBeUndefined();
    expect(view).toMatchObject({
      costs: 30000,
      forfait: 30000,
      difference: 0,
      toReceive: { amount: uno.due, names: ['Marco Uno'] },
      toReturn: { amount: -due.due, names: ['Anna Due'], deposit: ['Anna Due'] },
      categories: [{ category: 'elettricita', amount: 30000, count: 1 }],
    });
  });

  it('rule 7: the cedolare on the rents collected, only with the rate of the contract', async () => {
    expect((await load()).view.cedolare).toBeUndefined();
    // #69: the same rents, with no contract and no flat charge.
    expect((await load()).view.rentsCollected).toBe(720000);
    put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
      taxRegime: 'cedolare',
      cedolareRateBp: 1000,
    });
    // 18 months of 400,00 collected, without the flat charge.
    expect((await load()).view.cedolare).toBe(72000);
  });

  it('a payment to a tenant of a closed period is not taken back from Cronologia (plan 54)', async () => {
    const payment = {
      id: 'pay-tx-9-1',
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: -1000,
      confirmed: true,
      kind: 'conguaglio',
      forMonth: '2026-09',
      source: 'manual',
    };
    const op = await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'outgoing.tenant',
        summary: 'Uscita',
        changes: [{ path: recordPath('payment', payment.id), before: undefined, after: payment }],
      },
      io.clock,
      io.newId,
    );
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    const closed = await closePeriod(store, query, 'u-1', io.clock, io.newId);
    expect(closed.status).toBe('closed');
    expect(await undoAutomatic(store, op.id, io)).toBe('refused-tenant-payment');
    expect(await store.readJson(recordPath('payment', payment.id))).toEqual(payment);
  });

  it('E7: the return a closing marked from is not taken back, with its own sentence', async () => {
    const payment = {
      id: 'pay-tx-9-1',
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: -1000,
      confirmed: true,
      kind: 'caparra',
      forMonth: '2026-09',
      source: 'manual',
    };
    const op = await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'outgoing.tenant',
        summary: 'Uscita',
        changes: [{ path: recordPath('payment', payment.id), before: undefined, after: payment }],
      },
      io.clock,
      io.newId,
    );
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    await closePeriod(store, query, 'u-1', () => '2026-11-14T10:00:00.000Z', io.newId);
    const path = recordPath('periodClose', 'chiusura-a1-2025-26');
    const close = (await store.readJson(path)) as { rev: number };
    // What the closing writes when the deposit covers part of the settlement (E7).
    await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'period.close',
        summary: 'Chiusura',
        changes: [
          {
            path,
            before: close,
            after: {
              ...close,
              rev: close.rev + 1,
              settled: [
                { tenantId: 't1', on: '2026-10-05', deposit: true, amount: 1000, partial: true },
              ],
            },
          },
        ],
      },
      () => '2026-11-15T10:00:00.000Z',
      io.newId,
    );
    expect(await undoAutomatic(store, op.id, io)).toBe('refused-deposit-marked');
  });

  it('Q1 A: the closing, the sending and the reopening are undone from Cronologia, newest first', async () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    let second = 0;
    const tickIo = {
      ...io,
      clock: () => `2026-11-13T10:00:${String((second += 1)).padStart(2, '0')}.000Z`,
    };
    expect((await closeSettlement(tickIo, query)).ok).toBe(true);
    expect((await markSent(tickIo, { ...query, on: TODAY })).ok).toBe(true);
    const rows = async () => (await recentOperations(store)).filter((o) => o.undoable);
    const byKind = async (kind: string) => {
      const { operations } = await readJournal(store);
      return operations.filter((o) => o.kind === kind).at(-1)?.id as string;
    };
    expect((await rows()).map((o) => o.summary)).toEqual(
      expect.arrayContaining(['Conguaglio segnato come inviato.']),
    );
    const closeId = await byKind('period.close');
    const sendId = await byKind('period.send');
    expect((await rows()).map((o) => o.id)).toEqual(expect.arrayContaining([closeId, sendId]));
    // A newer operation on the same file: it goes first, no cascade.
    expect(await undoAutomatic(store, closeId, tickIo)).toBe('refused-period-later');
    expect(await undoAutomatic(store, sendId, tickIo)).toBe('undone-period-send');
    expect(await undoAutomatic(store, closeId, tickIo)).toBe('undone-period-close');
    expect((await load('2025-26')).view.step).toEqual({ state: 'provisional' });
    // A reopening is undone too: the period is closed again.
    expect((await closeSettlement(tickIo, query)).ok).toBe(true);
    expect((await reopenSettlement(tickIo, { ...query, reason: 'Prova', on: TODAY })).ok).toBe(
      true,
    );
    const reopenId = await byKind('period.reopen');
    expect((await rows()).map((o) => o.id)).toContain(reopenId);
    expect(await undoAutomatic(store, reopenId, tickIo)).toBe('undone-period-reopen');
    expect((await load('2025-26')).view.step.state).toBe('closed');
  });

  it('Q1 A: undoing the closing takes the deposit mark with it, then the return goes back', async () => {
    const payment = {
      id: 'pay-tx-9-1',
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: -1000,
      confirmed: true,
      kind: 'caparra',
      forMonth: '2026-09',
      source: 'manual',
    };
    const op = await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'outgoing.tenant',
        summary: 'Uscita',
        changes: [{ path: recordPath('payment', payment.id), before: undefined, after: payment }],
      },
      io.clock,
      io.newId,
    );
    await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      () => '2026-11-14T10:00:00.000Z',
      io.newId,
    );
    const path = recordPath('periodClose', 'chiusura-a1-2025-26');
    const close = (await store.readJson(path)) as { rev: number };
    const marked = await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'period.close',
        summary: 'Chiusura',
        changes: [
          {
            path,
            before: close,
            after: {
              ...close,
              rev: close.rev + 1,
              settled: [
                { tenantId: 't1', on: '2026-10-05', deposit: true, amount: 1000, partial: true },
              ],
            },
          },
        ],
      },
      () => '2026-11-15T10:00:00.000Z',
      io.newId,
    );
    expect(await undoAutomatic(store, op.id, io)).toBe('refused-deposit-marked');
    expect(await undoAutomatic(store, marked.id, io)).toBe('undone-period-close-mark');
    expect(await undoAutomatic(store, op.id, io)).toBe('undone-tenant-payment');
  });

  describe('Q1 A: a closing or a reopening undo refused after the data changed says why (review I1)', () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    let second = 0;
    const tickIo = () => ({
      ...io,
      clock: () => `2026-11-13T10:00:${String((second += 1)).padStart(2, '0')}.000Z`,
    });
    const lastOf = async (kind: string) =>
      (await readJournal(store)).operations.filter((o) => o.kind === kind).at(-1)?.id as string;
    /** A late gas bill of the period: it moves the supplementary settlement. */
    const lateBill = () => {
      put('bill', {
        id: 'b2',
        apartmentId: 'a1',
        category: 'gas',
        supplier: 'Fornitore Gas',
        periodStart: '2026-05-01',
        periodEnd: '2026-05-31',
        dueDate: '2026-06-10',
        amount: 4000,
        includedInConguaglio: true,
        sharedWithTenants: true,
        fileHash: 'hash-b2',
        filePath: 'Appartamento Uno/Bollette/b2.pdf',
      });
      put('match', {
        id: 'm2',
        itemType: 'bill',
        itemId: 'b2',
        transactionId: 'tx-2',
        transactionDate: '2026-06-12',
        amount: 4000,
        part: 'amount',
        confirmed: true,
        by: 'manual',
      });
    };

    it('closing-changed: the way out is to undo the later changes, or «Riapri»', async () => {
      second = 0;
      const t = tickIo();
      await closeSettlement(t, query);
      lateBill();
      expect(await undoAutomatic(store, await lastOf('period.close'), t)).toBe(
        'refused-closing-changed',
      );
      expect(undoText('refused-closing-changed')).toContain('«Riapri il conguaglio»');
    });

    it('closing-changed with a deposit mark: «Riapri» is not offered, it would loop', async () => {
      second = 0;
      const t = tickIo();
      await closeSettlement(t, query);
      const path = recordPath('periodClose', 'chiusura-a1-2025-26');
      const close = (await store.readJson(path)) as { rev: number };
      await commitChange(
        store,
        {
          profileId: 'u-1',
          kind: 'period.close',
          summary: 'Chiusura',
          changes: [
            {
              path,
              before: close,
              after: {
                ...close,
                rev: close.rev + 1,
                settled: [
                  { tenantId: 't1', on: '2026-10-05', deposit: true, amount: 1000, partial: true },
                ],
              },
            },
          ],
        },
        () => '2026-11-14T10:00:00.000Z',
        io.newId,
      );
      lateBill();
      expect(await undoAutomatic(store, await lastOf('period.close'), t)).toBe(
        'refused-closing-changed-deposit',
      );
      expect(undoText('refused-closing-changed-deposit')).not.toContain('Riapri');
    });

    it('reopen-changed: the way out is «Chiudi il conguaglio»', async () => {
      second = 0;
      const t = tickIo();
      await closeSettlement(t, query);
      await reopenSettlement(t, { ...query, reason: 'Prova', on: TODAY });
      lateBill();
      expect(await undoAutomatic(store, await lastOf('period.reopen'), t)).toBe(
        'refused-reopen-changed',
      );
      expect(undoText('refused-reopen-changed')).toContain('«Chiudi il conguaglio»');
    });

    it('closing-unknown: the settlement cannot be computed now', async () => {
      second = 0;
      const t = tickIo();
      await closeSettlement(t, query);
      // A second contract gives the period other dates: the core cannot compute it.
      put('contract', {
        id: 'c2',
        apartmentId: 'a1',
        type: 'altro',
        start: '2025-11',
        end: '2026-09',
        settlement: 'intero-contratto',
      });
      expect(await undoAutomatic(store, await lastOf('period.close'), t)).toBe(
        'refused-closing-unknown',
      );
      expect(undoText('refused-closing-unknown')).toContain('Controlla i dati del periodo');
    });
  });

  it('review I3: «Annulla» is off in Cronologia for what a closing counted, with its line', async () => {
    const payment = (id: string) => ({
      id,
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: -1000,
      confirmed: true,
      kind: 'conguaglio',
      forMonth: '2026-09',
      source: 'manual',
    });
    // Each operation a second after the other, as the app's clock.
    let second = 0;
    const tick = () => `2026-11-13T10:00:${String((second += 1)).padStart(2, '0')}.000Z`;
    const write = (id: string) =>
      commitChange(
        store,
        {
          profileId: 'u-1',
          kind: 'outgoing.tenant',
          summary: `Uscita ${id}`,
          changes: [{ path: recordPath('payment', id), before: undefined, after: payment(id) }],
        },
        tick,
        io.newId,
      );
    await write('pay-before');
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    expect((await closePeriod(store, query, 'u-1', tick, io.newId)).status).toBe('closed');
    // After the closing: new, it counts in the supplementary settlement, and is free.
    await write('pay-after');
    const operations = await recentOperations(store);
    const row = (summary: string) => operations.find((o) => o.summary === summary);
    expect(row('Uscita pay-before')?.locked).toEqual({
      apartmentId: 'a1',
      apartmentName: expect.any(String) as string,
      label: '2025-26',
    });
    expect(row('Uscita pay-after')?.locked).toBeUndefined();
    // After the closing, a change the core accepts on a counted record (not what it counted).
    await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'outgoing.tenant',
        summary: 'Nota pay-before',
        changes: [
          {
            path: recordPath('payment', 'pay-before'),
            before: payment('pay-before'),
            after: { ...payment('pay-before'), rev: 2, note: 'nota' },
          },
        ],
      },
      tick,
      io.newId,
    );
    expect(
      (await recentOperations(store)).find((o) => o.summary === 'Nota pay-before')?.locked,
    ).toBeUndefined();
    const outlet = document.createElement('div');
    const onUndo = vi.fn();
    renderNotifications(outlet, {
      operations,
      onUndo,
      today: '2026-12-18',
      toast: vi.fn(),
      conguaglioHref: (apartmentId, label) => `#/${apartmentId}/conguaglio/${label}`,
    });
    // The box of «Seleziona» (17 Dec 2026): reachable, described by its line, never ticked.
    const undo = (summary: string) =>
      outlet.querySelector<HTMLInputElement>(`input[aria-label="Scegli: ${summary}"]`);
    expect(undo('Uscita pay-before')?.getAttribute('aria-disabled')).toBe('true');
    expect(undo('Uscita pay-before')?.getAttribute('aria-describedby')).toBe(
      'periodo-chiuso-a1-2025-26',
    );
    undo('Uscita pay-before')?.click();
    expect(undo('Uscita pay-before')?.checked).toBe(false);
    expect(onUndo).not.toHaveBeenCalled();
    expect(undo('Uscita pay-after')?.getAttribute('aria-disabled')).toBeNull();
    const line = outlet.querySelector('#periodo-chiuso-a1-2025-26');
    expect(line?.textContent).toContain('Il conguaglio 2025-26 di ');
    expect(line?.textContent).toContain(
      ' è chiuso: per cambiare quello che contava riaprilo dal Conguaglio 2025-26.',
    );
    expect(line?.querySelector('a')?.getAttribute('href')).toBe('#/a1/conguaglio/2025-26');
  });

  it('follows the closing: steps and marks; paid and state as the Excel', async () => {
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
    const uno = rowOf(view, 't1');
    expect(uno.settle).toEqual({ main: uno.due, supplementary: 0 });
    // Anna leaves in the period: settled with the deposit, not from here.
    expect(rowOf(view, 't2').settle).toBeUndefined();

    expect(await markSent(io, { apartmentId: 'a1', periodLabel: '2025-26', on: TODAY })).toEqual({
      ok: true,
      text: 'Conguaglio segnato come inviato.',
    });
    expect(
      await markSettled(io, { apartmentId: 'a1', periodLabel: '2025-26', row: uno, on: TODAY }),
    ).toMatchObject({ ok: true, text: 'Saldo di Marco Uno segnato.' });
    ({ view } = await load('2025-26'));
    expect(view.step).toMatchObject({ state: 'sent', sentOn: '2026-12-01', settled: 1 });
    // Marked, but no settlement payment yet: the columns are the Excel's.
    expect(rowOf(view, 't1')).toMatchObject({ state: 'da-pagare', remaining: uno.due });
    expect(rowOf(view, 't1').settle).toBeUndefined();

    // A payment from the statement for the whole due: «Saldato»; a manual one is «Parziale».
    put('payment', {
      id: 'pc1',
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-11-20',
      amount: uno.due,
      confirmed: true,
      kind: 'conguaglio',
      forMonth: '2026-09',
      source: 'csv',
    });
    ({ view } = await load('2025-26'));
    expect(rowOf(view, 't1')).toMatchObject({ paid: uno.due, remaining: 0, state: 'saldato' });
    expect(view.toReceive).toEqual({ amount: 0, names: [] });

    // Anna's too (as the deposit statement would): settled, so the tab opens on the period in course.
    await markTenantSettled(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26', tenantId: 't2', on: TODAY },
      'u-1',
      io.clock,
      io.newId,
    );
    expect((await load()).view.label).toBe('2026-27');
  });

  it('marks main and supplementary in one click when both are left', async () => {
    await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      io.clock,
      io.newId,
    );
    // A late bill after the closing: a supplementary settlement too.
    put('bill', {
      id: 'b2',
      apartmentId: 'a1',
      category: 'gas',
      supplier: 'Fornitore Gas',
      periodStart: '2026-05-01',
      periodEnd: '2026-05-31',
      dueDate: '2026-06-10',
      amount: 4000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b2',
      filePath: 'Appartamento Uno/Bollette/b2.pdf',
    });
    put('match', {
      id: 'm2',
      itemType: 'bill',
      itemId: 'b2',
      transactionId: 'tx-2',
      transactionDate: '2026-06-12',
      amount: 4000,
      part: 'amount',
      confirmed: true,
      by: 'manual',
    });
    let { view } = await load();
    const uno = rowOf(view, 't1');
    expect(uno.settle?.main).not.toBe(0);
    expect(uno.settle?.supplementary).toBe(4000);
    expect(
      await markSettled(io, { apartmentId: 'a1', periodLabel: '2025-26', row: uno, on: TODAY }),
    ).toMatchObject({ ok: true, text: 'Saldo di Marco Uno segnato.' });
    ({ view } = await load('2025-26'));
    expect(rowOf(view, 't1').settle).toBeUndefined();
    expect(view.step).toMatchObject({ settled: 1 });
  });

  /** January paid short while reopened, covered by the October payment after the second closing (#28). */
  async function closeWithExcessMoved() {
    // January is paid short by 40,00 while the period is reopened; the October payment of 450,00
    // covers it after the second closing.
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    expect((await closePeriod(store, query, 'u-1', io.clock, io.newId)).status).toBe('closed');
    await reopenPeriod(
      store,
      { ...query, on: TODAY, reason: 'Correzione' },
      'u-1',
      io.clock,
      io.newId,
    );
    const full = {
      id: 'p-t1-2026-01',
      v: 1,
      rev: 1,
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-01-03',
      amount: 41000,
      confirmed: true,
      kind: 'canone',
      forMonth: '2026-01',
      source: 'manual',
    };
    await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'test.seed',
        summary: 'x',
        changes: [
          {
            path: recordPath('payment', full.id),
            before: full as never,
            after: { ...full, rev: 2, amount: 37000 } as never,
          },
        ],
      },
      io.clock,
      io.newId,
    );
    expect((await closePeriod(store, query, 'u-1', io.clock, io.newId)).status).toBe('closed');
    put('payment', {
      id: 'p-t1-2026-10',
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-03',
      amount: 45000,
      confirmed: true,
      kind: 'canone',
      forMonth: '2026-10',
      source: 'manual',
    });
    expect(
      (await confirmRentExcess(store, 'p-eccedenza-p-t1-2026-10', 'u-1', io.clock, io.newId))
        .status,
    ).toBe('confirmed');
  }

  it('offers the rent excess moved into the closed months as the supplementary (#28)', async () => {
    await closeWithExcessMoved();
    const { view } = await load('2025-26');
    expect(rowOf(view, 't1').settle?.supplementary).toBe(-4000);
    expect(rowOf(view, 't2').settle?.supplementary ?? 0).toBe(0);
  });

  describe('marks with an amount (#29, E2, E3)', () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    const close = () => closePeriod(store, query, 'u-1', io.clock, io.newId);
    /** A late gas bill of 40,00 after the closing: the supplementary of both tenants present. */
    const lateBill = (amount = 4000) => {
      put('bill', {
        id: 'b2',
        apartmentId: 'a1',
        category: 'gas',
        supplier: 'Fornitore Gas',
        periodStart: '2026-05-01',
        periodEnd: '2026-05-31',
        dueDate: '2026-06-10',
        amount,
        includedInConguaglio: true,
        sharedWithTenants: true,
        fileHash: 'hash-b2',
        filePath: 'Appartamento Uno/Bollette/b2.pdf',
      });
      put('match', {
        id: 'm2',
        itemType: 'bill',
        itemId: 'b2',
        transactionId: 'tx-2',
        transactionDate: '2026-06-12',
        amount,
        part: 'amount',
        confirmed: true,
        by: 'manual',
      });
    };
    const mark = (row: TenantRow, amount?: Cents) =>
      markSettled(io, {
        ...query,
        row,
        on: TODAY,
        ...(amount === undefined ? {} : { amount }),
      });
    const operations = async () => (await readJournal(store)).operations.length;

    it('writes a partial main mark, undoable, and leaves the Residuo column alone (E4)', async () => {
      await close();
      let { view } = await load();
      const uno = rowOf(view, 't1');
      expect(uno.settle).toEqual({ main: 3000, supplementary: 0 });
      const out = await mark(uno, 1000 as Cents);
      expect(out).toMatchObject({
        ok: true,
        text: 'Saldo parziale di Marco Uno segnato: restano € 20,00.',
      });
      if (!out.ok || out.undo === undefined) throw new Error('no undo');
      expect(out.undo).toHaveLength(1);
      ({ view } = await load('2025-26'));
      expect(rowOf(view, 't1').settle).toEqual({ main: 2000, supplementary: 0, marked: 1000 });
      // E4: Residuo, paid and state do not follow the marks; «Saldato» counts whole marks only.
      expect(rowOf(view, 't1')).toMatchObject({ remaining: 3000, state: 'da-pagare' });
      expect(view.step).toMatchObject({ state: 'closed', settled: 0 });
      // A second mark adds up to the whole.
      expect(await mark(rowOf(view, 't1'), 2000 as Cents)).toMatchObject({
        ok: true,
        text: 'Saldo di Marco Uno segnato.',
      });
      ({ view } = await load('2025-26'));
      expect(rowOf(view, 't1').settle).toBeUndefined();
      expect(view.step).toMatchObject({ settled: 1 });
    });

    it('undoes a partial mark', async () => {
      await close();
      const uno = rowOf((await load()).view, 't1');
      const out = await mark(uno, 1000 as Cents);
      if (!out.ok || out.undo === undefined) throw new Error('no undo');
      expect(
        (await undoOperation(store, out.undo[0] as string, 'u-1', io.clock, io.newId)).kind,
      ).toBe('undo');
      expect(rowOf((await load('2025-26')).view, 't1').settle).toEqual({
        main: 3000,
        supplementary: 0,
      });
    });

    it('marks the whole with the whole amount, and refuses more than what is left (E2)', async () => {
      await close();
      const uno = rowOf((await load()).view, 't1');
      const before = await operations();
      expect(await mark(uno, 3001 as Cents)).toEqual({
        ok: false,
        text: "L'importo è più di quanto resta (€ 30,00): un pagamento in più si registra come pagamento, non come saldo.",
      });
      expect(await operations()).toBe(before);
      expect(await mark(uno, 3000 as Cents)).toMatchObject({
        ok: true,
        text: 'Saldo di Marco Uno segnato.',
      });
    });

    it('goes to the main first and then to the supplementary, in two operations', async () => {
      await close();
      lateBill();
      const uno = rowOf((await load()).view, 't1');
      expect(uno.settle).toEqual({ main: 3000, supplementary: 4000 });
      const before = await operations();
      expect(await mark(uno, 7001 as Cents)).toMatchObject({
        ok: false,
        text: expect.stringContaining('(€ 70,00)') as string,
      });
      expect(await operations()).toBe(before);
      const out = await mark(uno, 5000 as Cents);
      expect(out).toMatchObject({
        ok: true,
        text: 'Saldo parziale di Marco Uno segnato: restano € 20,00.',
      });
      if (!out.ok || out.undo === undefined) throw new Error('no undo');
      expect(out.undo).toHaveLength(2);
      const { view } = await load('2025-26');
      expect(rowOf(view, 't1').settle).toEqual({ main: 0, supplementary: 2000 });
      // Only the supplementary is left: the amount goes to it.
      expect(await mark(rowOf(view, 't1'), 2000 as Cents)).toMatchObject({ ok: true });
      expect(rowOf((await load('2025-26')).view, 't1').settle).toBeUndefined();
    });

    it('takes back a two-operation mark with one «Annulla» of the message (I1)', async () => {
      await close();
      lateBill();
      const uno = rowOf((await load()).view, 't1');
      const out = await mark(uno, 5000 as Cents);
      if (!out.ok || out.undo === undefined) throw new Error('no undo');
      expect(out.undo).toHaveLength(2);
      const show = vi.fn();
      const reload = vi.fn();
      const toast = undoToast({
        show,
        store,
        undo: (op) =>
          undoAutomatic(store, op, { profileId: 'u-1', clock: io.clock, newId: io.newId }),
        reload,
        focus: vi.fn(),
      });
      toast(out.text, out.undo);
      await vi.waitFor(() =>
        expect(show).toHaveBeenLastCalledWith(
          expect.stringContaining('Si annulla anche da Cronologia'),
          {
            label: 'Annulla',
            ariaLabel: 'Annulla l’operazione appena fatta',
            run: expect.any(Function),
          },
        ),
      );
      expect(rowOf((await load('2025-26')).view, 't1').settle).toEqual({
        main: 0,
        supplementary: 2000,
      });
      (show.mock.lastCall?.[1] as { run: () => void }).run();
      await vi.waitFor(() => expect(reload).toHaveBeenCalled());
      expect(show).toHaveBeenLastCalledWith(expect.stringMatching(/^Annullato/));
      // Both entries are gone: the whole is to mark again.
      expect(rowOf((await load('2025-26')).view, 't1').settle).toEqual({
        main: 3000,
        supplementary: 4000,
      });
    });

    describe('opposite signs: the amount reduces the net (Q2 A, R538)', () => {
      it('main larger: the supplementary is marked whole, the main by amount plus supplementary', async () => {
        await closeWithExcessMoved();
        lateBill(1000);
        const uno = rowOf((await load('2025-26')).view, 't1');
        expect(uno.settle).toEqual({ main: 4000, supplementary: -3000 });
        const out = await mark(uno, 400 as Cents);
        expect(out).toMatchObject({
          ok: true,
          text: 'Saldo parziale di Marco Uno segnato: resta da segnare € 6,00.',
        });
        expect(rowOf((await load('2025-26')).view, 't1').settle).toMatchObject({
          main: 600,
          supplementary: 0,
        });
      });

      it('supplementary larger: the main is marked whole, the supplementary by amount plus main', async () => {
        await closeWithExcessMoved();
        lateBill(-1000);
        const uno = rowOf((await load('2025-26')).view, 't1');
        expect(uno.settle).toEqual({ main: 4000, supplementary: -5000 });
        const out = await mark(uno, 300 as Cents);
        expect(out).toMatchObject({
          ok: true,
          text: 'Saldo parziale di Marco Uno segnato: resta da segnare - € 7,00.',
        });
        expect(rowOf((await load('2025-26')).view, 't1').settle).toMatchObject({
          main: 0,
          supplementary: -700,
        });
      });

      it.each([
        ['main larger', 1000, { main: 4000, supplementary: -3000 }],
        ['supplementary larger', -1000, { main: 4000, supplementary: -5000 }],
      ])('%s: the whole net marks both, and more is refused', async (_name, bill, settle) => {
        await closeWithExcessMoved();
        lateBill(bill);
        const uno = rowOf((await load('2025-26')).view, 't1');
        expect(uno.settle).toEqual(settle);
        const before = await operations();
        expect(await mark(uno, 1001 as Cents)).toEqual({
          ok: false,
          text: "L'importo è più di quanto resta (€ 10,00): un pagamento in più si registra come pagamento, non come saldo.",
        });
        expect(await operations()).toBe(before);
        expect(await mark(uno, 1000 as Cents)).toMatchObject({
          ok: true,
          text: 'Saldo di Marco Uno segnato.',
        });
        expect(rowOf((await load('2025-26')).view, 't1').settle).toBeUndefined();
      });

      it('no amount marks both whole', async () => {
        await closeWithExcessMoved();
        lateBill(-1000);
        const uno = rowOf((await load('2025-26')).view, 't1');
        expect(await mark(uno)).toMatchObject({ ok: true, text: 'Saldo di Marco Uno segnato.' });
        expect(rowOf((await load('2025-26')).view, 't1').settle).toBeUndefined();
      });

      /** Anna leaves with a credit: the deposit returned, a January bill after the closing. */
      const creditAndDebt = async (bill: number) => {
        await close();
        put('payment', {
          id: 'pd1',
          apartmentId: 'a1',
          tenantId: 't2',
          date: '2026-10-20',
          amount: -60000,
          confirmed: true,
          kind: 'caparra',
          forMonth: '2026-03',
          source: 'csv',
        });
        put('bill', {
          id: 'b9',
          apartmentId: 'a1',
          category: 'gas',
          supplier: 'Fornitore Gas',
          periodStart: '2026-01-01',
          periodEnd: '2026-01-31',
          dueDate: '2026-02-10',
          amount: bill,
          includedInConguaglio: true,
          sharedWithTenants: true,
          fileHash: 'hash-b9',
          filePath: 'Appartamento Uno/Bollette/b9.pdf',
        });
        put('match', {
          id: 'm9',
          itemType: 'bill',
          itemId: 'b9',
          transactionId: 'tx-9',
          transactionDate: '2026-02-12',
          amount: bill,
          part: 'amount',
          confirmed: true,
          by: 'manual',
        });
        return rowOf((await load('2025-26')).view, 't2');
      };

      it('row 5: a negative main and a positive supplementary, the partial reduces the net', async () => {
        const anna = await creditAndDebt(20000);
        expect(anna.settle).toEqual({ main: -3000, supplementary: 10000 });
        const out = await mark(anna, 5000 as Cents);
        expect(out).toMatchObject({
          ok: true,
          text: 'Saldo parziale di Anna Due segnato: resta da segnare € 20,00.',
        });
        // The main (the smaller) is marked whole, the supplementary by 50,00 plus 30,00.
        expect(rowOf((await load('2025-26')).view, 't2').settle).toMatchObject({
          main: 0,
          supplementary: 2000,
        });
      });

      it('N = 0, the parts cancel: the whole is marked with no amount, an amount is refused', async () => {
        const anna = await creditAndDebt(6000);
        expect(anna.settle).toEqual({ main: -3000, supplementary: 3000 });
        const before = await operations();
        expect(await mark(anna, 100 as Cents)).toEqual({
          ok: false,
          text: "L'importo è più di quanto resta (€ 0,00): un pagamento in più si registra come pagamento, non come saldo.",
        });
        expect(await operations()).toBe(before);
        expect(await mark(anna)).toMatchObject({ ok: true, text: 'Saldo di Anna Due segnato.' });
        expect(rowOf((await load('2025-26')).view, 't2').settle).toBeUndefined();
      });

      it('undoes a partial mark on opposite signs, both entries with one «Annulla»', async () => {
        await closeWithExcessMoved();
        lateBill(1000);
        const uno = rowOf((await load('2025-26')).view, 't1');
        const out = await mark(uno, 400 as Cents);
        if (!out.ok || out.undo === undefined) throw new Error('no undo');
        expect(out.undo).toHaveLength(2);
        for (const op of [...out.undo].reverse()) {
          await undoOperation(store, op, 'u-1', io.clock, io.newId);
        }
        expect(rowOf((await load('2025-26')).view, 't1').settle).toEqual({
          main: 4000,
          supplementary: -3000,
        });
      });
    });
  });

  it('offers only the supplementary once the main is marked, and a part refund as deposit', async () => {
    await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      io.clock,
      io.newId,
    );
    await markTenantSettled(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26', tenantId: 't1', on: TODAY },
      'u-1',
      io.clock,
      io.newId,
    );
    put('bill', {
      id: 'b3',
      apartmentId: 'a1',
      category: 'gas',
      supplier: 'Fornitore Gas',
      periodStart: '2026-05-01',
      periodEnd: '2026-05-31',
      dueDate: '2026-06-10',
      amount: 4000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b3',
      filePath: 'Appartamento Uno/Bollette/b3.pdf',
    });
    put('match', {
      id: 'm3',
      itemType: 'bill',
      itemId: 'b3',
      transactionId: 'tx-3',
      transactionDate: '2026-06-12',
      amount: 4000,
      part: 'amount',
      confirmed: true,
      by: 'manual',
    });
    // Anna got part of her credit back: still leaving with money to get, so «con la caparra».
    put('payment', {
      id: 'pc2',
      apartmentId: 'a1',
      tenantId: 't2',
      date: '2026-10-05',
      amount: -1000,
      confirmed: true,
      kind: 'conguaglio',
      forMonth: '2026-09',
      source: 'csv',
    });
    let { view } = await load('2025-26');
    const uno = rowOf(view, 't1');
    expect(uno.settle).toEqual({ main: 0, supplementary: 4000 });
    expect(rowOf(view, 't2')).toMatchObject({ state: 'deposit', paid: -1000 });
    expect(rowOf(view, 't2').settle).toBeUndefined();
    expect(
      await markSettled(io, { apartmentId: 'a1', periodLabel: '2025-26', row: uno, on: TODAY }),
    ).toMatchObject({ ok: true, text: 'Saldo di Marco Uno segnato.' });
    ({ view } = await load('2025-26'));
    expect(rowOf(view, 't1').settle).toBeUndefined();
  });

  it('R554 guard: who stays across months without a contract does not leave with the deposit', async () => {
    // The view reads only the end of the last stay: it never told the gap apart, it must not start.

    // Uno's contract ends in September 2026 and a new one starts in December: Uno stays.
    const contract = (id: string, start: string, end: string) =>
      put('contract', { id, apartmentId: 'a1', type: '1+1', start, end, settlement: 'annuale' });
    contract('c1', '2025-10', '2026-09');
    contract('c2', '2026-12', '2030-11');
    put('tenancy', {
      id: 'n1',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2025-10',
      to: '2026-09',
      monthlyRent: 40000,
      monthlyForfait: 1000,
    });
    put('tenancy', {
      id: 'n3',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2026-12',
      monthlyRent: 40000,
      monthlyForfait: 1000,
    });
    // Uno paid more than due: money to get back, not with the deposit.
    put('payment', {
      id: 'pc-uno',
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-10-05',
      amount: 100000,
      confirmed: true,
      kind: 'conguaglio',
      forMonth: '2026-09',
      source: 'manual',
    });
    expect(rowOf((await load('2025-26')).view, 't1').state).toBe('versato-in-piu');
  });

  it('offers who leaves with a credit only once the deposit is given back (D2, R428 (6))', async () => {
    await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      io.clock,
      io.newId,
    );
    put('payment', {
      id: 'pc2',
      apartmentId: 'a1',
      tenantId: 't2',
      date: '2026-10-05',
      amount: -1000,
      confirmed: true,
      kind: 'conguaglio',
      forMonth: '2026-09',
      source: 'csv',
    });
    expect(rowOf((await load('2025-26')).view, 't2')).toMatchObject({ state: 'deposit' });
    expect(rowOf((await load('2025-26')).view, 't2').settle).toBeUndefined();
    // The deposit goes back: from then on what is left is marked here.
    put('payment', {
      id: 'pd1',
      apartmentId: 'a1',
      tenantId: 't2',
      date: '2026-10-20',
      amount: -60000,
      confirmed: true,
      kind: 'caparra',
      forMonth: '2026-03',
      source: 'csv',
    });
    const anna = rowOf((await load('2025-26')).view, 't2');
    expect(anna.state).toBe('deposit');
    expect(anna.settle?.main).toBeLessThan(0);
  });

  it('shows a reopened period as provisional, with the day, and nothing to mark', async () => {
    await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      io.clock,
      io.newId,
    );
    const reopened = await reopenPeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26', on: '2026-11-20', reason: 'Bolletta tardiva' },
      'u-1',
      io.clock,
      io.newId,
    );
    expect(reopened.status).toBe('saved');
    const { view } = await load('2025-26');
    expect(view.step).toEqual({ state: 'provisional', reopenedOn: '2026-11-20' });
    expect(view.rows.every((r) => r.settle === undefined)).toBe(true);
  });

  it('offers a tenant who leaves and owes, and reads the exit as the deposit statement', async () => {
    // Anna pays less flat charge: she leaves owing money, so she can be marked here.
    put('tenancy', {
      id: 'n2',
      apartmentId: 'a1',
      tenantId: 't2',
      from: '2025-10',
      to: '2026-03',
      monthlyRent: 40000,
      monthlyForfait: 0,
    });
    paid('t2', 0, 6, 40000);
    await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      io.clock,
      io.newId,
    );
    const anna = rowOf((await load('2025-26')).view, 't2');
    expect(anna.state).toBe('da-pagare');
    expect(anna.settle).toEqual({ main: anna.due, supplementary: 0 });
  });

  it('keeps the other periods to choose from when one cannot be shown', async () => {
    // A second contract gives «2025-26» other dates: the core refuses the period.
    put('contract', {
      id: 'c2',
      apartmentId: 'a1',
      type: 'altro',
      start: '2025-11',
      end: '2026-09',
      settlement: 'intero-contratto',
    });
    const data = await loadSettlementData(store, {
      apartmentId: 'a1',
      today: TODAY,
      periodLabel: '2025-26',
    });
    expect(data).toMatchObject({ status: 'period-refused', reason: 'ambiguous', label: '2025-26' });
    expect(data.status === 'period-refused' && data.periods.length).toBeGreaterThan(0);
    // «Excel» keeps its two files and says why it cannot make them (R456).
    const input = { apartmentId: 'a1', today: TODAY, periodLabel: '2025-26' };
    const page = await loadExcelPage(store, input);
    expect(page.status === 'loaded' && page.view.files.map((f) => f.exists)).toEqual([
      false,
      false,
    ]);
    expect((await writeExcel(io, { ...input, owners: false })).text).toContain('Due contratti');
    // Robin's own choice skips it and opens on the one in course.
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
        // As if the view were stale: the core itself refuses.
        row: { ...rowOf(view, 't1'), settle: { main: 5860 as Cents, supplementary: 0 as Cents } },
        on: TODAY,
      }),
    ).toEqual({
      ok: false,
      text: 'Il conguaglio non è chiuso: il saldo si segna dopo la chiusura.',
    });
  });

  it('plan 83: «Chiudi il conguaglio» refused lists what is missing, month by month', async () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    put('payment', {
      id: 'p-t1-2026-09',
      apartmentId: 'a1',
      tenantId: 't1',
      date: '2026-09-03',
      amount: 41000,
      confirmed: true,
      kind: 'canone',
      forMonth: '2026-09',
      source: 'manual',
      deleted: true,
    });
    put('bill', {
      id: 'b2',
      apartmentId: 'a1',
      category: 'acqua',
      supplier: 'Fornitore Acqua',
      periodStart: '2026-08-01',
      periodEnd: '2026-08-31',
      dueDate: '2026-09-20',
      amount: 6000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b2',
      filePath: 'Appartamento Uno/Bollette/b2.pdf',
    });
    expect(await closeSettlement(io, query)).toEqual({
      ok: false,
      text: 'Il conguaglio non si può ancora chiudere:',
      lines: [
        {
          text: 'Affitto di settembre 2026 di Marco Uno: mancano € 400,00.',
          target: { tenantId: 't1' },
        },
        {
          text: 'Forfait di settembre 2026 di Marco Uno: mancano € 10,00.',
          target: { tenantId: 't1' },
        },
        {
          text: "Bolletta dell'acqua Fornitore Acqua di € 60,00 dal 01/08/2026 al 31/08/2026: in attesa di pagamento.",
          target: { tab: 'bollette' },
        },
      ],
    });
    expect((await load()).view.step).toEqual({ state: 'provisional' });
  });

  it('plan 83: the December TARI not debited is a line of the list too (R3)', async () => {
    put('supply', {
      id: 'sup-1',
      label: 'UTENZA-1',
      apartments: [{ apartmentId: 'a1', weight: 10000 }],
    });
    expect(await closeSettlement(io, { apartmentId: 'a1', periodLabel: '2025-26' })).toEqual({
      ok: false,
      text: 'Il conguaglio non si può ancora chiudere:',
      lines: [
        {
          text: 'Avviso TARI di dicembre 2025: in attesa di pagamento.',
          target: { page: 'scadenze' },
        },
      ],
    });
  });

  it('E7: the closing says whose settlement the returned deposit marked', () => {
    const closed = { status: 'closed', operationId: 'o', closeId: 'c' } as const;
    const input = {
      tenants: [
        { id: 't1', name: 'Inquilino Uno' },
        { id: 't2', name: 'Inquilino Due' },
      ],
      bills: [],
      instalments: [],
    } as unknown as Parameters<typeof closeOutcome>[1];
    expect(closeOutcome({ ...closed, depositSettled: ['t1'] }, input)).toEqual({
      ok: true,
      text: 'Conguaglio chiuso. Il saldo di Inquilino Uno è segnato con la caparra.',
    });
    expect(closeOutcome({ ...closed, depositSettled: ['t1', 't2'] }, input).text).toContain(
      'I saldi di Inquilino Uno e Inquilino Due sono segnati con la caparra.',
    );
  });

  it('plan 83: «Chiudi il conguaglio» closes, then says it is closed already', async () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    expect(await closeSettlement(io, query)).toEqual({ ok: true, text: 'Conguaglio chiuso.' });
    expect(await closeSettlement(io, query)).toEqual({
      ok: false,
      text: 'Il conguaglio è già chiuso.',
    });
  });

  it('plan 88: «Riapri il conguaglio» reopens a closed period with its reason', async () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    expect(await reopenSettlement(io, { ...query, reason: 'Bolletta tardiva', on: TODAY })).toEqual(
      {
        ok: false,
        text: 'Il conguaglio non è chiuso: non c’è niente da riaprire.',
      },
    );
    expect((await closeSettlement(io, query)).ok).toBe(true);
    expect(await reopenSettlement(io, { ...query, reason: '  ', on: TODAY })).toEqual({
      ok: false,
      text: 'Scrivi il motivo della riapertura.',
    });
    expect(await reopenSettlement(io, { ...query, reason: 'Bolletta tardiva', on: TODAY })).toEqual(
      {
        ok: true,
        text: 'Conguaglio riaperto: il calcolo è di nuovo provvisorio.',
      },
    );
    expect((await load('2025-26')).view.step).toEqual({
      state: 'provisional',
      reopenedOn: '2026-12-01',
    });
    // A later closing takes a new snapshot (R5).
    expect(await closeSettlement(io, query)).toEqual({ ok: true, text: 'Conguaglio chiuso.' });
    expect((await load('2025-26')).view.step.state).toBe('closed');
  });

  it('plan 90: closing again after a reopening keeps the old Excel as a version', async () => {
    const query = { apartmentId: 'a1', periodLabel: '2025-26' };
    // The tenants' file, as the Excel tab writes it.
    const input = { apartmentId: 'a1', periodLabel: '2025-26', owners: false, today: TODAY };
    expect((await closeSettlement(io, query)).ok).toBe(true);
    const path = 'Appartamento-Uno/2025-26/Excel/Conguaglio_Appartamento-Uno_2025-26.xlsx';
    expect(await writeExcel(io, input)).toEqual({ ok: true, text: `Excel salvato in ${path}.` });
    const first = fs.files.get(`${ROOT}/${path}`);
    expect(first).toBeDefined();
    // The same Excel again: nothing new to keep.
    expect(await writeExcel(io, input)).toEqual({
      ok: true,
      text: `L'Excel in ${path} è già aggiornato: non c'era niente di nuovo da salvare.`,
    });
    expect((await reopenSettlement(io, { ...query, reason: 'Correzione', on: TODAY })).ok).toBe(
      true,
    );
    expect((await closeSettlement(io, query)).ok).toBe(true);
    // Another day: other bytes. The old file goes to _app/excel_versioni, the new one in its place.
    expect(await writeExcel(io, { ...input, today: '2026-12-09' as ISODate })).toEqual({
      ok: true,
      text: `Excel salvato in ${path}. La versione di prima è in _app/excel_versioni. Se l'Excel era aperto, chiudilo senza salvare e riaprilo.`,
    });
    const version = `${ROOT}/_app/excel_versioni/a1/2025-26/Conguaglio_Appartamento-Uno_2025-26 ${localStamp('2026-11-13T10:00:00.000Z')}.xlsx`;
    expect([...fs.files.keys()].filter((f) => f.endsWith('.xlsx')).sort()).toEqual([
      `${ROOT}/${path}`,
      version,
    ]);
    expect(fs.files.get(version)).toEqual(first);
    expect(fs.files.get(`${ROOT}/${path}`)).not.toEqual(first);
  });

  it('saves the message beside the Excel folder, dated, never over a file', async () => {
    const input = {
      apartmentId: 'a1',
      period: { label: '2025-26', from: '2025-10' as YearMonth },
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
    expect((await saveMessage(io, { ...input, apartmentId: 'nessuno' })).ok).toBe(false);
  });

  it('exports the Excel and saves the message in the own folder, never in an old bills folder (plan 94)', async () => {
    await store.writeJsonAtomic(recordPath('moduleTemplate', 'a1'), {
      id: 'a1',
      v: 1,
      rev: 1,
      templates: {},
      billsFolder: 'Bollette',
    });
    fs.dirs.add(`${ROOT}/Bollette`);
    fs.dirs.add(`${ROOT}/Bollette/01.2025-2026`);
    const input = {
      apartmentId: 'a1',
      period: { label: '2025-26', from: '2025-10' as YearMonth },
      today: TODAY,
    };
    const name = 'Conguaglio_Appartamento-Uno_2025-26.xlsx';
    expect(
      await writeExcel(io, {
        apartmentId: 'a1',
        periodLabel: '2025-26',
        owners: false,
        today: TODAY,
      }),
    ).toEqual({
      ok: true,
      text: `Excel salvato in Appartamento-Uno/2025-26/Excel/${name}.`,
    });
    expect((await saveMessage(io, { ...input, text: 'Ciao' })).text).toBe(
      'Messaggio salvato in Appartamento-Uno/2025-26/Messaggio_conguaglio_Appartamento-Uno_2025-26_2026-12-01.txt.',
    );
    expect([...fs.files.keys()].filter((f) => f.startsWith(`${ROOT}/Bollette/`))).toEqual([]);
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
    state: 'da-pagare',
    ...over,
  });
  const view = (rows: TenantRow[]): SettlementView => ({
    label: '2025-26',
    from: '2025-10' as SettlementView['from'],
    to: '2026-09' as SettlementView['to'],
    step: { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 1 },
    costs: 187300 as Cents,
    forfait: 174000 as Cents,
    difference: 13300 as Cents,
    items: 31,
    pending: 0,
    bills: 31,
    unassigned: 0 as Cents,
    toReceive: { amount: 0 as Cents, names: [] },
    toReturn: { amount: 0 as Cents, names: [], deposit: [] },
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
          row({ name: 'Irene C.', remaining: -100 as Cents, state: 'da-restituire' }),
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
    // Open: the amounts may change, and the text says so.
    expect(tenantMessage({ ...view([row({})]), step: { state: 'provisional' } }, 'X')).toMatch(
      /^Ciao a tutti, ecco il conguaglio provvisorio 2025-26 di X/,
    );
  });

  it('lists first names, and words a document written or refused', () => {
    expect(namesList(['Marco T.'])).toBe('Marco');
    expect(namesList(['Marco T.', 'Sofia B.', 'Luca P.'])).toBe('Marco, Sofia e Luca');
    // Two of one first name: the full names, or the list says the same name twice (prova app).
    expect(namesList(['Prova 2', 'Prova 3', 'Luca P.'])).toBe('Prova 2, Prova 3 e Luca P.');
    expect(
      tenantMessage(
        view([
          row({ name: 'Prova 2' }),
          row({ name: 'Prova 3', remaining: -100 as Cents, state: 'da-restituire' }),
        ]),
        'X',
      ),
    ).toContain('Da pagare: Prova 2 € 58,60. A Prova 3 restituisco € 1,00.');
    expect(excelText({ status: 'written', path: 'A/x.xlsx' })).toEqual({
      ok: true,
      text: 'Excel salvato in A/x.xlsx.',
    });
    expect(excelText({ status: 'rejected', reason: 'file-exists' }).text).toBe(
      'Un file con lo stesso nome è appena comparso: riprova.',
    );
    expect(excelText({ status: 'rejected', reason: 'old-unreadable' }).text).toBe(
      "Robin non ha potuto leggere l'Excel che c'è già: controlla il file e riprova; non è stato toccato.",
    );
    // Plan 90: the old Excel stays as it was, and the person knows why.
    expect(excelText({ status: 'rejected', reason: 'version-failed' }).text).toBe(
      "Robin non ha potuto conservare l'Excel di prima in _app/excel_versioni: l'Excel non è stato rifatto ed è rimasto com'era.",
    );
    expect(excelText({ status: 'rejected', reason: 'replace-failed' }).text).toBe(
      "Robin non ha potuto sostituire l'Excel: forse è aperto in un altro programma. Chiudilo e riprova; la versione di prima è già in _app/excel_versioni.",
    );
    expect(excelText({ status: 'rejected', reason: 'bad-periods' }).text).toContain('contratti');
    expect(excelText({ status: 'rejected', reason: 'missing-tenant' }).text).toBe(
      'Manca la scheda di un inquilino del periodo: aggiungila e riprova.',
    );
    expect(excelText({ status: 'failed', reason: 'failed' }).text).toBe(
      'Non è stato possibile creare l’Excel. Riprova.',
    );
    vi.restoreAllMocks();
  });
});

describe('closeLines (plan 83)', () => {
  const input = {
    tenants: [],
    bills: [],
    instalments: [
      { id: 'r2', kind: 'condominio', rateIndex: 2, dueDate: '2026-03-31' },
      { id: 't3', kind: 'tari', rateIndex: 3, dueDate: '2026-12-02' },
    ],
  } as unknown as Pick<ExcelInput, 'tenants' | 'bills' | 'instalments'>;
  const item = (itemType: 'bill' | 'instalment', itemId: string, reason: string) =>
    ({ kind: 'item', itemType, itemId, reason }) as CloseMissing;

  it('words each reason, links the condominium and not the TARI', () => {
    expect(
      closeLines(
        [
          { tenantId: 'x', month: '2026-01', kind: 'rent', amount: 45000 } as CloseMissing,
          item('instalment', 'r2', 'amount-differs'),
          item('instalment', 'r2', 'owner-share'),
          item('instalment', 't3', 'recovery'),
          item('instalment', 't3', 'debit'),
          item('bill', 'gone', 'unverified'),
          item('instalment', 'gone', 'debit'),
        ],
        input,
      ),
    ).toEqual([
      {
        text: 'Affitto di gennaio 2026 di Inquilino senza scheda: mancano € 450,00.',
        target: { tenantId: 'x' },
      },
      {
        text: 'Rata 2 del condominio, scadenza 31/03/2026: importo diverso.',
        target: { tab: 'condominio' },
      },
      {
        text: 'Rata 2 del condominio, scadenza 31/03/2026: la parte della proprietà è maggiore della rata.',
        target: { tab: 'condominio' },
      },
      {
        text: 'Rata 3 della TARI, scadenza 02/12/2026: il recupero aspetta il pagamento della rata.',
        target: { page: 'scadenze' },
      },
      {
        text: 'Rata 3 della TARI, scadenza 02/12/2026: in attesa di pagamento.',
        target: { page: 'scadenze' },
      },
      {
        text: 'Una bolletta: da verificare.',
        target: { tab: 'bollette' },
      },
      { text: 'Una rata: in attesa di pagamento.' },
    ]);
  });
});

describe('closeLines, the bills (prova app)', () => {
  const bill = (id: string, supplier: string, amount: number) => ({
    id,
    category: 'elettricita',
    supplier,
    amount,
    periodStart: '2026-02-01',
    periodEnd: '2026-02-28',
  });
  const input = {
    tenants: [],
    bills: [bill('b1', 'Luce Alfa', 6700), bill('b2', 'Luce Beta', 12345)],
    instalments: [],
  } as unknown as Pick<ExcelInput, 'tenants' | 'bills' | 'instalments'>;
  const waiting = (itemId: string) =>
    ({ kind: 'item', itemType: 'bill', itemId, reason: 'debit' }) as CloseMissing;

  it('tells two bills of one type and period apart by supplier and amount', () => {
    expect(closeLines([waiting('b1'), waiting('b2')], input).map((l) => l.text)).toEqual([
      'Bolletta della luce Luce Alfa di € 67,00 dal 01/02/2026 al 28/02/2026: in attesa di pagamento.',
      'Bolletta della luce Luce Beta di € 123,45 dal 01/02/2026 al 28/02/2026: in attesa di pagamento.',
    ]);
  });

  it('says a credit note waits for its credit, not for a payment', () => {
    const credit = {
      ...input,
      bills: [bill('b3', 'Luce Alfa', -6300)],
    } as unknown as Pick<ExcelInput, 'tenants' | 'bills' | 'instalments'>;
    expect(
      closeLines(
        [waiting('b3'), { ...waiting('b3'), reason: 'unverified' } as CloseMissing],
        credit,
      ).map((l) => l.text),
    ).toEqual([
      "Bolletta della luce Luce Alfa di - € 63,00 dal 01/02/2026 al 28/02/2026: in attesa dell'accredito.",
      'Bolletta della luce Luce Alfa di - € 63,00 dal 01/02/2026 al 28/02/2026: da verificare.',
    ]);
  });
});

describe('closeOutcome (plan 83)', () => {
  const closed = { status: 'closed', operationId: 'op', closeId: 'c' } as const;
  const refused = (over: Record<string, unknown>) =>
    ({ status: 'refused', ...over }) as ClosePeriodResult;

  it('says each refusal of one sentence in its own words', () => {
    const cases: [Record<string, unknown>, string][] = [
      [
        { reason: 'inconsistent-store' },
        'La cartella va controllata: per ora non si può scrivere.',
      ],
      [
        { reason: 'unknown-apartment' },
        'I dati sono cambiati: apri di nuovo il conguaglio e riprova.',
      ],
      [
        { reason: 'unknown-period' },
        'I dati sono cambiati: apri di nuovo il conguaglio e riprova.',
      ],
      [
        { reason: 'ambiguous-period' },
        'Due contratti danno a questo periodo date diverse: controlla i contratti.',
      ],
      [{ reason: 'already-closed' }, 'Il conguaglio è già chiuso.'],
      [
        { reason: 'settlement-error', code: 'x' },
        'Il conguaglio di questo periodo non si può calcolare: controlla le rate.',
      ],
    ];
    for (const [result, text] of cases) {
      expect(closeOutcome(refused(result))).toEqual({ ok: false, text });
    }
  });

  it('says the data changed when the missing lines cannot be read', () => {
    expect(closeOutcome(refused({ reason: 'cannot-close', missing: [] }))).toEqual({
      ok: false,
      text: 'I dati sono cambiati: apri di nuovo il conguaglio e riprova.',
    });
  });

  it('closed: the rents not collected and the rent paid in excess, after a reopening', () => {
    const rent = { tenantId: 't1', month: '2026-01', amount: 100 };
    expect(closeOutcome(closed)).toEqual({ ok: true, text: 'Conguaglio chiuso.' });
    expect(closeOutcome({ ...closed, rentMissing: [rent] } as ClosePeriodResult)).toEqual({
      ok: true,
      text: 'Conguaglio chiuso. Un canone non incassato resta nel conguaglio come «Canone non incassato».',
    });
    expect(
      closeOutcome({
        ...closed,
        rentMissing: [rent, { ...rent, month: '2026-02' }],
        rentExcesses: ['p-eccedenza-1'],
      } as ClosePeriodResult),
    ).toEqual({
      ok: true,
      text: 'Conguaglio chiuso. 2 canoni non incassati restano nel conguaglio come «Canone non incassato». Ci sono affitti pagati in più da decidere in Da rivedere.',
    });
  });
});

describe('depositTenancies', () => {
  it('ends a stay with its contract only once that month is over', () => {
    const written = [
      {
        id: 'n1',
        v: 1,
        rev: 1,
        apartmentId: 'a1',
        tenantId: 't1',
        from: '2025-10',
        monthlyRent: 40000,
        monthlyForfait: 1000,
      },
    ] as unknown as Parameters<typeof depositTenancies>[0];
    const contracts = [
      {
        id: 'c1',
        v: 1,
        rev: 1,
        apartmentId: 'a1',
        type: '1+1',
        start: '2025-10',
        end: '2026-12',
        settlement: 'annuale',
        tenancyIds: ['n1'],
      },
    ] as unknown as Parameters<typeof depositTenancies>[1];
    expect(depositTenancies(written, contracts, isoDate('2026-12-01'))[0]?.to).toBeUndefined();
    expect(depositTenancies(written, contracts, isoDate('2027-01-05'))[0]?.to).toBe('2026-12');
  });
});
