import { describe, expect, it } from 'vitest';
import {
  DEMO_APARTMENTS,
  demoBills,
  demoPeriods,
  demoRent,
  demoSettlement,
  demoTenants,
} from '../src/demo-data';

const loaded = <T extends { status: string }>(data: T): Extract<T, { status: 'loaded' }> => {
  if (data.status !== 'loaded') throw new Error(data.status);
  return data as Extract<T, { status: 'loaded' }>;
};

describe('the invented data of the browser', () => {
  it.each(DEMO_APARTMENTS)('tells one story in every tab of $name', ({ id, name }) => {
    const current = demoPeriods(id).at(-1);
    if (current === undefined) throw new Error('no period');
    const tenants = loaded(demoTenants(id)).view;
    const settlement = loaded(demoSettlement(id, current.label));
    const bills = loaded(demoBills(id)).list;
    const rent = loaded(demoRent(id)).grid;
    // The same period in course, the same people, the same flat charge.
    expect(tenants.label).toBe(current.label);
    expect(bills.label).toBe(current.label);
    expect(settlement.apartmentName).toBe(name);
    const names = (list: readonly { name: string }[]) => list.map((r) => r.name).sort();
    expect(names(rent.rows)).toEqual(names(tenants.rows));
    for (const row of settlement.view.rows) {
      expect(names(tenants.rows)).toContain(row.name);
      expect(row.forfait).toBe(
        row.months * (tenants.rows.find((t) => t.name === row.name)?.forfait ?? -1),
      );
    }
    // The settlement still open counts what «Bollette» counts.
    expect(settlement.view.costs).toBe(bills.counted.amount);
    expect(settlement.view.rows.reduce((t, r) => t + r.costs, 0)).toBe(bills.counted.amount);
    expect(settlement.view.categories.reduce((t, k) => t + k.amount, 0)).toBe(bills.counted.amount);
    expect(settlement.view.pending).toBe(bills.waiting.count);
  });

  it('keeps the closed year of the Figma, with who left and who took over', () => {
    const closed = loaded(demoSettlement('demo-1')).view;
    expect(closed.label).toBe('2025-26');
    expect(closed.rows.reduce((t, r) => t + r.costs, 0)).toBe(closed.costs);
    expect(closed.rows.reduce((t, r) => t + r.forfait, 0)).toBe(closed.forfait);
    expect(closed.categories.reduce((t, k) => t + k.amount, 0)).toBe(closed.costs);
    const year = loaded(demoTenants('demo-1', '2025-26')).view;
    expect(year.rows.map((r) => [r.name, r.situation, r.deposit.state])).toContainEqual([
      'Paolo R.',
      'uscito',
      'restituita',
    ]);
    expect(year.rows.map((r) => r.name).sort()).toEqual(closed.rows.map((r) => r.name).sort());
    const now = loaded(demoTenants('demo-1')).view;
    expect(now.handovers).toEqual([
      { out: 'Anna V.', lastDay: '2026-12-31', in: 'Chiara M.', month: '2027-01' },
    ]);
    expect(now.rows.find((r) => r.name === 'Chiara M.')?.deposit.state).toBe('mancante');
  });
});
