import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MovementClassSchema,
  MovementRuleSchema,
  commitChange,
  PayerSchema,
  PaymentSchema,
  loadAccountBalances,
  loadAll,
  readJournal,
  recordManualTransfer,
  recordPath,
  runReconciliation,
  undoBlockedBy,
  undoOperation,
  BillMatchSchema,
  cancelAutomaticMatch,
  loadScadenzario,
  BankTransactionSchema,
  DATA_FORMAT,
  OlderFormatError,
  StatementSchema,
  WORKSPACE_PATH,
  importStatement,
  loadDashboard,
  planMatch,
  runMatch,
} from '@bollette/core';
import type { Cents, ISODate, StatementTable } from '@bollette/core';
import syntheticProfile from '../../../fixtures/bank/profilo-sintetico.json?raw';

// Pass-through by default; one test gives the core's answer to see that the data layer keeps it.
const { confirmTenantOutgoing, undoByHand } = vi.hoisted(() => ({
  confirmTenantOutgoing: vi.fn(),
  undoByHand: vi.fn(),
}));
vi.mock('@bollette/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@bollette/core')>();
  confirmTenantOutgoing.mockImplementation(core.confirmTenantOutgoing);
  undoByHand.mockImplementation(core.undoByHand);
  return { ...core, confirmTenantOutgoing, undoByHand };
});
import {
  autoReconcile,
  confirmBill,
  confirmExpense,
  confirmGiro,
  confirmMonths,
  confirmTenantPayment,
  decideSetAside,
  excludeAll,
  loadMovements,
  loadMovementsPage,
  monthsFor,
  reconcileMessage,
  rejectBill,
  settlementMessage,
} from '../src/movements-data';
import {
  changeTransferPurpose,
  recentOperations,
  undoAutomatic,
  undoText,
  undoWrote,
} from '../src/notifications';
import { homeModel } from '../src/home-model';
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
      // Neither the name nor the amount (two months) ties it to a tenant (R490).
      noGuess: true,
    });
    expect(fs.files.size).toBe(before);
  });

  it('a new payer by IBAN may be a supplier giving money back: it is classified too (R-G19)', async () => {
    const first = await loadMovements(io());
    const byName = first === 'refused' ? undefined : first.find((r) => r.transactionId === 'tx-in');
    // Known by its name only: «Classifica» too, always to confirm, never remembered (R517).
    expect(byName?.proposal.kind === 'income' && byName.proposal.refund).toMatchObject({
      id: 'p-chi-tx-in',
      kind: 'outgoing',
      canRemember: false,
    });
    await put('transaction', {
      id: 'tx-back',
      apartmentId: 'apt-1',
      accountId: 'acc-1',
      date: '2026-11-20',
      amount: 2500,
      description: 'RIMBORSO',
      statementHash: 'h',
      counterparty: { name: 'Fornitore Inventato', iban: 'IT04X0542811101000000000401' },
    });
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-back');
    if (row?.proposal.kind !== 'income' || row.proposal.refund === undefined) {
      throw new Error('no refund');
    }
    expect(row.proposal.refund).toMatchObject({
      kind: 'outgoing',
      id: 'p-chi-tx-back',
      f24: false,
      reason: 'new-counterparty',
      canRemember: true,
    });
    expect(
      await confirmExpense(
        io(),
        { ...row, proposal: row.proposal.refund },
        { kind: 'utenze', apartmentId: 'apt-1', rememberRule: false, f24: false },
      ),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    const cls = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
    expect(cls.map((c) => [c.transactionId, c.kind])).toEqual([['tx-back', 'utenze']]);
    const ops = await recentOperations(store);
    expect(ops[0]?.summary).toBe(
      "Classificata un'entrata di € 25,00 del 2026-11-20 come Utenze per Appartamento Uno.",
    );
  });

  it("the refund is the core's own proposal, with its reason (R-G19)", async () => {
    await put('transaction', {
      id: 'tx-back',
      apartmentId: 'apt-1',
      accountId: 'acc-1',
      date: '2026-11-20',
      amount: 2500,
      description: 'RIMBORSO',
      statementHash: 'h',
      counterparty: { name: 'Fornitore Inventato', iban: 'IT04X0542811101000000000401' },
    });
    const rule = (id: string, kind: string) =>
      put('movementRule', {
        id,
        direction: 'in',
        accountId: 'acc-1',
        key: 'iban:IT04X0542811101000000000401',
        kind,
        apartmentId: 'apt-1',
      });
    await rule('rule-a', 'utenze');
    await rule('rule-b', 'altro');
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-back');
    expect(row?.proposal.kind === 'income' && row.proposal.refund?.reason).toBe('rule-conflict');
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
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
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

  it('a confirmed income is taken back from «Cronologia»: the transfer is to confirm again', async () => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.transactionId === 'tx-in');
    if (row === undefined) throw new Error('no row');
    const { proposed } = await monthsFor(io(), row, 't-1');
    await confirmMonths(io(), row, { tenantId: 't-1', chosen: proposed, rememberPayer: true });
    const ops = await recentOperations(store);
    const op = ops.find((o) => o.summary.startsWith('Confermato un incasso'));
    expect(op?.undoable).toBe(true);
    const who = { profileId: 'u-1', clock: io().clock, newId: io().newId };
    expect(await undoAutomatic(store, op?.id ?? '', who)).toBe('undone-income');
    expect((await loadAll(store, 'payment', PaymentSchema)).records).toEqual([]);
    expect((await loadAll(store, 'payer', PayerSchema)).records).toEqual([]);
    const again = await loadMovements(io());
    expect(again !== 'refused' && again.some((r) => r.transactionId === 'tx-in')).toBe(true);
    expect(await undoAutomatic(store, op?.id ?? '', who)).toBe('refused-income');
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
      // Neither the name nor the amount (two months) ties it to a tenant (R490).
      noGuess: true,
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

  it('with nothing to write, reads each file and each folder once', async () => {
    const calls: string[] = [];
    const counted = new Proxy(store, {
      get(target, key) {
        const value: unknown = Reflect.get(target, key, target);
        if (key !== 'readJson' && key !== 'list') return value;
        return (path: string) => {
          calls.push(`${key} ${path}`);
          return (value as (path: string) => unknown).call(target, path);
        };
      },
    });
    expect(await autoReconcile({ ...io(), store: counted })).toEqual({
      matched: 0,
      paid: 0,
      other: 0,
    });
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.length).toBe(new Set(calls).size);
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
    // The confirmation that remembered the payer waits for the payment written with it (R487).
    const confirmed = (await recentOperations(store)).find((o) =>
      o.summary.startsWith('Confermato un incasso'),
    );
    expect(await undoAutomatic(store, confirmed?.id ?? '', who)).toBe('refused-income');
    const opId = confirmed?.id ?? '';
    // Held by the payment of the later movement only, which rests on this payer alone.
    const [held] = (await loadAll(store, 'payment', PaymentSchema)).records.filter(
      (p) => p.transactionId === 'tx-in-2',
    );
    expect(await undoBlockedBy(store, opId)).toEqual([held?.id]);
    // Another payer with the same name for the same tenant would keep it: nothing holds the undo.
    const [remembered] = (await loadAll(store, 'payer', PayerSchema)).records;
    if (remembered === undefined) throw new Error('no payer');
    await put('payer', { ...remembered, id: 'payer-a-mano', source: 'manual' });
    expect(await undoBlockedBy(store, opId)).toEqual([]);
    await put('payer', { ...remembered, id: 'payer-a-mano', source: 'manual', deleted: true });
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
      'Robin ha registrato un affitto da solo: lo trovi in Cronologia.',
    );
    expect(reconcileMessage({ matched: 2, paid: 1, other: 3 })).toBe(
      'Robin ha abbinato 2 addebiti, registrato un affitto e riconosciuto 3 altri movimenti da solo: li trovi in Cronologia.',
    );
    expect(reconcileMessage({ matched: 0, paid: 0, other: 2 })).toBe(
      'Robin ha riconosciuto 2 movimenti da solo: li trovi in Cronologia.',
    );
    expect(reconcileMessage('refused')).toBe(
      'Robin non ha potuto riconciliare i movimenti: guarda lo stato della cartella.',
    );
  });
});

/** A row of the file: day, the bank's words, amount, and «Prenotato» when not booked. */
type Row = [date: string, words: string, amount: string, state?: string];
/** Imports `rows` as a statement of October of the account of the synthetic bank profile. */
const importRows = async (rows: Row[]) => {
  const s = (v: string) => ({ t: 's' as const, v });
  const table: StatementTable = {
    v: 1,
    sheets: [
      {
        name: 'x',
        rows: [
          ['Data contabile', 'Descrizione', 'Causale', 'Importo', 'Segno', 'Codice', 'Stato'].map(
            s,
          ),
          ...rows.map(([date, words, amount, state]) => [
            { t: 'd' as const, v: date as ISODate },
            s(words),
            null,
            { t: 'n' as const, v: amount },
            null,
            null,
            state === undefined ? null : s(state),
          ]),
        ],
      },
    ],
  };
  const result = await importStatement(
    store,
    {
      accountId: 'acc-sint',
      // Any bytes: only their hash counts.
      fileBytes: new TextEncoder().encode(JSON.stringify(rows)),
      fileName: 'e.csv',
      table,
      period: { from: '2026-10-01' as ISODate, to: '2026-10-31' as ISODate },
    },
    'u-1',
    io().clock,
    io().newId,
  );
  if (result.status !== 'imported') throw new Error(result.status);
  return result;
};
/** The account `acc-sint` of Appartamento Uno, with the synthetic bank profile of the fixtures. */
const syntheticAccount = async (): Promise<void> => {
  await put('bankProfile', JSON.parse(syntheticProfile) as { id: string });
  await put('account', {
    id: 'acc-sint',
    apartmentId: 'apt-1',
    label: 'Conto',
    bankProfileId: 'profilo-sintetico',
  });
};

describe('«Annulla» of the matches of two same-amount bills (review of 30 Dec 2026, I1)', () => {
  const billOf = (id: string, supplier: string, category: string) =>
    put('bill', {
      id,
      apartmentId: 'apt-1',
      category,
      supplier,
      periodStart: '2026-09-01',
      periodEnd: '2026-09-30',
      dueDate: '2026-10-10',
      amount: 5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: `hash-${id}`,
      filePath: `Appartamento Uno/Bollette/${id}.pdf`,
    });
  const who = () => ({ profileId: 'u-1', clock: io().clock, newId: io().newId });
  const run = async () => {
    const result = await runMatch(store, 'u-1', io().clock, io().newId);
    if (result.status !== 'matched') throw new Error(result.status);
    return result;
  };
  /** What the next opening would do, and what «Da rivedere · Movimenti» offers meanwhile. */
  const afterUndo = async () => {
    const { run: next, written } = await planMatch(store);
    if (next.status !== 'matched') throw new Error(next.status);
    const page = await loadMovementsPage(io());
    if (page === 'refused') throw new Error('refused');
    return {
      written: written.length,
      proposals: next.proposals,
      ambiguous: next.ambiguous,
      pending: next.pending.map((p) => p.itemId),
      // The two debits only: the folder of the tests has other movements.
      rows: page.rows
        .filter((r) => r.description.startsWith('SDD '))
        .map((r) => [r.description, r.proposal.kind])
        .sort(),
    };
  };
  // No crossed pair: both bills wait, and each debit is an outgoing to classify.
  const BOTH_WAIT = {
    written: 0,
    proposals: [],
    ambiguous: [],
    pending: ['b-gas', 'b-luce'],
    rows: [
      ['SDD GAS SPA', 'outgoing'],
      ['SDD LUCE SRL', 'outgoing'],
    ],
  };

  beforeEach(syntheticAccount);

  it('matched together by their names, then undone: Robin does not propose them crossed', async () => {
    await billOf('b-luce', 'Luce Srl', 'elettricita');
    await billOf('b-gas', 'Gas Spa', 'gas');
    await importRows([
      ['2026-10-10', 'SDD LUCE SRL', '-50.00'],
      ['2026-10-10', 'SDD GAS SPA', '-50.00'],
    ]);
    const first = await run();
    expect(first).toMatchObject({ written: 2, ambiguous: [] });
    expect(await undoAutomatic(store, first.operationId ?? '', who())).toBe('undone-run');
    expect(await afterUndo()).toEqual(BOTH_WAIT);
  });

  it('matched one at a time over two openings, then both undone: the same', async () => {
    await billOf('b-luce', 'Luce Srl', 'elettricita');
    await importRows([['2026-10-10', 'SDD LUCE SRL', '-50.00']]);
    const first = await run();
    expect(first.written).toBe(1);
    // The other debit comes a day later, so the import does not take it for the first one.
    await billOf('b-gas', 'Gas Spa', 'gas');
    await importRows([['2026-10-11', 'SDD GAS SPA', '-50.00']]);
    const second = await run();
    expect(second.written).toBe(1);
    expect(await undoAutomatic(store, second.operationId ?? '', who())).toBe('undone-run');
    expect(await undoAutomatic(store, first.operationId ?? '', who())).toBe('undone-run');
    expect(await afterUndo()).toEqual(BOTH_WAIT);
  });
});

describe('the rows an import set aside (audit BANK-1)', () => {
  const setAside = async () => {
    const page = await loadMovementsPage(io());
    if (page === 'refused') throw new Error('refused');
    return page.setAside;
  };
  const words = async () =>
    (await loadAll(store, 'transaction', BankTransactionSchema)).records
      .filter((t) => t.accountId === 'acc-sint')
      .map((t) => t.description)
      .sort();
  // The second file overlaps the first: the bank wrote the same debit in other words, and a
  // second debit of the same amount on the same day is a real one.
  const SECOND: Row[] = [
    ['2026-10-10', 'SDD LUCE SRL RIF 0001', '-50.00'],
    ['2026-10-10', 'SDD GAS SPA', '-50.00'],
    ['2026-10-12', 'CANONE CONTO', '-7.00'],
  ];
  const overlapped = async () => {
    await importRows([['2026-10-10', 'SDD LUCE SRL', '-50.00']]);
    return importRows(SECOND);
  };

  beforeEach(syntheticAccount);

  it('lists each undecided row with the stored movement it was held against; none, no list', async () => {
    expect(await setAside()).toEqual([]);
    const second = await overlapped();
    expect(second).toMatchObject({ added: 1, held: 2 });
    const [luce, gas] = second.statement.held;
    expect(await setAside()).toEqual([
      {
        statementId: second.statement.id,
        row: luce?.row,
        reason: 'possible-duplicate',
        apartmentName: 'Appartamento Uno',
        date: '2026-10-10',
        amount: -5000,
        description: 'SDD LUCE SRL RIF 0001',
        twins: [{ description: 'SDD LUCE SRL', excluded: false }],
      },
      {
        statementId: second.statement.id,
        row: gas?.row,
        reason: 'possible-duplicate',
        apartmentName: 'Appartamento Uno',
        date: '2026-10-10',
        amount: -5000,
        description: 'SDD GAS SPA',
        twins: [{ description: 'SDD LUCE SRL', excluded: false }],
      },
    ]);
  });

  it('says when the stored movement a row looks like was excluded by a person (review M5)', async () => {
    await importRows([['2026-10-10', 'SDD LUCE SRL', '-50.00']]);
    const stored = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
      (t) => t.description === 'SDD LUCE SRL',
    );
    expect(await excludeAll(io(), [stored?.id ?? ''], 'privato')).toEqual([]);
    await importRows([['2026-10-10', 'SDD LUCE SRL RIF 0001', '-50.00']]);
    expect((await setAside()).map((r) => r.twins)).toEqual([
      [{ description: 'SDD LUCE SRL', excluded: true }],
    ]);
  });

  describe('one number everywhere (review I2)', () => {
    /** What each place says is waiting among the movements. */
    const figures = async () => {
      const dashboard = await loadDashboard(store, { today: '2026-11-30' as ISODate });
      if (dashboard.status !== 'computed') throw new Error(dashboard.status);
      const model = homeModel({
        apartments: [{ id: 'apt-1', name: 'Appartamento Uno' }],
        dashboard,
      });
      const page = await loadMovementsPage(io());
      if (page === 'refused') throw new Error('refused');
      return {
        // The row «Da rivedere» of the Home, and the card of the apartment.
        home: model.rows.find((r) => r.icon === 'review')?.title,
        card: model.cards[0]?.todo?.find((line) => line.startsWith('Da rivedere')),
        sidebar: model.reviewCount,
        // The tab «Movimenti» before its list is read, and once opened.
        tab: model.review?.movements,
        opened: page.rows.length + page.setAside.length,
      };
    };
    const everywhere = (n: number, words: string) => ({
      home: `${String(n)} ${n === 1 ? 'voce' : 'voci'} da rivedere: ${words}`,
      card: `Da rivedere: ${words}`,
      sidebar: n,
      tab: n,
      opened: n,
    });

    // The two movements of the folder are not to review any more: only what the tests import.
    beforeEach(async () => {
      expect(await excludeAll(io(), ['tx-in', 'tx-out'], 'privato')).toEqual([]);
    });

    it('one row set aside and nothing else: 1 everywhere, then none', async () => {
      await importRows([['2026-10-10', 'SDD LUCE SRL', '-50.00']]);
      const stored = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
        (t) => t.description === 'SDD LUCE SRL',
      );
      await excludeAll(io(), [stored?.id ?? ''], 'privato');
      await importRows([['2026-10-10', 'SDD LUCE SRL RIF 0001', '-50.00']]);
      expect(await figures()).toEqual(everywhere(1, '1 movimento'));
      const [row] = await setAside();
      if (row === undefined) throw new Error('no row');
      expect(await decideSetAside(io(), row, 'exclude')).toEqual({ status: 'done' });
      expect(await figures()).toEqual({ sidebar: 0, tab: 0, opened: 0 });
    });

    it('two movements and two rows set aside: 4 everywhere', async () => {
      await overlapped();
      expect(await figures()).toEqual(everywhere(4, '4 movimenti'));
    });
  });

  it('«Tieni» writes the movement and «Escludi» drops the row: both leave the list', async () => {
    await overlapped();
    const [luce, gas] = await setAside();
    if (luce === undefined || gas === undefined) throw new Error('no rows');
    expect(await decideSetAside(io(), gas, 'keep')).toEqual({ status: 'done' });
    expect(await words()).toEqual(['CANONE CONTO', 'SDD GAS SPA', 'SDD LUCE SRL']);
    // The row kept is now a row of its file: no twin of the other one.
    expect(await setAside()).toEqual([luce]);
    expect(await decideSetAside(io(), luce, 'exclude')).toEqual({ status: 'done' });
    expect(await words()).toEqual(['CANONE CONTO', 'SDD GAS SPA', 'SDD LUCE SRL']);
    expect(await setAside()).toEqual([]);
    const statement = (await loadAll(store, 'statement', StatementSchema)).records.find(
      (x) => x.id === luce.statementId,
    );
    expect(statement?.held.map((h) => h.decision)).toEqual(['exclude', 'keep']);
  });

  it('refuses, as the command line does, a row decided meanwhile or of a statement undone', async () => {
    await overlapped();
    const [luce] = await setAside();
    if (luce === undefined) throw new Error('no rows');
    await decideSetAside(io(), luce, 'exclude');
    const refused = { status: 'refused', reason: 'not-decidable' };
    expect(await decideSetAside(io(), luce, 'keep')).toEqual(refused);
    expect(await decideSetAside(io(), { ...luce, statementId: 'nessuno' }, 'keep')).toEqual(
      refused,
    );
    expect(await words()).toEqual(['CANONE CONTO', 'SDD LUCE SRL']);
  });

  it('the undecided rows of a statement undone are not listed, and deciding one drawn before is refused', async () => {
    const second = await overlapped();
    const [, gas] = await setAside();
    if (gas === undefined) throw new Error('no rows');
    const who = { profileId: 'u-1', clock: io().clock, newId: io().newId };
    expect(await undoAutomatic(store, second.operationId, who)).toBe('undone-statement');
    expect(await setAside()).toEqual([]);
    expect(await decideSetAside(io(), gas, 'keep')).toEqual({
      status: 'refused',
      reason: 'not-decidable',
    });
    expect(await words()).toEqual(['SDD LUCE SRL']);
  });

  it('writes nothing in a folder of an older data format: the error goes to the screen', async () => {
    await overlapped();
    const [, gas] = await setAside();
    if (gas === undefined) throw new Error('no rows');
    await store.writeJsonAtomic(WORKSPACE_PATH, {
      workspaceId: 'ws-1',
      name: 'Gruppo',
      schemaVersion: DATA_FORMAT - 1,
      minAppVersion: '0.1.0',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    await expect(decideSetAside(io(), gas, 'keep')).rejects.toBeInstanceOf(OlderFormatError);
    expect(await words()).toEqual(['CANONE CONTO', 'SDD LUCE SRL']);
    expect(await setAside()).toHaveLength(2);
  });

  it('a decision has no «Annulla» in «Cronologia»: undoing the import takes it back, and the file imported again asks again', async () => {
    await overlapped();
    const [luce, gas] = await setAside();
    if (luce === undefined || gas === undefined) throw new Error('no rows');
    await decideSetAside(io(), gas, 'keep');
    await decideSetAside(io(), luce, 'exclude');
    const ops = await recentOperations(store);
    expect(
      ops.filter((o) => o.summary.startsWith('Movimento dell’estratto')).map((o) => o.undoable),
    ).toEqual([false, false]);
    // Newest first: the import of the second file.
    const imported = ops.find((o) => o.summary.startsWith('Importato un estratto conto'));
    expect(imported?.undoable).toBe(true);
    const who = { profileId: 'u-1', clock: io().clock, newId: io().newId };
    expect(await undoAutomatic(store, imported?.id ?? '', who)).toBe('undone-statement');
    // The statement is gone with the movement kept from it: nothing of it is listed.
    expect(await words()).toEqual(['SDD LUCE SRL']);
    expect(await setAside()).toEqual([]);
    await importRows(SECOND);
    expect((await setAside()).map((r) => r.description)).toEqual([
      'SDD LUCE SRL RIF 0001',
      'SDD GAS SPA',
    ]);
  });

  it('a row not booked yet is listed with nothing to compare, and leaves by itself once a later statement brings it booked', async () => {
    const first = await importRows([
      ['2026-10-05', 'PAGAMENTO CARTA', '-10.00', 'Prenotato'],
      ['2026-10-07', 'CANONE CONTO', '-1.00'],
    ]);
    expect(await setAside()).toEqual([
      {
        statementId: first.statement.id,
        row: first.statement.held[0]?.row,
        reason: 'pending',
        apartmentName: 'Appartamento Uno',
        date: '2026-10-05',
        amount: -1000,
        description: 'PAGAMENTO CARTA',
        twins: [],
      },
    ]);
    // The same words, booked: the later file writes the movement; the first statement still
    // holds its row undecided, and there is nothing left to decide.
    const later = await importRows([
      ['2026-10-05', 'PAGAMENTO CARTA', '-10.00'],
      ['2026-10-07', 'CANONE CONTO', '-1.00'],
      ['2026-10-08', 'SDD ACQUA SPA', '-2.00'],
    ]);
    expect(later).toMatchObject({ added: 2, alreadyKnown: 1, held: 0 });
    expect(await setAside()).toEqual([]);
  });
});

describe('a transfer between two accounts of the group (plan 47)', () => {
  const IBAN_1 = 'IT52A9999999999000000000001';
  const IBAN_2 = 'IT29B9999999999000000000002';
  const leg = (id: string, account: 1 | 2, date: string, amount: number) =>
    put('transaction', {
      id,
      apartmentId: `apt-${String(account)}`,
      accountId: `acc-${String(account)}`,
      date,
      amount,
      description: 'GIROCONTO',
      statementHash: `h${String(account)}`,
      counterparty: { name: 'Conto del gruppo', iban: account === 1 ? IBAN_2 : IBAN_1 },
    });
  const rowOf = async (transactionId: string) => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    return rows.find((r) => r.transactionId === transactionId);
  };
  const giro = async (transactionId = 'tx-g-out') => {
    const row = await rowOf(transactionId);
    if (row?.proposal.kind !== 'transfer') throw new Error('no transfer');
    return { ...row, proposal: row.proposal };
  };
  /** What the second apartment owes the first, or the other way (below zero). */
  const owedByTwo = async () => {
    const balances = await loadAccountBalances(store);
    if (balances.status !== 'computed') throw new Error('refused');
    const [pair] = balances.pairs;
    return pair === undefined ? 0 : pair.debtorApartmentId === 'apt-2' ? pair.amount : -pair.amount;
  };
  const who = () => ({ profileId: 'u-1', clock: io().clock, newId: io().newId });

  beforeEach(async () => {
    await put('apartment', {
      id: 'apt-2',
      name: 'Appartamento Due',
      locatore: 'L',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    });
    for (const [n, iban] of [
      [1, IBAN_1],
      [2, IBAN_2],
    ] as const) {
      await put('account', {
        id: `acc-${String(n)}`,
        apartmentId: `apt-${String(n)}`,
        label: 'Conto',
        bankProfileId: 'bp',
        iban,
      });
    }
    await leg('tx-g-out', 2, '2026-11-18', -36200);
  });

  it('is a row of its own, with the two accounts, the other movement and the reason', async () => {
    await leg('tx-g-in', 1, '2026-11-19', 36200);
    const before = fs.files.size;
    expect((await giro()).proposal).toEqual({
      kind: 'transfer',
      id: 'p-giro-tx-g-out',
      reason: 'new-pair',
      from: 'Appartamento Due · Conto',
      to: 'Appartamento Uno · Conto',
      legs: [{ id: 'tx-g-in', date: '2026-11-19', description: 'GIROCONTO' }],
      sameFlat: false,
      manual: [],
    });
    expect(fs.files.size).toBe(before);
  });

  it('the incoming side alone is a row too, never a transfer «da chi?» of the income', async () => {
    // Only the incoming side is in a statement.
    await store.writeJsonAtomic(recordPath('transaction', 'tx-g-out'), {
      v: 1,
      rev: 2,
      id: 'tx-g-out',
      deleted: true,
      apartmentId: 'apt-2',
      accountId: 'acc-2',
      date: '2026-11-18',
      amount: -36200,
      description: 'GIROCONTO',
      statementHash: 'h2',
    });
    await leg('tx-g-in', 1, '2026-11-01', 36200);
    const dry = await runReconciliation(store, 'u-1', io().clock, io().newId, { dryRun: true });
    if (dry.status !== 'reconciled') throw new Error('refused');
    expect(dry.income.proposals.map((p) => p.transactionId)).toEqual(['tx-in']);
    expect((await giro('tx-g-in')).proposal).toMatchObject({
      from: 'Appartamento Due · Conto',
      to: 'Appartamento Uno · Conto',
      legs: [],
    });
    // The income of the tenants is asked about as before.
    expect((await rowOf('tx-in'))?.proposal.kind).toBe('income');
  });

  it('confirmed as a repayment it moves the balance between the two; as «altro» it does not', async () => {
    expect(await owedByTwo()).toBe(0);
    expect(
      await confirmGiro(io(), await giro(), { purpose: 'altro', rememberPair: false }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect(await owedByTwo()).toBe(0);
    expect(await rowOf('tx-g-out')).toBeUndefined();
    await leg('tx-g-out-2', 2, '2026-11-20', -10000);
    // «Solo questa volta»: the pair is not automatic, the next one asks again.
    expect(await autoReconcile(io())).toMatchObject({ other: 0 });
    expect(
      await confirmGiro(io(), await giro('tx-g-out-2'), { purpose: 'saldo', rememberPair: true }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    // The second gave back 100: the first now owes it that much.
    expect(await owedByTwo()).toBe(-10000);
    // Remembered: the next one, same accounts and direction, is written alone.
    await leg('tx-g-out-3', 2, '2026-11-22', -5000);
    expect(await autoReconcile(io())).toMatchObject({ other: 1 });
    expect(await owedByTwo()).toBe(-15000);
    // Plan 64: taken back, it is asked again and never written alone.
    const run = (await recentOperations(store)).find((o) => o.automatic && o.undoable);
    expect(await undoAutomatic(store, run?.id ?? '', who())).toBe('undone-run');
    expect(await owedByTwo()).toBe(-10000);
    expect((await giro('tx-g-out-3')).proposal.reason).toBe('undone');
    expect(await autoReconcile(io())).toMatchObject({ other: 0 });
  });

  it('with several movements on the other account the person says which, or none', async () => {
    await leg('tx-g-in-a', 1, '2026-11-18', 36200);
    await leg('tx-g-in-b', 1, '2026-11-19', 36200);
    const row = await giro();
    expect([row.proposal.reason, row.proposal.legs.map((l) => l.id)]).toEqual([
      'several-legs',
      ['tx-g-in-a', 'tx-g-in-b'],
    ]);
    expect(
      await confirmGiro(io(), row, {
        purpose: 'saldo',
        otherLegId: 'tx-nessuno',
        rememberPair: false,
      }),
    ).toEqual({ status: 'refused', reason: 'leg-not-allowed' });
    expect(
      await confirmGiro(io(), row, {
        purpose: 'saldo',
        otherLegId: 'tx-g-in-b',
        rememberPair: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
  });

  it('says when a repayment by hand of the same amount is already there', async () => {
    const manual = (fromAccountId: string, toAccountId: string, amount: number) =>
      recordManualTransfer(
        store,
        {
          fromAccountId,
          toAccountId,
          amount: amount as Cents,
          // More than 5 days off: within them it takes the movement (#43).
          date: '2026-11-10' as ISODate,
          purpose: 'saldo',
        },
        'u-1',
        io().clock,
        io().newId,
      );
    await manual('acc-2', 'acc-1', 36200);
    // Another amount, or the other way: not this money.
    await manual('acc-2', 'acc-1', 100);
    await manual('acc-1', 'acc-2', 36200);
    // Nor a transfer by hand that is no repayment.
    await recordManualTransfer(
      store,
      {
        fromAccountId: 'acc-2',
        toAccountId: 'acc-1',
        amount: 36200 as Cents,
        date: '2026-11-10' as ISODate,
        purpose: 'altro',
      },
      'u-1',
      io().clock,
      io().newId,
    );
    expect((await giro()).proposal.manual).toEqual(['2026-11-10']);
  });

  it('refuses a proposal that changed since the page was drawn', async () => {
    await leg('tx-g-in', 1, '2026-11-19', 36200);
    const row = await giro();
    expect(await excludeAll(io(), ['tx-g-in'], 'doppione')).toEqual([]);
    expect(await confirmGiro(io(), row, { purpose: 'saldo', rememberPair: true })).toEqual({
      status: 'refused',
      reason: 'unknown-proposal',
    });
    const rent = await rowOf('tx-in');
    if (rent === undefined) throw new Error('no row');
    expect(await confirmGiro(io(), rent, { purpose: 'saldo', rememberPair: true })).toEqual({
      status: 'refused',
      reason: 'not-transfer',
    });
  });

  it('a confirmation is taken back from «Cronologia»: the transfer is to confirm again', async () => {
    await confirmGiro(io(), await giro(), { purpose: 'saldo', rememberPair: true });
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(op?.summary).toBe('Confermato un giroconto.');
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(store, op.id, who())).toBe('undone-giro');
    expect((await giro()).proposal.reason).toBe('new-pair');
    expect(await owedByTwo()).toBe(0);
  });

  it('once Robin tied the other movement to it, the undo is refused in its own words', async () => {
    await confirmGiro(io(), await giro(), { purpose: 'saldo', rememberPair: true });
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    if (op === undefined) throw new Error('no operation');
    // The statement of the other account comes in: the transfer gets its other side.
    await leg('tx-g-in', 1, '2026-11-19', 36200);
    // Written by Robin, and counted in what it says at the opening.
    expect(await autoReconcile(io())).toMatchObject({ other: 1 });
    expect(await rowOf('tx-g-in')).toBeUndefined();
    expect(await undoAutomatic(store, op.id, who())).toBe('refused-giro');
    expect(undoWrote('refused-giro')).toBe(false);
    expect(await owedByTwo()).toBe(-36200);
    // Its purpose changes from its row all the same (R-G9), and the change is undone there.
    const offered = (await recentOperations(store)).find((o) => o.id === op.id)?.transfer;
    expect(offered).toEqual({ id: expect.any(String), purpose: 'saldo' });
    if (offered === undefined) throw new Error('not offered');
    expect(await changeTransferPurpose(store, offered.id, 'saldo', who())).toEqual({
      ok: false,
      text: 'Il giroconto ha già questo scopo.',
    });
    // The pair is remembered: the next transfers take the new purpose, and it says so.
    expect(await changeTransferPurpose(store, offered.id, 'altro', who())).toEqual({
      ok: true,
      text: 'Scopo cambiato. Questi due conti sono ricordati: anche i prossimi giroconti tra loro, in questo verso, si registreranno da soli con questo scopo. Quelli che Robin ha già registrato da solo restano con lo scopo di prima. Si annulla da qui.',
    });
    expect(await changeTransferPurpose(store, 'tr-nessuno', 'altro', who())).toEqual({
      ok: false,
      text: 'Non si può cambiare: il giroconto non c’è più o non è più confermato a mano. Ricarica la pagina.',
    });
    expect(await owedByTwo()).toBe(0);
    const list = await recentOperations(store);
    const changed = list.find((o) => o.summary.startsWith('Cambiato lo scopo'));
    // The newest row of the transfer offers it, the confirmation no longer.
    expect(changed?.transfer).toEqual({ id: offered.id, purpose: 'altro' });
    expect(list.find((o) => o.id === op.id)?.transfer).toBeUndefined();
    if (changed === undefined) throw new Error('no change');
    expect(await undoAutomatic(store, changed.id, who())).toBe('undone-purpose');
    expect(await owedByTwo()).toBe(-36200);
    expect(await undoAutomatic(store, changed.id, who())).toBe('refused-already');
  });

  it('a pair just remembered: the others waiting are written at the next opening, not at the click', async () => {
    await leg('tx-g-out-2', 2, '2026-11-20', -10000);
    expect(await confirmGiro(io(), await giro(), { purpose: 'saldo', rememberPair: true })).toEqual(
      {
        status: 'done',
        undo: [expect.any(String)],
      },
    );
    // Automatic from now on, so no longer asked about; written when Robin opens.
    expect(await rowOf('tx-g-out-2')).toBeUndefined();
    expect(await owedByTwo()).toBe(-36200);
    expect(await autoReconcile(io())).toMatchObject({ other: 1 });
    expect(await owedByTwo()).toBe(-46200);
  });

  it('between two accounts of one apartment the row says so', async () => {
    await put('account', {
      id: 'acc-1b',
      apartmentId: 'apt-1',
      label: 'Deposito',
      bankProfileId: 'bp',
      iban: 'IT85X0542811101000000000301',
    });
    await put('transaction', {
      id: 'tx-own',
      apartmentId: 'apt-1',
      accountId: 'acc-1',
      date: '2026-11-21',
      amount: -5000,
      description: 'GIROCONTO',
      statementHash: 'h1',
      counterparty: { name: 'Deposito', iban: 'IT85X0542811101000000000301' },
    });
    expect((await giro('tx-own')).proposal).toMatchObject({
      from: 'Appartamento Uno · Conto',
      to: 'Appartamento Uno · Deposito',
      sameFlat: true,
    });
    expect((await giro()).proposal.sameFlat).toBe(false);
  });

  it('the other movement come late is asked, and completes the transfer (plan 67)', async () => {
    await confirmGiro(io(), await giro(), { purpose: 'saldo', rememberPair: true });
    expect(await owedByTwo()).toBe(-36200);
    // Six days after, and the pair is remembered: never a second transfer by itself.
    await leg('tx-g-in', 1, '2026-11-24', 36200);
    expect(await autoReconcile(io())).toMatchObject({ other: 0 });
    const late = await giro('tx-g-in');
    expect(late.proposal).toMatchObject({ reason: 'late-leg', completes: { date: '2026-11-18' } });
    await confirmGiro(io(), late, { purpose: 'saldo', rememberPair: true });
    expect(await owedByTwo()).toBe(-36200);
  });
});

describe('an outgoing to classify (plan 48)', () => {
  const debit = (id: string, date: string, amount: number, extra: Record<string, unknown> = {}) =>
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
  const rowOf = async (transactionId: string) => {
    const rows = await loadMovements(io());
    if (rows === 'refused') throw new Error('refused');
    return rows.find((r) => r.transactionId === transactionId);
  };
  const expense = async (transactionId = 'tx-out') => {
    const row = await rowOf(transactionId);
    if (row?.proposal.kind !== 'outgoing')
      throw new Error(`no outgoing: ${String(row?.proposal.kind)}`);
    return { ...row, proposal: row.proposal };
  };
  const balances = async () => {
    const result = await loadAccountBalances(store);
    if (result.status !== 'computed') throw new Error('refused');
    return result;
  };
  const who = () => ({ profileId: 'u-1', clock: io().clock, newId: io().newId });
  const FIRM = { counterparty: { name: 'Termoidraulica Alfa' } };

  beforeEach(async () => {
    await put('apartment', {
      id: 'apt-2',
      name: 'Appartamento Due',
      locatore: 'L',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    });
  });

  it('is a row with its reason, the apartments it may be of, and whether it can be remembered', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    const before = fs.files.size;
    expect((await expense()).proposal).toEqual({
      kind: 'outgoing',
      id: 'p-uscita-tx-out',
      f24: false,
      reason: 'no-counterparty',
      apartments: [
        { id: 'apt-2', name: 'Appartamento Due' },
        { id: 'apt-1', name: 'Appartamento Uno' },
      ],
      // No counterparty: the core has nothing to save a rule on.
      canRemember: false,
      toTenant: false,
      tenants: [
        {
          id: 't-1',
          name: 'Inquilina Uno',
          months: ['2026-11', '2026-10', '2026-09'],
          credits: [],
        },
      ],
    });
    expect((await expense('tx-firm')).proposal).toMatchObject({
      reason: 'new-counterparty',
      canRemember: true,
      toTenant: false,
    });
    expect(fs.files.size).toBe(before);
  });

  it('says when the counterparty is the account of a tenant: no rule, maybe a payment to them', async () => {
    const iban = 'IT58X0542811101000000000302';
    await put('payer', {
      id: 'payer-1',
      key: `iban:${iban}`,
      tenantId: 't-1',
      validFrom: '2026-09-01',
      source: 'confirmed',
    });
    await debit('tx-back', '2026-11-13', -50000, { counterparty: { name: 'Inquilina Uno', iban } });
    expect((await expense('tx-back')).proposal).toMatchObject({
      canRemember: false,
      toTenant: true,
    });
  });

  it('classified for another apartment it is owed in the balance between accounts; for its own it is not', async () => {
    expect(
      await confirmExpense(io(), await expense(), {
        kind: 'altro',
        apartmentId: 'apt-1',
        rememberRule: true,
        f24: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect((await balances()).pairs).toEqual([]);
    expect(await rowOf('tx-out')).toBeUndefined();
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    expect(
      await confirmExpense(io(), await expense('tx-firm'), {
        kind: 'altro',
        apartmentId: 'apt-2',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect(
      (await balances()).pairs.map((p) => [p.debtorApartmentId, p.creditorApartmentId, p.amount]),
    ).toEqual([['apt-2', 'apt-1', 12000]]);
  });

  it('an F24 of its own apartment is no item to clear (#46); of another it counts in full', async () => {
    await debit('tx-f24', '2026-06-16', -80000, FIRM);
    // Whatever kind and «ricorda» the panel held: an F24 is `tasse`, and leaves no rule.
    expect(
      await confirmExpense(io(), await expense(), {
        kind: 'altro',
        apartmentId: 'apt-1',
        rememberRule: true,
        f24: true,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    const own = await balances();
    expect([own.pairs, own.toSplit.map((t) => t.transactionId)]).toEqual([[], []]);
    expect(
      await confirmExpense(io(), await expense('tx-f24'), {
        kind: 'tasse',
        apartmentId: 'apt-2',
        rememberRule: true,
        f24: true,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    const other = await balances();
    expect(other.pairs.map((p) => [p.debtorApartmentId, p.amount, p.items[0]?.kind])).toEqual([
      ['apt-2', 80000, 'f24'],
    ]);
    expect((await loadAll(store, 'movementRule', MovementRuleSchema)).records).toEqual([]);
  });

  it('a counterparty remembered: the next one is classified alone, and that is undone from «Cronologia»', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    expect(
      await confirmExpense(io(), await expense('tx-firm'), {
        kind: 'altro',
        apartmentId: 'apt-2',
        rememberRule: true,
        f24: false,
      }),
    ).toEqual({ status: 'done', remembered: true, undo: [expect.any(String)] });
    await debit('tx-firm-2', '2026-11-20', -3000, FIRM);
    // Covered by the rule: no longer asked about, written when Robin opens.
    expect(await rowOf('tx-firm-2')).toBeUndefined();
    expect(await autoReconcile(io())).toMatchObject({ other: 1 });
    expect((await balances()).pairs[0]?.amount).toBe(15000);
    const run = (await recentOperations(store)).find((o) => o.automatic && o.undoable);
    expect(run?.summary).toMatch(/^Classificate le uscite/);
    if (run === undefined) throw new Error('no run');
    expect(await undoAutomatic(store, run.id, who())).toBe('undone-run');
    // Back in the list, never automatic again; the first one stays as the person confirmed it.
    expect((await expense('tx-firm-2')).proposal.reason).toBe('undone');
    expect((await balances()).pairs[0]?.amount).toBe(12000);
    expect(await autoReconcile(io())).toMatchObject({ other: 0 });
    expect((await recentOperations(store)).find((o) => o.id === run.id)?.undoable).toBe(false);
    expect(await undoAutomatic(store, run.id, who())).toBe('refused-run');
  });

  it('a confirmation is taken back from «Cronologia»: the row and no rule, as before', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'utenze',
      apartmentId: 'apt-2',
      rememberRule: true,
      f24: false,
    });
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(op?.summary).toBe(
      "Classificata un'uscita di € 120,00 del 2026-11-13 come Utenze per Appartamento Due.",
    );
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(store, op.id, who())).toBe('undone-class');
    expect((await expense('tx-firm')).proposal.reason).toBe('new-counterparty');
    expect((await loadAll(store, 'movementRule', MovementRuleSchema)).records).toEqual([]);
    expect((await balances()).pairs).toEqual([]);
  });

  it('a classification held by a paid item or a recovery says so, not the rule (plan 84, R-G24)', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'altro',
      apartmentId: 'apt-2',
      rememberRule: false,
      f24: false,
    });
    const [confirmed] = (await recentOperations(store)).filter((o) => o.undoable);
    if (confirmed === undefined) throw new Error('no operation');
    await put('payable', {
      id: 'scad-1',
      apartmentId: 'apt-2',
      kind: 'bollo',
      dueDate: '2026-11-30',
      paid: { date: '2026-11-13', transactionId: 'tx-firm' },
    });
    expect(await undoAutomatic(store, confirmed.id, who())).toBe('refused-class-payable');
    await put('payable', {
      id: 'scad-1',
      apartmentId: 'apt-2',
      kind: 'bollo',
      dueDate: '2026-11-30',
      deleted: true,
    });
    await put('tenantRecovery', {
      id: 'rec-1',
      apartmentId: 'apt-2',
      transactionId: 'tx-firm',
      amount: 12000,
      date: '2026-11-13',
      shares: [{ tenantId: 't-1', amount: 12000 }],
      status: 'da-recuperare',
    });
    expect(await undoAutomatic(store, confirmed.id, who())).toBe('refused-class-recovery');
  });

  it('a classification whose rule worked since is taken back with what the rule wrote, in one click (#41)', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'altro',
      apartmentId: 'apt-2',
      rememberRule: true,
      f24: false,
    });
    const [confirmed] = (await recentOperations(store)).filter((o) => o.undoable);
    await debit('tx-firm-2', '2026-11-20', -3000, FIRM);
    await debit('tx-firm-3', '2026-11-21', -3100, FIRM);
    await autoReconcile(io());
    if (confirmed === undefined) throw new Error('no operations');
    const said = await undoAutomatic(store, confirmed.id, who());
    expect(said).toBe('undone-class-rule-2');
    expect(undoWrote(said)).toBe(true);
    expect(undoText(said)).toContain('Tornano da classificare anche le 2 uscite');
    expect(await undoAutomatic(store, confirmed.id, who())).toBe('refused-class-change');
    expect((await loadAll(store, 'movementRule', MovementRuleSchema)).records).toEqual([]);
    expect((await loadAll(store, 'movementClass', MovementClassSchema)).records).toEqual([]);
    expect((await expense('tx-firm-2')).proposal.reason).toBe('new-counterparty');
    expect((await balances()).pairs).toEqual([]);
  });

  it('a rule class changed by hand since holds the confirmation: the text points at that change (final review I1)', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'altro',
      apartmentId: 'apt-2',
      rememberRule: true,
      f24: false,
    });
    const [confirmed] = (await recentOperations(store)).filter((o) => o.undoable);
    await debit('tx-firm-2', '2026-11-20', -3000, FIRM);
    await autoReconcile(io());
    const cls = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
      (c) => c.transactionId === 'tx-firm-2',
    );
    if (confirmed === undefined || cls === undefined) throw new Error('no data');
    const path = recordPath('movementClass', cls.id);
    await commitChange(
      store,
      {
        profileId: 'u-1',
        kind: 'f24.reassign',
        summary: 'x',
        changes: [{ path, before: cls, after: { ...cls, apartmentId: 'apt-1', rev: cls.rev + 1 } }],
      },
      io().clock,
      io().newId,
    );
    const said = await undoAutomatic(store, confirmed.id, who());
    expect(said).toBe('refused-class');
    expect(undoText(said)).toBe(
      'Non si può annullare: un’uscita che Robin aveva classificato con la regola ricordata qui è stata cambiata dopo (per esempio con «Cambia appartamento»). Annulla prima quella modifica da Cronologia, poi riprova.',
    );
  });

  it('a confirmation or a rejection whose undo would change a closed period says so (final review M2)', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'altro',
      apartmentId: 'apt-2',
      rememberRule: true,
      f24: false,
    });
    const [confirmed] = (await recentOperations(store)).filter((o) => o.undoable);
    if (confirmed === undefined) throw new Error('no operation');
    undoByHand.mockResolvedValueOnce({ status: 'refused', reason: 'closed-period' });
    expect(await undoAutomatic(store, confirmed.id, who())).toBe('refused-closed');
  });

  describe('paid to a tenant (plan 54)', () => {
    const payments = async () =>
      (await loadAll(store, 'payment', PaymentSchema)).records.filter(
        (p) => p.transactionId === 'tx-firm',
      );

    it('offers the tenants of the apartment of the account, never for an F24', async () => {
      await put('tenant', { id: 't-2', name: 'Altro Appartamento' });
      await put('tenancy', {
        id: 'ten-2',
        apartmentId: 'apt-2',
        tenantId: 't-2',
        from: '2026-09',
        monthlyRent: 40000,
        monthlyForfait: 8000,
      });
      // Came over a year before: every month between, newest first.
      await put('tenant', { id: 't-3', name: 'Anna Prima' });
      await put('tenancy', {
        id: 'ten-3',
        apartmentId: 'apt-1',
        tenantId: 't-3',
        from: '2025-11',
        to: '2026-01',
        monthlyRent: 40000,
        monthlyForfait: 8000,
      });
      const { tenants } = (await expense()).proposal;
      expect(tenants.map((t) => [t.id, t.months.length, t.months.at(-1)])).toEqual([
        // Left in January: not the months after it, where no settlement has that tenant.
        ['t-3', 3, '2025-11'],
        ['t-1', 3, '2026-09'],
      ]);
      expect(tenants[0]?.months).toEqual(['2026-01', '2025-12', '2025-11']);
      await put('bankProfile', {
        id: 'bp',
        bank: 'Banca di prova',
        validFrom: '2020-01-01',
        container: 'csv',
        header: { allOf: ['Data'] },
        columns: { date: 'Data', description: ['Causale'], amount: 'Importo' },
        dateFormat: 'DD/MM/YYYY',
        f24Pattern: '^PAGAMENTO F24',
      });
      await debit('tx-tax', '2026-06-16', -80000, { description: 'PAGAMENTO F24' });
      const tax = await expense('tx-tax');
      expect([tax.proposal.id, tax.proposal.tenants]).toEqual(['p-f24-tx-tax', []]);
    });

    it('offers no month after the end of the contract of a stay left open', async () => {
      const contract = (id: string, start: string, end: string, tenancyIds: string[]) =>
        put('contract', {
          id,
          apartmentId: 'apt-1',
          type: '1+1',
          start,
          end,
          settlement: 'annuale',
          tenancyIds,
        });
      await contract('c-1', '2025-10', '2026-09', ['ten-1']);
      await contract('c-2', '2026-10', '2027-09', []);
      expect((await expense()).proposal.tenants.map((t) => [t.id, t.months])).toEqual([
        ['t-1', ['2026-09']],
      ]);
    });

    it('writes one negative payment, and Cronologia takes it back', async () => {
      await debit('tx-firm', '2026-11-13', -12000, FIRM);
      const row = await expense('tx-firm');
      expect(await confirmTenantPayment(io(), row, { tenantId: 't-9', kind: 'caparra' })).toEqual({
        status: 'refused',
        reason: 'tenant-not-allowed',
      });
      expect(
        await confirmTenantPayment(io(), row, {
          tenantId: 't-1',
          kind: 'rimborso',
          month: '2026-10' as never,
        }),
      ).toEqual({ status: 'refused', reason: 'no-rent-credit' });
      expect(await payments()).toEqual([]);
      expect(
        await confirmTenantPayment(io(), row, {
          tenantId: 't-1',
          kind: 'conguaglio',
          month: '2026-10' as never,
        }),
      ).toEqual({ status: 'done', undo: [expect.any(String)] });
      expect(await payments()).toMatchObject([
        {
          tenantId: 't-1',
          kind: 'conguaglio',
          forMonth: '2026-10',
          amount: -12000,
          confirmed: true,
        },
      ]);
      expect(await rowOf('tx-firm')).toBeUndefined();
      // Gone since: refused, nothing written twice.
      expect(await confirmTenantPayment(io(), row, { tenantId: 't-1', kind: 'caparra' })).toEqual({
        status: 'refused',
        reason: 'unknown-proposal',
      });
      const [op] = (await recentOperations(store)).filter((o) => o.undoable);
      expect(await undoAutomatic(store, op?.id ?? '', who())).toBe('undone-tenant-payment');
      expect(await payments()).toEqual([]);
      expect(await rowOf('tx-firm')).toBeDefined();
      expect(await undoAutomatic(store, op?.id ?? '', who())).toBe('refused-tenant-payment');
      expect(undoWrote('refused-tenant-payment')).toBe(false);
      // A deposit goes with the month of the movement.
      await confirmTenantPayment(io(), await expense('tx-firm'), {
        tenantId: 't-1',
        kind: 'caparra',
      });
      expect(await payments()).toMatchObject([{ kind: 'caparra', forMonth: '2026-11' }]);
    });

    it('refunds rent paid in excess, in the month that has the credit', async () => {
      // Left in October after paying that month too much.
      await put('tenancy', {
        id: 'ten-1',
        apartmentId: 'apt-1',
        tenantId: 't-1',
        from: '2026-09',
        to: '2026-10',
        monthlyRent: 40000,
        monthlyForfait: 8000,
      });
      await put('payment', {
        id: 'pay-extra',
        apartmentId: 'apt-1',
        tenantId: 't-1',
        date: '2026-10-05',
        amount: 108000,
        confirmed: true,
        kind: 'canone',
        forMonth: '2026-10',
        source: 'manual',
      });
      await debit('tx-firm', '2026-11-13', -12000, FIRM);
      const row = await expense('tx-firm');
      expect(row.proposal.tenants[0]?.credits).toEqual([{ month: '2026-10', amount: 12000 }]);
      expect(
        await confirmTenantPayment(io(), row, {
          tenantId: 't-1',
          kind: 'rimborso',
          month: '2026-10' as never,
        }),
      ).toEqual({ status: 'done', undo: [expect.any(String)] });
      expect(await payments()).toMatchObject([
        { kind: 'canone', forMonth: '2026-10', amount: -12000 },
      ]);
    });
  });

  it('lists an outgoing classified «Utenze» without a bill as a missing document (plan 80)', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    // Paid from the account of apartment 1 for apartment 2: the notice names where it goes.
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'utenze',
      apartmentId: 'apt-2',
      rememberRule: false,
      f24: false,
    });
    const page = await loadMovementsPage(io());
    if (page === 'refused') throw new Error('refused');
    expect(page.rows.some((r) => r.transactionId === 'tx-firm')).toBe(false);
    expect(page.missing).toEqual([
      expect.objectContaining({ transactionId: 'tx-firm', date: '2026-11-13', amount: -12000 }),
    ]);
    expect(page.missing[0]?.apartmentName).toBe('Appartamento Due');
  });

  it('a later classification that changed the rule holds the first one, in the ordinary words', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    const pick = (kind: 'altro' | 'utenze') => ({
      kind,
      apartmentId: 'apt-2',
      rememberRule: true,
      f24: false,
    });
    await confirmExpense(io(), await expense('tx-firm'), pick('altro'));
    const [first] = (await recentOperations(store)).filter((o) => o.undoable);
    await debit('tx-firm-2', '2026-11-20', -3000, FIRM);
    await autoReconcile(io());
    const run = (await recentOperations(store)).find((o) => o.automatic && o.undoable);
    if (first === undefined || run === undefined) throw new Error('no operations');
    await undoAutomatic(store, run.id, who());
    // The second one, back in the list, classified another way: the rule of the first is closed.
    expect(await confirmExpense(io(), await expense('tx-firm-2'), pick('utenze'))).toEqual({
      status: 'done',
      remembered: true,
      undo: [expect.any(String)],
    });
    // No class of the rule is live: it is the later change that holds it.
    expect(await undoAutomatic(store, first.id, who())).toBe('refused-class-change');
  });

  it('an automatic match is taken back: the debit is to classify, the bill waits (plan 64)', async () => {
    await put('bill', {
      id: 'b-1',
      apartmentId: 'apt-1',
      category: 'elettricita',
      supplier: 'Fornitore Luce',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      dueDate: '2026-11-10',
      amount: 5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b-1',
      filePath: 'Appartamento Uno/Bollette/b-1.pdf',
    });
    await debit('tx-luce', '2026-11-10', -5000, { description: 'ADDEBITO FORNITORE LUCE' });
    expect(await autoReconcile(io())).toMatchObject({ matched: 1 });
    const run = (await recentOperations(store)).find((o) => o.automatic && o.undoable);
    expect(run?.summary).toMatch(/^Abbinate le voci/);
    expect(await undoAutomatic(store, run?.id ?? '', who())).toBe('undone-run');
    expect((await recentOperations(store)).find((o) => o.id === run?.id)?.undoable).toBe(false);
    expect((await expense('tx-luce')).proposal.reason).toBe('undone');
    expect(await autoReconcile(io())).toMatchObject({ matched: 0, other: 0 });
  });

  it('classified by hand, the debit is matched to a bill registered after only by a person (plan 65)', async () => {
    await debit('tx-luce', '2026-11-10', -5000, { description: 'ADDEBITO FORNITORE LUCE' });
    await confirmExpense(io(), await expense('tx-luce'), {
      kind: 'utenze',
      apartmentId: 'apt-1',
      rememberRule: false,
      f24: false,
    });
    await put('bill', {
      id: 'b-1',
      apartmentId: 'apt-1',
      category: 'elettricita',
      supplier: 'Fornitore Luce',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      dueDate: '2026-11-10',
      amount: 5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b-1',
      filePath: 'Appartamento Uno/Bollette/b-1.pdf',
    });
    // Robin does not match it alone; «Abbina» takes the place of the class.
    expect(await autoReconcile(io())).toMatchObject({ matched: 0 });
    const row = await rowOf('tx-luce');
    if (row === undefined) throw new Error('no row');
    expect(row.proposal).toMatchObject({
      kind: 'match',
      reason: 'classified',
      replacesClass: true,
    });
    // With «Abbina» on its row it is not also a missing document (plan 80).
    const page = await loadMovementsPage(io());
    expect(page !== 'refused' && page.missing).toEqual([]);
    expect(await confirmBill(io(), row)).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect(await rowOf('tx-luce')).toBeUndefined();
    // «Annulla» gives the class back.
    const [confirmed] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, confirmed?.id ?? '', who())).toBe('undone-match');
    expect((await rowOf('tx-luce'))?.proposal).toMatchObject({ replacesClass: true });
    expect(await undoAutomatic(store, confirmed?.id ?? '', who())).toBe('refused-match');
  });

  it('a credit note is matched with its sign', async () => {
    await put('bill', {
      id: 'b-nc',
      apartmentId: 'apt-1',
      category: 'elettricita',
      supplier: 'Fornitore Luce',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      dueDate: '2026-11-10',
      amount: -5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b-nc',
      filePath: 'Appartamento Uno/Bollette/b-nc.pdf',
    });
    await debit('tx-nc', '2026-11-10', 5000, { description: 'RIMBORSO' });
    const row = await rowOf('tx-nc');
    if (row === undefined) throw new Error('no row');
    expect(row.proposal).toMatchObject({ kind: 'match', reason: 'no-supplier', expected: -5000 });
    expect(await confirmBill(io(), row)).toEqual({ status: 'done', undo: [expect.any(String)] });
  });

  it('R611: a TARI notice shared with a home not in Robin is matched for its share', async () => {
    const notice = {
      id: 'tari-1',
      apartmentId: 'apt-1',
      kind: 'tari',
      esercizio: '2026',
      rateIndex: 3,
      rateCount: 3,
      dueDate: '2026-11-10',
      rata: 8000,
      quotaProprieta: 0,
      conguaglioPrec: 0,
      coversFrom: '2026-09',
      coversTo: '2026-12',
      shared: {
        groupId: 'g-1',
        groupTotal: 15000,
        weight: 8000,
        outside: [{ label: '00000000000002', amount: 4000 }],
      },
    };
    await put('instalment', notice);
    await debit('tx-tari', '2026-11-10', -15000, { description: 'PAGOPA' });
    const matches = async () => (await loadAll(store, 'match', BillMatchSchema)).records;
    await autoReconcile(io());
    const [auto] = await matches();
    expect(auto).toMatchObject({ itemId: 'tari-1', amount: 10000, by: 'auto' });
    // The match and the notice undone, and the notice registered again: the movement is a
    // person's to match, and the row compares it with the whole notice.
    const [done] = (await recentOperations(store)).filter((o) => o.undoable);
    await undoAutomatic(store, done?.id ?? '', who());
    expect(await matches()).toEqual([]);
    await put('instalment', { ...notice, deleted: true });
    await put('instalment', { ...notice, id: 'tari-2' });
    const row = await rowOf('tx-tari');
    if (row === undefined) throw new Error('no row');
    expect(row.proposal).toMatchObject({ kind: 'match', itemId: 'tari-2', expected: 15000 });
    expect(await confirmBill(io(), row)).toMatchObject({ status: 'done' });
    expect(await matches()).toMatchObject([{ itemId: 'tari-2', amount: 10000, by: 'manual' }]);
  });

  describe('a shared TARI notice whose automatic match was cancelled (BANK-2)', () => {
    const part = (id: string, apartmentId: string, weight: number, extra = {}) => ({
      id,
      apartmentId,
      ...(apartmentId === 'apt-1' ? {} : { paidFromApartmentId: 'apt-1' }),
      kind: 'tari',
      esercizio: '2026',
      rateIndex: 3,
      rateCount: 3,
      dueDate: '2026-11-10',
      rata: weight,
      quotaProprieta: 0,
      conguaglioPrec: 0,
      coversFrom: '2026-09',
      coversTo: '2026-12',
      shared: { groupId: 'g-1', groupTotal: 16500, weight, ...extra },
    });
    const matches = async () =>
      (await loadAll(store, 'match', BillMatchSchema)).records.map((m) => [
        m.itemId,
        m.amount,
        m.by,
        m.confirmed,
      ]);
    const states = async () => {
      const list = await loadScadenzario(store, { today: '2026-11-30' as ISODate });
      if (list.status !== 'computed') throw new Error('refused');
      return list.items.filter((i) => i.kind === 'tari').map((i) => [i.id, i.state]);
    };
    const cancel = async () => {
      const [first] = (await loadAll(store, 'match', BillMatchSchema)).records;
      const done = await cancelAutomaticMatch(
        store,
        first?.id ?? '',
        'u-1',
        io().clock,
        io().newId,
      );
      expect(done.status).toBe('cancelled');
      expect(await matches()).toEqual([]);
    };
    const confirmRow = async (itemIds: string[]) => {
      const row = await rowOf('tx-tari');
      if (row?.proposal.kind !== 'match')
        throw new Error(`no match: ${String(row?.proposal.kind)}`);
      expect(itemIds).toContain(row.proposal.itemId);
      expect(row.proposal).toMatchObject({ reason: 'undone', expected: 16500 });
      expect(await confirmBill(io(), row)).toMatchObject({ status: 'done' });
    };

    // Plan 64, as for a bill: the cancelled pair is never matched or proposed again.
    const stillToClassify = async () => {
      expect(await autoReconcile(io())).toMatchObject({ matched: 0 });
      expect(await matches()).toEqual([]);
      expect((await rowOf('tx-tari'))?.proposal).toMatchObject({
        kind: 'outgoing',
        reason: 'undone',
      });
    };

    it('two utilities in Robin: the cancelled notice is neither matched nor proposed again (plan 64)', async () => {
      await put('instalment', part('tari-a', 'apt-1', 9000));
      await put('instalment', part('tari-b', 'apt-2', 7500));
      await debit('tx-tari', '2026-11-10', -16500, { description: 'PAGOPA' });
      expect(await autoReconcile(io())).toMatchObject({ matched: 2 });
      await cancel();
      await stillToClassify();
    });

    it('a utility outside Robin: the same after the cancel (plan 64)', async () => {
      const outside = { outside: [{ label: '00000000000002', amount: 4000 }] };
      await put('instalment', part('tari-a', 'apt-1', 9000, outside));
      await put('instalment', part('tari-b', 'apt-2', 3500, outside));
      await debit('tx-tari', '2026-11-10', -16500, { description: 'PAGOPA' });
      expect(await autoReconcile(io())).toMatchObject({ matched: 2 });
      expect((await matches()).map((m) => m[1])).toEqual([9000, 3500]);
      await cancel();
      await stillToClassify();
    });

    it('cancelled, deleted and registered again: the debit is proposed for the new notice', async () => {
      await put('instalment', part('tari-a', 'apt-1', 9000));
      await put('instalment', part('tari-b', 'apt-2', 7500));
      await debit('tx-tari', '2026-11-10', -16500, { description: 'PAGOPA' });
      await autoReconcile(io());
      await cancel();
      await put('instalment', { ...part('tari-a', 'apt-1', 9000), deleted: true });
      await put('instalment', { ...part('tari-b', 'apt-2', 7500), deleted: true });
      await put('instalment', {
        ...part('tari-c', 'apt-1', 9000),
        shared: { groupId: 'g-2', groupTotal: 16500, weight: 9000 },
      });
      await put('instalment', {
        ...part('tari-d', 'apt-2', 7500),
        shared: { groupId: 'g-2', groupTotal: 16500, weight: 7500 },
      });
      expect(await autoReconcile(io())).toMatchObject({ matched: 0 });
      await confirmRow(['tari-c', 'tari-d']);
      expect(await matches()).toEqual([
        ['tari-c', 9000, 'manual', true],
        ['tari-d', 7500, 'manual', true],
      ]);
      expect(await states()).toEqual([
        ['tari-c', 'pagata'],
        ['tari-d', 'pagata'],
      ]);
    });
  });

  it('a debit with a bill proposed keeps that row: one action for each row', async () => {
    await put('bill', {
      id: 'b-1',
      apartmentId: 'apt-1',
      category: 'elettricita',
      supplier: 'Fornitore Luce',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      dueDate: '2026-11-10',
      amount: 5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b-1',
      filePath: 'Appartamento Uno/Bollette/b-1.pdf',
    });
    await debit('tx-luce', '2026-11-10', -5200, { description: 'ADDEBITO FORNITORE LUCE' });
    const dry = await runReconciliation(store, 'u-1', io().clock, io().newId, { dryRun: true });
    if (dry.status !== 'reconciled') throw new Error('refused');
    // Both phases ask about it.
    expect([
      dry.match.proposals.map((p) => p.transactionId),
      dry.outgoing.proposals.map((p) => p.transactionId),
    ]).toEqual([['tx-luce'], ['tx-luce', 'tx-out']]);
    expect((await rowOf('tx-luce'))?.proposal.kind).toBe('match');
  });

  it('«Non è questa bolletta» frees the movement, and «Annulla» proposes the bill again (#39)', async () => {
    await put('bill', {
      id: 'b-1',
      apartmentId: 'apt-1',
      category: 'elettricita',
      supplier: 'Fornitore Luce',
      periodStart: '2026-10-01',
      periodEnd: '2026-10-31',
      dueDate: '2026-11-10',
      amount: 5000,
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'hash-b-1',
      filePath: 'Appartamento Uno/Bollette/b-1.pdf',
    });
    await debit('tx-luce', '2026-11-10', -5000, { description: 'ADDEBITO GENERICO' });
    const row = await rowOf('tx-luce');
    if (row === undefined) throw new Error('no row');
    expect(row.proposal.kind).toBe('match');
    const done = await rejectBill(io(), row);
    expect(done).toEqual({
      ok: true,
      text: 'Bolletta Fornitore Luce · ottobre 2026 non sarà più proposta per questo movimento.',
      undo: [expect.any(String)],
    });
    expect((await rowOf('tx-luce'))?.proposal.kind).toBe('outgoing');
    // Not a proposal any more: the same row again is refused, nothing written.
    expect(await rejectBill(io(), row)).toMatchObject({ ok: false });
    const [rejected] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(rejected?.id).toBe(done.undo?.[0]);
    // Final review M2: a closed period is said, not a bare failure.
    undoByHand.mockResolvedValueOnce({ status: 'refused', reason: 'closed-period' });
    expect(await undoAutomatic(store, rejected?.id ?? '', who())).toBe('refused-closed');
    expect(await undoAutomatic(store, rejected?.id ?? '', who())).toBe('undone-reject');
    expect((await rowOf('tx-luce'))?.proposal).toMatchObject({
      kind: 'match',
      reason: 'no-supplier',
    });
    // A row that is not a bill proposal is not rejected.
    const other = await rowOf('tx-out');
    if (other === undefined) throw new Error('no row');
    expect(await rejectBill(io(), other)).toMatchObject({ ok: false });
  });

  it('an automatic one something depends on is not taken back', async () => {
    await debit('tx-firm', '2026-11-13', -12000, FIRM);
    await confirmExpense(io(), await expense('tx-firm'), {
      kind: 'tasse',
      apartmentId: 'apt-1',
      rememberRule: true,
      f24: false,
    });
    await debit('tx-firm-2', '2026-11-20', -3000, FIRM);
    await autoReconcile(io());
    // The movement was then assigned to a tax.
    await put('taxPayment', {
      id: 'taxp-tx-firm-2',
      transactionId: 'tx-firm-2',
      parts: [{ voce: 'cedolare', year: '2026', amount: 3000 }],
    });
    const run = (await recentOperations(store)).find((o) => o.automatic && o.undoable);
    if (run === undefined) throw new Error('no run');
    expect(await undoAutomatic(store, run.id, who())).toBe('refused-run');
    expect(await rowOf('tx-firm-2')).toBeUndefined();
  });

  it('refuses a proposal gone since the page was drawn, and an apartment out of the group', async () => {
    const row = await expense();
    expect(
      await confirmExpense(io(), row, {
        kind: 'altro',
        apartmentId: 'apt-9',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'refused', reason: 'unknown-apartment' });
    expect(await excludeAll(io(), ['tx-out'], 'privato')).toEqual([]);
    expect(
      await confirmExpense(io(), row, {
        kind: 'altro',
        apartmentId: 'apt-1',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'refused', reason: 'unknown-proposal' });
    const rent = await rowOf('tx-in');
    if (rent === undefined) throw new Error('no row');
    expect(
      await confirmExpense(io(), rent, {
        kind: 'altro',
        apartmentId: 'apt-1',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'refused', reason: 'not-outgoing' });
  });
});

describe('confirmTenantPayment keeps the settlement of the return (#31)', () => {
  it('passes the settlement of the core to the screen, with the undo', async () => {
    const settlement = { periodLabel: '2025-26', left: { main: 4900, supplementary: 0 } };
    confirmTenantOutgoing.mockResolvedValueOnce({
      status: 'confirmed',
      operationId: 'op-1',
      paymentId: 'pay-1',
      settlement,
    });
    const row = { date: '2026-12-01', proposal: { kind: 'outgoing', id: 'p-uscita-x' } } as never;
    const io = { store: {}, profileId: 'p1', clock: () => '', newId: () => '' } as never;
    expect(await confirmTenantPayment(io, row, { tenantId: 't-1', kind: 'caparra' })).toEqual({
      status: 'done',
      undo: ['op-1'],
      settlement,
    });
  });
});

describe('settlementMessage (#31)', () => {
  const left = (main: number, supplementary = 0) => ({
    periodLabel: '2025-26',
    left: { main: main as Cents, supplementary: supplementary as Cents },
  });
  it('says settled, partly (each part apart) or at closing', () => {
    expect(settlementMessage(left(0))).toBe('Conguaglio 2025-26 segnato saldato con la caparra.');
    expect(settlementMessage(left(4900))).toBe(
      'Conguaglio 2025-26 segnato in parte con la caparra: restano € 49,00 da segnare in «Conguaglio».',
    );
    expect(settlementMessage(left(4900, -500))).toContain('€ 49,00 e - € 5,00 di supplementare');
    expect(settlementMessage({ periodLabel: '2025-26', atClosing: true })).toBe(
      'Il saldo del conguaglio si segna da solo quando chiudi il periodo.',
    );
  });
});
