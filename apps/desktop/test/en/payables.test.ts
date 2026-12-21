import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commitChange, createWorkspace, isoDate, readJournal, recordPath } from '@bollette/core';
import type { Cents, ISODate } from '@bollette/core';
import { payableSign, payableTitle, paymentText, renderPayables } from '../../src/payables';
import type { PayableActions, PayablesState } from '../../src/payables';
import { addPayable, markPayablePaid, previewImuYear, saveImuYear } from '../../src/payables-data';
import type { ImuYearFields, PayableRow, PayablesIo } from '../../src/payables-data';
import { TauriStore } from '../../src/tauri-store';
import { MemoryFs } from '../helpers/memory-fs';

const row = (over: Record<string, unknown>): PayableRow =>
  ({
    key: 'payable:scad-1',
    source: 'payable',
    id: 'scad-1',
    kind: 'registro',
    apartments: ['Flat One'],
    taxpayers: ['user1'],
    shared: false,
    state: 'da-pagare',
    edit: { apartmentId: 'a1', kind: 'registro', repeatYearly: false, repeatable: false },
    ...over,
  }) as PayableRow;

const actions = (): PayableActions => {
  const done = () => Promise.resolve({ ok: true as const, text: 'Done.' });
  return {
    add: vi.fn(done),
    edit: vi.fn(done),
    amount: vi.fn(done),
    paid: vi.fn(done),
    repeat: vi.fn(done),
    imu: vi.fn(done),
    remove: vi.fn(done),
    f24: vi.fn(done),
    toast: vi.fn(),
    reload: vi.fn(),
  };
};
const ready = (rows: readonly PayableRow[]): PayablesState => ({
  kind: 'ready',
  rows,
  apartments: [{ id: 'a1', name: 'Flat One' }],
  imuYears: [],
  f24s: [],
  today: '2026-11-24' as ISODate,
  actions: actions(),
});

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const button = (name: string) =>
  [...outlet.querySelectorAll('button')].find((b) => b.textContent === name);

describe('«Scadenze e pagamenti» in English', () => {
  it('names the items, their state and how they were paid', () => {
    expect(payableTitle(row({}))).toBe('Registration tax');
    expect(
      payableTitle(
        row({ kind: 'tari', source: 'instalment', rate: { index: 3, count: 3, label: '2026' } }),
      ),
    ).toBe('TARI · notice 3/3 2026');
    expect(
      payableTitle(
        row({
          kind: 'condominio',
          source: 'instalment',
          rate: { index: 1, count: 3, label: '2026-27' },
        }),
      ),
    ).toBe('Building fees · instalment 1/3 2026-27');
    expect(payableTitle(row({ kind: 'bollo', taxYear: 2026 }))).toBe('Stamp duty 2026');
    expect(payableTitle(row({ kind: 'altro' }))).toBe('Other item');
    expect(payableSign(row({ state: 'in-ritardo' }))).toEqual(['late', 'Late']);
    expect(payableSign(row({}))).toEqual(['todo', 'Amount to enter']);
    expect(payableSign(row({ source: 'imu', kind: 'imu' }))).toEqual(['soon', 'Scheduled']);
    expect(paymentText(row({ state: 'pagata', paidOn: '2026-06-16' }))).toBe('paid on 16/06/2026');
    expect(paymentText(row({ check: 'da-riconciliare' }))).toBe(
      'F24 different from the expected amount',
    );
  });

  it('draws the list, its filters and the panel of a new item', () => {
    renderPayables(
      outlet,
      ready([row({ state: 'in-ritardo', dueDate: '2026-10-30', expected: 6700 as Cents })]),
    );
    expect(outlet.querySelector('h1')?.textContent).toBe('Due dates and payments');
    expect([...outlet.querySelectorAll('.chip-toggle')].map((c) => c.textContent)).toEqual([
      'To do',
      'Paid',
      'All',
    ]);
    expect([...outlet.querySelectorAll('th')].map((t) => t.firstChild?.textContent)).toEqual([
      'Item',
      'Due date',
      'Amount',
      'Status',
      'Payment',
      'Actions',
    ]);
    expect(outlet.querySelector('.list-detail')?.textContent).toBe(
      'Flat One · in the name of user1',
    );
    // R605: the € of «Bills», its word in the house tooltip.
    const euro = outlet.querySelector('td.payment .icon-action');
    expect(euro?.getAttribute('aria-label')).toBe(
      'Mark as paid: Registration tax, Flat One, due 30/10/2026',
    );
    expect(euro?.parentElement?.querySelector('[role=tooltip]')?.textContent).toBe('Mark as paid');
    // R607: the same «Note» as in «Bills».
    (euro as HTMLElement | null)?.click();
    expect([...outlet.querySelectorAll('.payable-panel label')].map((l) => l.textContent)).toEqual([
      'Payment date *',
      'Note',
    ]);
    button('Add item')?.click();
    const panel = outlet.querySelector('.payable-panel');
    expect(panel?.querySelector('h2')?.textContent).toBe('Add item');
    const text = panel?.textContent ?? '';
    for (const word of ['Type *', 'Apartment *', 'Due date *', 'Amount', 'Reference year']) {
      expect(text).toContain(word);
    }
    expect(text).toContain('* Required field');
    expect(panel?.querySelector('input[placeholder="dd/mm/yyyy"]')).not.toBeNull();
    expect(
      [...(panel?.querySelectorAll('.review-actions button') ?? [])].map((b) => b.textContent),
    ).toEqual(['Cancel', 'Add item']);
    // Every field says what is wrong with it, in English.
    (panel?.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    expect(panel?.querySelector('#voce-scadenza-errore')?.textContent).toBe(
      'Write a date like 24/11/2026.',
    );
  });

  it('says there is nothing yet', () => {
    renderPayables(outlet, ready([]));
    expect(outlet.querySelector('p.muted')?.textContent).toBe(
      'No items. The building fees and TARI instalments appear here when they are recorded; the IMU ones when you enter them with «Add item», type «IMU».',
    );
  });
});

describe('the writes in English: answers in English, the folder in Italian', () => {
  const ROOT = '/Dropbox/Gruppo';
  let fs: MemoryFs;
  let io: PayablesIo;
  const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
    fs.put(
      `${ROOT}/_app/dati/${kind}/${value.id}.json`,
      JSON.stringify({ v: 1, rev: 1, ...value }),
    );
  beforeEach(async () => {
    fs = new MemoryFs();
    fs.dirs.add('/Dropbox');
    fs.dirs.add(ROOT);
    const store = new TauriStore(ROOT, fs);
    let n = 0;
    const newId = () => `op-${String(n++)}`;
    const clock = () => '2026-11-13T10:00:00.000Z';
    await createWorkspace(
      store,
      { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'user1' } },
      [],
      clock,
      newId,
    );
    io = { store, profileId: 'u-1', clock, newId };
    for (const [id, name] of [
      ['a1', 'Alfa'],
      ['a2', 'Beta'],
      ['a3', 'Gamma'],
    ] as const) {
      put('apartment', {
        id,
        name,
        locatore: 'user1',
        posti: 3,
        annualitaStart: { month: 10, day: 1 },
      });
    }
  });

  it('adds an item and marks it paid: the journal keeps its Italian words', async () => {
    const added = await addPayable(io, {
      apartmentId: 'a1',
      kind: 'bollo',
      dueDate: isoDate('2027-03-01'),
      repeatYearly: false,
    });
    expect(added).toMatchObject({ ok: true, text: 'Item added.' });
    const id = (await readJournal(io.store)).operations
      .flatMap((o) => o.changes.map((c) => c.path))
      .find((p) => p.includes('/payable/'))
      ?.split('/')
      .at(-1)
      ?.replace('.json', '');
    expect(await markPayablePaid(io, id ?? '', isoDate('2026-11-20'))).toMatchObject({
      ok: true,
      text: 'Item marked as paid. It can be undone from History.',
    });
    expect(
      await addPayable(io, {
        apartmentId: 'zz',
        kind: 'bollo',
        dueDate: isoDate('2027-03-01'),
        repeatYearly: false,
      }),
    ).toEqual({
      ok: false,
      text: 'This apartment is no longer in the group: choose another one.',
    });
    // The same words as with the Italian screens: nothing on disk depends on the language.
    expect((await readJournal(io.store)).operations.map((o) => o.summary).slice(-2)).toEqual([
      'Salvata una scadenza.',
      'Segnata pagata una scadenza.',
    ]);
  });

  it('says what a save of the IMU would move, in English', async () => {
    const rate = (apartmentId: string, apartment: string, expected: number): ImuYearFields => ({
      apartmentId,
      apartment,
      year: '2027',
      group: 'a1',
      rates: [{ expected: expected as Cents }],
    });
    put('account', { id: 'acc-1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'bp-1' });
    put('transaction', {
      id: 'tx-1',
      apartmentId: 'a1',
      accountId: 'acc-1',
      date: '2027-06-16',
      amount: -80000,
      description: 'DELEGA F24',
      statementHash: 'st-1',
    });
    expect(await saveImuYear(io, rate('a1', 'Alfa', 50000))).toMatchObject({
      ok: true,
      text: 'IMU for 2027 saved for Alfa.',
    });
    await saveImuYear(io, rate('a2', 'Beta', 30000));
    await commitChange(
      io.store,
      {
        profileId: 'u-1',
        kind: 'imu.assign',
        summary: 'Assegnato un F24 a una rata IMU.',
        changes: [
          {
            path: recordPath('movementClass', 'mc-tx-1'),
            before: undefined,
            after: {
              id: 'mc-tx-1',
              v: 1,
              rev: 1,
              transactionId: 'tx-1',
              kind: 'tasse',
              apartmentId: 'a1',
              f24: true,
              imu: { f24Group: 'a1', year: '2027', rateIndex: 1 },
            },
          },
        ],
      },
      () => '2026-11-12T10:00:00.000Z',
      () => 'op-earlier',
    );
    expect(await previewImuYear(io, rate('a3', 'Gamma', 20000))).toEqual([
      'Instalment 1 of 2027 already has its F24 (€ 800,00): the expected amount goes from € 800,00 to € 1.000,00 and the instalment becomes «to reconcile» (before «paid»).',
      'Balance between accounts: nothing owed between Alfa and Beta (before: Beta owes € 300,00 to Alfa).',
    ]);
  });
});
