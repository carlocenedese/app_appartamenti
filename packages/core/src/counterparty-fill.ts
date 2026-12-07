/**
 * The payer or payee of the movements imported before the bank profile could read it (R492):
 * read again from the description, as an import reads it now (R491), in one operation of the
 * journal that Annulla takes back. Only a live movement without any counterparty, of an account
 * of the profile, gets one; nothing already read is ever overwritten. The copy of a held row
 * inside its statement stays as it was.
 */
import { ClosedPeriodError } from './closed-period-guard';
import { commitChange } from './journal';
import type { Operation } from './journal';
import { AccountSchema, BankTransactionSchema } from './model';
import type { BankProfile, BankTransaction } from './model';
import { parseOrThrow } from './parse';
import { counterpartyOf } from './statement-read';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';

/** The kind of the operation, for Notifiche and for the undo of an import. */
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
 * Gives the movements of `counterpartiesToFill` their counterparty, in one operation. A movement
 * that a closed settlement period guards is left as it is and counted in `skipped`. `operation`
 * is absent when nothing was written.
 */
export async function fillCounterparties(
  store: Store,
  profile: BankProfile,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<{ operation?: Operation; filled: number; skipped: number }> {
  let changes = (await counterpartiesToFill(store, profile)).map(({ before, after }) => ({
    path: recordPath('transaction', after.id),
    before,
    after,
  }));
  let skipped = 0;
  // Each refusal names one guarded movement: it is left out and the rest is tried again.
  while (changes.length > 0) {
    try {
      const operation = await commitChange(
        store,
        { profileId, kind: COUNTERPARTY_FILL, summary: summaryOf(changes.length), changes },
        clock,
        newId,
      );
      return { operation, filled: changes.length, skipped };
    } catch (error) {
      if (!(error instanceof ClosedPeriodError)) throw error;
      const left = changes.filter((c) => c.path !== error.path);
      if (left.length === changes.length) throw error;
      skipped += changes.length - left.length;
      changes = left;
    }
  }
  return { filled: 0, skipped };
}
