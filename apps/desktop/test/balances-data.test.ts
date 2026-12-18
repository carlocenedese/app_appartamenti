import { beforeEach, describe, expect, it } from 'vitest';
import { confirmTransfer, createWorkspace, isoDate, runTransfers } from '@bollette/core';
import type { BalanceItem, BalancePair, Cents } from '@bollette/core';
import { balancesView, loadBalances, recordRepayment } from '../src/balances-data';
import type { BalancesIo, BalancesInput } from '../src/balances-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const APARTMENTS = [
  { id: 'a1', name: 'Appartamento Uno' },
  { id: 'a2', name: 'Appartamento Due' },
  { id: 'a3', name: 'Appartamento Tre' },
];
const item = (over: Partial<BalanceItem>): BalanceItem =>
  ({
    date: '2026-06-16',
    kind: 'rata',
    payerApartmentId: 'a1',
    forApartmentId: 'a2',
    amount: 10000,
    refId: 'i1',
    ...over,
  }) as BalanceItem;
const pair = (amount: number, items: BalanceItem[], over: Partial<BalancePair> = {}): BalancePair =>
  ({
    creditorApartmentId: 'a1',
    debtorApartmentId: 'a2',
    amount,
    items,
    ...over,
  }) as BalancePair;
const view = (pairs: BalancePair[], over: Partial<BalancesInput> = {}) =>
  balancesView({
    balances: { pairs, toSplit: [], unverified: [], mixedF24: [] },
    apartments: APARTMENTS,
    accounts: [],
    instalments: [],
    bills: [],
    transfers: [],
    classes: [],
    imuYears: [],
    ...over,
  });

describe('balancesView', () => {
  it('gives the last even day of the pair; the lines stay every item (#47)', () => {
    const items = [
      item({ date: isoDate('2026-03-01'), kind: 'bolletta', refId: 'b1', amount: 12000 as Cents }),
      item({
        date: isoDate('2026-03-10'),
        kind: 'giroconto',
        refId: 't1',
        amount: -12000 as Cents,
      }),
      item({ date: isoDate('2026-04-05'), kind: 'rata', refId: 'i1', amount: 20000 as Cents }),
      item({
        date: isoDate('2026-04-20'),
        kind: 'giroconto',
        refId: 't2',
        amount: -15000 as Cents,
      }),
      item({ date: isoDate('2026-05-02'), kind: 'bolletta', refId: 'b2', amount: 3000 as Cents }),
    ];
    const [card] = view([pair(8000, items)]).cards;
    expect([card?.evenOn, card?.carried, card?.lines.length]).toEqual(['2026-03-10', 0, 5]);
    expect(card?.last?.date).toBe('2026-04-20');
    expect(view([pair(100, [items[0] as BalanceItem])]).cards[0]?.evenOn).toBeUndefined();
  });

  it('names each item from its record, newest first, signed for who owes', () => {
    const items = [
      item({ date: isoDate('2026-03-01'), kind: 'bolletta', refId: 'b1', amount: 4000 as Cents }),
      item({ date: isoDate('2026-03-01'), kind: 'commissione', refId: 'b1', amount: 100 as Cents }),
      item({ date: isoDate('2026-04-01'), kind: 'bolletta', refId: 'b2', amount: 500 as Cents }),
      item({ date: isoDate('2026-05-01'), kind: 'uscita', refId: 'tx-1', amount: 2000 as Cents }),
      item({ date: isoDate('2026-05-02'), kind: 'f24', refId: 'tx-2', amount: 3000 as Cents }),
      item({ date: isoDate('2026-06-16'), kind: 'imu', refId: 'tx-3', amount: 38800 as Cents }),
      item({ date: isoDate('2026-10-10'), kind: 'rata', refId: 'i1', amount: 36200 as Cents }),
      item({ date: isoDate('2026-11-16'), kind: 'rata', refId: 'i2', amount: 8496 as Cents }),
      // The other way: an expense the debtor's account paid, and what it gave back.
      item({
        date: isoDate('2026-11-17'),
        kind: 'rata',
        refId: 'i3',
        payerApartmentId: 'a2',
        forApartmentId: 'a1',
        amount: 1000 as Cents,
      }),
      item({
        date: isoDate('2026-11-18'),
        kind: 'giroconto',
        refId: 'tr-1',
        amount: -5000 as Cents,
      }),
      item({
        date: isoDate('2026-11-19'),
        kind: 'giroconto',
        refId: 'tr-2',
        amount: -2000 as Cents,
      }),
    ];
    const owed = items.reduce(
      (sum, i) => sum + (i.forApartmentId === 'a2' ? i.amount : -i.amount),
      0,
    );
    const { cards } = view([pair(owed, items)], {
      instalments: [
        { id: 'i1', kind: 'condominio', rateIndex: 1, rateCount: 3, esercizio: '2026-27' },
        { id: 'i2', kind: 'tari', rateIndex: 3, rateCount: 3, esercizio: '2026', shared: {} },
      ] as never,
      bills: [
        { id: 'b1', supplier: 'Elettra Energia', number: '123' },
        { id: 'b2', supplier: 'Acque Chiare' },
      ] as never,
      transfers: [
        { id: 'tr-1', source: 'confirmed' },
        { id: 'tr-2', source: 'manual' },
      ] as never,
      classes: [
        { transactionId: 'tx-3', imu: { f24Group: 'g', year: '2026', rateIndex: 1 } },
      ] as never,
      imuYears: [{ f24Group: 'g', year: '2026', rates: [{}, {}] }] as never,
    });
    const [card] = cards;
    expect([card?.creditor, card?.debtor, card?.amount, card?.oneWay]).toEqual([
      'Appartamento Uno',
      'Appartamento Due',
      owed,
      false,
    ]);
    expect(card?.lines.map((l) => [l.date, l.title, l.note, l.amount])).toEqual([
      ['2026-11-19', 'Restituzione registrata a mano', undefined, -2000],
      ['2026-11-18', 'Giroconto', undefined, -5000],
      // No record: the row stays, with the word of its kind.
      ['2026-11-17', 'Rata', undefined, -1000],
      ['2026-11-16', 'TARI · avviso 3/3 2026', 'quota di Appartamento Due', 8496],
      ['2026-10-10', 'Condominio · rata 1/3 2026-27', undefined, 36200],
      ['2026-06-16', 'IMU · rata 1/2 2026', 'quota di Appartamento Due', 38800],
      ['2026-05-02', 'F24', undefined, 3000],
      ['2026-05-01', 'Spesa pagata dal conto', undefined, 2000],
      ['2026-04-01', 'Acque Chiare', undefined, 500],
      ['2026-03-01', 'Commissione bancaria', undefined, 100],
      ['2026-03-01', 'Elettra Energia · N. 123', undefined, 4000],
    ]);
    // The rows add up to the balance of the core.
    expect(card?.lines.reduce((sum, l) => sum + l.amount, 0)).toBe(owed);
    expect(card?.last).toEqual({ amount: 2000, date: '2026-11-19', manual: true });
  });

  it('gives a bill the PDF Robin filed, and nothing else a document (plan 79)', () => {
    const items = [
      item({ kind: 'bolletta', refId: 'b1', amount: 4000 as Cents }),
      item({ kind: 'bolletta', refId: 'b2', amount: 500 as Cents }),
      item({ kind: 'bolletta', refId: 'b3', amount: 300 as Cents }),
      item({ kind: 'bolletta', refId: 'b4', amount: 50 as Cents }),
      item({ kind: 'rata', refId: 'i1', amount: 100 as Cents }),
      item({ kind: 'uscita', refId: 'tx-1', amount: 200 as Cents }),
    ];
    const { cards } = view([pair(5150, items)], {
      apartments: [...APARTMENTS, { id: 'a9', name: 'Uscito', deleted: true }],
      bills: [
        {
          id: 'b1',
          apartmentId: 'a2',
          supplier: 'Elettra Energia',
          filePath: 'Bollette/2026-03 Elettra.pdf',
          fileHash: 'h1',
        },
        {
          id: 'b2',
          apartmentId: 'a9',
          supplier: 'Acque Chiare',
          filePath: '01.2025-2026/2026-04 Acque.pdf',
          fileHash: 'h2',
          folder: 'Uscito/03.Bollette',
        },
        // An apartment no longer known: no path to give.
        { id: 'b3', apartmentId: 'zz', supplier: 'Gas', filePath: 'x.pdf', fileHash: 'h3' },
        // Plan 87: a bill without a PDF has nothing to open.
        { id: 'b4', apartmentId: 'a2', supplier: 'Senza PDF' },
      ] as never,
      instalments: [
        {
          id: 'i1',
          kind: 'tari',
          rateIndex: 1,
          rateCount: 3,
          esercizio: '2026',
          filePath: 'y.pdf',
        },
      ] as never,
    });
    // Newest first: here all on one day, so the other way round from the core.
    expect(cards[0]?.lines.map((l) => [l.title, l.document])).toEqual([
      ['Spesa pagata dal conto', undefined],
      ['TARI · avviso 1/3 2026', undefined],
      ['Senza PDF', undefined],
      ['Gas', undefined],
      [
        'Acque Chiare',
        { path: 'Uscito/03.Bollette/01.2025-2026/2026-04 Acque.pdf', fileHash: 'h2' },
      ],
      [
        'Elettra Energia',
        { path: 'Appartamento-Due/Bollette/2026-03 Elettra.pdf', fileHash: 'h1' },
      ],
    ]);
  });

  it('adds the pairs the core does not list, the open ones first, then by name', () => {
    const { cards } = view([
      pair(0, [item({}), item({ kind: 'giroconto', refId: 'tr-1', amount: -10000 as Cents })], {
        creditorApartmentId: 'a2',
        debtorApartmentId: 'a3',
      }),
      pair(10000, [item({ payerApartmentId: 'a3', forApartmentId: 'a1' })], {
        creditorApartmentId: 'a3',
        debtorApartmentId: 'a1',
      }),
    ]);
    expect(cards.map((c) => [c.creditor, c.debtor, c.amount, c.oneWay, c.lines.length])).toEqual([
      ['Appartamento Tre', 'Appartamento Uno', 10000, true, 1],
      // At zero the two are in the order of their names.
      ['Appartamento Due', 'Appartamento Tre', 0, false, 2],
      ['Appartamento Due', 'Appartamento Uno', 0, false, 0],
    ]);
    expect(cards[1]?.last).toEqual({ amount: 10000, date: '2026-06-16', manual: false });
    expect(cards[2]?.last).toBeUndefined();
  });

  it('at zero writes the two in the order of their names, whatever the core put first', () => {
    // The core puts first the smaller id; here its name comes second.
    const card = view([
      pair(0, [item({}), item({ kind: 'giroconto', amount: -10000 as Cents })]),
    ]).cards.find((c) => c.lines.length > 0);
    expect([card?.creditorId, card?.creditor, card?.debtorId, card?.debtor]).toEqual([
      'a2',
      'Appartamento Due',
      'a1',
      'Appartamento Uno',
    ]);
    expect(card?.oneWay).toBe(false);
  });

  it('a refund on the account of who paid is named as one and lowers what is owed', () => {
    const items = [
      item({ kind: 'uscita', refId: 'tx-1', amount: 5000 as Cents }),
      item({ date: isoDate('2026-07-01'), kind: 'uscita', refId: 'tx-2', amount: -2000 as Cents }),
    ];
    const [card] = view([pair(3000, items)]).cards;
    expect(card?.lines.map((l) => [l.title, l.amount])).toEqual([
      ['Rimborso ricevuto sul conto', -2000],
      ['Spesa pagata dal conto', 5000],
    ]);
    expect(card?.oneWay).toBe(false);
  });

  it('keeps the name of an apartment out of the group, and pairs only the ones in it', () => {
    const { cards } = view([pair(100, [item({ amount: 100 as Cents })])], {
      apartments: [
        { id: 'a1', name: 'Appartamento Uno', deleted: true },
        { id: 'a2', name: 'Appartamento Due' },
        { id: 'a3', name: 'Appartamento Tre' },
      ],
    });
    expect(cards.map((c) => [c.creditor, c.debtor])).toEqual([
      ['Appartamento Uno', 'Appartamento Due'],
      ['Appartamento Due', 'Appartamento Tre'],
    ]);
  });

  it('names the accounts of the apartments in the group and counts what is still to clear', () => {
    const data = balancesView({
      balances: {
        pairs: [],
        toSplit: [{ transactionId: 't', apartmentId: 'a1', date: isoDate('2026-06-16') }],
        unverified: [
          { itemType: 'instalment', itemId: 'i', payerApartmentId: 'a1', forApartmentId: 'a2' },
        ],
        mixedF24: [{ transactionId: 't2', apartmentId: 'a1', amount: 100 as Cents }],
      },
      apartments: [...APARTMENTS, { id: 'a4', name: 'Appartamento Quattro', deleted: true }],
      accounts: [
        { id: 'acc-2', apartmentId: 'a2', label: 'Conto' },
        { id: 'acc-1', apartmentId: 'a1', label: 'Conto corrente' },
        { id: 'acc-4', apartmentId: 'a4', label: 'Conto' },
      ] as never,
      instalments: [],
      bills: [],
      transfers: [],
      classes: [],
      imuYears: [],
    });
    expect(data.pending).toBe(3);
    expect(data.accounts).toEqual([
      { id: 'acc-2', apartmentId: 'a2', name: 'Appartamento Due · Conto' },
      { id: 'acc-1', apartmentId: 'a1', name: 'Appartamento Uno · Conto corrente' },
    ]);
  });
});

describe('the balance of a folder and a repayment by hand (plan 46)', () => {
  const ROOT = '/Dropbox/Gruppo';
  let fs: MemoryFs;
  let store: TauriStore;
  let io: BalancesIo;
  const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
    fs.put(
      `${ROOT}/_app/dati/${kind}/${value.id}.json`,
      JSON.stringify({ v: 1, rev: 1, ...value }),
    );
  const loaded = async () => {
    const data = await loadBalances(store);
    if (data.status !== 'loaded') throw new Error(data.status);
    return data;
  };
  const REPAY = {
    fromAccountId: 'acc-a2',
    toAccountId: 'acc-a1',
    amount: 38600 as Cents,
    date: isoDate('2026-11-20'),
  };

  beforeEach(async () => {
    fs = new MemoryFs();
    fs.dirs.add('/Dropbox');
    fs.dirs.add(ROOT);
    store = new TauriStore(ROOT, fs);
    let n = 0;
    const newId = () => `op-${String(n++)}`;
    const clock = () => '2026-11-13T10:00:00.000Z';
    await createWorkspace(
      store,
      { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
      [],
      clock,
      newId,
    );
    io = { store, profileId: 'u-1', clock, newId };
    for (const [id, name] of [
      ['a1', 'Appartamento Uno'],
      ['a2', 'Appartamento Due'],
    ] as const) {
      put('apartment', {
        id,
        name,
        locatore: 'Elena',
        posti: 3,
        annualitaStart: { month: 10, day: 1 },
      });
      put('account', { id: `acc-${id}`, apartmentId: id, label: 'Conto', bankProfileId: 'bp-1' });
    }
    // A rate of the second apartment, debited on the account of the first.
    put('instalment', {
      id: 'i1',
      apartmentId: 'a2',
      kind: 'condominio',
      esercizio: '2026-27',
      rateIndex: 1,
      rateCount: 3,
      dueDate: '2026-10-10',
      rata: 38600,
      quotaProprieta: 0,
      conguaglioPrec: 0,
      coversFrom: '2026-10',
      coversTo: '2027-01',
    });
    put('transaction', {
      id: 'tx-1',
      apartmentId: 'a1',
      accountId: 'acc-a1',
      date: '2026-10-10',
      amount: -38600,
      description: 'ADDEBITO CONDOMINIO',
      statementHash: 'st-1',
    });
    put('match', {
      id: 'm-1',
      itemType: 'instalment',
      itemId: 'i1',
      transactionId: 'tx-1',
      transactionDate: '2026-10-10',
      amount: 38600,
      part: 'amount',
      confirmed: true,
      by: 'auto',
    });
  });

  it('reads who owes whom from the folder', async () => {
    const data = await loaded();
    expect(data.cards).toEqual([
      {
        creditorId: 'a1',
        debtorId: 'a2',
        creditor: 'Appartamento Uno',
        debtor: 'Appartamento Due',
        amount: 38600,
        oneWay: true,
        lines: [{ date: '2026-10-10', title: 'Condominio · rata 1/3 2026-27', amount: 38600 }],
      },
    ]);
    expect(data.accounts.map((a) => a.id)).toEqual(['acc-a2', 'acc-a1']);
    expect(data.pending).toBe(0);
  });

  it('says when the folder is not there, cannot be read or must be checked', async () => {
    const empty = new MemoryFs();
    empty.dirs.add('/Altrove');
    expect(await loadBalances(new TauriStore('/Altrove', empty))).toEqual({
      status: 'unreachable',
    });
    fs.put(`${ROOT}/_app/dati/transfer/tr-9.json`, '{ not json');
    expect(await loadBalances(store)).toEqual({ status: 'unreadable' });
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await loadBalances(store)).toEqual({ status: 'inconsistent' });
  });

  it('a repayment from the account of who owes brings the pair to zero', async () => {
    expect(await recordRepayment(io, REPAY)).toEqual({
      ok: true,
      text: 'Restituzione registrata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    const [card] = (await loaded()).cards;
    expect([card?.amount, card?.last]).toEqual([
      0,
      { amount: 38600, date: '2026-11-20', manual: true },
    ]);
    // The same one again is said, not written twice.
    expect(await recordRepayment(io, REPAY)).toEqual({
      ok: false,
      text: 'Questa restituzione c’è già.',
    });
    expect((await loaded()).cards[0]?.amount).toBe(0);
  });

  it('the other way round it would add to what is owed: the panel sends who gives back first', async () => {
    await recordRepayment(io, {
      ...REPAY,
      fromAccountId: REPAY.toAccountId,
      toAccountId: REPAY.fromAccountId,
    });
    const [card] = (await loaded()).cards;
    expect([card?.debtor, card?.amount]).toEqual(['Appartamento Due', 77200]);
  });

  it('every refusal of the core has its sentence', async () => {
    const STALE = 'I conti sono cambiati: riapri «Saldo tra conti» e riprova.';
    expect(await recordRepayment(io, { ...REPAY, fromAccountId: 'acc-x' })).toEqual({
      ok: false,
      text: STALE,
    });
    expect(await recordRepayment(io, { ...REPAY, toAccountId: 'acc-a2' })).toEqual({
      ok: false,
      text: 'Scegli due conti diversi.',
    });
    expect(await recordRepayment(io, { ...REPAY, amount: 0 as Cents })).toEqual({
      ok: false,
      text: 'L’importo deve essere maggiore di zero.',
    });
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await recordRepayment(io, REPAY)).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
  });

  it('a repayment written by mistake is taken back from «Cronologia»', async () => {
    await recordRepayment(io, REPAY);
    const [op] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(op?.summary).toBe(
      'Registrata una restituzione a mano di € 386,00 il 2026-11-20 da Appartamento Due · Conto a Appartamento Uno · Conto.',
    );
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(store, op.id, io)).toBe('undone-transfer');
    expect((await loaded()).cards[0]?.amount).toBe(38600);
    // Not offered twice.
    expect((await recentOperations(store)).filter((o) => o.undoable)).toEqual([]);
    expect(await undoAutomatic(store, op.id, io)).toBe('refused-change');
  });

  /** The same money on both statements, without IBAN, both to the landlord (R517). */
  const statement = (date: string, amount: number, suffix = '') => {
    for (const [id, accountId, signed] of [
      [`tx-o${suffix}`, 'acc-a2', -amount],
      [`tx-i${suffix}`, 'acc-a1', amount],
    ] as const) {
      put('transaction', {
        id,
        apartmentId: accountId.replace('acc-', ''),
        accountId,
        date,
        amount: signed,
        description: 'BONIFICO',
        statementHash: `st-${date}`,
        counterparty: { name: 'Elena' },
      });
    }
  };
  const runGiro = () => runTransfers(store, io.profileId, io.clock, io.newId);
  const novemberTitles = async () =>
    (await loaded()).cards[0]?.lines
      .filter((l) => l.date.startsWith('2026-11-2'))
      .map((l) => l.title);
  /** The newest row «Annulla» is offered on whose summary starts so. */
  const row = async (start: string) => {
    const found = (await recentOperations(store)).find(
      (o) => o.undoable && o.summary.startsWith(start),
    );
    if (found === undefined) throw new Error(`no ${start}`);
    return found;
  };

  it('#43: «Annulla» on a run of the transfers unlinks the repayment, it stays written by hand', async () => {
    await recordRepayment(io, REPAY);
    // The same € 386,00 on both statements the day after.
    statement('2026-11-21', 38600);
    expect(await runGiro()).toMatchObject({ completed: 1 });
    expect(await novemberTitles()).toEqual(['Giroconto']);
    const byHand = await row('Registrata');
    expect(await undoAutomatic(store, (await row('Riconciliati')).id, io)).toBe('undone-run');
    expect(await novemberTitles()).toEqual(['Restituzione registrata a mano']);
    expect((await loaded()).cards[0]?.amount).toBe(0);
    // I1: unlinked, its own row still takes it away.
    expect(await undoAutomatic(store, byHand.id, io)).toBe('undone-transfer');
    expect((await loaded()).cards[0]?.amount).toBe(38600);
  });

  it('#43 I1: linked, its own row takes it away; the statement transfer is as with no repayment', async () => {
    await recordRepayment(io, REPAY);
    statement('2026-11-21', 38600);
    await runGiro();
    expect(await undoAutomatic(store, (await row('Registrata')).id, io)).toBe('undone-transfer');
    expect(await novemberTitles()).toEqual([]);
    // A pair never confirmed: the transfer is to confirm in «Da rivedere», counted once then.
    expect(await runGiro()).toMatchObject({
      written: 0,
      completed: 0,
      proposals: [{ reason: 'new-pair' }],
    });
    expect((await loaded()).cards[0]?.amount).toBe(38600);
  });

  it('#43 M3: «Annulla» on the run that merged an old double brings the double back', async () => {
    // October confirmed once: November is automatic.
    statement('2026-10-20', 5000, '-oct');
    await runGiro();
    expect(
      await confirmTransfer(
        store,
        { proposalId: 'p-giro-tx-o-oct', purpose: 'saldo', rememberPair: true },
        io.profileId,
        io.clock,
        io.newId,
      ),
    ).toMatchObject({ status: 'confirmed' });
    statement('2026-11-21', 38600);
    expect(await runGiro()).toMatchObject({ written: 1 });
    await recordRepayment(io, REPAY);
    expect(await novemberTitles()).toEqual(['Giroconto', 'Restituzione registrata a mano']);
    expect(await runGiro()).toMatchObject({ completed: 1 });
    expect(await novemberTitles()).toEqual(['Giroconto']);
    expect(await undoAutomatic(store, (await row('Riconciliati')).id, io)).toBe('undone-run');
    expect(await novemberTitles()).toEqual(['Giroconto', 'Restituzione registrata a mano']);
    // Taken back by the person: the next opening does not merge them again.
    expect(await runGiro()).toMatchObject({ written: 0, completed: 0 });
  });

  it('a failed write is not swallowed', async () => {
    fs.writeText = () => Promise.reject(new Error('disk'));
    await expect(recordRepayment(io, REPAY)).rejects.toThrow('disk');
  });
});
