import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cents } from '@bollette/core';
import type { ISODate } from '@bollette/core';
import { renderCondo } from '../../src/condo';
import type { CondoActions } from '../../src/condo';
import {
  addCondoDocument,
  addCondoRate,
  loadCondoPage,
  removeAdministrator,
  saveAdministrator,
  saveSupplier,
} from '../../src/condo-data';
import type { CondoView } from '../../src/condo-data';
import { DEMO_TODAY, demoCondo } from '../../src/demo-data';
import { recentOperations } from '../../src/notifications';
import { openTrialFolder } from '../../src/trial-folder';
import { infoText } from '../helpers/info';

const FLAT = 'demo-1';
const today = DEMO_TODAY as ISODate;

let outlet: HTMLElement;
beforeEach(() => {
  outlet = document.createElement('div');
  document.body.replaceChildren(outlet);
});
const demo = (): CondoView => {
  const data = demoCondo(FLAT);
  if (data.status !== 'loaded') throw new Error(data.status);
  return data.view;
};
const show = (view: CondoView) =>
  renderCondo(outlet, {
    kind: 'ready',
    view,
    actions: {
      addDocument: vi.fn(),
      addRate: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
      refresh: vi.fn(),
      autoRegister: vi.fn(),
      saveSupplier: vi.fn(),
      removeSupplier: vi.fn(),
      saveAdministrator: vi.fn(),
      removeAdministrator: vi.fn(),
    } as unknown as CondoActions,
  });
const texts = (selector: string) =>
  [...outlet.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? '');

describe('«Condominio» in English', () => {
  it('the figures, the instalments and the cards', () => {
    show(demo());
    expect(texts('.rent-box .figure-label').filter((_, i) => i % 2 === 0)).toEqual([
      'Total for the unit',
      'Tenants’ share',
      'Owner',
    ]);
    expect(texts('thead th').slice(0, 3)).toEqual(['Instalment', 'Due date', 'Instalment amount']);
    expect(texts('tbody .list-title-plain')).toEqual([
      '1st instalment',
      '2nd instalment',
      '3rd instalment',
    ]);
    expect(texts('tbody .list-detail')[0]).toMatch(/^from [A-Z][a-z]+ \d{4} to [A-Z][a-z]+ \d{4}$/);
    expect(texts('section.card > h3')[0]).toBe('Building manager');
    expect(outlet.textContent).toContain('Not arrived yet');
    expect(
      infoText(
        outlet.querySelector('.condo-heading') ?? outlet,
        'About Instalments of the financial year',
      ),
    ).toBe('An instalment goes into the settlement when its debit is in the bank statement.');
    expect(texts('.condo-buttons button')).toEqual([
      'Add instalment',
      'Add budget or final accounts',
    ]);
  });

  it('the suppliers: trades, states and «Registra da solo»', () => {
    show(demo());
    const section = outlet.querySelector('.condo-suppliers');
    expect(section?.querySelector('h2')?.textContent).toBe('Suppliers');
    const text = section?.textContent ?? '';
    for (const t of [
      'Utilities (from the bills)',
      'Elettra Energia · Electricity',
      'Last bill 12/11/2026 · trusted',
      'Last bill 20/10/2026 · to confirm once',
      'Maintenance and other contacts',
      'Plumber · Idraulico Prova',
      'also Appartamento due',
    ]) {
      expect(text).toContain(t);
    }
    const boxes = [...(section?.querySelectorAll('input[type=checkbox]') ?? [])];
    expect(boxes[1]?.getAttribute('aria-label')).toBe('Record automatically: Gasnova · Gas');
    expect(infoText(section ?? outlet, 'About Record automatically')).toBe(
      'It applies to this supplier in every apartment. Off: Robin always asks for confirmation.',
    );
  });

  it('the building manager: the card, its «⋯» and its panel', () => {
    const card = () =>
      [...outlet.querySelectorAll('section.card')].find(
        (c) => c.querySelector(':scope > h3')?.textContent === 'Building manager',
      );
    show({ ...demo(), administrators: [] });
    expect(card()?.textContent).toContain('Not in the contacts yet.');
    const add = card()?.querySelector('button');
    expect(add?.textContent).toBe('+ Add building manager');
    add?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe('Add building manager');
    expect(texts('.payables-slot .field-label')).toEqual(['Name *', 'Phone', 'Email']);
    expect(texts('.payables-slot button')).toEqual(['Cancel', 'Save']);
    outlet.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(outlet.querySelector('#amm-nome-errore')?.textContent).toBe('Write the name.');
    show(demo());
    expect(card()?.querySelector('.row-menu-button')?.getAttribute('aria-label')).toBe(
      'Actions: Studio Ferri',
    );
    expect(texts('section.card .row-menu-item')).toEqual(['Edit', 'Remove']);
    expect(card()?.querySelector('.list-detail')).toBeNull();
    card()?.querySelector<HTMLButtonElement>('.row-menu-item')?.click();
    expect(outlet.querySelector('[role=dialog] h2')?.textContent).toBe('Edit · Studio Ferri');
    // One of several apartments says so, as a supplier row.
    show({
      ...demo(),
      administrators: [{ id: 'amm-1', name: 'Studio Ferri', others: ['Appartamento due'] }],
    });
    expect(card()?.querySelector('.list-detail')?.textContent).toBe('also Appartamento due');
  });

  it('the panels of a document and of an instalment', () => {
    show(demo());
    [...outlet.querySelectorAll('button')].find((b) => b.textContent === 'Add instalment')?.click();
    const labels = () => texts('.payables-slot .field-label');
    expect(labels()).toEqual(
      expect.arrayContaining([
        'Financial year *',
        'Kind *',
        'Instalments in the year *',
        'Which instalment *',
        'Previous year’s settlement',
      ]),
    );
    expect(
      [...outlet.querySelectorAll<HTMLOptionElement>('#condo-rata option')]
        .map((o) => o.text)
        .slice(1, 4),
    ).toEqual(['1st', '2nd', '3rd']);
  });

  it('writes in English; the journal stays Italian', async () => {
    const folder = await openTrialFolder();
    const io = {
      store: folder.store,
      profileId: folder.userId,
      clock: folder.clock,
      newId: folder.newId,
    };
    expect(
      await saveSupplier(io, {
        trade: 'elettricista',
        name: 'Elettricista Prova',
        apartmentIds: [FLAT],
      }),
    ).toMatchObject({ ok: true, text: 'Supplier added.' });
    const [saved] = await recentOperations(io.store);
    expect(saved?.summary).toBe('Salvato il fornitore Elettricista.');
    expect(await removeAdministrator(io, 'amm-1')).toMatchObject({
      ok: true,
      text: 'Building manager removed.',
    });
    expect(await saveAdministrator(io, { id: 'amm-1', apartmentId: FLAT, name: 'x' })).toEqual({
      ok: false,
      text: 'This building manager is no longer there.',
      gone: true,
    });
    expect(await saveAdministrator(io, { apartmentId: FLAT, name: 'Studio Prova' })).toMatchObject({
      ok: true,
      text: 'Building manager added.',
    });
    expect((await recentOperations(io.store))[0]?.summary).toBe('Contatto della rubrica salvato.');
    const added = await loadCondoPage(folder.store, { apartmentId: FLAT, today });
    const made = added.status === 'loaded' ? added.view.administrators[0] : undefined;
    expect(
      await saveAdministrator(io, { id: made?.id ?? '', apartmentId: FLAT, name: 'Studio Nuovo' }),
    ).toMatchObject({ ok: true, text: 'Building manager saved.' });
    const doc = {
      apartmentId: FLAT,
      esercizio: '2026-27',
      kind: 'preventivo',
      total: cents(100),
    } as const;
    expect((await addCondoDocument(io, doc)).text).toBe(
      'The 2026-27 budget already exists. It is not written again from here; if it is among the latest operations, it can be undone in History.',
    );
    expect(
      (
        await addCondoRate(io, {
          apartmentId: FLAT,
          esercizio: '2027-28',
          rateIndex: 1,
          rateCount: 3,
          dueDate: '2027-10-10' as ISODate,
          rata: cents(0),
          quotaProprieta: cents(0),
          conguaglioPrec: cents(0),
          extraordinary: false,
        })
      ).text,
    ).toBe('Instalment amount and settlement together make zero: there is no debit.');
    const page = await loadCondoPage(folder.store, { apartmentId: FLAT, today });
    expect(page.status).toBe('loaded');
  });
});
