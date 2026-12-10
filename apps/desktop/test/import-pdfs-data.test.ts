import { describe, expect, it } from 'vitest';
import { WORKSPACE_PATH, hashBytes, readJournal } from '@bollette/core';
import { dismissDoc, loadReviewDocs } from '../src/review-data';
import {
  apartmentsWithoutBills,
  importMessage,
  importPdfs,
  importTemplates,
  parsePicked,
  templatesMessage,
} from '../src/import-pdfs-data';
import { readInbox } from '../src/inbox';
import { moduleTemplates } from '../src/modules-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';
import { MemoryFs } from './helpers/memory-fs';

const pdf = (name: string, text: string) => ({ name, bytes: new TextEncoder().encode(text) });
const apartment = { name: 'Esempio' };
const INBOX = 'Esempio/Da_smistare';

/** Every file of the trial folder, path and bytes, to tell what an import wrote. */
function snapshot(t: TrialFolder): Map<string, Uint8Array> {
  return new Map((t.store as unknown as { fs: MemoryFs }).fs.files);
}

describe('importPdfs (plan 94)', () => {
  it('copies the PDFs into Da_smistare and writes nothing else: no path, setting or journal', async () => {
    const t = await openTrialFolder();
    const journal = (await readJournal(t.store)).operations.length;
    const before = snapshot(t);
    const report = await importPdfs(t.store, apartment, [
      pdf('luce.pdf', '%PDF-1.7 luce'),
      pdf('Gas: novembre?', '%PDF-1.7 gas'),
    ]);
    expect(report).toEqual({ copied: 2, duplicate: 0, archived: 0, failed: 0 });
    const after = snapshot(t);
    const added = [...after.keys()].filter((k) => !before.has(k));
    expect(added.sort()).toEqual([
      `/Cartella di prova/${INBOX}/Gas_ novembre_.pdf`,
      `/Cartella di prova/${INBOX}/luce.pdf`,
    ]);
    // Nothing else changed: the folder picked is nowhere in the data.
    for (const [path, bytes] of before) expect(after.get(path)).toBe(bytes);
    expect((await readJournal(t.store)).operations).toHaveLength(journal);
  });

  it('skips the same bytes, by any name, and a PDF of a bill already registered', async () => {
    const t = await openTrialFolder();
    await importPdfs(t.store, apartment, [pdf('luce.pdf', '%PDF-1.7 luce')]);
    expect(
      await importPdfs(t.store, apartment, [
        pdf('altro nome.pdf', '%PDF-1.7 luce'),
        pdf('luce.pdf', '%PDF-1.7 luce di dicembre'),
      ]),
    ).toEqual({ copied: 1, duplicate: 1, archived: 0, failed: 0 });
    // The new one beside the old, never over it.
    expect(await t.store.list(INBOX)).toContain('luce (2).pdf');
    // The trial's invented bill, registered and filed by the reading: its bytes are not copied.
    const flat = 'Via-dei-Tigli-4/Da_smistare';
    const [name] = (await t.store.list(flat)).filter((n) => n.includes('_Luce_'));
    const fs = (t.store as unknown as { fs: MemoryFs }).fs;
    const bytes = fs.files.get(`/Cartella di prova/${flat}/${name ?? ''}`) ?? new Uint8Array();
    await readInbox({
      store: t.store,
      readPdf: t.readPdf,
      profileId: t.userId,
      clock: t.clock,
      newId: t.newId,
    });
    expect(
      await importPdfs(t.store, { name: 'Via dei Tigli 4' }, [{ name: 'copia.pdf', bytes }]),
    ).toMatchObject({ copied: 0, duplicate: 1 });
  });

  it('copies nothing while the folder is to check or has data of a newer Robin', async () => {
    const t = await openTrialFolder();
    const one = [pdf('luce.pdf', '%PDF-1.7 luce')];
    // A conflict copy of a record: nothing is written until a person has looked at it.
    const [user] = await t.store.list('_app/dati/user');
    if (user === undefined) throw new Error('no user');
    const copy = await t.store.readJson(`_app/dati/user/${user}`);
    await t.store.writeJsonAtomic(
      `_app/dati/user/${user.replace('.json', '')} (conflicted copy 2026-12-10).json`,
      copy,
    );
    expect(await importPdfs(t.store, apartment, one)).toEqual({
      copied: 0,
      duplicate: 0,
      archived: 0,
      failed: 0,
      refused: 'La cartella va controllata: per ora non si può scrivere.',
    });
    const fresh = await openTrialFolder();
    const meta = (await fresh.store.readJson(WORKSPACE_PATH)) as Record<string, unknown>;
    await fresh.store.writeJsonAtomic(WORKSPACE_PATH, { ...meta, schemaVersion: 999 });
    const newer = await importPdfs(fresh.store, apartment, one);
    expect(newer.refused).toBe(
      'Alcuni dati sono di una versione più nuova di Robin: aggiorna Robin.',
    );
    expect(importMessage(newer)).toBe(newer.refused);
    expect(await fresh.store.list(INBOX).catch(() => [])).not.toContain('luce.pdf');
  });

  it('does not copy the PDF of a document set aside («Non è una bolletta»)', async () => {
    const t = await openTrialFolder();
    const read = {
      store: t.store,
      readPdf: t.readPdf,
      profileId: t.userId,
      clock: t.clock,
      newId: t.newId,
    };
    await readInbox(read);
    const [doc] = await loadReviewDocs(read);
    if (doc?.bytes === undefined) throw new Error('no doc');
    expect(await dismissDoc(read, doc)).toBe(true);
    // Gone from Da_smistare: only its state tells Robin knows it.
    const path = doc.path ?? '';
    const files = (t.store as unknown as { fs: MemoryFs }).fs.files;
    const key = [...files.keys()].find((k) => k.endsWith(`/${path}`));
    expect(key === undefined || files.delete(key)).toBe(true);
    const flat = path.slice(0, path.indexOf('/Da_smistare'));
    expect(
      await importPdfs(t.store, { name: flat.replace(/-/g, ' ') }, [
        { name: 'gas.pdf', bytes: doc.bytes },
      ]),
    ).toMatchObject({ copied: 0, duplicate: 1 });
  });

  it('copies a PDF registered in part while its other part waits (re-review m1)', async () => {
    const t = await openTrialFolder();
    const read = {
      store: t.store,
      readPdf: t.readPdf,
      profileId: t.userId,
      clock: t.clock,
      newId: t.newId,
    };
    await readInbox(read);
    const [doc] = await loadReviewDocs(read);
    const bills = await t.store.list('_app/dati/bill');
    const pending = await t.store.list('_app/dati/pendingDocument');
    if (doc === undefined || bills[0] === undefined || pending[0] === undefined)
      throw new Error('no data');
    const twoParts = pdf('due-parti.pdf', '%PDF-1.7 due bollette');
    const hash = await hashBytes(twoParts.bytes);
    // Page 1 registered, page 2 waiting: the whole file is `partial` for `inboxIndex`.
    const bill = (await t.store.readJson(`_app/dati/bill/${bills[0]}`)) as Record<string, unknown>;
    await t.store.writeJsonAtomic('_app/dati/bill/parte-1.json', {
      ...bill,
      id: 'parte-1',
      fileHash: hash,
      fileDocument: { pages: [1, 1], documentKind: 'unknown' },
    });
    const waiting = (await t.store.readJson(`_app/dati/pendingDocument/${pending[0]}`)) as Record<
      string,
      unknown
    >;
    const part = { ...waiting, id: 'doc-parte-2', fileHash: hash, pages: [2, 2] };
    await t.store.writeJsonAtomic('_app/dati/pendingDocument/doc-parte-2.json', part);
    const flat = (doc.path ?? '').slice(0, (doc.path ?? '').indexOf('/Da_smistare'));
    const target = { name: flat.replace(/-/g, ' ') };
    expect(await importPdfs(t.store, target, [twoParts])).toMatchObject({ copied: 1 });
    // With no part waiting any more, the same file is known: not copied again.
    await t.store.writeJsonAtomic('_app/dati/pendingDocument/doc-parte-2.json', {
      ...part,
      deleted: true,
    });
    const again = pdf('altro-nome.pdf', '%PDF-1.7 due bollette');
    (t.store as unknown as { fs: MemoryFs }).fs.files.forEach((_, k, m) => {
      if (k.endsWith('/due-parti.pdf')) m.delete(k);
    });
    expect(await importPdfs(t.store, target, [again])).toMatchObject({ copied: 0, duplicate: 1 });
  });

  it('leaves out _archivio and what is not a PDF', async () => {
    const t = await openTrialFolder();
    expect(
      await importPdfs(t.store, apartment, [
        pdf('vecchia_archivio.pdf', '%PDF-1.7 vecchia'),
        pdf('nota.pdf', 'non un pdf'),
        pdf('CON.pdf', '%PDF-1.7 nome riservato'),
      ]),
    ).toEqual({ copied: 1, duplicate: 0, archived: 1, failed: 1 });
    expect(await t.store.list(INBOX)).toEqual(['bolletta.pdf']);
  });

  it('says what it did, by counts', () => {
    expect(importMessage({ copied: 2, duplicate: 1, archived: 1, failed: 0 }, 1)).toBe(
      'Robin ha copiato 2 PDF in Da_smistare. Un PDF c’era già o Robin lo conosce già: non è stato copiato. Un file finisce con _archivio: lasciato fuori. Un file non si è potuto copiare (non è un PDF, non si legge o è troppo grande). I file scelti restano dove sono.',
    );
    expect(importMessage({ copied: 0, duplicate: 2, archived: 0, failed: 0 })).toBe(
      'Nessun PDF copiato. 2 PDF c’erano già o Robin li conosce già: non sono stati copiati.',
    );
  });

  it('knows the first start of each apartment: no bill of its own yet, not even one undone', async () => {
    const t = await openTrialFolder();
    const ids = (await t.store.list('_app/dati/apartment')).map((f) => f.replace('.json', ''));
    expect([...(await apartmentsWithoutBills(t.store))].sort()).toEqual(ids.sort());
    await readInbox({
      store: t.store,
      readPdf: t.readPdf,
      profileId: t.userId,
      clock: t.clock,
      newId: t.newId,
    });
    const billed = (await t.store.list('_app/dati/bill')).map(
      async (f) =>
        ((await t.store.readJson(`_app/dati/bill/${f}`)) as { apartmentId: string }).apartmentId,
    );
    const withBills = new Set(await Promise.all(billed));
    // The trial folder has bills for one apartment only: the other keeps its button.
    expect(withBills.size).toBe(1);
    expect([...(await apartmentsWithoutBills(t.store))]).toEqual(
      ids.filter((id) => !withBills.has(id)),
    );
  });

  it('reads the body of pick_pdfs: names and bytes, the files not read, nothing picked', () => {
    // The body `encode_picked` makes in the Rust test: one file not read, then `a.pdf`.
    const body = new Uint8Array([
      1,
      0,
      0,
      0,
      5,
      0,
      0,
      0,
      ...new TextEncoder().encode('a.pdf'),
      3,
      0,
      0,
      0,
      37,
      80,
      68,
    ]);
    expect(parsePicked(body.buffer)).toEqual({
      files: [{ name: 'a.pdf', bytes: new Uint8Array([37, 80, 68]) }],
      unreadable: 1,
    });
    expect(parsePicked(new ArrayBuffer(0))).toBeNull();
    // The postMessage fallback of the ipc gives the bytes as numbers.
    expect(parsePicked([...body])).toEqual(parsePicked(body.buffer));
    expect(parsePicked([])).toBeNull();
    expect(() => parsePicked(body.slice(0, 12).buffer)).toThrow(RangeError);
  });
});

describe('importTemplates (R521, answer (b) of user1)', () => {
  const word = (name: string, text: string) => ({
    name,
    bytes: new TextEncoder().encode(`PK\u0003\u0004${text}`),
  });

  it('copies Word files into Modelli, never over a file nor twice, and nothing else', async () => {
    const t = await openTrialFolder();
    const files = (t.store as unknown as { fs: MemoryFs }).fs.files;
    const before = (await t.store.list('Modelli')).length;
    const report = await importTemplates(t.store, [
      word('Promessa.docx', 'uno'),
      word('Promessa.docx', 'due'),
      word('copia.docx', 'uno'),
      pdf('finto.docx', '%PDF-1.7'),
    ]);
    expect(report).toEqual({ copied: 2, duplicate: 1, archived: 0, failed: 1 });
    const names = await t.store.list('Modelli');
    expect(names).toContain('Promessa.docx');
    expect(names).toContain('Promessa (2).docx');
    expect(names.length).toBe(before + 2);
    expect([...files.keys()].some((k) => k.endsWith('/finto.docx'))).toBe(false);
    expect(templatesMessage(report)).toBe(
      'Robin ha copiato 2 modelli in Modelli. Un modello c’era già: non è stato copiato. Un file non si è potuto copiare (non è un file Word, non si legge o è troppo grande). I file scelti restano dove sono.',
    );
  });

  it('gives every template copied a name the list shows (re-review m6)', async () => {
    const t = await openTrialFolder();
    const before = await moduleTemplates(t.store);
    const report = await importTemplates(t.store, [
      word('.nascosto.docx', 'a'),
      word('~$bozza.docx', 'b'),
      word('20261116_Anna Prova__promessa.docx', 'c'),
    ]);
    expect(report.copied).toBe(3);
    expect((await moduleTemplates(t.store)).length).toBe(before.length + 3);
  });

  it('copies nothing while the folder is to check', async () => {
    const t = await openTrialFolder();
    const [user] = await t.store.list('_app/dati/user');
    if (user === undefined) throw new Error('no user');
    const copy = await t.store.readJson(`_app/dati/user/${user}`);
    await t.store.writeJsonAtomic(
      `_app/dati/user/${user.replace('.json', '')} (conflicted copy 2026-12-10).json`,
      copy,
    );
    const report = await importTemplates(t.store, [word('nuovo.docx', 'x')]);
    expect(report.refused).toBe('La cartella va controllata: per ora non si può scrivere.');
    expect(templatesMessage(report)).toBe(report.refused);
    expect(await t.store.list('Modelli')).not.toContain('nuovo.docx');
  });
});
