import { beforeEach, describe, expect, it } from 'vitest';
import { createWorkspace, isoDate } from '@bollette/core';
import type { Contract, Note, Payment, Tenancy, Tenant, YearMonth } from '@bollette/core';
import { loadTenantsData, tenantsView } from '../src/tenants-data';
import type { TenantsData, TenantsView } from '../src/tenants-data';
import { loadTenantPage } from '../src/tenant-data';
import { loadRentData } from '../src/rent-data';
import { TauriStore } from '../src/tauri-store';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Dropbox/Gruppo';
let fs: MemoryFs;
let store: TauriStore;
const put = (kind: string, value: Record<string, unknown> & { id: string }) =>
  fs.put(`${ROOT}/_app/dati/${kind}/${value.id}.json`, JSON.stringify({ v: 1, rev: 1, ...value }));
const TODAY = isoDate('2026-12-01');

const deposit = (id: string, tenantId: string, date: string, amount: number) =>
  put('payment', {
    id,
    apartmentId: 'a1',
    tenantId,
    date,
    amount,
    confirmed: true,
    kind: 'caparra',
    source: 'manual',
  });
const note = (id: string, targetId: string, extra: Record<string, unknown> = {}) =>
  put('note', {
    id,
    targetType: 'tenancy',
    targetId,
    text: 'Nota',
    profileId: 'u-1',
    at: '2026-11-01T10:00:00.000Z',
    ...extra,
  });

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
    posti: 3,
    annualitaStart: { month: 10, day: 1 },
  });
  // Anna leaves at the end of December 2026 and Chiara takes her place in January.
  put('contract', {
    id: 'c1',
    apartmentId: 'a1',
    type: '1+1',
    start: '2025-10',
    end: '2027-09',
    settlement: 'annuale',
    tenancyIds: ['n1', 'n2', 'n3', 'n4', 'n5'],
    takeovers: [{ month: '2027-01', outTenancyId: 'n2', inTenancyId: 'n4' }],
  });
  const stay = (id: string, tenantId: string, room: string, from: string, more = {}) =>
    put('tenancy', {
      id,
      apartmentId: 'a1',
      tenantId,
      room,
      from,
      monthlyRent: 45000,
      monthlyForfait: 3000,
      ...more,
    });
  stay('n1', 't1', 'camera 2', '2025-10', { expectedDeposit: 50000 });
  stay('n2', 't2', 'camera 1', '2025-10', { to: '2026-12', expectedDeposit: 50000 });
  stay('n3', 't3', 'camera 3', '2025-12', { monthlyRent: 43000 });
  stay('n4', 't4', 'camera 1', '2027-01', { expectedDeposit: 50000 });
  stay('n5', 't5', 'camera 3', '2025-10', { to: '2025-11' });
  put('tenant', { id: 't1', name: 'Marco Uno' });
  put('tenant', { id: 't2', name: 'Anna Due' });
  put('tenant', { id: 't3', name: 'Luca Tre' });
  put('tenant', { id: 't4', name: 'Chiara Quattro' });
  put('tenant', { id: 't5', name: 'Irene Cinque' });
  deposit('d1', 't1', '2025-09-10', 20000);
  deposit('d2', 't1', '2025-09-22', 30000);
  deposit('d3', 't2', '2025-09-20', 50000);
  deposit('d5', 't5', '2025-09-18', 40000);
  deposit('d6', 't5', '2025-12-05', -40000);
  note('o1', 'n3');
  note('o2', 'n3');
  note('o3', 'n3', { deleted: true });
  note('o4', 'n1', { targetType: 'contract' });
});

const view = (data: TenantsData): TenantsView => {
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.view;
};

describe('loadTenantsData', () => {
  it('opens on the period of today, a row for each tenant by room', async () => {
    const data = await loadTenantsData(store, { apartmentId: 'a1', today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.periods.map((p) => p.label)).toEqual(['2025-26', '2026-27']);
    const { label, rows, handovers } = data.view;
    expect(label).toBe('2026-27');
    expect(rows.map((r) => [r.name, r.room, r.situation])).toEqual([
      ['Anna Due', 'camera 1', 'uscita'],
      ['Chiara Quattro', 'camera 1', 'arrivo'],
      ['Marco Uno', 'camera 2', 'normale'],
      ['Luca Tre', 'camera 3', 'normale'],
    ]);
    const [anna, chiara, marco, luca] = rows;
    // The stay as the contract ends it; one left open has no end.
    expect(marco?.stay).toEqual({ from: '2025-10', to: '2027-09' });
    expect(anna?.stay).toEqual({ from: '2025-10', to: '2026-12' });
    expect([luca?.rent, luca?.forfait]).toEqual([43000, 3000]);
    expect(marco?.deposit).toEqual({ state: 'versata', amount: 50000, on: '2025-09-22' });
    expect(anna?.deposit).toEqual({ state: 'da-restituire', amount: 50000 });
    expect(chiara?.deposit).toEqual({ state: 'mancante', amount: 50000 });
    expect(luca?.deposit).toEqual({ state: 'non-impostata' });
    expect(rows.map((r) => r.notes)).toEqual([0, 0, 0, 2]);
    expect(handovers).toEqual([
      { out: 'Anna Due', lastDay: '2026-12-31', in: 'Chiara Quattro', month: '2027-01' },
    ]);
  });

  it('says the documents of each row: forms of the folder, contract file, registration (plan 82, #15)', async () => {
    const folder = (id: string) => {
      fs.dirs.add(`${ROOT}/Appartamento-Uno/Affitti/${id}`);
      put('tenantFolder', { id, apartmentId: 'a1', path: `Appartamento-Uno/Affitti/${id}` });
    };
    // Plan 94: an owners' rent folder in old data is never used.
    put('moduleTemplate', { id: 'a1', templates: {}, rentFolder: 'Affitti' });
    folder('n1');
    folder('n2');
    folder('n3');
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n1/20251001_Marco__cauzione_conferma.docx`, 'doc');
    fs.put(
      `${ROOT}/Appartamento-Uno/Affitti/n1/20251001_Marco__cauzione_conferma_firmato.pdf`,
      'pdf',
    );
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n2/20251001_Anna__cauzione_conferma.docx`, 'doc');
    fs.put(
      `${ROOT}/Appartamento-Uno/Affitti/n2/20251001_Anna__cauzione_conferma_firmato.pdf`,
      'pdf',
    );
    const rows = async () =>
      new Map(
        view(await loadTenantsData(store, { apartmentId: 'a1', today: TODAY })).rows.map((r) => [
          r.tenantId,
          r.documents,
        ]),
      );
    let docs = await rows();
    // Without a contract file in «Contratto» and without the registration.
    expect(docs.get('t1')).toEqual(['contratto', 'registrazione']);
    // Who leaves in the period needs the return form too.
    expect(docs.get('t2')).toEqual(['contratto', 'registrazione', 'restituzione']);
    expect(docs.get('t3')).toEqual(['modulo', 'contratto', 'registrazione']);
    // No folder of the stay: nothing is said.
    expect(docs.get('t4')).toBeUndefined();
    // A folder remembered but no longer on the disk: nothing is said either (R499).
    put('tenantFolder', { id: 'n4', apartmentId: 'a1', path: 'Appartamento-Uno/Affitti/n4' });
    expect((await rows()).get('t4')).toBeUndefined();
    fs.dirs.add(`${ROOT}/Appartamento-Uno/Contratti/2025-2026`);
    fs.dirs.add(`${ROOT}/Appartamento-Uno/Contratti/2025-2026/Contratto`);
    fs.put(
      `${ROOT}/Appartamento-Uno/Contratti/2025-2026/Contratto/20250915_Marco__contratto.docx`,
      'doc',
    );
    put('contract', {
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
      tenancyIds: ['n1', 'n2', 'n3', 'n4', 'n5'],
      takeovers: [{ month: '2027-01', outTenancyId: 'n2', inTenancyId: 'n4' }],
      registration: { code: 'CODICE', date: '2025-10-20' },
    });
    docs = await rows();
    expect(docs.get('t1')).toEqual([]);
    expect(docs.get('t3')).toEqual(['modulo']);
  });

  it('R548: a deposit paid with its form and the signed copy has its papers, in the list and in «Affitti»', async () => {
    const dir = `${ROOT}/Appartamento-Uno/Affitti/n1`;
    const papers = async () => {
      const marco = view(
        await loadTenantsData(store, { apartmentId: 'a1', today: TODAY }),
      ).rows.find((r) => r.tenantId === 't1');
      const rent = await loadRentData(store, { apartmentId: 'a1', today: TODAY });
      if (rent.status !== 'loaded') throw new Error(rent.status);
      const row = rent.grid.rows.find((r) => r.tenantId === 't1');
      expect(row?.deposit.status).toBe('versata');
      return [
        marco?.deposit.state === 'versata' && marco.deposit.papers === true,
        row?.deposit.papers === true,
      ];
    };
    // No folder: the documents are not known, the deposit is only paid.
    expect(await papers()).toEqual([false, false]);
    fs.dirs.add(dir);
    put('tenantFolder', { id: 'n1', apartmentId: 'a1', path: 'Appartamento-Uno/Affitti/n1' });
    fs.put(`${dir}/20251001_Marco__cauzione_conferma.docx`, 'doc');
    expect(await papers()).toEqual([false, false]);
    fs.put(`${dir}/20251001_Marco__cauzione_conferma_firmato.pdf`, 'pdf');
    // The contract file and the registration are not the deposit's documents.
    expect(await papers()).toEqual([true, true]);
    // R552 review: Marco stays on in a new stay with a folder of its own, still empty: the
    // papers of his first stay are still his, and no deposit form is asked again.
    put('tenancy', {
      id: 'n1',
      apartmentId: 'a1',
      tenantId: 't1',
      room: 'camera 2',
      from: '2025-10',
      to: '2026-09',
      monthlyRent: 45000,
      monthlyForfait: 3000,
      expectedDeposit: 50000,
    });
    put('tenancy', {
      id: 'n9',
      apartmentId: 'a1',
      tenantId: 't1',
      room: 'camera 2',
      from: '2026-10',
      monthlyRent: 45000,
      monthlyForfait: 3000,
      expectedDeposit: 50000,
    });
    fs.dirs.add(`${ROOT}/Appartamento-Uno/Affitti/n9`);
    put('tenantFolder', { id: 'n9', apartmentId: 'a1', path: 'Appartamento-Uno/Affitti/n9' });
    expect(await papers()).toEqual([true, true]);
    const marco = view(await loadTenantsData(store, { apartmentId: 'a1', today: TODAY })).rows.find(
      (r) => r.tenantId === 't1',
    );
    expect(marco?.documents).not.toContain('modulo');
  });

  it('marks the stays in course whose signed deposit form is missing (plan 75)', async () => {
    const folder = (id: string, extra: Record<string, unknown> = {}) => {
      fs.dirs.add(`${ROOT}/Appartamento-Uno/Affitti/${id}`);
      put('tenantFolder', {
        id,
        apartmentId: 'a1',
        path: `Appartamento-Uno/Affitti/${id}`,
        ...extra,
      });
    };
    folder('n1');
    folder('n2', { signedOn: '2025-10-05' });
    folder('n3');
    for (const id of ['n1', 'n2', 'n3']) {
      fs.put(`${ROOT}/Appartamento-Uno/Affitti/${id}/20251201_Luca__cauzione_conferma.docx`, 'doc');
    }
    fs.put(`${ROOT}/Appartamento-Uno/Affitti/n3/20251201_Luca__cauzione_firmato.pdf`, 'pdf');
    const rows = view(await loadTenantsData(store, { apartmentId: 'a1', today: TODAY })).rows;
    expect(rows.filter((r) => r.unsigned === true).map((r) => r.name)).toEqual(['Marco Uno']);
  });

  it('shows another period, with who left and got the deposit back', async () => {
    const { rows, handovers } = view(
      await loadTenantsData(store, { apartmentId: 'a1', periodLabel: '2025-26', today: TODAY }),
    );
    expect(rows.map((r) => [r.name, r.situation])).toEqual([
      ['Anna Due', 'normale'],
      ['Marco Uno', 'normale'],
      // Left in November 2025: «Uscito» (choice of user1).
      ['Irene Cinque', 'uscito'],
      ['Luca Tre', 'normale'],
    ]);
    expect(rows[2]?.deposit).toEqual({ state: 'restituita', amount: 40000 });
    // A takeover outside the period is not announced.
    expect(handovers).toEqual([]);
  });

  it('does not announce a takeover that has already happened', async () => {
    const { handovers, rows } = view(
      await loadTenantsData(store, { apartmentId: 'a1', today: isoDate('2027-02-01') }),
    );
    expect(handovers).toEqual([]);
    expect(rows.find((r) => r.name === 'Chiara Quattro')?.situation).toBe('cessionario');
  });

  it('marks a takeover of the same month «cessionario», one of a later month «arrivo»', async () => {
    const { rows } = view(
      await loadTenantsData(store, { apartmentId: 'a1', today: isoDate('2027-01-15') }),
    );
    expect(rows.find((r) => r.name === 'Chiara Quattro')?.situation).toBe('cessionario');
  });

  it('shows the period of today for a label it does not know', async () => {
    const { label } = view(
      await loadTenantsData(store, { apartmentId: 'a1', periodLabel: '1999-00', today: TODAY }),
    );
    expect(label).toBe('2026-27');
  });

  it('says what is missing instead of a list', async () => {
    expect(await loadTenantsData(store, { apartmentId: 'zz', today: TODAY })).toEqual({
      status: 'missing',
    });
    put('apartment', {
      id: 'a2',
      name: 'Due',
      locatore: 'Locatore',
      posti: 1,
      annualitaStart: { month: 10, day: 1 },
    });
    expect(await loadTenantsData(store, { apartmentId: 'a2', today: TODAY })).toEqual({
      status: 'no-period',
    });
    fs.put(`${ROOT}/_app/dati/tenant/t9.json`, '{');
    expect(await loadTenantsData(store, { apartmentId: 'a1', today: TODAY })).toEqual({
      status: 'unreadable',
    });
    const empty = new TauriStore('/Dropbox/Vuota', new MemoryFs());
    expect(await loadTenantsData(empty, { apartmentId: 'a1', today: TODAY })).toEqual({
      status: 'unreachable',
    });
  });
});

describe('loadTenantPage', () => {
  it('the figure of the exit disappears once the deposit is kept whole (E6)', async () => {
    for (const year of ['2025', '2026'])
      put('legalRate', { id: `tasso-${year}`, year, rateBp: 200 });
    const query = { apartmentId: 'a1', tenantId: 't2', today: TODAY };
    const before = await loadTenantPage(store, query);
    if (before.status !== 'loaded') throw new Error(before.status);
    expect(before.page.exitTotal).toBeTypeOf('number');
    put('payment', {
      id: 'pay-trattenuta-a1-t2',
      apartmentId: 'a1',
      tenantId: 't2',
      date: '2026-12-02',
      amount: 0,
      confirmed: true,
      kind: 'caparra',
      source: 'manual',
    });
    const after = await loadTenantPage(store, query);
    if (after.status !== 'loaded') throw new Error(after.status);
    expect(after.page.exitTotal).toBeUndefined();
  });

  it('reads the page of a tenant from the folder: head, years, who takes over', async () => {
    put('payment', {
      id: 'r1',
      apartmentId: 'a1',
      tenantId: 't2',
      date: '2026-11-04',
      amount: 48000,
      confirmed: true,
      kind: 'canone',
      forMonth: '2026-11',
      source: 'manual',
    });
    const data = await loadTenantPage(store, { apartmentId: 'a1', tenantId: 't2', today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    expect(data.page).toMatchObject({
      name: 'Anna Due',
      apartmentName: 'Appartamento Uno',
      room: 'camera 1',
      situation: 'uscita',
      since: '2025-10',
      exit: '2026-12-31',
    });
    expect(data.page.years.map((y) => y.label)).toEqual(['2025-26', '2026-27']);
    const months = data.page.years[1]?.months ?? [];
    expect(months[1]).toEqual({ month: '2026-11', state: 'paid', paidOn: '2026-11-04' });
    expect(months[3]).toEqual({ month: '2027-01', state: 'after', successor: 'Chiara Quattro' });
    // No statement of the deposit yet (the core refuses or has no rate): no figure, no failure.
    expect(data.page.exitTotal).toBeUndefined();
    // Every period of the stay is either computed or said as not computable, none lost.
    expect([...data.page.settlements.map((s) => s.label), ...data.page.uncomputed].sort()).toEqual([
      '2025-26',
      '2026-27',
    ]);
  });

  it('gives the notes of the stay, the card without its record fields and the reminder (plan 82)', async () => {
    note('o5', 'n3', { profileId: 'u-9', text: 'Altra nota', at: '2026-11-02T10:00:00.000Z' });
    put('tenantCard', { id: 't3', residence: 'Residenza' });
    put('account', { id: 'acc-1', apartmentId: 'a1', label: 'Conto', bankProfileId: 'bp-1' });
    put('statement', {
      id: 'st-1',
      accountId: 'acc-1',
      bankProfileId: 'bp-1',
      fileName: 'st-1.csv',
      suggestedPath: 'estratti/st-1.csv',
      from: '2026-11-01',
      to: '2026-11-30',
      periodSource: 'manual',
      rowCount: 0,
      transactionIds: [],
      held: [],
    });
    const data = await loadTenantPage(store, { apartmentId: 'a1', tenantId: 't3', today: TODAY });
    if (data.status !== 'loaded') throw new Error(data.status);
    // o3 is deleted and o4 is on the contract; an unknown author is said by id.
    expect(data.page.notes).toEqual([
      { text: 'Nota', by: 'Utente', at: '2026-11-01T10:00:00.000Z' },
      { text: 'Nota', by: 'Utente', at: '2026-11-01T10:00:00.000Z' },
      { text: 'Altra nota', by: 'u-9', at: '2026-11-02T10:00:00.000Z' },
    ]);
    expect(data.page.card).toEqual({ residence: 'Residenza' });
    // November is covered by the statement and not paid: 430,00 + 30,00.
    expect(data.page.reminder).toEqual({
      months: [{ month: '2026-11', amount: 46000 }],
      proposals: [],
    });
    const none = await loadTenantPage(store, { apartmentId: 'a1', tenantId: 't4', today: TODAY });
    if (none.status !== 'loaded') throw new Error(none.status);
    expect(none.page).not.toHaveProperty('reminder');
    expect(none.page).not.toHaveProperty('card');
  });

  it('says missing, unreadable and unreachable', async () => {
    const q = { tenantId: 't2', today: TODAY };
    expect(await loadTenantPage(store, { ...q, apartmentId: 'boh' })).toEqual({
      status: 'missing',
    });
    expect(await loadTenantPage(store, { ...q, apartmentId: 'a1', tenantId: 'boh' })).toEqual({
      status: 'missing',
    });
    fs.put(`${ROOT}/_app/dati/tenant/t9.json`, '{');
    expect(await loadTenantPage(store, { ...q, apartmentId: 'a1' })).toEqual({
      status: 'unreadable',
    });
    const empty = new TauriStore('/Dropbox/Vuota', new MemoryFs());
    expect(await loadTenantPage(empty, { ...q, apartmentId: 'a1' })).toEqual({
      status: 'unreachable',
    });
  });
});

describe('tenantsView', () => {
  const base = { v: 1 as const, rev: 1 };
  const stay = (id: string, tenantId: string, from: string, more: Record<string, unknown> = {}) =>
    ({
      ...base,
      id,
      apartmentId: 'a1',
      tenantId,
      room: 'camera 1',
      from,
      monthlyRent: 40000,
      monthlyForfait: 2000,
      ...more,
    }) as Tenancy;
  const pay = (id: string, tenantId: string, amount: number, more: Record<string, unknown> = {}) =>
    ({
      ...base,
      id,
      apartmentId: 'a1',
      tenantId,
      date: '2025-09-15',
      amount,
      confirmed: true,
      kind: 'caparra',
      source: 'manual',
      ...more,
    }) as Payment;
  const contract = (more: Record<string, unknown> = {}) =>
    ({
      ...base,
      id: 'c1',
      apartmentId: 'a1',
      type: '1+1',
      start: '2025-10',
      end: '2027-09',
      settlement: 'annuale',
      tenancyIds: ['n1', 'n2', 'n3', 'n4'],
      ...more,
    }) as Contract;
  const people = ['t1', 't2', 't3', 't4'].map((id) => ({ ...base, id, name: `Nome ${id}` }));
  const make = (input: {
    tenancies: Tenancy[];
    payments?: Payment[];
    contracts?: Contract[];
    tenants?: Tenant[];
    notes?: Note[];
    today?: string;
    unsigned?: Set<string>;
  }) =>
    tenantsView({
      apartmentId: 'a1',
      period: { label: '2026-27', from: '2026-10' as YearMonth, to: '2027-09' as YearMonth },
      month: (input.today ?? '2026-12-01').slice(0, 7) as YearMonth,
      today: isoDate(input.today ?? '2026-12-01'),
      tenancies: input.tenancies,
      tenants: input.tenants ?? (people as Tenant[]),
      contracts: input.contracts ?? [contract()],
      payments: input.payments ?? [],
      notes: input.notes ?? [],
      ...(input.unsigned === undefined ? {} : { unsigned: input.unsigned }),
    });

  it('marks a row by its own stay, not by an older one of the tenant (plan 75)', () => {
    const tenancies = [
      stay('n1', 't1', '2025-10', { to: '2026-10' }),
      stay('n2', 't1', '2026-11'),
      stay('n3', 't2', '2025-10'),
    ];
    const marked = (ids: string[]) =>
      make({ tenancies, unsigned: new Set(ids) })
        .rows.filter((r) => r.unsigned === true)
        .map((r) => r.tenantId);
    expect(marked(['n1'])).toEqual([]);
    expect(marked(['n2', 'n3'])).toEqual(['t1', 't2']);
  });

  it('who stays into a new contract (R552) is not leaving; who does not, is', () => {
    const old = contract({ end: '2027-03', tenancyIds: ['n1', 'n3'] });
    const renewed = contract({ id: 'c2', start: '2027-04', end: '2031-03', tenancyIds: ['n2'] });
    const { rows } = make({
      tenancies: [
        stay('n1', 't1', '2025-10', { to: '2027-03' }),
        stay('n2', 't1', '2027-04'),
        stay('n3', 't2', '2025-10', { room: 'camera 2' }),
      ],
      contracts: [old, renewed],
      payments: [pay('p1', 't1', 80000), pay('p2', 't2', 80000)],
      today: '2027-05-10',
    });
    expect(rows.map((r) => [r.tenantId, r.situation, r.deposit.state])).toEqual([
      ['t1', 'normale', 'versata'],
      ['t2', 'uscito', 'da-restituire'],
    ]);
  });

  it('R554: who stays across months without a contract is not leaving; with a contract between, as before', () => {
    // The old contract ends with the lease year 2026-27, the new one starts in December 2027.
    const old = contract({ end: '2027-09', tenancyIds: ['n1', 'n3'] });
    const renewed = contract({ id: 'c2', start: '2027-12', end: '2031-11', tenancyIds: ['n2'] });
    const view = (contracts: Contract[], today: string) =>
      make({
        tenancies: [
          stay('n1', 't1', '2025-10', { to: '2027-09' }),
          stay('n2', 't1', '2027-12'),
          stay('n3', 't2', '2025-10', { room: 'camera 2' }),
        ],
        contracts,
        payments: [pay('p1', 't1', 80000), pay('p2', 't2', 80000)],
        today,
      }).rows.map((r) => [r.tenantId, r.situation, r.deposit.state]);
    // October and November 2027 without a contract: t1 stays, in the gap and after.
    for (const today of ['2027-10-10', '2028-01-10']) {
      expect(view([old, renewed], today)).toEqual([
        ['t1', 'normale', 'versata'],
        ['t2', 'uscito', 'da-restituire'],
      ]);
    }
    // Another contract in the gap: t1 left at the end of September, as before.
    const between = contract({ id: 'c3', start: '2027-10', end: '2027-11', tenancyIds: [] });
    expect(view([old, between, renewed], '2027-10-10')).toEqual([
      ['t1', 'uscito', 'da-restituire'],
      ['t2', 'uscito', 'da-restituire'],
    ]);
  });

  it('reads only this apartment and live records', () => {
    const { rows } = make({
      tenancies: [
        stay('n1', 't1', '2025-10'),
        stay('n2', 't2', '2025-10', { apartmentId: 'a2' }),
        stay('n3', 't3', '2025-10', { deleted: true }),
        stay('n4', 't4', '2025-10'),
      ],
      tenants: [people[0], { ...people[3], deleted: true }] as Tenant[],
      payments: [pay('p1', 't1', 50000, { apartmentId: 'a2' })],
    });
    expect(rows.map((r) => [r.name, r.deposit.state])).toEqual([
      ['Inquilino senza scheda', 'non-impostata'],
      ['Nome t1', 'non-impostata'],
    ]);
  });

  it('says a deposit paid in part, and how much was given back', () => {
    const { rows } = make({
      tenancies: [
        stay('n1', 't1', '2025-10', { expectedDeposit: 50000 }),
        stay('n2', 't2', '2025-10', { room: 'camera 2' }),
      ],
      payments: [
        pay('p1', 't1', 20000),
        pay('p2', 't2', 50000),
        pay('p3', 't2', -43000, { date: '2026-11-10' }),
      ],
    });
    expect(rows.map((r) => r.deposit)).toEqual([
      { state: 'diversa', amount: 20000, expected: 50000 },
      { state: 'restituita', amount: 43000 },
    ]);
  });

  it('a deposit kept whole (E6) is «trattenuta», not «da restituire»', () => {
    const { rows } = make({
      tenancies: [stay('n1', 't1', '2025-10', { to: '2026-10' })],
      payments: [pay('p1', 't1', 50000), pay('p2', 't1', 0, { date: '2026-11-10' })],
    });
    expect(rows.map((r) => r.deposit)).toEqual([{ state: 'trattenuta' }]);
  });

  it('keeps the last stay of the period and drops a takeover without its stays', () => {
    const { rows, handovers } = make({
      tenancies: [
        stay('n1', 't1', '2025-10', { to: '2026-10' }),
        stay('n2', 't1', '2027-03', { room: 'camera 2' }),
      ],
      contracts: [
        contract({ takeovers: [{ month: '2027-01', outTenancyId: 'n1', inTenancyId: 'gone' }] }),
      ],
    });
    // shortcut of R429: the stay of October is not shown beside the one of March.
    expect(rows.map((r) => [r.room, r.stay])).toEqual([
      ['camera 2', { from: '2027-03', to: '2027-09' }],
    ]);
    expect(handovers).toEqual([]);
  });

  it('shows everyone of a contract that has ended as gone, once its last month is over', () => {
    const tenancies = [stay('n1', 't1', '2025-10')];
    expect(make({ tenancies, today: '2027-09-15' }).rows[0]?.situation).toBe('normale');
    expect(make({ tenancies, today: '2027-10-01' }).rows[0]?.situation).toBe('uscito');
  });
});
