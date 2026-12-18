/**
 * R554: the panels that write stays («Aggiungi inquilino», «Modifica» of a tenant, the takeover)
 * show the box of R518 when the stays split or join a lease year with a recovery, and save the
 * chosen period with the stays in one operation.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  ApartmentSchema,
  ContractSchema,
  addMonths,
  closePeriod,
  TenancySchema,
  TenantRecoverySchema,
  TenantSchema,
  endTenancy,
  loadAll,
  readJournal,
  recordManualPayment,
  saveTenantRecovery,
} from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { contractNewPanel, tenantAddPanel, tenantEditPanel } from '../src/apartment-new';
import {
  addContract,
  addTenant,
  addTenantCheck,
  contractNewCheck,
  createApartment,
  editChoices,
  saveTenantEdit,
  tenantEditCheck,
  tenantEditChoices,
} from '../src/apartment-new-data';
import type { NewApartment } from '../src/apartment-new-data';
import { recentOperations, undoAll, undoAutomatic } from '../src/notifications';
import { takeoverCard } from '../src/takeover';
import { loadTakeover, registerTakeover, takeoverCheck } from '../src/takeover-data';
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
  name: 'Casa dei periodi',
  locatore: 'user1',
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
  contract: { type: '3+2', start: month('2022-04'), end: month('2027-03'), settlement: 'annuale' },
};
const fourFour = { type: '4+4' as const, start: month('2027-04'), end: month('2035-03') };

/** A 3+2 to March 2027 and a 4+4 from April; Persona uno stays on or not. */
async function twoContracts(staying: boolean) {
  const t = await openTrialFolder();
  expect((await createApartment(io(t), flat)).ok).toBe(true);
  const id = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.name === flat.name,
  )?.id;
  if (id === undefined) throw new Error('not created');
  const choices = await editChoices(t.store, id);
  const continuing = staying ? (choices?.staying.map((s) => s.tenancyId) ?? []) : [];
  expect((await addContract(io(t), id, { ...fourFour, continuing })).ok).toBe(true);
  const stay = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
    (x) => x.apartmentId === id,
  );
  if (stay === undefined) throw new Error('no stay');
  return { t, id, uno: stay.tenantId, stay };
}

async function recoveryIn(t: TrialFolder, apartmentId: string, tenantId: string, label: string) {
  const recovery = {
    id: 'rec-1',
    apartmentId,
    amount: euro(-5000),
    shares: [{ tenantId, amount: euro(-5000) }],
    status: 'da-recuperare' as const,
    periodLabel: label,
    date: '2026-11-15' as ISODate,
  };
  expect(await saveTenantRecovery(t.store, recovery, t.userId, t.clock, t.newId)).toMatchObject({
    status: 'saved',
  });
}
const recoveryLabel = async (t: TrialFolder) =>
  (await loadAll(t.store, 'tenantRecovery', TenantRecoverySchema)).records.find(
    (r) => r.id === 'rec-1',
  )?.periodLabel;
const operations = async (t: TrialFolder) => (await readJournal(t.store)).operations.length;

function screen() {
  const outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
  const toast = vi.fn();
  const click = (label: string) => {
    const b = [...outlet.querySelectorAll('button')].find((x) => x.textContent === label);
    if (b === undefined) throw new Error(`no button ${label}`);
    b.click();
  };
  const type = (id: string, value: string) => {
    const input = outlet.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (input === null) throw new Error(`no ${id}`);
    input.value = value;
    input.dispatchEvent(new Event('change'));
  };
  const said = async (text: string) =>
    vi.waitFor(() => expect(toast.mock.lastCall?.[0]).toBe(text));
  const move = (label: string) => {
    const choice = outlet.querySelector<HTMLSelectElement>('.period-change select');
    if (choice === null) throw new Error('no choice');
    expect([...choice.options].map((o) => o.value)).toContain(label);
    choice.value = label;
  };
  return { outlet, toast, click, type, said, move };
}
// The «Una persona nuova…» choice of the panel.
const NEW_PERSON = ':nuova';
const LOOK = 'Guarda cosa dipende dai periodi di prima, poi salva di nuovo.';
const CHOOSE = 'Scegli il periodo nuovo dei recuperi il cui periodo non ci sarà più.';

describe('the stay panels settle what depends on the periods (R554)', () => {
  it('«Modifica» of a tenant that splits the lease year moves the recovery with it', async () => {
    const { t, id, uno } = await twoContracts(true);
    await recoveryIn(t, id, uno, '2026-27');
    const choices = await tenantEditChoices(t.store, id, uno);
    if (choices === undefined) throw new Error('no choices');
    const s = screen();
    s.outlet.append(
      tenantEditPanel(
        choices,
        {
          save: (input) => saveTenantEdit(io(t), id, uno, input),
          check: (input) => tenantEditCheck(io(t), id, uno, input),
          toast: s.toast,
          reload: vi.fn(),
        },
        vi.fn(),
      ),
    );
    // Nobody in April: the lease year 2026-27 is cut at the change of contract.
    s.type('modifica-inquilino-da', '05/2027');
    const before = await operations(t);
    s.click('Salva le modifiche');
    await s.said(LOOK);
    expect(s.outlet.querySelector('.period-change')?.textContent).toContain(
      'Recupero di - € 50,00 del 15/11/2026, nel periodo «2026-27» · il periodo non ci sarà più',
    );
    s.click('Salva le modifiche');
    await s.said(CHOOSE);
    expect(await recoveryLabel(t)).toBe('2026-27');
    s.move('2026-27, fino a marzo');
    s.click('Salva le modifiche');
    await s.said('Persona uno: modifiche salvate. Si annullano da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27, fino a marzo');
    expect(await operations(t)).toBe(before + 1);
  });

  it('an exit («Ultimo mese» in «Modifica») that joins the two parts moves the recovery', async () => {
    const t = await openTrialFolder();
    expect((await createApartment(io(t), flat)).ok).toBe(true);
    const id = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.name === flat.name,
    )?.id;
    if (id === undefined) throw new Error('not created');
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2026-11'),
          rent: euro(40000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    const people = (await loadAll(t.store, 'tenant', TenantSchema)).records;
    const uno = people.find((p) => p.name === 'Persona uno')?.id;
    const due = people.find((p) => p.name === 'Persona due')?.id;
    if (uno === undefined || due === undefined) throw new Error('no tenants');
    // Only uno stays in the 4+4: the lease year is split at the change of contract.
    const staying = (await editChoices(t.store, id))?.staying.filter(
      (x) => x.name === 'Persona uno',
    );
    const continuing = staying?.map((x) => x.tenancyId) ?? [];
    expect((await addContract(io(t), id, { ...fourFour, continuing })).ok).toBe(true);
    await recoveryIn(t, id, uno, '2026-27, fino a marzo');
    const choices = await tenantEditChoices(t.store, id, due);
    if (choices === undefined) throw new Error('no choices');
    const s = screen();
    s.outlet.append(
      tenantEditPanel(
        choices,
        {
          save: (input) => saveTenantEdit(io(t), id, due, input),
          check: (input) => tenantEditCheck(io(t), id, due, input),
          toast: s.toast,
          reload: vi.fn(),
        },
        vi.fn(),
      ),
    );
    // Persona due leaves in February: in March and April only uno, the lease year is one.
    s.type('modifica-inquilino-a', '02/2027');
    const before = await operations(t);
    s.click('Salva le modifiche');
    await s.said(LOOK);
    s.click('Salva le modifiche');
    await s.said(CHOOSE);
    expect(await operations(t)).toBe(before);
    s.move('2026-27');
    s.click('Salva le modifiche');
    await s.said('Persona due: modifiche salvate. Si annullano da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27');
    expect(await operations(t)).toBe(before + 1);
  });

  it('«Aggiungi inquilino» that joins the two parts moves the recovery to the lease year', async () => {
    const { t, id, uno, stay } = await twoContracts(false);
    // The stay of the 3+2 ends with it; uno comes back in the 4+4 with «Aggiungi inquilino».
    expect(
      await endTenancy(
        t.store,
        { tenancyId: stay.id, lastMonth: month('2027-03') },
        t.userId,
        t.clock,
        t.newId,
      ),
    ).toMatchObject({ status: 'saved' });
    await recoveryIn(t, id, uno, '2026-27, fino a marzo');
    const people = (await loadAll(t.store, 'tenant', TenantSchema)).records.map((p) => ({
      id: p.id,
      name: p.name,
    }));
    const s = screen();
    s.outlet.append(
      tenantAddPanel(
        { people, rooms: ['camera 1', 'camera 2'] },
        {
          add: (input) => addTenant(io(t), id, input),
          check: (input) => addTenantCheck(io(t), id, input),
          toast: s.toast,
          reload: vi.fn(),
        },
        vi.fn(),
      ),
    );
    s.type('nuovo-inquilino-camera', 'camera 1');
    s.type('nuovo-inquilino-chi', uno);
    s.type('nuovo-inquilino-da', '04/2027');
    s.type('nuovo-inquilino-affitto', '400');
    s.type('nuovo-inquilino-forfait', '0');
    const before = await operations(t);
    s.click('Aggiungi inquilino');
    await s.said(LOOK);
    s.click('Aggiungi inquilino');
    await s.said(CHOOSE);
    expect(await operations(t)).toBe(before);
    s.move('2026-27');
    s.click('Aggiungi inquilino');
    await s.said('Persona uno è in camera 1. Si annulla da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27');
    expect(await operations(t)).toBe(before + 1);
  });

  it('«Aggiungi inquilino» that splits the lease year moves the recovery to a part', async () => {
    const { t, id, uno } = await twoContracts(true);
    await recoveryIn(t, id, uno, '2026-27');
    const s = screen();
    s.outlet.append(
      tenantAddPanel(
        { people: [], rooms: ['camera 1', 'camera 2'] },
        {
          add: (input) => addTenant(io(t), id, input),
          check: (input) => addTenantCheck(io(t), id, input),
          toast: s.toast,
          reload: vi.fn(),
        },
        vi.fn(),
      ),
    );
    // Persona due comes in with the 4+4: the tenants change at the change of contract.
    s.type('nuovo-inquilino-camera', 'camera 2');
    s.type('nuovo-inquilino-chi', NEW_PERSON);
    s.type('nuovo-inquilino-persona', 'Persona due');
    s.type('nuovo-inquilino-da', '04/2027');
    s.type('nuovo-inquilino-affitto', '400');
    s.type('nuovo-inquilino-forfait', '0');
    const before = await operations(t);
    s.click('Aggiungi inquilino');
    await s.said(LOOK);
    s.click('Aggiungi inquilino');
    await s.said(CHOOSE);
    expect(await operations(t)).toBe(before);
    s.move('2026-27, fino a marzo');
    s.click('Aggiungi inquilino');
    await s.said('Persona due è in camera 2. Si annulla da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27, fino a marzo');
    expect(await operations(t)).toBe(before + 1);
  });

  it('a takeover that joins the two parts moves the recovery to the lease year', async () => {
    const { t, id, uno } = await twoContracts(false);
    // Persona due is in the 4+4 from April; she takes uno's place in March: the same tenants.
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2027-04'),
          rent: euro(40000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    const due = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.name === 'Persona due',
    )?.id;
    if (due === undefined) throw new Error('no tenant');
    await recoveryIn(t, id, uno, '2026-27, fino a marzo');
    const query = { apartmentId: id, tenantId: uno, today: '2026-12-17' as ISODate };
    const options = (await loadTakeover(t.store, query, false))?.options;
    if (options === undefined) throw new Error('no options');
    const s = screen();
    s.outlet.append(
      takeoverCard(options, {
        register: (form) => registerTakeover(io(t), form),
        check: (form) => takeoverCheck(io(t), form),
        statement: vi.fn(),
        keepDeposit: vi.fn(),
        today: query.today,
        toast: s.toast,
        reload: vi.fn(),
      }),
    );
    s.click('Registra un subentro');
    s.type('subentro-mese', '2027-02');
    s.type('subentro-fine', '2027-03');
    s.type('subentro-chi', due);
    s.type('subentro-affitto', '400,00');
    s.type('subentro-forfait', '0,00');
    const before = await operations(t);
    s.click('Registra il subentro');
    await s.said(LOOK);
    s.click('Registra il subentro');
    await s.said(CHOOSE);
    expect(await operations(t)).toBe(before);
    s.move('2026-27');
    s.click('Registra il subentro');
    await s.said('Subentro registrato. Si annulla da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27');
    expect(await operations(t)).toBe(before + 1);
    // Review Minor 8: the months of a takeover stay do not change, so no box before the refusal.
    const choices = await tenantEditChoices(t.store, id, uno);
    if (choices === undefined) throw new Error('no choices');
    expect(choices.takeover).toBe(true);
    const later = { ...choices.value, to: month('2027-03') };
    expect(await tenantEditCheck(io(t), id, uno, later)).toBeUndefined();
    expect((await saveTenantEdit(io(t), id, uno, later)).text).toBe(
      'Questa presenza è in un subentro: camera, primo e ultimo mese restano quelli del subentro.',
    );
  });

  it('no box when nothing depends on the periods', async () => {
    const { t, id, uno } = await twoContracts(true);
    await recoveryIn(t, id, uno, '2026-27');
    const s = screen();
    s.outlet.append(
      tenantAddPanel(
        { people: [], rooms: ['camera 1', 'camera 2'] },
        {
          add: (input) => addTenant(io(t), id, input),
          check: (input) => addTenantCheck(io(t), id, input),
          toast: s.toast,
          reload: vi.fn(),
        },
        vi.fn(),
      ),
    );
    // A stay from May, inside the 4+4: the lease year stays one.
    s.type('nuovo-inquilino-camera', 'camera 2');
    s.type('nuovo-inquilino-chi', NEW_PERSON);
    s.type('nuovo-inquilino-persona', 'Persona due');
    s.type('nuovo-inquilino-da', '05/2027');
    s.type('nuovo-inquilino-affitto', '400');
    s.type('nuovo-inquilino-forfait', '0');
    s.click('Aggiungi inquilino');
    await s.said('Persona due è in camera 2. Si annulla da Cronologia.');
    expect(s.outlet.querySelector('.period-change')?.childElementCount).toBe(0);
    expect(await recoveryLabel(t)).toBe('2026-27');
  });

  /** The 3+2 with uno and due, «Nuovo contratto» open on the 4+4 with due unticked. */
  async function renewal() {
    const t = await openTrialFolder();
    expect((await createApartment(io(t), flat)).ok).toBe(true);
    const id = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.name === flat.name,
    )?.id;
    if (id === undefined) throw new Error('not created');
    expect(
      (
        await addTenant(io(t), id, {
          room: 'camera 2',
          who: { name: 'Persona due' },
          from: month('2026-10'),
          rent: euro(40000),
          forfait: euro(0),
        })
      ).ok,
    ).toBe(true);
    const uno = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.name === 'Persona uno',
    )?.id;
    const choices = await editChoices(t.store, id);
    if (uno === undefined || choices === undefined) throw new Error('no choices');
    const s = screen();
    const open = () => {
      s.outlet.replaceChildren(
        contractNewPanel(
          choices,
          {
            add: (input) => addContract(io(t), id, input),
            check: (input) => contractNewCheck(io(t), id, input),
            toast: s.toast,
            reload: vi.fn(),
          },
          vi.fn(),
        ),
      );
      s.type('altro-contratto', '4+4');
      s.type('altro-contratto-fine', '03/2035');
      const due = [...s.outlet.querySelectorAll<HTMLInputElement>('.field-check input')].find(
        (b) => b.parentElement?.textContent?.startsWith('Persona due') === true,
      );
      if (due === undefined) throw new Error('no box');
      due.checked = false;
    };
    return { t, id, uno, s, open };
  }

  it('«Nuovo contratto» with one unticked splits the lease year: the recovery moves, one undo', async () => {
    const { t, id, uno, s, open } = await renewal();
    await recoveryIn(t, id, uno, '2026-27');
    open();
    const before = await operations(t);
    s.click('Aggiungi contratto');
    await s.said(LOOK);
    s.click('Aggiungi contratto');
    await s.said(CHOOSE);
    expect(await operations(t)).toBe(before);
    s.move('2026-27, fino a marzo');
    s.click('Aggiungi contratto');
    await s.said('Contratto aggiunto, con 1 inquilino che resta. Si annulla da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27, fino a marzo');
    expect(await operations(t)).toBe(before + 1);
    const [last] = await recentOperations(t.store, 1);
    const back = await undoAll((op) => undoAutomatic(t.store, op, io(t)), [last?.id ?? '']);
    expect(back.wrote).toBe(true);
    expect(await recoveryLabel(t)).toBe('2026-27');
    expect(
      (await loadAll(t.store, 'contract', ContractSchema)).records.filter(
        (c) => c.apartmentId === id,
      ),
    ).toHaveLength(1);
  });

  /** Every rent of the lease year paid, then «2026-27» closed. */
  async function closeYear(t: TrialFolder, id: string) {
    const stays = (await loadAll(t.store, 'tenancy', TenancySchema)).records;
    for (const p of stays.filter((x) => x.apartmentId === id)) {
      for (let m = month('2026-10'); m <= '2027-03'; m = addMonths(m, 1)) {
        const paid = await recordManualPayment(
          t.store,
          {
            apartmentId: id,
            tenantId: p.tenantId,
            date: `${m}-05` as ISODate,
            amount: euro(40000),
            forMonth: m,
            today: '2027-04-01' as ISODate,
          },
          t.userId,
          t.clock,
          t.newId,
        );
        expect(paid.status).toBe('recorded');
      }
    }
    const q = { apartmentId: id, periodLabel: '2026-27' };
    expect((await closePeriod(t.store, q, t.userId, t.clock, t.newId)).status).toBe('closed');
  }

  it('«Nuovo contratto» says the closing renamed when its months are a part', async () => {
    const { t, id, s, open } = await renewal();
    await closeYear(t, id);
    open();
    s.click('Aggiungi contratto');
    await s.said(LOOK);
    expect(s.outlet.querySelector('.period-change')?.textContent).toContain(
      'La chiusura di «2026-27» diventa «2026-27, fino a marzo»: stessi mesi.',
    );
    s.click('Aggiungi contratto');
    await s.said('Contratto aggiunto, con 1 inquilino che resta. Si annulla da Cronologia.');
  });

  it('a recovery of the renamed closing follows it, with no choice (review Important 1)', async () => {
    const { t, id, uno, s, open } = await renewal();
    await recoveryIn(t, id, uno, '2026-27');
    await closeYear(t, id);
    open();
    s.click('Aggiungi contratto');
    await s.said(LOOK);
    const box = s.outlet.querySelector('.period-change');
    expect(box?.textContent).toContain(
      'Recupero di - € 50,00 del 15/11/2026, nel periodo «2026-27» · segue la chiusura in «2026-27, fino a marzo»',
    );
    expect(box?.querySelector('select')).toBeNull();
    s.click('Aggiungi contratto');
    await s.said('Contratto aggiunto, con 1 inquilino che resta. Si annulla da Cronologia.');
    expect(await recoveryLabel(t)).toBe('2026-27, fino a marzo');
  });
});
