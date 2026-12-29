import { beforeEach, describe, expect, it } from 'vitest';
import {
  DATA_FORMAT,
  OlderFormatError,
  PayableSchema,
  WORKSPACE_PATH,
  commitChange,
  createWorkspace,
  isoDate,
  loadAll,
  recordPath,
} from '@bollette/core';
import type { Cents, Instalment, PayableItem } from '@bollette/core';
import {
  addPayable,
  editPayable,
  loadPayables,
  markPayablePaid,
  previewImuYear,
  payableRows,
  assignF24,
  repeatPayableItem,
  saveImuYear,
  setPayableAmount,
} from '../src/payables-data';
import type { ImuYearFields, PayableFields, PayablesIo } from '../src/payables-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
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
      payables: [],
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
      payables: [],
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
      payables: [],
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

describe('the facts and the writes of an item typed by hand (plan 44)', () => {
  const ROOT = '/Dropbox/Gruppo';
  const TODAY = isoDate('2026-11-24');
  let fs: MemoryFs;
  let store: TauriStore;
  let io: PayablesIo;
  const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
    fs.put(
      `${ROOT}/_app/dati/${kind}/${value.id}.json`,
      JSON.stringify({ v: 1, rev: 1, ...value }),
    );
  const stored = async (id: string) =>
    (await loadAll(store, 'payable', PayableSchema)).records.find((p) => p.id === id);
  const rowsOf = async () => {
    const data = await loadPayables(store, { today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    return data;
  };
  const STALE = 'I dati sono cambiati: riapri «Scadenze e pagamenti» e riprova.';
  const FIELDS: PayableFields = {
    apartmentId: 'a1',
    kind: 'bollo',
    dueDate: isoDate('2027-03-01'),
    repeatYearly: false,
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
    // Written the other way round: the panel lists them by name.
    for (const [id, name] of [
      ['a2', 'Beta'],
      ['a1', 'Alfa'],
    ] as const) {
      put('apartment', {
        id,
        name,
        locatore: 'Elena',
        posti: 3,
        annualitaStart: { month: 10, day: 1 },
      });
    }
  });

  it('gives the apartments for the panel, and for each item typed by hand what it holds', async () => {
    expect(await addPayable(io, { ...FIELDS, repeatYearly: true, taxVoice: 'registro' })).toEqual({
      ok: true,
      text: 'Voce aggiunta.',
      undo: [expect.any(String)],
    });
    const data = await rowsOf();
    expect(data.apartments).toEqual([
      { id: 'a1', name: 'Alfa' },
      { id: 'a2', name: 'Beta' },
    ]);
    expect(data.rows.map((r) => r.edit)).toEqual([
      {
        apartmentId: 'a1',
        kind: 'bollo',
        repeatYearly: true,
        taxVoice: 'registro',
        repeatable: true,
      },
    ]);
    // An IMU rate or an instalment has nothing to edit here.
    expect(
      payableRows({
        apartments: [],
        instalments: [],
        payables: [],
        items: [item({ source: 'imu', kind: 'imu', id: 'g/2026/1' })],
      })[0]?.edit,
    ).toBeUndefined();
  });

  it('writes nothing in a folder of an older data format, as the banner says (audit SCREENS-1)', async () => {
    const workspace = (await store.readJson(WORKSPACE_PATH)) as object;
    await store.writeJsonAtomic(WORKSPACE_PATH, { ...workspace, schemaVersion: DATA_FORMAT - 1 });
    await expect(addPayable(io, FIELDS)).rejects.toBeInstanceOf(OlderFormatError);
    expect((await rowsOf()).rows).toHaveLength(0);
  });

  it('adds an item once: the same again is said, not written', async () => {
    await addPayable(io, FIELDS);
    expect(await addPayable(io, FIELDS)).toEqual({ ok: false, text: 'Questa voce c’è già.' });
    expect((await rowsOf()).rows).toHaveLength(1);
  });

  it('types the amount without losing the year, the tax voice and the repetition', async () => {
    await addPayable(io, { ...FIELDS, taxYear: 2027, taxVoice: 'cedolare', repeatYearly: true });
    const [row] = (await rowsOf()).rows;
    if (row === undefined) throw new Error('no row');
    expect(await setPayableAmount(io, row.id, 1600 as Cents)).toEqual({
      ok: true,
      text: 'Importo salvato.',
      undo: [expect.any(String)],
    });
    expect(await stored(row.id)).toMatchObject({
      expected: 1600,
      taxYear: 2027,
      taxVoice: 'cedolare',
      repeatYearly: true,
      dueDate: '2027-03-01',
    });
    expect(await setPayableAmount(io, 'scad-altro', 1 as Cents)).toEqual({
      ok: false,
      text: STALE,
    });
    expect(await setPayableAmount(io, row.id, 0 as Cents)).toEqual({
      ok: false,
      text: 'L’importo deve essere maggiore di zero.',
    });
  });

  it('changes an item; a kind that is its own tax voice drops the one chosen', async () => {
    await addPayable(io, { ...FIELDS, taxVoice: 'registro' });
    const [row] = (await rowsOf()).rows;
    if (row === undefined) throw new Error('no row');
    const same = { ...FIELDS, taxVoice: 'registro' as const };
    expect(await editPayable(io, row.id, same)).toEqual({
      ok: false,
      text: 'Niente da salvare: la voce è già così.',
    });
    expect(
      await editPayable(io, row.id, { ...same, kind: 'cedolare', expected: 9000 as Cents }),
    ).toEqual({ ok: true, text: 'Voce salvata.', undo: [expect.any(String)] });
    const after = await stored(row.id);
    expect(after).toMatchObject({ kind: 'cedolare', expected: 9000 });
    expect(after?.taxVoice).toBeUndefined();
    // An id that is not there is not created by a change.
    expect(await editPayable(io, 'scad-altro', FIELDS)).toEqual({
      ok: false,
      text: STALE,
    });
    expect(await editPayable(io, row.id, { ...FIELDS, taxYear: 0 })).toEqual({
      ok: false,
      text: 'L’anno non è valido.',
    });
    expect((await rowsOf()).rows).toHaveLength(1);
    expect(await editPayable(io, row.id, { ...FIELDS, apartmentId: 'a9' })).toEqual({
      ok: false,
      text: 'Questo appartamento non è più nel gruppo: scegline un altro.',
    });
  });

  it('marks an item paid on a day, once', async () => {
    await addPayable(io, { ...FIELDS, dueDate: isoDate('2026-10-30'), expected: 6700 as Cents });
    const [row] = (await rowsOf()).rows;
    if (row === undefined) throw new Error('no row');
    expect(row.state).toBe('in-ritardo');
    expect(await markPayablePaid(io, row.id, isoDate('2026-11-20'))).toEqual({
      ok: true,
      text: 'Voce segnata pagata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    const [paid] = (await rowsOf()).rows;
    expect([paid?.state, paid?.paidOn, paid?.paidNote]).toEqual([
      'pagata',
      '2026-11-20',
      undefined,
    ]);
    expect(await markPayablePaid(io, row.id, isoDate('2026-11-21'))).toEqual({
      ok: false,
      text: 'Questa voce è già segnata pagata.',
    });
  });

  it('R607: keeps the note typed when marking an item paid, for its row', async () => {
    await addPayable(io, { ...FIELDS, dueDate: isoDate('2026-10-30'), expected: 6700 as Cents });
    const [row] = (await rowsOf()).rows;
    if (row === undefined) throw new Error('no row');
    await markPayablePaid(io, row.id, isoDate('2026-11-20'), 'In posta');
    expect((await rowsOf()).rows[0]?.paidNote).toBe('In posta');
  });

  it('repeats an item marked for it, once: then «Ripeti» is no longer offered', async () => {
    await addPayable(io, { ...FIELDS, taxYear: 2027, repeatYearly: true });
    await addPayable(io, { ...FIELDS, kind: 'altro' });
    const before = (await rowsOf()).rows;
    const first = before.find((r) => r.kind === 'bollo');
    const plain = before.find((r) => r.kind === 'altro');
    if (first === undefined || plain === undefined) throw new Error('no rows');
    expect([first.edit?.repeatable, plain.edit?.repeatable]).toEqual([true, false]);
    const next = { dueDate: isoDate('2028-03-01') };
    // The mark was taken off elsewhere since the page was read.
    expect(await repeatPayableItem(io, plain.id, next)).toEqual({ ok: false, text: STALE });
    expect(await repeatPayableItem(io, first.id, next)).toEqual({
      ok: true,
      text: 'Voce ripetuta: la nuova è nell’elenco.',
      undo: [expect.any(String)],
    });
    const after = (await rowsOf()).rows;
    expect(after).toHaveLength(3);
    expect(after.find((r) => r.id === first.id)?.edit?.repeatable).toBe(false);
    // Nothing is copied from the item before but its kind, apartment and mark.
    const made = after.find((r) => r.dueDate === '2028-03-01');
    expect([made?.kind, made?.taxYear, made?.expected, made?.edit?.repeatable]).toEqual([
      'bollo',
      undefined,
      undefined,
      true,
    ]);
    expect(await repeatPayableItem(io, first.id, next)).toEqual({
      ok: false,
      text: 'La voce dell’anno dopo c’è già.',
    });
  });

  it('what was written is taken back from «Cronologia», the latest change first', async () => {
    await addPayable(io, { ...FIELDS, dueDate: isoDate('2026-10-30'), expected: 6700 as Cents });
    const [row] = (await rowsOf()).rows;
    if (row === undefined) throw new Error('no row');
    await markPayablePaid(io, row.id, isoDate('2026-11-20'));
    const offered = async () =>
      (await recentOperations(store))
        .filter((o) => o.undoable)
        .map((o) => [o.id, o.summary] as const);
    const [paid, added] = await offered();
    expect([paid?.[1], added?.[1]]).toEqual([
      'Segnata pagata una scadenza.',
      'Salvata una scadenza.',
    ]);
    if (paid === undefined || added === undefined) throw new Error('no operations');
    // The item was changed since it was added: that change goes first.
    expect(await undoAutomatic(store, added[0], io)).toBe('refused-change');
    expect(await undoAutomatic(store, paid[0], io)).toBe('undone-change');
    expect((await rowsOf()).rows.map((r) => r.state)).toEqual(['in-ritardo']);
    // An undo is not offered twice, nor is the undo itself.
    expect((await offered()).map(([id]) => id)).toEqual([added[0]]);
    expect(await undoAutomatic(store, paid[0], io)).toBe('refused-already');
    // The operation had made the item: it is gone, and said so.
    expect(await undoAutomatic(store, added[0], io)).toBe('undone-new');
    expect((await rowsOf()).rows).toEqual([]);
    expect(await offered()).toEqual([]);
  });

  it('an item is not taken back while the one repeated from it is there', async () => {
    await addPayable(io, { ...FIELDS, repeatYearly: true });
    const [first] = (await rowsOf()).rows;
    if (first === undefined) throw new Error('no row');
    await repeatPayableItem(io, first.id, { dueDate: isoDate('2028-03-01') });
    const [repeated, added] = (await recentOperations(store)).filter((o) => o.undoable);
    if (repeated === undefined || added === undefined) throw new Error('no operations');
    expect([repeated.summary, added.summary]).toEqual([
      'Ripetuta una scadenza.',
      'Salvata una scadenza.',
    ]);
    // Another record, so nothing «later» on the same one: only the guard of the core stops it.
    expect(await undoAutomatic(store, added.id, io)).toBe('refused-change');
    expect((await rowsOf()).rows).toHaveLength(2);
    expect(await undoAutomatic(store, repeated.id, io)).toBe('undone-new');
    expect(await undoAutomatic(store, added.id, io)).toBe('undone-new');
    expect((await rowsOf()).rows).toEqual([]);
  });

  const IMU: ImuYearFields = {
    apartmentId: 'a1',
    apartment: 'Alfa',
    year: '2027',
    group: 'a1',
    rates: [{ expected: 50000 as Cents, dueDate: isoDate('2027-06-16') }],
  };
  const SAVED = { ok: true, text: 'IMU del 2027 salvata per Alfa.' };

  it('«IMU dell’anno»: the rates show among the payables and in the panel (plan 51)', async () => {
    expect(await saveImuYear(io, IMU)).toEqual(SAVED);
    expect(await saveImuYear(io, IMU)).toEqual({
      ok: false,
      text: 'Niente da salvare: l’IMU è già così.',
    });
    expect(
      await saveImuYear(io, { ...IMU, annualTotal: 100000 as Cents, rates: [...IMU.rates, {}] }),
    ).toEqual(SAVED);
    const data = await rowsOf();
    expect(data.rows.map((r) => [r.id, r.imu, r.expected, r.dueDate, r.edit])).toEqual([
      [
        'a1/2027/1',
        { apartmentIds: ['a1'], year: '2027', group: 'a1', index: 1 },
        50000,
        '2027-06-16',
        undefined,
      ],
      [
        'a1/2027/2',
        { apartmentIds: ['a1'], year: '2027', group: 'a1', index: 2 },
        undefined,
        undefined,
        undefined,
      ],
    ]);
    expect(data.imuYears).toEqual([
      {
        id: 'imu-a1-2027',
        apartmentId: 'a1',
        year: '2027',
        group: 'a1',
        annualTotal: 100000,
        rates: [{ expected: 50000, dueDate: '2027-06-16' }, {}],
      },
    ]);
  });

  it('«IMU dell’anno»: what the core refuses is said in words (plan 51)', async () => {
    await saveImuYear(io, IMU);
    // The other apartment of the same F24 must have as many rates.
    expect(
      await saveImuYear(io, { ...IMU, apartmentId: 'a2', apartment: 'Beta', rates: [{}, {}] }),
    ).toEqual({
      ok: false,
      text: STALE,
    });
    expect(await saveImuYear(io, { ...IMU, rates: [{ expected: 0 as Cents }] })).toEqual({
      ok: false,
      text: 'Gli importi devono essere maggiori di zero.',
    });
    expect(await saveImuYear(io, { ...IMU, apartmentId: 'a9' })).toEqual({
      ok: false,
      text: 'Questo appartamento non è più nel gruppo: scegline un altro.',
    });
    // An F24 on a rate: amounts and due dates still change, the number of rates does not.
    put('movementClass', {
      id: 'mc-tx-1',
      transactionId: 'tx-1',
      kind: 'tasse',
      apartmentId: 'a1',
      f24: true,
      imu: { f24Group: 'a1', year: '2027', rateIndex: 1 },
    });
    expect(await saveImuYear(io, { ...IMU, rates: [{ expected: 51000 as Cents }] })).toEqual(SAVED);
    expect(await saveImuYear(io, { ...IMU, rates: [{}, {}] })).toEqual({
      ok: false,
      text: 'Una rata di quest’anno ha già il suo F24: si cambiano importi e scadenze, non il numero di rate né con chi è pagata.',
    });
    expect(await saveImuYear(io, { ...IMU, group: 'altro', rates: [{}] })).toMatchObject({
      text: 'Una rata di quest’anno ha già il suo F24: si cambiano importi e scadenze, non il numero di rate né con chi è pagata.',
    });
  });

  it('«IMU dell’anno» is taken back from «Cronologia», unless an F24 holds its rates (plan 51)', async () => {
    await saveImuYear(io, IMU);
    await saveImuYear(io, { ...IMU, rates: [...IMU.rates, {}] });
    const [changed, made] = (await recentOperations(store)).filter((o) => o.undoable);
    if (changed === undefined || made === undefined) throw new Error('no operations');
    // The year was changed since it was made: that change goes first.
    expect(await undoAutomatic(store, made.id, io)).toBe('refused-imu');
    const f24 = {
      id: 'mc-tx-1',
      transactionId: 'tx-1',
      kind: 'tasse',
      apartmentId: 'a1',
      f24: true,
      imu: { f24Group: 'a1', year: '2027', rateIndex: 2 },
    };
    put('movementClass', f24);
    // Taking it back would leave the F24 on a rate that is no longer there.
    expect(await undoAutomatic(store, changed.id, io)).toBe('refused-imu');
    put('movementClass', { ...f24, deleted: true });
    expect(await undoAutomatic(store, changed.id, io)).toBe('undone-imu');
    expect((await rowsOf()).rows.map((r) => r.id)).toEqual(['a1/2027/1']);
    expect(await undoAutomatic(store, made.id, io)).toBe('undone-imu-new');
    expect((await rowsOf()).rows).toEqual([]);
    expect((await rowsOf()).imuYears).toEqual([]);
    // Made again over the record the undo left deleted: still made, and said so.
    await saveImuYear(io, IMU);
    const [again] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, again?.id ?? '', io)).toBe('undone-imu-new');
  });

  it('an apartment joins a group whose rate is paid: said before, saved, taken back (#56, D5 A)', async () => {
    const rate = (apartmentId: string, apartment: string, expected: number): ImuYearFields => ({
      apartmentId,
      apartment,
      year: '2027',
      group: 'a1',
      rates: [{ expected: expected as Cents }],
    });
    put('apartment', {
      id: 'a3',
      name: 'Gamma',
      locatore: 'Elena',
      posti: 3,
      annualitaStart: { month: 10, day: 1 },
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
    expect(await saveImuYear(io, rate('a1', 'Alfa', 50000))).toMatchObject({ ok: true });
    expect(await saveImuYear(io, rate('a2', 'Beta', 30000))).toMatchObject({ ok: true });
    // No F24 on the rate yet: nothing to say.
    expect(await previewImuYear(io, rate('a3', 'Gamma', 20000))).toEqual([]);
    // Written through the journal, before the entry: the undo reads when it was assigned.
    await commitChange(
      store,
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
      'La rata 1 del 2027 ha già il suo F24 (€ 800,00): l’atteso passa da € 800,00 a € 1.000,00 e la rata diventa «da riconciliare» (prima «pagata»).',
      'Saldo tra conti: Alfa e Beta sono pari (prima Beta deve € 300,00 ad Alfa).',
    ]);
    const saved = await saveImuYear(io, rate('a3', 'Gamma', 20000));
    expect(saved).toEqual({
      ok: true,
      text: 'IMU del 2027 salvata per Gamma. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    const [entry] = (await recentOperations(store)).filter((o) => o.undoable);
    expect(await undoAutomatic(store, entry?.id ?? '', io)).toBe('undone-imu-new');
    expect(await previewImuYear(io, rate('a3', 'Gamma', 20000))).toHaveLength(2);
  });

  it('«Assegna F24»: only the F24s the core takes wait for a rate (plan 52)', async () => {
    await saveImuYear(io, { ...IMU, rates: [{}, {}] });
    put('account', { id: 'acc-1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'bp-1' });
    const debit = (id: string, date: string) =>
      put('transaction', {
        id,
        apartmentId: 'a1',
        accountId: 'acc-1',
        date,
        amount: -50000,
        description: 'DELEGA F24',
        statementHash: 'st-1',
      });
    const f24 = (tx: string, over: Record<string, unknown> = {}) =>
      put('movementClass', {
        id: `mc-${tx}`,
        transactionId: tx,
        kind: 'tasse',
        apartmentId: 'a1',
        f24: true,
        ...over,
      });
    debit('tx-1', '2027-06-10');
    debit('tx-2', '2027-06-16');
    debit('tx-3', '2027-06-12');
    debit('tx-4', '2027-06-13');
    debit('tx-5', '2027-06-14');
    f24('tx-1');
    f24('tx-2');
    // Confirmed for another apartment than the one of its account; from a rule; not an F24.
    f24('tx-3', { apartmentId: 'a2' });
    f24('tx-4', { ruleId: 'rule-1' });
    put('movementClass', {
      id: 'mc-tx-5',
      transactionId: 'tx-5',
      kind: 'tasse',
      apartmentId: 'a1',
    });
    const waiting = async () => (await rowsOf()).f24s.map((f) => f.transactionId);
    // The newest first.
    expect(await waiting()).toEqual(['tx-2', 'tx-1']);
    expect((await rowsOf()).f24s[0]).toEqual({
      transactionId: 'tx-2',
      date: '2027-06-16',
      amount: 50000,
      apartmentId: 'a1',
      description: 'DELEGA F24',
    });
    const rate = { group: 'a1', year: '2027', remember: false };
    expect(await assignF24(io, { ...rate, transactionId: 'tx-3', index: 1 })).toEqual({
      ok: false,
      text: STALE,
    });
    expect(await assignF24(io, { ...rate, transactionId: 'tx-1', index: 1 })).toEqual({
      ok: true,
      text: 'F24 assegnato alla rata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await waiting()).toEqual(['tx-2']);
    expect(await assignF24(io, { ...rate, transactionId: 'tx-2', index: 1 })).toEqual({
      ok: false,
      text: 'Questa rata ha già il suo F24: riapri «Scadenze e pagamenti».',
    });
    expect(await assignF24(io, { ...rate, transactionId: 'tx-2', index: 3 })).toEqual({
      ok: false,
      text: STALE,
    });
    // A movement that pays a tax already is not offered, and the command would refuse it.
    put('taxPayment', {
      id: 'taxp-tx-2',
      transactionId: 'tx-2',
      parts: [{ voce: 'cedolare', year: '2027', amount: 50000 }],
    });
    expect(await waiting()).toEqual([]);
    expect(await assignF24(io, { ...rate, transactionId: 'tx-2', index: 2 })).toEqual({
      ok: false,
      text: 'Questo movimento paga già un’altra voce.',
    });
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await assignF24(io, { ...rate, transactionId: 'tx-1', index: 2 })).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
  });

  it('«Assegna F24» with «Ricorda» sends the rule, suggests the next F24 and is undone with it (#58)', async () => {
    await saveImuYear(io, { ...IMU, rates: [{}, {}] });
    put('account', { id: 'acc-1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'bp-1' });
    for (const [id, date] of [
      ['tx-1', '2027-06-10'],
      ['tx-2', '2027-12-10'],
    ] as const) {
      put('transaction', {
        id,
        apartmentId: 'a1',
        accountId: 'acc-1',
        date,
        amount: -50000,
        description: 'DELEGA F24',
        statementHash: 'st-1',
      });
      put('movementClass', {
        id: `mc-${id}`,
        transactionId: id,
        kind: 'tasse',
        apartmentId: 'a1',
        f24: true,
      });
    }
    const rate = { group: 'a1', year: '2027', index: 1 };
    // Another group already remembered from the same day: its own sentence.
    put('imuRule', {
      id: 'imur-x',
      accountId: 'acc-1',
      f24Group: 'other',
      validFrom: '2027-06-10',
    });
    expect(await assignF24(io, { ...rate, transactionId: 'tx-1', remember: true })).toEqual({
      ok: false,
      text: 'Per questo conto è già ricordato un altro gruppo da una data uguale o successiva: togli la spunta «Ricorda» e assegna solo questo F24.',
    });
    fs.files.delete(`${ROOT}/_app/dati/imuRule/imur-x.json`);
    const done = await assignF24(io, { ...rate, transactionId: 'tx-1', remember: true });
    expect(done).toMatchObject({ ok: true });
    const suggested = async () =>
      (await rowsOf()).f24s.find((f) => f.transactionId === 'tx-2')?.suggested;
    expect(await suggested()).toEqual({ f24Group: 'a1', year: '2027', rateIndex: 2 });
    const [assigned] = (await recentOperations(store)).filter((o) => o.undoable);
    if (assigned === undefined) throw new Error('no operation');
    expect(await undoAutomatic(store, assigned.id, io)).toBe('undone-imu-f24');
    expect(await suggested()).toBeUndefined();
  });

  it('a record that cannot be read refuses the undo: trying again would not help', async () => {
    await addPayable(io, FIELDS);
    const [added] = (await recentOperations(store)).filter((o) => o.undoable);
    if (added === undefined) throw new Error('no operation');
    fs.put(`${ROOT}/_app/dati/payable/scad-9.json`, '{ not json');
    // Its own words (R-G17): the folder is to check.
    expect(await undoAutomatic(store, added.id, io)).toBe('refused-folder');
  });

  it('a failure of the folder while taking back is not told as a refusal', async () => {
    await addPayable(io, FIELDS);
    const [added] = (await recentOperations(store)).filter((o) => o.undoable);
    if (added === undefined) throw new Error('no operation');
    fs.writeText = () => Promise.reject(new Error('disk'));
    await expect(undoAutomatic(store, added.id, io)).rejects.toThrow('disk');
  });

  it('writes nothing while the folder must be checked, and says so', async () => {
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await addPayable(io, FIELDS)).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
    expect(await saveImuYear(io, IMU)).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
  });
});
