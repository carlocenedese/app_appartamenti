import { describe, expect, it } from 'vitest';
import type { Cents, YearMonth } from '@bollette/core';
import { renderRent } from '../../src/rent';
import type { RentGrid } from '../../src/rent-data';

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
      'Expected up to November',
      'To receive',
      'Deposits',
    ]);
    expect(outlet.textContent).toContain('1/2 up to date');
    // The meaning is in the «i» of the title (choice 15).
    expect(outlet.querySelector('#rent-months-legend')?.textContent).toContain(
      'Up to date: every month up to today paid in full.',
    );
    expect(outlet.textContent).toContain('€ 480,00 per month');
    expect(outlet.querySelector('#rent-deposit-legend')?.textContent).toContain('Deposit not set');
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
    expect(outlet.querySelector('.empty-state')).not.toBeNull();
  });
});
