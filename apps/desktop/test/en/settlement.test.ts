import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate } from '@bollette/core';
import { renderSettlement } from '../../src/settlement';
import type { SettlementActions } from '../../src/settlement';
import type { PeriodChoice, SettlementView, TenantRow } from '../../src/settlement-data';
import { infoText } from '../helpers/info';

const c = (n: number) => n as Cents;
const row = (over: Partial<TenantRow>): TenantRow => ({
  tenantId: 't',
  name: 'Marco T.',
  months: 12,
  costs: c(41860),
  forfait: c(36000),
  due: c(5860),
  remaining: c(5860),
  state: 'da-pagare',
  settle: { main: c(5860), supplementary: c(0) },
  ...over,
});
const view = (over: Partial<SettlementView> = {}): SettlementView => ({
  label: '2025-26',
  from: '2025-10' as SettlementView['from'],
  to: '2026-09' as SettlementView['to'],
  step: { state: 'sent', closedOn: '2026-10-12', sentOn: '2026-10-15', settled: 1 },
  costs: c(187300),
  forfait: c(174000),
  difference: c(13300),
  items: 31,
  pending: 0,
  bills: 31,
  unassigned: c(0),
  toReceive: { amount: c(5860), names: ['Marco T.'] },
  toReturn: { amount: c(5460), names: ['Anna V.'], deposit: ['Anna V.'] },
  rows: [
    row({ tenantId: 't1' }),
    row({
      tenantId: 't2',
      name: 'Anna V.',
      months: 1,
      due: c(-5460),
      remaining: c(-5460),
      state: 'deposit',
      settle: undefined,
    }),
  ],
  categories: [
    { category: 'elettricita', amount: c(61240), count: 1 },
    { category: 'condominio', amount: c(21300), count: 3 },
  ],
  ...over,
});
const PERIODS = [
  { label: '2025-26', from: '2025-10', to: '2026-09', settlement: 'annuale' },
] as PeriodChoice[];

let outlet: HTMLElement;
const actions = {
  period: vi.fn(),
  exportExcel: vi.fn(),
  markSent: vi.fn(),
  markSettled: vi.fn(),
  copy: vi.fn(),
  saveMessage: vi.fn(),
  close: vi.fn(),
  reopen: vi.fn(),
  toast: vi.fn(),
  reload: vi.fn(),
} as unknown as SettlementActions;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const draw = (over: Partial<SettlementView> = {}, today = '2026-11-24') =>
  renderSettlement(outlet, {
    kind: 'ready',
    view: view(over),
    periods: PERIODS,
    apartmentId: 'a1',
    apartmentName: 'Flat One',
    today: today as ISODate,
    actions,
    billsPeriod: '2025-26',
  });
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');
const buttons = () => [...outlet.querySelectorAll('button:not(.info-button):not(.icon-button)')];

describe('«Conguaglio» in English', () => {
  it('the steps, the figures, the tenants and their states', () => {
    draw();
    expect(texts('.steps .step-text')).toEqual([
      'Closed on 12/10/2026',
      'Sent on 15/10/2026',
      'Paid in full: 1/2',
    ]);
    expect(texts('.settlement-box .figure-label')).toEqual([
      'Costs of the lease year',
      '31 items found in the bank statement',
      'Flat-rate contribution received',
      'Difference',
      'To receive',
      'from Marco',
      'To refund',
      'to Anna, with the deposit',
    ]);
    expect(texts('.section-head .muted')).toEqual(['2 tenants · 13 months of stay']);
    expect(texts('thead th')).toContain('Remaining');
    expect(
      [...outlet.querySelectorAll('tbody [role=img]')].map((s) => s.getAttribute('aria-label')),
    ).toEqual(['To receive', 'To refund with the deposit']);
    expect(texts('.category-row .list-detail')).toEqual(['1 bill', '3 instalments']);
    expect(texts('.category-row .list-title-plain')).toEqual(['Electricity', 'Building fees']);
    // Choice 7: a link to the «Excel» tab in place of «Export Excel».
    expect(outlet.querySelector('.settlement-bar a.link')?.textContent).toBe('Go to the Excel tab');
    expect(buttons().map((b) => b.textContent)).toEqual([
      'Record a balance payment',
      'Reopen the settlement',
      // Choice 30: the € in the details of the row, an icon with its name.
      '',
      'Copy the text',
      'Save as .txt',
    ]);
    // The message is the tenants': Italian, and said so.
    const message = outlet.querySelector('.message-text');
    expect(message?.textContent).toMatch(/^Ciao a tutti/);
    expect(message?.getAttribute('lang')).toBe('it');
    // The notes of the figures are in their «i» (audit H2).
    expect(infoText(outlet, 'About Difference')).toBe(
      'Costs minus flat-rate contribution received.',
    );
    expect(infoText(outlet, 'About Settlement')).toBe(
      'Only the items found in the bank statement go into the settlement. You mark «Paid in full» yourself.',
    );
  });

  it('several names and the deposit, one by one', () => {
    draw({
      toReceive: { amount: c(100), names: ['Marco T.', 'Luca P.', 'Irene C.'] },
      toReturn: { amount: c(5560), names: ['Anna V.', 'Sofia B.'], deposit: ['Anna V.'] },
    });
    expect(texts('.settlement-box .figure-label').filter((_, i) => i === 5 || i === 7)).toEqual([
      // A name not among the rows is said whole.
      'from Marco, Luca P. and Irene C.',
      'to Anna\u00a0(with\u00a0the\u00a0deposit) and Sofia B.',
    ]);
  });

  it('a provisional period over, with its items waiting, and the closing panel', () => {
    draw({ step: { state: 'provisional' }, pending: 1 });
    expect(texts('.settlement-provisional')).toEqual([
      'Provisional settlement: the period is not closed yet. 1 item waiting.',
    ]);
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Close the settlement')
      ?.click();
    expect(outlet.querySelector('.close-panel h2')?.textContent).toBe(
      'Close the settlement · Lease year 2025-26?',
    );
    draw({ step: { state: 'provisional', reopenedOn: '2026-11-02' }, pending: 2 });
    expect(texts('.settlement-provisional')).toEqual([
      'Settlement reopened on 02/11/2026: the calculation is provisional again. 2 items waiting.',
    ]);
  });

  it('the panel «Segna un saldo»', () => {
    draw();
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Record a balance payment')
      ?.click();
    const panel = outlet.querySelector('.settle-panel');
    expect(panel?.querySelector('h2')?.textContent).toBe(
      'Record a balance payment · Lease year 2025-26',
    );
    expect([...(panel?.querySelectorAll('option') ?? [])].map((o) => o.textContent)).toEqual([
      'Marco T. · to pay in full € 58,60',
    ]);
    expect(panel?.querySelector('.settle-left')?.textContent).toBe('Left to record € 58,60');
    expect(
      [...(panel?.querySelectorAll('button[type=submit]') ?? [])].map((b) => b.textContent),
    ).toEqual(['Mark as paid in full']);
  });
});
