import { beforeEach, describe, expect, it } from 'vitest';
import { readJournal, recordPath } from '@bollette/core';
import type { Cents } from '@bollette/core';
import {
  confirmExpense,
  excludeAll,
  loadMovements,
  reconcileMessage,
  rejectBill,
  settlementMessage,
} from '../../src/movements-data';
import type { MovementRow } from '../../src/movements-data';
import { TauriStore } from '../../src/tauri-store';
import { MemoryFs } from '../helpers/memory-fs';

// Invented apartment, tenant, account and movements.
const ROOT = '/Dropbox/Group';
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
const rowOf = async (id: string): Promise<MovementRow> => {
  const rows = await loadMovements(io());
  const row = rows === 'refused' ? undefined : rows.find((r) => r.transactionId === id);
  if (row === undefined) throw new Error(`no row ${id}`);
  return row;
};
const summaries = async () => (await readJournal(store)).operations.map((op) => op.summary);

beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  n = 0;
  await put('apartment', {
    id: 'apt-1',
    name: 'Flat One',
    locatore: 'L',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  await put('account', { id: 'acc-1', apartmentId: 'apt-1', label: 'Conto', bankProfileId: 'bp' });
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
    rowCount: 1,
    transactionIds: ['tx-out'],
    held: [],
  });
});

describe('movements data in English', () => {
  it('says in one English sentence what the reconciliation wrote by itself', () => {
    expect(reconcileMessage({ matched: 0, paid: 0, other: 0 })).toBeUndefined();
    expect(reconcileMessage({ matched: 0, paid: 1, other: 0 })).toBe(
      'Robin recorded a rent payment by itself: you will find it in History.',
    );
    expect(reconcileMessage({ matched: 2, paid: 1, other: 3 })).toBe(
      'Robin matched 2 debits, recorded a rent payment and recognised 3 other transactions by itself: you will find them in History.',
    );
    expect(reconcileMessage({ matched: 0, paid: 0, other: 2 })).toBe(
      'Robin recognised 2 transactions by itself: you will find them in History.',
    );
    expect(reconcileMessage('refused')).toBe(
      'Robin could not reconcile the transactions: look at the status of the folder.',
    );
  });

  it('says the settlement marked with the deposit in English', () => {
    const left = (main: number, supplementary = 0) => ({
      periodLabel: '2025-26',
      left: { main: main as Cents, supplementary: supplementary as Cents },
    });
    expect(settlementMessage(left(0))).toBe(
      'Settlement 2025-26 marked as paid in full with the deposit.',
    );
    expect(settlementMessage(left(4900))).toBe(
      'Settlement 2025-26 partly paid with the deposit: € 49,00 still to record in «Settlement».',
    );
    expect(settlementMessage(left(4900, -500))).toBe(
      'Settlement 2025-26 partly paid with the deposit: € 49,00 and - € 5,00 of supplementary settlement still to record in «Settlement».',
    );
    expect(settlementMessage({ periodLabel: '2025-26', atClosing: true })).toBe(
      'The balance payment of the settlement is recorded by itself when you close the period.',
    );
  });

  it('writes in Italian on disk: the journal of a classification and of an exclusion', async () => {
    const row = await rowOf('tx-out');
    if (row.proposal.kind !== 'outgoing') throw new Error('not an outgoing');
    expect(row.apartmentName).toBe('Flat One');
    expect(
      await confirmExpense(io(), row, {
        kind: 'altro',
        apartmentId: 'apt-1',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    await tx('tx-dup', '2026-11-13', -700);
    expect(await excludeAll(io(), ['tx-dup'], 'doppione')).toEqual([]);
    expect(await summaries()).toEqual([
      "Classificata un'uscita di € 15,00 del 2026-11-12 come Altro per Flat One.",
      'Movimento escluso.',
    ]);
  });

  it('names a bill in English and says it will not be proposed again, the journal in Italian', async () => {
    await put('bill', {
      id: 'b-1',
      apartmentId: 'apt-1',
      category: 'elettricita',
      supplier: 'Power Supplier',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      dueDate: '2026-11-10',
      amount: 5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b-1',
      filePath: 'Flat One/Bollette/b-1.pdf',
    });
    await tx('tx-luce', '2026-11-10', -5000, { description: 'ADDEBITO GENERICO' });
    const row = await rowOf('tx-luce');
    if (row.proposal.kind !== 'match') throw new Error('not a match');
    expect(row.proposal.what).toBe('Power Supplier bill · October 2026');
    expect(await rejectBill(io(), row)).toEqual({
      ok: true,
      text: 'Power Supplier bill · October 2026 will no longer be proposed for this transaction.',
      undo: [expect.any(String)],
    });
    expect((await summaries()).at(-1)).toBe(
      "Tolta la proposta di una bolletta su un'uscita di € 50,00 del 2026-11-10.",
    );
    expect(await rejectBill(io(), row)).toMatchObject({
      ok: false,
      text: 'The proposal is no longer there: the page is being refreshed.',
    });
  });
});
