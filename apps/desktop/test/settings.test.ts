import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSettings } from '../src/settings';
import type { SettingsActions, SettingsState } from '../src/settings';

let outlet: HTMLElement;
const done = () => Promise.resolve({ ok: true, text: 'Fatto.' });
const actions = {
  tolerance: vi.fn<SettingsActions['tolerance']>(done),
  thresholds: vi.fn<SettingsActions['thresholds']>(done),
  rate: vi.fn<SettingsActions['rate']>(done),
  removeRule: vi.fn<SettingsActions['removeRule']>(done),
  removeThresholds: vi.fn<SettingsActions['removeThresholds']>(done),
  removeRate: vi.fn<SettingsActions['removeRate']>(done),
  toast: vi.fn(),
  reload: vi.fn(),
};
const ready = (over: Record<string, unknown> = {}): SettingsState => ({
  kind: 'ready',
  view: {
    groupName: 'Gruppo di prova',
    dataFormat: 6,
    people: [
      { id: 'u-1', name: 'user1', you: true, lastAt: '2026-11-24T08:00:00.000Z' },
      { id: 'u-2', name: 'user2', you: false },
    ],
    imuTolerance: { bp: 100, isDefault: true },
    thresholds: [
      { name: 'Tutti gli appartamenti', limits: { giallo: { amount: 2000 }, rosso: {} } },
      { apartmentId: 'a-1', name: 'Alfa' },
    ],
    rates: [{ year: '2026', bp: 160 }],
    rules: [],
  },
  writable: true,
  actions,
  ...over,
});
const draw = (state: SettingsState = ready()) => {
  const card = document.createElement('section');
  card.append(document.createElement('h2'));
  renderSettings(outlet, state, [{ id: 'aspetto', label: 'Aspetto', card }]);
};
const button = (label: string) => {
  const b = [...outlet.querySelectorAll('button')].find(
    (x) => (x.getAttribute('aria-label') ?? x.textContent) === label,
  );
  if (b === undefined) throw new Error(`no button ${label}`);
  return b;
};
const type = (id: string, value: string) => {
  const input = outlet.querySelector<HTMLInputElement>(`#${id}`);
  if (input === null) throw new Error(`no ${id}`);
  input.value = value;
};
const error = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent;
const save = () => button('Salva').click();

beforeEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren((outlet = document.createElement('div')));
});

describe('«Impostazioni» (plan 55)', () => {
  it('shows the folder, the people and the sections, each leading to its card', () => {
    draw(ready({ folder: '/Dropbox/Gruppo' }));
    const text = outlet.textContent;
    expect(text).toContain('/Dropbox/Gruppo');
    expect(text).toContain('Cartella leggibile e scrivibile · formato dei dati 6');
    expect(text).toContain('questo computer · ultima modifica 24/11/2026');
    expect(text).toContain('nessuna modifica');
    expect(text).toContain('Giallo: importo 20,00%. Rosso: nessuna soglia.');
    expect(text).toContain('Come «Tutti gli appartamenti».');
    expect([...outlet.querySelectorAll('.settings-link')].map((b) => b.textContent)).toEqual([
      'Cartella e utenti',
      'Regole e controlli',
      'Soglie dei consumi',
      'Tasso legale',
      'Regole ricordate',
      'Aspetto',
    ]);
    button('Tasso legale').click();
    expect(document.activeElement?.textContent).toBe('Tasso legale');
    expect(outlet.querySelector('[aria-current]')?.textContent).toBe('Tasso legale');
    draw(ready({ writable: false }));
    expect(outlet.textContent).toContain('Cartella da controllare');
    expect(outlet.textContent).toContain('Dati inventati: nessuna cartella');
  });

  it('leaves the keyboard where it was when the data of the folder arrive', () => {
    const card = document.createElement('section');
    const inside = document.createElement('button');
    card.append(inside);
    const extras = [{ id: 'aspetto', label: 'Aspetto', card }];
    renderSettings(outlet, { kind: 'loading' }, extras);
    inside.focus();
    renderSettings(outlet, ready(), extras);
    expect(document.activeElement).toBe(inside);
    button('Aspetto').focus();
    renderSettings(outlet, ready(), extras);
    expect(document.activeElement).toBe(button('Aspetto'));
  });

  it('keeps the cards of this computer when the folder does not read', () => {
    draw({ kind: 'error', reason: 'unreadable', onRetry: vi.fn() });
    expect([...outlet.querySelectorAll('.settings-link')].map((b) => b.textContent)).toEqual([
      'Aspetto',
    ]);
  });

  it('lists the remembered rules, and takes one away', async () => {
    draw();
    expect(outlet.textContent).toContain('Nessuna: si ricordano in «Da rivedere');
    const rules = [
      {
        kind: 'movementRule' as const,
        id: 'rule-1',
        counterparty: 'fornitore',
        incoming: false,
        as: 'utenze' as const,
        apartments: ['Alfa'],
        account: 'Conto',
        from: '2026-03-01',
      },
      { kind: 'imuRule' as const, id: 'imur-1', incoming: false, apartments: [], account: 'Conto' },
    ];
    const base = ready();
    draw(ready({ view: { ...(base.kind === 'ready' ? base.view : {}), rules } }));
    expect(outlet.textContent).toContain('Utenze di Alfa · dal conto «Conto» · dal 01/03/2026');
    expect(outlet.textContent).toContain('F24 dell’IMU · dal conto «Conto»');
    expect(outlet.textContent).not.toContain('rule-1');
    actions.reload.mockClear();
    actions.removeRule.mockResolvedValueOnce({ ok: false, text: 'No.' });
    const take = button('Togli la regola: fornitore');
    take.click();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.toast).toHaveBeenCalledWith('No.');
    expect([take.disabled, actions.reload.mock.calls.length]).toEqual([false, 0]);
    take.click();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.removeRule).toHaveBeenLastCalledWith(rules[0]);
    expect(actions.reload).toHaveBeenCalledWith('ricordate');
    actions.removeRule.mockRejectedValueOnce(new Error('x'));
    button('Togli la regola: F24 senza controparte').click();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.toast).toHaveBeenLastCalledWith('Non è stato possibile: riprova.');
  });

  it('takes away the own thresholds of an apartment and a rate (plan 85)', async () => {
    const base = ready();
    if (base.kind !== 'ready') throw new Error('not ready');
    draw(
      ready({
        view: {
          ...base.view,
          thresholds: [
            ...base.view.thresholds,
            { apartmentId: 'a-2', name: 'Beta', limits: { giallo: {}, rosso: {} } },
          ],
        },
      }),
    );
    // Only an apartment with thresholds of its own; never the common ones.
    expect(outlet.textContent).toContain('Togli le soglie proprie');
    expect(
      [...outlet.querySelectorAll('button')].filter((b) =>
        b.getAttribute('aria-label')?.startsWith('Togli le soglie proprie'),
      ),
    ).toHaveLength(1);
    button('Togli le soglie proprie: Beta').click();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.removeThresholds).toHaveBeenLastCalledWith('a-2');
    expect(actions.toast).toHaveBeenLastCalledWith('Fatto.');
    expect(actions.reload).toHaveBeenLastCalledWith('soglie');
    button('Togli il tasso del 2026').click();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.removeRate).toHaveBeenLastCalledWith('2026');
    expect(actions.reload).toHaveBeenLastCalledWith('tassi');
  });

  it('an empty tolerance goes back to the start, a typed one is sent, a wrong one stops', async () => {
    draw();
    button('Modifica: Tolleranza dell’F24 dell’IMU').click();
    save();
    expect(actions.tolerance).toHaveBeenLastCalledWith(null);
    await Promise.resolve();
    await Promise.resolve();
    expect(actions.toast).toHaveBeenCalledWith('Fatto.');
    expect(actions.reload).toHaveBeenCalledExactlyOnceWith('regole');
    draw(ready({ focus: 'regole' }));
    expect(document.activeElement?.textContent).toBe('Regole e controlli');
    actions.tolerance.mockClear();
    draw();
    button('Modifica: Tolleranza dell’F24 dell’IMU').click();
    for (const bad of ['1.5', 'uno', '-1', '1,555']) {
      type('impostazione-tolleranza', bad);
      save();
      expect(error('impostazione-tolleranza')).toBe(
        'Scrivi una percentuale con la virgola, come 2,50.',
      );
    }
    type('impostazione-tolleranza', '100,01');
    save();
    expect(error('impostazione-tolleranza')).toBe('Al massimo 100,00%.');
    expect(actions.tolerance).not.toHaveBeenCalled();
    type('impostazione-tolleranza', '2,5%');
    save();
    expect(actions.tolerance).toHaveBeenCalledExactlyOnceWith(250);
  });

  it('thresholds: the saved ones in their boxes, an empty box is none, zero is zero', () => {
    draw();
    button('Modifica: soglie di Tutti gli appartamenti').click();
    expect(outlet.querySelector<HTMLInputElement>('#soglia-giallo-amount')?.value).toBe('20,00');
    type('soglia-giallo-amount', '');
    type('soglia-giallo-consumption', '0');
    type('soglia-rosso-unitPrice', '150');
    save();
    expect(actions.thresholds).toHaveBeenCalledExactlyOnceWith({
      giallo: { consumption: 0 },
      rosso: { unitPrice: 15000 },
    });
  });

  it('thresholds of an apartment name it; every wrong box is said; one panel at a time', () => {
    draw();
    button('Aggiungi un tasso: tasso legale').click();
    button('Modifica: soglie di Alfa').click();
    expect(outlet.querySelectorAll('.settle-panel')).toHaveLength(1);
    expect(document.activeElement?.textContent).toBe('Soglie dei consumi · Alfa');
    type('soglia-giallo-amount', 'x');
    type('soglia-rosso-amount', 'y');
    save();
    expect(error('soglia-giallo-amount')).not.toBe('');
    expect(error('soglia-rosso-amount')).not.toBe('');
    expect(actions.thresholds).not.toHaveBeenCalled();
    type('soglia-giallo-amount', '');
    type('soglia-rosso-amount', '');
    save();
    expect(actions.thresholds).toHaveBeenCalledWith({ apartmentId: 'a-1', giallo: {}, rosso: {} });
    button('Annulla').click();
  });

  it('a rate: the year and the value are required; a change keeps its year', () => {
    draw();
    button('Aggiungi un tasso: tasso legale').click();
    save();
    expect([error('tasso-anno'), error('tasso-valore')]).toEqual([
      'Scrivi l’anno, come 2026.',
      'Scrivi una percentuale, come 2,50.',
    ]);
    type('tasso-anno', '2027');
    type('tasso-valore', '0');
    save();
    expect(actions.rate).toHaveBeenLastCalledWith({ year: '2027', bp: 0 });
    draw();
    button('Modifica: tasso del 2026').click();
    type('tasso-valore', '1,75');
    save();
    expect(actions.rate).toHaveBeenLastCalledWith({ year: '2026', bp: 175 });
    button('Chiudi').click();
    expect(document.activeElement).toBe(button('Modifica: tasso del 2026'));
  });
});
