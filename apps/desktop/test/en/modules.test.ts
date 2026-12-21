import { describe, expect, it, vi } from 'vitest';
import { ADVANCE_NOTE, starterDocx } from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY } from '../../src/demo-data';
import { renderModules } from '../../src/modules';
import type { ModulesActions } from '../../src/modules';
import { createModule, fieldLabel, loadModulesPage, moduleNeeds } from '../../src/modules-data';
import type { ModulesView } from '../../src/modules-data';
import { openTrialFolder } from '../../src/trial-folder';

const today = DEMO_TODAY as ISODate;
const VIEW: ModulesView = {
  apartmentId: 'a1',
  stays: [
    {
      tenancyId: 's1',
      tenant: 'user1',
      room: 'camera 1',
      from: '2026-10' as YearMonth,
      to: '2027-09' as YearMonth,
    },
  ],
  forms: [
    {
      kind: 'promessa',
      title: 'Deposit and commitment (contract promise)',
      last: { on: '2026-11-03' as ISODate, tenant: 'user1' },
    },
  ],
  templates: {},
};
const actions = (templates: string[]): ModulesActions => ({
  templates: vi.fn(() => Promise.resolve(templates)),
  needs: vi.fn(() =>
    Promise.resolve({
      ok: true as const,
      needs: { filled: ['inquilino'], asked: ['a', 'b'], note: false },
    }),
  ),
  create: vi.fn(() => Promise.resolve({ ok: true as const, text: 'Done.' })),
  toast: vi.fn(),
  reload: vi.fn(),
  importTemplates: vi.fn(),
});

describe('«Moduli» in English', () => {
  it('the list of the forms and the first step', async () => {
    const outlet = document.createElement('div');
    document.body.replaceChildren(outlet);
    const act = actions([]);
    renderModules(outlet, { kind: 'ready', view: VIEW, actions: act });
    expect(outlet.querySelector('.list-detail')?.textContent).toBe(
      'A new tenant reserves the room, before signing',
    );
    expect(outlet.textContent).toContain('Last: 03/11/2026, user1');
    expect(outlet.textContent).toContain('Import templates');
    const prepare = outlet.querySelector<HTMLButtonElement>('.list-row button');
    expect(prepare?.getAttribute('aria-label')).toBe(
      'Prepare: Deposit and commitment (contract promise)',
    );
    prepare?.click();
    await vi.waitFor(() => expect(outlet.querySelector('form')).not.toBeNull());
    const text = outlet.textContent ?? '';
    expect(text).toContain(
      'Robin puts the data of the records in your template; the text does not change.',
    );
    // When it is used stays in sight (R542).
    expect(outlet.querySelector('.payable-panel > p.field-help')?.textContent).toBe(
      'A new tenant reserves the room, before signing',
    );
    expect(text).toContain('user1, camera 1 (from October 2026 to September 2027)');
    expect(text).toContain(
      'The Modelli folder has no Word template (.docx) yet: put one there or copy it with «Import templates».',
    );
  });

  it('the names of the fields', () => {
    expect(fieldLabel('inquilino')).toBe('Tenant');
    expect(fieldLabel('acconto_spese_mensile')).toBe('Monthly advance payment for expenses');
    // A placeholder of the owners' template: its own name.
    expect(fieldLabel('canone_massimo')).toBe('Canone massimo');
  });
});

describe('a form written in English', () => {
  it('says it in English; the file keeps its Italian name', async () => {
    const t = await openTrialFolder();
    const { store } = t;
    const view = await loadModulesPage(store, { apartmentId: 'demo-1', today });
    if (view.status !== 'loaded') throw new Error(view.status);
    expect(view.view.forms.map((f) => f.title)).toContain('Rent commitment');
    const choice = {
      kind: 'impegno-canone' as const,
      tenancyId: view.view.stays[0]?.tenancyId ?? '',
      templatePath: 'Modelli/impegno-canone.docx',
    };
    const needs = await moduleNeeds(store, choice, today);
    if (!needs.ok) throw new Error(needs.text);
    const values = Object.fromEntries([...needs.needs.asked, ADVANCE_NOTE].map((f) => [f, 'x']));
    const done = await createModule({ store }, choice, values, today);
    expect(done.text).toMatch(
      /^Form saved in [^/[]+\/Contratti\/\d{4}-\d{4}\/Inquilini\/.+__impegno_canone\.docx\.$/,
    );
    expect((await createModule({ store }, choice, values, today)).text).toBe(
      'Today’s form already exists: move or rename it to make a new one.',
    );
    await store.writeNewFile('Modelli/altro.docx', starterDocx('restituzione'));
    const other = await moduleNeeds(
      store,
      { ...choice, templatePath: 'Modelli/altro.docx' },
      today,
    );
    expect(!other.ok && other.text).toMatch(
      /^The template has placeholders this form does not know: .*quota_pulizia.*\.$/,
    );
  });
});
