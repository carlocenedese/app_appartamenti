/**
 * Importing a bank statement (plan 3a, task 7). One import is one operation of the journal: the
 * `statement` record (its `id` is the SHA-256 of the file) and the movements it adds. Rows that
 * are not booked, and rows that may be a movement already written under other words, are not
 * written: they wait in `statement.held` until a person decides (`resolveHeld`). Nothing is ever
 * excluded without that decision. `undoImport` takes back the statement and only the movements it
 * wrote.
 */
import { COUNTERPARTY_FILL } from './counterparty-fill';
import { hashBytes, keyTransactions } from './dedupe';
import { compareText } from './text';
import { commitChange, dependentsOf, readJournal, undoOperation, undoTargetOf } from './journal';
import type { Operation } from './journal';
import {
  AccountSchema,
  ApartmentSchema,
  BankProfileSchema,
  BankTransactionSchema,
  BillMatchSchema,
  MovementClassSchema,
  PaymentSchema,
  StatementSchema,
  TaxPaymentSchema,
  TenantRecoverySchema,
  TransferSchema,
} from './model';
import type { BankTransaction, RecordKind, Statement } from './model';
import { legsOf } from './movements';
import { recordDependents } from './references';
import type { RecordRef } from './references';
import { normaliseIban } from './iban';
import { parseOrThrow } from './parse';
import type { ISODate } from './period';
import { readStatementTable } from './statement-read';
import type { StatementTable } from './statement-table';
import { statementFilePath } from './accounts';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';

export type ImportResult =
  | {
      status: 'imported';
      statement: Statement;
      added: number;
      alreadyKnown: number;
      held: number;
      operationId: string;
    }
  | { status: 'already-imported'; statementId: string }
  | {
      status: 'rejected';
      reason:
        | 'unknown-account'
        | 'wrong-profile'
        | 'wrong-account'
        | 'bad-declared-account'
        | 'masked-account'
        | 'needs-period'
        | 'period-mismatch'
        | 'row-outside-period';
      row?: number;
    };

const TRANSACTION_DIR = recordPath('transaction', 'x').slice(0, -'x.json'.length);

/** Constant text: no name, IBAN, description or amount ever goes into the journal. */
export function importSummary(added: number, held: number): string {
  const nuovi = added === 1 ? 'movimento nuovo' : 'movimenti nuovi';
  const parte = held === 1 ? 'riga messa da parte' : 'righe messe da parte';
  return `Importato un estratto conto: ${String(added)} ${nuovi}, ${String(held)} ${parte}.`;
}

/**
 * Imports `fileBytes`, read as `table`, into the account `accountId`. The period is the one the
 * file declares, or else `period` (given by the user): never the dates of the rows. Checks, in
 * order: the account and its bank profile (`bankProfileId`, when given, must be the account's),
 * the same file already imported (on any account), what the file says about the account (must be
 * part of the IBAN), the period, and every row inside the period. A rejection writes nothing.
 * Errors of `readStatementTable` are thrown.
 */
/**
 * A declared whole IBAN equals the account IBAN; a declared account number (at least 6 digits once
 * the leading zeros are gone) is the end of the 12-character account part of the IBAN (R108).
 */
function sameAccount(declared: string, iban: string | undefined): boolean {
  if (iban === undefined) return false;
  if (normaliseIban(declared) === declared) return declared === iban;
  const strip = (text: string): string => text.replace(/^0+/, '');
  return strip(iban.slice(-12)).endsWith(strip(declared));
}

/** Shortest declared account number (after its leading zeros) that is compared with the IBAN. */
const MIN_DECLARED_ACCOUNT = 6;

export async function importStatement(
  store: Store,
  input: {
    accountId: string;
    fileBytes: Uint8Array;
    fileName: string;
    table: StatementTable;
    period?: { from: ISODate; to: ISODate };
    bankProfileId?: string;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ImportResult> {
  const account = (await loadAll(store, 'account', AccountSchema)).records.find(
    (a) => a.id === input.accountId,
  );
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === account?.apartmentId,
  );
  if (account === undefined || apartment === undefined) {
    return { status: 'rejected', reason: 'unknown-account' };
  }
  const bankProfile = (await loadAll(store, 'bankProfile', BankProfileSchema)).records.find(
    (p) => p.id === account.bankProfileId,
  );
  if (
    bankProfile === undefined ||
    (input.bankProfileId !== undefined && input.bankProfileId !== bankProfile.id)
  ) {
    return { status: 'rejected', reason: 'wrong-profile' };
  }

  const statementHash = await hashBytes(input.fileBytes);
  const statements = await loadAll(store, 'statement', StatementSchema, { includeDeleted: true });
  const known = statements.records.find((s) => s.id === statementHash);
  if (known !== undefined && known.deleted !== true) {
    return { status: 'already-imported', statementId: known.id };
  }

  const read = readStatementTable(input.table, bankProfile);
  const dec = read.declaredAccount;
  // A masked number cannot be compared; an empty or short capture (`IT60`) would be contained in
  // almost any IBAN (R106, R108).
  if (dec !== undefined && /[*•#]/.test(dec)) {
    return { status: 'rejected', reason: 'masked-account' };
  }
  const stripped = dec?.replace(/^0+/, '');
  if (stripped !== undefined && stripped.length < MIN_DECLARED_ACCOUNT) {
    return { status: 'rejected', reason: 'bad-declared-account' };
  }
  if (dec !== undefined && !sameAccount(dec, account.iban)) {
    return { status: 'rejected', reason: 'wrong-account' };
  }
  const declared = read.declaredPeriod;
  if (
    declared !== undefined &&
    input.period !== undefined &&
    (declared.from !== input.period.from || declared.to !== input.period.to)
  ) {
    return { status: 'rejected', reason: 'period-mismatch' };
  }
  const period = declared ?? input.period;
  if (period === undefined) return { status: 'rejected', reason: 'needs-period' };
  const outside = read.rows.find((r) => r.date < period.from || r.date > period.to);
  if (outside !== undefined) {
    return { status: 'rejected', reason: 'row-outside-period', row: outside.row };
  }

  // Every row is keyed, held ones too, so the occurrence of identical rows follows the file.
  const keyed = await keyTransactions(
    read.rows.map((r) => ({
      apartmentId: apartment.id,
      accountId: account.id,
      date: r.date,
      amount: r.amount,
      description: r.description,
      statementHash,
      ...(r.dispCode === undefined ? {} : { dispCode: r.dispCode }),
      ...(r.counterparty === undefined ? {} : { counterparty: r.counterparty }),
      ...(r.booked ? {} : { booked: false }),
    })),
  );

  const transactions = await loadAll(store, 'transaction', BankTransactionSchema, {
    includeDeleted: true,
  });
  const stored = new Map(transactions.records.map((t) => [t.id, t]));
  const fileIds = new Set(keyed.map((t) => t.id));
  // A day is covered when a statement of this account has it inside its period.
  const covered = (date: ISODate): boolean =>
    statements.records.some(
      (s) => s.deleted !== true && s.accountId === account.id && s.from <= date && date <= s.to,
    );
  // The movements that a row of this file already accounts for cannot be the twin of another row.
  const candidates = transactions.records.filter(
    (t) => t.deleted !== true && t.accountId === account.id && !fileIds.has(t.id),
  );

  const written: BankTransaction[] = [];
  const held: Statement['held'] = [];
  const transactionIds: string[] = [];
  let alreadyKnown = 0;
  keyed.forEach((t, i) => {
    const row = read.rows[i]?.row ?? i + 1;
    const existing = stored.get(t.id);
    if (existing !== undefined && existing.deleted !== true) {
      alreadyKnown += 1;
      transactionIds.push(t.id);
    } else if (t.booked === false) {
      held.push({ row, reason: 'pending', transaction: t });
    } else if (
      covered(t.date) &&
      candidates.some((c) => c.date === t.date && c.amount === t.amount)
    ) {
      held.push({ row, reason: 'possible-duplicate', transaction: t });
    } else {
      written.push(t);
      transactionIds.push(t.id);
    }
  });

  const statement = parseOrThrow(
    StatementSchema,
    {
      id: statementHash,
      v: 1,
      rev: 1,
      accountId: account.id,
      bankProfileId: bankProfile.id,
      fileName: input.fileName,
      suggestedPath: statementFilePath({
        apartment,
        to: period.to,
        bank: bankProfile.bank,
        ext: bankProfile.container,
      }),
      from: period.from,
      to: period.to,
      periodSource: declared === undefined ? 'manual' : 'file',
      rowCount: read.rows.length,
      transactionIds,
      held,
    },
    'statement',
  );

  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'statement.import',
      apartmentId: apartment.id,
      summary: importSummary(written.length, held.length),
      changes: [
        // The statement goes last: an interruption leaves movements without it, and repeating
        // the import finds them already known and completes it.
        ...written.map((t) => ({
          path: recordPath('transaction', t.id),
          before: stored.get(t.id),
          after: t,
        })),
        { path: recordPath('statement', statement.id), before: known, after: statement },
      ],
    },
    clock,
    newId,
  );
  return {
    status: 'imported',
    statement: parseOrThrow(StatementSchema, operation.changes.at(-1)?.after, 'statement'),
    added: written.length,
    alreadyKnown,
    held: held.length,
    operationId: operation.id,
  };
}

/**
 * The held rows of `statement` that still wait for a person (`resolveHeld`): no decision yet,
 * and their movement is not among the `live` ones (another statement wrote it, or a later file
 * brought it booked). One definition for the list of the rows and for the count of the dashboard.
 */
export const undecidedHeld = (statement: Statement, live: ReadonlySet<string>): Statement['held'] =>
  statement.held.filter((h) => h.decision === undefined && !live.has(h.transaction.id));

/**
 * The decision of a person on a held row (`row` is the row of the file). `keep` writes the
 * movement; `exclude` writes none. Either way the decision is recorded in the statement, in one
 * operation. A row that is not held, or already decided, throws `RangeError`.
 */
export async function resolveHeld(
  store: Store,
  statementId: string,
  row: number,
  decision: 'keep' | 'exclude',
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<Operation> {
  const statement = (await loadAll(store, 'statement', StatementSchema)).records.find(
    (s) => s.id === statementId,
  );
  if (statement === undefined) throw new RangeError('Unknown statement');
  const entry = statement.held.find((h) => h.row === row);
  if (entry === undefined) throw new RangeError(`Row ${String(row)} is not held`);
  if (entry.decision !== undefined) throw new RangeError(`Row ${String(row)} is already decided`);

  const id = entry.transaction.id;
  const existing = (
    await loadAll(store, 'transaction', BankTransactionSchema, { includeDeleted: true })
  ).records.find((t) => t.id === id);
  const write = decision === 'keep' && (existing === undefined || existing.deleted === true);
  const updated: Statement = {
    ...statement,
    held: statement.held.map((h) => (h.row === row ? { ...h, decision } : h)),
    transactionIds:
      decision === 'keep' && !statement.transactionIds.includes(id)
        ? [...statement.transactionIds, id]
        : statement.transactionIds,
  };
  const account = (await loadAll(store, 'account', AccountSchema)).records.find(
    (a) => a.id === statement.accountId,
  );
  return commitChange(
    store,
    {
      profileId,
      kind: 'statement.resolve',
      ...(account === undefined ? {} : { apartmentId: account.apartmentId }),
      summary:
        decision === 'keep' ? 'Movimento dell’estratto tenuto' : 'Movimento dell’estratto escluso',
      changes: [
        // The movement first, the decision last: repeating an interrupted keep completes it.
        ...(write
          ? [{ path: recordPath('transaction', id), before: existing, after: entry.transaction }]
          : []),
        { path: recordPath('statement', statement.id), before: statement, after: updated },
      ],
    },
    clock,
    newId,
  );
}

/**
 * Takes back an import: the statement and the movements it wrote (and the ones kept from its
 * held rows), never the movements it only found already there. Refused, writing nothing, when
 * another statement that is not deleted lists one of the movements that would be deleted, or
 * (`dependent-payments`, with the ids) when a live payment of any source points to one of them:
 * the payments are undone first (R114); then (`dependent-records`) for the live confirmed matches,
 * the live classes other than an exclusion, the live transfers and the live tax payments on them
 * (R126, plan 3c task 5; plan 10); plan 93, also (`dependent-records`) for the live records
 * written after it, outside it and its decisions, that use an account the same operation made or
 * changed, or a bank profile it made (another statement).
 */
export async function undoImport(
  store: Store,
  statementId: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<
  | { status: 'undone'; operation: Operation }
  | { status: 'refused'; reason: 'shared-transactions' | 'held-duplicates' | 'later-changes' }
  | { status: 'refused'; reason: 'dependent-payments'; paymentIds: string[] }
  | { status: 'refused'; reason: 'dependent-records'; recordIds: string[] }
> {
  const path = recordPath('statement', statementId);
  const { operations } = await readJournal(store);
  const target = operations
    .filter((o) => o.kind === 'statement.import' && o.changes.some((c) => c.path === path))
    .flatMap((o) => undoTargetOf(operations, o) ?? [])
    // The first import in force: after an interrupted import and its resume, the first one alone
    // holds the movements written before the interruption; the later ones go with it.
    .at(0);
  if (target === undefined) throw new RangeError('No import of this statement to undo');

  const dependents = await dependentsOf(store, target.id);
  const decisions = dependents.filter(
    (o) =>
      o.kind === 'statement.resolve' ||
      // The names read again later (R492) go with the movements, before them.
      o.kind === COUNTERPARTY_FILL ||
      (o.kind === 'statement.import' && o.changes.some((c) => c.path === path)),
  );
  const going = new Set(
    [target, ...decisions].flatMap((o) =>
      o.changes.filter((c) => c.path.startsWith(TRANSACTION_DIR)).map((c) => c.path),
    ),
  );
  const statements = await loadAll(store, 'statement', StatementSchema);
  const shared = statements.records.some(
    (s) =>
      s.id !== statementId &&
      s.transactionIds.some((id) => going.has(recordPath('transaction', id))),
  );
  if (shared) return { status: 'refused', reason: 'shared-transactions' };

  // Decision E: a live payment (any source) on a movement going away blocks the undo (no cascade).
  const paymentIds = (await loadAll(store, 'payment', PaymentSchema)).records
    .filter(
      (p) => p.transactionId !== undefined && going.has(recordPath('transaction', p.transactionId)),
    )
    .map((p) => p.id)
    .sort(compareText);
  if (paymentIds.length > 0) return { status: 'refused', reason: 'dependent-payments', paymentIds };
  // Plan 3c: so do a live confirmed match (not assumed), a live class that is not an exclusion and
  // a live transfer with a leg there; an exclusion stays and survives a new import of the same
  // file («Mie scelte» 4).
  const goes = (r: { transactionId: string }) =>
    going.has(recordPath('transaction', r.transactionId));
  const recordIds = [
    ...(await loadAll(store, 'match', BillMatchSchema)).records.filter(
      (m) => m.confirmed && m.by !== 'assumed' && goes(m),
    ),
    ...(await loadAll(store, 'movementClass', MovementClassSchema)).records.filter(
      (c) => c.kind !== 'escluso' && goes(c),
    ),
    ...(await loadAll(store, 'transfer', TransferSchema)).records.filter((t) =>
      legsOf(t).some((transactionId) => goes({ transactionId })),
    ),
    // Plan 10: a live assignment of the movement to a tax.
    ...(await loadAll(store, 'taxPayment', TaxPaymentSchema)).records.filter(goes),
    // Plan 17: a live recovery from tenants of the movement.
    ...(await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records.filter(
      (r) => r.transactionId !== undefined && goes({ transactionId: r.transactionId }),
    ),
  ]
    .map((r) => r.id)
    .sort(compareText);
  if (recordIds.length > 0) return { status: 'refused', reason: 'dependent-records', recordIds };
  // Plan 93: the bank profile and the account the same save made or changed (an IBAN given to a
  // bare account) stay while a record written later, outside the import and its decisions, uses
  // them (review I1, I2).
  const own = new Set([target, ...decisions].flatMap((o) => o.changes.map((c) => c.path)));
  const after = operations.slice(operations.indexOf(target) + 1);
  const laterPaths = new Set(after.flatMap((o) => o.changes.map((c) => c.path)));
  // A bank profile only updated goes back to its old content, which leaves no record dangling
  // (re-review m4): guarded when made; an account when made or changed.
  const refs = target.changes.flatMap(({ path, before }): RecordRef[] => {
    const kind = /^_app\/dati\/(account|bankProfile)\/(.+)\.json$/.exec(path);
    const made = before === undefined || (before as { deleted?: boolean }).deleted === true;
    if (kind === null || (kind[1] === 'bankProfile' && !made)) return [];
    return [{ type: kind[1] as RecordKind, id: kind[2] ?? '' }];
  });
  const made = (await recordDependents(store, refs))
    .map((r) => recordPath(r.type, r.id))
    .filter((p) => !own.has(p) && laterPaths.has(p))
    .map((p) => p.slice(p.lastIndexOf('/') + 1, -'.json'.length))
    .sort(compareText);
  if (made.length > 0) return { status: 'refused', reason: 'dependent-records', recordIds: made };

  // A held row of another statement of the same account that looks like a movement going away
  // (waiting, or excluded) leans on it: deleting it would lose the payment.
  const account = (await loadAll(store, 'statement', StatementSchema)).records.find(
    (x) => x.id === statementId,
  )?.accountId;
  const goingTx = (await loadAll(store, 'transaction', BankTransactionSchema)).records.filter((t) =>
    going.has(recordPath('transaction', t.id)),
  );
  const twinned = statements.records.some(
    (x) =>
      x.id !== statementId &&
      x.accountId === account &&
      x.held.some(
        (h) =>
          h.reason === 'possible-duplicate' &&
          h.decision !== 'keep' &&
          goingTx.some((t) => t.date === h.transaction.date && t.amount === h.transaction.amount),
      ),
  );
  if (twinned) return { status: 'refused', reason: 'held-duplicates' };
  if (dependents.length !== decisions.length) return { status: 'refused', reason: 'later-changes' };

  // Later decisions on this statement go first; any other dependent makes `undoOperation` throw.
  const operation = await undoOperation(store, target.id, profileId, clock, newId, {
    cascade: decisions.length > 0,
  });
  return { status: 'undone', operation };
}
