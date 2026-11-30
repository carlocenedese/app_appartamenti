import { beforeEach, describe, expect, it } from 'vitest';
import { PaymentSchema, loadAll, recordPath, runReconciliation } from '@bollette/core';
import {
  autoReconcile,
  confirmMonths,
  excludeAll,
  loadMovements,
  monthsFor,
} from '../src/movements-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

// Invented apartment, tenant, account and movements.
const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
let n: number;
const io = () => ({
  store,
  profileId: 'u-1',
  clock: () => `2026-11-30T08:00:00.${String(n).padStart(3, '0')}Z`,
  newId: () => `id-${String(n++)}`,
});
const put = (kind: string, record: Record<string, unknown> & { id: string }) =>
  store.writeJsonAtomic(recordPath(kind, record.id), { v: 1, rev: 1, ...record });

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  n = 0;
  await put('apartment', {
    id: 'apt-1',
    name: 'Appartamento Uno',
    locatore: 'L',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  await put('account', { id: 'acc-1', apartmentId: 'apt-1', label: 'Conto', bankProfileId: 'bp' });
  await put('tenant', { id: 't-1', name: 'Inquilina Uno' });
  await put('tenancy', {
    id: 'ten-1',
    apartmentId: 'apt-1',
    tenantId: 't-1',
    from: '2026-09',
    monthlyRent: 40000,
    monthlyForfait: 8000,
  });
  const tx = (id: string, date: string, amount: number, extra: Record<string, unknown> = {}) =>
    put('transaction', {
      id,
      apartmentId: 'apt-1',
      accountId: 'acc-1',
      date,
      amount,
      description: 'BONIFICO',
      statementHash: 'h',
      ...extra,
    });
  await tx('tx-in', '2026-11-05', 96000, { counterparty: { name: 'Pagante Nuovo' } });
  await tx('tx-out', '2026-11-12', -1500, { description: 'SPESA PERSONALE' });
  await put('statement', {
    id: 'st-1',
    accountId: 'acc-1',
    bankProfileId: 'bp',
    fileName: 'e.xlsx',
    suggestedPath: 'e.xlsx',
    from: '2026-09-01',
    to: '2026-11-30',
    periodSource: 'file',
    rowCount: 2,
    transactionIds: ['tx-in', 'tx-out'],
    held: [],
  });
});

describe('movements data', () => {
  it('lists an incoming transfer of a new payer with the tenant, writing nothing', async () => {
    const before = fs.files.size;
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    expect(row).toMatchObject({
      apartmentName: 'Appartamento Uno',
      amount: 96000,
      counterparty: 'Pagante Nuovo',
    });
    expect(row?.proposal).toMatchObject({
      kind: 'income',
      tenants: [{ id: 't-1', name: 'Inquilina Uno' }],
    });
    expect(fs.files.size).toBe(before);
  });

  it('shares the transfer over the months chosen and remembers the payer', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    const { months, proposed } = await monthsFor(io(), row, 't-1');
    expect(proposed).toEqual(['2026-09', '2026-10']);
    expect(
      await confirmMonths(io(), row, {
        tenantId: 't-1',
        months,
        chosen: proposed,
        rememberPayer: true,
      }),
    ).toEqual({ status: 'done' });
    const payments = (await loadAll(store, 'payment', PaymentSchema)).records;
    expect(payments.map((p) => [p.forMonth, p.amount, p.kind])).toEqual([
      ['2026-09', 48000, 'canone'],
      ['2026-10', 48000, 'canone'],
    ]);
    // Gone from the list once confirmed.
    const after = await loadMovements(io());
    expect(after !== 'refused' && after.some((r) => r.transactionId === 'tx-in')).toBe(false);
  });

  it('refuses months that do not take the whole transfer', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    const { months } = await monthsFor(io(), row, 't-1');
    expect(
      await confirmMonths(io(), row, {
        tenantId: 't-1',
        months,
        chosen: ['2026-09' as never],
        rememberPayer: false,
      }),
    ).toEqual({
      status: 'refused',
      reason: 'leftover',
    });
  });

  it('excludes a movement with its reason, and reports one that cannot be', async () => {
    expect(await excludeAll(io(), ['tx-out', 'tx-nessuno'], 'privato')).toEqual(['tx-nessuno']);
    const dry = await runReconciliation(store, 'u-1', io().clock, io().newId, { dryRun: true });
    expect(dry.status).toBe('reconciled');
  });

  it('runs the automatic reconciliation and says what it wrote', async () => {
    expect(await autoReconcile(io())).toEqual({ matched: 0, paid: 0 });
  });
});
