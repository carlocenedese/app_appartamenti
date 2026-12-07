/**
 * R492: the payer or payee of movements imported before the profile could read it, read again
 * from the description in one operation that Annulla takes back.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BankProfileSchema,
  BankTransactionSchema,
  COUNTERPARTY_FILL,
  commitChange,
  counterpartiesToFill,
  counterpartyOf,
  fillCounterparties,
  importStatement,
  isoDate,
  loadAll,
  recordPath,
  saveAccount,
  saveBankProfile,
  undoImport,
  undoOperation,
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
// The profile as it was written into the folders before R491: no counterparty.
const old: BankProfile = BankProfileSchema.parse({ ...real, counterparty: undefined });

const s = (v: string): StatementCell => ({ t: 's', v });
const n = (v: string): StatementCell => ({ t: 'n', v });
const d = (v: string): StatementCell => ({ t: 'd', v: isoDate(v) });
const ACCOUNT = '7654321';
const row = (day: number, operation: string, details: string, amount: string): StatementCell[] => [
  d(`2026-10-${String(day).padStart(2, '0')}`),
  s(operation),
  s(details),
  s('Conto di prova'),
  s('Contabilizzato'),
  s('Altro'),
  s('EUR'),
  n(amount),
];
const ROWS = [
  row(5, 'Bonifico istantaneo disposto da USER1 PROVA', 'COD. DISP. 1 Affitto ottobre', '350.00'),
  row(6, 'Bonifico disposto a favore di User2 Prova', 'Rimborso caparra', '-200.00'),
  row(7, 'Commissioni E Spese Adue', 'Cod Disp. 5', '-1.50'),
];
function table(rows: StatementCell[][]): StatementTable {
  const top: StatementCell[][] = Array.from({ length: 17 }, () => []);
  top[1] = [null, s('Lista operazioni')];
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
  ].map(s);
  return { v: 1, sheets: [{ name: 'Lista', rows: [...top, head, ...rows] }] };
}

const clock = () => '2026-11-14T09:00:00.000Z';
const ids = (p: string) => {
  let i = 0;
  return () => `${p}-${String((i += 1))}`;
};

/** A folder where the statement was imported with the profile of before R491. */
async function importedBefore() {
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
  await saveBankProfile(store, old, 'p1', clock, ids('b'));
  const saved = await saveAccount(
    store,
    { apartmentId: apt.id, label: 'Conto', bankProfileId: real.id, iban: ibanEndingWith(ACCOUNT) },
    'p1',
    clock,
    ids('a'),
  );
  if (saved.status !== 'saved') throw new Error('account');
  const r = await importStatement(
    store,
    {
      accountId: saved.account.id,
      fileBytes: new TextEncoder().encode('synthetic'),
      fileName: 'a.xlsx',
      table: table(ROWS),
    },
    'p1',
    clock,
    ids('i'),
  );
  if (r.status !== 'imported') throw new Error('import');
  return { store, statementId: r.statement.id, accountId: saved.account.id };
}

const names = async (store: MemoryStore) =>
  (await loadAll(store, 'transaction', BankTransactionSchema)).records
    .map((t) => [t.amount, t.counterparty?.name] as const)
    .sort((a, b) => a[0] - b[0]);

describe('reading again the payer or payee of imported movements (R492)', () => {
  it('reads the name as an import reads it, and nothing in a fee', () => {
    expect(counterpartyOf(real, 'Bonifico disposto da USER2 PROVA - Affitto')).toEqual({
      name: 'USER2 PROVA',
    });
    expect(counterpartyOf(real, 'Commissioni E Spese Adue - Cod Disp. 5')).toBeUndefined();
    expect(counterpartyOf(old, 'Bonifico disposto da USER2 PROVA - Affitto')).toBeUndefined();
  });

  it('gives the old movements their names with the new profile, in one operation', async () => {
    const { store } = await importedBefore();
    expect(await names(store)).toEqual([
      [-20000, undefined],
      [-150, undefined],
      [35000, undefined],
    ]);
    // The profile stored in the folder is still the old one: it reads nothing.
    expect(await counterpartiesToFill(store, old)).toEqual([]);
    expect(await counterpartiesToFill(store, real)).toHaveLength(2);

    const r = await fillCounterparties(store, real, 'p1', clock, ids('f'));
    expect(r).toMatchObject({ filled: 2, skipped: 0 });
    expect(r.operations).toHaveLength(1);
    expect(r.operations[0]).toMatchObject({
      kind: COUNTERPARTY_FILL,
      summary: 'Letto chi ha pagato o ricevuto in 2 movimenti già importati.',
    });
    expect(await names(store)).toEqual([
      [-20000, 'User2 Prova'],
      [-150, undefined],
      [35000, 'USER1 PROVA'],
    ]);
    // A second run finds nothing left and writes nothing.
    expect(await fillCounterparties(store, real, 'p1', clock, ids('g'))).toEqual({
      operations: [],
      filled: 0,
      skipped: 0,
    });
  });

  it('never overwrites a name already read, and skips accounts of another profile', async () => {
    const { store } = await importedBefore();
    await fillCounterparties(store, real, 'p1', clock, ids('f'));
    const changed = BankProfileSchema.parse({
      ...real,
      counterparty: { name: '^Bonifico (.+)$' },
    });
    expect(await counterpartiesToFill(store, changed)).toEqual([]);
    const other = BankProfileSchema.parse({ ...real, id: 'altra-banca' });
    expect(await counterpartiesToFill(store, other)).toEqual([]);
  });

  it('is taken back by Annulla, and does not block the undo of the import', async () => {
    const { store, statementId } = await importedBefore();
    const r = await fillCounterparties(store, real, 'p1', clock, ids('f'));
    const [operation] = r.operations;
    if (operation === undefined) throw new Error('fill');
    await undoOperation(store, operation.id, 'p1', clock, ids('u'));
    expect((await names(store)).map(([, name]) => name)).toEqual([undefined, undefined, undefined]);

    // Filled again, the import still goes away, the names with it.
    await fillCounterparties(store, real, 'p1', clock, ids('h'));
    const undone = await undoImport(store, statementId, 'p1', clock, ids('v'));
    expect(undone.status).toBe('undone');
    expect(await names(store)).toEqual([]);
  });

  it('writes one operation per statement: undoing one import leaves the names of the other', async () => {
    const { store, statementId, accountId } = await importedBefore();
    const second = await importStatement(
      store,
      {
        accountId,
        fileBytes: new TextEncoder().encode('another synthetic file'),
        fileName: 'b.xlsx',
        table: table([
          row(20, 'Bonifico disposto da USER2 PROVA', 'Affitto', '380.00'),
          row(21, 'Commissioni E Spese Adue', 'Cod Disp. 6', '-1.00'),
        ]),
      },
      'p1',
      clock,
      ids('j'),
    );
    expect(second.status).toBe('imported');
    const r = await fillCounterparties(store, real, 'p1', clock, ids('f'));
    expect(r.filled).toBe(3);
    expect(r.operations.map((o) => o.summary).sort()).toEqual([
      'Letto chi ha pagato o ricevuto in 2 movimenti già importati.',
      'Letto chi ha pagato o ricevuto in un movimento già importato.',
    ]);
    expect((await undoImport(store, statementId, 'p1', clock, ids('v'))).status).toBe('undone');
    expect(await names(store)).toEqual([
      [-100, undefined],
      [38000, 'USER2 PROVA'],
    ]);
  });

  it('puts a movement with the import that wrote it, not with a later one that lists it', async () => {
    const { store, accountId } = await importedBefore();
    const later = await importStatement(
      store,
      {
        accountId,
        fileBytes: new TextEncoder().encode('a file that lists a known movement'),
        fileName: 'c.xlsx',
        table: table([
          ROWS[0] ?? [],
          row(22, 'Bonifico disposto da USER2 PROVA', 'Affitto', '380.00'),
        ]),
      },
      'p1',
      clock,
      ids('k'),
    );
    if (later.status !== 'imported') throw new Error('import');
    expect(later.alreadyKnown).toBe(1);
    const r = await fillCounterparties(store, real, 'p1', clock, ids('f'));
    expect(r.operations.map((o) => o.changes.length).sort()).toEqual([1, 2]);
    // The later import goes away alone, with the name of its own movement only.
    expect((await undoImport(store, later.statement.id, 'p1', clock, ids('v'))).status).toBe(
      'undone',
    );
    expect(await names(store)).toEqual([
      [-20000, 'User2 Prova'],
      [-150, undefined],
      [35000, 'USER1 PROVA'],
    ]);
  });
});
