import { beforeEach, describe, expect, it } from 'vitest';
import {
  PayerSchema,
  PaymentSchema,
  loadAll,
  readJournal,
  recordPath,
  runReconciliation,
  undoOperation,
} from '@bollette/core';
import {
  autoReconcile,
  confirmMonths,
  excludeAll,
  loadMovements,
  monthsFor,
  reconcileMessage,
} from '../src/movements-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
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
      newPayer: true,
    });
    expect(fs.files.size).toBe(before);
  });

  it('shares the transfer over the months chosen and remembers the payer', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    const { proposed } = await monthsFor(io(), row, 't-1');
    expect(proposed).toEqual(['2026-09', '2026-10']);
    expect(
      await confirmMonths(io(), row, {
        tenantId: 't-1',
        chosen: proposed,
        rememberPayer: true,
      }),
    ).toEqual({ status: 'done' });
    const payments = (await loadAll(store, 'payment', PaymentSchema)).records;
    expect(payments.map((p) => [p.forMonth, p.amount, p.kind])).toEqual([
      ['2026-09', 48000, 'canone'],
      ['2026-10', 48000, 'canone'],
    ]);
    const payers = (await loadAll(store, 'payer', PayerSchema)).records;
    expect(payers.map((p) => p.tenantId)).toEqual(['t-1']);
    // Gone from the list once confirmed.
    const after = await loadMovements(io());
    expect(after !== 'refused' && after.some((r) => r.transactionId === 'tx-in')).toBe(false);
  });

  it('refuses months that do not take the whole transfer', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    expect(
      await confirmMonths(io(), row, {
        tenantId: 't-1',
        chosen: ['2026-09' as never],
        rememberPayer: false,
      }),
    ).toEqual({
      status: 'refused',
      reason: 'leftover',
    });
  });

  it('reads the months again: one paid since is not paid twice', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    const { proposed } = await monthsFor(io(), row, 't-1');
    await put('payment', {
      id: 'pay-cash',
      apartmentId: 'apt-1',
      tenantId: 't-1',
      date: '2026-09-03',
      amount: 48000,
      confirmed: true,
      kind: 'canone',
      forMonth: '2026-09',
      source: 'manual',
    });
    expect(
      await confirmMonths(io(), row, { tenantId: 't-1', chosen: proposed, rememberPayer: false }),
    ).toEqual({ status: 'refused', reason: 'leftover' });
  });

  it('offers to remember a new payer in a shared apartment too', async () => {
    await put('tenant', { id: 't-2', name: 'Inquilino Due' });
    await put('tenancy', {
      id: 'ten-2',
      apartmentId: 'apt-1',
      tenantId: 't-2',
      from: '2026-09',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    });
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    expect(rows.find((r) => r.transactionId === 'tx-in')?.proposal).toMatchObject({
      kind: 'income',
      tenants: [{ id: 't-1' }, { id: 't-2' }],
      newPayer: true,
    });
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    await confirmMonths(io(), row, {
      tenantId: 't-2',
      chosen: ['2026-09', '2026-10'] as never,
      rememberPayer: true,
    });
    const payers = (await loadAll(store, 'payer', PayerSchema)).records;
    expect(payers.map((p) => p.tenantId)).toEqual(['t-2']);
  });

  it('excludes a movement with its reason, and reports one that cannot be', async () => {
    expect(await excludeAll(io(), ['tx-out', 'tx-nessuno'], 'privato')).toEqual(['tx-nessuno']);
    const dry = await runReconciliation(store, 'u-1', io().clock, io().newId, { dryRun: true });
    expect(dry.status).toBe('reconciled');
  });

  it('runs the automatic reconciliation and says what it wrote', async () => {
    expect(await autoReconcile(io())).toEqual({ matched: 0, paid: 0, other: 0 });
  });

  it('registers alone a transfer of a remembered payer, and undoes that run once', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    await confirmMonths(io(), row, {
      tenantId: 't-1',
      chosen: ['2026-09', '2026-10'] as never,
      rememberPayer: true,
    });
    await put('transaction', {
      id: 'tx-in-2',
      apartmentId: 'apt-1',
      accountId: 'acc-1',
      date: '2026-11-20',
      amount: 48000,
      description: 'BONIFICO',
      statementHash: 'h',
      counterparty: { name: 'Pagante Nuovo' },
    });
    expect(await autoReconcile(io())).toMatchObject({ paid: 1 });
    const run = (await recentOperations(store)).find((o) => o.automatic && o.undoable);
    if (run === undefined) throw new Error('no run');
    const who = { profileId: 'u-1', clock: io().clock, newId: io().newId };
    expect(await undoAutomatic(store, run.id, who)).toBe('undone-run');
    expect((await recentOperations(store)).find((o) => o.id === run.id)?.undoable).toBe(false);
    expect(await undoAutomatic(store, run.id, who)).toBe('refused-run');
    // The core remembers the undo: the next opening does not write it again, and asks.
    expect(await autoReconcile(io())).toMatchObject({ paid: 0 });
    const asked = await loadMovements(io());
    expect(
      asked !== 'refused' && asked.find((r) => r.transactionId === 'tx-in-2')?.proposal,
    ).toMatchObject({ kind: 'income', reason: 'undone' });
    // The cancel taken back: the payment is there again, but changed after the run, no «Annulla».
    const cancel = (await readJournal(store)).operations.find(
      (o) => o.kind === 'income.cancel-payment',
    );
    if (cancel === undefined) throw new Error('no cancel');
    await undoOperation(store, cancel.id, 'u-1', io().clock, io().newId);
    expect(
      (await loadAll(store, 'payment', PaymentSchema)).records.some((p) => p.id === 'pay-tx-in-2'),
    ).toBe(true);
    expect((await recentOperations(store)).find((o) => o.id === run.id)?.undoable).toBe(false);
  });

  it('says in one sentence what the reconciliation wrote alone', () => {
    expect(reconcileMessage({ matched: 0, paid: 0, other: 0 })).toBeUndefined();
    expect(reconcileMessage({ matched: 0, paid: 1, other: 0 })).toBe(
      'Robin ha registrato un affitto da solo: lo trovi in Notifiche.',
    );
    expect(reconcileMessage({ matched: 2, paid: 1, other: 3 })).toBe(
      'Robin ha abbinato 2 addebiti, registrato un affitto e riconosciuto 3 altri movimenti da solo: li trovi in Notifiche.',
    );
    expect(reconcileMessage({ matched: 0, paid: 0, other: 2 })).toBe(
      'Robin ha riconosciuto 2 movimenti da solo: li trovi in Notifiche.',
    );
    expect(reconcileMessage('refused')).toBe(
      'Robin non ha potuto riconciliare i movimenti: guarda lo stato della cartella.',
    );
  });
});
