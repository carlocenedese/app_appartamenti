/**
 * The «cartella di prova» of the browser (plan 45): a folder kept in memory, made by the core
 * (`createWorkspace`) and filled with the invented records of the fixed data, each checked with
 * its schema. The frame reads and writes it with the same code as a folder on disk, so a save is
 * a real one, until the page is loaded again. Development builds only (shell-demo.ts).
 */
import {
  ADVANCE_NOTE,
  ExtractionResultSchema,
  MODULE_KINDS,
  apartmentFolder,
  createWorkspace,
  hashBytes,
  readZip,
  recordPath,
  recordSchemas,
  starterDocx,
  zipStored,
} from '@bollette/core';
import type { ExtractionResult, RecordKind } from '@bollette/core';
import {
  DEMO_EXPENSE,
  DEMO_GIRO,
  DEMO_TODAY,
  demoAccountId,
  demoAccounts,
  demoDebits,
  demoRecords,
} from './demo-data';
import { MemoryFs } from './memory-fs';
import { TauriStore } from './tauri-store';

export interface TrialFolder {
  store: TauriStore;
  /** «Chi sono» on this computer: the person the group was made by. */
  userId: string;
  /** In place of the Python reader: what it would read of the invented PDFs. */
  readPdf: (input: { pdf: string }) => Promise<ExtractionResult>;
  /** The day of the invented data, a millisecond later at each call. */
  clock: () => string;
  newId: () => string;
}

const ROOT = '/Cartella di prova';
const USER = 'u-1';
/** The apartment with the invented PDFs and movements, and the code its supplier writes. */
const FLAT = 'demo-1';
// The fictitious POD of the fixtures (fixtures/README.md).
const POD = 'IT001E12345678';
const PDR = '12345678901234';
const BEDS: Record<string, number> = { 'demo-1': 5, 'demo-2': 4, 'demo-3': 4 };

type Loose = Record<string, unknown> & { id: string };

/** What the fixed data leave out because their views never read it. */
function completed(kind: string, r: Loose): Loose {
  if (kind === 'apartment') {
    return {
      ...r,
      posti: BEDS[r.id] ?? 1,
      annualitaStart: { month: 10, day: 1 },
      condominioStart: { month: 10, day: 1 },
      ...(r.id === FLAT ? { supplyCodes: [POD, PDR] } : {}),
    };
  }
  // Typed by hand: a payment read from a statement would need its movement.
  if (kind === 'payment') return { ...r, source: 'manual' };
  // The class of the F24 of an IMU rate: of its apartment (the group of the invented F24).
  if (kind === 'movementClass') {
    return { ...r, f24: true, apartmentId: (r.imu as { f24Group: string }).f24Group };
  }
  if (kind === 'instalment') {
    // Four months for each of the three instalments, from the start of the year they are of.
    const start = r.kind === 'tari' ? 1 : 10;
    const first = start + (Number(r.rateIndex) - 1) * 4;
    const year = Number(String(r.esercizio).slice(0, 4));
    const month = (n: number): string =>
      `${String(year + Math.floor((n - 1) / 12))}-${String(((n - 1) % 12) + 1).padStart(2, '0')}`;
    return { ...r, coversFrom: month(first), coversTo: month(first + 3) };
  }
  return r;
}

const field = (value: unknown) => ({
  value,
  confidence: 'high',
  source: { page: 1, box: [60, 300, 160, 316], text: '' },
});
const missing = { value: null, confidence: 'missing', source: null };

/** A reading of the Python reader, for an invented PDF. */
function reading(
  fileHash: string,
  fileName: string,
  over: Record<string, unknown>,
  fields: Record<string, unknown>,
): ExtractionResult {
  return ExtractionResultSchema.parse({
    v: 1,
    engineVersion: 'prova',
    fileHash,
    fileName,
    pages: 1,
    pageRange: [1, 1],
    kind: 'bill',
    documentKind: 'bill',
    parts: [],
    checks: [],
    warnings: [],
    textSource: 'pdf',
    ocrPages: [],
    ...over,
    fields,
  });
}

/** A new folder in memory, with the invented data in it. Nothing is read or matched yet. */
export async function openTrialFolder(): Promise<TrialFolder> {
  const fs = new MemoryFs();
  fs.dirs.add(ROOT);
  const store = new TauriStore(ROOT, fs);
  const [year = 0, month = 1, day = 1] = DEMO_TODAY.split('-').map(Number);
  let tick = 0;
  let ids = 0;
  const clock = (): string =>
    new Date(Date.UTC(year, month - 1, day, 8, 0, 0, tick++)).toISOString();
  const newId = (): string => `prova-${String(ids++)}`;
  await createWorkspace(
    store,
    { workspaceId: 'ws-prova', name: 'Gruppo di prova', user: { id: USER, name: 'Elena' } },
    [],
    clock,
    newId,
  );
  // Each record as the core would accept it from a folder: a mistake here stops the page.
  const put = async (kind: string, value: Loose): Promise<void> => {
    const parsed = recordSchemas[kind as RecordKind].parse({ v: 1, rev: 1, ...value }) as Loose;
    await store.writeJsonAtomic(recordPath(kind, parsed.id), parsed);
  };

  const records = demoRecords();
  const flats = (records.apartment ?? []).map((a) => a.id);
  const account = demoAccountId;
  const transactions: Loose[] = [
    // The F24 of the first IMU rate, already assigned (their classes are in the records).
    ...((records.transaction ?? []) as Loose[]).map((t) => {
      const apartmentId = String(t.id).replace('tx-imu-', '');
      return { ...t, apartmentId, description: 'PAGAMENTO F24' };
    }),
    // The debits of the instalments the records give as paid: some on another apartment's account.
    ...(demoDebits() as unknown as Loose[]),
    // A transfer to another account of the group, to confirm in «Da rivedere» (plan 47).
    DEMO_GIRO as unknown as Loose,
    // An outgoing no document explains, to classify there too (plan 48).
    DEMO_EXPENSE as unknown as Loose,
    // For the person to try: the debit of the bill that registers itself, and a rent to confirm.
    {
      id: 'tx-luce',
      apartmentId: FLAT,
      date: '2026-11-20',
      amount: -6140,
      description: 'ADDEBITO DIRETTO ELETTRA ENERGIA',
    },
    {
      id: 'tx-affitto',
      apartmentId: FLAT,
      date: '2026-11-20',
      amount: 48000,
      description: 'BONIFICO A VOSTRO FAVORE AFFITTO NOVEMBRE',
      counterparty: { name: 'M. T.' },
    },
  ].map((t) => ({
    ...t,
    accountId: account(String(t.apartmentId)),
    // The statement the movement was read from.
    statementHash: `st-${String(t.apartmentId)}`,
  }));

  for (const [kind, list] of Object.entries(records)) {
    if (kind === 'transaction') continue;
    for (const r of list) await put(kind, completed(kind, r as Loose));
  }
  for (const id of flats) {
    // No record of the bank profile: without it the core reads no statement file and does not
    // tell an F24 among the debits. Neither happens here: the F24s are already classified.
    const bank = demoAccounts().find((a) => a.apartmentId === id);
    if (bank !== undefined) await put('account', bank as unknown as Loose);
    const own = transactions.filter((t) => t.apartmentId === id);
    await put('statement', {
      id: `st-${id}`,
      accountId: account(id),
      bankProfileId: 'bp-prova',
      fileName: 'estratto-2026.xlsx',
      suggestedPath: 'estratto-2026.xlsx',
      from: '2026-01-01',
      to: DEMO_TODAY,
      periodSource: 'file',
      rowCount: own.length,
      transactionIds: own.map((t) => t.id),
      held: [],
    });
  }
  for (const t of transactions) await put('transaction', t);

  // The starter templates, with the note of the advance (R312).
  for (const kind of MODULE_KINDS) {
    const parts = readZip(starterDocx(kind), () => {
      throw new Error('stored');
    }).map((part) =>
      part.path === 'word/document.xml'
        ? {
            ...part,
            data: new TextEncoder().encode(
              new TextDecoder()
                .decode(part.data)
                .replace(
                  '</w:body>',
                  `<w:p><w:r><w:t>{{${ADVANCE_NOTE}}}</w:t></w:r></w:p></w:body>`,
                ),
            ),
          }
        : part,
    );
    fs.put(`${ROOT}/Modelli/${kind}.docx`, zipStored(parts));
  }
  // The owners' own folder of the rents, to choose in «Cartella e moduli» (plan 74).
  await store.makeFolder('Esempio [user1]/04.Affitti e contratti/2025-2026/01.Inquilini');
  // The owners' bills folder, already chosen for the apartment of the invented PDFs (plan 78); the
  // PDFs stay in Robin's own Da_smistare, so the trial shows the reading of both.
  const bills = 'Esempio [user1]/03.Bollette';
  await store.makeFolder(`${bills}/01.2026-2027/02.Elettricità`);
  await store.makeFolder(`${bills}/99.Old`);
  await put('moduleTemplate', { id: FLAT, templates: {}, billsFolder: bills });

  // The budget of the condominium and its administrator («Condominio», plan 60).
  await put('condoDocument', {
    id: `condoc-${FLAT}-2026-27-preventivo`,
    apartmentId: FLAT,
    esercizio: '2026-27',
    kind: 'preventivo',
    total: 108600,
    lines: [
      { label: 'Pulizia scale', amount: 60000, quotaConduttore: 60000 },
      { label: 'Amministrazione', amount: 48600, quotaConduttore: 24300 },
    ],
  });
  await put('contact', {
    id: 'amm-1',
    role: 'amministratore',
    name: 'Studio Ferri',
    apartmentIds: [FLAT],
  });

  // A supplier Robin already knows, whose bills register themselves, and one it is still learning.
  const profile = (id: string, supplier: string, category: string, known: boolean): Promise<void> =>
    put('supplierProfile', {
      id,
      supplier,
      kind: 'bill',
      category,
      status: known ? 'confermato' : 'bozza',
      autoRegister: known,
      validFrom: '2025-01-01',
      recognise: { allOf: [supplier], noneOf: [] },
      fields: {},
      identifiers: [],
    });
  await profile('prof-luce', 'Elettra Energia', 'elettricita', true);
  await profile('prof-gas', 'Gasnova', 'gas', false);

  // Two invented PDFs in «Da_smistare», with what the reader would say of each.
  const inbox = `${ROOT}/${apartmentFolder(nameOf(records, FLAT))}/Da_smistare`;
  const readings = new Map<string, ExtractionResult>();
  const pdf = async (
    name: string,
    over: Record<string, unknown>,
    fields: Record<string, unknown>,
  ): Promise<void> => {
    const bytes = new TextEncoder().encode(`%PDF di prova ${name}`);
    fs.put(`${inbox}/${name}`, bytes);
    readings.set(`${inbox}/${name}`, reading(await hashBytes(bytes), name, over, fields));
  };
  await pdf(
    '2026-11-18_Luce_Elettra_2026-10.pdf',
    {
      status: 'riconosciuta',
      profileId: 'prof-luce',
      profileRev: 1,
      category: 'elettricita',
      identifiers: [{ kind: 'pod', value: POD }],
    },
    {
      supplier: field('Elettra Energia'),
      number: field('2026/99310'),
      issueDate: field('2026-11-05'),
      dueDate: field('2026-11-25'),
      periodStart: field('2026-10-01'),
      periodEnd: field('2026-10-31'),
      amount: field(6140),
    },
  );
  // The case of the Figma screen 03: the due date and the number were not read.
  await pdf(
    '2026-11-23_Gas_Gasnova_2026-10.pdf',
    {
      status: 'da-confermare',
      profileId: 'prof-gas',
      profileRev: 1,
      category: 'gas',
      identifiers: [{ kind: 'pdr', value: PDR }],
    },
    {
      supplier: field('Gasnova'),
      number: missing,
      dueDate: missing,
      periodStart: field('2026-10-01'),
      periodEnd: field('2026-10-31'),
      amount: field(4620),
    },
  );

  return {
    store,
    userId: USER,
    readPdf: (input) => {
      const read = readings.get(input.pdf);
      return read === undefined
        ? Promise.reject(new Error('No reading for this file'))
        : Promise.resolve(read);
    },
    clock,
    newId,
  };
}

const nameOf = (records: Record<string, { id: string }[]>, apartmentId: string): string =>
  String(
    ((records.apartment ?? []) as (Loose & { name?: string })[]).find((a) => a.id === apartmentId)
      ?.name,
  );
