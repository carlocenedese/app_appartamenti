import { describe, expect, it, vi } from 'vitest';
import {
  AccountSchema,
  ApartmentSchema,
  StatementSchema,
  loadAll,
  readJournal,
  saveBankProfile,
} from '@bollette/core';
import type { ISODate, StatementCell, StatementTable } from '@bollette/core';
import { ibanEndingWith } from '../../../../packages/core/test/helpers/iban-build';
import { statementImportPanel } from '../../src/statement-import';
import { BANK_PROFILE, fillNames, importStatementFile } from '../../src/statement-import-data';
import { TEXT } from '../../src/statement-import-data.text';
import { openTrialFolder } from '../../src/trial-folder';
import type { TrialFolder } from '../../src/trial-folder';
import { infoText } from '../helpers/info';

const io = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const s = (v: string): StatementCell => ({ t: 's', v });
const n = (v: string): StatementCell => ({ t: 'n', v });
const d = (v: string): StatementCell => ({ t: 'd', v: v as ISODate });
const HEAD = [
  'Data',
  'Operazione',
  'Dettagli',
  'Conto o carta',
  'Contabilizzazione',
  'Categoria',
  'Valuta',
  'Importo',
].map(s);

/** A «Lista operazioni» as the bank writes it, invented rows only. */
function statement(account: string, rows = 3): StatementTable {
  const top: StatementCell[][] = Array.from({ length: 17 }, () => []);
  top[3] = [null, s('Conti e Carte:'), s(`Conto 1000 / ${account}`)];
  top[7] = [null, s('I movimenti selezionati sono:'), n(String(rows))];
  top[8] = [null, s('Data inizio periodo:'), s('01/10/2026')];
  top[9] = [null, s('Data fine periodo:'), s('31/10/2026')];
  const body = Array.from({ length: rows }, (_, k) => [
    d(`2026-10-${String(k + 1).padStart(2, '0')}`),
    s(k === 0 ? 'Pagamento Delega F24' : 'Accredito'),
    s(`Dettaglio inventato ${String(k)}`),
    s('Conto'),
    s('SI'),
    s('Altro'),
    s('EUR'),
    n(k === 0 ? '-67.0' : '350.0'),
  ]);
  return { v: 1, sheets: [{ name: 'Lista', rows: [...top, HEAD, ...body] }] };
}
const file = (table: StatementTable, name = 'lista.xlsx') => ({
  name,
  bytes: new TextEncoder().encode(JSON.stringify(table)),
  table,
});

describe('«Importa estratto conto» in English: the words change, the folder does not', () => {
  it('asks for the account, imports, and writes what it wrote in Italian', async () => {
    const t = await openTrialFolder();
    const [flat] = (await loadAll(t.store, 'apartment', ApartmentSchema)).records;
    const list = file(statement('000000123456'));
    expect(await importStatementFile(io(t), list)).toEqual({
      ok: false,
      needsAccount: true,
      text: 'Robin does not know the account of this bank statement yet: choose the apartment and write its IBAN.',
    });
    expect(
      await importStatementFile(io(t), list, {
        apartmentId: flat?.id ?? '',
        iban: ibanEndingWith('123456'),
      }),
    ).toEqual({
      ok: true,
      text: 'Bank statement imported: 3 new transactions. The file is in Riservato_proprietari. It can be undone from History.',
      undo: [expect.any(String)],
    });
    // On disk: the label of the account, the journal and the copy, as with the Italian screens.
    const account = (await loadAll(t.store, 'account', AccountSchema)).records.find(
      (a) => a.bankProfileId === BANK_PROFILE.id,
    );
    expect(account?.label).toBe('Conto');
    expect((await readJournal(t.store)).operations.at(-1)?.summary).toBe(
      'Importato un estratto conto: 3 movimenti nuovi, 0 righe messe da parte.',
    );
    const saved = (await loadAll(t.store, 'statement', StatementSchema)).records.find(
      (x) => x.accountId === account?.id,
    );
    expect(saved?.suggestedPath).toMatch(/^Riservato_proprietari\/Estratti_conto\//);
    expect(await t.store.readBytes(saved?.suggestedPath ?? '')).toEqual(list.bytes);

    expect(await importStatementFile(io(t), list)).toEqual({
      ok: true,
      text: 'This bank statement was already imported.',
    });
    // A changed bank profile is written again, with its Italian summary.
    const older = { ...BANK_PROFILE, bank: 'Older bank name' };
    await saveBankProfile(t.store, older, t.userId, t.clock, t.newId);
    const before = (await readJournal(t.store)).operations.length;
    expect((await importStatementFile(io(t), list)).text).toBe(
      'This bank statement was already imported.',
    );
    const after = (await readJournal(t.store)).operations;
    expect([after.length - before, after.at(-1)?.kind, after.at(-1)?.summary]).toEqual([
      1,
      'bank-profile.save',
      'Profilo della banca salvato',
    ]);
    const again = file({ ...statement('000000123456', 2), v: 1 }, 'novembre.xlsx');
    again.bytes = new TextEncoder().encode('altro file');
    expect((await importStatementFile(io(t), again)).text).toBe(
      'Bank statement imported: 0 new transactions and 2 already imported. Riservato_proprietari already has a file with its name: it was not copied there. It can be undone from History.',
    );
    expect(await fillNames(io(t))).toEqual({ ok: true, text: 'No names to read.' });
  });

  it('counts the held rows as set aside, and says where they are decided (BANK-1)', () => {
    expect(TEXT.imported(3, 0, 1)).toBe(
      'Bank statement imported: 3 new transactions and 1 row set aside. Rows set aside look like duplicates or are still pending: decide in «To review · Transactions» whether to keep or exclude them.',
    );
    expect(TEXT.imported(0, 2, 2)).toBe(
      'Bank statement imported: 0 new transactions, 2 already imported and 2 rows set aside. Rows set aside look like duplicates or are still pending: decide in «To review · Transactions» whether to keep or exclude them.',
    );
  });

  it('refuses a file it cannot read', async () => {
    const t = await openTrialFolder();
    expect(
      await importStatementFile(io(t), { name: 'x.xlsx', bytes: new Uint8Array(), table: 1 }),
    ).toEqual({
      ok: false,
      text: 'Robin cannot read this file: try again, or choose another one.',
    });
  });

  it('the panel', async () => {
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    const actions = {
      pick: vi.fn(() => Promise.resolve(null)),
      run: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
    };
    outlet.append(statementImportPanel([{ id: 'a-1', name: 'Flat One' }], actions, vi.fn()));
    expect(outlet.querySelector('h2')?.textContent).toBe('Import bank statement');
    expect(infoText(outlet, 'About Import bank statement')).toBe(
      'The transactions of the file appear below, to confirm. It can be undone from History.',
    );
    const buttons = [...outlet.querySelectorAll('button')].map((b) => b.textContent);
    expect(buttons).toEqual(expect.arrayContaining(['Choose the file…', 'Cancel', 'Import']));
    expect(outlet.textContent).toContain('No file chosen');
    expect(outlet.textContent).toContain('IBAN of the account *');
    [...outlet.querySelectorAll('button')].find((b) => b.textContent === 'Import')?.click();
    expect(outlet.querySelector('#estratto-file-errore')?.textContent).toBe(
      'Choose the bank statement file.',
    );
    expect(actions.run).not.toHaveBeenCalled();
  });
});
