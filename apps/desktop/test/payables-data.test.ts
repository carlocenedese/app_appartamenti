import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace, isoDate } from '@bollette/core';
import type { Instalment, PayableItem } from '@bollette/core';
import { loadPayables, payableRows } from '../src/payables-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const item = (over: Partial<PayableItem>): PayableItem =>
  ({
    source: 'payable',
    id: 'scad-1',
    kind: 'registro',
    apartmentIds: ['a1'],
    taxpayers: ['Elena'],
    state: 'da-pagare',
    ...over,
  }) as PayableItem;
const APARTMENTS = [
  { id: 'a1', name: 'Appartamento Uno' },
  { id: 'a2', name: 'Appartamento Due' },
];

describe('payableRows', () => {
  it('keeps the order and the state of the core and names the apartments', () => {
    const rows = payableRows({
      apartments: APARTMENTS,
      instalments: [],
      items: [
        item({ id: 'scad-2', state: 'in-ritardo', dueDate: isoDate('2026-10-30') }),
        item({
          id: 'scad-1',
          kind: 'cedolare',
          apartmentIds: ['a2'],
          taxYear: 2026,
          state: 'pagata',
          paidOn: isoDate('2026-06-30'),
        }),
      ],
    });
    expect(rows.map((r) => [r.key, r.kind, r.apartments, r.state, r.taxYear, r.paidOn])).toEqual([
      ['payable:scad-2', 'registro', ['Appartamento Uno'], 'in-ritardo', undefined, undefined],
      ['payable:scad-1', 'cedolare', ['Appartamento Due'], 'pagata', 2026, '2026-06-30'],
    ]);
    expect(rows[0]?.taxpayers).toEqual(['Elena']);
    expect(rows[0]?.dueDate).toBe('2026-10-30');
  });

  it('reads the rate of an IMU item from its id and counts the rates of its year', () => {
    const imu = (id: string, over: Partial<PayableItem> = {}) =>
      item({ source: 'imu', kind: 'imu', id, apartmentIds: ['a1', 'a2'], ...over });
    const rows = payableRows({
      apartments: APARTMENTS,
      instalments: [],
      items: [imu('g/1/2026/1'), imu('g/1/2026/2', { check: 'da-riconciliare' }), imu('h/2026/1')],
    });
    // A group may hold a slash: year and rate are the last two parts.
    expect(rows.map((r) => r.rate)).toEqual([
      { index: 1, count: 2, label: '2026' },
      { index: 2, count: 2, label: '2026' },
      { index: 1, count: 1, label: '2026' },
    ]);
    expect(rows[1]?.check).toBe('da-riconciliare');
    expect(rows[0]?.apartments).toEqual(['Appartamento Uno', 'Appartamento Due']);
  });

  it('takes the rate of an instalment, and whether its notice is shared, from its record', () => {
    const instalments = [
      { id: 'i1', rateIndex: 2, rateCount: 3, esercizio: '2026-27' },
      {
        id: 'i2',
        rateIndex: 1,
        rateCount: 1,
        esercizio: '2026',
        shared: { groupId: 'g', groupTotal: 100, weight: 1 },
      },
    ] as Instalment[];
    const rows = payableRows({
      apartments: APARTMENTS,
      instalments,
      items: [
        item({ source: 'instalment', kind: 'condominio', id: 'i1' }),
        item({ source: 'instalment', kind: 'tari', id: 'i2' }),
        // Its record is gone: the row stays, without a rate.
        item({ source: 'instalment', kind: 'tari', id: 'i3', apartmentIds: ['gone'] }),
      ],
    });
    expect(rows.map((r) => [r.rate, r.shared])).toEqual([
      [{ index: 2, count: 3, label: '2026-27' }, false],
      [{ index: 1, count: 1, label: '2026' }, true],
      [undefined, false],
    ]);
    expect(rows[2]?.apartments).toEqual([]);
  });
});

describe('loadPayables', () => {
  const ROOT = '/Dropbox/Gruppo';
  let fs: MemoryFs;
  let store: TauriStore;
  const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
    fs.put(
      `${ROOT}/_app/dati/${kind}/${value.id}.json`,
      JSON.stringify({ v: 1, rev: 1, ...value }),
    );
  const TODAY = isoDate('2026-11-24');

  beforeEach(async () => {
    fs = new MemoryFs();
    fs.dirs.add('/Dropbox');
    fs.dirs.add(ROOT);
    store = new TauriStore(ROOT, fs);
    let n = 0;
    await createWorkspace(
      store,
      { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Utente' } },
      [],
      () => '2026-11-13T10:00:00.000Z',
      () => `op-${String(n++)}`,
    );
    put('apartment', {
      id: 'a1',
      name: 'Appartamento Uno',
      locatore: 'Elena',
      posti: 3,
      annualitaStart: { month: 10, day: 1 },
    });
  });

  it('lists the payables of the folder with the state of the core', async () => {
    put('payable', {
      id: 'scad-1',
      apartmentId: 'a1',
      kind: 'registro',
      dueDate: '2026-10-30',
      expected: 6700,
    });
    put('instalment', {
      id: 'i1',
      apartmentId: 'a1',
      kind: 'condominio',
      esercizio: '2026-27',
      rateIndex: 2,
      rateCount: 3,
      dueDate: '2027-01-10',
      rata: 38600,
      quotaProprieta: 0,
      conguaglioPrec: 0,
      coversFrom: '2027-02',
      coversTo: '2027-05',
    });
    const data = await loadPayables(store, { today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(
      data.rows.map((r) => [r.key, r.state, r.expected, r.apartments, r.taxpayers, r.rate]),
    ).toEqual([
      ['payable:scad-1', 'in-ritardo', 6700, ['Appartamento Uno'], ['Elena'], undefined],
      [
        'instalment:i1',
        'da-pagare',
        38600,
        ['Appartamento Uno'],
        ['Elena'],
        { index: 2, count: 3, label: '2026-27' },
      ],
    ]);
  });

  it('says when the folder is not there or cannot be read', async () => {
    fs.put(`${ROOT}/_app/dati/payable/scad-9.json`, '{ not json');
    expect(await loadPayables(store, { today: TODAY })).toEqual({ status: 'unreadable' });
    const empty = new MemoryFs();
    empty.dirs.add('/Altrove');
    expect(await loadPayables(new TauriStore('/Altrove', empty), { today: TODAY })).toEqual({
      status: 'unreachable',
    });
  });

  it('says when the folder must be checked before anything is read from it', async () => {
    // A save cut short: a record is not the one its operation in the journal left.
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await loadPayables(store, { today: TODAY })).toEqual({ status: 'inconsistent' });
  });
});
