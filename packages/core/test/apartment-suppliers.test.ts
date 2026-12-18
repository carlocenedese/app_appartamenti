import { describe, expect, it } from 'vitest';
import { suppliersOfApartment } from '../src/index';
import type { Bill, SupplierProfile } from '../src/index';

// R565: invented suppliers and bills.
const bill = (id: string, over: Record<string, unknown>): Bill =>
  ({
    id,
    v: 1,
    rev: 1,
    apartmentId: 'apt-a',
    category: 'gas',
    supplier: 'Gasnova',
    periodStart: '2026-01-01',
    periodEnd: '2026-02-28',
    amount: 1000,
    includedInConguaglio: true,
    sharedWithTenants: true,
    ...over,
  }) as unknown as Bill;
const profile = (id: string, over: Record<string, unknown>): SupplierProfile =>
  ({
    id,
    v: 1,
    rev: 1,
    supplier: 'Gasnova',
    kind: 'bill',
    category: 'gas',
    status: 'confermato',
    autoRegister: true,
    validFrom: '2025-01-01',
    recognise: { allOf: ['Gasnova'], noneOf: [] },
    fields: {},
    identifiers: [],
    ...over,
  }) as unknown as SupplierProfile;

describe('suppliersOfApartment (R565)', () => {
  it('one row per supplier and category, folded, with its latest bill and profile', () => {
    const rows = suppliersOfApartment(
      [
        bill('b1', { issueDate: '2026-03-02' }),
        bill('b2', { supplier: ' gasnova ', issueDate: '2026-11-12' }),
        bill('b3', { category: 'elettricita', supplier: 'Elettra Energia' }),
        bill('b4', { category: 'acqua', supplier: 'Gasnova' }),
        // Another apartment and a deleted bill are not this one's.
        bill('b5', { apartmentId: 'apt-b', supplier: 'Altra' }),
        bill('b6', { supplier: 'Tolta', deleted: true }),
      ],
      [
        profile('p-gas', { supplier: 'GASNOVA ' }),
        profile('p-luce', {
          supplier: 'Elettra Energia',
          category: 'elettricita',
          status: 'bozza',
        }),
        // A TARI profile and a deleted one never match.
        profile('p-acqua-tari', { kind: 'tari', category: undefined }),
        profile('p-acqua', { category: 'acqua', deleted: true }),
      ],
      'apt-a',
    );
    expect(rows.map((r) => [r.category, r.supplier, r.lastBill, r.profile?.id])).toEqual([
      ['elettricita', 'Elettra Energia', undefined, 'p-luce'],
      ['gas', 'gasnova', '2026-11-12', 'p-gas'],
      ['acqua', 'Gasnova', undefined, undefined],
    ]);
  });

  it('of several profiles, the one in use: open-ended, latest start', () => {
    const rows = suppliersOfApartment(
      [bill('b1', {})],
      [
        profile('p-old', { validFrom: '2024-01-01', validTo: '2024-12-31' }),
        profile('p-a', { validFrom: '2025-01-01' }),
        profile('p-b', { validFrom: '2026-01-01' }),
        profile('p-ended', { validFrom: '2026-06-01', validTo: '2026-07-01' }),
      ],
      'apt-a',
    );
    expect(rows.map((r) => r.profile?.id)).toEqual(['p-b']);
  });

  it('nothing for an apartment without bills', () => {
    expect(suppliersOfApartment([bill('b1', {})], [], 'apt-z')).toEqual([]);
  });
});
