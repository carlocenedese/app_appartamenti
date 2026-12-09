/**
 * R515: the bank fees of the direct debits reach the bills they belong to (section 42, R7) with
 * the profile of the bank list of operations, from the file to the matching. The table has the
 * shape of the real statement as conguaglio-rules.md (e) records it: the fee is its own row
 * «Commissioni E Spese Adue» of −0,80 €, without counterparty, with the «Cod Disp.» of its debit
 * in the details («Cod Disp. <16 cifre> Nome <fornitore> Mandato <id>», the debit «Cod. Disp. …»)
 * and on the same day. Every name, code and amount is invented.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BankProfileSchema,
  BillMatchSchema,
  cents,
  BillSchema,
  ContractSchema,
  calcConguaglio,
  cancelAutomaticMatch,
  closePeriod,
  confirmMatch,
  excelItems,
  loadExcelInput,
  commitChange,
  importStatement,
  isoDate,
  loadAll,
  loadDashboard,
  planMatch,
  recordPath,
  runMatch,
  runReconciliation,
  saveAccount,
  saveBankProfile,
} from '../src/index';
import type { BankProfile, StatementCell, StatementTable } from '../src/index';
import { apartment } from './helpers/conguaglio-builders';
import { ibanEndingWith } from './helpers/iban-build';
import { MemoryStore } from './helpers/memory-store';

const real = BankProfileSchema.parse(
  JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL('../../../fixtures/bank/profilo-banca-lista-operazioni.json', import.meta.url),
      ),
      'utf8',
    ),
  ),
);
const s = (v: string): StatementCell => ({ t: 's', v });
const n = (v: string): StatementCell => ({ t: 'n', v });
const d = (v: string): StatementCell => ({ t: 'd', v: isoDate(v) });
const ACCOUNT = '7654321';
const row = (day: string, operation: string, details: string, amount: string): StatementCell[] => [
  d(day),
  s(operation),
  s(details),
  s('Conto di prova'),
  s('Contabilizzato'),
  s('Altro'),
  s('EUR'),
  n(amount),
];
// The codes of the real export have 16 digits; these are invented.
const C1 = '5100000000000111';
const C2 = '5100000000000112';
const C3 = '5100000000000222';
const C4 = '5100000000000444';
const debitRow = (day: string, name: string, mandate: string, code: string, amount: string) =>
  row(
    day,
    `Addebito diretto disposto a favore di ${name.toUpperCase()} MANDATO ${mandate}`,
    `Cod. Disp. ${code} Nome ${name} Mandato ${mandate}`,
    amount,
  );
const feeRow = (day: string, name: string, mandate: string, code: string) =>
  row(
    day,
    'Commissioni E Spese Adue',
    `Cod Disp. ${code} Nome ${name} Mandato ${mandate}`,
    '-0.80',
  );
const ROWS = [
  // One supplier (a name with « - ») with two debits and two fees on the same day, and another
  // supplier that day: the code ties each fee to its own debit.
  debitRow('2026-10-26', 'Luce - Gas Spa', '1A', C1, '-50.00'),
  feeRow('2026-10-26', 'Luce - Gas Spa', '1A', C1),
  debitRow('2026-10-26', 'Luce - Gas Spa', '1B', C2, '-37.40'),
  feeRow('2026-10-26', 'Luce - Gas Spa', '1B', C2),
  debitRow('2026-10-26', 'Rete Spa', '2B', C3, '-29.90'),
  feeRow('2026-10-26', 'Rete Spa', '2B', C3),
  // No code in the details (an invented case): the one fee of the day goes with the one debit.
  row(
    '2026-10-27',
    'Addebito diretto disposto a favore di GAS SPA MANDATO 3C',
    'Nome Gas Spa Mandato 3C',
    '-87.15',
  ),
  row('2026-10-27', 'Commissioni E Spese Adue', 'Nome Gas Spa Mandato 3C', '-0.80'),
  // One debit of the bill plus the fee.
  debitRow('2026-10-28', 'Acqua Spa', '4D', C4, '-40.80'),
];
function table(rows: StatementCell[][]): StatementTable {
  const top: StatementCell[][] = Array.from({ length: 17 }, () => []);
  top[3] = [null, s('Conti e Carte'), s(`Conto 123456 / ${ACCOUNT}`)];
  top[7] = [null, s('I  movimenti selezionati sono'), n(String(rows.length))];
  top[8] = [null, s('Data inizio periodo'), d('2026-10-01')];
  top[9] = [null, s('Data fine periodo'), d('2026-10-31')];
  const head = [
    'Data',
    'Operazione',
    'Dettagli',
    'Conto o carta',
    'Contabilizzazione',
    'Categoria',
    'Valuta',
    'Importo',
  ];
  return { v: 1, sheets: [{ name: 'Lista', rows: [...top, head.map(s), ...rows] }] };
}
const clock = () => '2026-11-14T09:00:00.000Z';
const ids = (p: string) => {
  let i = 0;
  return () => `${p}-${String((i += 1))}`;
};
const bill = (id: string, supplier: string, amount: number, dueDate: string) => ({
  id,
  v: 1,
  rev: 1,
  apartmentId: apartment().id,
  category: 'elettricita',
  supplier,
  dueDate,
  periodStart: '2026-08-01',
  periodEnd: '2026-09-30',
  amount,
  includedInConguaglio: true,
  sharedWithTenants: true,
  fileHash: `hash-${id}`,
  filePath: `bollette/${id}.pdf`,
});
const BILLS = [
  bill('b-luce', 'Luce - Gas Spa', 5000, '2026-10-26'),
  bill('b-rete', 'Rete Spa', 2990, '2026-10-26'),
  bill('b-gas', 'Gas Spa', 8715, '2026-10-27'),
  bill('b-acqua', 'Acqua Spa', 4000, '2026-10-28'),
  bill('b-luce2', 'Luce - Gas Spa', 3740, '2026-10-26'),
];

async function imported(profile: BankProfile, rows = ROWS, bills = BILLS) {
  const store = new MemoryStore();
  const apt = apartment();
  await commitChange(
    store,
    {
      profileId: 'p1',
      kind: 'apartment.create',
      summary: 'x',
      changes: [{ path: recordPath('apartment', apt.id), before: undefined, after: apt }],
    },
    clock,
    ids('s'),
  );
  for (const b of bills) {
    await store.writeJsonAtomic(recordPath('bill', b.id), BillSchema.parse(b));
  }
  // Settled every 3 months (R515): the bills of August and September are in July–September.
  const contract = {
    id: 'ctr',
    v: 1,
    rev: 1,
    apartmentId: apt.id,
    type: '1+1',
    start: '2026-07',
    end: '2027-06',
    settlement: 'trimestrale',
    rent: [{ from: '2026-07', monthlyRent: 45000, monthlyAdvance: 3000 }],
  };
  await store.writeJsonAtomic(recordPath('contract', 'ctr'), ContractSchema.parse(contract));
  await saveBankProfile(store, profile, 'p1', clock, ids('b'));
  const saved = await saveAccount(
    store,
    {
      apartmentId: apt.id,
      label: 'Conto',
      bankProfileId: profile.id,
      iban: ibanEndingWith(ACCOUNT),
    },
    'p1',
    clock,
    ids('a'),
  );
  if (saved.status !== 'saved') throw new Error('account');
  const r = await importStatement(
    store,
    {
      accountId: saved.account.id,
      fileBytes: new TextEncoder().encode('x'),
      fileName: 'a.xlsx',
      table: table(rows),
    },
    'p1',
    clock,
    ids('op'),
  );
  if (r.status !== 'imported') throw new Error('import');
  return Object.assign(store, { accountId: saved.account.id });
}
const matched = async (store: MemoryStore) =>
  (await loadAll(store, 'match', BillMatchSchema)).records
    .map((m) => [m.itemId, m.part, m.amount, m.confirmed])
    .sort((a, b) => String(a).localeCompare(String(b)));

describe('the direct-debit fee of the bank list of operations (R515)', () => {
  it('reaches every bill: by the code, by the day, and inside a debit of bill plus fee', async () => {
    const store = await imported(real);
    const run = await runMatch(store, 'p1', clock, ids('m'));
    expect(run).toMatchObject({ status: 'matched', proposals: [], pending: [] });
    expect(await matched(store)).toEqual([
      ['b-acqua', 'amount', 4000, true],
      ['b-acqua', 'commission', 80, true],
      ['b-gas', 'amount', 8715, true],
      ['b-gas', 'commission', 80, true],
      ['b-luce', 'amount', 5000, true],
      ['b-luce', 'commission', 80, true],
      ['b-luce2', 'amount', 3740, true],
      ['b-luce2', 'commission', 80, true],
      ['b-rete', 'amount', 2990, true],
      ['b-rete', 'commission', 80, true],
    ]);
    // The movements keep what the file said: the code read from the text is never stored.
    const stored = await store.list('_app/dati/transaction');
    for (const name of stored) {
      expect(await store.readJson(`_app/dati/transaction/${name}`)).not.toHaveProperty('dispCode');
    }
  });

  it('ties the fee of a debit with its code as a commission of the right bill', async () => {
    const store = await imported(real);
    await runMatch(store, 'p1', clock, ids('m'));
    const all = (await loadAll(store, 'match', BillMatchSchema)).records;
    const debitOf = (itemId: string, part: string) =>
      all.find((m) => m.itemId === itemId && m.part === part)?.transactionId;
    const descriptions = new Map(
      await Promise.all(
        (await store.list('_app/dati/transaction')).map(async (name) => {
          const t = (await store.readJson(`_app/dati/transaction/${name}`)) as {
            id: string;
            description: string;
          };
          return [t.id, t.description] as const;
        }),
      ),
    );
    // The same supplier twice on one day: each fee by its own code.
    expect(descriptions.get(debitOf('b-luce', 'commission') ?? '')).toContain(`Cod Disp. ${C1} `);
    expect(descriptions.get(debitOf('b-luce2', 'commission') ?? '')).toContain(`Cod Disp. ${C2} `);
    expect(descriptions.get(debitOf('b-rete', 'commission') ?? '')).toContain(`Cod Disp. ${C3} `);
  });

  it('without the fee and the code in the profile, as before: the fees stay alone', async () => {
    const before = BankProfileSchema.parse({
      ...real,
      descriptionDispCode: undefined,
      directDebitFee: undefined,
    });
    const store = await imported(before);
    const run = await runMatch(store, 'p1', clock, ids('m'));
    expect((await matched(store)).filter((m) => m[1] === 'commission')).toEqual([]);
    // The debit of bill plus fee is another amount, for a person to confirm (today's R2).
    expect(run.status === 'matched' && run.proposals.map((p) => [p.itemId, p.reason])).toEqual([
      ['b-acqua', 'amount-differs'],
    ]);
  });

  it('shows each fee with its bill in the Excel of the quarter', async () => {
    const store = await imported(real);
    await runMatch(store, 'p1', clock, ids('m'));
    const loaded = await loadExcelInput(store, {
      apartmentId: apartment().id,
      periodLabel: '2025-26, 4° trimestre',
    });
    if (loaded.status !== 'ok') throw new Error(loaded.reason);
    const items = excelItems(loaded.input, calcConguaglio(loaded.input));
    expect(items.map((i) => [i.itemId, i.amount, i.commission, i.inPeriod]).sort()).toEqual([
      ['b-acqua', 4000, 80, 4080],
      ['b-gas', 8715, 80, 8795],
      ['b-luce', 5000, 80, 5080],
      ['b-luce2', 3740, 80, 3820],
      ['b-rete', 2990, 80, 3070],
    ]);
  });

  it('a debit of bill plus fee with a fee row of its own is no bill plus fee (review M1)', async () => {
    const store = await imported(real, [...ROWS, feeRow('2026-10-28', 'Acqua Spa', '4D', C4)]);
    const run = await runMatch(store, 'p1', clock, ids('m'));
    if (run.status !== 'matched') throw new Error('run');
    // The fee row wins: the debit is 0,80 more than the bill, «importo diverso» to look at.
    expect((await matched(store)).filter((m) => m[0] === 'b-acqua')).toEqual([]);
    const proposal = run.proposals.find((p) => p.itemId === 'b-acqua');
    expect(proposal).toMatchObject({ itemId: 'b-acqua' });
    const confirmed = await confirmMatch(
      store,
      {
        parts: [
          {
            itemType: 'bill',
            itemId: 'b-acqua',
            transactionId: proposal?.transactionId ?? '',
            amount: cents(4080),
            part: 'amount',
          },
        ],
      },
      'p1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confirmed' });
    await runMatch(store, 'p1', clock, ids('m2'));
    // Confirmed for the whole debit, not split: the fee is the row's, counted once.
    expect((await matched(store)).filter((m) => m[0] === 'b-acqua')).toEqual([
      ['b-acqua', 'amount', 4080, true],
      ['b-acqua', 'commission', 80, true],
    ]);
  });

  it('a bill plus fee confirmed by hand for the whole debit keeps the fee apart', async () => {
    const store = await imported(real);
    // The supplier is not in the description: the matching proposes, the desktop confirms the
    // whole debit, as «Conferma» does.
    const acqua = BillSchema.parse({ ...BILLS[3], supplier: 'Fornitore Diverso' });
    await store.writeJsonAtomic(recordPath('bill', acqua.id), acqua);
    const run = await runMatch(store, 'p1', clock, ids('m'));
    if (run.status !== 'matched') throw new Error('run');
    const [proposal] = run.proposals;
    expect(proposal).toMatchObject({ itemId: 'b-acqua', reason: 'no-supplier' });
    const confirmed = await confirmMatch(
      store,
      {
        parts: [
          {
            itemType: 'bill',
            itemId: 'b-acqua',
            transactionId: proposal?.transactionId ?? '',
            amount: cents(4080),
            part: 'amount',
          },
        ],
      },
      'p1',
      clock,
      ids('c'),
    );
    expect(confirmed).toMatchObject({ status: 'confirmed' });
    expect(confirmed).not.toHaveProperty('amountDiffers');
    expect((await matched(store)).filter((m) => m[0] === 'b-acqua')).toEqual([
      ['b-acqua', 'amount', 4000, true],
      ['b-acqua', 'commission', 80, true],
    ]);
  });

  it.each([
    // b-luce runs to November: counted at the closing of July–September, its whole fee is held.
    // b-acqua's fee is inside its own debit, already a use: held, but no row to list (P1).
    ['counted at the closing are left alone', [], [], 4],
    [
      'entered after the closing go into the supplementary with their fees',
      ['b-gas', 'b-luce2'],
      ['b-gas', 'b-luce2'],
      2,
    ],
  ])(
    'the fees of the bills of a closed period %s (review I3 and N1; user1, 9 December 2026: «Lasciale fuori»)',
    async (_, late: string[], fees: string[], held: number) => {
      const before = BankProfileSchema.parse({
        ...real,
        descriptionDispCode: undefined,
        directDebitFee: undefined,
      });
      const bills = BILLS.map((b) => (b.id === 'b-luce' ? { ...b, periodEnd: '2026-11-30' } : b));
      const store = await imported(
        before,
        ROWS,
        bills.filter((b) => !late.includes(b.id)),
      );
      const first = await runMatch(store, 'p1', clock, ids('m1'));
      // Before R515 the debit of bill plus fee was «importo diverso», confirmed here for the bill
      // alone: its fee is left on the debit itself (review P1).
      const acqua =
        first.status === 'matched'
          ? first.proposals.find((p) => p.itemId === 'b-acqua')
          : undefined;
      await confirmMatch(
        store,
        {
          parts: [
            {
              itemType: 'bill',
              itemId: 'b-acqua',
              transactionId: acqua?.transactionId ?? '',
              amount: cents(4000),
              part: 'amount',
            },
          ],
        },
        'p1',
        clock,
        ids('c'),
      );
      const closed = await closePeriod(
        store,
        { apartmentId: apartment().id, periodLabel: '2025-26, 4° trimestre' },
        'p1',
        clock,
        ids('close'),
      );
      expect(closed).toMatchObject({ status: 'closed' });
      for (const b of bills.filter((b) => late.includes(b.id))) {
        await store.writeJsonAtomic(recordPath('bill', b.id), BillSchema.parse(b));
      }
      // The next import brings the new profile and ties the fees of the bills of July–September.
      await saveBankProfile(store, real, 'p1', clock, ids('b2'));
      const { heldFees } = await planMatch(store);
      expect(heldFees).toHaveLength(held);
      expect(heldFees).not.toContain(acqua?.transactionId);
      // P2 and P3: the dry run says them, and no later phase asks about them.
      const dry = await runReconciliation(store, 'p1', clock, ids('d'), { dryRun: true });
      if (dry.status !== 'reconciled') throw new Error('dry run');
      expect(dry.match.heldFees).toEqual(heldFees);
      const asked = [
        ...dry.outgoing.proposals,
        ...(dry.outgoing.refunds ?? []),
        ...dry.income.proposals,
        ...dry.exclusions,
      ].map((p) => p.transactionId);
      expect(asked.filter((id) => heldFees.includes(id))).toEqual([]);
      const run = await runMatch(store, 'p1', clock, ids('m2'));
      expect(run.status).toBe('matched');
      const commissions = (await matched(store)).filter((m) => m[1] === 'commission');
      expect(commissions.map((m) => m[0])).toEqual(fees);
      // N2: a held fee row is no movement without use on Home.
      const home = await loadDashboard(store, { today: isoDate('2026-11-20') });
      if (home.status !== 'computed') throw new Error('dashboard');
      expect(home.apartments.map((a) => a.counts['movimento-senza-uso'])).toEqual([undefined]);
    },
  );

  it('an overlapping statement imported again with the new profile adds no movement', async () => {
    const before = BankProfileSchema.parse({
      ...real,
      counterparty: { name: real.counterparty?.name },
      descriptionDispCode: undefined,
      directDebitFee: undefined,
    });
    const store = await imported(before);
    await saveBankProfile(store, real, 'p1', clock, ids('b2'));
    const again = await importStatement(
      store,
      {
        accountId: store.accountId,
        fileBytes: new TextEncoder().encode('y'),
        fileName: 'b.xlsx',
        table: table(ROWS),
      },
      'p1',
      clock,
      ids('op2'),
    );
    expect(again).toMatchObject({ status: 'imported', added: 0 });
    expect(await store.list('_app/dati/transaction')).toHaveLength(ROWS.length);
  });

  it('cancelling the automatic match of a debit takes its fee away too', async () => {
    const store = await imported(real);
    await runMatch(store, 'p1', clock, ids('m'));
    for (const itemId of ['b-gas', 'b-acqua']) {
      const debit = (await loadAll(store, 'match', BillMatchSchema)).records.find(
        (m) => m.itemId === itemId && m.part === 'amount',
      );
      const r = await cancelAutomaticMatch(store, debit?.id ?? '', 'p1', clock, ids(`c-${itemId}`));
      expect(r.status).toBe('cancelled');
    }
    expect((await matched(store)).map((m) => m[0])).not.toContain('b-gas');
    expect((await matched(store)).map((m) => m[0])).not.toContain('b-acqua');
  });
});
