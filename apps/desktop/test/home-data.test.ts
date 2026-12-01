import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace } from '@bollette/core';
import { loadHomeData } from '../src/home-data';
import { homeModel } from '../src/home-model';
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
