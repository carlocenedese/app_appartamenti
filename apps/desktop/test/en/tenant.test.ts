import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { demoTenant } from '../../src/demo-data';
import { forgetChosenTabs, renderTenant } from '../../src/tenant';
import type { TenantPage } from '../../src/tenant-data';

let outlet: HTMLElement;
beforeEach(() => {
  forgetChosenTabs();
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const page = (over: Partial<TenantPage> = {}): TenantPage => {
  const data = demoTenant('demo-1', 't4');
  if (data.status !== 'loaded') throw new Error(data.status);
  return { ...data.page, ...over };
};
const text = (selector: string) =>
  (outlet.querySelector(selector)?.textContent ?? '').replace(/\u00a0/g, ' ');
const tab = (name: string) =>
  [...outlet.querySelectorAll<HTMLButtonElement>('[role=tab]')]
    .find((t) => t.textContent?.startsWith(name))
    ?.click();

describe('the page of a tenant in English', () => {
  it('the head, the exit and the tabs', () => {
    renderTenant(outlet, { kind: 'ready', page: page() });
    const crumbs = outlet.querySelector('nav.breadcrumbs');
    expect(crumbs?.getAttribute('aria-label')).toBe('Breadcrumb');
    expect([...(crumbs?.querySelectorAll('a') ?? [])].map((a) => a.textContent)).toEqual([
      'Apartments',
      'Via dei Tigli 4',
      'Tenants',
    ]);
    expect(text('.tenant-title .status')).toBe('Leaving on 31/12/2026');
    expect(text('.tenant-head-text .muted')).toBe(
      'Camera 4 · Via dei Tigli 4 · from October 2025 · rent € 450,00 + flat-rate contribution € 30,00',
    );
    expect(text('.tenant-exit .figure-label')).toBe('At the exit, on 31/12/2026');
    expect(text('.tenant-exit')).toContain(
      'to transfer to Anna V., according to the deposit statement as of today. Other deductions are added in the statement.',
    );
    renderTenant(outlet, { kind: 'ready', page: page({ exitTotal: -1250 as Cents }) });
    expect(text('.tenant-exit')).toContain('to receive from Anna V., according to');
    expect([...outlet.querySelectorAll('[role=tab]')].map((t) => t.textContent)).toEqual([
      'Payments',
      'Documents',
      'Notes 3',
      'Data',
    ]);
    expect(text('.tenant-months h2')).toBe('Months of Anna V.');
    expect(text('#conguagli-inquilino')).toBe('Settlements');
    renderTenant(outlet, { kind: 'ready', page: page({ notes: [] }) });
    tab('Notes');
    expect(text('#pannello-note')).toBe('No notes.');
    tab('Documents');
    expect(text('#pannello-documenti')).toBe(
      'The documents can be seen with the Robin folder open.',
    );
  });

  it('the data of the tenant, with the forms in the language chosen', () => {
    renderTenant(outlet, {
      kind: 'ready',
      page: page({
        language: 'en',
        card: {
          taxCode: 'XXXYYY00A00X000X',
          idDocument: {
            number: 'AA0000000',
            issuer: 'Comune',
            issuedOn: '2020-01-02' as ISODate,
            expiresOn: '2030-01-02' as ISODate,
          },
        },
      } as Partial<TenantPage>),
    });
    tab('Data');
    expect(text('#pannello-dati')).toContain('Language of the formsEnglish');
    expect(text('#pannello-dati')).toContain(
      'DocumentAA0000000, issued by Comune on 02/01/2020, expires on 02/01/2030',
    );
    expect(text('#pannello-dati')).toContain('They are changed with «Edit».');
  });

  it('the reminder stays Italian, marked so', () => {
    renderTenant(outlet, {
      kind: 'ready',
      page: page({
        reminder: {
          months: [{ month: '2026-10' as YearMonth, amount: 48000 as Cents }],
          proposals: [{ amount: 48000 as Cents, date: '2026-10-05' as ISODate, others: true }],
        },
      } as Partial<TenantPage>),
      reminder: { copy: vi.fn(() => Promise.resolve({ ok: true, text: '' })), toast: vi.fn() },
    });
    expect(text('.tenant-maybe li')).toBe(
      'A bank transfer of € 480,00 of 05/10/2026 could be from Anna V. or from another tenant.',
    );
    expect(text('.tenant-maybe p')).toBe('Check it in To review before preparing a reminder.');
    [...outlet.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent === 'Prepare message')
      ?.click();
    expect(text('#sollecito-inquilino')).toBe('Reminder · rent of October 2026');
    const area = outlet.querySelector('textarea');
    expect(area?.value).toContain('non mi risulta ancora arrivato l’affitto di ottobre 2026');
    expect(area?.lang).toBe('it');
    expect(area?.getAttribute('aria-label')).toBe('Text of the reminder');
  });

  it('a tenant not in the apartment', () => {
    renderTenant(outlet, { kind: 'missing', apartmentId: 'demo-1' });
    expect(text('h1')).toBe('Tenant not found');
    expect(text('p')).toBe('This tenant is not in this apartment. Go to the tenants');
  });
});
