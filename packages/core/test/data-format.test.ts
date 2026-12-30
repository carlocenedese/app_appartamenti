// Forward compatibility (revisione 2026-11-18, G3): an older app never writes over data a newer
// app wrote, and a change of the schemas cannot go in without raising DATA_FORMAT.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ApartmentSchema,
  CORE_VERSION,
  DATA_FORMAT,
  NewerDataError,
  assessWorkspace,
  commitChange,
  loadAll,
  raiseDataFormat,
  readJournal,
  recordPath,
  recordSchemas,
  saveApartment,
  undoOperation,
} from '../src/index';
import { dropsKeys } from '../src/store/load';
import { WORKSPACE_PATH } from '../src/store/store';
import { fixtureRecords } from './helpers/excel-fixture';
import { MemoryStore } from './helpers/memory-store';

/**
 * The fingerprint of the structure of docs/schemas (descriptions left out) for each data format.
 * When this test fails, the schemas changed: raise DATA_FORMAT in src/version.ts by one and add
 * its fingerprint here (keep the old ones), following the rule in
 * docs/revisione-2026-11-18-dati.md. A change of descriptions only does not change it.
 */
const FINGERPRINTS: Record<number, string> = {
  1: 'b3a6c89ee02f30219d3ab56ea958c3f8b8ca0d7c3ea3dcbfa345baee3423fea4',
  // Review of 18 Nov 2026 (missing functions): workspaceSettings and periodClose.
  2: '90d55b9eef75a2090c533eb1c80b206e9ef00232d0cb0fb61e18d577cf6ab918',
  // Redesign of the forks: the optional `supersedes` of an operation.
  3: '9dbc470c875f141eff3756792d79971ec84ae222f5361b5578852321032e3ebb',
  // Plan 20: sentOn, settled, supplementarySettled, reopened, history, inputs of a periodClose
  // and forfaitNonIncassato of its snapshot, amount and flatCollected of a settled mark
  // (decided by user1, 18 Nov; recomputed in rounds 2 and 5).
  4: '83a0e7cf47dc02bad1581ab0795479dd8e12f8e7309e1c5c5d5edc053d7c2e55',
  // Plan 22 (authorised by user1, 19 Nov 2026): earlierBeds of an apartment and earlierApartments
  // of a supply («valido dal»), flatChecked and rentMarks of a periodClose (recomputed after the
  // answers of user1, 19 Nov 2026; format 5 not released yet).
  5: 'e3e769abede37dbfcd1a7cab7277ca2fb6a83a6a547ec9cf92ee38ec4d8cebee',
  // Plan 25 (authorised by user1, 19 Nov 2026): excludeReason `privato`, supplyCodes of a supply,
  // filePath and originalName of a TARI instalment, originalName of a bill, handConfirmation.
  6: 'ea88be79c9aa0d591a7af596fbf3603e68b364abcb31e8f96fd6748b9f5a9ebd',
  // Plan 67 (rules 10 and 11 of user1, 4 Dec 2026): other and shares of a taxPayment.
  7: '4dd2856106ffb5480da6e88fa620e7715dc1f02c333be28f51072b66839acf72',
  // Plan 73 (choices of user1, 7 Dec 2026): tenantFolder and moduleTemplate records.
  8: 'f35be2a57d2389b39793492bb55da8f2589b1b87fc0a2ab893c00909b6eb3a51',
  // Plan 74 (choice of user1, 7 Dec 2026): the rent folder of an apartment.
  9: '52573c90c1be93399106d17814d255054aed0033ed129ba40af62cdead5de19c',
  // Plan 76: signed, known and renamed of a tenantFolder.
  10: 'e4fc06efde71df342bb2d0121b14779b3bc039ed9d96dba96d5554ef47d9f20e',
  // Plan 78 (choices of user1, 8 Dec 2026): folder and inbox of a bill, billsFolder of a moduleTemplate.
  11: '643d516c5bf39efdd5ae58440919cb1077a73aa0d203ba557130512707c7f9c3',
  // Plan 87 (choice 1 of user1, 8 Dec 2026): fileHash and filePath of a bill optional.
  12: 'edf8394522540ea3e8e743add33b70c196c8c60225953cd830b4381e66c63898',
  // Plan 89 (answers 4, 8 and 9 of user1, 9 Dec 2026): nameColumn, descriptionDispCode and
  // directDebitFee of a bank profile; answer 4: settlement trimestrale and semestrale.
  13: 'b70243efc81bcaccf77c31f4f3833cd286935cba136d1f958a13714b34e35cb2',
  // Plan 95 (request of user1, 10 Dec 2026): the pastAnnualita record (imported annualità), with
  // startDate/endDate of its bills (answer of user1, 10 Dec 2026): recomputed, not released yet.
  14: '9d9057f005c01727592ffc8cb8be176f28a225dfc5109b6c07c354e4399329fd',
  // Plan 99 (R535 #29, #31, answers of user1, 14 Dec 2026): partial and deposit of a settled mark.
  15: '8c512f5011bb23b8a25643faa9c853f22e98026940a3763326bcd5f1eb865faa',
  // R547 (user1, 16 Dec 2026): paidByHand of a bill (marked paid by hand, with a note).
  16: 'bc2c8abe14e3cb3a1255d077df806e8d14ff2698e5ddb7a5c98653f32bd12935',
  // R565 (design approved by user1, 18 Dec 2026): trade of a contact.
  17: '241685fc2bf998767fb4821179914e1e403669ae9f711021d2bde3fd4a4c047d',
  // R566 (design approved by user1, 18 Dec 2026): the avatar record.
  18: 'dd9a778bfd1fb4136a521af22b116dc5310c6fef38cad51d414cb1f595dcb2b6',
  // R590 (approved by user1, 20 Dec 2026): kind `mutuo` of a movement class and of a rule.
  19: '9229653b92250f5148d7c73e18d00bcf52f6b67833f8e7b3df0a2bb1a17a6db6',
  // R607 (user1, 21 Dec 2026): note of the paid mark of a payable.
  20: '6abc6da4ff33cf1864a31424f9fe84e20a483a55417cda188071c5cb940e6e90',
  // R609 (user1, 21 Dec 2026): noticeNumber and declaredPeriod of a TARI instalment.
  21: '20e66f4dc70341167bf3311ce5ee8877924b7ddbcc3fc97246d4e22e4af71e7c',
  // R611 (user1, 21 Dec 2026): outside of a shared TARI notice (utilities not in Robin).
  22: 'dc435335ccbbc0389d33275f27540659d73d3b5ccf7e6532a7c4b38e35339471',
  // MONEY-4 (approved by user1, 30 Dec 2026): emptyBedsConguaglioPrec of a closing snapshot.
  23: '8dc4d7d23a96ec13f67811ad1ea2e62028b0db5203df39cb5786aebe9f5186a6',
};

const SCHEMAS_DIR = fileURLToPath(new URL('../../../docs/schemas', import.meta.url));

function withoutDescriptions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutDescriptions);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      // A `description` text, not a property of the record that happens to be called so.
      .filter(([key, item]) => key !== 'description' || typeof item !== 'string')
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => [key, withoutDescriptions(item)]),
  );
}

function schemasFingerprint(): string {
  const hash = createHash('sha256');
  for (const name of readdirSync(SCHEMAS_DIR).sort()) {
    if (!name.endsWith('.json')) continue;
    const schema: unknown = JSON.parse(readFileSync(join(SCHEMAS_DIR, name), 'utf8'));
    hash.update(`${name}\n${JSON.stringify(withoutDescriptions(schema))}\n`);
  }
  return hash.digest('hex');
}

describe('DATA_FORMAT', () => {
  it('has the fingerprint of the current docs/schemas', () => {
    expect(
      FINGERPRINTS[DATA_FORMAT],
      'docs/schemas changed: raise DATA_FORMAT and add its fingerprint',
    ).toBe(schemasFingerprint());
  });

  it('raising it is wired where the desktop opens a folder of an older format', () => {
    const firstRun = readFileSync(
      fileURLToPath(new URL('../../../apps/desktop/src/first-run.ts', import.meta.url)),
      'utf8',
    );
    expect(firstRun).toContain('raiseDataFormat(store)');
  });

  it('keeps a property called description in the fingerprint', () => {
    expect(withoutDescriptions({ properties: { description: { type: 'string' } } })).toEqual({
      properties: { description: { type: 'string' } },
    });
  });

  it('ignores descriptions in the fingerprint', () => {
    expect(
      withoutDescriptions({ b: 1, description: 'x', a: [{ description: 'y', c: 2 }] }),
    ).toEqual({ a: [{ c: 2 }], b: 1 });
  });
});

const clock = () => '2026-11-18T09:00:00.000Z';
function ids(prefix = 'op'): () => string {
  let n = 0;
  return () => `${prefix}-${String(++n)}`;
}
const workspace = (schemaVersion = DATA_FORMAT) => ({
  workspaceId: 'ws-1',
  name: 'Casa',
  schemaVersion,
  minAppVersion: CORE_VERSION,
  createdAt: clock(),
});
const apartment = {
  id: 'Nord',
  v: 1,
  rev: 1,
  name: 'Nord',
  locatore: 'L',
  posti: 3,
  annualitaStart: { month: 9, day: 1 },
  condoDifferenceTo: 'tenants',
};
const PATH = recordPath('apartment', 'Nord');

/** Probe T6: a newer app wrote the apartment with a field this app does not know. */
async function newerRecord(extra: Record<string, unknown>): Promise<MemoryStore> {
  const store = new MemoryStore();
  await store.writeJsonAtomic(WORKSPACE_PATH, workspace());
  await commitChange(
    store,
    {
      profileId: 'u1',
      kind: 'apartment.save',
      summary: 's',
      changes: [{ path: PATH, after: { ...apartment, ...extra } }],
    },
    clock,
    ids('new'),
  );
  return store;
}

describe('a record written by a newer app', () => {
  it('is read, reported as unknown-fields, and the folder is read-only', async () => {
    const store = await newerRecord({ campoNuovo: { importante: 123 } });
    const loaded = await loadAll(store, 'apartment', ApartmentSchema);
    expect(loaded.records.map(({ id }) => id)).toEqual(['Nord']);
    expect(loaded.problems).toEqual([{ path: PATH, reason: 'unknown-fields' }]);
    const assessed = await assessWorkspace(store, {
      version: CORE_VERSION,
      schemaVersion: DATA_FORMAT,
    });
    expect(assessed.writable).toBe(false);
    expect(assessed.reasons).toEqual([{ code: 'newer-data', paths: [PATH] }]);
  });

  it('is never written over by a save: the new field stays (T6)', async () => {
    const store = await newerRecord({ campoNuovo: { importante: 123 } });
    const text = store.getRaw(PATH);
    await expect(
      saveApartment(store, { id: 'Nord', rentLateDays: 4 }, 'u2', clock, ids(), {
        confirmed: true,
      }),
    ).rejects.toBeInstanceOf(NewerDataError);
    expect(store.getRaw(PATH)).toBe(text);
  });

  it('catches a new field in a nested object too', async () => {
    const store = await newerRecord({ annualitaStart: { month: 9, day: 1, hour: 3 } });
    await expect(
      saveApartment(store, { id: 'Nord', rentLateDays: 4 }, 'u2', clock, ids(), {
        confirmed: true,
      }),
    ).rejects.toThrow(/versione più nuova/);
  });

  it('is not written over by an undo either', async () => {
    const store = await newerRecord({ campoNuovo: 1 });
    const [operation] = (await readJournal(store)).operations;
    const text = store.getRaw(PATH);
    await expect(
      undoOperation(store, operation?.id ?? '', 'u2', clock, ids('undo')),
    ).rejects.toBeInstanceOf(NewerDataError);
    expect(store.getRaw(PATH)).toBe(text);
  });

  it('with v above 1 is never written over (T7)', async () => {
    const store = await newerRecord({ v: 2 });
    const raw = await store.readJson(PATH);
    await expect(
      commitChange(
        store,
        {
          profileId: 'u2',
          kind: 'k',
          summary: 's',
          changes: [{ path: PATH, before: raw, after: apartment }],
        },
        clock,
        ids('x'),
      ),
    ).rejects.toBeInstanceOf(NewerDataError);
  });
});

describe('a folder with a newer data format', () => {
  it('is refused by commitChange, writing nothing', async () => {
    const store = new MemoryStore();
    await store.writeJsonAtomic(WORKSPACE_PATH, workspace(DATA_FORMAT + 1));
    await expect(
      commitChange(
        store,
        { profileId: 'u1', kind: 'k', summary: 's', changes: [{ path: PATH, after: apartment }] },
        clock,
        ids(),
      ),
    ).rejects.toThrow(NewerDataError);
    expect(await store.list('_app/journal')).toEqual([]);
    expect(await store.readJson(PATH)).toBeUndefined();
  });

  it('raiseDataFormat leaves a folder at the current format as it is, and needs a workspace', async () => {
    const store = new MemoryStore();
    await expect(raiseDataFormat(store)).rejects.toThrow(RangeError);
    await store.writeJsonAtomic(WORKSPACE_PATH, workspace());
    expect(await raiseDataFormat(store)).toBe('unchanged');
  });
});

describe('the records the app writes', () => {
  it('have no key that their schema drops (no false unknown-fields)', () => {
    const schemas: Record<string, { parse(value: unknown): unknown }> = recordSchemas;
    for (const [kind, records] of Object.entries(fixtureRecords())) {
      const schema = schemas[kind];
      expect(schema, kind).toBeDefined();
      for (const record of records ?? []) {
        expect(dropsKeys(record, schema?.parse(record)), `${kind} ${String(record.id)}`).toBe(
          false,
        );
      }
    }
  });

  it('dropsKeys looks at every depth and ignores the keys parsing adds', () => {
    expect(dropsKeys({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(dropsKeys({ a: [{ x: 1, y: 2 }] }, { a: [{ x: 1 }] })).toBe(true);
    expect(dropsKeys({ a: { b: { c: 1 } } }, { a: { b: {} } })).toBe(true);
    expect(dropsKeys([1, 2], [1, 2])).toBe(false);
    expect(dropsKeys('x', 'x')).toBe(false);
  });
});
