import { describe, expect, it } from 'vitest';
import type { Cents } from '@bollette/core';
import { renderTenants } from '../../src/tenants';
import type { RegistrationBox } from '../../src/tenants';
import type { PeriodChoice } from '../../src/settlement-data';
import { tenantsView } from '../../src/tenants-data';
import type { TenantLine, TenantsView } from '../../src/tenants-data';
import { ensureNewFolders, ensureTenantFolder } from '../../src/tenant-folder-data';
import { openTrialFolder } from '../../src/trial-folder';

const c = (n: number) => n as Cents;
const line = (over: Partial<TenantLine>): TenantLine => ({
  tenantId: 't',
  name: 'Marco T.',
  room: 'camera 1',
  situation: 'normale',
  stay: { from: '2025-10', to: '2027-09' } as TenantLine['stay'],
  rent: c(45000),
  forfait: c(3000),
  deposit: { state: 'versata', amount: c(50000), on: '2025-09-22' } as TenantLine['deposit'],
  notes: 0,
  ...over,
});
const VIEW = {
  label: '2026-27',
  from: '2026-10',
  to: '2027-09',
  rows: [
    line({ tenantId: 't1', documents: ['contratto', 'registrazione'] } as Partial<TenantLine>),
    line({
      tenantId: 't2',
      name: 'Luca P.',
      situation: 'arrivo',
      stay: { from: '2025-12' } as TenantLine['stay'],
      deposit: { state: 'mancante', amount: c(50000) },
      notes: 2,
      unsigned: true,
      documents: ['modulo'],
    } as Partial<TenantLine>),
    line({ tenantId: 't3', name: 'Anna V.', deposit: { state: 'non-impostata' }, notes: 1 }),
  ],
  handovers: [{ out: 'Anna V.', lastDay: '2026-12-31', in: 'Chiara M.', month: '2027-01' }],
} as TenantsView;
const PERIODS = [
  { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
] as PeriodChoice[];

const render = (registration?: RegistrationBox) => {
  const outlet = document.createElement('div');
  renderTenants(outlet, {
    kind: 'ready',
    view: VIEW,
    periods: PERIODS,
    apartmentId: 'a1',
    onPeriod: () => undefined,
    onAdd: () => undefined,
    ...(registration === undefined ? {} : { registration }),
  });
  return outlet;
};
const label = (node: Element | null | undefined) => node?.getAttribute('aria-label');

describe('«Inquilini» in English', () => {
  it('the table, its signs and the counts', () => {
    const outlet = render();
    expect(
      [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent),
    ).toEqual([
      'Tenant',
      'Situation',
      'Stay',
      'Rent + flat-rate contribution',
      'Deposit',
      'Documents',
      'Notes',
      'Open',
    ]);
    expect(outlet.querySelector('.banner-title')?.textContent).toBe(
      'Anna V. leaves on 31 December: Chiara M. takes over from 1 January.',
    );
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows[1]?.textContent).toContain('from Dec 2025');
    // Not paid: the sign of «Rents and payments», not words beside the amount (VISUAL-11).
    expect(rows[1]?.querySelector('.deposit-mark [title="Deposit not paid"]')).not.toBeNull();
    expect(rows[1]?.textContent).not.toContain('not paid');
    expect(rows[1]?.textContent).toContain('2 notes');
    expect(rows[2]?.textContent).toContain('1 note');
    expect(rows[2]?.querySelector('[title="Deposit not set"]')).not.toBeNull();
    expect(rows[0]?.textContent).toContain('paid 22/09/2025');
    expect(label(rows[0]?.querySelector('.documents [role=img]'))).toBe(
      'Documents incomplete: the contract and the registration are missing',
    );
    expect(label(rows[1]?.querySelector('.documents [role=img]'))).toBe(
      'Signature missing · the tenant change form is missing',
    );
    expect(label(rows[1]?.querySelector('td.state [role=img]'))).toBe('Arriving');
    expect(outlet.textContent).toContain('Add tenant');
    expect(label(outlet.querySelector('.table-wrap'))).toBe('Tenants, Lease year 2026-27');
  });

  it('the registration of the contracts', () => {
    const box: RegistrationBox = {
      lines: [
        {
          contractId: 'c1',
          months: '10/2026 – 09/2027',
          registered: { code: 'CODICE-PROVA-0001', date: '2026-10-20' },
        },
        {
          contractId: 'c2',
          months: '10/2027 – 09/2028',
          found: { file: 'ricevuta.pdf', code: 'CODICE-PROVA-0002', date: '2027-10-20' },
        },
        { contractId: 'c3', months: '10/2028 – 09/2029' },
      ] as RegistrationBox['lines'],
      save: () => Promise.resolve({ ok: true, text: '' }),
      toast: () => undefined,
      reload: () => undefined,
    };
    const text = render(box).querySelector('.tenants-registration')?.textContent ?? '';
    expect(text).toContain('Contract registration');
    expect(text).toContain('Registered on 20/10/2026 · code CODICE-PROVA-0001');
    expect(text).toContain(
      'Receipt found, ricevuta.pdf: code CODICE-PROVA-0002, registered on 20/10/2027.',
    );
    expect(text).toContain('Save in the contract');
    expect(text).toContain('Registration: not found yet.');
  });

  it('a tenant without a record has a name in English', () => {
    const view = tenantsView({
      apartmentId: 'a1',
      month: '2026-11',
      today: '2026-11-20',
      period: { label: '2026-27', from: '2026-10', to: '2027-09' },
      tenants: [],
      tenancies: [
        {
          id: 's1',
          v: 1,
          rev: 1,
          apartmentId: 'a1',
          tenantId: 'gone',
          from: '2026-10',
          monthlyRent: c(40000),
          monthlyForfait: c(0),
        },
      ],
      payments: [],
      notes: [],
      contracts: [],
    } as unknown as Parameters<typeof tenantsView>[0]);
    expect(view.rows[0]?.name).toBe('Tenant without details');
  });
});

describe('the tenant folders in English', () => {
  it('say what could not be made', async () => {
    const broken = { store: {} } as Parameters<typeof ensureNewFolders>[0];
    expect(await ensureNewFolders(broken, 'a1', '2026-10' as never)).toBe(
      'The tenant folders were not created: create them from the tenant details.',
    );
    const t = await openTrialFolder();
    const io = { store: t.store, profileId: t.userId, clock: t.clock, newId: t.newId };
    expect(await ensureTenantFolder(io, 'nobody')).toEqual({
      ok: false,
      text: 'This stay is no longer there: reload the page.',
    });
  });
});
