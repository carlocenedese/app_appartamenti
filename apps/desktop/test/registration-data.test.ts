import { describe, expect, it, vi } from 'vitest';
import { ContractSchema, loadAll, readJournal, recordPath, saveContract } from '@bollette/core';
import type { Cents, YearMonth } from '@bollette/core';
import { createApartment } from '../src/apartment-new-data';
import { refusalText, registrationLines, saveRegistration } from '../src/registration-data';
import { cachedText } from '../src/folder-files-data';
import type { FileText, FileTextBackend } from '../src/file-text-tauri';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';

// Invented receipt, the code is fictitious.
const RECEIPT = [
  'Registrazione dei contratti di locazione e di affitto',
  'RICEVUTA DI AVVENUTA REGISTRAZIONE CONTRATTI DI LOCAZIONE (mod.RLI12)',
  'Codice Identificativo del contratto TXX24T123456000AA',
  "Il contratto e' stato registrato il 29/10/2026 al n. 000001-serie 3T",
  'e codice identificativo TXX24T123456000AA.',
  'Durata dal 01/10/2026 al 30/09/2027  Data di stipula 30/09/2026',
].join('\n');

const io = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
// Plan 94: the receipt is looked for in Robin's own folder of the apartment.
const R = 'Casa-reg/Contratti';
const Y = `${R}/2026-2027`;
const bytes = new Uint8Array([1]);
const period = { from: '2026-10' as YearMonth, to: '2027-09' as YearMonth };

async function setup(opts: { registered?: boolean } = {}) {
  const t = await openTrialFolder();
  await createApartment(io(t), {
    name: 'Casa reg',
    locatore: 'user1',
    rooms: [
      {
        name: 'camera 1',
        tenant: {
          who: { name: 'Persona uno' },
          from: '2026-10' as YearMonth,
          rent: 40000 as Cents,
          forfait: 0 as Cents,
        },
      },
    ],
    startMonth: 10,
    condoDifferenceTo: 'owner',
    contract: {
      type: '1+1',
      start: '2026-10' as YearMonth,
      end: '2027-09' as YearMonth,
      settlement: 'annuale',
    },
  });
  const contract = (await loadAll(t.store, 'contract', ContractSchema)).records.find(
    (c) => !c.apartmentId.startsWith('demo'),
  );
  if (contract === undefined) throw new Error('no contract');
  await t.store.makeFolder(R);
  if (opts.registered === true) {
    const data = Object.fromEntries(
      Object.entries(contract).filter(
        ([k]) => !['rent', 'takeovers', 'deleted', 'v', 'rev'].includes(k),
      ),
    );
    await saveContract(
      t.store,
      { ...data, registration: { code: 'ZZZ', date: '2026-10-01' } } as never,
      t.userId,
      t.clock,
      t.newId,
    );
  }
  const put = async (path: string) => {
    let dir = '';
    for (const part of path.split('/').slice(0, -1)) {
      dir = dir === '' ? part : `${dir}/${part}`;
      await t.store.makeFolder(dir).catch(() => undefined);
    }
    await t.store.writeNewFile(path, bytes);
  };
  return { t, contract, put };
}

/** Gives `text` to every file whose name is in `texts`; counts the reads. */
const fake = (texts: Record<string, FileText>) => {
  const read = vi.fn<FileTextBackend['read']>(async (abs) => {
    const hit = Object.entries(texts).find(([name]) => abs.endsWith(`/${name}`));
    if (hit === undefined) throw { code: 'internal' };
    return hit[1];
  });
  return { backend: { read } satisfies FileTextBackend, read };
};
const pdf: FileText = { text: RECEIPT, source: 'pdf' };

describe('registration lines (plan 77)', () => {
  it('finds a receipt three folders down, not four, reading the text layer only', async () => {
    const { t, contract, put } = await setup();
    await put(`${Y}/02.Moduli e file/Inquilini/Registrato/r1.pdf`);
    const { backend, read } = fake({ 'r1.pdf': pdf });
    expect(await registrationLines(io(t), backend, contract.apartmentId, period)).toEqual([
      {
        contractId: contract.id,
        months: 'ott 2026 – set 2027',
        found: {
          file: '02.Moduli e file/Inquilini/Registrato/r1.pdf',
          code: 'TXX24T123456000AA',
          date: '2026-10-29',
        },
      },
    ]);
    expect(read).toHaveBeenCalledWith(expect.stringMatching(/\/r1\.pdf$/), { ocr: false });
    const deep = await setup();
    await deep.put(`${Y}/a/b/c/d/r2.pdf`);
    const [line] = await registrationLines(
      io(deep.t),
      fake({ 'r2.pdf': pdf }).backend,
      deep.contract.apartmentId,
      period,
    );
    expect(line?.found).toBeUndefined();
  });

  it('does not look at a contract with a code, nor at _archivio, nor at OCR text', async () => {
    const done = await setup({ registered: true });
    await done.put(`${Y}/r3.pdf`);
    const a = fake({ 'r3.pdf': pdf });
    const [line] = await registrationLines(
      io(done.t),
      a.backend,
      done.contract.apartmentId,
      period,
    );
    expect(line?.registered).toEqual({ code: 'ZZZ', date: '2026-10-01' });
    expect(a.read).not.toHaveBeenCalled();

    const s = await setup();
    await s.put(`${Y}/r4_archivio.pdf`);
    await s.put(`${Y}/r5.pdf`);
    const b = fake({ 'r4_archivio.pdf': pdf, 'r5.pdf': { text: RECEIPT, source: 'ocr' } });
    const [other] = await registrationLines(io(s.t), b.backend, s.contract.apartmentId, period);
    expect(other?.found).toBeUndefined();
    expect(b.read).toHaveBeenCalledTimes(1);
  });

  it('skips dot-files, and a failed read is not tried again in the session', async () => {
    const { t, contract, put } = await setup();
    await put(`${Y}/.r7.pdf`);
    await put(`${Y}/._r7.pdf`);
    await put(`${Y}/bad7.pdf`);
    const { backend, read } = fake({ '.r7.pdf': pdf, '._r7.pdf': pdf });
    const [line] = await registrationLines(io(t), backend, contract.apartmentId, period);
    expect(line?.found).toBeUndefined();
    await registrationLines(io(t), backend, contract.apartmentId, period);
    expect(read.mock.calls.map(([abs]) => abs.split('/').at(-1))).toEqual(['bad7.pdf']);
  });

  it('one scan at a time for an apartment and a period', async () => {
    const { t, contract, put } = await setup();
    await put(`${Y}/r8.pdf`);
    const { backend, read } = fake({ 'r8.pdf': pdf });
    const [a, b] = await Promise.all([
      registrationLines(io(t), backend, contract.apartmentId, period),
      registrationLines(io(t), backend, contract.apartmentId, period),
    ]);
    expect(a).toEqual(b);
    expect(a[0]?.found?.file).toBe('r8.pdf');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('a text-only read does not take the plan 76 read of the same file, nor gives it', async () => {
    const { t, contract, put } = await setup();
    await put(`${Y}/r9.pdf`);
    const { backend, read } = fake({ 'r9.pdf': pdf });
    await cachedText(io(t), backend, `${Y}/r9.pdf`);
    await registrationLines(io(t), backend, contract.apartmentId, period);
    expect(read.mock.calls.map(([, options]) => options)).toEqual([undefined, { ocr: false }]);
  });

  it('a receipt of another contract (another start month) is not proposed', async () => {
    const { t, contract, put } = await setup();
    await put(`${Y}/r10.pdf`);
    const other: FileText = {
      text: RECEIPT.replace(
        'Durata dal 01/10/2026 al 30/09/2027',
        'Durata dal 01/10/2025 al 30/09/2026',
      ),
      source: 'pdf',
    };
    const [line] = await registrationLines(
      io(t),
      fake({ 'r10.pdf': other }).backend,
      contract.apartmentId,
      period,
    );
    expect(line?.found).toBeUndefined();
  });

  it('two receipts for one contract: the first by path', async () => {
    const { t, contract, put } = await setup();
    await put(`${Y}/b6.pdf`);
    await put(`${Y}/a6.pdf`);
    const lines = await registrationLines(
      io(t),
      fake({ 'a6.pdf': pdf, 'b6.pdf': pdf }).backend,
      contract.apartmentId,
      period,
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]?.found?.file).toBe('a6.pdf');
  });

  it("never reads the owners' rent folder of old data; a missing folder: no found, no throw", async () => {
    const { t, contract } = await setup();
    const OLD = 'Casa reg [user1]/04.Affitti e contratti';
    await t.store.writeNewFile(`${OLD}/2026-2027/ricevuta.pdf`, bytes);
    await t.store.writeJsonAtomic(recordPath('moduleTemplate', contract.apartmentId), {
      id: contract.apartmentId,
      v: 1,
      rev: 1,
      templates: {},
      rentFolder: OLD,
    });
    const a = fake({ 'ricevuta.pdf': pdf });
    const [line] = await registrationLines(io(t), a.backend, contract.apartmentId, period);
    expect(line?.found).toBeUndefined();
    expect(a.read).not.toHaveBeenCalled();
  });

  it('a contract outside the period is not listed', async () => {
    const { t, contract } = await setup();
    expect(
      await registrationLines(io(t), fake({}).backend, contract.apartmentId, {
        from: '2028-01' as YearMonth,
        to: '2028-02' as YearMonth,
      }),
    ).toEqual([]);
  });
});

describe('saveRegistration (plan 77)', () => {
  it('keeps every other field and the journal summary holds no code', async () => {
    const { t, contract } = await setup();
    expect(
      await saveRegistration(io(t), contract.id, {
        code: 'TXX24T123456000AA',
        date: '2026-10-29' as never,
      }),
    ).toEqual({ ok: true, text: 'Registrazione salvata.' });
    const after = (await loadAll(t.store, 'contract', ContractSchema)).records.find(
      (c) => c.id === contract.id,
    );
    expect(after).toEqual({
      ...contract,
      rev: contract.rev + 1,
      registration: { code: 'TXX24T123456000AA', date: '2026-10-29' },
    });
    expect(after?.tenancyIds?.length).toBeGreaterThan(0);
    const last = (await readJournal(t.store)).operations.at(-1);
    expect(last?.summary).toBe('Contratto salvato.');
  });

  it('never shows the wording of the command line (R387, R529)', () => {
    for (const reason of ['inconsistent-store', 'takeover-unlinked', 'swap-unlinked', 'nope']) {
      expect(refusalText(reason)).not.toMatch(/pnpm|--|eseguire/);
    }
    expect(refusalText('inconsistent-store')).toBe(
      'La cartella va controllata: per ora non si può scrivere.',
    );
    expect(refusalText('unknown-contract')).toBe('Rifiutato: contratto sconosciuto o cancellato.');
  });

  it('refuses an unknown contract in words', async () => {
    const { t } = await setup();
    expect(
      await saveRegistration(io(t), 'nope', { code: 'X', date: '2026-10-29' as never }),
    ).toEqual({ ok: false, text: expect.any(String) });
  });
});
