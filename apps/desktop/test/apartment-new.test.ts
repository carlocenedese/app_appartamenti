import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountSchema,
  ApartmentSchema,
  ContractSchema,
  TenancySchema,
  TenantCardSchema,
  TenantSchema,
  loadAll,
  recordManualPayment,
  ModuleTemplateSchema,
} from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import type { PeriodChange } from '../src/apartment-new-data';
import {
  apartmentEditPanel,
  apartmentPanel,
  tenantAddPanel,
  tenantEditPanel,
} from '../src/apartment-new';
import type {
  ApartmentEditActions,
  ApartmentNewActions,
  TenantAddActions,
  TenantEditActions,
} from '../src/apartment-new';
import { createApartment, newApartmentChoices } from '../src/apartment-new-data';
import type { EditChoices, NewApartment, TenantEditChoices } from '../src/apartment-new-data';
import { renderApartments } from '../src/apartments';
import { inboxFolder } from '../src/bills-folder-data';
import { DEMO_TODAY } from '../src/demo-data';
import { assessFolder } from '../src/folder-data';
import { loadHomeData } from '../src/home-data';
import { recentOperations, undoAutomatic, undoWrote } from '../src/notifications';
import { loadTenantsData } from '../src/tenants-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';
import { infoText } from './helpers/info';

const io = (t: TrialFolder) => ({
  store: t.store,
  readPdf: t.readPdf,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const euro = (n: number) => n as Cents;
const noChange = () => Promise.resolve<PeriodChange | undefined>(undefined);
const month = (m: string) => m as YearMonth;
const flat = (over: Partial<NewApartment> = {}): NewApartment => ({
  name: 'Casa nuova',
  locatore: 'user1',
  rooms: [
    {
      name: 'camera 1',
      tenant: {
        who: { name: 'Persona nuova' },
        from: month('2026-10'),
        rent: euro(40000),
        forfait: euro(0),
        deposit: euro(80000),
      },
    },
    { name: 'camera 2' },
  ],
  startMonth: 10,
  condoStartMonth: 1,
  condoDifferenceTo: 'owner',
  contract: {
    type: '1+1',
    start: month('2026-10'),
    end: month('2028-09'),
    settlement: 'annuale',
  },
  ...over,
});
const counts = async (t: TrialFolder) => ({
  apartments: (await loadAll(t.store, 'apartment', ApartmentSchema)).records.length,
  accounts: (await loadAll(t.store, 'account', AccountSchema)).records.length,
  contracts: (await loadAll(t.store, 'contract', ContractSchema)).records.length,
  tenancies: (await loadAll(t.store, 'tenancy', TenancySchema)).records.length,
  tenants: (await loadAll(t.store, 'tenant', TenantSchema)).records.length,
});

describe('a new apartment on the folder (plan 57)', () => {
  it('writes the apartment, the contract and the tenants, and every screen reads it', async () => {
    const t = await openTrialFolder();
    const before = await counts(t);
    expect(await createApartment(io(t), flat())).toEqual({
      ok: true,
      text: 'Casa nuova è nel gruppo.',
      // Plan 93 (answers 20 and 21 of user1): one operation.
      undo: [expect.any(String)],
    });
    expect(await counts(t)).toEqual({
      ...before,
      apartments: before.apartments + 1,
      contracts: before.contracts + 1,
      tenancies: before.tenancies + 1,
      tenants: before.tenants + 1,
    });
    expect(await assessFolder(t.store)).toEqual([]);
    const home = await loadHomeData(t.store, { today: DEMO_TODAY });
    if (home.status !== 'loaded') throw new Error(home.status);
    const made = home.apartments.find((a) => a.name === 'Casa nuova');
    const view = await loadTenantsData(t.store, {
      apartmentId: made?.id ?? '',
      today: DEMO_TODAY as ISODate,
    });
    if (view.status !== 'loaded') throw new Error(view.status);
    expect(view.view.rows.map((r) => [r.name, r.room, r.rent])).toEqual([
      ['Persona nuova', 'camera 1', 40000],
    ]);
  });

  it('writes the personal data and the cadastre, and makes Robin’s folders (plan 93)', async () => {
    const t = await openTrialFolder();
    const [room] = flat().rooms;
    if (room?.tenant === undefined) throw new Error('fixture');
    const out = await createApartment(
      io(t),
      flat({
        cadastre: [
          { sheet: '00', parcel: '000', sub: '0' },
          { sheet: '00', parcel: '000', sub: '9' },
        ],
        rooms: [
          {
            ...room,
            tenant: { ...room.tenant, who: { name: 'Persona nuova', card: { taxCode: 'CODICE' } } },
          },
        ],
      }),
    );
    expect(out.ok).toBe(true);
    const made = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.name === 'Casa nuova',
    );
    expect(made?.cadastre).toEqual([
      { sheet: '00', parcel: '000', sub: '0' },
      { sheet: '00', parcel: '000', sub: '9' },
    ]);
    const person = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.name === 'Persona nuova',
    );
    expect((await loadAll(t.store, 'tenantCard', TenantCardSchema)).records).toContainEqual(
      expect.objectContaining({ id: person?.id, taxCode: 'CODICE' }),
    );
    // user1, 10 Dec 2026: only Robin's folders; no owners' folder is set.
    expect(
      (await loadAll(t.store, 'moduleTemplate', ModuleTemplateSchema)).records.find(
        (m) => m.id === made?.id,
      ),
    ).toBeUndefined();
    expect(await t.store.listFolders('Casa-nuova')).toEqual([
      'Bollette',
      'Contratti',
      'Da_smistare',
    ]);
    // The Da_smistare made is the one Robin reads.
    expect(inboxFolder(made ?? { name: '' })).toBe('Casa-nuova/Da_smistare');
  });

  it('keeps a folder already there, and names one it could not make', async () => {
    const t = await openTrialFolder();
    await t.store.makeFolder('Casa-nuova/Bollette');
    await t.store.writeNewFile('Casa-nuova/Bollette/tieni.pdf', new Uint8Array([1]));
    // A file where a folder goes: the records stay, the message says which folder is missing.
    await t.store.writeNewFile('Casa-nuova/Da_smistare', new Uint8Array([1]));
    const out = await createApartment(io(t), flat());
    expect(out).toEqual({
      ok: true,
      text: 'Casa nuova è nel gruppo. La cartella Casa-nuova/Da_smistare non è stata creata: creala tu.',
      undo: [expect.any(String)],
    });
    expect(await t.store.readBytes('Casa-nuova/Bollette/tieni.pdf')).toEqual(new Uint8Array([1]));
    expect(
      (await loadAll(t.store, 'apartment', ApartmentSchema)).records.some(
        (a) => a.name === 'Casa nuova',
      ),
    ).toBe(true);
  });

  it('is taken back whole by one «Annulla» of Cronologia, refused while a payment uses it', async () => {
    const t = await openTrialFolder();
    const before = await counts(t);
    const out = await createApartment(io(t), flat());
    const [op] = await recentOperations(t.store, 1);
    expect(op).toMatchObject({
      id: out.ok ? out.undo?.[0] : '',
      summary: 'Appartamento aggiunto.',
      undoable: true,
    });
    const made = (await loadAll(t.store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.name === 'Casa nuova',
    );
    const person = (await loadAll(t.store, 'tenant', TenantSchema)).records.find(
      (p) => p.name === 'Persona nuova',
    );
    const paid = await recordManualPayment(
      t.store,
      {
        apartmentId: made?.id ?? '',
        tenantId: person?.id ?? '',
        date: '2026-10-05' as ISODate,
        amount: euro(40000),
        forMonth: month('2026-10'),
        today: DEMO_TODAY as ISODate,
      },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(paid.status).toBe('recorded');
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('refused-record');
    expect(undoWrote('refused-record')).toBe(false);
    if (paid.status === 'recorded') await undoAutomatic(t.store, paid.operationId, io(t));
    // Review M5: its own words, which say the folders stay.
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('undone-apartment');
    expect(undoWrote('undone-apartment')).toBe(true);
    expect(await counts(t)).toEqual(before);
    expect(await assessFolder(t.store)).toEqual([]);
    // The folders stay: Robin never removes one.
    expect(await t.store.listFolders('Casa-nuova')).toEqual([
      'Bollette',
      'Contratti',
      'Da_smistare',
    ]);
  });

  it('says what is wrong and leaves nothing written', async () => {
    const t = await openTrialFolder();
    const before = await counts(t);
    const [first] = (await loadAll(t.store, 'apartment', ApartmentSchema)).records;
    const [known] = (await newApartmentChoices(t.store)).people;
    const tenant = flat().rooms[0]?.tenant;
    if (first === undefined || known === undefined || tenant === undefined) throw new Error();
    const say = async (over: Partial<NewApartment>) =>
      (await createApartment(io(t), flat(over))).text;
    expect(await say({ name: first.name.toUpperCase() })).toContain('C’è già un appartamento');
    expect(await say({ contract: { ...flat().contract, end: month('2026-09') } })).toBe(
      'Il contratto finisce prima di cominciare: controlla i mesi.',
    );
    expect(
      await say({ rooms: [{ name: 'camera 1', tenant: { ...tenant, from: month('2026-09') } }] }),
    ).toBe('camera 1: l’inquilino entra fuori dai mesi del contratto.');
    expect(
      await say({ rooms: [{ name: 'c', tenant: { ...tenant, who: { name: known.name } } }] }),
    ).toContain('C’è già una persona che si chiama');
    expect(
      await say({
        rooms: [
          { name: 'a', tenant: { ...tenant, who: { tenantId: known.id } } },
          { name: 'b', tenant: { ...tenant, who: { tenantId: known.id } } },
        ],
      }),
    ).toBe('La stessa persona è in due camere.');
    expect(await say({ rooms: [{ name: 'a' }, { name: 'A ' }] })).toBe(
      'Due camere hanno lo stesso nome: cambiane uno.',
    );
    expect(await say({ account: { bankProfileId: 'gone' } })).toContain('Questa banca non c’è più');
    expect(
      await say({ rooms: [{ name: 'a', tenant: { ...tenant, who: { tenantId: 'gone' } } }] }),
    ).toBe('a: questa persona non c’è più, ricarica la pagina.');
    expect(await counts(t)).toEqual(before);
    expect(await assessFolder(t.store)).toEqual([]);
  });

  it('writes nothing while the folder needs a look, and stops at an interrupted write', async () => {
    const t = await openTrialFolder();
    const before = await counts(t);
    const write = t.store.writeJsonAtomic.bind(t.store);
    vi.spyOn(t.store, 'writeJsonAtomic').mockImplementation((path, value) =>
      path.includes('/contract/') ? Promise.reject(new Error('disk')) : write(path, value),
    );
    expect((await createApartment(io(t), flat())).text).toContain('La scrittura si è interrotta');
    vi.restoreAllMocks();
    expect((await counts(t)).apartments).toBe(before.apartments + 1);
    const other = await openTrialFolder();
    await other.store.writeJsonAtomic('_app/dati/tenant/rotto.json', { nope: 1 });
    expect(await createApartment(io(other), flat())).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
  });

  it('review M3: an error before any write says nothing was written', async () => {
    const t = await openTrialFolder();
    const before = await counts(t);
    const write = t.store.writeJsonAtomic.bind(t.store);
    // The journal file is the first write of the operation: it fails, nothing is written.
    vi.spyOn(t.store, 'writeJsonAtomic').mockImplementation((path, value) =>
      path.startsWith('_app/journal/') ? Promise.reject(new Error('disk')) : write(path, value),
    );
    expect(await createApartment(io(t), flat())).toEqual({
      ok: false,
      text: 'Non è stato scritto niente: riprova tra poco.',
    });
    vi.restoreAllMocks();
    expect(await counts(t)).toEqual(before);
  });
});

const actions = {
  choices: vi.fn<ApartmentNewActions['choices']>(() =>
    Promise.resolve({
      banks: [{ id: 'b-1', name: 'Banca di prova' }],
      people: [{ id: 'p-1', name: 'user2' }],
    }),
  ),
  create: vi.fn<ApartmentNewActions['create']>(() => Promise.resolve({ ok: true, text: 'Fatto.' })),
  toast: vi.fn(),
  reload: vi.fn(),
};
let outlet: HTMLElement;
const button = (label: string) => {
  const b = [...outlet.querySelectorAll('button')].find((x) => x.textContent === label);
  if (b === undefined) throw new Error(`no button ${label}`);
  return b;
};
const type = (id: string, value: string, event = 'change') => {
  const input = outlet.querySelector<HTMLInputElement>(`#${id}`);
  if (input === null) throw new Error(`no ${id}`);
  input.value = value;
  input.dispatchEvent(new Event(event));
};
const error = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent;

describe('the panel of a new apartment, in steps (plan 57, plan 93)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren((outlet = document.createElement('div')));
  });
  const next = () => button('Avanti').click();
  const shown = () =>
    [...outlet.querySelectorAll<HTMLElement>('.new-section')]
      .filter((s) => !s.hidden && s.closest('[hidden]') === null)
      .map((s) => s.querySelector('legend')?.textContent)[0];
  const current = () => outlet.querySelector('[aria-current="step"] .step-text')?.textContent;
  const open = async () => {
    outlet.append(apartmentPanel(await actions.choices(), actions, vi.fn()));
  };
  const firstStep = () => {
    type('nuovo-nome', 'Casa nuova');
    type('nuovo-posti', '2', 'input');
    type('nuovo-conguaglio', 'semestrale');
    type('nuovo-annualita', '10');
    type('nuovo-differenza', 'tenants');
  };

  it('opens from «Appartamenti», also with none yet, and gives the keyboard back', async () => {
    renderApartments(outlet, {
      state: { kind: 'ready', model: { cards: [] } } as never,
      facts: [],
      view: 'card',
      onView: vi.fn(),
      add: actions,
    });
    button('Aggiungi appartamento').click();
    await vi.waitFor(() => expect(outlet.querySelector('.new-apartment')).not.toBeNull());
    // That it is all saved at the end stays in sight; the rest is in the «i» (R542).
    const panel = outlet.querySelector<HTMLElement>('.new-apartment') ?? outlet;
    expect(panel.querySelector(':scope > .field-help')?.textContent).toBe(
      'L’appartamento, il suo conto, il contratto e chi c’è in ogni camera: Robin salva tutto insieme alla fine e crea le cartelle dell’appartamento.',
    );
    expect(panel.querySelector('.info-button')).toBeNull();
    button('Annulla').click();
    expect(outlet.querySelector('.new-apartment')).toBeNull();
    expect(document.activeElement).toBe(button('Aggiungi appartamento'));
  });

  it('shows one step at a time, with the bar of the steps and the arrows', async () => {
    await open();
    expect([...outlet.querySelectorAll('.new-steps .step-text')].map((s) => s.textContent)).toEqual(
      ['Appartamento', 'Conto', 'Contratto', 'Inquilini', 'Riepilogo'],
    );
    // The hint of a step is the hidden text that describes it, not a `title` (audit A6).
    expect(outlet.querySelector('.new-steps li')?.getAttribute('title')).toBeNull();
    expect(outlet.querySelector('#nuovo-passo-1')?.textContent).toBe(
      'Nome, camere e regole del conguaglio.',
    );
    expect([shown(), current()]).toEqual(['Appartamento', 'Appartamento']);
    expect(button('Indietro').hidden).toBe(true);
    // Words, as the first run (choice 27, R601).
    expect(button('Avanti').getAttribute('aria-label')).toBeNull();
    // Every required field of the step says what is missing; the focus goes to the first.
    next();
    for (const id of [
      'nuovo-nome',
      'nuovo-posti',
      'nuovo-conguaglio',
      'nuovo-annualita',
      'nuovo-differenza',
    ]) {
      expect(error(id), id).not.toBe('');
    }
    expect(error('nuovo-indirizzo')).toBe('');
    expect(document.activeElement?.id).toBe('nuovo-nome');
    expect(shown()).toBe('Appartamento');
    firstStep();
    next();
    expect([shown(), current()]).toEqual(['Conto', 'Conto']);
    expect(document.activeElement?.querySelector('legend')?.textContent).toBe('Conto');
    expect(outlet.querySelector('.new-steps .step-done .step-text')?.textContent).toBe(
      'Appartamento',
    );
    // A step done shows the tick alone: its number would push the tick out of the dot (T5b).
    expect(outlet.querySelector('.new-steps .step-done .step-dot')?.textContent).toBe('');
    // «Indietro» keeps what was typed; «Annulla» stays, the panel has no «×» (choice 9, R601).
    expect(button('Annulla').hidden).toBe(false);
    expect(outlet.querySelector('.new-apartment .icon-button')).toBeNull();
    button('Indietro').click();
    expect(shown()).toBe('Appartamento');
    expect(outlet.querySelector<HTMLInputElement>('#nuovo-nome')?.value).toBe('Casa nuova');
    expect(outlet.querySelector('.new-steps .step .step-dot')?.textContent).toBe('1');
    expect(outlet.querySelector<HTMLInputElement>('#camera-2-nome')?.value).toBe('camera 2');
    expect(actions.create).not.toHaveBeenCalled();
  });

  it('proposes no rule, checks each step, and sends what was typed with one «Salva»', async () => {
    await open();
    type('nuovo-foglio', '00');
    firstStep();
    next();
    expect(error('nuovo-particella')).toBe('Scrivi foglio, particella e subalterno, o nessuno.');
    type('nuovo-particella', '000');
    type('nuovo-subalterno', '0');
    next();
    expect(shown()).toBe('Conto');
    next();
    expect(error('nuovo-locatore')).not.toBe('');
    type('nuovo-locatore', 'user1');
    type('nuovo-banca', 'b-1');
    next();
    expect(shown()).toBe('Contratto');
    type('nuovo-contratto', '3+2');
    type('nuovo-inizio', '13/2026');
    type('nuovo-fine', '9/2029');
    next();
    expect(error('nuovo-inizio')).toBe('Scrivi un mese come 10/2026.');
    type('nuovo-inizio', '10/2029');
    next();
    expect(error('nuovo-fine')).toBe('L’ultimo mese viene prima del primo.');
    type('nuovo-inizio', '10/2026');
    next();
    expect(shown()).toBe('Inquilini');
    type('camera-1-chi', ':nuova');
    type('camera-1-affitto', '400,00');
    type('camera-1-forfait', '0');
    next();
    expect(error('camera-1-persona')).toBe('Scrivi il nome dell’inquilino.');
    // The first month of the contract is proposed (user1, 16 Dec 2026).
    expect(error('camera-1-da')).toBe('');
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-da')?.value).toBe('10/2026');
    type('camera-1-persona', 'Persona nuova');
    type('camera-1-codice-fiscale', 'CODICE');
    type('camera-2-chi', 'p-1');
    type('camera-2-da', '11/2026');
    type('camera-2-affitto', '410,00');
    type('camera-2-forfait', '30,00');
    type('camera-2-caparra', '820,00');
    // A known person has no personal data here.
    expect(
      outlet.querySelector<HTMLElement>('#camera-2-codice-fiscale')?.closest('[hidden]'),
    ).not.toBeNull();
    next();
    // No step «Cartelle» (user1, 10 Dec 2026): the summary names Robin's three folders.
    expect(shown()).toBe('Riepilogo');
    expect(outlet.querySelector('#nuovo-cartella-affitti')).toBeNull();
    expect(outlet.querySelector('.new-summary')?.textContent).toContain(
      'Casa-nuova: Bollette, Contratti e Da_smistare',
    );
    expect(button('Salva').getAttribute('aria-label')).toBeNull();
    expect(outlet.querySelector('.new-summary')?.textContent).toContain(
      'Casa nuova, 2 posti letto',
    );
    expect(outlet.querySelector('.new-summary')?.textContent).toContain('2/2 camere');
    expect(actions.create).not.toHaveBeenCalled();
    button('Salva').click();
    expect(actions.create).toHaveBeenCalledWith({
      name: 'Casa nuova',
      locatore: 'user1',
      cadastre: [{ sheet: '00', parcel: '000', sub: '0' }],
      rooms: [
        {
          name: 'camera 1',
          tenant: {
            who: { name: 'Persona nuova', card: { taxCode: 'CODICE' } },
            from: '2026-10',
            rent: 40000,
            forfait: 0,
          },
        },
        {
          name: 'camera 2',
          tenant: {
            who: { tenantId: 'p-1' },
            from: '2026-11',
            rent: 41000,
            forfait: 3000,
            deposit: 82000,
          },
        },
      ],
      startMonth: 10,
      condoDifferenceTo: 'tenants',
      contract: { type: '3+2', start: '2026-10', end: '2029-09', settlement: 'semestrale' },
      account: { bankProfileId: 'b-1' },
    });
    await vi.waitFor(() => expect(actions.reload).toHaveBeenCalled());
  });

  const toTenants = () => {
    firstStep();
    next();
    type('nuovo-locatore', 'user1');
    next();
    type('nuovo-contratto', '3+2');
    type('nuovo-inizio', '10/2026');
    type('nuovo-fine', '9/2029');
    next();
    expect(shown()).toBe('Inquilini');
  };

  it('review I5: the tenants are checked against the contract and each other before «›»', async () => {
    await open();
    toTenants();
    type('camera-1-chi', 'p-1');
    type('camera-1-da', '9/2026');
    type('camera-1-a', '10/2029');
    type('camera-1-affitto', '400,00');
    type('camera-1-forfait', '0');
    type('camera-2-chi', 'p-1');
    type('camera-2-da', '10/2026');
    type('camera-2-affitto', '400,00');
    type('camera-2-forfait', '0');
    next();
    expect(shown()).toBe('Inquilini');
    expect(error('camera-1-da')).toBe('Il primo mese è fuori dai mesi del contratto.');
    expect(error('camera-1-a')).toBe('L’ultimo mese è dopo la fine del contratto.');
    expect(error('camera-2-chi')).toBe('Questa persona è già in un’altra camera.');
    expect(document.activeElement?.id).toBe('camera-1-da');
    type('camera-1-da', '10/2026');
    type('camera-1-a', '9/2026');
    type('camera-2-chi', ':nuova');
    type('camera-2-persona', ' USER2 ');
    next();
    expect(error('camera-1-da')).toBe('');
    expect(error('camera-1-a')).toBe('L’ultimo mese viene prima del primo.');
    expect(error('camera-2-persona')).toBe(
      'C’è già una persona che si chiama USER2: sceglila dall’elenco.',
    );
    type('camera-1-a', '');
    type('camera-2-persona', 'Persona nuova');
    next();
    expect(shown()).toBe('Riepilogo');
  });

  it('review I5 and M5: a refusal of a room goes back to it; «Indietro» waits for the save', async () => {
    let answer: (outcome: { ok: false; text: string }) => void = () => undefined;
    actions.create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    await open();
    toTenants();
    type('camera-2-chi', 'p-1');
    type('camera-2-da', '10/2026');
    type('camera-2-affitto', '400,00');
    type('camera-2-forfait', '0');
    next();
    // No required field on «Riepilogo»: no line about «*».
    const star = [...outlet.querySelectorAll<HTMLElement>('.field-help')].find(
      (p) => p.textContent === '* Campo obbligatorio',
    );
    expect(star?.hidden).toBe(true);
    button('Salva').click();
    expect(button('Indietro').disabled).toBe(true);
    answer({ ok: false, text: 'camera 2: i posti da ottobre 2026 non bastano.' });
    await vi.waitFor(() => expect(shown()).toBe('Inquilini'));
    expect(button('Indietro').disabled).toBe(false);
    expect(error('camera-2-chi')).toBe('camera 2: i posti da ottobre 2026 non bastano.');
    expect(document.activeElement?.id).toBe('camera-2-chi');
    expect(star?.hidden).toBe(false);
  });

  it('review M4 and M5: each step says what it is for; a done step says so; the cadastre error', async () => {
    await open();
    const box = outlet.querySelector('.new-section');
    const hint = box?.getAttribute('aria-describedby') ?? '';
    // Re-review m3: the legend stays the first child, the caption of the fieldset.
    expect(box?.firstElementChild?.tagName).toBe('LEGEND');
    expect(outlet.querySelector(`#${hint}`)?.textContent).toBe(
      'Nome, camere e regole del conguaglio.',
    );
    type('nuovo-foglio', '00');
    type('nuovo-subalterno', '0');
    firstStep();
    next();
    expect(error('nuovo-foglio')).toBe('');
    expect(error('nuovo-particella')).toBe('Scrivi foglio, particella e subalterno, o nessuno.');
    type('nuovo-particella', '000');
    next();
    expect(outlet.querySelector('.new-steps .step-done')?.textContent).toContain(' (fatto)');
    button('Indietro').click();
    expect(outlet.querySelector('.new-steps')?.textContent).not.toContain('(fatto)');
  });

  it('offers settlements every 3 and every 6 months (R515)', async () => {
    await open();
    const select = outlet.querySelector<HTMLSelectElement>('#nuovo-conguaglio');
    expect([...(select?.options ?? [])].map((o) => [o.value, o.text])).toEqual([
      ['', expect.any(String)],
      ['annuale', 'Ogni anno'],
      ['semestrale', 'Ogni 6 mesi'],
      ['trimestrale', 'Ogni 3 mesi'],
      ['intero-contratto', 'Tutto il contratto'],
    ]);
  });

  it('asks for the bank of an IBAN instead of dropping it', async () => {
    await open();
    firstStep();
    next();
    type('nuovo-locatore', 'user1');
    type('nuovo-iban', 'IT00');
    next();
    expect(error('nuovo-iban')).toBe('L’IBAN non è valido: controllalo.');
    type('nuovo-iban', 'GB82 WEST 1234 5698 7654 32');
    next();
    expect(error('nuovo-iban')).toBe('Per salvare l’IBAN scegli la banca del conto.');
    expect(shown()).toBe('Conto');
  });

  it('with no bank known yet, says where the account comes from instead of asking for it', async () => {
    actions.choices.mockResolvedValueOnce({ banks: [], people: [] });
    await open();
    expect(outlet.querySelector('#nuovo-banca')).toBeNull();
    expect(outlet.querySelector('#nuovo-iban')).toBeNull();
    expect(outlet.querySelector('.new-no-bank')?.textContent).toBe(
      'Il conto si collega dopo, quando importi il primo estratto conto: Da rivedere · Movimenti, «Importa estratto conto».',
    );
    firstStep();
    next();
    type('nuovo-locatore', 'user1');
    next();
    expect(shown()).toBe('Contratto');
  });

  it('keeps the names of the rooms when the beds change', async () => {
    await open();
    type('nuovo-posti', '1', 'input');
    type('camera-1-nome', 'mansarda');
    type('nuovo-posti', '3', 'input');
    type('camera-3-nome', 'studio');
    type('nuovo-posti', '1', 'input');
    expect(outlet.querySelectorAll('.new-room-names input')).toHaveLength(1);
    type('nuovo-posti', '12', 'input');
    expect(outlet.querySelector<HTMLInputElement>('#camera-3-nome')?.value).toBe('studio');
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-nome')?.value).toBe('mansarda');
    expect(outlet.querySelectorAll('.new-rooms > fieldset')).toHaveLength(12);
  });

  it('asks how many pertinenze and the cadastral data of each (user1, 16 Dec 2026)', async () => {
    await open();
    firstStep();
    const units = () =>
      [...outlet.querySelectorAll('.new-section .new-section legend')]
        .map((l) => l.textContent)
        .filter((t) => t.startsWith('Pertinenza'));
    type('nuovo-pertinenze', '2', 'input');
    expect(units()).toEqual(['Pertinenza 1', 'Pertinenza 2']);
    type('nuovo-pertinenza-1-foglio', '01');
    type('nuovo-pertinenze', 'x', 'input');
    next();
    expect(error('nuovo-pertinenze')).toBe('Scrivi un numero da 0 a 9.');
    type('nuovo-pertinenze', '1', 'input');
    expect(units()).toEqual(['Pertinenza 1']);
    next();
    // A pertinenza counted needs its three; the apartment's come first.
    expect(error('nuovo-pertinenza-1-particella')).toBe(
      'Scrivi foglio, particella e subalterno della pertinenza.',
    );
    type('nuovo-pertinenza-1-particella', '001');
    type('nuovo-pertinenza-1-subalterno', '9');
    next();
    expect(error('nuovo-foglio')).toBe('Scrivi prima i dati catastali dell’appartamento.');
    type('nuovo-foglio', '00');
    type('nuovo-particella', '000');
    type('nuovo-subalterno', '0');
    next();
    expect(shown()).toBe('Conto');
    // Typed again over 1, the second keeps nothing lost.
    button('Indietro').click();
    type('nuovo-pertinenze', '2', 'input');
    expect(outlet.querySelector<HTMLInputElement>('#nuovo-pertinenza-1-foglio')?.value).toBe('01');
    type('nuovo-pertinenze', '', 'input');
    expect(units()).toEqual([]);
    type('nuovo-pertinenze', '1', 'input');
    next();
    type('nuovo-locatore', 'user1');
    next();
    type('nuovo-contratto', '3+2');
    type('nuovo-inizio', '10/2026');
    type('nuovo-fine', '9/2029');
    next();
    next();
    button('Salva').click();
    expect(actions.create.mock.calls[0]?.[0].cadastre).toEqual([
      { sheet: '00', parcel: '000', sub: '0' },
      { sheet: '01', parcel: '001', sub: '9' },
    ]);
  });

  it('names each room as in the first step, proposes the first month, closes a tenant written in full', async () => {
    await open();
    firstStep();
    type('camera-1-nome', 'mansarda');
    toTenants();
    const legends = [...outlet.querySelectorAll('.new-rooms > fieldset > legend')].map(
      (l) => l.textContent,
    );
    expect(legends).toEqual(['mansarda', 'camera 2']);
    type('camera-1-chi', 'p-1');
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-da')?.value).toBe('10/2026');
    // A field typed is kept when the step is entered again.
    type('camera-1-da', '11/2026');
    button('Indietro').click();
    next();
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-da')?.value).toBe('11/2026');
    // A proposal left as it is follows a contract changed in the step before.
    expect(outlet.querySelector<HTMLInputElement>('#camera-2-da')?.value).toBe('10/2026');
    button('Indietro').click();
    type('nuovo-inizio', '12/2026');
    next();
    expect(outlet.querySelector<HTMLInputElement>('#camera-2-da')?.value).toBe('12/2026');
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-da')?.value).toBe('11/2026');
    button('Indietro').click();
    type('nuovo-inizio', '10/2026');
    next();
    const room = outlet.querySelector<HTMLElement>('.new-rooms > fieldset') ?? outlet;
    const fatto = room.querySelector<HTMLButtonElement>('.new-room-close');
    fatto?.click();
    expect(error('camera-1-affitto')).not.toBe('');
    expect(room.querySelector<HTMLElement>('.new-room-done')?.hidden).toBe(true);
    type('camera-1-affitto', '430');
    type('camera-1-forfait', '30');
    fatto?.click();
    expect(room.querySelector<HTMLElement>('.new-room-edit')?.hidden).toBe(true);
    expect(room.querySelector('.new-room-said')?.textContent).toBe(
      'user2 · da novembre 2026 · affitto € 430,00, forfait € 30,00',
    );
    const pencil = room.querySelector<HTMLButtonElement>('.new-room-done button');
    expect(pencil?.getAttribute('aria-label')).toBe('Modifica mansarda');
    expect(pencil?.className).toBe('icon-action');
    expect(document.activeElement).toBe(pencil);
    pencil?.click();
    expect(room.querySelector<HTMLElement>('.new-room-edit')?.hidden).toBe(false);
    expect(document.activeElement?.id).toBe('camera-1-chi');
    // A closed room with a field gone wrong opens again at «›».
    fatto?.click();
    type('camera-1-da', '9/2026');
    next();
    expect(error('camera-1-da')).toBe('Il primo mese è fuori dai mesi del contratto.');
    expect(room.querySelector<HTMLElement>('.new-room-edit')?.hidden).toBe(false);
  });
});

describe('the panels to change an apartment and add a tenant (plan 69)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren((outlet = document.createElement('div')));
  });
  const edit = {
    save: vi.fn<ApartmentEditActions['save']>(() => Promise.resolve({ ok: true, text: 'Fatto.' })),
    check: vi.fn<ApartmentEditActions['check']>(() => Promise.resolve(undefined)),
    toast: vi.fn(),
    reload: vi.fn(),
  };
  const choices: EditChoices = {
    banks: [],
    people: [{ id: 'p-1', name: 'user2' }],
    apartment: {
      id: 'a-1',
      name: 'Casa',
      address: 'Indirizzo',
      locatore: 'user1',
      rooms: ['camera 1', 'camera 2'],
      startMonth: 10,
      condoDifferenceTo: 'owner',
    },
    contract: {
      id: 'c-1',
      type: '1+1',
      start: month('2026-10'),
      end: month('2027-09'),
      settlement: 'annuale',
    },
    busyRooms: ['camera 1'],
    staying: [],
  };

  it('says nothing about renaming when no room has a tenant', () => {
    outlet.append(apartmentEditPanel({ ...choices, busyRooms: [] }, edit, vi.fn()));
    expect(outlet.querySelector('#modifica-camere-nota')).toBeNull();
    expect(outlet.querySelector('#modifica-camera-1')?.hasAttribute('readonly')).toBe(false);
  });

  it('opens with what is saved, keeps a busy room, and sends the change', async () => {
    outlet.append(apartmentEditPanel(choices, edit, vi.fn()));
    const value = (id: string) => outlet.querySelector<HTMLInputElement>(`#${id}`)?.value;
    expect(value('modifica-indirizzo')).toBe('Indirizzo');
    expect(value('modifica-inizio')).toBe('10/2026');
    expect(outlet.querySelector('#modifica-camera-1')?.hasAttribute('readonly')).toBe(true);
    expect(outlet.querySelector('#modifica-camera-2')?.hasAttribute('readonly')).toBe(false);
    // One line over the rooms says why, none under each room (16 Dec 2026).
    expect(outlet.textContent).not.toContain('Ha un inquilino');
    const note = outlet.querySelector('#modifica-camere-nota');
    expect(note?.textContent).toBe('Le camere con un inquilino non si rinominano.');
    expect(note?.parentElement?.querySelector('legend')?.textContent).toBe('Camere');
    expect(note?.nextElementSibling?.className).toBe('new-rooms');
    expect(outlet.querySelector('#modifica-camera-1')?.getAttribute('aria-describedby')).toContain(
      'modifica-camere-nota',
    );
    type('modifica-inizio', '1/2026');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    expect(edit.save.mock.calls[0]?.[0]).toEqual({
      address: 'Indirizzo',
      locatore: 'user1',
      rooms: ['camera 1', 'camera 2'],
      startMonth: 10,
      condoDifferenceTo: 'owner',
      contract: { type: '1+1', start: '2026-01', end: '2027-09', settlement: 'annuale' },
      confirmed: false,
    });
  });

  it('shows the cadastral data, checks them as the new apartment does, sends them (user1, 10 Dec)', async () => {
    const saved = { sheet: '00', parcel: '000', sub: '0' };
    outlet.append(
      apartmentEditPanel(
        { ...choices, apartment: { ...choices.apartment, cadastre: [saved] } },
        edit,
        vi.fn(),
      ),
    );
    const value = (id: string) => outlet.querySelector<HTMLInputElement>(`#${id}`)?.value;
    expect([
      value('modifica-foglio'),
      value('modifica-particella'),
      value('modifica-subalterno'),
    ]).toEqual(['00', '000', '0']);
    type('modifica-particella', '');
    button('Salva le modifiche').click();
    expect(edit.save).not.toHaveBeenCalled();
    expect(error('modifica-particella')).toBe('Scrivi foglio, particella e subalterno, o nessuno.');
    expect(document.activeElement?.id).toBe('modifica-particella');
    type('modifica-particella', '001');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    expect(edit.save.mock.calls[0]?.[0]).toMatchObject({
      cadastre: [{ sheet: '00', parcel: '001', sub: '0' }],
    });
  });

  it('keeps more than nine pertinenze saved (review R545)', async () => {
    const units = Array.from({ length: 12 }, (_, i) => ({
      sheet: '00',
      parcel: '000',
      sub: String(i),
    }));
    outlet.append(
      apartmentEditPanel(
        { ...choices, apartment: { ...choices.apartment, cadastre: units } },
        edit,
        vi.fn(),
      ),
    );
    expect(outlet.querySelector<HTMLInputElement>('#modifica-pertinenze')?.value).toBe('11');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    expect(edit.save.mock.calls[0]?.[0].cadastre).toEqual(units);
  });

  it('opens with the pertinenze saved and sends every unit back (user1, 16 Dec 2026)', async () => {
    const units = [
      { sheet: '00', parcel: '000', sub: '0' },
      { sheet: '00', parcel: '000', sub: '1' },
    ];
    outlet.append(
      apartmentEditPanel(
        { ...choices, apartment: { ...choices.apartment, cadastre: units } },
        edit,
        vi.fn(),
      ),
    );
    const value = (id: string) => outlet.querySelector<HTMLInputElement>(`#${id}`)?.value;
    expect(value('modifica-pertinenze')).toBe('1');
    expect(value('modifica-pertinenza-1-subalterno')).toBe('1');
    type('modifica-pertinenza-1-subalterno', '2');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    expect(edit.save.mock.calls[0]?.[0].cadastre).toEqual([
      units[0],
      { sheet: '00', parcel: '000', sub: '2' },
    ]);
  });

  it('asks for the confirmation next to its box when the beds change, before saving', async () => {
    outlet.append(apartmentEditPanel(choices, edit, vi.fn()));
    type('modifica-posti', '3', 'input');
    button('Salva le modifiche').click();
    expect(edit.save).not.toHaveBeenCalled();
    expect(error('modifica-conferma')).toContain('spunta per confermare');
    expect(document.activeElement?.id).toBe('modifica-conferma');
    outlet.querySelector<HTMLInputElement>('#modifica-conferma')?.click();
    expect(error('modifica-conferma')).toBe('');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    expect(edit.save.mock.calls[0]?.[0]).toMatchObject({
      rooms: ['camera 1', 'camera 2', 'camera 3'],
      confirmed: true,
    });
  });

  it('R518: a change of the periods says what depends on them, takes the moves, asks the yes', async () => {
    const recovery = (id: string, lost: boolean) => ({
      id,
      periodLabel: '2026-27',
      lost,
      text: `Recupero ${id}`,
      choices: ['2026-27, 1° semestre', '2026-27, 2° semestre'],
      ...(lost ? {} : { months: 'da gennaio 2027 a dicembre 2027' }),
    });
    const change: PeriodChange = {
      blocking: false,
      recoveries: [recovery('r1', true), recovery('r2', false)],
      closings: [],
      files: ['Casa/2026-27/Excel/Conguaglio.xlsx'],
    };
    edit.check.mockResolvedValue(change);
    outlet.append(apartmentEditPanel(choices, edit, vi.fn()));
    const settlement = outlet.querySelector<HTMLSelectElement>('#modifica-conguaglio');
    if (settlement === null) throw new Error('no field');
    settlement.value = 'semestrale';
    button('Salva le modifiche').click();
    await vi.waitFor(() =>
      expect(edit.toast).toHaveBeenLastCalledWith(
        'Guarda cosa dipende dai periodi di prima, poi salva di nuovo.',
      ),
    );
    const box = outlet.querySelector('.period-change');
    expect(box?.textContent).toContain('Recupero r1 · il periodo non ci sarà più');
    expect(box?.textContent).toContain(
      'Recupero r2 · il periodo avrà altri mesi, da gennaio 2027 a dicembre 2027',
    );
    expect(box?.textContent).toContain('Restano dove sono, non vengono spostati:');
    // A choice for each recovery, named by it; its own period is not among the moves.
    const selects = [...(box?.querySelectorAll('select') ?? [])];
    expect(selects.map((x) => x.getAttribute('aria-label'))).toEqual([
      'Nuovo periodo per: Recupero r1',
      'Nuovo periodo per: Recupero r2',
    ]);
    expect([...(selects[1]?.options ?? [])].map((o) => o.textContent)).toEqual([
      'Resta in «2026-27»',
      'Sposta in «2026-27, 1° semestre»',
      'Sposta in «2026-27, 2° semestre»',
    ]);
    button('Salva le modifiche').click();
    await vi.waitFor(() =>
      expect(edit.toast).toHaveBeenLastCalledWith(
        'Scegli il periodo nuovo dei recuperi il cui periodo non ci sarà più.',
      ),
    );
    if (selects[0] !== undefined) selects[0].value = '2026-27, 2° semestre';
    button('Salva le modifiche').click();
    await vi.waitFor(() =>
      expect(edit.toast).toHaveBeenLastCalledWith(
        'Guarda cosa dipende dai periodi di prima e spunta la conferma.',
      ),
    );
    expect(edit.save).not.toHaveBeenCalled();
    outlet.querySelector<HTMLInputElement>('#modifica-periodi-conferma')?.click();
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    expect(edit.save.mock.calls[0]?.[0].moves).toEqual([
      { recoveryId: 'r1', periodLabel: '2026-27, 2° semestre' },
    ]);
    edit.check.mockReset();
    edit.check.mockResolvedValue(undefined);
  });

  it('R518 (review I2): a reopened closing stops the change, with no yes to tick', async () => {
    edit.check.mockResolvedValue({
      blocking: true,
      recoveries: [],
      closings: [{ periodLabel: '2025-26', href: '#/appartamenti/a-1/conguaglio/2025-26' }],
      files: [],
    });
    outlet.append(apartmentEditPanel(choices, edit, vi.fn()));
    // That the name stays is said where it is edited; the rest is in the «i» (R542).
    const panel = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(panel.querySelector(':scope > .field-help')?.textContent).toBe(
      'Il nome resta: dà il nome alla cartella.',
    );
    expect(infoText(panel, 'Informazioni su Modifica appartamento')).toBe(
      'I dati di Casa, come sono salvati. Gli inquilini si aggiungono da «Inquilini».',
    );
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(outlet.querySelector('.period-change li')).not.toBeNull());
    const box = outlet.querySelector('.period-change');
    expect(box?.textContent).toContain('finché c’è il cambio non si può fare');
    expect(box?.querySelector('a')?.getAttribute('href')).toBe(
      '#/appartamenti/a-1/conguaglio/2025-26',
    );
    expect(outlet.querySelector('#modifica-periodi-conferma')).toBeNull();
    button('Salva le modifiche').click();
    await vi.waitFor(() =>
      expect(edit.toast).toHaveBeenLastCalledWith(
        'Una chiusura tiene il suo periodo: con questi periodi la modifica non si può salvare.',
      ),
    );
    expect(edit.save).not.toHaveBeenCalled();
    edit.check.mockReset();
    edit.check.mockResolvedValue(undefined);
  });

  it('R554: a renamed closing is said in the box and does not stop the change', async () => {
    edit.check.mockResolvedValue({
      blocking: false,
      recoveries: [],
      closings: [],
      relabels: [{ from: '2026-27', to: '2026-27, fino a marzo' }],
      files: [],
    });
    outlet.append(apartmentEditPanel(choices, edit, vi.fn()));
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(outlet.querySelector('.period-change li')).not.toBeNull());
    expect(outlet.querySelector('.period-change li')?.textContent).toBe(
      'La chiusura di «2026-27» diventa «2026-27, fino a marzo»: stessi mesi.',
    );
    expect(outlet.querySelector('#modifica-periodi-conferma')).toBeNull();
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(edit.save).toHaveBeenCalled());
    edit.check.mockReset();
    edit.check.mockResolvedValue(undefined);
  });

  it('marks the rooms with a tenant and takes an optional last month', async () => {
    const add = vi.fn<TenantAddActions['add']>(() => Promise.resolve({ ok: true, text: 'Fatto.' }));
    outlet.append(
      tenantAddPanel(
        { people: choices.people, rooms: ['camera 1', 'camera 2'], busyRooms: ['camera 1'] },
        { add, check: noChange, toast: vi.fn(), reload: vi.fn() },
        vi.fn(),
      ),
    );
    expect(
      infoText(
        outlet.querySelector('[role=dialog]') ?? outlet,
        'Informazioni su Aggiungi inquilino',
      ),
    ).toBe('Chi entra, in quale camera e da quale mese: il mese deve stare dentro un contratto.');
    const labels = [...outlet.querySelectorAll('#nuovo-inquilino-camera option')].map(
      (o) => o.textContent,
    );
    expect(labels).toContain('camera 1 · ha già un inquilino');
    expect(labels).toContain('camera 2');
    type('nuovo-inquilino-camera', 'camera 2');
    type('nuovo-inquilino-chi', 'p-1');
    type('nuovo-inquilino-da', '11/2026');
    type('nuovo-inquilino-a', '13/2026');
    type('nuovo-inquilino-affitto', '350');
    type('nuovo-inquilino-forfait', '20');
    button('Aggiungi inquilino').click();
    expect(add).not.toHaveBeenCalled();
    expect(error('nuovo-inquilino-a')).toBe('Scrivi un mese come 10/2026.');
    type('nuovo-inquilino-a', '6/2027');
    button('Aggiungi inquilino').click();
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    expect(add.mock.calls[0]?.[0]).toMatchObject({ from: '2026-11', to: '2027-06' });
  });

  it('adds a known person to a room, from a month, with rent and forfait', async () => {
    const add = vi.fn<TenantAddActions['add']>(() => Promise.resolve({ ok: true, text: 'Fatto.' }));
    outlet.append(
      tenantAddPanel(
        { people: choices.people, rooms: ['camera 1', 'camera 2'], room: 'camera 2' },
        { add, check: noChange, toast: vi.fn(), reload: vi.fn() },
        vi.fn(),
      ),
    );
    button('Aggiungi inquilino').click();
    expect(add).not.toHaveBeenCalled();
    expect(error('nuovo-inquilino-chi')).not.toBe('');
    type('nuovo-inquilino-chi', 'p-1');
    type('nuovo-inquilino-da', '11/2026');
    type('nuovo-inquilino-affitto', '350');
    type('nuovo-inquilino-forfait', '20');
    button('Aggiungi inquilino').click();
    await vi.waitFor(() => expect(add).toHaveBeenCalled());
    expect(add.mock.calls[0]?.[0]).toEqual({
      room: 'camera 2',
      who: { tenantId: 'p-1' },
      from: '2026-11',
      rent: 35000,
      forfait: 2000,
    });
  });
});

describe('the panel of «Modifica» on the page of a tenant (plan 72)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren((outlet = document.createElement('div')));
  });
  const save = vi.fn<TenantEditActions['save']>(() =>
    Promise.resolve({ ok: true, text: 'Fatto.' }),
  );
  const choices: TenantEditChoices = {
    tenantId: 'p-1',
    tenancyId: 's-1',
    takeover: false,
    rooms: ['camera 1', 'camera 2'],
    busyRooms: ['camera 2'],
    value: {
      name: 'user2',
      room: 'camera 1',
      from: month('2026-10'),
      rent: euro(40000),
      forfait: euro(3000),
      card: { taxCode: 'CODICE', idDocument: { number: 'N1', expiresOn: '2030-01-31' as ISODate } },
    },
  };
  const id = (what: string) => `modifica-inquilino-${what}`;

  it('opens with what is saved and sends it back unchanged', async () => {
    outlet.append(
      tenantEditPanel(choices, { save, check: noChange, toast: vi.fn(), reload: vi.fn() }, vi.fn()),
    );
    const value = (x: string) => outlet.querySelector<HTMLInputElement>(`#${id(x)}`)?.value;
    expect(value('nome')).toBe('user2');
    expect(value('da')).toBe('10/2026');
    expect(value('a')).toBe('');
    expect(value('codice-fiscale')).toBe('CODICE');
    expect(value('documento-scadenza')).toBe('31/01/2030');
    expect(
      [...outlet.querySelectorAll(`#${id('camera')} option`)].map((o) => o.textContent),
    ).toContain('camera 2 · ha già un inquilino');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]?.[0]).toEqual(choices.value);
  });

  it('stops on a wrong day and on document fields without the number', async () => {
    outlet.append(
      tenantEditPanel(choices, { save, check: noChange, toast: vi.fn(), reload: vi.fn() }, vi.fn()),
    );
    type(id('data-nascita'), '31/02/2000');
    button('Salva le modifiche').click();
    expect(save).not.toHaveBeenCalled();
    expect(error(id('data-nascita'))).toBe('Scrivi una data come 24/11/2026.');
    type(id('data-nascita'), '02/03/2000');
    type(id('documento'), '');
    button('Salva le modifiche').click();
    expect(save).not.toHaveBeenCalled();
    expect(error(id('documento'))).toBe(
      'Scrivi il numero del documento, o svuota gli altri suoi campi.',
    );
    expect(document.activeElement?.id).toBe(id('documento'));
    type(id('documento-scadenza'), '');
    type(id('a'), '06/2027');
    type(id('affitto'), '420');
    button('Salva le modifiche').click();
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]?.[0]).toEqual({
      ...choices.value,
      to: '2027-06',
      rent: 42000,
      card: { taxCode: 'CODICE', birthDate: '2000-03-02' },
    });
  });

  it('says that a takeover keeps room and months', () => {
    outlet.append(
      tenantEditPanel(
        { ...choices, takeover: true },
        { save, check: noChange, toast: vi.fn(), reload: vi.fn() },
        vi.fn(),
      ),
    );
    expect(outlet.textContent).toContain(
      'In un subentro camera, primo e ultimo mese restano quelli del subentro.',
    );
  });
});
