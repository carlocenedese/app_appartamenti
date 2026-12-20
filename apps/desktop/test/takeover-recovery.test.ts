import { describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, Store } from '@bollette/core';

vi.mock('@bollette/core', async (original) => ({
  ...(await original<typeof import('@bollette/core')>()),
  loadDepositReturn: vi.fn(async () => ({
    status: 'computed',
    statement: {
      total: 100,
      lines: [
        { label: 'Caparra', amount: 50000 },
        { label: 'Interessi legali', amount: 0 },
        { label: 'Conguaglio bollette', amount: 0 },
        // A line of the core that happens to start like a recovery: not one by its place.
        { label: 'Recupero chiavi', amount: -100 },
        { label: 'Recupero rec-1', amount: -1500 },
        { label: 'Recupero rec-2', amount: -700 },
        { label: 'Recupero zanzariera', amount: -2500 },
      ],
    },
    recoveriesWaiting: 0,
    recoveryLines: 2,
    toCheck: [],
    missing: [],
  })),
}));

const { depositStatement } = await import('../src/takeover-data');

describe('the recoveries of a deposit statement (plan 106)', () => {
  it('are found by the count of the core, not by their words', async () => {
    const statement = await depositStatement({} as Store, {
      apartmentId: 'a1',
      tenantId: 't1',
      today: '2026-12-20' as ISODate,
      extraCharges: [{ label: 'Recupero zanzariera', amount: 2500 as Cents }],
    });
    expect(statement.state === 'computed' && statement.lines.map((l) => l.label)).toEqual([
      'Caparra',
      'Interessi legali',
      'Conguaglio bollette',
      'Recupero chiavi',
      'Recupero di una spesa',
      'Recupero di una spesa',
      'Recupero zanzariera',
    ]);
  });
});
