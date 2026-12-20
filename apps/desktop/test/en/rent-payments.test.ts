import { describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY } from '../../src/demo-data';
import { recentOperations } from '../../src/notifications';
import { loadPayments, registerPayment } from '../../src/payment-data';
import { correctionPanel, newPaymentPanel } from '../../src/payment-panel';
import type { PaymentsInput } from '../../src/payment-panel';
import { renderRent } from '../../src/rent';
import type { RentGrid } from '../../src/rent-data';
import { openTrialFolder } from '../../src/trial-folder';

const c = (n: number) => n as Cents;
const months = ['2026-10', '2026-11', '2026-12'] as YearMonth[];
const grid = (): RentGrid => ({
  label: '2026-27',
  months,
  current: '2026-11' as YearMonth,
  rows: [
    {
      tenantId: 't1',
      name: 'Anna V.',
      monthly: c(48000),
      deposit: { status: 'non-impostata' },
      months: ['paid', 'unpaid', 'not-due'],
      collected: c(48000),
    },
  ],
  expected: c(96000),
  collected: c(48000),
  toReceive: c(48000),
  deposits: { versate: 0, of: 1, paid: c(0) },
  monthCounts: [{ paid: 1, present: 1 }, { paid: 0, present: 1 }, null],
  regular: { n: 1, of: 2 },
});

describe('«Affitti e pagamenti» in English', () => {
  it('the box, the table and its legends', () => {
    const outlet = document.createElement('div');
    renderRent(outlet, { kind: 'ready', grid: grid() });
    expect(outlet.querySelector('.period-chip')?.textContent).toBe('Lease year 2026');
    expect(outlet.querySelector('h2')?.textContent).toBe('Are the tenants up to date?');
    expect([...outlet.querySelectorAll('.figure-label')].map((n) => n.textContent)).toEqual([
      'Received since October',
      'Expected up to November',
      'To receive',
      'Deposits',
    ]);
    expect(outlet.textContent).toContain(
      '1 of 2 up to date: every month up to today paid in full.',
    );
    expect(outlet.textContent).toContain('€ 480,00 per month');
    expect(outlet.textContent).toContain('Not set');
    expect(outlet.querySelector('tfoot td[aria-label]')?.getAttribute('aria-label')).toBe(
      '1 of 1 received',
    );
    expect(outlet.querySelector('#rent-months-legend')?.textContent).toContain('Not due yet');
    expect(outlet.querySelector('abbr')?.getAttribute('title')).toBe('October 2026');
  });

  it('no tenant in the lease year', () => {
    const outlet = document.createElement('div');
    renderRent(outlet, { kind: 'ready', grid: { ...grid(), rows: [] } });
    expect(outlet.textContent).toContain('No tenants in the lease year 2026.');
  });
});

describe('the payment panels in English', () => {
  const done = () => Promise.resolve({ ok: true as const, text: 'done' });
  const input = (): PaymentsInput => ({
    payers: [{ id: 't1', name: 'Anna V.', months: ['2026-11', '2026-10'] as YearMonth[] }],
    payments: [],
    today: '2026-11-30' as ISODate,
    actions: {
      register: vi.fn(done),
      correct: vi.fn(done),
      detach: vi.fn(done),
      toast: vi.fn(),
      reload: vi.fn(),
    },
  });

  it('a new payment says what is missing', () => {
    document.body.replaceChildren(newPaymentPanel(input(), '', vi.fn()));
    expect(document.querySelector('h2')?.textContent).toBe('Record a payment');
    document.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(document.getElementById('pagamento-chi-errore')?.textContent).toBe('Choose the tenant.');
    expect(document.body.textContent).toContain('Record the payment');
  });

  it('a correction, on a bank transfer and not', () => {
    const payment = {
      id: 'p1',
      tenantId: 't1',
      month: '2026-10' as YearMonth,
      date: '2026-10-03' as ISODate,
      amount: c(48000),
      onMovement: true,
    };
    document.body.replaceChildren(correctionPanel(input(), payment, vi.fn()));
    expect(document.body.textContent).toContain(
      '€ 480,00 of 03/10/2026. The amount does not change. If Robin learnt who pays',
    );
    expect(document.body.textContent).toContain('Detach from the transaction');
    document.body.replaceChildren(
      correctionPanel(input(), { ...payment, onMovement: false }, vi.fn()),
    );
    expect(document.body.textContent).toContain('Remove the payment');
    expect(document.body.textContent).not.toContain('Robin learnt');
  });
});

describe('a payment recorded in English (plan 106)', () => {
  it('says it in English and writes the journal in Italian', async () => {
    const t = await openTrialFolder();
    const today = DEMO_TODAY as ISODate;
    const io = { store: t.store, profileId: t.userId, clock: t.clock, newId: t.newId };
    const [payer] = (await loadPayments(t.store, { apartmentId: 'demo-1', today })).payers;
    const payment = {
      tenantId: payer?.id ?? '',
      date: today,
      amount: c(1000),
      forMonth: payer?.months.at(-1) as YearMonth,
    };
    expect((await registerPayment(io, 'demo-1', payment, today)).text).toBe(
      'Payment recorded. It can be undone from History.',
    );
    expect((await registerPayment(io, 'demo-1', payment, today)).text).toBe(
      'This payment is already recorded, the same in every detail.',
    );
    const [latest] = await recentOperations(t.store);
    expect(latest?.summary).toBe('Registrato un pagamento a mano.');
  });
});
