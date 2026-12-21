/**
 * End-to-end scenarios of the desktop data side on an in-memory folder (plans 28-34): inbox
 * reading, review, filing and undo, then bank movements, reconciliation and rent sharing.
 */
import { describe, expect, it } from 'vitest';
import {
  BillSchema,
  PaymentSchema,
  UnreadableRecordsError,
  loadAll,
  pendingDocuments,
  readJournal,
} from '@bollette/core';
import { assessFolder } from '../../src/folder-data';
import { loadHomeData } from '../../src/home-data';
import { readInbox } from '../../src/inbox';
import {
  autoReconcile,
  confirmBill,
  confirmMonths,
  excludeAll,
  loadMovements,
  monthsFor,
} from '../../src/movements-data';
import type { MovementRow } from '../../src/movements-data';
import { recentOperations, undoAutomatic } from '../../src/notifications';
import { confirmDoc, dismissDoc, loadReviewDocs } from '../../src/review-data';
import type { MemoryFs } from '../helpers/memory-fs';
import { FOLDER, INBOX, ROOT, must, world } from './fixture';
import type { World } from './fixture';

const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(must(bytes));
const snapshot = (fs: MemoryFs): string =>
  JSON.stringify([...fs.files.entries()].map(([k, v]) => [k, [...v]]).sort());
const bills = async (w: World) => (await loadAll(w.store, 'bill', BillSchema)).records;
const payments = async (w: World) => (await loadAll(w.store, 'payment', PaymentSchema)).records;
const sum = (list: readonly { amount: number }[]): number => list.reduce((s, p) => s + p.amount, 0);
const journalSize = async (w: World): Promise<number> =>
  (await readJournal(w.store)).operations.length;
/** Rows of `loadMovements`, failing the test when the folder is refused. */
async function rowsOf(w: World): Promise<MovementRow[]> {
  const rows = await loadMovements(w.mio());
  if (rows === 'refused') throw new Error('loadMovements refused');
  return rows;
}
const rowOf = async (w: World, transactionId: string): Promise<MovementRow> =>
  must(
    (await rowsOf(w)).find((r) => r.transactionId === transactionId),
    `row ${transactionId}`,
  );

describe('inbox pipeline', () => {
  it('scan, undo, held, review confirm with correction: filed, nothing lost', async () => {
    const w = await world();
    expect(await assessFolder(w.store)).toEqual([]);
    const bytes = await w.putPdf('bolletta.pdf', '%PDF luce ottobre');
    const first = await readInbox(w.io());
    expect(first.registered).toHaveLength(1);
    const op = must(first.registered[0]);
    expect((await loadHomeData(w.store, { today: '2026-11-30', userId: 'u-1' })).status).toBe(
      'loaded',
    );

    expect(await undoAutomatic(w.store, op.operationId, w.who)).toBe('undone');
    expect(w.fs.files.get(`${INBOX}/bolletta.pdf`)).toEqual(bytes);
    expect(await undoAutomatic(w.store, op.operationId, w.who)).toBe('refused');
    expect(w.fs.files.get(`${INBOX}/bolletta.pdf`)).toEqual(bytes);

    // After an undo the file is held for review, never registered by itself again.
    expect(await readInbox(w.io())).toMatchObject({ registered: [], waiting: 1 });
    const held = snapshot(w.fs);
    // A third read finds the file already held: nothing new waits and nothing is written.
    expect(await readInbox(w.io())).toMatchObject({ registered: [], waiting: 0 });
    expect(snapshot(w.fs)).toBe(held);

    const docs = await loadReviewDocs(w.io());
    expect(docs).toHaveLength(1);
    expect(
      await confirmDoc(w.io(), must(docs[0]), { apartmentId: 'apt-1', corrections: {} }),
    ).toMatchObject({ status: 'saved', moved: true });
    expect(w.fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(false);
    expect(await bills(w)).toHaveLength(1);
    expect(await pendingDocuments(w.store)).toEqual([]);
    expect(await loadReviewDocs(w.io())).toEqual([]);

    const copies = [...w.fs.files.entries()].filter(
      ([path, content]) => !path.includes('/_app/') && text(content) === '%PDF luce ottobre',
    );
    expect(copies).toHaveLength(1);
  });

  it('loading the review documents writes nothing', async () => {
    const w = await world();
    await w.putPdf('d.pdf', '%PDF dubbio', 'da-confermare');
    await readInbox(w.io());
    const before = snapshot(w.fs);
    await loadReviewDocs(w.io());
    await loadReviewDocs(w.io());
    expect(snapshot(w.fs)).toBe(before);
  });

  it('a dismissed file stays in the inbox and a renamed copy is not held again', async () => {
    const w = await world();
    await w.putPdf('d.pdf', '%PDF dubbio', 'da-confermare');
    await readInbox(w.io());
    const doc = must((await loadReviewDocs(w.io()))[0]);
    expect(await dismissDoc(w.io(), doc)).toBe(true);
    expect(await dismissDoc(w.io(), doc)).toBe(false);

    await w.putPdf('copia.pdf', '%PDF dubbio', 'da-confermare');
    expect((await readInbox(w.io())).waiting).toBe(0);
    expect(await pendingDocuments(w.store)).toEqual([]);
    expect(w.fs.files.has(`${INBOX}/d.pdf`)).toBe(true);
    expect(w.fs.files.has(`${INBOX}/copia.pdf`)).toBe(true);
  });

  it('a dismissal is undone from its message as from Cronologia (choice 24, R603)', async () => {
    const w = await world();
    await w.putPdf('d.pdf', '%PDF dubbio', 'da-confermare');
    await readInbox(w.io());
    const doc = must((await loadReviewDocs(w.io()))[0]);
    const before = await pendingDocuments(w.store);
    const wrote: string[] = [];
    expect(await dismissDoc(w.io(), doc, wrote)).toBe(true);
    expect(wrote).toHaveLength(1);
    expect(await pendingDocuments(w.store)).toEqual([]);
    const who = { profileId: 'u-1', clock: () => '2026-12-21T10:00:00.000Z', newId: () => 'op-u' };
    const undone = await undoAutomatic(w.store, must(wrote[0]), who);
    expect(undone).not.toEqual(expect.objectContaining({ status: 'refused' }));
    expect((await pendingDocuments(w.store)).map((d) => d.id)).toEqual(before.map((d) => d.id));
    expect((await loadReviewDocs(w.io())).map((d) => d.pendingId)).toEqual([doc.pendingId]);
  });

  it('confirming a document after it was dismissed still registers it and files the PDF', async () => {
    const w = await world();
    await w.putPdf('d.pdf', '%PDF dubbio', 'da-confermare');
    await readInbox(w.io());
    const doc = must((await loadReviewDocs(w.io()))[0]);
    await dismissDoc(w.io(), doc);
    // The screen never offers this: a dismissed document leaves the list. This pins what the
    // data layer does if a stale screen still calls it.
    expect(await confirmDoc(w.io(), doc, { apartmentId: 'apt-1', corrections: {} })).toEqual({
      status: 'saved',
      apartmentName: 'Appartamento Uno',
      moved: true,
      undo: [expect.any(String)],
    });
    expect(await bills(w)).toHaveLength(1);
    expect(w.fs.files.has(`${INBOX}/d.pdf`)).toBe(false);
  });

  it('a bill without due date, issue date and number is confirmed as it is (R435)', async () => {
    const w = await world();
    await w.putPdf('d.pdf', '%PDF dubbio', 'da-confermare');
    await readInbox(w.io());
    const doc = must((await loadReviewDocs(w.io()))[0]);
    const read = must(doc.reading);
    const none = { value: null, confidence: 'missing' as const, source: null };
    // The three fields the screen does not mark as required.
    const reading = {
      ...read,
      fields: { ...read.fields, dueDate: none, issueDate: none, number: none },
    };
    expect(
      await confirmDoc(w.io(), { ...doc, reading }, { apartmentId: 'apt-1', corrections: {} }),
    ).toMatchObject({ status: 'saved' });
    expect((await bills(w)).map((b) => [b.dueDate, b.issueDate])).toEqual([[undefined, undefined]]);
  });

  it('a name taken in the destination files the PDF under the next free name, the other file untouched (R502)', async () => {
    const w = await world();
    await w.putPdf('bolletta.pdf', '%PDF luce ottobre');
    const first = await readInbox(w.io());
    const op = must(first.registered[0]);
    const filed = must(op.filedTo);
    const original = w.fs.files.get(`${ROOT}/${filed}`);
    await undoAutomatic(w.store, op.operationId, w.who);
    w.fs.put(`${ROOT}/${filed}`, 'someone else file');

    expect((await readInbox(w.io())).registered).toEqual([]);
    const doc = must((await loadReviewDocs(w.io()))[0]);
    expect(await confirmDoc(w.io(), doc, { apartmentId: 'apt-1', corrections: {} })).toMatchObject({
      status: 'saved',
      moved: true,
    });
    expect(text(w.fs.files.get(`${ROOT}/${filed}`))).toBe('someone else file');
    expect(w.fs.files.get(`${ROOT}/${filed.replace(/\.pdf$/u, ' (2).pdf')}`)).toEqual(original);
    expect(w.fs.files.has(`${INBOX}/bolletta.pdf`)).toBe(false);
  });

  // Current behaviour, open in R423: no warning for a second bill of the same period; now filed
  // as «(2)» (R504, a question for user1 too).
  it('a second PDF for the same period is registered under the next free name, the filed copy untouched', async () => {
    const w = await world();
    await w.putPdf('a.pdf', '%PDF luce ottobre');
    const first = await readInbox(w.io());
    expect(first.registered).toHaveLength(1);
    const filed = `${ROOT}/${must(must(first.registered[0]).filedTo)}`;

    await w.putPdf('b.pdf', '%PDF luce ottobre bis', 'riconosciuta', { amount: 9900 });
    const second = await readInbox(w.io());
    expect(second.registered).toHaveLength(1);
    expect(second.skipped).toEqual([]);
    expect(text(w.fs.files.get(filed))).toBe('%PDF luce ottobre');
    expect(text(w.fs.files.get(filed.replace(/\.pdf$/u, ' (2).pdf')))).toBe(
      '%PDF luce ottobre bis',
    );
    expect(await bills(w)).toHaveLength(2);
  });

  it('a broken bill record makes home unreadable and the inbox, movements and notifications refuse', async () => {
    const w = await world();
    await w.putPdf('bolletta.pdf', '%PDF luce ottobre');
    await readInbox(w.io());
    const bill = must([...w.fs.files.keys()].find((k) => k.includes('/_app/dati/bill/')));
    w.fs.put(bill, '{"id":"x"}');

    expect((await loadHomeData(w.store, { today: '2026-11-30' })).status).toBe('inconsistent');
    expect((await assessFolder(w.store)).map((r) => r.code)).toEqual([
      'unreadable-files',
      'diverged',
    ]);

    await w.putPdf('altra.pdf', '%PDF altra', 'riconosciuta', {
      start: '2026-09-01',
      end: '2026-09-30',
    });
    const before = snapshot(w.fs);
    expect((await readInbox(w.io())).status).toBe('refused');
    expect(await loadMovements(w.mio())).toBe('refused');
    expect(await autoReconcile(w.mio())).toBe('refused');
    await expect(recentOperations(w.store)).rejects.toBeInstanceOf(UnreadableRecordsError);
    expect(snapshot(w.fs)).toBe(before);
  });

  it('home is unreachable when workspace.json is absent, and writes nothing', async () => {
    const w = await world();
    w.fs.files.delete(`${ROOT}/_app/workspace.json`);
    const before = snapshot(w.fs);
    expect(await loadHomeData(w.store, { today: '2026-11-30' })).toEqual({ status: 'unreachable' });
    expect(snapshot(w.fs)).toBe(before);
  });

  it('an uppercase .PDF name is read and registered', async () => {
    const w = await world();
    await w.putPdf('UPPER.PDF', '%PDF luce upper');
    const { registered } = await readInbox(w.io());
    expect(registered).toHaveLength(1);
    expect(must(must(registered[0]).filedTo).startsWith(`${FOLDER}/`)).toBe(true);
  });
});

describe('movements pipeline', () => {
  async function seed(w: World, twoTenants = false): Promise<void> {
    const { put } = w;
    await put('account', {
      id: 'acc-1',
      apartmentId: 'apt-1',
      label: 'Conto',
      bankProfileId: 'bp',
    });
    await put('tenant', { id: 't-1', name: 'Inquilina Uno' });
    await put('tenancy', {
      id: 'ten-1',
      apartmentId: 'apt-1',
      tenantId: 't-1',
      from: '2026-09',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    });
    if (twoTenants) {
      await put('tenant', { id: 't-2', name: 'Inquilino Due' });
      await put('tenancy', {
        id: 'ten-2',
        apartmentId: 'apt-1',
        tenantId: 't-2',
        from: '2026-09',
        monthlyRent: 30000,
        monthlyForfait: 5000,
      });
    }
  }
  const tx = (
    w: World,
    id: string,
    date: string,
    amount: number,
    extra: Record<string, unknown> = {},
  ) =>
    w.put('transaction', {
      id,
      apartmentId: 'apt-1',
      accountId: 'acc-1',
      date,
      amount,
      description: 'BONIFICO',
      statementHash: 'h',
      ...extra,
    });
  const stmt = (w: World, ids: string[]) =>
    w.put('statement', {
      id: 'st-1',
      accountId: 'acc-1',
      bankProfileId: 'bp',
      fileName: 'e.xlsx',
      suggestedPath: 'e.xlsx',
      from: '2026-09-01',
      to: '2026-11-30',
      periodSource: 'file',
      rowCount: ids.length,
      transactionIds: ids,
      held: [],
    });

  it('confirm and remember, auto, undo the run, auto again writes nothing, reconfirm', async () => {
    const w = await world();
    await seed(w);
    await tx(w, 'tx-1', '2026-11-05', 96000, { counterparty: { name: 'Pagante Nuovo' } });
    await stmt(w, ['tx-1']);
    const row = await rowOf(w, 'tx-1');
    expect(
      await confirmMonths(w.mio(), row, {
        tenantId: 't-1',
        chosen: ['2026-09', '2026-10'] as never,
        rememberPayer: true,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });

    await tx(w, 'tx-2', '2026-11-20', 48000, { counterparty: { name: 'Pagante Nuovo' } });
    await tx(w, 'tx-3', '2026-11-21', 48000, { counterparty: { name: 'Pagante Nuovo' } });
    await stmt(w, ['tx-1', 'tx-2', 'tx-3']);
    expect(await autoReconcile(w.mio())).toEqual({
      matched: 0,
      paid: 1,
      other: 0,
    });
    const run = must(
      (await recentOperations(w.store)).find((o) => o.automatic && o.undoable),
      'undoable automatic run',
    );
    expect(await payments(w)).toHaveLength(3);

    expect(await undoAutomatic(w.store, run.id, w.who)).toBe('undone-run');
    expect(await undoAutomatic(w.store, run.id, w.who)).toBe('refused-run');
    expect(await payments(w)).toHaveLength(2);

    const size = await journalSize(w);
    expect(await autoReconcile(w.mio())).toMatchObject({ paid: 0 });
    expect(await journalSize(w)).toBe(size);

    // The undone transfer goes back to review and is never automatic again.
    const back = (await rowsOf(w)).map((r) => [r.transactionId, r.proposal.kind]);
    expect(back).toEqual([
      ['tx-2', 'income'],
      ['tx-3', 'income'],
    ]);
    const again = await rowOf(w, 'tx-2');
    expect(again.proposal).toMatchObject({ reason: 'undone' });
    const months = await monthsFor(w.mio(), again, 't-1');
    expect(months.proposed).toEqual(['2026-11']);
    expect(
      await confirmMonths(w.mio(), again, {
        tenantId: 't-1',
        chosen: months.proposed,
        rememberPayer: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
  });

  it('with two tenants a transfer is ambiguous; confirming one pays once and refuses the repeat', async () => {
    const w = await world();
    await seed(w, true);
    await tx(w, 'tx-1', '2026-11-05', 35000, { counterparty: { name: 'Mittente X' } });
    await stmt(w, ['tx-1']);
    const row = await rowOf(w, 'tx-1');
    expect(row.proposal).toMatchObject({
      kind: 'income',
      tenants: [
        { id: 't-2', name: 'Inquilino Due' },
        { id: 't-1', name: 'Inquilina Uno' },
      ],
    });
    expect((await monthsFor(w.mio(), row, 't-1')).proposed).toEqual(['2026-09']);
    const months = await monthsFor(w.mio(), row, 't-2');
    expect(months.proposed).toEqual(['2026-09']);

    const input = { tenantId: 't-2', chosen: months.proposed, rememberPayer: true };
    expect(await confirmMonths(w.mio(), row, input)).toEqual({
      status: 'done',
      undo: [expect.any(String)],
    });
    const paid = await payments(w);
    expect(paid.every((p) => p.tenantId === 't-2')).toBe(true);
    expect(sum(paid)).toBe(35000);

    expect(await confirmMonths(w.mio(), row, input)).toEqual({
      status: 'refused',
      reason: 'leftover',
    });
    expect(sum(await payments(w))).toBe(35000);
  });

  // Current behaviour, open in R423: «already paid» also for a month paid in part.
  it('a month partly paid in cash is shared in full with a warning; an unknown tenant is refused', async () => {
    const w = await world();
    await seed(w);
    await tx(w, 'tx-1', '2026-11-05', 48000, { counterparty: { name: 'Pagante' } });
    await stmt(w, ['tx-1']);
    const row = await rowOf(w, 'tx-1');
    await w.put('payment', {
      id: 'pay-cash',
      apartmentId: 'apt-1',
      tenantId: 't-1',
      date: '2026-09-03',
      amount: 20000,
      confirmed: true,
      kind: 'canone',
      forMonth: '2026-09',
      source: 'manual',
    });
    const months = await monthsFor(w.mio(), row, 't-1');
    expect(months.months.slice(0, 2).map((m) => [m.month, m.due, m.paid])).toEqual([
      ['2026-09', 48000, 20000],
      ['2026-10', 48000, 0],
    ]);
    expect(months.proposed).toEqual(['2026-09', '2026-10']);

    expect(
      await confirmMonths(w.mio(), row, {
        tenantId: 't-1',
        chosen: months.proposed,
        rememberPayer: false,
      }),
    ).toEqual({
      status: 'done',
      warnings: [{ code: 'month-already-paid', month: '2026-09' }],
      undo: [expect.any(String)],
    });
    expect(sum(await payments(w))).toBe(68000);

    expect(
      await confirmMonths(w.mio(), row, {
        tenantId: 't-zzz',
        chosen: ['2026-09'] as never,
        rememberPayer: false,
      }),
    ).toMatchObject({ status: 'refused' });
  });

  // Current behaviour, open in R423: a refund of a supplier is offered as rent.
  it('a refund credit is offered as income, a debit without its bill to classify; a negative amount is refused and writes nothing', async () => {
    const w = await world();
    await seed(w);
    await tx(w, 'tx-ref', '2026-11-06', 5000, { description: 'RIMBORSO FORNITORE' });
    await tx(w, 'tx-out', '2026-11-07', -4620, { description: 'ADDEBITO FORNITORE LUCE' });
    await stmt(w, ['tx-ref', 'tx-out']);
    const rows = await rowsOf(w);
    expect(rows.map((r) => [r.transactionId, r.proposal.kind, r.amount])).toEqual([
      ['tx-ref', 'income', 5000],
      // No bill explains it: an outgoing to classify (plan 48).
      ['tx-out', 'outgoing', -4620],
    ]);

    const ref = must(rows[0]);
    const notIncome: MovementRow = { ...ref, proposal: { kind: 'none' } };
    expect(
      await confirmMonths(w.mio(), notIncome, {
        tenantId: 't-1',
        chosen: ['2026-11'] as never,
        rememberPayer: false,
      }),
    ).toEqual({ status: 'refused', reason: 'not-income' });

    const negative: MovementRow = { ...ref, amount: -4620 as never };
    const size = await journalSize(w);
    await expect(
      confirmMonths(w.mio(), negative, {
        tenantId: 't-1',
        chosen: ['2026-11'] as never,
        rememberPayer: false,
      }),
    ).resolves.toEqual({ status: 'refused', reason: 'not-income' });
    expect(await journalSize(w)).toBe(size);
  });

  describe('a debit and its bill', () => {
    async function matched(): Promise<World> {
      const w = await world();
      await seed(w);
      await w.putPdf('bolletta.pdf', '%PDF luce ottobre');
      await readInbox(w.io());
      await tx(w, 'tx-out', '2026-11-20', -4620, { description: 'ADDEBITO FORNITORE LUCE' });
      await tx(w, 'tx-priv', '2026-11-21', -1000, { description: 'SPESA' });
      await stmt(w, ['tx-out', 'tx-priv']);
      return w;
    }

    it('the reconciliation matches the debit by itself; the other one is to classify', async () => {
      const w = await matched();
      expect(await autoReconcile(w.mio())).toEqual({ matched: 1, paid: 0, other: 0 });
      // The matched debit is gone from the list; the expense no document explains stays (plan 48).
      expect((await rowsOf(w)).map((r) => [r.transactionId, r.proposal.kind])).toEqual([
        ['tx-priv', 'outgoing'],
      ]);
    });

    it('confirming a bill is refused for a row without a match proposal', async () => {
      const w = await matched();
      const none = {
        transactionId: 'tx-priv',
        apartmentId: 'apt-1',
        apartmentName: 'Appartamento Uno',
        date: '2026-11-21',
        amount: -1000,
        description: 'SPESA',
        proposal: { kind: 'none' },
      } as MovementRow;
      expect(await confirmBill(w.mio(), none)).toEqual({ status: 'refused', reason: 'not-match' });
    });

    it('excluding a movement works once and is refused the second time', async () => {
      const w = await matched();
      await autoReconcile(w.mio());
      expect(await excludeAll(w.mio(), ['tx-priv'], 'privato')).toEqual([]);
      expect(await excludeAll(w.mio(), ['tx-priv'], 'privato')).toEqual(['tx-priv']);
    });

    it('undoing the bill registration after the debit matched is refused', async () => {
      const w = await world();
      await seed(w);
      await w.putPdf('bolletta.pdf', '%PDF luce ottobre');
      const op = must((await readInbox(w.io())).registered[0]);
      await tx(w, 'tx-out', '2026-11-20', -4620, { description: 'ADDEBITO FORNITORE LUCE' });
      await stmt(w, ['tx-out']);
      await autoReconcile(w.mio());
      expect(await undoAutomatic(w.store, op.operationId, w.who)).toBe('refused');
    });
  });

  it('a dry run writes nothing: loading movements twice leaves the folder identical', async () => {
    const w = await world();
    await seed(w);
    await tx(w, 'tx-1', '2026-11-05', 48000, { counterparty: { name: 'Pagante' } });
    await tx(w, 'tx-x', '2026-11-06', -1500);
    await stmt(w, ['tx-1', 'tx-x']);
    const before = snapshot(w.fs);
    await loadMovements(w.mio());
    await loadMovements(w.mio());
    await recentOperations(w.store);
    expect(snapshot(w.fs)).toBe(before);
  });
});
