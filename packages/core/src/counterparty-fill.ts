/**
 * The payer or payee of the movements imported before the bank profile could read it (R492):
 * read again from the description, as an import reads it now (R491), in operations of the
 * journal that Annulla takes back. Only a live movement without any counterparty, of an account
 * of the profile, gets one; nothing already read is ever overwritten. The copy of a held row
 * inside its statement stays as it was.
 */
import { ClosedPeriodError } from './closed-period-guard';
import { commitChange, readJournal, undoTargetOf } from './journal';
import type { Operation } from './journal';
import { AccountSchema, BankTransactionSchema } from './model';
import type { BankProfile, BankTransaction } from './model';
import { parseOrThrow } from './parse';
import { counterpartyOf } from './statement-read';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';

/** The kind of the operation, for Cronologia and for the undo of an import. */
export const COUNTERPARTY_FILL = 'transaction.counterparty';

/** The live movements of the accounts of `profile` that have no counterparty and would get one. */
export async function counterpartiesToFill(
  store: Store,
  profile: BankProfile,
): Promise<{ before: BankTransaction; after: BankTransaction }[]> {
  const accounts = new Set(
    (await loadAll(store, 'account', AccountSchema)).records
      .filter((a) => a.bankProfileId === profile.id)
      .map((a) => a.id),
  );
  if (accounts.size === 0) return [];
  return (await loadAll(store, 'transaction', BankTransactionSchema)).records.flatMap((t) => {
    if (t.counterparty !== undefined || t.accountId === undefined || !accounts.has(t.accountId)) {
      return [];
    }
    const counterparty = counterpartyOf(profile, t.description);
    if (counterparty === undefined) return [];
    const after = parseOrThrow(
      BankTransactionSchema,
      { ...t, counterparty, rev: t.rev + 1 },
      'bank transaction',
    );
    return [{ before: t, after }];
  });
}

const summaryOf = (n: number): string =>
  n === 1
    ? 'Letto chi ha pagato o ricevuto in un movimento già importato.'
    : `Letto chi ha pagato o ricevuto in ${String(n)} movimenti già importati.`;

/**
 * Gives the movements of `counterpartiesToFill` their counterparty: one operation for the movements
 * each statement import wrote (one more for those of none), so
 * undoing an import takes along only the names of its own movements. A movement that a closed
 * settlement period guards is left as it is and counted in `skipped`. `onOperation` hears of each
 * operation as soon as it is written.
 */
export async function fillCounterparties(
  store: Store,
  profile: BankProfile,
  profileId: string,
  clock: () => string,
  newId: () => string,
  onOperation: (operation: Operation) => void = () => undefined,
): Promise<{ operations: Operation[]; filled: number; skipped: number }> {
  // The writer of a movement: the statement whose import wrote it (the latest, after an undo and
  // a new import); a statement that only lists it as already known is not.
  const owner = new Map<string, string>();
  const statementDir = recordPath('statement', 'x').slice(0, -'x.json'.length);
  const { operations: journal } = await readJournal(store);
  for (const o of journal) {
    // An import undone since writes nothing any more, whatever the clocks say.
    if (o.kind !== 'statement.import' || undoTargetOf(journal, o)?.id !== o.id) continue;
    const statement = o.changes.find((c) => c.path.startsWith(statementDir))?.path;
    if (statement === undefined) continue;
    for (const c of o.changes) if (c.path !== statement) owner.set(c.path, statement);
  }
  const groups = new Map<
    string,
    { path: string; before: BankTransaction; after: BankTransaction }[]
  >();
  for (const { before, after } of await counterpartiesToFill(store, profile)) {
    const path = recordPath('transaction', after.id);
    const key = owner.get(path) ?? '';
    groups.set(key, [...(groups.get(key) ?? []), { path, before, after }]);
  }
  const operations: Operation[] = [];
  let filled = 0;
  let skipped = 0;
  for (let changes of groups.values()) {
    // Each refusal names one guarded movement: it is left out and the rest is tried again.
    // shortcut: one journal read per guarded movement; fine for a few, check them at once if many.
    while (changes.length > 0) {
      try {
        const operation = await commitChange(
          store,
          { profileId, kind: COUNTERPARTY_FILL, summary: summaryOf(changes.length), changes },
          clock,
          newId,
        );
        operations.push(operation);
        onOperation(operation);
        filled += changes.length;
        break;
      } catch (error) {
        if (!(error instanceof ClosedPeriodError)) throw error;
        const left = changes.filter((c) => c.path !== error.path);
        if (left.length === changes.length) throw error;
        skipped += changes.length - left.length;
        changes = left;
      }
    }
  }
  return { operations, filled, skipped };
}
