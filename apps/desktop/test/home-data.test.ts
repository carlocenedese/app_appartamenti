import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace } from '@bollette/core';
import { loadHomeData } from '../src/home-data';
import { homeModel } from '../src/home-model';
import { DEMO_TODAY } from '../src/demo-data';
import { loadRentData } from '../src/rent-data';
import { openTrialFolder } from '../src/trial-folder';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
const NOW = '2026-11-13T10:00:00.000Z';
const record = (id: string, name: string) =>
  JSON.stringify({
    id,
    v: 1,
    rev: 1,
    name,
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });

let fs: MemoryFs;
let store: TauriStore;
beforeEach(async () => {
  fs = new MemoryFs();
  fs.dirs.add('/Dropbox');
  fs.dirs.add(ROOT);
  store = new TauriStore(ROOT, fs);
  let n = 0;
  await createWorkspace(
    store,
    { workspaceId: 'ws-1', name: 'Gruppo', user: { id: 'u-1', name: 'Mario' } },
    [],
    () => NOW,
    () => `op-${String(n++)}`,
  );
});

describe('loadHomeData', () => {
  it('reads a new group: nobody to greet by another id, no apartments, nothing to do', async () => {
    const data = await loadHomeData(store, { today: '2026-11-24', userId: 'u-1' });
    expect(data).toEqual({
      status: 'loaded',
      apartments: [],
      userName: 'Mario',
      dashboard: { apartments: [], settlements: [] },
      facts: [],
      rents: { n: 0, of: 0 },
      cash: {},
      // R566: no image saved yet.
      avatars: new Map(),
    });
    const other = await loadHomeData(store, { today: '2026-11-24', userId: 'u-9' });
    expect(other.status === 'loaded' && 'userName' in other).toBe(false);
  });

  it('gives the apartments by name, each with its counts, ready for the model', async () => {
    fs.put(`${ROOT}/_app/dati/apartment/a1.json`, record('a1', 'Appartamento Zeta'));
    fs.put(`${ROOT}/_app/dati/apartment/a2.json`, record('a2', 'Appartamento Alfa'));
    const data = await loadHomeData(store, { today: '2026-11-24' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.apartments).toEqual([
      { id: 'a2', name: 'Appartamento Alfa' },
      { id: 'a1', name: 'Appartamento Zeta' },
    ]);
    expect(data.dashboard.apartments.map((a) => a.counts)).toEqual([{}, {}]);
    expect(homeModel(data).cards.map((card) => [card.name, card.level])).toEqual([
      ['Appartamento Alfa', 'ok'],
      ['Appartamento Zeta', 'ok'],
    ]);
  });

  it('counts the stays in course whose signed deposit form is missing (plan 75)', async () => {
    const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
      fs.put(
        `${ROOT}/_app/dati/${kind}/${value.id}.json`,
        JSON.stringify({ v: 1, rev: 1, ...value }),
      );
    fs.put(`${ROOT}/_app/dati/apartment/a1.json`, record('a1', 'Appartamento Uno'));
    const stay = (id: string, from: string, to?: string) => {
      put('tenant', { id: `t-${id}`, name: `Persona ${id}` });
      put('tenancy', {
        id,
        apartmentId: 'a1',
        tenantId: `t-${id}`,
        from,
        ...(to === undefined ? {} : { to }),
        monthlyRent: 40000,
        monthlyForfait: 8000,
      });
    };
    const folder = (id: string, extra: Record<string, unknown> = {}) => {
      fs.dirs.add(`${ROOT}/Appartamento-Uno/Affitti/${id}`);
      put('tenantFolder', {
        id,
        apartmentId: 'a1',
        path: `Appartamento-Uno/Affitti/${id}`,
        ...extra,
      });
    };
    stay('n1', '2026-10');
    folder('n1');
    fs.put(
      `${ROOT}/Appartamento-Uno/Affitti/n1/20261001_Persona n1__cauzione_conferma.docx`,
      'doc',
    );
    stay('n2', '2026-10');
    folder('n2', { signedOn: '2026-10-05' });
    fs.put(
      `${ROOT}/Appartamento-Uno/Affitti/n2/20261001_Persona n2__cauzione_conferma.docx`,
      'doc',
    );
    stay('n3', '2026-10');
    folder('n3');
    fs.put(
      `${ROOT}/Appartamento-Uno/Affitti/n3/20261001_Persona n3__cauzione_conferma.docx`,
      'doc',
    );
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n3/Modulo firmato.pdf`, 'pdf');
    // Gone, and without a folder: not counted.
    stay('n4', '2025-10', '2026-09');
    folder('n4');
    stay('n5', '2026-10');

    const data = await loadHomeData(store, { today: '2026-11-24' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.dashboard.apartments[0]?.counts['modulo:firmato-mancante']).toBe(1);
    const row = homeModel(data).rows.find(
      (r) => r.title === 'Inquilini e contratti di Appartamento Uno',
    );
    expect(row?.detail).toContain('1 modulo firmato mancante');
    expect(row?.level).toBe('todo');
  });

  it('counts the new files with a wrong name, by name only, and writes nothing (plan 76)', async () => {
    fs.put(
      `${ROOT}/_app/dati/tenancy/n1.json`,
      JSON.stringify({
        v: 1,
        rev: 1,
        id: 'n1',
        apartmentId: 'a1',
        tenantId: 't1',
        from: '2026-10',
        monthlyRent: 40000,
        monthlyForfait: 8000,
      }),
    );
    fs.put(
      `${ROOT}/_app/dati/tenant/t1.json`,
      JSON.stringify({ v: 1, rev: 1, id: 't1', name: 'Persona n1' }),
    );
    fs.put(`${ROOT}/_app/dati/apartment/a1.json`, record('a1', 'Appartamento Uno'));
    fs.dirs.add(`${ROOT}/Appartamento-Uno/Affitti/n1`);
    fs.put(
      `${ROOT}/_app/dati/tenantFolder/n1.json`,
      JSON.stringify({
        v: 1,
        rev: 1,
        id: 'n1',
        apartmentId: 'a1',
        path: 'Appartamento-Uno/Affitti/n1',
        known: ['vecchio.pdf'],
      }),
    );
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n1/vecchio.pdf`, 'pdf');
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n1/scan0012.pdf`, 'pdf');
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n1/foto.jpg`, 'jpg');
    const data = await loadHomeData(store, { today: '2026-11-24' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.dashboard.apartments[0]?.counts['modulo:file-da-sistemare']).toBe(1);
    expect(
      homeModel(data).rows.find((r) => r.title === 'Inquilini e contratti di Appartamento Uno')
        ?.detail,
    ).toContain('1 file da sistemare');
  });

  it('gives the facts of each apartment for the month of today', async () => {
    const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
      fs.put(
        `${ROOT}/_app/dati/${kind}/${value.id}.json`,
        JSON.stringify({ v: 1, rev: 1, ...value }),
      );
    fs.put(`${ROOT}/_app/dati/apartment/a2.json`, record('a2', 'Appartamento Due'));
    // Two beds until October, three from November («valido dal»).
    put('apartment', {
      id: 'a1',
      name: 'Appartamento Uno',
      locatore: 'Locatore',
      posti: 3,
      earlierBeds: [{ to: '2026-10', posti: 2 }],
      annualitaStart: { month: 10, day: 1 },
    });
    const contract = (id: string, extra: Record<string, unknown>) =>
      put('contract', { id, apartmentId: 'a1', ...extra });
    contract('c1', { type: '1+1', start: '2026-11', end: '2027-09', settlement: 'annuale' });
    contract('c2', { type: '1+1', start: '2026-10', end: '2027-03', settlement: 'annuale' });
    // Ended before today: not in course.
    contract('c3', {
      type: '3+2',
      start: '2021-10',
      end: '2026-09',
      settlement: 'intero-contratto',
    });
    const tenancy = (id: string, from: string, to?: string) =>
      put('tenancy', {
        id,
        apartmentId: 'a1',
        tenantId: `t-${id}`,
        from,
        ...(to === undefined ? {} : { to }),
        monthlyRent: 40000,
        monthlyForfait: 8000,
      });
    tenancy('n1', '2026-10');
    tenancy('n2', '2026-11', '2026-11');
    tenancy('n3', '2025-10', '2026-10');
    tenancy('n4', '2026-12');

    const data = await loadHomeData(store, { today: '2026-11-24' });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.facts).toEqual([
      {
        id: 'a2',
        locatore: 'Locatore',
        posti: 2,
        tenants: 0,
        contractTypes: [],
        periods: [],
      },
      {
        id: 'a1',
        locatore: 'Locatore',
        posti: 3,
        tenants: 2,
        contractTypes: ['1+1', '1+1'],
        // The months of the period over the contracts that give it.
        periods: [{ label: '2026-27', settlement: 'annuale', from: '2026-10', to: '2027-09' }],
      },
    ]);
  });

  it('says so when the folder holds no group, or records that do not read', async () => {
    const gone = new TauriStore('/Dropbox/Altrove', new MemoryFs());
    expect(await loadHomeData(gone, { today: '2026-11-24' })).toEqual({ status: 'unreachable' });
    fs.put(`${ROOT}/_app/dati/apartment/a1.json`, '{"id":"a1"}');
    expect(await loadHomeData(store, { today: '2026-11-24' })).toEqual({ status: 'unreadable' });
  });
});

describe('«Affitti: n su m in regola» (R518)', () => {
  it('is the sum of what «Affitti» says for each apartment, never counted otherwise', async () => {
    const t = await openTrialFolder();
    const data = await loadHomeData(t.store, { today: DEMO_TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    let n = 0;
    let of = 0;
    for (const { id } of data.apartments) {
      const rent = await loadRentData(t.store, { apartmentId: id, today: DEMO_TODAY });
      if (rent.status !== 'loaded') throw new Error(rent.status);
      n += rent.grid.regular.n;
      of += rent.grid.regular.of;
    }
    expect(of).toBeGreaterThan(0);
    expect(data.rents).toEqual({ n, of });
  });

  it('gives the cash balance of each apartment with an account (#35), 0 when nothing counts', async () => {
    fs.put(`${ROOT}/_app/dati/apartment/a1.json`, record('a1', 'Appartamento Uno'));
    fs.put(`${ROOT}/_app/dati/apartment/a2.json`, record('a2', 'Appartamento Due'));
    const base = { v: 1, rev: 1 };
    fs.put(
      `${ROOT}/_app/dati/account/c1.json`,
      JSON.stringify({ ...base, id: 'c1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'p' }),
    );
    fs.put(
      `${ROOT}/_app/dati/transaction/t1.json`,
      JSON.stringify({
        ...base,
        id: 't1',
        apartmentId: 'a1',
        accountId: 'c1',
        date: '2026-11-02',
        amount: -6300,
        description: 'Spesa',
        statementHash: 'h',
      }),
    );
    fs.put(
      `${ROOT}/_app/dati/movementClass/mc-t1.json`,
      JSON.stringify({
        ...base,
        id: 'mc-t1',
        transactionId: 't1',
        kind: 'altro',
        apartmentId: 'a1',
      }),
    );
    const data = await loadHomeData(store, { today: '2026-11-24' });
    expect(data).toMatchObject({ status: 'loaded', cash: { a1: -6300 } });
  });

  it('is inconsistent, with no cash figure, while the store must be checked (#35)', async () => {
    // A save cut short: a record is not the one its operation in the journal left.
    fs.put(`${ROOT}/_app/dati/user/u-1.json`, '{"id":"u-1"}');
    expect(await loadHomeData(store, { today: '2026-11-24' })).toEqual({ status: 'inconsistent' });
  });
});
