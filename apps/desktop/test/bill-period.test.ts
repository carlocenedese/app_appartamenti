// Plan 87, addendum (user1, 8 December 2026, evening): a bill added for a past annualità is shown
// in that period; in a closed one it goes to the supplementary; outside every period, Storico.
// Invented data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cents, closePeriod, createWorkspace, isoDate, recordPath } from '@bollette/core';
import { addBill } from '../src/bill-add-data';
import type { ManualBill } from '../src/bill-add-data';
import { billPeriod, loadBillsData, loadChosenBills, outOfPeriods } from '../src/bills-data';
import type { BillsData } from '../src/bills-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
let n: number;
const clock = () => '2026-12-08T10:00:00.000Z';
const newId = () => `op-${String(n++)}`;
const io = () => ({ store, profileId: 'u-1', clock, newId });
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  store.writeJsonAtomic(recordPath(kind as 'bill', value.id), { v: 1, rev: 1, ...value });

const bill = (from: string, to: string, extra: Partial<ManualBill> = {}): ManualBill => ({
  category: 'gas',
  supplier: 'Fornitore Gas',
  periodStart: isoDate(from),
  periodEnd: isoDate(to),
  amount: cents(3000),
  ...extra,
});

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  n = 0;
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
    [],
    clock,
    newId,
  );
  await put('apartment', {
    id: 'a1',
    name: 'Appartamento Uno',
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  await put('contract', {
    id: 'c1',
    apartmentId: 'a1',
    type: '1+1',
    start: '2025-10',
    end: '2027-09',
    settlement: 'annuale',
  });
  await put('tenancy', {
    id: 'n1',
    apartmentId: 'a1',
    tenantId: 't1',
    from: '2025-10',
    monthlyRent: 40000,
    monthlyForfait: 1000,
  });
  await put('tenant', { id: 't1', name: 'Inquilino Uno' });
});

describe('billPeriod', () => {
  const periods = [
    { label: '2025-26', from: '2025-10', to: '2026-09' },
    { label: '2026-27', from: '2026-10', to: '2027-09' },
  ] as unknown as Parameters<typeof billPeriod>[0];

  it('keeps the period shown when the bill touches it, else the latest it touches', () => {
    const across = { periodStart: isoDate('2026-09-01'), periodEnd: isoDate('2026-10-31') };
    expect(billPeriod(periods, across, '2025-26')).toBe('2025-26');
    expect(billPeriod(periods, across, '2026-27')).toBe('2026-27');
    expect(billPeriod(periods, across)).toBe('2026-27');
    const past = { periodStart: isoDate('2026-01-01'), periodEnd: isoDate('2026-02-28') };
    expect(billPeriod(periods, past, '2026-27')).toBe('2025-26');
    const before = { periodStart: isoDate('2024-01-01'), periodEnd: isoDate('2024-02-29') };
    expect(billPeriod(periods, before, '2026-27')).toBeUndefined();
  });
});

describe('addBill and the period of the bill', () => {
  it('gives the past annualità of the bill, where Bollette shows it', async () => {
    const saved = await addBill(io(), 'a1', bill('2026-01-01', '2026-02-28'), undefined, '2026-27');
    expect(saved).toEqual({
      ok: true,
      text: 'Bolletta aggiunta.',
      period: '2025-26',
      undo: [expect.any(String)],
    });
    const data = await loadBillsData(store, { apartmentId: 'a1', periodLabel: '2025-26' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.list.rows.map((r) => r.supplier)).toEqual(['Fornitore Gas']);
    expect(data.periods.map((p) => p.label)).toEqual(['2025-26', '2026-27']);
  });

  it('shows a bill «Fuori conguaglio» or «Non condivisa» as left out of the conguaglio', async () => {
    const shown = bill('2026-10-01', '2026-10-31');
    await addBill(io(), 'a1', { ...shown, includedInConguaglio: false });
    await addBill(io(), 'a1', { ...shown, number: '2', sharedWithTenants: false });
    const data = await loadBillsData(store, { apartmentId: 'a1', periodLabel: '2026-27' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.list.rows.map((r) => r.state)).toEqual(['excluded', 'excluded']);
  });

  it('saves in a closed period and says it counts in the supplementary settlement', async () => {
    // Every rent of the annualità paid, so the period can close.
    for (let i = 0; i < 12; i++) {
      const m = `${String(2025 + Math.floor((9 + i) / 12))}-${String(((9 + i) % 12) + 1).padStart(2, '0')}`;
      await put('payment', {
        id: `p-${m}`,
        apartmentId: 'a1',
        tenantId: 't1',
        date: `${m}-03`,
        amount: 41000,
        confirmed: true,
        kind: 'canone',
        forMonth: m,
        source: 'manual',
      });
    }
    const closed = await closePeriod(
      store,
      { apartmentId: 'a1', periodLabel: '2025-26' },
      'u-1',
      clock,
      newId,
    );
    expect(closed.status).toBe('closed');
    const saved = await addBill(io(), 'a1', bill('2026-01-01', '2026-02-28'), undefined, '2026-27');
    expect(saved).toEqual({
      ok: true,
      text: 'Bolletta aggiunta. Il conguaglio 2025-26 è chiuso: la bolletta conta nel conguaglio supplementare.',
      period: '2025-26',
      // Plan 88: Bollette links to the «Conguaglio» of each, where it reopens.
      closed: ['2025-26'],
      undo: [expect.any(String)],
    });
    // Review A-M1: every period the months touch, and nothing for a bill out of the conguaglio.
    const across = await addBill(
      io(),
      'a1',
      bill('2026-09-01', '2026-10-31'),
      undefined,
      '2026-27',
    );
    expect(across).toEqual({
      ok: true,
      text: 'Bolletta aggiunta. Il conguaglio 2025-26 è chiuso: la bolletta conta nel conguaglio supplementare.',
      period: '2026-27',
      closed: ['2025-26'],
      undo: [expect.any(String)],
    });
    const out = await addBill(
      io(),
      'a1',
      { ...bill('2026-03-01', '2026-03-31'), includedInConguaglio: false },
      undefined,
      '2026-27',
    );
    expect(out).toEqual({
      ok: true,
      text: 'Bolletta aggiunta.',
      period: '2025-26',
      undo: [expect.any(String)],
    });
  });

  it('warns and sends to Storico a bill outside every annualità', async () => {
    const saved = await addBill(io(), 'a1', bill('2024-01-01', '2024-02-29'), undefined, '2026-27');
    expect(saved).toEqual({
      ok: true,
      text: 'Bolletta aggiunta. Attenzione: è fuori da ogni annualità registrata: la trovi nello Storico.',
      undo: [expect.any(String)],
    });
    expect((await outOfPeriods(store, 'a1')).map((r) => [r.supplier, r.from, r.to])).toEqual([
      ['Fornitore Gas', '2024-01', '2024-02'],
    ]);
    // Plan 88: no PDF, so «Collega il PDF» in Storico; nothing to open.
    expect(await outOfPeriods(store, 'a1')).toMatchObject([{ linkable: true }]);
    expect((await outOfPeriods(store, 'a1'))[0]?.document).toBeUndefined();
  });

  it('lists in Storico every bill when the apartment has no period', async () => {
    await put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
      deleted: true,
    });
    await addBill(io(), 'a1', bill('2026-01-01', '2026-02-28'));
    expect(await outOfPeriods(store, 'a1')).toHaveLength(1);
  });
});

describe('loadChosenBills', () => {
  it('falls back to the period in course when the chosen one is gone (review A-M2)', async () => {
    const read = vi.fn((label: string): Promise<BillsData> =>
      Promise.resolve(
        label === '2026-27'
          ? { status: 'loaded', list: {} as never, periods: [] }
          : { status: 'no-period' },
      ),
    );
    expect(await loadChosenBills(read, '2019-20', '2026-27')).toMatchObject({
      label: '2026-27',
      data: { status: 'loaded' },
    });
    expect(read.mock.calls.map(([l]) => l)).toEqual(['2019-20', '2026-27']);
    expect(await loadChosenBills(read, undefined, '2026-27')).toMatchObject({ label: '2026-27' });
    expect(await loadChosenBills(read, '2019-20', undefined)).toEqual({
      label: '2019-20',
      data: { status: 'no-period' },
    });
    expect(await loadChosenBills(read, undefined, undefined)).toEqual({
      data: { status: 'no-period' },
    });
  });
});
