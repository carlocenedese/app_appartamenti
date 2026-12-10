/**
 * Plan 94 (answer B of user1, 10 Dec 2026): with the data of an older version, which chose the
 * owners' bills and rent folders, Robin never reads or writes anything under them again; the old
 * data still load. Every path the file system is asked for is recorded.
 */
import { describe, expect, it } from 'vitest';
import {
  ADVANCE_NOTE,
  BillSchema,
  TenancySchema,
  cents,
  importBill,
  isoDate,
  listApartmentFiles,
  loadAll,
  recordPath,
} from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { addBill, linkPdf } from '../src/bill-add-data';
import { loadBillsData } from '../src/bills-data';
import { DEMO_TODAY } from '../src/demo-data';
import { loadExcelPage, writeExcel } from '../src/excel-data';
import { assessFolder } from '../src/folder-data';
import { lookAtFolder } from '../src/folder-files-data';
import { loadHomeData } from '../src/home-data';
import { importPdfs } from '../src/import-pdfs-data';
import { readInbox } from '../src/inbox';
import { createModule, loadModulesPage, moduleNeeds, moduleTemplates } from '../src/modules-data';
import { undoAutomatic } from '../src/notifications';
import { registrationLines } from '../src/registration-data';
import { loadReviewDocs } from '../src/review-data';
import { fileEntries } from '../src/search-data';
import { loadSettlementData } from '../src/settlement-data';
import { loadTenantPage } from '../src/tenant-data';
import {
  ensureTenantFolder,
  stayFilesToFix,
  stayFolder,
  unsignedStays,
} from '../src/tenant-folder-data';
import { loadTenantsData } from '../src/tenants-data';
import { TauriStore } from '../src/tauri-store';
import { openTrialFolder } from '../src/trial-folder';
import { MemoryFs } from './helpers/memory-fs';

const ROOT = '/Cartella di prova';
const FLAT = 'demo-1';
const OWNERS = 'Esempio [user1]';
const BILLS = `${OWNERS}/03.Bollette`;
const RENT = `${OWNERS}/04.Affitti e contratti`;
const today = DEMO_TODAY as ISODate;

/** The trial folder over a file system that records every path it is asked for, once `on`. */
async function spied() {
  const t = await openTrialFolder();
  const fs = (t.store as unknown as { fs: MemoryFs }).fs;
  const touched: string[] = [];
  const spy = { on: false };
  const backend = new Proxy(fs, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        if (spy.on) for (const a of args) if (typeof a === 'string') touched.push(a);
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  const store = new TauriStore(ROOT, backend);
  return { t, fs, store, touched, spy };
}

describe("plan 94: the owners' folders of old data", () => {
  it('are never read or written, and the old data load', async () => {
    const { t, fs, store, touched, spy } = await spied();
    const who = { profileId: t.userId, clock: t.clock, newId: t.newId };
    // Old data: both folders chosen, a PDF in their Da_smistare, an Excel in a year folder.
    fs.put(`${ROOT}/${BILLS}/Da_smistare/luce.pdf`, '%PDF dei proprietari');
    fs.put(`${ROOT}/${BILLS}/01.2025-2026/Conguaglio_Esempio_2025-26.xlsx`, 'x');
    await store.writeJsonAtomic(recordPath('moduleTemplate', FLAT), {
      id: FLAT,
      v: 1,
      rev: 1,
      templates: {},
      billsFolder: BILLS,
      rentFolder: RENT,
    });
    const stay = (await loadAll(store, 'tenancy', TenancySchema)).records.find(
      (s) => s.apartmentId === FLAT && s.to === undefined,
    );
    if (stay === undefined) throw new Error('no stay');
    const old = `${RENT}/2026-2027/Inquilini/Persona`;
    fs.put(`${ROOT}/${old}/scan0001.pdf`, '%PDF firmato');
    await store.writeJsonAtomic(recordPath('tenantFolder', stay.id), {
      id: stay.id,
      v: 1,
      rev: 1,
      apartmentId: FLAT,
      path: old,
      known: [],
    });
    // A bill filed in the owners' bills folder by plan 78, its PDF there.
    const pdf =
      [...fs.files.keys()].find((k) => k.includes('/Da_smistare/') && k.includes('_Luce_')) ?? '';
    const bytes = fs.files.get(pdf) ?? new Uint8Array();
    const filed = await importBill(
      store,
      {
        result: await t.readPdf({ pdf }),
        bytes,
        apartmentId: FLAT,
        mode: 'auto',
        filing: { folder: BILLS, dir: '01.2026-2027', inbox: `${BILLS}/Da_smistare` },
      },
      t.userId,
      t.clock,
      t.newId,
    );
    if (filed.status !== 'registrata-automaticamente') throw new Error(filed.status);
    const [bill] = (await loadAll(store, 'bill', BillSchema)).records;
    expect(bill?.folder).toBe(BILLS);
    // Its PDF there, and a copy of the same bytes left in Robin's own Da_smistare.
    fs.put(`${ROOT}/${BILLS}/${bill?.filePath ?? ''}`, bytes);
    const before = new Map(fs.files);

    spy.on = true;
    expect(await assessFolder(store)).toEqual([]);
    expect((await loadHomeData(store, { today })).status).toBe('loaded');
    const io = { store, readPdf: t.readPdf, ...who };
    expect((await readInbox(io)).status).toBe('read');
    await loadReviewDocs(io);
    await listApartmentFiles(store);
    await fileEntries(store);
    expect(await stayFolder(store, FLAT, stay.tenantId)).toMatchObject({ ownersPath: old });
    expect(await lookAtFolder({ store, ...who }, stay.id)).toEqual([]);
    await unsignedStays(store, '2026-11' as YearMonth);
    await stayFilesToFix(store, '2026-11' as YearMonth);
    expect(
      (await loadTenantPage(store, { apartmentId: FLAT, tenantId: stay.tenantId, today })).status,
    ).toBe('loaded');
    expect((await loadModulesPage(store, { apartmentId: FLAT, today })).status).toBe('loaded');
    const c = {
      kind: 'impegno-canone' as const,
      tenancyId: stay.id,
      templatePath: 'Modelli/impegno-canone.docx',
    };
    const needs = await moduleNeeds(store, c, today);
    if (!needs.ok) throw new Error(needs.text);
    const values = Object.fromEntries([...needs.needs.asked, ADVANCE_NOTE].map((f) => [f, 'x']));
    expect((await createModule({ store, ...who }, c, values, today)).ok).toBe(true);
    // The tenant folder is made again in Robin's own folder.
    expect((await ensureTenantFolder({ store, ...who }, stay.id)).path).toMatch(/\/Contratti\//);
    const period = (await loadSettlementData(store, { apartmentId: FLAT, today })).status;
    expect(period).not.toBe('unreachable');
    expect((await loadTenantsData(store, { apartmentId: FLAT, today })).status).toBe('loaded');
    expect(
      (await loadBillsData(store, { apartmentId: FLAT, periodLabel: '2025-26' })).status,
    ).not.toBe('unreachable');
    const manual = {
      category: 'gas' as const,
      supplier: 'Fornitore Gas',
      number: '7',
      issueDate: isoDate('2026-11-05'),
      periodStart: isoDate('2026-10-01'),
      periodEnd: isoDate('2026-10-31'),
      amount: cents(3000),
    };
    const pdfOf = (text: string) => ({ name: 'gas.pdf', bytes: new TextEncoder().encode(text) });
    expect((await addBill({ store, ...who }, FLAT, manual, pdfOf('%PDF gas'))).ok).toBe(true);
    await addBill({ store, ...who }, FLAT, { ...manual, number: '8' });
    const bare = (await loadAll(store, 'bill', BillSchema)).records.find((b) => b.number === '8');
    expect((await linkPdf({ store, ...who }, bare?.id ?? '', pdfOf('%PDF gas 8'))).ok).toBe(true);
    const read = { read: () => Promise.reject(new Error('mai')) };
    await registrationLines({ store, ...who }, read, FLAT, {
      from: '2025-10' as YearMonth,
      to: '2027-09' as YearMonth,
    });
    const excel = await loadExcelPage(store, { apartmentId: FLAT, today });
    if (excel.status !== 'loaded') throw new Error(excel.status);
    const input = { apartmentId: FLAT, periodLabel: excel.view.label, owners: false, today };
    expect((await writeExcel({ store, clock: t.clock }, input)).ok).toBe(true);
    // «Annulla» of the bill filed there: undone, its PDF left where it is.
    expect(await undoAutomatic(store, filed.operationId, who)).toBe('undone-owners');

    // The spy sees the reads of Robin's own folders.
    expect(touched.some((p) => p.endsWith('/Da_smistare'))).toBe(true);
    expect(touched.filter((p) => p.includes(`/${OWNERS}`))).toEqual([]);
    for (const [path, content] of before) {
      if (path.includes(`/${OWNERS}/`)) expect(fs.files.get(path)).toBe(content);
    }
    expect([...fs.files.keys()].filter((p) => p.includes(`/${OWNERS}/`))).toEqual(
      [...before.keys()].filter((p) => p.includes(`/${OWNERS}/`)),
    );
  });

  // R521 (2): a document waiting whose PDF is only in the owners' Da_smistare is «not found»; the
  // same PDF picked with «Importa da un'altra cartella» is copied and found again.
  it('leave a document waiting not found, until its PDF is imported again', async () => {
    const { t, fs, store, touched, spy } = await spied();
    const read = { store, readPdf: t.readPdf, profileId: t.userId, clock: t.clock, newId: t.newId };
    await readInbox(read);
    const [doc] = await loadReviewDocs(read);
    if (doc?.path === undefined || doc.bytes === undefined) throw new Error('no doc');
    const key = `${ROOT}/${doc.path}`;
    expect(fs.files.delete(key)).toBe(true);
    fs.put(`${ROOT}/${BILLS}/Da_smistare/${doc.fileName ?? 'x.pdf'}`, doc.bytes);
    spy.on = true;
    const after = await loadReviewDocs(read);
    expect(after.find((d) => d.pendingId === doc.pendingId)?.problem).toBe('not-found');
    expect(touched.filter((p) => p.includes(`/${OWNERS}`))).toEqual([]);
    const name = after.find((d) => d.pendingId === doc.pendingId)?.apartmentName ?? '';
    const copied = await importPdfs(store, { name }, [{ name: 'gas.pdf', bytes: doc.bytes }]);
    expect(copied).toMatchObject({ copied: 1 });
    await readInbox(read);
    const again = (await loadReviewDocs(read)).find((d) => d.pendingId === doc.pendingId);
    expect(again?.problem).not.toBe('not-found');
    expect(again?.path).toMatch(/\/Da_smistare\/gas\.pdf$/);
  });

  // R521 (1)-(2), question (b) of user1: the one exception, left as it is until user1 answers.
  // «Crea modulo» lists the Word templates of the whole group (`findDocx`), the owners' folders
  // included, and a template chosen there is read from there. Nothing else reads under them.
  it('are listed only for the Word templates of «Crea modulo»', async () => {
    const { fs, store, touched, spy } = await spied();
    const template = `${ROOT}/${RENT}/Modello contratto.docx`;
    fs.put(template, 'PK');
    spy.on = true;
    expect(await moduleTemplates(store)).toContain(`${RENT}/Modello contratto.docx`);
    expect(touched.some((p) => p.includes(`/${OWNERS}`))).toBe(true);
  });
});
