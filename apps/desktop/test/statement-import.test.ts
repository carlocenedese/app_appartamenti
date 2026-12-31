import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  StatementSchema,
  commitChange,
  loadAll,
  recordPath,
  saveAccount,
  saveBankProfile,
} from '@bollette/core';
import type { ISODate, StatementCell, StatementTable } from '@bollette/core';
import { ibanEndingWith } from '../../../packages/core/test/helpers/iban-build';
import { recentOperations, undoAutomatic, undoWrote } from '../src/notifications';
import { statementImportPanel } from '../src/statement-import';
import type { StatementImportActions } from '../src/statement-import';
import {
  BANK_PROFILE,
  fillNames,
  importStatementFile,
  namesToFill,
} from '../src/statement-import-data';
import { TEXT } from '../src/statement-import-data.text';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';
import { infoText } from './helpers/info';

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

/** A «Lista operazioni» as the bank writes it (a colon after each label), invented rows only. */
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
const flatOf = async (t: TrialFolder) => {
  const [first] = (await loadAll(t.store, 'apartment', ApartmentSchema)).records;
  if (first === undefined) throw new Error('no apartment');
  return first;
};

describe('importing a statement from «Da rivedere · Movimenti» (plan 71)', () => {
  it('asks for the account once, then imports into it and keeps a copy of the file', async () => {
    const t = await openTrialFolder();
    const flat = await flatOf(t);
    const pulci = file(statement('000000123456'));
    expect(await importStatementFile(io(t), pulci)).toEqual({
      ok: false,
      needsAccount: true,
      text: 'Robin non conosce ancora il conto di questo estratto: scegli l’appartamento e scrivi il suo IBAN.',
    });
    const out = await importStatementFile(io(t), pulci, {
      apartmentId: flat.id,
      iban: ibanEndingWith('123456'),
    });
    expect(out).toEqual({
      ok: true,
      text: 'Estratto importato: 3 movimenti nuovi. Il file è in Riservato_proprietari. Si annulla da Cronologia.',
      // Plan 93: the bank profile, the account and the statement in one operation.
      undo: [expect.any(String)],
    });
    const account = (await loadAll(t.store, 'account', AccountSchema)).records.find(
      (a) => a.bankProfileId === BANK_PROFILE.id,
    );
    expect(account?.apartmentId).toBe(flat.id);
    const saved = (await loadAll(t.store, 'statement', StatementSchema)).records.find(
      (x) => x.accountId === account?.id,
    );
    expect(saved).toMatchObject({ from: '2026-10-01', to: '2026-10-31', periodSource: 'file' });
    expect(await t.store.readBytes(saved?.suggestedPath ?? '')).toEqual(pulci.bytes);
    const f24 = (await loadAll(t.store, 'transaction', BankTransactionSchema)).records.filter(
      (x) => x.accountId === account?.id && x.amount === -6700,
    );
    expect(f24).toHaveLength(1);

    // The next one of the same account needs nothing; the same file again changes nothing.
    expect(await importStatementFile(io(t), pulci)).toEqual({
      ok: true,
      text: 'Questo estratto era già stato importato.',
    });
    const november = file({ ...statement('000000123456', 2), v: 1 }, 'novembre.xlsx');
    november.bytes = new TextEncoder().encode('altro file');
    const again = await importStatementFile(io(t), november);
    expect(again).toEqual({
      ok: true,
      text: 'Estratto importato: 0 movimenti nuovi, 2 già importati. In Riservato_proprietari c’è già un file con il suo nome: lì non è stato copiato. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
  });

  it('counts the held rows as set aside, and says where they are decided (BANK-1)', () => {
    expect(TEXT.imported(3, 0, 1)).toBe(
      'Estratto importato: 3 movimenti nuovi, 1 riga messa da parte. Le righe messe da parte sembrano doppioni o sono ancora prenotate: decidi in «Da rivedere · Movimenti» se tenerle o escluderle.',
    );
    expect(TEXT.imported(0, 2, 2)).toBe(
      'Estratto importato: 0 movimenti nuovi, 2 già importati, 2 righe messe da parte. Le righe messe da parte sembrano doppioni o sono ancora prenotate: decidi in «Da rivedere · Movimenti» se tenerle o escluderle.',
    );
  });

  it('gives the IBAN to the account of the apartment made without one, not a second account', async () => {
    const t = await openTrialFolder();
    const flat = await flatOf(t);
    await saveBankProfile(t.store, BANK_PROFILE, t.userId, t.clock, t.newId);
    const bare = await saveAccount(
      t.store,
      { apartmentId: flat.id, label: 'Conto di casa', bankProfileId: BANK_PROFILE.id },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(bare.status).toBe('saved');
    // An IBAN that is not the file's: refused, and the account is left without IBAN.
    const wrong = await importStatementFile(io(t), file(statement('000000123456')), {
      apartmentId: flat.id,
      iban: ibanEndingWith('777777'),
    });
    expect(wrong.ok).toBe(false);
    const still = (await loadAll(t.store, 'account', AccountSchema)).records.filter(
      (a) => a.bankProfileId === BANK_PROFILE.id,
    );
    expect(still).toHaveLength(1);
    expect(still[0]?.iban).toBeUndefined();
    const out = await importStatementFile(io(t), file(statement('000000123456')), {
      apartmentId: flat.id,
      iban: ibanEndingWith('123456'),
    });
    expect(out.ok).toBe(true);
    const accounts = (await loadAll(t.store, 'account', AccountSchema)).records.filter(
      (a) => a.bankProfileId === BANK_PROFILE.id,
    );
    expect(accounts).toHaveLength(1);
    // Plan 93: the refused import wrote nothing, so the IBAN is given once: rev 2.
    expect(accounts[0]).toMatchObject({ label: 'Conto di casa', rev: 2 });
    expect(accounts[0]?.iban).toBeDefined();
  });

  it('is undone from Cronologia with its movements, once', async () => {
    const t = await openTrialFolder();
    const flat = await flatOf(t);
    expect(
      (
        await importStatementFile(io(t), file(statement('000000123456')), {
          apartmentId: flat.id,
          iban: ibanEndingWith('123456'),
        })
      ).ok,
    ).toBe(true);
    const row = (await recentOperations(t.store, 30)).find((o) =>
      o.summary.startsWith('Importato un estratto conto'),
    );
    expect(row?.undoable).toBe(true);
    const who = { profileId: t.userId, clock: t.clock, newId: t.newId };
    expect(await undoAutomatic(t.store, row?.id ?? '', who)).toBe('undone-statement');
    const live = (await loadAll(t.store, 'statement', StatementSchema)).records;
    expect(live.filter((x) => x.periodSource === 'file' && x.from === '2026-10-01')).toEqual([]);
    // Plan 93: the account made with it goes too, in the same «Annulla».
    expect(
      (await loadAll(t.store, 'account', AccountSchema)).records.filter(
        (a) => a.bankProfileId === BANK_PROFILE.id,
      ),
    ).toEqual([]);
    expect(await undoAutomatic(t.store, row?.id ?? '', who)).toBe('refused-statement');
    expect((await recentOperations(t.store, 30)).find((o) => o.id === row?.id)?.undoable).toBe(
      false,
    );
  });

  it('refuses a file that does not name its account, and keeps no account made for an old file', async () => {
    const t = await openTrialFolder();
    const flat = await flatOf(t);
    const pulci = file(statement('000000123456'));
    const known = { apartmentId: flat.id, iban: ibanEndingWith('123456') };
    expect((await importStatementFile(io(t), pulci, known)).ok).toBe(true);
    // Without «Conti e Carte» the core would put it on any account.
    const nameless = statement('000000123456');
    const rows = nameless.sheets[0]?.rows ?? [];
    rows[3] = [];
    expect(await importStatementFile(io(t), file(nameless))).toEqual({
      ok: false,
      text: 'L’estratto non dice il suo conto: Robin non può importarlo.',
    });
    // The same file again, with a new account typed: refused, and the account taken back.
    const before = (await loadAll(t.store, 'account', AccountSchema)).records.length;
    expect(
      await importStatementFile(io(t), pulci, {
        apartmentId: flat.id,
        iban: ibanEndingWith('777777'),
      }),
    ).toEqual({ ok: false, text: 'Questo estratto era già stato importato.' });
    expect((await loadAll(t.store, 'account', AccountSchema)).records).toHaveLength(before);
  });

  it('takes the new account back when its IBAN is not the one of the file', async () => {
    const t = await openTrialFolder();
    const flat = await flatOf(t);
    const out = await importStatementFile(io(t), file(statement('000000123456')), {
      apartmentId: flat.id,
      iban: ibanEndingWith('654321'),
    });
    expect(out).toEqual({
      ok: false,
      text: 'L’IBAN non è quello del conto scritto nell’estratto: controllalo.',
    });
    expect(
      (await loadAll(t.store, 'account', AccountSchema)).records.filter(
        (a) => a.bankProfileId === BANK_PROFILE.id,
      ),
    ).toEqual([]);
    expect(
      (
        await importStatementFile(io(t), file(statement('000000123456')), {
          apartmentId: flat.id,
          iban: 'IT00 nonvalido',
        })
      ).text,
    ).toBe('L’IBAN non è valido: controllalo.');
  });

  it('refuses a file that is not a list of operations, and one without its period', async () => {
    const t = await openTrialFolder();
    expect(await importStatementFile(io(t), file({ v: 2 } as unknown as StatementTable))).toEqual({
      ok: false,
      text: 'Robin non riesce a leggere questo file: riprova, o scegline un altro.',
    });
    const other: StatementTable = { v: 1, sheets: [{ name: 'Foglio', rows: [[s('Altro')]] }] };
    const flat = await flatOf(t);
    expect(
      (
        await importStatementFile(io(t), file(other), {
          apartmentId: flat.id,
          iban: ibanEndingWith('123456'),
        })
      ).text,
    ).toBe('Il file non è una «Lista operazioni» della banca che Robin sa leggere.');
    const noPeriod = statement('000000123456');
    const rows = noPeriod.sheets[0]?.rows ?? [];
    rows[8] = [];
    rows[9] = [];
    expect(
      (
        await importStatementFile(io(t), file(noPeriod), {
          apartmentId: flat.id,
          iban: ibanEndingWith('123456'),
        })
      ).text,
    ).toBe('L’estratto non dice il suo periodo: Robin non può importarlo.');
  });
});

describe('reading the names of movements imported before (R492)', () => {
  it('reads them once, from Cronologia Annulla takes them back', async () => {
    const t = await openTrialFolder();
    const flat = await flatOf(t);
    const named = statement('000000123456');
    const body = named.sheets[0]?.rows.slice(-2) ?? [];
    body.forEach((r, k) => {
      r[1] = s(`Bonifico disposto da USER${String(k + 1)} PROVA`);
    });
    const out = await importStatementFile(io(t), file(named), {
      apartmentId: flat.id,
      iban: ibanEndingWith('123456'),
    });
    expect(out.ok).toBe(true);
    // As imported before R491: the movements carry no name.
    const account = (await loadAll(t.store, 'account', AccountSchema)).records.find(
      (a) => a.bankProfileId === BANK_PROFILE.id,
    );
    const imported = (await loadAll(t.store, 'transaction', BankTransactionSchema)).records.filter(
      (x) => x.accountId === account?.id && x.counterparty !== undefined,
    );
    expect(imported).toHaveLength(2);
    await commitChange(
      t.store,
      {
        profileId: t.userId,
        kind: 'test.strip',
        summary: 'x',
        changes: imported.map((x) => {
          const after = { ...x, rev: x.rev + 1 };
          delete after.counterparty;
          return { path: recordPath('transaction', x.id), before: x, after };
        }),
      },
      t.clock,
      t.newId,
    );
    expect(await namesToFill(t.store)).toBe(2);
    expect(await fillNames(io(t))).toEqual({
      ok: true,
      text: 'Robin ha letto il nome in 2 movimenti: Annulla in Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await namesToFill(t.store)).toBe(0);
    expect(await fillNames(io(t))).toEqual({ ok: true, text: 'Nessun nome da leggere.' });

    const row = (await recentOperations(t.store, 30)).find((o) =>
      o.summary.startsWith('Letto chi ha pagato'),
    );
    expect(row?.undoable).toBe(true);
    const who = { profileId: t.userId, clock: t.clock, newId: t.newId };
    expect(undoWrote(await undoAutomatic(t.store, row?.id ?? '', who))).toBe(true);
    expect(await namesToFill(t.store)).toBe(2);
  });
});

describe('the panel «Importa estratto conto» (plan 71)', () => {
  let outlet: HTMLElement;
  const button = (label: string) => {
    const b = [...outlet.querySelectorAll('button')].find((x) => x.textContent === label);
    if (b === undefined) throw new Error(`no button ${label}`);
    return b;
  };
  const error = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent;
  beforeEach(() => {
    document.body.replaceChildren((outlet = document.createElement('div')));
  });

  it('wants the file, then asks for the account only when Robin does not know it', async () => {
    const run = vi
      .fn<StatementImportActions['run']>()
      .mockResolvedValueOnce({ ok: false, needsAccount: true, text: 'Conto?' })
      .mockResolvedValueOnce({ ok: true, text: 'Estratto importato.' });
    const actions = {
      pick: vi.fn(() => Promise.resolve('/Download/Lista_Operazioni.xlsx')),
      run,
      toast: vi.fn(),
      reload: vi.fn(),
    };
    outlet.append(statementImportPanel([{ id: 'a-1', name: 'Casa' }], actions, vi.fn()));
    expect(infoText(outlet, 'Informazioni su Importa estratto conto')).toBe(
      'I movimenti del file compaiono qui sotto, da confermare. Si annulla da Cronologia.',
    );
    const account = outlet
      .querySelector<HTMLElement>('#estratto-iban')
      ?.closest<HTMLElement>('.new-section');
    expect(account?.hidden).toBe(true);
    // What the file is and why the IBAN is asked: in the «i» of each field (UI audit B 5).
    expect(outlet.querySelectorAll('.field .field-help:not([role])')).toHaveLength(0);
    expect(infoText(outlet, 'Informazioni su File')).toBe(
      'La «Lista operazioni» scaricata dalla banca, in XLSX. Periodo e conto si leggono dal file.',
    );
    expect(infoText(outlet, 'Informazioni su IBAN del conto')).toBe(
      'Lo chiede una volta sola: dalla prossima volta Robin riconosce il conto da solo.',
    );

    button('Importa').click();
    expect(run).not.toHaveBeenCalled();
    expect(error('estratto-file')).toBe('Scegli il file dell’estratto.');

    button('Scegli il file…').click();
    await vi.waitFor(() => expect(outlet.textContent).toContain('Lista_Operazioni.xlsx'));
    expect(error('estratto-file')).toBe('');
    button('Importa').click();
    await vi.waitFor(() => expect(actions.toast).toHaveBeenCalledWith('Conto?'));
    expect(run).toHaveBeenLastCalledWith('/Download/Lista_Operazioni.xlsx', undefined);
    expect(account?.hidden).toBe(false);
    expect(account?.querySelector('[role="status"]')?.textContent).toBe('Conto?');
    expect(actions.reload).not.toHaveBeenCalled();

    // Both fields are needed, then the import goes with the new account.
    button('Importa').click();
    expect(run).toHaveBeenCalledTimes(1);
    expect(error('estratto-appartamento')).toBe('Scegli l’appartamento.');
    const where = outlet.querySelector<HTMLSelectElement>('#estratto-appartamento');
    const iban = outlet.querySelector<HTMLInputElement>('#estratto-iban');
    if (where === null || iban === null) throw new Error('no fields');
    where.value = 'a-1';
    iban.value = 'IT60 X054 2811';
    button('Importa').click();
    await vi.waitFor(() => expect(actions.reload).toHaveBeenCalled());
    expect(run).toHaveBeenLastCalledWith('/Download/Lista_Operazioni.xlsx', {
      apartmentId: 'a-1',
      iban: 'IT60X0542811',
    });
  });
});
