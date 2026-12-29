import { describe, expect, it, vi } from 'vitest';
import {
  DATA_FORMAT,
  OlderFormatError,
  TenancySchema,
  TenantFolderSchema,
  WORKSPACE_PATH,
  checkConsistency,
  loadAll,
  moduleFileOf,
  saveTenantFolder,
} from '@bollette/core';
import { MODULE_TITLES } from '@bollette/core';
import type { Cents, ISODate, ModuleKind, YearMonth } from '@bollette/core';
import { createApartment } from '../src/apartment-new-data';
import {
  dismissFile,
  formLines,
  fileReadable,
  lookAtFolder,
  readSuggestions,
  renameFile,
  suggestionsFor,
  unknownFiles,
} from '../src/folder-files-data';
import type { FormLine, Suggestion } from '../src/folder-files-data';
import type { FileText, FileTextBackend } from '../src/file-text-tauri';
import { readJournal } from '@bollette/core';
import { undoAutomatic, undoWrote } from '../src/notifications';
import {
  ensureTenantFolder,
  markSigned,
  stayFilesToFix,
  stayFolder,
  unsignedStays,
} from '../src/tenant-folder-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';

const io = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
// Plan 94: in Robin's own folder of the apartment.
const R = 'Casa-file/Contratti';
const P = `${R}/2026-2027/Inquilini/Persona uno`;
const bytes = new Uint8Array([1]);

/** `legacy`: a folder record made before plan 76, without `known`; `before`: files already there. */
async function setup(opts: { legacy?: boolean; before?: string[] } = {}) {
  const t = await openTrialFolder();
  await createApartment(io(t), {
    name: 'Casa file',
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
  const stay = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
    (s) => s.room === 'camera 1' && !s.apartmentId.startsWith('demo'),
  );
  if (stay === undefined) throw new Error('no stay');
  if (opts.before !== undefined) await t.store.makeFolder(P);
  for (const name of opts.before ?? []) await t.store.writeNewFile(`${P}/${name}`, bytes);
  if (opts.legacy === true) {
    await t.store.makeFolder(P);
    await saveTenantFolder(t.store, { tenancyId: stay.id, path: P }, t.userId, t.clock, t.newId);
  } else await ensureTenantFolder(io(t), stay.id);
  const put = (name: string) => t.store.writeNewFile(`${P}/${name}`, bytes);
  return { t, stay, put };
}
const record = async (t: TrialFolder) =>
  (await loadAll(t.store, 'tenantFolder', TenantFolderSchema)).records[0];

describe('a folder of an older data format: nothing on the disk changes before the refusal (review)', () => {
  const older = async (t: TrialFolder): Promise<void> => {
    const workspace = (await t.store.readJson(WORKSPACE_PATH)) as Record<string, unknown>;
    await t.store.writeJsonAtomic(WORKSPACE_PATH, { ...workspace, schemaVersion: DATA_FORMAT - 1 });
  };

  it('«Rinomina» moves no file', async () => {
    const { t, stay, put } = await setup();
    await put('scan-f6.pdf');
    await older(t);
    await expect(renameFile(io(t), stay.id, 'scan-f6.pdf', 'nuovo.pdf')).rejects.toBeInstanceOf(
      OlderFormatError,
    );
    expect(await t.store.list(P)).toEqual(['scan-f6.pdf']);
  });

  it('«Crea la cartella» makes no folder', async () => {
    const { t, stay } = await setup({ legacy: true });
    // The folder remembered is not on the disk any more: the button would make it again.
    const OTHER = `${R}/2026-2027/Inquilini/Persona due`;
    await saveTenantFolder(
      t.store,
      { tenancyId: stay.id, path: OTHER },
      t.userId,
      t.clock,
      t.newId,
    );
    await older(t);
    await expect(ensureTenantFolder(io(t), stay.id)).rejects.toBeInstanceOf(OlderFormatError);
    // Not on the disk: making it now is a first time.
    expect(await t.store.makeFolder(OTHER)).toBe('made');
  });
});

describe('the files of a folder (plan 76)', () => {
  const folderOps = async (t: TrialFolder) =>
    (await readJournal(t.store)).operations.filter((o) => o.kind === 'tenant.folder');

  it('remembers the files already there when it makes the folder, then flags a new one', async () => {
    const { t, stay, put } = await setup({ before: ['vecchio.pdf'] });
    // One operation: the folder and what was in it (I3).
    expect(await folderOps(t)).toHaveLength(1);
    expect((await record(t))?.known).toEqual(['vecchio.pdf']);
    expect(await lookAtFolder(io(t), stay.id)).toEqual([]);
    await put('scan0012.pdf');
    await put('foto.jpg');
    await put('20261001_Persona uno__restituzione.docx');
    expect(await lookAtFolder(io(t), stay.id)).toEqual(['scan0012.pdf']);
    // Looking writes nothing.
    expect(await folderOps(t)).toHaveLength(1);
  });

  it('a new empty folder remembers no file: the first one in is flagged', async () => {
    const { t, stay, put } = await setup();
    expect((await record(t))?.known).toEqual([]);
    await put('scan0013.pdf');
    expect(await lookAtFolder(io(t), stay.id)).toEqual(['scan0013.pdf']);
  });

  it('looking at the page does not hold back «Annulla» of «Crea la cartella» (I3)', async () => {
    const { t, stay, put } = await setup();
    await put('scan0014.pdf');
    await lookAtFolder(io(t), stay.id);
    const [made] = await folderOps(t);
    const result = await undoAutomatic(t.store, made?.id ?? '', io(t));
    expect(undoWrote(result)).toBe(true);
    expect(await record(t)).toBeUndefined();
  });

  it('a folder from before plan 76 flags every file out of schema; writes remember only their own (I3 override)', async () => {
    const { t, stay, put } = await setup({ legacy: true, before: ['vecchio.pdf'] });
    await put('scan0015.pdf');
    await put('20261001_Persona uno__restituzione.docx');
    expect(await lookAtFolder(io(t), stay.id)).toEqual(['scan0015.pdf', 'vecchio.pdf']);
    expect(await stayFilesToFix(t.store, '2026-11' as YearMonth)).toEqual([
      { stay: expect.objectContaining({ id: stay.id }), count: 2 },
    ]);
    // Looking writes nothing; a tick does not silence the files.
    expect(await folderOps(t)).toHaveLength(1);
    await markSigned(io(t), stay.id, 'restituzione', '2026-11-20' as ISODate);
    expect((await record(t))?.known).toBeUndefined();
    expect(await lookAtFolder(io(t), stay.id)).toEqual(['scan0015.pdf', 'vecchio.pdf']);
    // «Non è un modulo» remembers that one name only.
    expect(await dismissFile(io(t), stay.id, 'vecchio.pdf')).toEqual({ ok: true });
    expect((await record(t))?.known).toEqual(['vecchio.pdf']);
    expect(await lookAtFolder(io(t), stay.id)).toEqual(['scan0015.pdf']);
  });

  it('a rename on a folder from before plan 76 writes only its rename (I3 override)', async () => {
    const { t, stay } = await setup({ legacy: true, before: ['vecchio.pdf', 'scan0018.pdf'] });
    const target = '20261001_Persona uno__restituzione_firmato.pdf';
    expect((await renameFile(io(t), stay.id, 'scan0018.pdf', target)).outcome).toBe('renamed');
    expect((await record(t))?.renamed).toEqual([{ from: 'scan0018.pdf', to: target }]);
    expect((await record(t))?.known).toBeUndefined();
    expect(await lookAtFolder(io(t), stay.id)).toEqual(['vecchio.pdf']);
  });

  it('never remembers an empty list for a folder that is not on the disk (M1)', async () => {
    const { t, stay } = await setup({ legacy: true });
    const gone = `${R}/2026-2027/Inquilini/Altrove`;
    await saveTenantFolder(t.store, { tenancyId: stay.id, path: gone }, t.userId, t.clock, t.newId);
    await markSigned(io(t), stay.id, 'restituzione', '2026-11-20' as ISODate);
    expect((await record(t))?.signed).toEqual({ restituzione: '2026-11-20' });
    expect((await record(t))?.known).toBeUndefined();
  });

  it('two writes at once on one stay both land, and the record does not diverge (M1)', async () => {
    const { t, stay, put } = await setup();
    await put('scan-m1.pdf');
    await put('scan-m2.pdf');
    await Promise.all([
      dismissFile(io(t), stay.id, 'scan-m1.pdf'),
      dismissFile(io(t), stay.id, 'scan-m2.pdf'),
      markSigned(io(t), stay.id, 'restituzione', '2026-11-20' as ISODate),
      markSigned(io(t), stay.id, 'promessa', '2026-11-21' as ISODate),
    ]);
    expect((await record(t))?.known).toEqual(['scan-m1.pdf', 'scan-m2.pdf']);
    expect((await record(t))?.signed).toEqual({
      restituzione: '2026-11-20',
      promessa: '2026-11-21',
    });
    expect(await checkConsistency(t.store)).toEqual([]);
  });

  it('a folder that cannot be read: unknown forms on the page, no warning elsewhere (I6)', async () => {
    const { t, stay, put } = await setup();
    await put('20261001_Persona uno__restituzione.docx');
    await put('scan-u1.pdf');
    expect((await unsignedStays(t.store, '2026-11' as YearMonth)).length).toBe(1);
    const broken = Object.assign(Object.create(t.store) as typeof t.store, {
      list: (dir: string) => (dir === P ? Promise.reject(new Error('offline')) : t.store.list(dir)),
    });
    expect(await stayFolder(broken, stay.apartmentId, stay.tenantId)).toMatchObject({
      forms: [],
      unreachable: true,
    });
    expect(await unsignedStays(broken, '2026-11' as YearMonth)).toEqual([]);
    expect(await stayFilesToFix(broken, '2026-11' as YearMonth)).toEqual([]);
    // Not on the disk (Dropbox not there): the same.
    const missing = Object.assign(Object.create(t.store) as typeof t.store, {
      listFolders: (dir: string) =>
        dir === `${R}/2026-2027/Inquilini` ? Promise.resolve([]) : t.store.listFolders(dir),
    });
    expect(await stayFolder(missing, stay.apartmentId, stay.tenantId)).toMatchObject({
      unreachable: true,
    });
    expect(
      (await stayFolder(t.store, stay.apartmentId, stay.tenantId))?.unreachable,
    ).toBeUndefined();
  });

  it('leaves out hidden files, Word locks and names signed by name', () => {
    const record = { known: [] } as never;
    expect(
      unknownFiles(['.x.pdf', '~$a.docx', 'Caparra firmato.pdf', 'b.DOCX', 'c.doc'], record),
    ).toEqual(['b.DOCX', 'c.doc']);
    // No `known` (a folder from before plan 76): every file out of schema.
    expect(unknownFiles(['b.pdf'], {} as never)).toEqual(['b.pdf']);
  });

  it('never flags or reads a name ending in _archivio (plan 77)', () => {
    const record = { known: [] } as never;
    expect(unknownFiles(['Ricevuta proroga_archivio.pdf', 'scan.pdf'], record)).toEqual([
      'scan.pdf',
    ]);
    // `…_firmato_archivio.pdf` is not the signed copy
    const names = [
      '20260926_Persona uno__cauzione_conferma.docx',
      '20260926_Persona uno__cauzione_conferma_firmato_archivio.pdf',
    ];
    expect(formLines(names, record)[0]?.signedFile).toBeUndefined();
    expect(
      formLines(['x_firmato_archivio.pdf', ...names.slice(0, 1)], record)[0]?.signedFile,
    ).toBeUndefined();
  });

  it('keeps a legacy signed name for the deposit only, and asks for the others', async () => {
    const { t, stay, put } = await setup();
    await put('20261001_Persona uno__cauzione_conferma.docx');
    await put('20261001_Persona uno__restituzione.docx');
    await put('MOD restituzione_firmato.pdf');
    const found = await stayFolder(t.store, stay.apartmentId, stay.tenantId);
    expect(found?.forms.map((f) => [f.kind, f.signedFile])).toEqual([
      ['conferma-cauzione', 'MOD restituzione_firmato.pdf'],
      ['restituzione', undefined],
    ]);
    expect((await unsignedStays(t.store, '2026-11' as YearMonth)).map((s) => s.id)).toEqual([
      stay.id,
    ]);
    await markSigned(io(t), stay.id, 'restituzione', '2026-11-20' as ISODate);
    expect(await unsignedStays(t.store, '2026-11' as YearMonth)).toEqual([]);
  });

  it('matches a signed copy to its own kind and prefers the .docx of the same form', async () => {
    const { t, stay, put } = await setup();
    await put('20261001_Persona uno__restituzione.docx');
    await put('20261001_Persona uno__restituzione.pdf');
    await put('20261105_Persona uno__restituzione_firmato.pdf');
    const kind: ModuleKind = 'restituzione';
    const line = (await stayFolder(t.store, stay.apartmentId, stay.tenantId))?.forms[0];
    expect(line).toMatchObject({
      kind,
      file: '20261001_Persona uno__restituzione.docx',
      signedFile: '20261105_Persona uno__restituzione_firmato.pdf',
    });
  });

  it('unticks a «Firmato ricevuto» set before plan 76 (legacy signedOn)', async () => {
    const { t, stay, put } = await setup();
    await put('20261001_Persona uno__cauzione_conferma.docx');
    const { saveTenantFolder } = await import('@bollette/core');
    await saveTenantFolder(
      t.store,
      { tenancyId: stay.id, signedOn: '2026-10-05' as ISODate },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(await unsignedStays(t.store, '2026-11' as YearMonth)).toEqual([]);
    await markSigned(io(t), stay.id, 'conferma-cauzione', null);
    expect(
      (await stayFolder(t.store, stay.apartmentId, stay.tenantId))?.forms[0]?.signedOn,
    ).toBeUndefined();
    expect((await unsignedStays(t.store, '2026-11' as YearMonth)).map((s) => s.id)).toEqual([
      stay.id,
    ]);
  });
});

/** Invented text: `n` distinct words of 6 letters, from `seed`. */
const textOf = (seed: string, n: number) =>
  Array.from(
    { length: n },
    (_, i) => `${seed}${String.fromCharCode(97 + (i % 26))}${Math.floor(i / 26)}x`,
  ).join(' ');
const line = (kind: ModuleKind, file: string, on = '2026-10-01'): FormLine => ({
  kind,
  file,
  on: on as ISODate,
  needsSignature: true,
});
const nameOf = (s: Suggestion): string => ('name' in s ? s.name : '');
const pdfText = (text: string, source: FileText['source'] = 'pdf'): FileText => ({ text, source });

describe("plan 94: a folder of old data in the owners' folders", () => {
  it('is never listed, counted or read again', async () => {
    const { t, stay } = await setup();
    const OLD = 'Casa file [user1]/04.Affitti e contratti/2026-2027/Inquilini/Persona uno';
    await t.store.writeNewFile(`${OLD}/scan0099.pdf`, bytes);
    await saveTenantFolder(t.store, { tenancyId: stay.id, path: OLD }, t.userId, t.clock, t.newId);
    const list = vi.spyOn(t.store, 'list');
    expect(await lookAtFolder(io(t), stay.id)).toEqual([]);
    expect(await stayFilesToFix(t.store, '2026-11' as YearMonth)).toEqual([]);
    expect(await unsignedStays(t.store, '2026-11' as YearMonth)).toEqual([]);
    expect(list.mock.calls.some(([dir]) => dir.startsWith('Casa file [user1]'))).toBe(false);
  });

  it('refuses «Annulla» of a rename made there before plan 94, leaving the file', async () => {
    const { t, stay } = await setup();
    const OLD = 'Casa file [user1]/04.Affitti e contratti/2026-2027/Inquilini/Persona uno';
    await t.store.writeNewFile(`${OLD}/nuovo.pdf`, bytes);
    await saveTenantFolder(t.store, { tenancyId: stay.id, path: OLD }, t.userId, t.clock, t.newId);
    const renamed = await saveTenantFolder(
      t.store,
      { tenancyId: stay.id, renamed: { from: 'scan.pdf', to: 'nuovo.pdf' } },
      t.userId,
      t.clock,
      t.newId,
    );
    if (renamed.status !== 'saved') throw new Error(renamed.status);
    expect(await undoAutomatic(t.store, renamed.operationId, io(t))).toBe('refused-file-owners');
    expect(await t.store.list(OLD)).toEqual(['nuovo.pdf']);
  });
});

describe('suggestions (plan 76)', () => {
  const forms = [
    line('promessa', '20261001_Persona uno__promessa.docx'),
    line('restituzione', '20261001_Persona uno__restituzione.docx'),
  ];
  const A = textOf('alfa', 40);
  const B = textOf('beta', 40);
  const texts = new Map<ModuleKind, string>([
    ['promessa', A],
    ['restituzione', B],
  ]);

  it('offers the receipt choice first, only for a text layer (plan 77)', () => {
    const RECEIPT = [
      'RICEVUTA DI AVVENUTA REGISTRAZIONE CONTRATTI DI LOCAZIONE (mod.RLI12)',
      'Codice Identificativo del contratto TXX24T123456000AA',
      "Il contratto e' stato registrato il 29/10/2026 al n. 000001-serie 3T",
      'Durata dal 01/10/2026 al 30/09/2027  Data di stipula 30/09/2026',
    ].join('\n');
    const receipt = { label: 'È la ricevuta di registrazione', dismiss: true };
    expect(suggestionsFor({ name: 'r.pdf', text: pdfText(RECEIPT) }, forms, texts)[0]).toEqual(
      receipt,
    );
    expect(suggestionsFor({ name: 'r.pdf', text: pdfText(RECEIPT, 'ocr') }, forms, texts)).toEqual(
      [],
    );
    const withForm = suggestionsFor(
      { name: 'r.pdf', text: pdfText(`${RECEIPT} ${A}`) },
      forms,
      texts,
    );
    expect(withForm[0]).toEqual(receipt);
  });

  it('orders by score, unsigned first for a full text, signed first for OCR or a shorter file', () => {
    // 30 of the 40 words of B: a score of 0.75, with fewer words than the form.
    const mixed = B.split(' ').slice(0, 30).join(' ');
    const long = `${B} ${A.split(' ').slice(0, 30).join(' ')} ${textOf('yyy', 5)}`;
    const names = (file: FileText) =>
      suggestionsFor({ name: 'scan.pdf', text: file }, forms, texts).map((s) =>
        'name' in s ? s.name : '',
      );
    expect(names(pdfText(long))).toEqual([
      '20261001_Persona uno__restituzione.pdf',
      '20261001_Persona uno__restituzione_firmato.pdf',
      '20261001_Persona uno__promessa.pdf',
      '20261001_Persona uno__promessa_firmato.pdf',
    ]);
    expect(names(pdfText(long, 'ocr'))[0]).toBe('20261001_Persona uno__restituzione_firmato.pdf');
    // fewer words than the form: signed first
    expect(names(pdfText(mixed))).toEqual([
      '20261001_Persona uno__restituzione_firmato.pdf',
      '20261001_Persona uno__restituzione.pdf',
    ]);
    expect(suggestionsFor({ name: 'scan.pdf', text: pdfText(mixed) }, forms, texts)[0]?.label).toBe(
      'È «Restituzione cauzione e consegna chiavi» firmato',
    );
    expect(
      suggestionsFor({ name: 'x.pdf', text: pdfText(textOf('qqq', 50)) }, forms, texts),
    ).toEqual([]);
  });

  it('without text, tries the day in the name', () => {
    const later = [
      ...forms,
      line('impegno-canone', '20261105_Persona uno__impegno_canone.docx', '2026-11-05'),
    ];
    expect(
      suggestionsFor({ name: 'scan 05-11-2026.pdf' }, later, new Map()).map((s) => nameOf(s)),
    ).toEqual([
      '20261105_Persona uno__impegno_canone.pdf',
      '20261105_Persona uno__impegno_canone_firmato.pdf',
    ]);
    expect(suggestionsFor({ name: '20261001.pdf' }, later, new Map())).toHaveLength(4);
    expect(suggestionsFor({ name: 'scan.pdf' }, later, new Map())).toEqual([]);
  });

  it('avoids a taken name', () => {
    const [first] = suggestionsFor(
      { name: 'scan.pdf', text: pdfText(`${B} ${textOf('ccc', 80)}`) },
      forms,
      texts,
      new Set(['20261001_Persona uno__restituzione.pdf']),
    );
    expect(first === undefined ? undefined : nameOf(first)).toBe(
      '20261001_Persona uno__restituzione (2).pdf',
    );
    expect(moduleFileOf(first === undefined ? '' : nameOf(first))).toMatchObject({
      kind: 'restituzione',
      signed: false,
    });
  });

  it('keeps the type of a Word file and offers it no signed name (I1)', () => {
    const got = suggestionsFor(
      { name: 'Copia modulo.docx', text: { text: B, source: 'docx' } },
      forms,
      texts,
    );
    expect(got.map((s) => nameOf(s))).toEqual(['20261001_Persona uno__restituzione.docx']);
    expect(suggestionsFor({ name: 'vecchio 01-10-2026.doc' }, forms, new Map())).toEqual([]);
  });

  it('offers only names Robin recognises, with the kind and signed state they say (I2)', () => {
    const cases: {
      file: { name: string; text?: FileText };
      forms: FormLine[];
      taken?: string[];
    }[] = [
      { file: { name: 'scan.pdf', text: pdfText(B) }, forms },
      { file: { name: 'scan.PDF', text: pdfText(B, 'ocr') }, forms },
      { file: { name: 'copia.docx', text: { text: B, source: 'docx' } }, forms },
      {
        file: { name: 'scan.pdf', text: pdfText(B) },
        forms,
        taken: [
          '20261001_Persona uno__restituzione.pdf',
          '20261001_Persona uno__restituzione_firmato.pdf',
          '20261001_Persona uno__restituzione_firmato (2).pdf',
        ],
      },
      // An old-style form name (plan 73), a copy made by freeName, the day in the name.
      {
        file: { name: 'scan 16-11-2026.pdf' },
        forms: [line('subentro', '2026-11-16_subentro.docx', '2026-11-16')],
      },
      {
        file: { name: 'scan.pdf', text: pdfText(B) },
        forms: [line('restituzione', '20261001_Persona uno__restituzione (2).docx')],
        taken: ['20261001_Persona uno__restituzione.pdf'],
      },
      { file: { name: 'scan 01-10-2026.pdf' }, forms },
    ];
    for (const c of cases) {
      const got = suggestionsFor(c.file, c.forms, texts, new Set(c.taken ?? []));
      expect(got.length).toBeGreaterThan(0);
      for (const s of got) {
        const kind = c.forms.find((f) => s.label.includes(MODULE_TITLES[f.kind]))?.kind;
        expect(moduleFileOf(nameOf(s)), nameOf(s)).toMatchObject({
          kind,
          signed: s.label.endsWith('firmato'),
        });
        expect(c.taken ?? []).not.toContain(nameOf(s));
      }
    }
    expect(
      suggestionsFor(
        { name: 'scan 16-11-2026.pdf' },
        [line('subentro', '2026-11-16_subentro.docx', '2026-11-16')],
        new Map(),
      ).map((s) => nameOf(s)),
    ).toEqual(['20261116__subentro.pdf', '20261116__subentro_firmato.pdf']);
  });
});

describe('rename, dismiss and undo (plan 76)', () => {
  const form = '20261001_Persona uno__restituzione.docx';
  const fakeBackend = (texts: Record<string, FileText>): FileTextBackend => ({
    read: async (abs) => {
      const hit = texts[abs.split('/').at(-1) ?? ''];
      if (hit === undefined) throw { code: 'internal' };
      return hit;
    },
  });

  it('reads the file and the .docx forms, then offers the names', async () => {
    const { t, stay, put } = await setup();
    await put(form);
    await put('scan-a1.pdf');
    const body = textOf('delta', 40);
    const suggestions = await readSuggestions(
      io(t),
      fakeBackend({
        [form]: { text: body, source: 'docx' },
        'scan-a1.pdf': { text: `${body} ${textOf('eps', 3)}`, source: 'pdf' },
      }),
      stay.id,
      'scan-a1.pdf',
    );
    expect(suggestions.map((s) => nameOf(s))).toEqual([
      '20261001_Persona uno__restituzione.pdf',
      '20261001_Persona uno__restituzione_firmato.pdf',
    ]);
    await put('scan-b2.pdf');
    expect(await readSuggestions(io(t), fakeBackend({}), stay.id, 'scan-b2.pdf')).toEqual([]);
  });

  it('compares a scan with a form kept as an unsigned PDF too (prova app)', async () => {
    const { t, stay, put } = await setup();
    const pdfForm = '20260926_Persona uno__cauzione_conferma.pdf';
    await put(pdfForm);
    await put('scan-c1.pdf');
    const body = textOf('gamma', 40);
    const suggestions = await readSuggestions(
      io(t),
      fakeBackend({
        [pdfForm]: { text: body, source: 'pdf' },
        'scan-c1.pdf': { text: body, source: 'ocr' },
      }),
      stay.id,
      'scan-c1.pdf',
    );
    expect(suggestions).toEqual([
      {
        label: 'È «Cauzione o conferma» firmato',
        name: '20260926_Persona uno__cauzione_conferma_firmato.pdf',
      },
      {
        label: 'È «Cauzione o conferma» (da firmare)',
        name: '20260926_Persona uno__cauzione_conferma (2).pdf',
      },
    ]);
  });

  it('tells a failed read from a read with no match', async () => {
    const { t, stay, put } = await setup();
    await put('scan-r1.pdf');
    await put('scan-r2.pdf');
    await put('vecchio-r3.doc');
    const backend = fakeBackend({ 'scan-r1.pdf': { text: 'alfa', source: 'pdf' } });
    expect(await fileReadable(io(t), backend, stay.id, 'scan-r1.pdf')).toBe(true);
    expect(await fileReadable(io(t), backend, stay.id, 'scan-r2.pdf')).toBe(false);
    expect(await fileReadable(io(t), backend, stay.id, 'vecchio-r3.doc')).toBe(false);
  });

  it('does not keep a failed read, and forgets the text of a renamed path', async () => {
    const { t, stay, put } = await setup();
    // Its own form name: the cache lives across tests.
    const form = '20261002_Persona uno__restituzione.docx';
    await put(form);
    await put('scan-c3.pdf');
    const body = textOf('omega', 40);
    let up = false;
    const flaky: FileTextBackend = {
      read: async (abs) => {
        const name = abs.split('/').at(-1) ?? '';
        if (name === form) return { text: body, source: 'docx' };
        if (!up) throw { code: 'internal' };
        return { text: body, source: 'pdf' };
      },
    };
    expect(await readSuggestions(io(t), flaky, stay.id, 'scan-c3.pdf')).toEqual([]);
    up = true;
    expect(await readSuggestions(io(t), flaky, stay.id, 'scan-c3.pdf')).toHaveLength(2);
    // The name is taken by another file after a rename: its old text is not served.
    await renameFile(io(t), stay.id, 'scan-c3.pdf', 'scan-d4.pdf');
    await put('scan-c3.pdf');
    const other: FileTextBackend = {
      read: async (abs) =>
        abs.endsWith(form)
          ? { text: body, source: 'docx' }
          : { text: textOf('sigma', 50), source: 'pdf' },
    };
    expect(await readSuggestions(io(t), other, stay.id, 'scan-c3.pdf')).toEqual([]);
  });

  it('refuses a new name with a separator, .. or a character Windows forbids', async () => {
    const { t, stay, put } = await setup();
    await put('scan-e5.pdf');
    for (const bad of ['a/b.pdf', 'a\\b.pdf', '..', 'a:b.pdf', 'a?.pdf', '']) {
      expect((await renameFile(io(t), stay.id, 'scan-e5.pdf', bad)).outcome).toBe('failed');
    }
    expect(await t.store.list(P)).toContain('scan-e5.pdf');
  });

  it('renames: ok, missing, name taken; and dismisses', async () => {
    const { t, stay, put } = await setup();
    await lookAtFolder(io(t), stay.id);
    await put('scan1.pdf');
    await put('scan2.pdf');
    const target = '20261001_Persona uno__restituzione_firmato.pdf';
    expect(await renameFile(io(t), stay.id, 'scan1.pdf', target)).toEqual({
      outcome: 'renamed',
      text: 'File rinominato.',
    });
    expect((await record(t))?.renamed).toEqual([{ from: 'scan1.pdf', to: target }]);
    expect(await t.store.list(P)).toContain(target);
    expect(await renameFile(io(t), stay.id, 'scan2.pdf', target)).toEqual({
      outcome: 'taken',
      text: 'C’è già un file con questo nome.',
    });
    expect(await renameFile(io(t), stay.id, 'nessuno.pdf', 'altro.pdf')).toEqual({
      outcome: 'missing',
      text: 'Il file non c’è più.',
    });
    expect((await record(t))?.renamed).toHaveLength(1);
    expect(await dismissFile(io(t), stay.id, 'scan2.pdf')).toEqual({ ok: true });
    expect((await record(t))?.known).toContain('scan2.pdf');
    expect(await lookAtFolder(io(t), stay.id)).toEqual([]);
  });

  async function renamed() {
    const s = await setup();
    await lookAtFolder(io(s.t), s.stay.id);
    await s.put('scan1.pdf');
    const target = '20261001_Persona uno__restituzione_firmato.pdf';
    await renameFile(io(s.t), s.stay.id, 'scan1.pdf', target);
    const op = (await readJournal(s.t.store)).operations
      .filter((o) => o.kind === 'tenant.folder')
      .at(-1);
    return { ...s, target, opId: op?.id ?? '' };
  }

  it('undoes a rename: the file and the record go back', async () => {
    const { t, opId, target } = await renamed();
    expect(await undoAutomatic(t.store, opId, io(t))).toBe('undone-file');
    const names = await t.store.list(P);
    expect(names).toContain('scan1.pdf');
    expect(names).not.toContain(target);
    expect((await record(t))?.renamed ?? []).toEqual([]);
  });

  it('refuses when the old name is taken or the file is gone, and writes nothing', async () => {
    const taken = await renamed();
    await taken.put('scan1.pdf');
    expect(await undoAutomatic(taken.t.store, taken.opId, io(taken.t))).toBe('refused-file');
    expect((await record(taken.t))?.renamed).toHaveLength(1);
    const gone = await renamed();
    await gone.t.store.moveFile(`${P}/${gone.target}`, `${P}/altro.pdf`);
    expect(await undoAutomatic(gone.t.store, gone.opId, io(gone.t))).toBe('refused-file');
    expect((await record(gone.t))?.renamed).toHaveLength(1);
  });

  it('a later write on the folder refuses the undo before the file moves (I4)', async () => {
    const { t, stay, put, opId, target } = await renamed();
    await put('scan9.pdf');
    await dismissFile(io(t), stay.id, 'scan9.pdf');
    const move = vi.spyOn(t.store, 'moveFile');
    expect(await undoAutomatic(t.store, opId, io(t))).toBe('refused-record');
    expect(move).not.toHaveBeenCalled();
    expect(await t.store.list(P)).toContain(target);
    expect((await record(t))?.renamed).toHaveLength(1);
  });

  it('an empty file left by a failed undo is said (I4, I5)', async () => {
    const { t, opId } = await renamed();
    vi.spyOn(t.store, 'moveFile').mockResolvedValue('reserved-left');
    expect(await undoAutomatic(t.store, opId, io(t))).toBe('refused-file-empty');
    expect((await record(t))?.renamed).toHaveLength(1);
  });

  it('a rename that leaves an empty file under the new name fails and says so (I5)', async () => {
    const { t, stay, put } = await setup();
    await put('scan-f1.pdf');
    const target = '20261001_Persona uno__restituzione_firmato.pdf';
    vi.spyOn(t.store, 'moveFile').mockResolvedValue('reserved-left');
    const out = await renameFile(io(t), stay.id, 'scan-f1.pdf', target);
    expect(out.outcome).toBe('empty-left');
    expect(out.text).toContain(`È rimasto un file vuoto con il nome nuovo, «${target}»`);
    expect(out.text).toContain('toglilo tu');
    expect((await record(t))?.renamed).toBeUndefined();
  });
});
