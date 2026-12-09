import { describe, expect, it } from 'vitest';
import {
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  TenantSchema,
  closePeriod,
  commitChange,
  excelFilePath,
  loadAll,
  recordPath,
  saveTenantRecovery,
  setContractRent,
} from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import {
  addTenant,
  createApartment,
  editChoices,
  moveRecovery,
  periodChange,
  periodInUseText,
  saveApartmentEdit,
  saveTenantEdit,
  tenantEditChoices,
} from '../src/apartment-new-data';
import { recentOperations, undoAll, undoAutomatic, undoWrote } from '../src/notifications';
import type { ApartmentEdit, NewApartment } from '../src/apartment-new-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';

const io = (t: TrialFolder) => ({
  store: t.store,
  readPdf: t.readPdf,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const euro = (n: number) => n as Cents;
const month = (m: string) => m as YearMonth;
const flat: NewApartment = {
  name: 'Casa da correggere',
  locatore: 'user1',
  address: 'Indirizzo vecchio',
  rooms: [
    {
      name: 'camera 1',
      tenant: {
        who: { name: 'Persona uno' },
        from: month('2026-10'),
        rent: euro(40000),
        forfait: euro(0),
      },
    },
    { name: 'camera 2' },
  ],
  startMonth: 10,
  condoDifferenceTo: 'owner',
  contract: { type: '1+1', start: month('2026-10'), end: month('2027-09'), settlement: 'annuale' },
};

async function withFlat() {
  const t = await openTrialFolder();
  expect((await createApartment(io(t), flat)).ok).toBe(true);
  const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.name === flat.name,
  );
  if (apartment === undefined) throw new Error('not created');
  return { t, id: apartment.id };
}
const contractOf = async (t: TrialFolder, apartmentId: string) =>
  (await loadAll(t.store, 'contract', ContractSchema)).records.filter(
    (c) => c.apartmentId === apartmentId,
  );
const edit = (over: Partial<ApartmentEdit> = {}): ApartmentEdit => ({
  address: 'Indirizzo vecchio',
  locatore: 'user1',
  rooms: ['camera 1', 'camera 2'],
  startMonth: 10,
  condoDifferenceTo: 'owner',
  contract: { type: '1+1', start: month('2026-10'), end: month('2027-09'), settlement: 'annuale' },
  confirmed: false,
  ...over,
});

describe('changing an apartment after it was made (plan 69)', () => {
  it('gives the form what is saved: the apartment, its latest contract, the rooms in use', async () => {
    const { t, id } = await withFlat();
    const choices = await editChoices(t.store, id);
    expect(choices?.apartment).toMatchObject({
      name: 'Casa da correggere',
      address: 'Indirizzo vecchio',
      locatore: 'user1',
      rooms: ['camera 1', 'camera 2'],
      startMonth: 10,
      condoDifferenceTo: 'owner',
    });
    expect(choices?.contract).toMatchObject({ start: '2026-10', end: '2027-09' });
    expect(choices?.busyRooms).toEqual(['camera 1']);
    expect(choices?.people.map((p) => p.name)).toContain('Persona uno');
    expect(await editChoices(t.store, 'nessuno')).toBeUndefined();
  });

  it('corrects the contract and the address, keeping the rest of the contract', async () => {
    const { t, id } = await withFlat();
    const [before] = await contractOf(t, id);
    const out = await saveApartmentEdit(
      io(t),
      id,
      edit({
        address: 'Indirizzo nuovo',
        contract: {
          type: '3+2',
          start: month('2025-10'),
          end: month('2027-09'),
          settlement: 'annuale',
        },
      }),
    );
    expect(out).toMatchObject({ ok: true, text: 'Modifiche salvate. Si annullano da Notifiche.' });
    const [after] = await contractOf(t, id);
    expect(after).toMatchObject({ id: before?.id, type: '3+2', start: '2025-10' });
    const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    expect(apartment?.address).toBe('Indirizzo nuovo');
    // R518 (answer 26): both writes go with the message; its «Annulla» takes both back.
    expect(out.ok && out.undo?.length).toBe(2);
    const back = await undoAll(
      (op) => undoAutomatic(t.store, op, io(t)),
      out.ok ? (out.undo ?? []) : [],
    );
    expect(back).toEqual({
      text: 'Annullato: i dati sono tornati com’erano prima, o non ci sono più.',
      wrote: true,
    });
    const [again] = await contractOf(t, id);
    expect(again).toMatchObject({ type: before?.type, start: before?.start });
    // Once more: refused, said, nothing written.
    expect(
      (await undoAll((op) => undoAutomatic(t.store, op, io(t)), out.ok ? (out.undo ?? []) : []))
        .wrote,
    ).toBe(false);
  });

  it('says when nothing changed', async () => {
    const { t, id } = await withFlat();
    expect(await saveApartmentEdit(io(t), id, edit())).toEqual({
      ok: true,
      text: 'Niente da salvare: i dati sono già questi.',
    });
  });

  it('asks to confirm new beds, then saves them', async () => {
    const { t, id } = await withFlat();
    const three = edit({ rooms: ['camera 1', 'camera 2', 'camera 3'] });
    expect(await saveApartmentEdit(io(t), id, three)).toEqual({
      ok: false,
      text: 'Posti letto e inizio dell’annualità cambiano ogni conguaglio: spunta la conferma e salva di nuovo.',
    });
    expect((await saveApartmentEdit(io(t), id, { ...three, confirmed: true })).ok).toBe(true);
    const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    expect(apartment?.posti).toBe(3);
  });

  it('keeps a room with a tenant, and writes nothing', async () => {
    const { t, id } = await withFlat();
    const out = await saveApartmentEdit(
      io(t),
      id,
      edit({ rooms: ['camera 2'], confirmed: true, contract: { ...edit().contract, type: '4+4' } }),
    );
    expect(out).toEqual({
      ok: false,
      text: 'camera 1 ha un inquilino: non si toglie e non cambia nome.',
    });
    const [contract] = await contractOf(t, id);
    expect(contract?.type).toBe('1+1');
  });

  it('refuses a contract that ends before it starts', async () => {
    const { t, id } = await withFlat();
    const out = await saveApartmentEdit(
      io(t),
      id,
      edit({ contract: { ...edit().contract, start: month('2027-10') } }),
    );
    expect(out).toEqual({
      ok: false,
      text: 'Il contratto finisce prima di cominciare: controlla i mesi.',
    });
  });

  it('refuses two rooms with one name', async () => {
    const { t, id } = await withFlat();
    expect(await saveApartmentEdit(io(t), id, edit({ rooms: ['camera 1', 'Camera 1'] }))).toEqual({
      ok: false,
      text: 'Due camere hanno lo stesso nome: cambiane uno.',
    });
  });

  it('takes an emptied address or condominium year away (plan 82, #27)', async () => {
    const { t, id } = await withFlat();
    expect((await saveApartmentEdit(io(t), id, edit({ condoStartMonth: 5 }))).ok).toBe(true);
    expect((await editChoices(t.store, id))?.apartment).toMatchObject({
      address: 'Indirizzo vecchio',
      condoStartMonth: 5,
    });
    const emptied = edit();
    delete emptied.address;
    expect(await saveApartmentEdit(io(t), id, emptied)).toMatchObject({
      ok: true,
      text: 'Modifiche salvate. Si annullano da Notifiche.',
    });
    const after = (await editChoices(t.store, id))?.apartment;
    expect(after).not.toHaveProperty('address');
    expect(after).not.toHaveProperty('condoStartMonth');
    const [op] = (await recentOperations(t.store, 1)).filter((o) => o.undoable);
    expect(undoWrote(await undoAutomatic(t.store, op?.id ?? '', io(t)))).toBe(true);
    expect((await editChoices(t.store, id))?.apartment).toMatchObject({
      address: 'Indirizzo vecchio',
      condoStartMonth: 5,
    });
  });

  it('keeps the condominium year while condominium instalments use it', async () => {
    const { t, id } = await withFlat();
    expect((await saveApartmentEdit(io(t), id, edit({ condoStartMonth: 5 }))).ok).toBe(true);
    await t.store.writeJsonAtomic('_app/dati/instalment/rata-1.json', {
      id: 'rata-1',
      v: 1,
      rev: 1,
      apartmentId: id,
      kind: 'condominio',
      esercizio: '2026-27',
      rateIndex: 1,
      rateCount: 4,
      dueDate: '2026-06-30',
      coversFrom: '2026-05',
      coversTo: '2026-07',
      rata: 30000,
      quotaProprieta: 0,
      conguaglioPrec: 0,
    });
    const said = {
      ok: false,
      text: 'L’esercizio del condominio non si cambia e non si toglie: le rate del condominio lo usano.',
    };
    expect(await saveApartmentEdit(io(t), id, edit())).toEqual(said);
    // Plan 85: nor another month.
    expect(await saveApartmentEdit(io(t), id, edit({ condoStartMonth: 9 }))).toEqual(said);
  });

  it('refuses a new settlement that leaves a recovery without its period (R515)', async () => {
    const { t, id } = await withFlat();
    const recovery = {
      id: 'rec-1',
      v: 1,
      rev: 1,
      apartmentId: id,
      amount: -12000,
      shares: [{ tenantId: 'ten-x', amount: -12000 }],
      status: 'da-recuperare',
      periodLabel: '2026-27',
      date: '2027-01-15',
    };
    await commitChange(
      t.store,
      {
        profileId: t.userId,
        kind: 'test.seed',
        summary: 'Dati di prova.',
        changes: [{ path: recordPath('tenantRecovery', 'rec-1'), after: recovery }],
      },
      t.clock,
      t.newId,
    );
    const quarters = { ...edit().contract, settlement: 'trimestrale' as const };
    expect(await saveApartmentEdit(io(t), id, edit({ contract: quarters }))).toEqual({
      ok: false,
      text: 'Un recupero è legato a «2026-27»: con questa modifica quel periodo non esiste più. Sposta prima i recuperi in un altro periodo.',
    });
    expect((await contractOf(t, id))[0]?.settlement).toBe('annuale');
  });

  it('names the recoveries and the reopened closings of the periods a change takes away', () => {
    expect(
      periodInUseText(
        ['2025-26', '2026-27'],
        ['periodClose/chiusura-x-2025-26', 'tenantRecovery/a', 'tenantRecovery/b'],
      ),
    ).toBe(
      '2 recuperi e una chiusura riaperta sono legati a «2025-26», «2026-27»: con questa modifica quei periodi non esistono più. Sposta prima i recuperi in un altro periodo. Una chiusura tiene il periodo con cui è stata fatta.',
    );
  });

  it('takes the apartment back when the contract is refused', async () => {
    const { t, id } = await withFlat();
    const [contract] = await contractOf(t, id);
    if (contract === undefined) throw new Error('no contract');
    const rent = await setContractRent(
      t.store,
      {
        contractId: contract.id,
        from: month('2027-06'),
        monthlyRent: euro(90000),
        monthlyAdvance: euro(0),
      },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(rent.status).toBe('saved');
    const out = await saveApartmentEdit(
      io(t),
      id,
      edit({ address: 'Indirizzo nuovo', contract: { ...edit().contract, end: month('2027-03') } }),
    );
    expect(out).toEqual({
      ok: false,
      text: 'Ci sono canoni scritti fuori dai nuovi mesi del contratto: correggili prima.',
    });
    const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    expect(apartment?.address).toBe('Indirizzo vecchio');
  });
});

describe('a tenant added to a room (plan 69)', () => {
  const stay = {
    room: 'camera 2',
    who: { name: 'Persona due' },
    from: month('2026-11'),
    rent: euro(35000),
    forfait: euro(2000),
    deposit: euro(70000),
  };

  it('writes the person and the stay, tied to the contract of that month', async () => {
    const { t, id } = await withFlat();
    expect(await addTenant(io(t), id, stay)).toMatchObject({
      ok: true,
      text: 'Persona due è in camera 2. Si annulla da Notifiche.',
    });
    const person = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.name === 'Persona due',
    );
    const [contract] = await contractOf(t, id);
    const tenancy = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
      (x) => x.tenantId === person?.id,
    );
    expect(tenancy).toMatchObject({
      apartmentId: id,
      room: 'camera 2',
      from: '2026-11',
      monthlyRent: 35000,
      monthlyForfait: 2000,
      expectedDeposit: 70000,
    });
    expect(contract?.tenancyIds).toContain(tenancy?.id);
  });

  it('writes the last month when given, and refuses one out of order or after the contract', async () => {
    const { t, id } = await withFlat();
    expect(await addTenant(io(t), id, { ...stay, to: month('2026-10') })).toEqual({
      ok: false,
      text: 'camera 2: l’ultimo mese viene prima del primo.',
    });
    expect(await addTenant(io(t), id, { ...stay, to: month('2027-10') })).toEqual({
      ok: false,
      text: 'camera 2: l’ultimo mese è dopo la fine del contratto.',
    });
    expect((await addTenant(io(t), id, { ...stay, to: month('2027-06') })).ok).toBe(true);
    const tenancy = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
      (x) => x.apartmentId === id && x.room === 'camera 2',
    );
    expect(tenancy).toMatchObject({ from: '2026-11', to: '2027-06' });
  });

  it('refuses a first month out of every contract, a name already known, a full room', async () => {
    const { t, id } = await withFlat();
    expect(await addTenant(io(t), id, { ...stay, from: month('2028-01') })).toEqual({
      ok: false,
      text: 'Il primo mese è fuori dai contratti dell’appartamento.',
    });
    expect(await addTenant(io(t), id, { ...stay, who: { name: 'persona uno' } })).toEqual({
      ok: false,
      text: 'C’è già una persona che si chiama persona uno: sceglila dall’elenco.',
    });
    const full = await addTenant(io(t), id, { ...stay, room: 'camera 1' });
    expect(full.ok).toBe(false);
    expect(full.text).toMatch(/^camera 1: /);
    expect(
      (await loadAll(t.store, 'tenant', TenantSchema)).records.map((p) => p.name),
    ).not.toContain('Persona due');
  });
});

describe('«Modifica» on the page of a tenant (plan 72)', () => {
  async function withTenant() {
    const { t, id } = await withFlat();
    const person = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.name === 'Persona uno',
    );
    if (person === undefined) throw new Error('no tenant');
    const choices = await tenantEditChoices(t.store, id, person.id);
    if (choices === undefined) throw new Error('no choices');
    return { t, id, tenantId: person.id, choices };
  }
  const stayOf = async (t: TrialFolder, tenantId: string) =>
    (await loadAll(t.store, 'tenancy', TenancySchema)).records.find((x) => x.tenantId === tenantId);

  it('gives the form the saved name, stay and personal data', async () => {
    const { t, id, tenantId, choices } = await withTenant();
    expect(choices).toMatchObject({
      tenantId,
      takeover: false,
      rooms: ['camera 1', 'camera 2'],
      busyRooms: [],
      value: {
        name: 'Persona uno',
        room: 'camera 1',
        from: '2026-10',
        rent: 40000,
        forfait: 0,
        card: {},
      },
    });
    expect(await tenantEditChoices(t.store, id, 'nessuno')).toBeUndefined();
  });

  it('saves name, stay and personal data, keeping the rest, and says when nothing changed', async () => {
    const { t, id, tenantId, choices } = await withTenant();
    const out = await saveTenantEdit(io(t), id, tenantId, {
      ...choices.value,
      name: 'Persona uno bis',
      room: 'camera 2',
      to: month('2027-06'),
      rent: euro(42000),
      deposit: euro(80000),
      card: { taxCode: 'CODICE', idDocument: { number: 'N1', expiresOn: '2030-01-31' as ISODate } },
    });
    expect(out).toMatchObject({
      ok: true,
      text: 'Persona uno bis: modifiche salvate. Si annullano da Notifiche.',
    });
    expect(await stayOf(t, tenantId)).toMatchObject({
      room: 'camera 2',
      from: '2026-10',
      to: '2027-06',
      monthlyRent: 42000,
      monthlyForfait: 0,
      expectedDeposit: 80000,
    });
    const again = await tenantEditChoices(t.store, id, tenantId);
    expect(again?.value.name).toBe('Persona uno bis');
    expect(again?.value.card).toEqual({
      taxCode: 'CODICE',
      idDocument: { number: 'N1', expiresOn: '2030-01-31' },
    });
    // The contract still lists the stay.
    expect((await contractOf(t, id))[0]?.tenancyIds).toContain(choices.tenancyId);
    if (again === undefined) throw new Error('gone');
    expect(await saveTenantEdit(io(t), id, tenantId, again.value)).toEqual({
      ok: true,
      text: 'Niente da salvare: i dati sono già questi.',
    });
  });

  it('is taken back from Notifiche, one operation at a time', async () => {
    const { t, id, tenantId, choices } = await withTenant();
    await saveTenantEdit(io(t), id, tenantId, {
      ...choices.value,
      rent: euro(41000),
      card: { residence: 'Residenza' },
    });
    const ops = (await recentOperations(t.store, 2)).filter((o) => o.undoable);
    expect(ops).toHaveLength(2);
    for (const op of ops) {
      expect(undoWrote(await undoAutomatic(t.store, op.id, io(t)))).toBe(true);
    }
    expect((await stayOf(t, tenantId))?.monthlyRent).toBe(40000);
    expect((await tenantEditChoices(t.store, id, tenantId))?.value.card).toEqual({});
  });

  it('refuses a known name, months out of the contract, emptied personal data', async () => {
    const { t, id, tenantId, choices } = await withTenant();
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2026-11'),
          rent: euro(35000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    expect(
      await saveTenantEdit(io(t), id, tenantId, { ...choices.value, name: 'persona due' }),
    ).toEqual({
      ok: false,
      text: 'C’è già una persona che si chiama persona due: scegli un altro nome.',
    });
    expect(
      await saveTenantEdit(io(t), id, tenantId, { ...choices.value, from: month('2026-09') }),
    ).toEqual({ ok: false, text: 'Il primo mese è fuori dal contratto di questa presenza.' });
    expect(
      await saveTenantEdit(io(t), id, tenantId, { ...choices.value, to: month('2027-10') }),
    ).toEqual({ ok: false, text: 'camera 1: l’ultimo mese è dopo la fine del contratto.' });
    const busy = await saveTenantEdit(io(t), id, tenantId, { ...choices.value, room: 'camera 2' });
    expect(busy.ok).toBe(false);
    expect(
      (await saveTenantEdit(io(t), id, tenantId, { ...choices.value, card: { residence: 'R' } }))
        .ok,
    ).toBe(true);
    expect(await saveTenantEdit(io(t), id, tenantId, { ...choices.value, card: {} })).toEqual({
      ok: false,
      text: 'I dati personali non si possono togliere tutti: lascia almeno un campo.',
    });
  });

  it('takes the name back when the stay is refused', async () => {
    const { t, id, tenantId, choices } = await withTenant();
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2026-11'),
          rent: euro(35000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    const out = await saveTenantEdit(io(t), id, tenantId, {
      ...choices.value,
      name: 'Nome nuovo',
      room: 'camera 2',
    });
    expect(out.ok).toBe(false);
    expect(
      (await loadAll(t.store, 'tenant', TenantSchema)).records.find((p) => p.id === tenantId)?.name,
    ).toBe('Persona uno');
  });
});

describe('«Modifica» of a tenant in a closed settlement period (R493)', () => {
  it('says which period to reopen, and leaves the name as it was', async () => {
    const t = await openTrialFolder();
    const closed = await closePeriod(
      t.store,
      { apartmentId: 'demo-1', periodLabel: '2025-26' },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(closed.status).toBe('closed');
    const stay = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
      (s) => s.apartmentId === 'demo-1' && s.from <= '2026-09',
    );
    if (stay === undefined) throw new Error('no stay in the closed period');
    const choices = await tenantEditChoices(t.store, 'demo-1', stay.tenantId);
    if (choices === undefined) throw new Error('no choices');
    const before = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.id === stay.tenantId,
    )?.name;
    const out = await saveTenantEdit(io(t), 'demo-1', stay.tenantId, {
      ...choices.value,
      name: 'Nome cambiato',
      rent: (choices.value.rent + 100) as Cents,
    });
    expect(out.ok).toBe(false);
    // Plan 88, R1-I4: the apartment by its name, never a path or a command of the command line.
    const name = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === 'demo-1',
    )?.name;
    expect(out.text).toBe(
      `Il conguaglio 2025-26 di ${name ?? ''} è chiuso: per questa modifica riaprilo con «Riapri il conguaglio» nella scheda Conguaglio.`,
    );
    expect(
      (await loadAll(t.store, 'tenant', TenantSchema)).records.find((p) => p.id === stay.tenantId)
        ?.name,
    ).toBe(before);
  });
});

describe('a change of the settlement periods says what depends on them (R518, answer 25)', () => {
  it('lists the recovery of a period that goes, moves it, then the change goes through', async () => {
    const { t, id } = await withFlat();
    const tenantId = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
      (x) => x.apartmentId === id,
    )?.tenantId;
    if (tenantId === undefined) throw new Error('no tenant');
    const recovery = {
      id: 'rec-1',
      apartmentId: id,
      amount: euro(-5000),
      shares: [{ tenantId, amount: euro(-5000) }],
      status: 'da-recuperare' as const,
      periodLabel: '2026-27',
      date: '2026-11-15' as ISODate,
    };
    expect(await saveTenantRecovery(t.store, recovery, t.userId, t.clock, t.newId)).toMatchObject({
      status: 'saved',
    });
    // The same periods: nothing to say.
    expect(await periodChange(io(t), id, edit())).toBeUndefined();
    const halves = edit({
      contract: { ...edit().contract, settlement: 'semestrale' },
    });
    expect(await periodChange(io(t), id, halves)).toEqual({
      blocking: true,
      recoveries: [
        {
          id: 'rec-1',
          periodLabel: '2026-27',
          lost: true,
          text: 'Recupero di - € 50,00 del 15/11/2026, nel periodo «2026-27»',
        },
      ],
      closings: [],
      files: [],
      periods: ['2026-27, 1° semestre', '2026-27, 2° semestre'],
    });
    expect(await saveApartmentEdit(io(t), id, halves)).toMatchObject({ ok: false });
    const moved = await moveRecovery(io(t), 'rec-1', '2026-27, 1° semestre');
    expect(moved).toMatchObject({
      ok: true,
      text: 'Recupero spostato in «2026-27, 1° semestre». Si annulla da Notifiche.',
    });
    expect(moved.ok && moved.undo?.length).toBe(1);
    expect(await periodChange(io(t), id, halves)).toBeUndefined();
    expect(await saveApartmentEdit(io(t), id, halves)).toMatchObject({ ok: true });
  });

  it('a new start of the lease year names the Excel files made and the year folders, which stay', async () => {
    const { t, id } = await withFlat();
    const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    if (apartment === undefined) throw new Error('no apartment');
    const excel = excelFilePath(apartment, { label: '2026-27' });
    expect(await t.store.writeNewFile(excel, new Uint8Array([1]))).toBe('written');
    const change = await periodChange(io(t), id, edit({ startMonth: 1 }));
    expect(change).toMatchObject({ blocking: false, recoveries: [], files: [excel] });
    expect(change?.periods).toEqual(['2026-27', '2027-28']);
  });
});
