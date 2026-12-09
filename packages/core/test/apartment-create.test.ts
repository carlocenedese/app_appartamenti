// Plan 93 (#26, answers 20 and 21 of user1): a new apartment in one operation.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AccountSchema,
  ApartmentSchema,
  BankProfileSchema,
  ContractSchema,
  ModuleTemplateSchema,
  TenancySchema,
  TenantCardSchema,
  TenantSchema,
  commitChange,
  createApartment,
  loadAll,
  readJournal,
  recordPath,
  saveBankProfile,
  saveTenant,
  undoByHand,
} from '../src/index';
import type { Cents, CreateApartmentInput, Store, YearMonth } from '../src/index';
import { clock, ids } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

const ym = (m: string) => m as YearMonth;
const eur = (n: number) => n as Cents;
const IBAN = 'IT60X0542811101000000123456';
const profile = BankProfileSchema.parse(
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL('../../../fixtures/bank/profilo-sintetico.json', import.meta.url)),
      'utf8',
    ),
  ),
);

const input: CreateApartmentInput = {
  name: 'Appartamento Nord',
  locatore: 'user1',
  address: 'Via Finta',
  cadastre: [{ sheet: '00', parcel: '000', sub: '0' }],
  rooms: ['camera 1', 'camera 2'],
  annualitaStart: { month: 10, day: 1 },
  condoDifferenceTo: 'owner',
  account: { bankProfileId: profile.id, iban: IBAN },
  contract: { type: '4+4', start: ym('2026-10'), end: ym('2030-09'), settlement: 'semestrale' },
  stays: [
    {
      room: 'camera 1',
      who: { name: 'Anna', card: { taxCode: 'XXXXXX00X00X000X', birthPlace: 'Città Finta' } },
      from: ym('2026-10'),
      monthlyRent: eur(45000),
      monthlyForfait: eur(5000),
      expectedDeposit: eur(90000),
    },
    {
      room: 'camera 2',
      who: { tenantId: 'ten-old' },
      from: ym('2026-11'),
      to: ym('2027-06'),
      monthlyRent: eur(40000),
      monthlyForfait: eur(5000),
    },
  ],
  folders: { rentFolder: 'Appartamento_Nord/Contratti' },
};

async function ready(): Promise<MemoryStore> {
  const store = new MemoryStore();
  const newId = ids('s');
  await saveBankProfile(store, profile, 'p1', clock, newId);
  await saveTenant(store, { id: 'ten-old', name: 'Bruno' }, 'p1', clock, newId);
  return store;
}

const create = (store: Store, over: Partial<CreateApartmentInput> = {}) =>
  createApartment(store, { ...input, ...over }, 'p1', clock, ids('n'));

const kinds = async (store: Store) => (await readJournal(store)).operations.map((o) => o.kind);

describe('createApartment (plan 93)', () => {
  it('writes the apartment, account, contract, person with card, stays and folder in one operation', async () => {
    const store = await ready();
    const before = await kinds(store);
    const result = await create(store);
    expect(result).toEqual({
      status: 'created',
      operationId: expect.any(String),
      apartmentId: 'n-1',
    });
    expect((await kinds(store)).sort()).toEqual([...before, 'apartment.create'].sort());
    const op = (await readJournal(store)).operations.find((o) => o.kind === 'apartment.create');
    expect(op?.summary).toBe('Appartamento aggiunto.');
    expect(op?.apartmentId).toBe('n-1');

    const [flat] = (await loadAll(store, 'apartment', ApartmentSchema)).records;
    expect(flat).toMatchObject({
      name: 'Appartamento Nord',
      posti: 2,
      rooms: ['camera 1', 'camera 2'],
      cadastre: [{ sheet: '00', parcel: '000', sub: '0' }],
      rev: 1,
    });
    expect((await loadAll(store, 'account', AccountSchema)).records).toMatchObject([
      { apartmentId: 'n-1', label: 'Appartamento Nord', iban: IBAN },
    ]);
    const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
    expect(tenancies.map((t) => [t.room, t.from, t.to])).toEqual([
      ['camera 1', '2026-10', undefined],
      ['camera 2', '2026-11', '2027-06'],
    ]);
    const [contract] = (await loadAll(store, 'contract', ContractSchema)).records;
    expect(contract?.settlement).toBe('semestrale');
    expect([...(contract?.tenancyIds ?? [])].sort()).toEqual(tenancies.map((t) => t.id).sort());
    const anna = (await loadAll(store, 'tenant', TenantSchema)).records.find(
      (t) => t.name === 'Anna',
    );
    expect((await loadAll(store, 'tenantCard', TenantCardSchema)).records).toMatchObject([
      { id: anna?.id, taxCode: 'XXXXXX00X00X000X', birthPlace: 'Città Finta' },
    ]);
    expect((await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records).toMatchObject([
      { id: 'n-1', rentFolder: 'Appartamento_Nord/Contratti' },
    ]);
  });

  it('refuses, writing nothing, what the five commands refuse and the checks of the form', async () => {
    const store = await ready();
    await create(store);
    const journal = await kinds(store);
    const stay0 = input.stays[0];
    const stay1 = input.stays[1];
    if (stay0 === undefined || stay1 === undefined) throw new Error('fixture');
    const cases: [Partial<CreateApartmentInput>, object][] = [
      [{ name: 'appartamento nord' }, { reason: 'name-taken' }],
      [
        { name: 'Sud', contract: { ...input.contract, end: ym('2026-01') } },
        { reason: 'contract-months' },
      ],
      [{ name: 'Sud', rooms: ['A', 'a'] }, { reason: 'same-rooms' }],
      [
        { name: 'Sud', stays: [{ ...stay1, from: ym('2026-09') }] },
        { reason: 'stay-outside-contract', room: 'camera 2' },
      ],
      [
        { name: 'Sud', stays: [{ ...stay1, to: ym('2026-10') }] },
        { reason: 'end-before-start', room: 'camera 2' },
      ],
      [
        { name: 'Sud', stays: [{ ...stay1, to: ym('2031-01') }] },
        { reason: 'end-after-contract', room: 'camera 2' },
      ],
      [{ name: 'Sud', stays: [stay1, { ...stay1, room: 'camera 1' }] }, { reason: 'same-person' }],
      [
        { name: 'Sud', stays: [{ ...stay0, who: { name: ' bruno ' } }] },
        { reason: 'person-name-taken', room: 'camera 1' },
      ],
      // From the commands, on the draft: the IBAN is the other apartment's.
      [{ name: 'Sud', stays: [] }, { reason: 'iban-in-use' }],
      [
        { name: 'Sud', account: { bankProfileId: 'nessuna' }, stays: [] },
        { reason: 'unknown-bank-profile' },
      ],
      [
        {
          name: 'Sud',
          account: undefined,
          stays: [stay1, { ...stay0, room: 'camera 2', who: { name: 'Carla' } }],
        },
        { reason: 'beds-conflict', room: 'camera 2', month: '2026-11' },
      ],
      [
        {
          name: 'Sud',
          account: undefined,
          stays: [{ ...stay0, who: { name: 'Carla', card: { idDocument: { number: '' } } } }],
        },
        { reason: 'invalid-card', room: 'camera 1' },
      ],
      [
        { name: 'Sud', account: undefined, stays: [], folders: { billsFolder: '../fuori' } },
        { reason: 'bad-folder' },
      ],
    ];
    for (const [over, refused] of cases) {
      expect(await create(store, over), JSON.stringify(over)).toEqual({
        status: 'refused',
        ...refused,
      });
    }
    expect(await kinds(store)).toEqual(journal);
  });

  it('is undone whole by one undo, which is refused while a later record uses it', async () => {
    const store = await ready();
    const made = await create(store);
    if (made.status !== 'created') throw new Error('not created');
    const anna = (await loadAll(store, 'tenant', TenantSchema)).records.find(
      (t) => t.name === 'Anna',
    );
    const [account] = (await loadAll(store, 'account', AccountSchema)).records;
    const later: [string, Record<string, unknown>][] = [
      [
        'payment',
        {
          apartmentId: 'n-1',
          tenantId: anna?.id,
          date: '2026-10-05',
          amount: 45000,
          confirmed: true,
          kind: 'canone',
          source: 'manual',
        },
      ],
      [
        'transaction',
        {
          apartmentId: 'n-1',
          accountId: account?.id,
          date: '2026-10-05',
          amount: 45000,
          description: 'Bonifico',
          statementHash: 'h',
        },
      ],
      [
        'bill',
        {
          apartmentId: 'n-1',
          category: 'elettricita',
          supplier: 'Fornitore Luce',
          number: '1',
          issueDate: '2026-11-01',
          dueDate: '2026-11-20',
          periodStart: '2026-10-01',
          periodEnd: '2026-10-31',
          amount: 9846,
          includedInConguaglio: true,
          sharedWithTenants: true,
        },
      ],
      [
        'tenantRecovery',
        {
          apartmentId: 'n-1',
          instalmentId: 'str-1',
          amount: 15000,
          shares: [{ tenantId: 'ten-old', amount: 15000 }],
          status: 'da-recuperare',
        },
      ],
    ];
    const newId = ids('l');
    for (const [kind, fields] of later) {
      const id = `${kind}-later`;
      const write = await commitChange(
        store,
        {
          profileId: 'p1',
          kind: 'test.write',
          summary: 's',
          changes: [
            { path: recordPath(kind as never, id), after: { id, v: 1, rev: 1, ...fields } },
          ],
        },
        clock,
        newId,
      );
      expect(await undoByHand(store, made.operationId, 'p1', clock, newId), kind).toMatchObject({
        status: 'refused',
        reason: 'blocked',
      });
      await undoByHand(store, write.id, 'p1', clock, newId);
    }
    expect(await undoByHand(store, made.operationId, 'p1', clock, newId)).toMatchObject({
      status: 'undone',
    });
    for (const kind of ['apartment', 'account', 'contract', 'tenancy', 'tenantCard'] as const) {
      expect(await store.list(`_app/dati/${kind}`), kind).not.toEqual([]);
    }
    expect((await loadAll(store, 'apartment', ApartmentSchema)).records).toEqual([]);
    expect((await loadAll(store, 'tenancy', TenancySchema)).records).toEqual([]);
    expect((await loadAll(store, 'tenant', TenantSchema)).records.map((t) => t.name)).toEqual([
      'Bruno',
    ]);
    expect((await loadAll(store, 'tenantCard', TenantCardSchema)).records).toEqual([]);
  });
});
