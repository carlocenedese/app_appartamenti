import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, YearMonth } from '@bollette/core';
import {
  apartmentEditPanel,
  apartmentPanel,
  contractNewPanel,
  tenantAddPanel,
  tenantEditPanel,
} from '../../src/apartment-new';
import type { EditChoices } from '../../src/apartment-new-data';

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
const label = (id: string) => outlet.querySelector(`label[for="${id}"]`)?.textContent;
const actions = {
  toast: vi.fn(),
  reload: vi.fn(),
};
const month = (m: string) => m as YearMonth;

beforeEach(() => {
  document.body.replaceChildren((outlet = document.createElement('div')));
});

describe('«Aggiungi appartamento» in English', () => {
  it('steps, fields, checks, the room line and the summary', () => {
    const create = vi.fn(() => Promise.resolve({ ok: true as const, text: 'Done.' }));
    outlet.append(
      apartmentPanel(
        { banks: [{ id: 'b-1', name: 'Test bank' }], people: [] },
        { ...actions, choices: vi.fn(), create },
        vi.fn(),
      ),
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('Add apartment');
    expect([...outlet.querySelectorAll('.step-text')].map((s) => s.textContent)).toEqual([
      'Apartment',
      'Account',
      'Contract',
      'Tenants',
      'Summary',
    ]);
    expect(button('Next').getAttribute('aria-label')).toBeNull();
    expect(label('nuovo-differenza')).toContain('Building fees difference charged to');
    expect(label('nuovo-pertinenze')).toContain('Related units');
    // Foglio, particella and subalterno stay Italian, marked for screen readers.
    expect(outlet.querySelector('label[for="nuovo-foglio"]')?.getAttribute('lang')).toBe('it');
    expect(outlet.querySelector('label[for="nuovo-nome"]')?.hasAttribute('lang')).toBe(false);
    type('nuovo-foglio', '00');
    button('Next').click();
    expect(error('nuovo-nome')).toBe('Write the name of the apartment.');
    expect(error('nuovo-particella')).toBe(
      'Write foglio, particella and subalterno, or none of them.',
    );
    expect(error('nuovo-posti')).toBe('Write a number from 1 to 20.');
    type('nuovo-foglio', '');
    type('nuovo-nome', 'New flat');
    type('nuovo-posti', '2', 'input');
    expect(label('camera-1-nome')).toContain('Name of room 1');
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-nome')?.value).toBe('camera 1');
    type('nuovo-conguaglio', 'semestrale');
    type('nuovo-annualita', '10');
    type('nuovo-differenza', 'tenants');
    button('Next').click();
    type('nuovo-locatore', 'user1');
    button('Next').click();
    type('nuovo-contratto', 'altro');
    type('nuovo-inizio', '13/2026');
    type('nuovo-fine', '9/2029');
    button('Next').click();
    expect(error('nuovo-inizio')).toBe('Write a month, such as 10/2026.');
    expect(outlet.querySelector<HTMLInputElement>('#nuovo-inizio')?.placeholder).toBe('mm/yyyy');
    type('nuovo-inizio', '10/2026');
    button('Next').click();
    // The fourth step proposes the first month of the contract to each room (not by its title).
    expect(outlet.querySelector('[aria-current="step"] .step-text')?.textContent).toBe('Tenants');
    expect(outlet.querySelector<HTMLInputElement>('#camera-1-da')?.value).toBe('10/2026');
    type('camera-1-chi', ':nuova');
    type('camera-1-persona', 'Person one');
    type('camera-1-affitto', '400,00');
    type('camera-1-forfait', '0');
    button('Done').click();
    expect(outlet.querySelector('.new-room-said')?.textContent).toBe(
      'Person one · from October 2026 · rent € 400,00, flat-rate contribution € 0,00',
    );
    button('Next').click();
    const summary = [...outlet.querySelectorAll('.new-summary dd')].map((d) => d.textContent);
    expect([...outlet.querySelectorAll('.new-summary dt')].map((d) => d.textContent)).toEqual([
      'Apartment',
      'Account',
      'Contract',
      'Tenants',
      'Folders',
    ]);
    expect(summary).toEqual([
      'New flat, 2 beds',
      'No account for now',
      'other type, from October 2026 to September 2029, settlement every 6 months',
      '1 of 2 rooms',
      'New-flat: Bollette, Contratti and Da_smistare',
    ]);
  });
});

const editChoices: EditChoices = {
  banks: [],
  people: [{ id: 'p-1', name: 'user2' }],
  apartment: {
    id: 'a1',
    name: 'Flat One',
    locatore: 'user1',
    rooms: ['camera 1', 'camera 2'],
    startMonth: 10,
    condoDifferenceTo: 'owner',
    supplyCodes: ['IT001E00000000'],
  },
  contract: {
    id: 'c1',
    type: '1+1',
    start: month('2026-10'),
    end: month('2027-09'),
    settlement: 'annuale',
  },
  busyRooms: ['camera 1'],
  staying: [{ tenancyId: 't1', name: 'user2', room: 'camera 1', lastMonth: month('2027-05') }],
};

describe('the other panels of an apartment in English', () => {
  it('«Modifica appartamento»', () => {
    outlet.append(
      apartmentEditPanel(
        editChoices,
        { ...actions, save: vi.fn(), check: vi.fn(() => Promise.resolve(undefined)) },
        vi.fn(),
      ),
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('Edit apartment');
    expect([...outlet.querySelectorAll('legend')].map((l) => l.textContent)).toEqual([
      'Apartment',
      'Landlord',
      'Contract',
      'Rules',
      'Rooms',
      'Utility codes',
    ]);
    expect(outlet.querySelector('#modifica-camere-nota')?.textContent).toBe(
      'Rooms with a tenant cannot be renamed.',
    );
    expect(outlet.querySelector('.new-codes button')?.getAttribute('aria-label')).toBe(
      'Remove the code IT001E00000000',
    );
    type('modifica-posti', '3', 'input');
    button('Save changes').click();
    expect(error('modifica-conferma')).toBe(
      'Beds and the start of the lease year change every settlement: tick to confirm.',
    );
  });

  it('«Nuovo contratto», «Aggiungi inquilino» and «Modifica» of a tenant', () => {
    outlet.append(
      contractNewPanel(
        editChoices,
        { ...actions, add: vi.fn(), check: vi.fn(() => Promise.resolve(undefined)) },
        vi.fn(),
      ),
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('New contract · Flat One');
    expect(outlet.querySelector('.field-check span')?.textContent).toBe(
      'user2 · camera 1 · leaves 05/2027',
    );
    expect(button('Add contract')).toBeDefined();
    outlet.replaceChildren(
      tenantAddPanel(
        { people: [], rooms: ['camera 1', 'camera 2'], busyRooms: ['camera 1'] },
        { ...actions, add: vi.fn(), check: vi.fn(() => Promise.resolve(undefined)) },
        vi.fn(),
      ),
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('Add tenant');
    expect(
      [...outlet.querySelectorAll('#nuovo-inquilino-camera option')].map((o) => o.textContent),
    ).toEqual(['Choose', 'camera 1 · already has a tenant', 'camera 2']);
    button('Add tenant').click();
    expect(error('nuovo-inquilino-camera')).toBe('Choose the room.');
    expect(error('nuovo-inquilino-chi')).toBe('Choose the tenant.');
    outlet.replaceChildren(
      tenantEditPanel(
        {
          tenantId: 'p-1',
          tenancyId: 't1',
          takeover: true,
          rooms: ['camera 1'],
          busyRooms: [],
          value: {
            name: 'user2',
            room: 'camera 1',
            from: month('2026-10'),
            rent: 40000 as Cents,
            forfait: 0 as Cents,
            card: {},
          },
        },
        { ...actions, save: vi.fn(), check: vi.fn(() => Promise.resolve(undefined)) },
        vi.fn(),
      ),
    );
    expect(outlet.querySelector('h2')?.textContent).toBe('Edit user2');
    expect(outlet.textContent).toContain(
      'The stay from October 2026: what you change applies to the whole stay.',
    );
    expect([...outlet.querySelectorAll('legend')].map((l) => l.textContent)).toEqual([
      'Tenant',
      'Rent',
      'Personal data',
    ]);
  });
});
