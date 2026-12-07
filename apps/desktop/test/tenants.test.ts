import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents } from '@bollette/core';
import { renderTenants } from '../src/tenants';
import type { PeriodChoice } from '../src/settlement-data';
import type { TenantLine, TenantsView } from '../src/tenants-data';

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
const VIEW: TenantsView = {
  label: '2026-27',
  from: '2026-10',
  to: '2027-09',
  rows: [
    line({ tenantId: 't1' }),
    line({
      tenantId: 't2',
      name: 'Luca P.',
      situation: 'cessionario',
      stay: { from: '2025-12' } as TenantLine['stay'],
      deposit: { state: 'mancante', amount: c(50000) },
      notes: 2,
    }),
    line({
      tenantId: 't3',
      name: 'Anna V.',
      room: undefined,
      situation: 'uscita',
      deposit: { state: 'da-restituire', amount: c(50000) },
      notes: 1,
    }),
    line({ tenantId: 't4', name: 'Irene C.', deposit: { state: 'non-impostata' } }),
    line({
      tenantId: 't5',
      name: 'Sofia B.',
      situation: 'uscito',
      deposit: { state: 'diversa', amount: c(20000), expected: c(50000) },
    }),
  ],
  handovers: [{ out: 'Anna V.', lastDay: '2026-12-31', in: 'Chiara M.', month: '2027-01' }],
} as TenantsView;
const PERIODS = [
  { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
  { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
] as PeriodChoice[];

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('renderTenants', () => {
  it('shows the period, the takeover to come and a row for each tenant', () => {
    const onPeriod = vi.fn();
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod,
    });
    const period = outlet.querySelector('select');
    expect(period?.value).toBe('2026-27');
    if (period === null) throw new Error('no period');
    period.value = '2025-26';
    period.dispatchEvent(new Event('change'));
    expect(onPeriod).toHaveBeenCalledWith('2025-26');
    expect(texts('.banner-title')).toEqual([
      'Anna V. esce il 31 dicembre: Chiara M. subentra dal 1° gennaio.',
    ]);
    const heads = [...outlet.querySelectorAll('thead th')].map((th) => th.firstChild?.textContent);
    expect(heads).toEqual([
      'Inquilino',
      'Situazione',
      'Presenza',
      'Affitto + forfait',
      'Caparra',
      'Note',
      'Apri',
    ]);
    const rows = [...outlet.querySelectorAll('tbody tr')];
    expect(rows.map((r) => r.querySelector('th')?.textContent)).toEqual([
      'MMarco T.camera 1',
      'LLuca P.camera 1',
      'AAnna V.',
      'IIrene C.camera 1',
      'SSofia B.camera 1',
    ]);
    expect(rows.map((r) => r.querySelector('[role=img]')?.getAttribute('aria-label'))).toEqual([
      'Normale',
      'Cessionario',
      'In uscita',
      'Normale',
      'Uscito',
    ]);
    const cells = (r: Element) =>
      [...r.querySelectorAll('td:not(.action)')].map((td) =>
        td.textContent?.replace(/\u00a0/g, ' '),
      );
    expect(rows.map(cells)).toEqual([
      ['', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '€ 500,00versata 22/09/2025', '—'],
      ['', 'da dic 2025', '€ 450,00 + € 30,00', '€ 500,00attesa, non versata', '2 note'],
      ['', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '€ 500,00da restituire', '1 nota'],
      // A deposit to set is up to the person: the triangle, with its word under it.
      ['', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', 'non impostata', '—'],
      ['—', 'ott 2025 – set 2027', '€ 450,00 + € 30,00', '€ 200,00attesa € 500,00', '—'],
    ]);
    expect(texts('.page-note')[0]).toMatch(/^Dati personali/);
    // The row opens the page of its tenant, by the link of the name.
    const open = rows[0]?.querySelector<HTMLAnchorElement>('a.row-open');
    expect(open?.getAttribute('href')).toMatch(/^#\/appartamenti\/a1\/inquilini\/.+/);
    // From anywhere on the row, once.
    const clicked = vi.fn((event: Event) => event.preventDefault());
    open?.addEventListener('click', clicked);
    rows[0]?.querySelector('td')?.click();
    open?.click();
    expect(clicked).toHaveBeenCalledTimes(2);
    const unset = rows[3]?.querySelectorAll('td')[3]?.querySelector<HTMLElement>('.sign');
    expect(unset?.className).toBe('sign sign-todo');
    expect(unset?.title).toBe('Caparra non impostata');
    expect(unset?.getAttribute('aria-hidden')).toBe('true');
    // «Cessionario» is in order with something of its own: the soft tick, not the ring.
    expect(rows[1]?.querySelector('[role=img]')?.className).toBe('sign sign-ok-soft');
    // One shape, one entry (signs.ts).
    const shapes = [...outlet.querySelectorAll('.legend .legend-item > *:first-child')].map(
      (s) => s.className,
    );
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it('says a signed deposit form is missing beside the deposit (plan 75)', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: {
        ...VIEW,
        rows: [line({ unsigned: true }), line({ tenantId: 't2', name: 'Luca P.' })],
      },
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    const cells = [...outlet.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '');
    expect(cells[0]).toContain('modulo firmato mancante');
    expect(cells[1]).not.toContain('modulo firmato');
    expect(outlet.querySelector('[title="Modulo firmato mancante"]')).not.toBeNull();
  });

  it('says when nobody is in the period and has no banner without takeovers', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: { ...VIEW, rows: [], handovers: [] },
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    expect(outlet.querySelector('.banner')).toBeNull();
    expect(texts('p.muted')).toEqual(['Nessun inquilino nel periodo Annualità 2026-27.']);
  });

  it('names the region by its period and says each dash on hover (testing of 2 December)', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
    });
    expect(outlet.querySelector('.table-wrap')?.getAttribute('aria-label')).toBe(
      'Inquilini, Annualità 2026-27',
    );
    const dashes = [...outlet.querySelectorAll('tbody .dash')];
    expect(dashes.length).toBeGreaterThan(0);
    for (const d of dashes) expect(d.getAttribute('title')).toBe(d.getAttribute('aria-label'));
  });

  it('gives the focus back to the period after a change of period', () => {
    renderTenants(outlet, {
      kind: 'ready',
      view: VIEW,
      periods: PERIODS,
      apartmentId: 'a1',
      onPeriod: vi.fn(),
      focusPeriod: true,
    });
    expect(document.activeElement).toBe(outlet.querySelector('.settlement-bar select'));
  });

  it('shows loading, the error with Riprova and each state without data', () => {
    renderTenants(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    const onRetry = vi.fn();
    renderTenants(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.getAttribute('aria-busy')).toBeNull();
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
    renderTenants(outlet, { kind: 'missing' });
    expect(texts('p.muted')).toEqual(['Questo appartamento non è nel gruppo.']);
    renderTenants(outlet, { kind: 'no-period' });
    expect(texts('p.muted')).toEqual([
      'Questo appartamento non ha ancora un periodo: serve un contratto.',
    ]);
  });
});
