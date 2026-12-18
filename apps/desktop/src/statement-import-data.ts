/**
 * «Importa estratto conto» in «Da rivedere · Movimenti» (plan 71, R484): the «Lista operazioni»
 * of the bank, read by the bundled Python, imported with the core as `pnpm estratti importa`
 * does. The file says its account: Robin finds it among the accounts with an IBAN; when none is
 * it, the person names the apartment and its IBAN once, and the account is made. A copy of the
 * file goes to `Riservato_proprietari`. No name, description or IBAN goes into a message.
 */
import {
  AccountSchema,
  ApartmentSchema,
  BankProfileSchema,
  StatementReadError,
  StatementTableSchema,
  counterpartiesToFill,
  fillCounterparties,
  importStatement,
  importSummary,
  loadAll,
  readStatementTable,
  saveAccount,
  setAccountIban,
  saveBankProfile,
} from '@bollette/core';
import type { ImportResult } from '@bollette/core';
import { no, oneOperation, undoable } from './apartment-new-data';
import type { ActionOutcome, SettlementIo } from './settlement-data';

// The one bank profile Robin knows (R108, R482, R483): written into the group when missing.
const profiles = import.meta.glob<unknown>(
  '../../../fixtures/bank/profilo-banca-lista-operazioni.json',
  {
    eager: true,
    import: 'default',
  },
);
export const BANK_PROFILE = BankProfileSchema.parse(Object.values(profiles)[0]);

/** The file the person picked: its name, its bytes, and the table the Python reader gave. */
export interface StatementFile {
  name: string;
  bytes: Uint8Array;
  table: unknown;
}

/** The outcome, and `needsAccount` when Robin knows no account of the file. */
export type ImportOutcome = ActionOutcome & { needsAccount?: boolean };

/** The apartments a new account can be for, by name. */
export async function importChoices(
  store: SettlementIo['store'],
): Promise<{ id: string; name: string }[]> {
  return (await loadAll(store, 'apartment', ApartmentSchema)).records
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1));
}

const REFUSED: Record<Extract<ImportResult, { status: 'rejected' }>['reason'], string> = {
  'unknown-account': 'Il conto non c’è più: ricarica la pagina.',
  'wrong-profile': 'Il conto è di un’altra banca: ricarica la pagina.',
  'wrong-account': 'L’IBAN non è quello del conto scritto nell’estratto: controllalo.',
  'bad-declared-account': 'Il numero di conto nell’estratto è troppo corto per riconoscerlo.',
  'masked-account':
    'Il numero di conto nell’estratto è nascosto: scarica di nuovo l’estratto con il conto in chiaro.',
  'needs-period': 'L’estratto non dice il suo periodo: Robin non può importarlo.',
  'period-mismatch': 'Il periodo non è quello dell’estratto.',
  'row-outside-period':
    'Una riga è fuori dal periodo scritto nell’estratto: il file sembra modificato.',
};

const count = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;

/**
 * Imports `file`. Without `newAccount`, into the account whose IBAN the file names; with it, into
 * a new account of that apartment, written with the import in one operation (plan 93).
 */
export async function importStatementFile(
  io: SettlementIo,
  file: StatementFile,
  newAccount?: { apartmentId: string; iban: string },
): Promise<ImportOutcome> {
  const table = StatementTableSchema.safeParse(file.table);
  if (!table.success) return { ok: false, text: 'Robin non riesce a leggere questo file.' };
  // The file must name its account: without it the core would take any account (R484).
  let declared: string | undefined;
  try {
    declared = readStatementTable(table.data, BANK_PROFILE).declaredAccount;
  } catch (error) {
    if (!(error instanceof StatementReadError)) throw error;
    return {
      ok: false,
      text: 'Il file non è una «Lista operazioni» della banca che Robin sa leggere.',
    };
  }
  if (declared === undefined) {
    return { ok: false, text: 'L’estratto non dice il suo conto: Robin non può importarlo.' };
  }
  const { profileId, clock, newId } = io;
  let needsAccount = false;
  let filed: ImportResult | undefined;
  let into = '';
  // Plan 93 (answer 20 of user1): the profile, the account and the statement, one operation.
  const meta: { kind: string; summary: string; apartmentId?: string } = {
    kind: 'statement.import',
    summary: importSummary(0, 0),
  };
  const outcome = await oneOperation(io, meta, async (store) => {
    await saveBankProfile(store, BANK_PROFILE, profileId, clock, newId);

    const tryInto = async (accountId: string): Promise<ImportResult> => {
      try {
        return await importStatement(
          store,
          { accountId, fileBytes: file.bytes, fileName: file.name, table: table.data },
          profileId,
          clock,
          newId,
        );
      } catch (error) {
        if (error instanceof StatementReadError) {
          return no('Il file non è una «Lista operazioni» della banca che Robin sa leggere.');
        }
        throw error;
      }
    };

    let result: ImportResult | undefined;
    if (newAccount !== undefined) {
      // An account of this bank already made for the apartment without its IBAN gets the IBAN:
      // a second account would split the apartment's movements.
      const bare = (await loadAll(store, 'account', AccountSchema)).records.filter(
        (a) =>
          a.apartmentId === newAccount.apartmentId &&
          a.bankProfileId === BANK_PROFILE.id &&
          a.iban === undefined,
      );
      const account =
        bare.length === 1 && bare[0] !== undefined
          ? await setAccountIban(store, bare[0].id, newAccount.iban, profileId, clock, newId)
          : await saveAccount(
              store,
              {
                apartmentId: newAccount.apartmentId,
                label: 'Conto',
                bankProfileId: BANK_PROFILE.id,
                iban: newAccount.iban,
              },
              profileId,
              clock,
              newId,
            );
      if (account.status === 'rejected') {
        return no(
          account.reason === 'bad-iban'
            ? 'L’IBAN non è valido: controllalo.'
            : account.reason === 'iban-in-use'
              ? 'Questo IBAN è già di un altro conto, e non è quello dell’estratto: controllalo.'
              : account.reason === 'unknown-account' || account.reason === 'has-iban'
                ? 'Il conto è cambiato nel frattempo: ricarica la pagina.'
                : 'L’appartamento non c’è più: ricarica la pagina.',
        );
      }
      result = await tryInto(account.account.id);
      into = account.account.apartmentId;
    } else {
      const accounts = (await loadAll(store, 'account', AccountSchema)).records.filter(
        (a) => a.iban !== undefined && a.bankProfileId === BANK_PROFILE.id,
      );
      for (const account of accounts) {
        result = await tryInto(account.id);
        into = account.apartmentId;
        if (result.status !== 'rejected' || result.reason !== 'wrong-account') break;
      }
      if (
        result === undefined ||
        (result.status === 'rejected' && result.reason === 'wrong-account')
      ) {
        needsAccount = true;
        return no(
          'Robin non conosce ancora il conto di questo estratto: scegli l’appartamento e scrivi il suo IBAN.',
        );
      }
    }
    if (result.status === 'rejected') return no(REFUSED[result.reason]);
    if (result.status === 'already-imported') {
      // A new account for a file already imported: nothing is written.
      if (newAccount !== undefined) return no('Questo estratto era già stato importato.');
      // Only a newer bank profile can be left to write: not an import, which Cronologia undoes.
      Object.assign(meta, { kind: 'bank-profile.save', summary: 'Profilo della banca salvato' });
      return 'Questo estratto era già stato importato.';
    }
    filed = result;
    // The words and the apartment of the import, as `importStatement` writes them alone.
    Object.assign(meta, {
      summary: importSummary(result.added, result.held),
      apartmentId: into,
    });
    const known =
      result.alreadyKnown === 0
        ? ''
        : `, ${count(result.alreadyKnown, 'già importato', 'già importati')}`;
    const held =
      result.held === 0 ? '' : `, ${count(result.held, 'riga da rivedere', 'righe da rivedere')}`;
    return `Estratto importato: ${count(result.added, 'movimento nuovo', 'movimenti nuovi')}${known}${held}.`;
  });
  if (needsAccount) return { ...outcome, needsAccount };
  if (!outcome.ok || filed?.status !== 'imported') return outcome;
  // The copy of the file once the operation is written, never for a refused import.
  const copy = await io.store.writeNewFile(filed.statement.suggestedPath, file.bytes);
  const kept =
    copy === 'written'
      ? ' Il file è in Riservato_proprietari.'
      : copy === 'file-exists'
        ? ' In Riservato_proprietari c’è già un file con il suo nome: lì non è stato copiato.'
        : ' Il file non è stato copiato in Riservato_proprietari: salvalo tu.';
  return { ...outcome, text: `${outcome.text}${kept} Si annulla da Cronologia.` };
}

/** How many imported movements would get their payer or payee from the description (R492). */
export async function namesToFill(store: SettlementIo['store']): Promise<number> {
  return (await counterpartiesToFill(store, BANK_PROFILE)).length;
}

/** Reads the payer or payee of those movements, in one operation that Cronologia can undo. */
export async function fillNames(io: SettlementIo): Promise<ActionOutcome> {
  return undoable(io, async (wrote, started) => {
    const { filled, skipped } = await fillCounterparties(
      io.store,
      BANK_PROFILE,
      io.profileId,
      io.clock,
      io.newId,
      (operation) => {
        started();
        wrote(operation.id);
      },
    );
    const done =
      filled === 0
        ? 'Nessun nome da leggere.'
        : `Robin ha letto il nome in ${count(filled, 'movimento', 'movimenti')}: Annulla in Cronologia.`;
    return skipped === 0
      ? done
      : `${done} ${count(skipped, 'movimento resta', 'movimenti restano')} senza nome: ${skipped === 1 ? 'è' : 'sono'} in un periodo di conguaglio chiuso.`;
  });
}
