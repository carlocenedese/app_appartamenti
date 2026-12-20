import { describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { saveLegalRate } from '@bollette/core';
import { DEMO_TODAY } from '../../src/demo-data';
import { recentOperations } from '../../src/notifications';
import { depositCard, takeoverCard } from '../../src/takeover';
import type { TakeoverActions } from '../../src/takeover';
import {
  depositStatement,
  keepDepositOn,
  loadTakeover,
  registerTakeover,
} from '../../src/takeover-data';
import type { DepositStatement, TakeoverOptions } from '../../src/takeover-data';
import { openTrialFolder } from '../../src/trial-folder';

const euro = (n: number) => n as Cents;
const today = DEMO_TODAY as ISODate;
const done = () => Promise.resolve({ ok: true as const, text: 'Done.' });
const actions = (): TakeoverActions => ({
  register: vi.fn(done),
  check: vi.fn(() => Promise.resolve(undefined)),
  statement: vi.fn((): Promise<DepositStatement> =>
    Promise.resolve({ state: 'refused', text: '', toRequest: [] }),
  ),
  keepDeposit: vi.fn(done),
  today: '2026-11-20' as ISODate,
  toast: vi.fn(),
  reload: vi.fn(),
});
const options: TakeoverOptions = {
  outTenancyId: 'ten-1',
  outName: 'user1',
  room: 'camera 1',
  rent: euro(45000),
  forfait: euro(3000),
  ends: ['2027-02', '2027-03'] as YearMonth[],
  openEnd: true,
  months: ['2027-01', '2027-02'] as YearMonth[],
  people: [{ id: 'p-2', name: 'user2' }],
};

describe('«Subentro» in English', () => {
  it('the card and its panel', () => {
    document.body.replaceChildren(takeoverCard(options, actions()));
    expect(document.querySelector('h2')?.textContent).toBe('Tenant change');
    const open = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Record a tenant change',
    );
    open?.click();
    const text = document.body.textContent ?? '';
    expect(text).toContain(
      'user1 leaves camera 1 and another person takes their place, in the same contract.',
    );
    expect(text).toContain('Last month of user1');
    expect(text).toContain('No end for now');
    expect(text).toContain('In euros. Tenant moving out: € 450,00 per month.');
    expect(text).toContain('In euros. Tenant moving out: € 30,00 per month. 0,00 is allowed.');
    expect(text).toContain('Expected deposit');
    document.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(document.getElementById('subentro-mese-errore')?.textContent).toBe('Choose the month.');
  });

  it('the deposit statement: the lines of the core stay Italian', () => {
    const statement: DepositStatement = {
      state: 'computed',
      lines: [
        { label: 'Caparra', amount: euro(90000) },
        { label: 'Recupero di una spesa', amount: euro(-1000) },
      ],
      total: euro(89000),
      toCheck: [{ label: 'Forfait incassato in più', amount: euro(500) }],
      waiting: 2,
      missing: ['Luce: November 2026'],
    };
    document.body.replaceChildren(depositCard(statement, actions()));
    expect(document.querySelector('h2')?.textContent).toBe('Deposit statement');
    const terms = [...document.querySelectorAll('dt')];
    expect(terms.map((dt) => [dt.textContent, dt.lang])).toEqual([
      ['Caparra', 'it'],
      ['Recupero di una spesa', 'it'],
      ['Balance, to transfer', ''],
      ['Forfait incassato in più', 'it'],
    ]);
    const text = document.body.textContent ?? '';
    expect(text).toContain('2 expenses to recover are not paid yet: they are not in the balance.');
    expect(text).toContain('Provisional settlement.');
    expect(text).toContain('To verify, not in the balance:');
    expect(text).toContain('Add a deduction');
    document.body.replaceChildren(depositCard({ ...statement, waiting: 1 }, actions()));
    expect(document.body.textContent).toContain(
      'One expense to recover is not paid yet: it is not in the balance.',
    );
    document.body.replaceChildren(
      depositCard({ state: 'refused', text: 'No.', rates: true, toRequest: [] }, actions()),
    );
    expect(document.querySelector('p')?.textContent).toBe('No. Write it in Settings.');
  });

  it('a deduction typed by the person is not marked Italian', async () => {
    const statement: DepositStatement = {
      state: 'computed',
      lines: [{ label: 'Caparra', amount: euro(90000) }],
      total: euro(90000),
      toCheck: [],
      waiting: 0,
      missing: [],
    };
    const act = actions();
    vi.mocked(act.statement).mockResolvedValue({
      ...statement,
      lines: [...statement.lines, { label: 'Cleaning', amount: euro(-5000) }],
      total: euro(85000),
    });
    document.body.replaceChildren(depositCard(statement, act));
    const press = (name: string) =>
      [...document.querySelectorAll('button')].find((b) => b.textContent === name)?.click();
    const type = (id: string, value: string) => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    press('Add a deduction');
    type('trattenuta-voce', 'Cleaning');
    type('trattenuta-importo', '50,00');
    press('Add');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Cleaning'));
    const terms = [...document.querySelectorAll('dt')];
    expect(terms.map((dt) => [dt.textContent, dt.lang])).toEqual([
      ['Caparra', 'it'],
      ['Cleaning', ''],
      ['Balance, to transfer', ''],
    ]);
  });
});

describe('the takeover and the deposit on the folder in English', () => {
  it('say it in English; the journal stays Italian', async () => {
    const t = await openTrialFolder();
    const io = {
      store: t.store,
      readPdf: t.readPdf,
      profileId: t.userId,
      clock: t.clock,
      newId: t.newId,
    };
    const found = (
      await loadTakeover(t.store, { apartmentId: 'demo-1', tenantId: 't2', today }, false)
    )?.options;
    if (found === undefined) throw new Error('no options');
    expect(
      (
        await registerTakeover(io, {
          outTenancyId: 'gone',
          lastMonth: '2027-02' as YearMonth,
          who: { name: 'user3' },
          rent: euro(40000),
          forfait: euro(0),
        })
      ).text,
    ).toBe('This stay is no longer there: reload the page.');
    expect(
      await registerTakeover(io, {
        outTenancyId: found.outTenancyId,
        lastMonth: '2027-02' as YearMonth,
        who: { name: 'user3' },
        rent: euro(40000),
        forfait: euro(0),
        end: '2027-09' as YearMonth,
      }),
    ).toEqual({ ok: true, text: 'Tenant change recorded. It can be undone from History.' });
    const [latest] = await recentOperations(t.store);
    expect(latest?.summary).toBe('Registrato un subentro.');
    expect(
      await depositStatement(t.store, {
        apartmentId: 'demo-1',
        tenantId: 'nobody',
        today,
        extraCharges: [],
      }),
    ).toMatchObject({
      text: 'No deposit paid and confirmed: there is nothing to return.',
    });
    for (const year of ['2025', '2026']) {
      await saveLegalRate(t.store, { year, rateBp: 200 }, t.userId, t.clock, t.newId);
    }
    const kept = await keepDepositOn(io, { apartmentId: 'demo-1', tenantId: 't4', today }, today);
    expect(kept.text).toMatch(/^Deposit recorded as returned at € 0,00\. /);
    expect(kept.text).toMatch(/It can be undone from History\.$/);
    expect(
      await keepDepositOn(io, { apartmentId: 'demo-1', tenantId: 't4', today }, today),
    ).toEqual({ ok: false, text: 'The deposit has already been returned.' });
  });
});
