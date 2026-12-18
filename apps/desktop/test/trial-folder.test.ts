import { describe, expect, it } from 'vitest';
import { BillSchema, loadAll } from '@bollette/core';
import type { Cents, ISODate } from '@bollette/core';
import { loadBalances, recordRepayment } from '../src/balances-data';
import { loadBillsData } from '../src/bills-data';
import {
  DEMO_APARTMENTS,
  DEMO_TODAY,
  demoAccountId,
  demoBalances,
  demoPayables,
  demoTaxes,
} from '../src/demo-data';
import { assessFolder } from '../src/folder-data';
import { loadHomeData } from '../src/home-data';
import { homeModel } from '../src/home-model';
import { readInbox } from '../src/inbox';
import {
  autoReconcile,
  confirmExpense,
  confirmGiro,
  confirmMonths,
  confirmTenantPayment,
  loadMovements,
  monthsFor,
} from '../src/movements-data';
import { recentOperations, undoAutomatic } from '../src/notifications';
import {
  addPayable,
  assignF24,
  loadPayables,
  markPayablePaid,
  repeatPayableItem,
  saveImuYear,
  setPayableAmount,
} from '../src/payables-data';
import { loadRentData } from '../src/rent-data';
import { confirmDoc, loadReviewDocs } from '../src/review-data';
import { loadSettingsPage, saveRate } from '../src/settings-data';
import { loadSettlementData } from '../src/settlement-data';
import { assignTaxParts, confirmDifference, loadTaxes, saveEstimates } from '../src/taxes-data';
import { loadTenantPage } from '../src/tenant-data';
import { loadTenantsData } from '../src/tenants-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';

const today = DEMO_TODAY as ISODate;
const io = (t: TrialFolder) => ({
  store: t.store,
  readPdf: t.readPdf,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
/** What Robin does when it opens: reads the inboxes, then reconciles. */
async function opened(): Promise<TrialFolder> {
  const t = await openTrialFolder();
  await readInbox(io(t));
  await autoReconcile(io(t));
  return t;
}
const loaded = <T extends { status: string }>(data: T): Extract<T, { status: 'loaded' }> => {
  if (data.status !== 'loaded') throw new Error(data.status);
  return data as Extract<T, { status: 'loaded' }>;
};

describe('the trial folder of the browser (plan 45)', () => {
  it('is a consistent folder that every screen reads', async () => {
    const t = await openTrialFolder();
    expect(await assessFolder(t.store)).toEqual([]);
    const home = loaded(await loadHomeData(t.store, { today, userId: t.userId }));
    // The apartments and the person of the fixed invented data.
    expect(home.apartments).toEqual(
      [...DEMO_APARTMENTS].sort((a, b) => a.name.localeCompare(b.name, 'it')),
    );
    expect(home.userName).toBe('Elena');
    for (const facts of home.facts) {
      const apartmentId = facts.id;
      const periodLabel = facts.periods[0]?.label;
      if (periodLabel === undefined) throw new Error(`no period for ${apartmentId}`);
      // Who has a stay in the year: at least the ones who hold this month.
      expect(
        loaded(await loadRentData(t.store, { apartmentId, today })).grid.rows.length,
      ).toBeGreaterThanOrEqual(facts.tenants);
      expect(facts.tenants).toBeGreaterThan(0);
      expect(loaded(await loadTenantsData(t.store, { apartmentId, today })).view.label).toBe(
        periodLabel,
      );
      loaded(await loadBillsData(t.store, { apartmentId, periodLabel }));
      loaded(await loadSettlementData(t.store, { apartmentId, today }));
      // The page of each tenant of the period.
      const { rows } = loaded(await loadTenantsData(t.store, { apartmentId, today })).view;
      for (const { tenantId, name } of rows) {
        const page = loaded(await loadTenantPage(t.store, { apartmentId, tenantId, today })).page;
        expect(page.name).toBe(name);
      }
    }
    // The payables are the ones of the fixed data: nothing was lost on the way to the folder.
    const key = (r: { key: string; state: string; expected?: number; paidOn?: string }) =>
      [r.key, r.state, r.expected, r.paidOn].join(' ');
    expect(loaded(await loadPayables(t.store, { today })).rows.map(key)).toEqual(
      loaded(demoPayables()).rows.map(key),
    );
  }, 30_000); // reads every screen of the trial folder: past 5 s on slow CI runners

  it('at the opening registers one bill and matches one debit by itself', async () => {
    const t = await openTrialFolder();
    const inbox = await readInbox(io(t));
    expect([inbox.status, inbox.registered.length, inbox.waiting, inbox.skipped]).toEqual([
      'read',
      1,
      1,
      [],
    ]);
    expect(await autoReconcile(io(t))).toEqual({ matched: 1, paid: 0, other: 0 });
    // Left for the person: one document, one transfer of a tenant, one between two accounts.
    expect(await loadReviewDocs(io(t))).toHaveLength(1);
    const rows = await loadMovements(io(t));
    if (rows === 'refused') throw new Error('refused');
    expect(rows.map((r) => [r.transactionId, r.proposal.kind])).toEqual([
      // No document explains it: to classify, with the apartment it is of (plan 48).
      ['tx-idraulico', 'outgoing'],
      ['tx-affitto', 'income'],
      // To another account of the group: to confirm with its purpose (plan 47).
      ['tx-giro', 'transfer'],
    ]);
    expect(await assessFolder(t.store)).toEqual([]);
    // Opening again writes nothing more.
    expect((await readInbox(io(t))).registered).toEqual([]);
  });

  it("files the invented bill in Robin's own Bollette, with no folder of the owners (plan 94)", async () => {
    const t = await openTrialFolder();
    await readInbox(io(t));
    const [bill] = (await loadAll(t.store, 'bill', BillSchema)).records.filter(
      (b) => b.apartmentId === 'demo-1' && b.filePath?.endsWith('_20261001-20261031.pdf'),
    );
    expect(bill?.folder).toBeUndefined();
    expect(bill?.filePath).toMatch(/^Bollette\//);
    expect(await t.store.listFolders('Esempio [user1]').catch(() => [])).toEqual([]);
  });

  it('confirms the waiting document without a due date and shows it among the bills', async () => {
    const t = await opened();
    const [doc] = await loadReviewDocs(io(t));
    if (doc?.reading === undefined) throw new Error('no document');
    // The case user1 reported: the due date was not read, and it is not required.
    expect(doc.reading.fields.dueDate?.value ?? null).toBeNull();
    const apartmentId = doc.apartmentId;
    if (apartmentId === undefined) throw new Error('no apartment');
    const home = loaded(await loadHomeData(t.store, { today, userId: t.userId }));
    const periodLabel = home.facts.find((f) => f.id === apartmentId)?.periods[0]?.label ?? '';
    const before = loaded(await loadBillsData(t.store, { apartmentId, periodLabel })).list.rows;
    expect(await confirmDoc(io(t), doc, { apartmentId, corrections: {} })).toMatchObject({
      status: 'saved',
    });
    const after = loaded(await loadBillsData(t.store, { apartmentId, periodLabel })).list.rows;
    expect(after.length).toBe(before.length + 1);
    expect(await loadReviewDocs(io(t))).toEqual([]);
    expect(await assessFolder(t.store)).toEqual([]);
  });

  it('a transfer confirmed on a month makes that month paid in «Affitti»', async () => {
    const t = await opened();
    const rows = await loadMovements(io(t));
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.proposal.kind === 'income');
    if (row?.proposal.kind !== 'income') throw new Error('no income');
    const tenant = row.proposal.tenants.find((t) => t.name === 'Marco T.');
    if (tenant === undefined) throw new Error('no tenant');
    const month = DEMO_TODAY.slice(0, 7);
    const stateOf = async () => {
      const grid = loaded(
        await loadRentData(t.store, { apartmentId: row.apartmentId, today }),
      ).grid;
      return grid.rows.find((r) => r.tenantId === tenant.id)?.months[
        grid.months.indexOf(month as never)
      ];
    };
    expect(await stateOf()).not.toBe('paid');
    const months = await monthsFor(io(t), row, tenant.id);
    expect(months.proposed).toEqual([month]);
    expect(
      await confirmMonths(io(t), row, {
        tenantId: tenant.id,
        chosen: months.proposed,
        rememberPayer: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect(await stateOf()).toBe('paid');
  });

  it('the writes of «Scadenze»: the late item marked paid leaves the Home (plan 44)', async () => {
    const t = await opened();
    const lateOnHome = async () =>
      homeModel(loaded(await loadHomeData(t.store, { today, userId: t.userId }))).rows.filter(
        (r) => r.icon === 'deadlines' && r.level === 'late',
      );
    const typed = async () =>
      loaded(await loadPayables(t.store, { today })).rows.filter((r) => r.edit !== undefined);
    const [late, f24] = await typed();
    if (late === undefined || f24 === undefined) throw new Error('no items');
    expect([late.state, f24.expected, f24.edit?.repeatable]).toEqual([
      'in-ritardo',
      undefined,
      true,
    ]);
    expect(await lateOnHome()).toHaveLength(1);
    expect(await markPayablePaid(io(t), late.id, today)).toMatchObject({ ok: true });
    expect(await lateOnHome()).toEqual([]);
    expect(await setPayableAmount(io(t), f24.id, 12000 as Cents)).toMatchObject({ ok: true });
    expect(
      await repeatPayableItem(io(t), f24.id, { dueDate: '2028-01-31' as ISODate }),
    ).toMatchObject({ ok: true });
    expect(
      await addPayable(io(t), {
        apartmentId: late.edit?.apartmentId ?? '',
        kind: 'bollo',
        dueDate: '2027-03-01' as ISODate,
        repeatYearly: false,
      }),
    ).toMatchObject({ ok: true });
    expect((await typed()).map((r) => [r.kind, r.state, r.expected, r.edit?.repeatable])).toEqual([
      ['registro', 'pagata', 6700, false],
      ['f24', 'da-pagare', 12000, false],
      ['bollo', 'da-pagare', undefined, false],
      ['f24', 'da-pagare', undefined, true],
    ]);
    expect(await assessFolder(t.store)).toEqual([]);
  });

  it('«Saldo tra conti»: the balance of the fixed data; a repayment clears a pair (plan 46)', async () => {
    const t = await opened();
    const cards = async () =>
      loaded(await loadBalances(t.store)).cards.map((c) => [
        c.creditor,
        c.debtor,
        c.amount,
        c.lines.length,
      ]);
    // Nothing was lost on the way to the folder, and nothing waits to be cleared.
    expect(await loadBalances(t.store)).toEqual(demoBalances());
    expect(loaded(await loadBalances(t.store)).pending).toBe(0);
    expect(await cards()).toEqual([
      ['Via dei Tigli 4', 'Corte degli Olmi 2', 46304, 2],
      ['Corte degli Olmi 2', 'Vicolo del Pozzo 7', 0, 0],
      // Given back already: the instalment and its repayment.
      ['Via dei Tigli 4', 'Vicolo del Pozzo 7', 0, 2],
    ]);
    expect(
      await recordRepayment(io(t), {
        fromAccountId: demoAccountId('demo-2'),
        toAccountId: demoAccountId('demo-1'),
        amount: 46304 as Cents,
        date: today,
      }),
    ).toMatchObject({ ok: true });
    // At zero the two are in the order of their names, and the card goes among the settled ones.
    expect((await cards())[0]).toEqual(['Corte degli Olmi 2', 'Via dei Tigli 4', 0, 3]);
    expect(await assessFolder(t.store)).toEqual([]);
    // Taken back from «Cronologia»: the pair is open again.
    const [op] = (await recentOperations(t.store)).filter((o) => o.undoable);
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(t.store, op.id, io(t))).toBe('undone-transfer');
    expect((await cards())[0]).toEqual(['Via dei Tigli 4', 'Corte degli Olmi 2', 46304, 2]);
  });

  it('a transfer confirmed as a repayment lowers «Saldo tra conti», and is undone (plan 47)', async () => {
    const t = await opened();
    const owed = async () => loaded(await loadBalances(t.store)).cards[0]?.amount;
    const giro = async () => {
      const rows = await loadMovements(io(t));
      if (rows === 'refused') throw new Error('refused');
      return rows.find((r) => r.proposal.kind === 'transfer');
    };
    const row = await giro();
    if (row?.proposal.kind !== 'transfer') throw new Error('no transfer');
    expect([row.proposal.from, row.proposal.to, row.proposal.legs, row.amount]).toEqual([
      'Corte degli Olmi 2 · Conto',
      'Via dei Tigli 4 · Conto',
      [],
      -10000,
    ]);
    expect(await owed()).toBe(46304);
    expect(await confirmGiro(io(t), row, { purpose: 'saldo', rememberPair: false })).toEqual({
      status: 'done',
      undo: [expect.any(String)],
    });
    expect(await owed()).toBe(36304);
    expect(await giro()).toBeUndefined();
    expect(await assessFolder(t.store)).toEqual([]);
    const [op] = (await recentOperations(t.store)).filter((o) => o.undoable);
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(t.store, op.id, io(t))).toBe('undone-giro');
    expect(await owed()).toBe(46304);
    expect((await giro())?.transactionId).toBe('tx-giro');
  });

  it('an outgoing classified for another apartment opens their pair in «Saldo tra conti» (plan 48)', async () => {
    const t = await opened();
    const pair = async () =>
      loaded(await loadBalances(t.store))
        .cards.filter((c) => c.amount > 0)
        .map((c) => [c.debtor, c.creditor, c.amount, c.lines[0]?.title]);
    const expense = async () => {
      const rows = await loadMovements(io(t));
      if (rows === 'refused') throw new Error('refused');
      return rows.find((r) => r.proposal.kind === 'outgoing');
    };
    const row = await expense();
    if (row?.proposal.kind !== 'outgoing') throw new Error('no outgoing');
    expect([row.apartmentName, row.amount, row.proposal.reason, row.proposal.canRemember]).toEqual([
      'Via dei Tigli 4',
      -12000,
      'new-counterparty',
      true,
    ]);
    expect(await pair()).toHaveLength(1);
    expect(
      await confirmExpense(io(t), row, {
        kind: 'altro',
        apartmentId: 'demo-3',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect((await pair())[1]).toEqual([
      'Vicolo del Pozzo 7',
      'Via dei Tigli 4',
      12000,
      'Spesa pagata dal conto',
    ]);
    expect(await expense()).toBeUndefined();
    expect(await assessFolder(t.store)).toEqual([]);
    const [op] = (await recentOperations(t.store)).filter((o) => o.undoable);
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(t.store, op.id, io(t))).toBe('undone-class');
    expect(await pair()).toHaveLength(1);
    expect((await expense())?.transactionId).toBe('tx-idraulico');
  });

  it('an outgoing paid to a tenant leaves the movements, and is taken back (plan 54)', async () => {
    const t = await opened();
    const outgoing = async () => {
      const rows = await loadMovements(io(t));
      if (rows === 'refused') throw new Error('refused');
      return rows.find((r) => r.proposal.kind === 'outgoing');
    };
    const row = await outgoing();
    if (row?.proposal.kind !== 'outgoing') throw new Error('no outgoing');
    const [tenant] = row.proposal.tenants;
    const month = tenant?.months[0];
    if (tenant === undefined || month === undefined) throw new Error('no tenant');
    expect(
      await confirmTenantPayment(io(t), row, {
        tenantId: tenant.id,
        kind: 'conguaglio',
        month,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect(await outgoing()).toBeUndefined();
    expect(await assessFolder(t.store)).toEqual([]);
    const [op] = (await recentOperations(t.store)).filter((o) => o.undoable);
    if (op === undefined) throw new Error('no operation');
    expect(await undoAutomatic(t.store, op.id, io(t))).toBe('undone-tenant-payment');
    expect((await outgoing())?.transactionId).toBe('tx-idraulico');
  });

  it('«Impostazioni»: a legal rate written, and taken back (plan 55)', async () => {
    const t = await openTrialFolder();
    const before = loaded(await loadSettingsPage(t.store, t.userId));
    expect(before.people.some((p) => p.you)).toBe(true);
    expect((await saveRate(io(t), { year: '2031', bp: 250 })).ok).toBe(true);
    expect(loaded(await loadSettingsPage(t.store)).rates[0]).toEqual({ year: '2031', bp: 250 });
    expect(await assessFolder(t.store)).toEqual([]);
    const [op] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('undone-settings');
    expect(loaded(await loadSettingsPage(t.store)).rates).toEqual(before.rates);
  });

  it('«Tasse e stime»: the tables of the fixed data, with the states the core gives (plan 49)', async () => {
    const t = await opened();
    const data = loaded(await loadTaxes(t.store, { today }));
    // Nothing was lost on the way to the folder.
    // The invented data say a source by hand; the trial folder has no journal of its estimates.
    const noSource = (value: unknown): unknown =>
      JSON.parse(JSON.stringify(value, (k, v: unknown) => (k === 'source' ? undefined : v)));
    expect(noSource(data)).toEqual(noSource(demoTaxes()));
    expect([data.year, data.years]).toEqual(['2026', ['2026']]);
    expect(
      data.tables.map((table) => [
        table.taxpayer,
        table.apartments.map((a) => a.name),
        table.noEstimates,
        table.rows.map((r) => `${r.voce} ${r.state} ${String(r.difference)}`),
      ]),
    ).toEqual([
      [
        'Elena',
        ['Corte degli Olmi 2', 'Via dei Tigli 4'],
        false,
        [
          // No item of «Scadenze e pagamenti» for the year: the core cannot compare.
          'cedolare da-verificare undefined',
          'imu in-linea 0',
          'registro da-verificare undefined',
          // A difference confirmed with a note.
          'tari confermata 208',
          // The rule of the owner's share is not decided yet: always to verify.
          'condominio da-verificare undefined',
        ],
      ],
      [
        'Paolo',
        ['Vicolo del Pozzo 7'],
        false,
        [
          'cedolare da-verificare undefined',
          'imu in-linea 0',
          'registro da-verificare undefined',
          'tari discrepanza 1104',
          'condominio da-verificare undefined',
        ],
      ],
    ]);
  });

  it('«Tasse e stime»: a difference confirmed, an estimate changed, and Cronologia takes them back (plan 50)', async () => {
    const t = await opened();
    const tari = async () =>
      loaded(await loadTaxes(t.store, { today })).tables[1]?.rows.find((r) => r.voce === 'tari');
    expect(
      await confirmDifference(io(t), {
        apartmentId: 'demo-3',
        year: '2026',
        voce: 'tari',
        note: 'Conguaglio dell’anno prima.',
      }),
    ).toEqual({
      ok: true,
      text: 'Differenza confermata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect([(await tari())?.state, (await tari())?.difference]).toEqual(['confermata', 1104]);
    // Another estimate: another difference, and the confirmation of the old one no longer holds.
    const before = (await tari())?.estimates['demo-3'];
    expect(
      await saveEstimates(io(t), {
        year: '2026',
        voce: 'tari',
        changes: [{ apartmentId: 'demo-3', apartment: 'Vicolo del Pozzo 7', amount: 100 as never }],
      }),
    ).toEqual({
      ok: true,
      text: 'Stima salvata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect((await tari())?.state).toBe('discrepanza');
    expect(await assessFolder(t.store)).toEqual([]);
    const [estimate, confirmation] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(await undoAutomatic(t.store, estimate?.id ?? '', io(t))).toBe('undone-estimate');
    expect([(await tari())?.state, (await tari())?.estimates['demo-3']]).toEqual([
      'confermata',
      before,
    ]);
    expect(await undoAutomatic(t.store, confirmation?.id ?? '', io(t))).toBe('undone-confirmation');
    expect((await tari())?.state).toBe('discrepanza');
  });

  it('«IMU dell’anno»: a new year shows among the payables, and Cronologia takes it back (plan 51)', async () => {
    const t = await opened();
    const data = async () => loaded(await loadPayables(t.store, { today }));
    // The panel reads what the fixed data read.
    expect((await data()).imuYears).toEqual(loaded(demoPayables()).imuYears);
    const now = (await data()).imuYears.find((y) => y.apartmentId === 'demo-1');
    if (now === undefined) throw new Error('no IMU');
    const fields = { apartmentId: 'demo-1', apartment: 'Via dei Tigli 4', group: now.group };
    // The first rate of 2026 has its F24: the number of rates stays.
    expect(
      await saveImuYear(io(t), { ...fields, year: '2026', rates: [...now.rates, {}] }),
    ).toEqual({
      ok: false,
      text: 'Una rata di quest’anno ha già il suo F24: si cambiano importi e scadenze, non il numero di rate né con chi è pagata.',
    });
    const rates = async () =>
      (await data()).rows
        .filter((r) => r.imu?.year === '2027')
        .map((r) => [r.rate?.index, r.state, r.expected]);
    expect(
      await saveImuYear(io(t), {
        ...fields,
        year: '2027',
        rates: [{ expected: 82000 as Cents, dueDate: '2027-06-16' as ISODate }, {}],
      }),
    ).toEqual({
      ok: true,
      text: 'IMU del 2027 salvata per Via dei Tigli 4.',
    });
    expect(await rates()).toEqual([
      [1, 'da-pagare', 82000],
      [2, 'da-pagare', undefined],
    ]);
    expect(await assessFolder(t.store)).toEqual([]);
    const [made] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(await undoAutomatic(t.store, made?.id ?? '', io(t))).toBe('undone-imu-new');
    expect(await rates()).toEqual([]);
  });

  it('an F24 confirmed in «Da rivedere» is assigned to its IMU rate, and taken back (plan 52)', async () => {
    const t = await opened();
    const data = async () => loaded(await loadPayables(t.store, { today }));
    const rate = async () =>
      (await data()).rows.find((r) => r.imu?.group === 'demo-1' && r.imu.index === 2);
    // The F24s of the first rate are on it: nothing waits.
    expect((await data()).f24s).toEqual([]);
    const rows = await loadMovements(io(t));
    if (rows === 'refused') throw new Error('refused');
    const row = rows.find((r) => r.proposal.kind === 'outgoing');
    if (row === undefined) throw new Error('no outgoing');
    expect(
      await confirmExpense(io(t), row, {
        kind: 'tasse',
        apartmentId: 'demo-1',
        rememberRule: false,
        f24: true,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    expect((await data()).f24s).toEqual([
      {
        transactionId: 'tx-idraulico',
        date: '2026-11-18',
        amount: 12000,
        apartmentId: 'demo-1',
        description: 'BONIFICO TERMOIDRAULICA ALFA',
      },
    ]);
    const input = {
      transactionId: 'tx-idraulico',
      group: 'demo-1',
      year: '2026',
      index: 2,
      remember: false,
    };
    // From the account of another apartment: not of the group of that rate.
    expect(await assignF24(io(t), { ...input, group: 'demo-2' })).toEqual({
      ok: false,
      text: 'I dati sono cambiati: riapri «Scadenze e pagamenti» e riprova.',
    });
    expect((await rate())?.check).toBeUndefined();
    expect(await assignF24(io(t), input)).toEqual({
      ok: true,
      text: 'F24 assegnato alla rata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await assignF24(io(t), input)).toEqual({
      ok: true,
      text: 'Questo F24 è già assegnato a questa rata.',
    });
    // Another amount than the expected one: the rate has its F24 and is not paid, as the core says.
    expect([(await rate())?.state, (await rate())?.check]).toEqual([
      'da-pagare',
      'da-riconciliare',
    ]);
    expect((await data()).f24s).toEqual([]);
    expect(await assessFolder(t.store)).toEqual([]);
    const [assigned] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(assigned?.summary).toBe('Assegnato un F24 a una rata IMU.');
    expect(await undoAutomatic(t.store, assigned?.id ?? '', io(t))).toBe('undone-imu-f24');
    expect((await rate())?.check).toBeUndefined();
    expect((await data()).f24s).toHaveLength(1);
    expect(await undoAutomatic(t.store, assigned?.id ?? '', io(t))).toBe('refused-imu-f24');
  });

  it('a «Tasse» outgoing is assigned to cedolare and registro in parts, and taken back (plan 53)', async () => {
    const t = await opened();
    const elena = async (year?: string) =>
      loaded(await loadTaxes(t.store, { today, ...(year === undefined ? {} : { year }) }))
        .tables[0];
    const row = async (voce: string) => (await elena())?.rows.find((r) => r.voce === voce);
    const waiting = async () =>
      (await elena())?.debits.filter((d) => !d.imu).map((d) => [d.transactionId, d.parts]);
    // The F24s of the first IMU rate are there, each on its rate; nothing waits.
    expect((await elena())?.debits.every((d) => d.imu && d.parts.length === 0)).toBe(true);
    expect((await elena())?.debits.length).toBeGreaterThan(0);
    expect((await row('cedolare'))?.reasons).not.toContain('unassigned-tax-movement');
    const rows = await loadMovements(io(t));
    if (rows === 'refused') throw new Error('refused');
    const outgoing = rows.find((r) => r.proposal.kind === 'outgoing');
    if (outgoing === undefined) throw new Error('no outgoing');
    // Not classified «Tasse» yet: the core takes no parts for it.
    expect(
      await assignTaxParts(io(t), {
        transactionId: 'tx-idraulico',
        amount: 12000 as Cents,
        imu: false,
        parts: [{ voce: 'cedolare', year: '2026', amount: 12000 as Cents }],
      }),
    ).toEqual({
      ok: true,
      text: 'Questa uscita non è più un’uscita «Tasse» da assegnare: la pagina è aggiornata.',
    });
    expect(
      await confirmExpense(io(t), outgoing, {
        kind: 'tasse',
        apartmentId: 'demo-1',
        rememberRule: false,
        f24: false,
      }),
    ).toEqual({ status: 'done', undo: [expect.any(String)] });
    // The core cannot tell what it pays: the three voci it could be are to verify.
    expect(await waiting()).toEqual([['tx-idraulico', []]]);
    for (const voce of ['cedolare', 'imu', 'registro']) {
      expect((await row(voce))?.reasons).toContain('unassigned-tax-movement');
    }
    const input = { transactionId: 'tx-idraulico', amount: 12000 as Cents, imu: false };
    const part = (voce: 'cedolare' | 'registro', year: string, amount: number) => ({
      voce,
      year,
      amount: amount as Cents,
    });
    expect(
      await assignTaxParts(io(t), { ...input, parts: [part('cedolare', '2026', 11000)] }),
    ).toEqual({
      ok: false,
      text: 'Le parti devono fare insieme € 120,00, l’importo dell’uscita.',
    });
    expect(
      await assignTaxParts(io(t), {
        ...input,
        parts: [part('cedolare', '2026', 6000), part('cedolare', '2026', 6000)],
      }),
    ).toEqual({
      ok: false,
      text: 'Le parti non vanno: ogni voce e anno una volta sola, con un importo maggiore di zero.',
    });
    expect(
      await assignTaxParts(io(t), {
        ...input,
        transactionId: 'tx-nessuno',
        parts: [part('cedolare', '2026', 12000)],
      }),
    ).toEqual({
      ok: true,
      text: 'Questa uscita non è più un’uscita «Tasse» da assegnare: la pagina è aggiornata.',
    });
    const paidBefore = (await row('cedolare'))?.paid ?? 0;
    const parts = [part('cedolare', '2026', 9000), part('registro', '2025', 3000)];
    expect(await assignTaxParts(io(t), { ...input, parts })).toEqual({
      ok: true,
      text: 'Uscita assegnata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await assignTaxParts(io(t), { ...input, parts })).toEqual({
      ok: true,
      text: 'Questa uscita è già assegnata così.',
    });
    expect(await waiting()).toEqual([['tx-idraulico', parts]]);
    for (const voce of ['cedolare', 'imu', 'registro']) {
      expect((await row(voce))?.reasons).not.toContain('unassigned-tax-movement');
    }
    expect((await row('cedolare'))?.paid).toBe(paidBefore + 9000);
    // The year of a part is a year to choose, and the debit shows there by its part.
    const data = loaded(await loadTaxes(t.store, { today }));
    expect(data.years).toEqual(['2026', '2025']);
    expect((await elena('2025'))?.debits.map((d) => d.transactionId)).toEqual(['tx-idraulico']);
    expect(await assessFolder(t.store)).toEqual([]);
    const [assigned, classified] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(assigned?.summary).toBe('Assegnato un movimento a una tassa.');
    // The classification is held by the parts: its own words, not the ones of a remembered rule.
    expect(await undoAutomatic(t.store, classified?.id ?? '', io(t))).toBe('refused-class-tax');
    // Changed: the first assignment is held by the change, which goes back to the parts before.
    const whole = [part('registro', '2026', 12000)];
    expect(await assignTaxParts(io(t), { ...input, parts: whole })).toMatchObject({ ok: true });
    const [changed] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(await undoAutomatic(t.store, assigned?.id ?? '', io(t))).toBe('refused-tax-payment');
    expect(await undoAutomatic(t.store, changed?.id ?? '', io(t))).toBe('undone-tax-payment');
    expect(await waiting()).toEqual([['tx-idraulico', parts]]);
    expect(await undoAutomatic(t.store, assigned?.id ?? '', io(t))).toBe('undone-tax-payment-new');
    expect(await waiting()).toEqual([['tx-idraulico', []]]);
    expect(await undoAutomatic(t.store, assigned?.id ?? '', io(t))).toBe('refused-tax-payment');
    expect(await undoAutomatic(t.store, classified?.id ?? '', io(t))).toBe('undone-class');
    expect(await waiting()).toEqual([]);
  });

  it('an F24 on its IMU rate is split with a part of cedolare, and taken back (plan 53, R307)', async () => {
    const t = await opened();
    const f24 = async () =>
      loaded(await loadTaxes(t.store, { today })).tables[0]?.debits.find(
        (d) => d.transactionId === 'tx-imu-demo-1',
      );
    const rate = async () => {
      const row = loaded(await loadPayables(t.store, { today })).rows.find(
        (r) => r.imu?.group === 'demo-1' && r.imu.index === 1,
      );
      return [row?.state, row?.check];
    };
    const cedolare = async () =>
      loaded(await loadTaxes(t.store, { today })).tables[0]?.rows.find((r) => r.voce === 'cedolare')
        ?.paid;
    const before = { f24: await f24(), rate: await rate(), paid: (await cedolare()) ?? 0 };
    expect(before.f24).toMatchObject({ amount: 41200, imu: true, f24: false, parts: [] });
    const input = { transactionId: 'tx-imu-demo-1', amount: 41200 as Cents, imu: true };
    const part = (amount: number) => [
      { voce: 'cedolare' as const, year: '2026', amount: amount as Cents },
    ];
    // The whole F24 would leave nothing to the rate.
    expect(await assignTaxParts(io(t), { ...input, parts: part(41200) })).toEqual({
      ok: false,
      text: 'Le parti devono fare meno di € 412,00: il resto dell’F24 paga la rata dell’IMU.',
    });
    expect(await assignTaxParts(io(t), { ...input, parts: part(1200) })).toEqual({
      ok: true,
      text: 'Uscita assegnata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await f24()).toMatchObject({ imu: true, parts: part(1200), stale: false, gone: false });
    expect(await cedolare()).toBe(before.paid + 1200);
    const after = await rate();
    expect(await assessFolder(t.store)).toEqual([]);
    const [split] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(await undoAutomatic(t.store, split?.id ?? '', io(t))).toBe('undone-tax-payment-new');
    expect([await f24(), await rate()]).toEqual([before.f24, before.rate]);
    // The rate counts what is left of its F24: here the F24 was the expected amount, so with a
    // part taken away the rate is to reconcile (the panel says the rate is compared again).
    expect([before.rate, after]).toEqual([
      ['pagata', undefined],
      ['in-ritardo', 'da-riconciliare'],
    ]);
  });
});
