import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace } from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { loadPayments } from '../src/payment-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  fs.put(`${ROOT}/_app/dati/${kind}/${value.id}.json`, JSON.stringify({ v: 1, rev: 1, ...value }));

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
    locatore: 'Locatore',
    posti: 2,
    annualitaStart: { month: 10, day: 1 },
  });
  put('tenant', { id: 't1', name: 'Inquilino Uno' });
});

describe('loadPayments: a room changed within a month (R558)', () => {
  it('proposes the stay that starts first, as «Affitti», whatever the order of the files', async () => {
    // The later stay sorts first by id, so the order of the files would pick it.
    put('tenancy', {
      id: 'a-later',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2026-12',
      monthlyRent: 50000,
      monthlyForfait: 9000,
    });
    put('tenancy', {
      id: 'b-earlier',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2026-10',
      to: '2026-12',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    });
    const data = await loadPayments(store, { apartmentId: 'a1', today: '2026-12-20' as ISODate });
    const due = data.payers[0]?.due ?? {};
    expect(due['2026-11' as YearMonth]).toBe(48000);
    expect(due['2026-12' as YearMonth]).toBe(48000);
    expect(due['2027-01' as YearMonth]).toBe(59000);
  });

  it('ends a stay without an end with its contract, as «Affitti»: the next stay asks its own rent', async () => {
    // The old contract names the old stay; the new stay has no contract yet.
    put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2025-10',
      end: '2026-09',
      settlement: 'annuale',
      tenancyIds: ['old'],
    });
    put('tenancy', {
      id: 'old',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2025-10',
      monthlyRent: 40000,
      monthlyForfait: 8000,
    });
    put('tenancy', {
      id: 'new',
      apartmentId: 'a1',
      tenantId: 't1',
      from: '2026-10',
      monthlyRent: 42000,
      monthlyForfait: 8000,
    });
    const data = await loadPayments(store, { apartmentId: 'a1', today: '2026-12-20' as ISODate });
    const due = data.payers[0]?.due ?? {};
    expect(due['2026-09' as YearMonth]).toBe(48000);
    expect(due['2026-10' as YearMonth]).toBe(50000);
    // Past the end of every contract, paid ahead: the stay as written.
    expect(due['2027-12' as YearMonth]).toBe(50000);
  });
});
