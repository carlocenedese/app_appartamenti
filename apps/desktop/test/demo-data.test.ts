import { describe, expect, it } from 'vitest';
import {
  DEMO_APARTMENTS,
  demoBills,
  demoPayables,
  demoPeriods,
  demoRent,
  demoSettlement,
  demoTaxes,
  demoTenants,
} from '../src/demo-data';

const loaded = <T extends { status: string }>(data: T): Extract<T, { status: 'loaded' }> => {
  if (data.status !== 'loaded') throw new Error(data.status);
  return data as Extract<T, { status: 'loaded' }>;
};

describe('the invented data of the browser', () => {
  it('says where each estimate comes from: one voce copied from 2025, the others typed (#52)', () => {
    const rows = loaded(demoTaxes()).tables.flatMap((t) => t.rows);
    const sources = (voce: string) => rows.filter((r) => r.voce === voce).map((r) => r.source);
    expect(new Set(sources('condominio'))).toEqual(new Set(['copied']));
    expect(new Set(sources('tari'))).toEqual(new Set(['typed']));
  });

  it('has a tenant with a partial mark, left to mark (#29)', () => {
    const { view } = loaded(demoSettlement('demo-1', '2025-26'));
    const partial = view.rows.filter((r) => (r.settle?.marked ?? 0) > 0);
    expect(partial.map((r) => r.name)).toHaveLength(1);
    const settle = partial[0]?.settle;
    // What is left plus what was marked is the whole of the due, whatever was paid (E4).
    expect((settle?.main ?? 0) + (settle?.marked ?? 0)).toBe(partial[0]?.due);
  });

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
    for (const row of rent.rows) {
      const line = tenants.rows.find((t) => t.name === row.name);
      expect(row.monthly).toBe((line?.rent ?? 0) + (line?.forfait ?? 0));
    }
    // The flat charge of the settlement is the one collected with the rents of «Affitti».
    const paid = (name: string) =>
      rent.rows.find((r) => r.name === name)?.months.filter((m) => m === 'paid').length ?? -1;
    for (const row of settlement.view.rows) {
      const line = tenants.rows.find((t) => t.name === row.name);
      expect(row.forfait).toBe(paid(row.name) * (line?.forfait ?? -1));
    }
    // #69: «Incassato» is the rent of the months paid in «Affitti», the flat charge left out.
    expect(settlement.view.rentsCollected).toBe(
      tenants.rows.reduce((t, line) => t + paid(line.name) * line.rent, 0),
    );
    expect(settlement.view.difference).toBe(settlement.view.rows.reduce((t, r) => t + r.due, 0));
    expect(settlement.view.toReceive.amount - settlement.view.toReturn.amount).toBe(
      settlement.view.difference,
    );
    // The settlement still open counts what «Bollette» counts.
    expect(settlement.view.costs).toBe(bills.counted.amount);
    expect(settlement.view.rows.reduce((t, r) => t + r.costs, 0)).toBe(bills.counted.amount);
    expect(settlement.view.categories.reduce((t, k) => t + k.amount, 0)).toBe(bills.counted.amount);
    expect(settlement.view.pending).toBe(bills.waiting.count);
  });

  it('says so for an apartment that is not there', () => {
    for (const data of [demoRent('x'), demoBills('x'), demoTenants('x'), demoSettlement('x')]) {
      expect(data.status).toBe('missing');
    }
    expect(demoPeriods('x')).toEqual([]);
  });

  it('keeps the closed year of the Figma, with who left and who took over', () => {
    const closed = loaded(demoSettlement('demo-1')).view;
    expect(closed.label).toBe('2025-26');
    expect(closed.rows.reduce((t, r) => t + r.costs, 0)).toBe(closed.costs);
    expect(closed.rows.reduce((t, r) => t + r.forfait, 0)).toBe(closed.forfait);
    expect(closed.categories.reduce((t, k) => t + k.amount, 0)).toBe(closed.costs);
    expect(closed.difference).toBe(closed.costs - closed.forfait);
    // #69: the rent of each tenant for the months of its row, as the settlement says them.
    expect(closed.rentsCollected).toBe(2700000);
    expect(closed.toReceive.amount).toBe(
      closed.rows.filter((r) => r.remaining > 0).reduce((t, r) => t + r.remaining, 0),
    );
    expect(closed.toReturn.amount).toBe(
      -closed.rows.filter((r) => r.remaining < 0).reduce((t, r) => t + r.remaining, 0),
    );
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

  it('lists the payables the Home and «Bollette» already tell (15)', () => {
    const rows = loaded(demoPayables()).rows;
    // One late item, of the apartment the Home marks late; nothing due within the window.
    expect(rows.filter((r) => r.state === 'in-ritardo').map((r) => [r.kind, r.apartments])).toEqual(
      [['registro', ['Vicolo del Pozzo 7']]],
    );
    expect(rows.some((r) => r.state === 'in-scadenza')).toBe(false);
    // The only check is the one of the instalments still to come, which asks for nothing.
    expect([...new Set(rows.flatMap((r) => (r.state === 'pagata' ? [] : [r.check])))]).toEqual([
      undefined,
      'periodo-senza-estratto',
    ]);
    for (const { id, name } of DEMO_APARTMENTS) {
      // The instalments «Bollette» shows as debited are paid here, same day and amount.
      const debited = loaded(demoBills(id))
        .list.rows.filter((r) => r.itemType === 'instalment')
        .map((r) => [r.category, r.amount, r.debitDates[0]]);
      const paid = rows
        .filter((r) => r.source === 'instalment' && r.state === 'pagata')
        .filter((r) => r.apartments.includes(name))
        .map((r) => [r.kind, r.expected, r.paidOn]);
      expect(paid.sort()).toEqual(debited.sort());
      // The saldo of the IMU is still to come, the acconto is paid.
      expect(
        rows.filter((r) => r.kind === 'imu' && r.apartments.includes(name)).map((r) => r.state),
      ).toEqual(['pagata', 'da-pagare']);
    }
    expect(new Set(rows.flatMap((r) => r.taxpayers))).toEqual(new Set(['Elena', 'Paolo']));
  });
});
