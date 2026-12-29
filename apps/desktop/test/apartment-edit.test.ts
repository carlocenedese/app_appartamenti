import { describe, expect, it, vi } from 'vitest';
import { apartmentEditPanel, contractNewPanel } from '../src/apartment-new';
import {
  ApartmentSchema,
  ClosedPeriodError,
  ContractSchema,
  readJournal,
  refuseClosedPeriodUndo,
  TenancySchema,
  TenantRecoverySchema,
  TenantSchema,
  closePeriod,
  isoDate,
  reopenPeriod,
  commitChange,
  excelFilePath,
  loadAll,
  recordPath,
  saveApartment,
  saveTenantRecovery,
  endTenancy,
  setContractRent,
} from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import {
  addContract,
  addTenant,
  contractNewCheck,
  createApartment,
  apartmentEditActions,
  editChoices,
  periodChange,
  periodInUseText,
  saveApartmentEdit,
  saveTenantEdit,
  tenantEditChoices,
} from '../src/apartment-new-data';
import {
  recentOperations,
  undoAll,
  undoAutomatic,
  undoToast,
  undoWrote,
} from '../src/notifications';
import type { ApartmentEdit, NewApartment } from '../src/apartment-new-data';
import { openTrialFolder } from '../src/trial-folder';
import { loadSettlementData, periodsOf } from '../src/settlement-data';
import { loadRentData } from '../src/rent-data';
import type { TrialFolder } from '../src/trial-folder';

const io = (t: TrialFolder) => ({
  store: t.store,
  readPdf: t.readPdf,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const euro = (n: number) => n as Cents;
const noChange = () => Promise.resolve(undefined);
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
    expect(out).toEqual({
      ok: true,
      text: 'Modifiche salvate. Si annullano da Cronologia.',
      // Plan 93 (answer 20 of user1): the periods, the apartment and the contract, one operation.
      undo: [expect.any(String)],
    });
    const [after] = await contractOf(t, id);
    expect(after).toMatchObject({ id: before?.id, type: '3+2', start: '2025-10' });
    const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    expect(apartment?.address).toBe('Indirizzo nuovo');
    // R518 (answer 26): the write goes with the message; its «Annulla» takes it all back. Plan 93:
    // the months of the contract with the moves (R518 I1), the apartment and the rest, one
    // operation, one row of Cronologia.
    expect(out.ok && out.undo?.length).toBe(1);
    expect((await recentOperations(t.store, 1))[0]).toMatchObject({
      summary: 'Appartamento modificato.',
      undoable: true,
    });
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

  it('opens an apartment saved before the question with the difference to the tenants (R190)', async () => {
    // The core reads a missing `condoDifferenceTo` as `tenants`: the form must show the same, or
    // «Salva le modifiche» with nothing changed would move the difference to the owner.
    const t = await openTrialFolder();
    const saved = async () =>
      (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find((a) => a.id === 'demo-1');
    expect((await saved())?.condoDifferenceTo).toBeUndefined();
    const choices = await editChoices(t.store, 'demo-1');
    if (choices?.contract === undefined) throw new Error('no contract');
    expect(choices.apartment.condoDifferenceTo).toBe('tenants');
    const a = choices.apartment;
    const { type, start, end, settlement } = choices.contract;
    const same: ApartmentEdit = {
      locatore: a.locatore,
      rooms: a.rooms,
      startMonth: a.startMonth,
      ...(a.condoStartMonth === undefined ? {} : { condoStartMonth: a.condoStartMonth }),
      condoDifferenceTo: a.condoDifferenceTo,
      contract: { type, start, end, settlement },
      confirmed: false,
    };
    // The save may write other defaults of the form (the names of the rooms), never this answer.
    expect((await saveApartmentEdit(io(t), 'demo-1', same)).ok).toBe(true);
    expect((await saved())?.condoDifferenceTo).toBeUndefined();
    expect((await saveApartmentEdit(io(t), 'demo-1', same)).text).toBe(
      'Niente da salvare: i dati sono già questi.',
    );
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
    expect(await saveApartmentEdit(io(t), id, emptied)).toEqual({
      ok: true,
      text: 'Modifiche salvate. Si annullano da Cronologia.',
      undo: [expect.any(String)],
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
      text: 'Un recupero è legato a «2026-27»: con questa modifica quel periodo cambia o non esiste più. Scegli per i recuperi uno dei periodi nuovi.',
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
      '2 recuperi e una chiusura sono legati a «2025-26», «2026-27»: con questa modifica quei periodi cambiano o non esistono più. Scegli per i recuperi uno dei periodi nuovi. Una chiusura tiene il periodo con cui è stata fatta: finché c’è, i periodi di conguaglio restano questi.',
    );
  });

  it('writes nothing when the contract is refused', async () => {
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

describe('the cadastral data in «Modifica» (plan 93, answer of user1 of 10 Dec 2026)', () => {
  const cadastreOf = async (t: TrialFolder, id: string) =>
    (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find((a) => a.id === id)
      ?.cadastre;

  it('opens with every unit and saves them all in the one operation (user1, 16 Dec 2026)', async () => {
    const { t, id } = await withFlat();
    const units = [
      { sheet: '00', parcel: '000', sub: '0' },
      { sheet: '00', parcel: '000', sub: '1' },
    ];
    expect(
      (await saveApartment(t.store, { id, cadastre: units }, t.userId, t.clock, t.newId)).status,
    ).toBe('updated');
    expect((await editChoices(t.store, id))?.apartment.cadastre).toEqual(units);
    const changed = [{ sheet: '00', parcel: '000', sub: '2' }, units[1], units[0]];
    const out = await saveApartmentEdit(io(t), id, edit({ cadastre: changed as never }));
    expect(out).toMatchObject({ ok: true, undo: [expect.any(String)] });
    expect(await cadastreOf(t, id)).toEqual(changed);
    const [op] = await recentOperations(t.store, 1);
    expect(op).toMatchObject({ summary: 'Appartamento modificato.' });
    // Emptied: the field goes.
    expect((await saveApartmentEdit(io(t), id, edit())).ok).toBe(true);
    expect(await cadastreOf(t, id)).toBeUndefined();
  });
});

describe('the codes of the utilities in «Modifica» (R571)', () => {
  // Fake codes only.
  const POD = 'IT001E00000000';
  const PDR = '00000000000000';
  const codesOf = async (t: TrialFolder, id: string) =>
    (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find((a) => a.id === id)
      ?.supplyCodes;

  it('lists them; «Togli» and «Salva» take one away, and «Annulla» brings it back', async () => {
    const { t, id } = await withFlat();
    expect((await editChoices(t.store, id))?.apartment.supplyCodes).toBeUndefined();
    await saveApartment(t.store, { id, supplyCodes: [POD, PDR] }, t.userId, t.clock, t.newId);
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    expect(choices.apartment.supplyCodes).toEqual([POD, PDR]);
    const toast = vi.fn();
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    outlet.append(
      apartmentEditPanel(
        choices,
        { ...apartmentEditActions(io(t), id), toast, reload: vi.fn() },
        vi.fn(),
      ),
    );
    const list = outlet.querySelector('ul[aria-label="Codici delle utenze"]');
    expect(
      [...(list?.querySelectorAll('li') ?? [])].map((li) => li.firstChild?.textContent),
    ).toEqual([POD, PDR]);
    // The trash with its tooltip (R602).
    expect(
      outlet.querySelector(`button[aria-label="Togli il codice ${PDR}"] .icon-trash`),
    ).not.toBeNull();
    outlet.querySelector<HTMLButtonElement>(`button[aria-label="Togli il codice ${PDR}"]`)?.click();
    expect(list?.querySelectorAll('li')).toHaveLength(1);
    expect(document.activeElement?.getAttribute('aria-label')).toBe(`Togli il codice ${POD}`);
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Salva le modifiche')
      ?.click();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith(
        'Modifiche salvate. Si annullano da Cronologia.',
        expect.any(Array),
      ),
    );
    expect(await codesOf(t, id)).toEqual([POD]);
    const undo = toast.mock.lastCall?.[1] as string[];
    const said = await undoAll((op) => undoAutomatic(t.store, op, io(t)), undo);
    expect(said.wrote).toBe(true);
    expect(await codesOf(t, id)).toEqual([POD, PDR]);
  });

  it('says when none is known, and saves nothing when none was taken away', async () => {
    const { t, id } = await withFlat();
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    const panel = apartmentEditPanel(
      choices,
      { ...apartmentEditActions(io(t), id), toast: vi.fn(), reload: vi.fn() },
      vi.fn(),
    );
    expect(panel.textContent).toContain('Nessun codice: Robin impara il POD o il PDR');
    expect((await saveApartmentEdit(io(t), id, edit())).text).toBe(
      'Niente da salvare: i dati sono già questi.',
    );
  });

  it('takes the last one away, and keeps one a shared utility uses', async () => {
    const { t, id } = await withFlat();
    await saveApartment(t.store, { id, supplyCodes: [POD] }, t.userId, t.clock, t.newId);
    expect((await saveApartmentEdit(io(t), id, edit({ removedCodes: [POD] }))).ok).toBe(true);
    expect(await codesOf(t, id)).toBeUndefined();
    await saveApartment(t.store, { id, supplyCodes: [POD] }, t.userId, t.clock, t.newId);
    await commitChange(
      t.store,
      {
        profileId: t.userId,
        kind: 'supply.link',
        summary: 'Utenza di prova',
        changes: [
          {
            path: recordPath('supply', 'sup-r571'),
            before: undefined,
            after: {
              id: 'sup-r571',
              v: 1,
              rev: 1,
              label: 'Luce',
              apartments: [{ apartmentId: id, weight: 10000 }],
              supplyCodes: [POD],
            },
          },
        ],
      },
      t.clock,
      t.newId,
    );
    expect(await saveApartmentEdit(io(t), id, edit({ removedCodes: [POD] }))).toEqual({
      ok: false,
      text: `Il codice ${POD} è di un’utenza collegata all’appartamento: resta finché l’utenza lo usa.`,
    });
    expect(await codesOf(t, id)).toEqual([POD]);

    // On screen, the refused code comes back in the list.
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    outlet.append(
      apartmentEditPanel(
        choices,
        { ...apartmentEditActions(io(t), id), toast: vi.fn(), reload: vi.fn() },
        vi.fn(),
      ),
    );
    outlet.querySelector<HTMLButtonElement>(`button[aria-label="Togli il codice ${POD}"]`)?.click();
    expect(outlet.querySelectorAll('ul[aria-label="Codici delle utenze"] li')).toHaveLength(0);
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Salva le modifiche')
      ?.click();
    await vi.waitFor(() =>
      expect(outlet.querySelectorAll('ul[aria-label="Codici delle utenze"] li')).toHaveLength(1),
    );
  });

  it('says the refusal without a code when none can be named', async () => {
    const { t, id } = await withFlat();
    await saveApartment(t.store, { id, supplyCodes: [POD] }, t.userId, t.clock, t.newId);
    // A utility whose code the apartment does not have (written by hand, outside Robin).
    await t.store.writeJsonAtomic(recordPath('supply', 'sup-altro'), {
      id: 'sup-altro',
      v: 1,
      rev: 1,
      label: 'Gas',
      apartments: [{ apartmentId: id, weight: 10000 }],
      supplyCodes: [PDR],
    });
    expect(await saveApartmentEdit(io(t), id, edit({ removedCodes: [POD] }))).toEqual({
      ok: false,
      text: 'Un codice è di un’utenza collegata all’appartamento: resta finché l’utenza lo usa.',
    });
  });

  it('keeps a code learned while the panel was open (another computer)', async () => {
    const { t, id } = await withFlat();
    await saveApartment(t.store, { id, supplyCodes: [POD] }, t.userId, t.clock, t.newId);
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    const toast = vi.fn();
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    outlet.append(
      apartmentEditPanel(
        choices,
        { ...apartmentEditActions(io(t), id), toast, reload: vi.fn() },
        vi.fn(),
      ),
    );
    // Learned meanwhile, after the panel drew its list.
    await saveApartment(t.store, { id, supplyCodes: [POD, PDR] }, t.userId, t.clock, t.newId);
    outlet.querySelector<HTMLButtonElement>(`button[aria-label="Togli il codice ${POD}"]`)?.click();
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Salva le modifiche')
      ?.click();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith(
        'Modifiche salvate. Si annullano da Cronologia.',
        expect.any(Array),
      ),
    );
    expect(await codesOf(t, id)).toEqual([PDR]);
  });
});

describe('«Nuovo contratto» after the end of the latest (R549)', () => {
  // A 3+2 from April: its end cuts the lease year 2026-27, from October.
  const threeTwo = async () => {
    const t = await openTrialFolder();
    const input: NewApartment = {
      ...flat,
      contract: {
        type: '3+2',
        start: month('2022-04'),
        end: month('2027-03'),
        settlement: 'annuale',
      },
    };
    expect((await createApartment(io(t), input)).ok).toBe(true);
    const id = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.name === flat.name,
    )?.id;
    if (id === undefined) throw new Error('not created');
    return { t, id };
  };
  const fourFour = { type: '4+4' as const, start: month('2027-04'), end: month('2035-03') };

  it('adds it with the settlement of the latest, the old one as it was, undone from Cronologia', async () => {
    const { t, id } = await threeTwo();
    const [old] = await contractOf(t, id);
    const out = await addContract(io(t), id, fourFour);
    expect(out).toEqual({
      ok: true,
      text: 'Contratto aggiunto. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    const both = await contractOf(t, id);
    expect(both).toHaveLength(2);
    expect(both.find((c) => c.id === old?.id)).toEqual(old);
    expect(both.find((c) => c.id !== old?.id)).toMatchObject({
      ...fourFour,
      settlement: 'annuale',
    });
    expect((await recentOperations(t.store, 1))[0]).toMatchObject({
      summary: 'Contratto aggiunto.',
      undoable: true,
    });
    // «Modifica» corrects the new one, the latest.
    expect((await editChoices(t.store, id))?.contract).toMatchObject(fourFour);
    const back = await undoAll(
      (op) => undoAutomatic(t.store, op, io(t)),
      out.ok ? (out.undo ?? []) : [],
    );
    expect(back.wrote).toBe(true);
    expect(await contractOf(t, id)).toEqual([old]);
    expect((await editChoices(t.store, id))?.contract?.id).toBe(old?.id);
  });

  it('refuses one sharing a month with a contract, and one out of order, writing nothing', async () => {
    const { t, id } = await threeTwo();
    expect(await addContract(io(t), id, { ...fourFour, start: month('2027-03') })).toEqual({
      ok: false,
      text: 'Il contratto si sovrappone a quello dal 04/2022 al 03/2027: il primo mese deve essere dopo 03/2027.',
    });
    expect(
      await addContract(io(t), id, { ...fourFour, start: month('2028-04'), end: month('2028-03') }),
    ).toEqual({ ok: false, text: 'L’ultimo mese viene prima del primo.' });
    expect(await contractOf(t, id)).toHaveLength(1);
  });

  it('over a later contract says only the months in common (review R549)', async () => {
    const { t, id } = await threeTwo();
    expect((await addContract(io(t), id, fourFour)).ok).toBe(true);
    // Before the first contract and into it: the months in common, not «dopo».
    expect(
      await addContract(io(t), id, { type: '1+1', start: month('2021-04'), end: month('2022-06') }),
    ).toEqual({
      ok: false,
      text: 'Il contratto si sovrappone a quello dal 04/2022 al 03/2027 nei mesi dal 04/2022 al 06/2022.',
    });
    expect(await contractOf(t, id)).toHaveLength(2);
  });

  it('refuses one in the months of a closed period, the closing as it was (review R549)', async () => {
    const t = await openTrialFolder();
    const q = { apartmentId: 'demo-1', periodLabel: '2025-26' };
    expect((await closePeriod(t.store, q, t.userId, t.clock, t.newId)).status).toBe('closed');
    const before = await contractOf(t, 'demo-1');
    expect(
      await addContract(io(t), 'demo-1', {
        type: '1+1',
        start: month('2026-01'),
        end: month('2026-06'),
      }),
    ).toEqual({
      ok: false,
      text: 'Il contratto si sovrappone a quello dal 10/2025 al 09/2027: il primo mese deve essere dopo 09/2027.',
    });
    expect(await contractOf(t, 'demo-1')).toEqual(before);
    const settlement = await loadSettlementData(t.store, {
      apartmentId: 'demo-1',
      today: '2026-12-16' as ISODate,
      periodLabel: '2025-26',
    });
    expect(settlement.status).toBe('loaded');
  });

  it('«Modifica» never moves the latest contract onto the one before (review R549)', async () => {
    const { t, id } = await threeTwo();
    expect((await addContract(io(t), id, fourFour)).ok).toBe(true);
    const out = await saveApartmentEdit(
      io(t),
      id,
      edit({ contract: { ...fourFour, start: month('2027-01'), settlement: 'annuale' } }),
    );
    expect(out).toEqual({
      ok: false,
      text: 'Il contratto si sovrappone a quello dal 04/2022 al 03/2027: il primo mese deve essere dopo 03/2027.',
    });
    expect((await editChoices(t.store, id))?.contract).toMatchObject(fourFour);
    // Its own months may still change.
    const later = await saveApartmentEdit(
      io(t),
      id,
      edit({ contract: { ...fourFour, end: month('2031-03'), settlement: 'annuale' } }),
    );
    expect(later.ok).toBe(true);
  });

  it('splits the lease year at the change of contract when the tenants change (R550)', async () => {
    const { t, id } = await threeTwo();
    expect((await addContract(io(t), id, fourFour)).ok).toBe(true);
    const contracts = await contractOf(t, id);
    const tenancies = (await loadAll(t.store, 'tenancy', TenancySchema)).records;
    const periods = periodsOf(contracts, { month: 10, day: 1 }, tenancies);
    // Persona uno's stay ends with the first contract, nobody is in April: two parts.
    expect(periods.filter((p) => p.label.startsWith('2026-27'))).toEqual([
      {
        label: '2026-27, fino a marzo',
        from: '2026-10',
        to: '2027-03',
        settlement: 'annuale',
        split: { of: '2026-27', kind: 'until' },
      },
      {
        label: '2026-27, da aprile',
        from: '2027-04',
        to: '2027-09',
        settlement: 'annuale',
        split: { of: '2026-27', kind: 'from' },
      },
    ]);
    expect(periods[0]?.label).toBe('2021-22');
    expect(periods.at(-1)?.label).toBe('2034-35');
    for (const periodLabel of ['2026-27, fino a marzo', '2026-27, da aprile']) {
      const part = await loadSettlementData(t.store, {
        apartmentId: id,
        today: '2026-12-16' as ISODate,
        periodLabel,
      });
      expect(part.status).toBe('loaded');
      if (part.status !== 'loaded') throw new Error(part.status);
      // The Conguaglio select offers both parts.
      expect(part.periods.map((p) => p.label)).toContain('2026-27, da aprile');
      expect(part.periods.map((p) => p.label)).not.toContain('2026-27');
    }
    // Persona uno stays on: the stay of the old contract ends in March, a new one starts in April
    // with «Aggiungi inquilino». The tenants do not change, the lease year is one again (R550).
    const stay = tenancies.find((x) => x.apartmentId === id);
    if (stay === undefined) throw new Error('no stay');
    expect(
      await endTenancy(
        t.store,
        { tenancyId: stay.id, lastMonth: month('2027-03') },
        t.userId,
        t.clock,
        t.newId,
      ),
    ).toMatchObject({ status: 'saved' });
    const again = await addTenant(io(t), id, {
      room: 'camera 1',
      who: { tenantId: stay.tenantId },
      from: month('2027-04'),
      rent: euro(40000),
      forfait: euro(0),
    });
    expect(again.ok).toBe(true);
    const one = periodsOf(
      await contractOf(t, id),
      { month: 10, day: 1 },
      (await loadAll(t.store, 'tenancy', TenancySchema)).records,
    );
    expect(one.filter((p) => p.label.startsWith('2026-27'))).toEqual([
      { label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' },
    ]);
    const whole = await loadSettlementData(t.store, {
      apartmentId: id,
      today: '2026-12-16' as ISODate,
      periodLabel: '2026-27',
    });
    expect(whole.status).toBe('loaded');
    // The years of one contract only are computed as before.
    for (const periodLabel of ['2025-26', '2027-28']) {
      const other = await loadSettlementData(t.store, {
        apartmentId: id,
        today: '2026-12-16' as ISODate,
        periodLabel,
      });
      expect(other.status).toBe('loaded');
    }
  });

  it('keeps the lease years of Affitti whole across two consecutive contracts', async () => {
    const { t, id } = await threeTwo();
    expect((await addContract(io(t), id, fourFour)).ok).toBe(true);
    const rent = await loadRentData(t.store, { apartmentId: id, today: '2026-12-16' });
    if (rent.status !== 'loaded') throw new Error(rent.status);
    expect(rent.years).toHaveLength(14);
    expect(rent.grid.label).toBe('2026-27');
    // The stay of the first contract, without a last month, ends with it (review R549).
    const row = rent.grid.rows.find((r) => r.name === 'Persona uno');
    expect(row?.months.slice(0, 6)).not.toContain('absent');
    expect(row?.months.slice(6)).toEqual(Array(6).fill('absent'));
    const later = await loadRentData(t.store, {
      apartmentId: id,
      today: '2026-12-16',
      label: '2030-31',
    });
    if (later.status !== 'loaded') throw new Error(later.status);
    expect(later.grid.rows).toEqual([]);
  });

  it('computes every year when the new contract starts with a lease year', async () => {
    const t = await openTrialFolder();
    const input: NewApartment = {
      ...flat,
      rooms: [{ name: 'camera 1' }, { name: 'camera 2' }],
      contract: {
        type: '3+2',
        start: month('2021-10'),
        end: month('2026-09'),
        settlement: 'annuale',
      },
    };
    expect((await createApartment(io(t), input)).ok).toBe(true);
    const id =
      (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
        (a) => a.name === flat.name,
      )?.id ?? '';
    const next = { type: '4+4' as const, start: month('2026-10'), end: month('2034-09') };
    expect((await addContract(io(t), id, next)).ok).toBe(true);
    for (const periodLabel of ['2025-26', '2026-27']) {
      const data = await loadSettlementData(t.store, {
        apartmentId: id,
        today: '2026-12-16' as ISODate,
        periodLabel,
      });
      expect(data.status).toBe('loaded');
    }
  });

  it('the panel proposes the month after the end, and adds what is typed (R549)', async () => {
    const { t, id } = await threeTwo();
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    const toast = vi.fn();
    const add = vi.fn((input: Parameters<typeof addContract>[2]) => addContract(io(t), id, input));
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    outlet.append(
      contractNewPanel(
        choices,
        { add, check: (input) => contractNewCheck(io(t), id, input), toast, reload: vi.fn() },
        vi.fn(),
      ),
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('Nuovo contratto · Casa da correggere');
    const field = (sel: string) => outlet.querySelector<HTMLInputElement>(sel);
    expect(field('#altro-contratto-inizio')?.value).toBe('04/2027');
    expect(field('#altro-contratto-fine')?.value).toBe('');
    const type = outlet.querySelector<HTMLSelectElement>('#altro-contratto');
    if (type === null) throw new Error('no type');
    expect(type.value).toBe('');
    const save = () =>
      [...outlet.querySelectorAll('button')]
        .find((b) => b.textContent === 'Aggiungi contratto')
        ?.click();
    type.value = '4+4';
    const last = field('#altro-contratto-fine');
    if (last === null) throw new Error('no end');
    last.value = '03/2027';
    save();
    expect(outlet.textContent).toContain('L’ultimo mese viene prima del primo.');
    expect(add).not.toHaveBeenCalled();
    last.value = '03/2035';
    save();
    // R552: «Chi resta», Persona uno ticked; untouched, she goes into the new contract.
    const chi = [...outlet.querySelectorAll('legend')].find((l) => l.textContent === 'Chi resta');
    const boxes = [...(chi?.parentElement?.querySelectorAll('input') ?? [])];
    expect(boxes.map((b) => [b.parentElement?.textContent, b.checked])).toEqual([
      ['Persona uno · camera 1', true],
    ]);
    save();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith(
        'Contratto aggiunto, con 1 inquilino che resta. Si annulla da Cronologia.',
        [expect.any(String)],
      ),
    );
    expect(add).toHaveBeenCalledWith({ ...fourFour, continuing: [choices.staying[0]?.tenancyId] });
  });

  it('«Chi resta» unticked sends nobody; no tenant, no «Chi resta» (R552)', async () => {
    const { t, id } = await threeTwo();
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    const add = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Fatto.' }));
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    outlet.append(
      contractNewPanel(choices, { add, check: noChange, toast: vi.fn(), reload: vi.fn() }, vi.fn()),
    );
    const type = outlet.querySelector<HTMLSelectElement>('#altro-contratto');
    const last = outlet.querySelector<HTMLInputElement>('#altro-contratto-fine');
    if (type === null || last === null) throw new Error('no fields');
    type.value = '4+4';
    last.value = '03/2035';
    const box = outlet.querySelector<HTMLInputElement>('.field-check input');
    if (box === null) throw new Error('no box');
    box.checked = false;
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Aggiungi contratto')
      ?.click();
    await vi.waitFor(() => expect(add).toHaveBeenCalledWith({ ...fourFour, continuing: [] }));
    outlet.replaceChildren(
      contractNewPanel(
        { ...choices, staying: [] },
        { add, check: noChange, toast: vi.fn(), reload: vi.fn() },
        vi.fn(),
      ),
    );
    expect(outlet.textContent).not.toContain('Chi resta');
    // R552 review: a last month written on the stay is said, still ticked.
    const [first] = choices.staying;
    if (first === undefined) throw new Error('nobody stays');
    outlet.replaceChildren(
      contractNewPanel(
        { ...choices, staying: [{ ...first, lastMonth: month('2027-03') }] },
        { add, check: noChange, toast: vi.fn(), reload: vi.fn() },
        vi.fn(),
      ),
    );
    const ticked = outlet.querySelector<HTMLInputElement>('.field-check input');
    expect([ticked?.parentElement?.textContent, ticked?.checked]).toEqual([
      'Persona uno · camera 1 · esce 03/2027',
      true,
    ]);
  });

  it('a contract before the latest has nobody who stays (R552 review)', async () => {
    const { t, id } = await threeTwo();
    const [stay] = (await editChoices(t.store, id))?.staying ?? [];
    const out = await addContract(io(t), id, {
      type: '1+1',
      start: month('2020-01'),
      end: month('2021-12'),
      continuing: [stay?.tenancyId ?? ''],
    });
    expect(out).toMatchObject({ ok: true, text: 'Contratto aggiunto. Si annulla da Cronologia.' });
  });

  it('who stays goes into the new contract: one lease year, one «Annulla» (R552)', async () => {
    const { t, id } = await threeTwo();
    // A second tenant in camera 2, there at the end too.
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2026-01'),
          rent: euro(35000),
          forfait: euro(2000),
        })
      ).ok,
    ).toBe(true);
    const before = (await loadAll(t.store, 'tenancy', TenancySchema)).records;
    const staying = (await editChoices(t.store, id))?.staying ?? [];
    expect(staying.map((s) => [s.name, s.room])).toEqual([
      ['Persona uno', 'camera 1'],
      ['Persona due', 'camera 2'],
    ]);
    const all = staying.map((s) => s.tenancyId);
    const out = await addContract(io(t), id, { ...fourFour, continuing: all });
    expect(out).toEqual({
      ok: true,
      text: 'Contratto aggiunto, con 2 inquilini che restano. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    const tenancies = (await loadAll(t.store, 'tenancy', TenancySchema)).records;
    const fresh = tenancies.filter((x) => x.from === '2027-04');
    expect(fresh.map((x) => [x.room, x.monthlyRent, x.monthlyForfait, x.to])).toEqual([
      ['camera 1', 40000, 0, undefined],
      ['camera 2', 35000, 2000, undefined],
    ]);
    const contracts = await contractOf(t, id);
    expect(contracts.find((c) => c.type === '4+4')?.tenancyIds).toEqual(fresh.map((x) => x.id));
    expect(
      periodsOf(contracts, { month: 10, day: 1 }, tenancies).filter((p) =>
        p.label.startsWith('2026-27'),
      ),
    ).toEqual([{ label: '2026-27', from: '2026-10', to: '2027-09', settlement: 'annuale' }]);
    const whole = await loadSettlementData(t.store, {
      apartmentId: id,
      today: '2026-12-16' as ISODate,
      periodLabel: '2026-27',
    });
    expect(whole.status).toBe('loaded');
    // One «Annulla» takes back the contract and the stays.
    const back = await undoAll(
      (op) => undoAutomatic(t.store, op, io(t)),
      out.ok ? (out.undo ?? []) : [],
    );
    expect(back.wrote).toBe(true);
    expect(await contractOf(t, id)).toHaveLength(1);
    const again = (await loadAll(t.store, 'tenancy', TenancySchema)).records;
    expect(again.map(({ id: i, to }) => [i, to])).toEqual(before.map(({ id: i, to }) => [i, to]));
  });

  it('one who does not stay splits the lease year (R552)', async () => {
    const { t, id } = await threeTwo();
    await addTenant(io(t), id, {
      room: 'camera 2',
      who: { name: 'Persona due' },
      from: month('2026-01'),
      rent: euro(35000),
      forfait: euro(2000),
    });
    const [first] = (await editChoices(t.store, id))?.staying ?? [];
    const out = await addContract(io(t), id, { ...fourFour, continuing: [first?.tenancyId ?? ''] });
    expect(out).toMatchObject({
      ok: true,
      text: 'Contratto aggiunto, con 1 inquilino che resta. Si annulla da Cronologia.',
    });
    const periods = periodsOf(
      await contractOf(t, id),
      { month: 10, day: 1 },
      (await loadAll(t.store, 'tenancy', TenancySchema)).records,
    );
    expect(periods.filter((p) => p.label.startsWith('2026-27')).map((p) => p.label)).toEqual([
      '2026-27, fino a marzo',
      '2026-27, da aprile',
    ]);
    // A stay that is not there at the end is refused, nothing written.
    expect(
      await addContract(io(t), id, {
        ...fourFour,
        start: month('2035-04'),
        end: month('2036-03'),
        continuing: ['nessuno'],
      }),
    ).toEqual({
      ok: false,
      text: 'Chi resta è cambiato intanto: riapri «Nuovo contratto».',
    });
    expect(await contractOf(t, id)).toHaveLength(2);
  });

  it('sends an apartment without a contract to «Modifica»', async () => {
    const { t, id } = await withFlat();
    const [only] = await contractOf(t, id);
    await commitChange(
      t.store,
      {
        profileId: t.userId,
        kind: 'contract.save',
        summary: 'x',
        changes: [
          {
            path: recordPath('contract', only?.id ?? ''),
            before: only,
            after: { ...only, rev: (only?.rev ?? 0) + 1, deleted: true },
          },
        ],
      },
      t.clock,
      t.newId,
    );
    expect(await addContract(io(t), id, fourFour)).toEqual({
      ok: false,
      text: 'Questo appartamento non ha ancora un contratto: aggiungilo da «Modifica».',
    });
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
    expect(await addTenant(io(t), id, stay)).toEqual({
      ok: true,
      text: 'Persona due è in camera 2. Si annulla da Cronologia.',
      // Plan 93: the person and the stay, one operation.
      undo: [expect.any(String)],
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
    expect(out).toEqual({
      ok: true,
      text: 'Persona uno bis: modifiche salvate. Si annullano da Cronologia.',
      undo: [expect.any(String)],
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

  it('is taken back from Cronologia by one «Annulla» (plan 93)', async () => {
    const { t, id, tenantId, choices } = await withTenant();
    await saveTenantEdit(io(t), id, tenantId, {
      ...choices.value,
      name: 'Persona uno ter',
      rent: euro(41000),
      card: { residence: 'Residenza' },
    });
    const [op] = await recentOperations(t.store, 1);
    expect(op).toMatchObject({ summary: 'Inquilino modificato.', undoable: true });
    expect(undoWrote(await undoAutomatic(t.store, op?.id ?? '', io(t)))).toBe(true);
    expect((await tenantEditChoices(t.store, id, tenantId))?.value.name).toBe('Persona uno');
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

  it('writes nothing when the stay is refused', async () => {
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

const withRecovery = async () => {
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
  return { t, id };
};
const recoveryLabel = async (t: TrialFolder) =>
  (await loadAll(t.store, 'tenantRecovery', TenantRecoverySchema)).records.find(
    (r) => r.id === 'rec-1',
  )?.periodLabel;
const halves = () => edit({ contract: { ...edit().contract, settlement: 'semestrale' } });

describe('a change of the settlement periods says what depends on them (R518, answer 25)', () => {
  it('a recovery gets its new period with the change, in one operation one «Annulla» takes back', async () => {
    const { t, id } = await withRecovery();
    // The same periods: nothing to say.
    expect(await periodChange(io(t), id, edit())).toBeUndefined();
    expect(await periodChange(io(t), id, halves())).toEqual({
      blocking: false,
      recoveries: [
        {
          id: 'rec-1',
          periodLabel: '2026-27',
          lost: true,
          text: 'Recupero di - € 50,00 del 15/11/2026, nel periodo «2026-27»',
          choices: ['2026-27, 1° semestre', '2026-27, 2° semestre'],
        },
      ],
      closings: [],
      files: [],
    });
    // Not moved: refused, nothing written (review I1: never a move before the change).
    expect(await saveApartmentEdit(io(t), id, halves())).toMatchObject({ ok: false });
    expect(await recoveryLabel(t)).toBe('2026-27');
    const out = await saveApartmentEdit(io(t), id, {
      ...halves(),
      moves: [{ recoveryId: 'rec-1', periodLabel: '2026-27, 1° semestre' }],
    });
    expect(out).toEqual({
      ok: true,
      text: 'Modifiche salvate. Si annullano da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await recoveryLabel(t)).toBe('2026-27, 1° semestre');
    expect((await contractOf(t, id))[0]?.settlement).toBe('semestrale');
    const back = await undoAll(
      (op) => undoAutomatic(t.store, op, io(t)),
      out.ok ? (out.undo ?? []) : [],
    );
    expect(back.wrote).toBe(true);
    expect(await recoveryLabel(t)).toBe('2026-27');
    expect((await contractOf(t, id))[0]?.settlement).toBe('annuale');
  });

  it('review M2: the «Annulla» of a change of the periods is refused after a closing', async () => {
    const t = await openTrialFolder();
    const choices = await editChoices(t.store, 'demo-1');
    if (choices?.contract === undefined) throw new Error('no contract');
    const { type, start, end } = choices.contract;
    const change = edit({
      ...choices.apartment,
      contract: { type, start, end, settlement: 'semestrale' },
    });
    const out = await saveApartmentEdit(io(t), 'demo-1', { ...change, confirmed: true });
    if (!out.ok) throw new Error(out.text);
    const q = { apartmentId: 'demo-1', periodLabel: '2025-26, 2° semestre' };
    expect((await closePeriod(t.store, q, t.userId, t.clock, t.newId)).status).toBe('closed');
    // The closing made since leans on the change (`refused-record`, before the closed-period
    // guard, which stops it too): nothing is written.
    const said = await undoAutomatic(t.store, out.undo?.[0] ?? '', io(t));
    expect(['refused-record', 'refused-closed']).toContain(said);
    const op = (await readJournal(t.store)).operations.find((o) => o.id === out.undo?.[0]);
    expect(op?.kind).toBe('apartment.edit');
    await expect(refuseClosedPeriodUndo(t.store, op === undefined ? [] : [op])).rejects.toThrow(
      ClosedPeriodError,
    );
    expect((await contractOf(t, 'demo-1')).map((c) => c.settlement)).toContain('semestrale');
  });

  it('a reopened closing of a period that goes stops the change (R515, review I2)', async () => {
    const t = await openTrialFolder();
    const q = { apartmentId: 'demo-1', periodLabel: '2025-26' };
    expect((await closePeriod(t.store, q, t.userId, t.clock, t.newId)).status).toBe('closed');
    await reopenPeriod(
      t.store,
      { ...q, on: isoDate('2026-11-20'), reason: 'Prova' },
      t.userId,
      t.clock,
      t.newId,
    );
    const choices = await editChoices(t.store, 'demo-1');
    if (choices?.contract === undefined) throw new Error('no contract');
    const { type, start, end } = choices.contract;
    const change = edit({
      ...choices.apartment,
      contract: { type, start, end, settlement: 'trimestrale' },
    });
    const said = await periodChange(io(t), 'demo-1', change);
    expect(said).toMatchObject({
      blocking: true,
      closings: [{ periodLabel: '2025-26', href: '#/appartamenti/demo-1/conguaglio/2025-26' }],
    });
    const out = await saveApartmentEdit(io(t), 'demo-1', { ...change, confirmed: true });
    expect(out.ok).toBe(false);
    expect(out.text).toContain('Una chiusura tiene il periodo con cui è stata fatta');
  });

  it('a closed period keeps the settlement, with no advice to reopen (re-review N1)', async () => {
    const t = await openTrialFolder();
    const q = { apartmentId: 'demo-1', periodLabel: '2025-26' };
    expect((await closePeriod(t.store, q, t.userId, t.clock, t.newId)).status).toBe('closed');
    const choices = await editChoices(t.store, 'demo-1');
    if (choices?.contract === undefined) throw new Error('no contract');
    const { type, start, end } = choices.contract;
    const out = await saveApartmentEdit(io(t), 'demo-1', {
      ...edit({ ...choices.apartment, contract: { type, start, end, settlement: 'trimestrale' } }),
      confirmed: true,
    });
    expect(out.ok).toBe(false);
    expect(out.text).toContain(
      'con periodi chiusi il conguaglio del contratto resta quello con cui sono stati chiusi.',
    );
    expect(out.text).not.toMatch(/riapri/i);
  });

  it('a new start of the lease year names the Excel files made, which stay', async () => {
    const { t, id } = await withFlat();
    const apartment = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    if (apartment === undefined) throw new Error('no apartment');
    const excel = excelFilePath(apartment, { label: '2026-27' });
    expect(await t.store.writeNewFile(excel, new Uint8Array([1]))).toBe('written');
    expect(await periodChange(io(t), id, edit({ startMonth: 1 }))).toEqual({
      blocking: false,
      recoveries: [],
      closings: [],
      files: [excel],
    });
  });

  it('the panel with the actions of the app: moves, the yes, one «Annulla» (review M11)', async () => {
    const { t, id } = await withRecovery();
    const choices = await editChoices(t.store, id);
    if (choices === undefined) throw new Error('no choices');
    const toast = vi.fn();
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    outlet.append(
      apartmentEditPanel(
        choices,
        { ...apartmentEditActions(io(t), id), toast, reload: vi.fn() },
        vi.fn(),
      ),
    );
    const settlement = outlet.querySelector<HTMLSelectElement>('#modifica-conguaglio');
    if (settlement === null) throw new Error('no field');
    settlement.value = 'semestrale';
    const save = () =>
      [...outlet.querySelectorAll('button')]
        .find((b) => b.textContent === 'Salva le modifiche')
        ?.click();
    save();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith(
        'Guarda cosa dipende dai periodi di prima, poi salva di nuovo.',
      ),
    );
    save();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith(
        'Scegli il periodo nuovo dei recuperi il cui periodo non ci sarà più.',
      ),
    );
    const move = outlet.querySelector<HTMLSelectElement>('.period-change select');
    expect(move?.getAttribute('aria-label')).toBe(
      'Nuovo periodo per: Recupero di - € 50,00 del 15/11/2026, nel periodo «2026-27»',
    );
    if (move === null) throw new Error('no choice');
    move.value = '2026-27, 2° semestre';
    save();
    await vi.waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith('Modifiche salvate. Si annullano da Cronologia.', [
        expect.any(String),
      ]),
    );
    expect(await recoveryLabel(t)).toBe('2026-27, 2° semestre');
  });
});

describe('«Annulla» in the message, as the app wires it (R518, review I1, M4, M5, M11)', () => {
  it('is offered only when Cronologia can undo, gives the focus back and takes all back', async () => {
    const { t, id } = await withFlat();
    const out = await saveApartmentEdit(io(t), id, edit({ address: 'Altrove' }));
    if (!out.ok || out.undo === undefined) throw new Error('nothing to undo');
    const show = vi.fn();
    const reload = vi.fn();
    const focus = vi.fn();
    const toast = undoToast({
      show,
      store: t.store,
      undo: (op) => undoAutomatic(t.store, op, io(t)),
      reload,
      focus,
    });
    toast('Fatto, senza nulla da annullare.');
    expect(show).toHaveBeenLastCalledWith('Fatto, senza nulla da annullare.');
    toast('Non si annulla.', ['op-nessuna']);
    await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith('Non si annulla.'));
    toast('Salvato.', out.undo);
    await vi.waitFor(() =>
      expect(show).toHaveBeenLastCalledWith('Salvato. Si annulla anche da Cronologia.', {
        label: 'Annulla',
        ariaLabel: 'Annulla l’operazione appena fatta',
        run: expect.any(Function),
      }),
    );
    const action = show.mock.lastCall?.[1] as { run: () => void };
    action.run();
    expect(focus).toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(show).toHaveBeenLastCalledWith(
        'Annullato: i dati sono tornati com’erano prima, o non ci sono più.',
      ),
    );
    expect(reload).toHaveBeenCalled();
    const flatNow = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === id,
    );
    expect(flatNow?.address).toBe('Indirizzo vecchio');
  });

  it('says when only a part went back', async () => {
    const said = ['undone-record', 'refused'] as const;
    let n = 0;
    expect(await undoAll(() => Promise.resolve(said[n++] ?? 'refused'), ['a', 'b'])).toMatchObject({
      wrote: true,
      text: expect.stringMatching(/^Annullato in parte\. /),
    });
  });
});
