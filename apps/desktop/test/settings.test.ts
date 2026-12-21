import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSettings } from '../src/settings';
import type { GroupActions, GroupRow, SettingsActions, SettingsState } from '../src/settings';
import { infoText } from './helpers/info';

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
  renderSettings(outlet, state, [{ id: 'aspetto', card }]);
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
/** «Togli» is in the «⋯» of its row (choice 13, R601): opens it and picks `item`. */
const fromMenu = (name: string, item: string) => {
  const more = button(`Azioni: ${name}`);
  more.click();
  const pick = [
    ...(more.closest('.row-menu')?.querySelectorAll<HTMLButtonElement>('.row-menu-item') ?? []),
  ].find((b) => b.textContent === item);
  if (pick === undefined) throw new Error(`no item ${item}`);
  pick.click();
  return more;
};

beforeEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren((outlet = document.createElement('div')));
});

describe('«Impostazioni» (plan 55)', () => {
  it('shows the folder, the people and the cards in one column, and goes to the card of a section', () => {
    draw(ready({ folder: '/Dropbox/Gruppo' }));
    // What the page is goes in the «i» beside its title (R542).
    expect(
      infoText(outlet.querySelector('.title-info') ?? outlet, 'Informazioni su Impostazioni'),
    ).toBe(
      'Valgono per tutto il gruppo, salvo aspetto, aggiornamenti e cartella locale, che sono di questo computer.',
    );
    const text = outlet.textContent;
    expect(text).toContain('/Dropbox/Gruppo');
    // One sign says it is in use and can be written; no words for it on the page (R574).
    const sign = (): Element | null => outlet.querySelector('.settings-cards .settings-sign .sign');
    expect(sign()?.className).toBe('sign sign-ok');
    expect(sign()?.getAttribute('aria-label')).toBe('In uso · cartella leggibile e scrivibile');
    expect(text).not.toContain('Cartella leggibile');
    expect(text).not.toContain('formato dei dati');
    expect(text).toContain('questo computer · ultima modifica 24/11/2026');
    expect(text).toContain('nessuna modifica');
    expect(text).toContain('Giallo: importo 20,00%. Rosso: nessuna soglia.');
    // An apartment without its own thresholds: «Come tutti», and its button «Soglie proprie».
    expect(text).toContain('Come tutti');
    expect(button('Soglie proprie: soglie di Alfa').textContent).toBe('Soglie proprie');
    // No side menu (16 Dec 2026): the cards one after the other.
    expect(outlet.querySelector('nav')).toBeNull();
    // How to add a person is in the «i» beside the title of the card, not under the list (R573).
    const people = [...outlet.querySelectorAll<HTMLElement>('.settings-cards > section')].find(
      (c) => c.querySelector('h2')?.textContent === 'Persone del gruppo',
    );
    expect(infoText(people ?? outlet, 'Informazioni su Persone del gruppo')).toBe(
      'Per aggiungere una persona, condividi la cartella del gruppo: aprendo Robin sceglierà «Apri una cartella di Robin». Non servono password.',
    );
    expect(people?.querySelector('.title-info > h2 + .legend-host')).not.toBeNull();
    expect(people?.querySelector(':scope > .setting-help')).toBeNull();
    expect(
      [...outlet.querySelectorAll('.settings-cards > section')].map(
        (c) => c.querySelector('h2')?.textContent,
      ),
    ).toEqual([
      'Cartelle dei gruppi',
      'Persone del gruppo',
      'Regole e controlli',
      'Soglie dei consumi',
      'Tasso legale',
      '',
    ]);
    // Opened for a section, the page goes to its card.
    draw(ready({ focus: 'tassi' }));
    expect(document.activeElement?.tagName).toBe('H2');
    expect(document.activeElement?.textContent).toBe('Tasso legale');
    draw(ready({ writable: false }));
    expect(sign()?.className).toBe('sign sign-todo');
    expect(sign()?.getAttribute('title')).toBe('In uso · cartella da controllare');
    expect(outlet.textContent).not.toContain('da controllare');
    expect(outlet.textContent).not.toContain('formato dei dati');
    expect(outlet.textContent).toContain('Dati inventati: nessuna cartella');
  });

  it('puts the explanations of thresholds, remembered rules and tolerance in «i» (audit A2, A3)', () => {
    draw();
    const cardOf = (title: string) =>
      [...outlet.querySelectorAll<HTMLElement>('.settings-cards > section')].find(
        (c) => c.querySelector('h2')?.textContent === title,
      ) ?? outlet;
    expect(infoText(cardOf('Soglie dei consumi'), 'Informazioni su Soglie dei consumi')).toContain(
      'Quanto una bolletta può scostarsi dalle precedenti',
    );
    expect(cardOf('Soglie dei consumi').querySelector(':scope > .setting-help')).toBeNull();
    const rules = cardOf('Regole e controlli');
    expect(infoText(rules, 'Informazioni su Regole e controlli')).toBe(
      'Tolleranza dell’F24 dell’IMU: quanto un F24 può scostarsi dalla rata attesa (o dal totale dell’anno, se c’è solo quello) e valere lo stesso.',
    );
    expect(rules.querySelector('.setting-help')?.textContent).toBe('1,00% (valore di partenza)');
    expect(rules.textContent?.split('quanto un F24')).toHaveLength(2);
  });

  it('leaves the keyboard where it was when the data of the folder arrive', () => {
    const card = document.createElement('section');
    const inside = document.createElement('button');
    card.append(inside);
    const extras = [{ id: 'aspetto', card }];
    renderSettings(outlet, { kind: 'loading' }, extras);
    inside.focus();
    renderSettings(outlet, ready(), extras);
    expect(document.activeElement).toBe(inside);
  });

  it('keeps the cards of this computer when the folder does not read', () => {
    draw({ kind: 'error', reason: 'unreadable', onRetry: vi.fn() });
    expect(outlet.querySelector('.settings-cards > section > h2')).not.toBeNull();
    expect(outlet.querySelector('nav')).toBeNull();
  });

  it('lists the remembered rules, and takes one away', async () => {
    // R574: no rule, no card.
    draw();
    expect(outlet.textContent).not.toContain('Regole ricordate');
    // The last rule taken away: the keyboard goes to the title of the page.
    draw(ready({ focus: 'ricordate' }));
    expect(document.activeElement?.tagName).toBe('H1');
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
    expect(outlet.textContent).toContain('Regole ricordate');
    expect(outlet.textContent).toContain('Utenze di Alfa · dal conto «Conto» · dal 01/03/2026');
    expect(outlet.textContent).toContain('F24 dell’IMU · dal conto «Conto»');
    expect(outlet.textContent).not.toContain('rule-1');
    actions.reload.mockClear();
    actions.removeRule.mockResolvedValueOnce({ ok: false, text: 'No.' });
    // Even alone, «Togli» is in the «⋯» of the row (choice 13, R601), with the icon of removing.
    expect(outlet.querySelector('.btn-danger')).toBeNull();
    const take = fromMenu('fornitore', 'Togli');
    expect(take.closest('.row-menu')?.querySelector('.row-menu-item .icon-trash')).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.toast).toHaveBeenCalledWith('No.');
    expect([take.disabled, actions.reload.mock.calls.length]).toEqual([false, 0]);
    expect(document.activeElement).toBe(take);
    fromMenu('fornitore', 'Togli');
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.removeRule).toHaveBeenLastCalledWith(rules[0]);
    expect(actions.reload).toHaveBeenCalledWith('ricordate');
    actions.removeRule.mockRejectedValueOnce(new Error('x'));
    fromMenu('F24 senza controparte', 'Togli');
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
    expect(outlet.querySelector('[aria-label="Azioni: Alfa"]')).toBeNull();
    expect(outlet.querySelector('[aria-label="Azioni: Tutti gli appartamenti"]')).toBeNull();
    // The common row keeps the place of «⋯», so the pencils line up (R601 round 1).
    const common = button('Modifica: soglie di Tutti gli appartamenti').closest('.icon-actions');
    expect(common?.lastElementChild?.className).toBe('icon-action-slot');
    expect(common?.lastElementChild?.getAttribute('aria-hidden')).toBe('true');
    const own = button('Azioni: Beta').closest('.icon-actions');
    expect(own?.querySelector('.icon-action-slot')).toBeNull();
    fromMenu('Beta', 'Togli le soglie proprie');
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.removeThresholds).toHaveBeenLastCalledWith('a-2');
    expect(actions.toast).toHaveBeenLastCalledWith('Fatto.');
    expect(actions.reload).toHaveBeenLastCalledWith('soglie');
    fromMenu('tasso del 2026', 'Togli');
    await new Promise((resolve) => setTimeout(resolve));
    expect(actions.removeRate).toHaveBeenLastCalledWith('2026');
    expect(actions.reload).toHaveBeenLastCalledWith('tassi');
  });

  it('an empty tolerance goes back to the start, a typed one is sent, a wrong one stops', async () => {
    draw();
    button('Modifica: Tolleranza dell’F24 dell’IMU').click();
    // Its reach, for the whole group, is said where the change is made (R542): no «i».
    const tolerance = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(tolerance.querySelector(':scope > .field-help')?.textContent).toBe(
      'Vale per tutto il gruppo, anche per gli F24 già assegnati alle rate.',
    );
    expect(tolerance.querySelector('.info-button')).toBeNull();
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
    // What it overwrites stays in sight; the rest is in the «i» (R542).
    const rate = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(rate.querySelector(':scope > .field-help')?.textContent).toBe(
      'Un tasso già scritto per lo stesso anno viene sostituito.',
    );
    expect(infoText(rate, 'Informazioni su Aggiungi un tasso legale')).toBe(
      'Serve agli interessi della caparra. Lo scrivi tu: Robin non lo cerca e non lo conosce.',
    );
    button('Soglie proprie: soglie di Alfa').click();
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
    // «Modifica» is the pencil with its tooltip (R601).
    const pencil = button('Modifica: tasso del 2026');
    expect([pencil.className, pencil.textContent]).toEqual(['icon-action', '']);
    expect(pencil.closest('.icon-action-host')?.querySelector('[role=tooltip]')?.textContent).toBe(
      'Modifica',
    );
    pencil.click();
    type('tasso-valore', '1,75');
    save();
    expect(actions.rate).toHaveBeenLastCalledWith({ year: '2026', bp: 175 });
    button('Annulla').click();
    expect(document.activeElement).toBe(button('Modifica: tasso del 2026'));
  });
});

describe('«Cartelle dei gruppi» (plan 104)', () => {
  const groupActions = {
    open: vi.fn<GroupActions['open']>(done),
    relocate: vi.fn<GroupActions['relocate']>(done),
    forget: vi.fn<GroupActions['forget']>(done),
    add: vi.fn(),
  };
  const rows = [
    { folder: '/Dropbox/Gruppo', label: 'Gruppo A', userName: 'user1', current: true },
    { folder: '/Dropbox/Gruppo B', label: 'Gruppo B', userName: 'user2', current: false },
  ];
  const withGroups = (list: readonly GroupRow[] = rows) =>
    ready({
      folder: '/Dropbox/Gruppo',
      groups: list,
      actions: { ...actions, groups: groupActions },
    });
  const card = () =>
    [...outlet.querySelectorAll('section.card')].find(
      (c) => c.querySelector('h2')?.textContent === 'Cartelle dei gruppi',
    ) as HTMLElement;
  const rowOf = (name: string) =>
    [...card().querySelectorAll('.setting')].find(
      (r) => r.querySelector('.setting-name')?.textContent === name,
    ) as HTMLElement;
  const labels = (el: Element) => [...el.querySelectorAll('button')].map((b) => b.textContent);
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('lists the groups, the open one first and in use, the others with their actions', () => {
    draw(withGroups());
    expect(card().textContent).toContain('/Dropbox/Gruppo · tu sei user1');
    expect(card().textContent).toContain('/Dropbox/Gruppo B · tu sei user2');
    // R574: one sign on the folder in use, nothing written; none on the others.
    expect(card().textContent).not.toContain('In uso');
    expect(card().querySelector('.settings-you')).toBeNull();
    expect(card().querySelectorAll('.sign')).toHaveLength(1);
    const sign = rowOf('Gruppo A').firstElementChild?.firstElementChild;
    expect(sign?.className).toBe('sign sign-ok');
    expect(sign?.getAttribute('aria-label')).toBe('In uso · cartella leggibile e scrivibile');
    expect(sign?.getAttribute('title')).toBe('In uso · cartella leggibile e scrivibile');
    expect(rowOf('Gruppo B').querySelector('.sign')).toBeNull();
    expect(labels(rowOf('Gruppo A'))).toEqual(['Cambia posizione']);
    expect(labels(rowOf('Gruppo B'))).toEqual(['Apri', 'Cambia posizione', "Togli dall'elenco"]);
    // «Aggiungi cartella» is on the row of the title.
    const add = card().querySelector('h2')?.nextElementSibling;
    expect(add?.textContent).toBe('Aggiungi cartella');
    expect(add?.className).toBe('btn btn-small btn-secondary');
    expect(card().textContent).not.toContain('Cartella leggibile');
    draw({ ...withGroups(), writable: false } as SettingsState);
    expect(rowOf('Gruppo A').querySelector('.sign')?.className).toBe('sign sign-todo');
    expect(rowOf('Gruppo A').querySelector('.sign')?.getAttribute('aria-label')).toBe(
      'In uso · cartella da controllare',
    );
    expect(card().textContent).not.toMatch(/ws-|u-1|workspaceId|userId/);
  });

  it('puts the open group first, and says nothing of the person when the name is missing', () => {
    draw(
      withGroups([
        { folder: '/Dropbox/Gruppo B', label: 'Gruppo B', current: false },
        { folder: '/Dropbox/Gruppo', label: 'Gruppo A', userName: 'user1', current: true },
      ]),
    );
    expect(card().querySelector('.setting-name')?.textContent).toBe('Gruppo A');
    expect(rowOf('Gruppo B').textContent).not.toContain('tu sei');
  });

  it('with one group there is no «Apri» and no «Togli»', () => {
    draw(withGroups(rows.slice(0, 1)));
    expect(labels(card())).toEqual(['Aggiungi cartella', 'Cambia posizione']);
  });

  it('without the list the card is the one of today', () => {
    draw(ready({ folder: '/Dropbox/Gruppo' }));
    expect(card().textContent).toContain('/Dropbox/Gruppo · percorso di questo computer');
    expect(labels(card())).toEqual([]);
  });

  it('«Apri»: a refusal is said in a message and nothing is drawn again', async () => {
    groupActions.open.mockResolvedValueOnce({ ok: false, text: 'Non raggiungo la cartella.' });
    draw(withGroups());
    const before = outlet.querySelector('.settings-cards');
    expect(before).not.toBeNull();
    rowOf('Gruppo B').querySelectorAll('button')[0]?.click();
    await tick();
    expect(groupActions.open).toHaveBeenCalledWith('/Dropbox/Gruppo B');
    expect(actions.toast).toHaveBeenCalledWith('Non raggiungo la cartella.');
    expect(actions.reload).not.toHaveBeenCalled();
    expect(outlet.querySelector('.settings-cards')).toBe(before);
  });

  it('«Cambia posizione»: cancelled says nothing; done says it and draws the section again', async () => {
    groupActions.relocate.mockResolvedValueOnce(undefined);
    draw(withGroups());
    rowOf('Gruppo B').querySelectorAll('button')[1]?.click();
    await tick();
    expect(groupActions.relocate).toHaveBeenCalledWith('/Dropbox/Gruppo B');
    expect(actions.toast).not.toHaveBeenCalled();
    groupActions.relocate.mockResolvedValueOnce({ ok: true, text: 'Nuova posizione salvata.' });
    rowOf('Gruppo B').querySelectorAll('button')[1]?.click();
    await tick();
    expect(actions.toast).toHaveBeenCalledWith('Nuova posizione salvata.');
    expect(actions.reload).toHaveBeenCalledWith('cartella');
  });

  it('«Togli» asks first: «Annulla» does nothing, the second button forgets', async () => {
    draw(withGroups());
    rowOf('Gruppo B').querySelectorAll('button')[2]?.click();
    const panel = card().querySelector('.payables-slot') as HTMLElement;
    expect(panel.textContent).toContain("Togli «Gruppo B» dall'elenco");
    expect(panel.textContent).toContain(
      'Robin dimentica questa cartella su questo computer. I file restano dove sono.',
    );
    [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Annulla')?.click();
    expect(groupActions.forget).not.toHaveBeenCalled();
    expect(panel.textContent).toBe('');
    rowOf('Gruppo B').querySelectorAll('button')[2]?.click();
    [...panel.querySelectorAll('button')]
      .find((b) => b.textContent === "Togli dall'elenco")
      ?.click();
    await tick();
    expect(groupActions.forget).toHaveBeenCalledExactlyOnceWith('/Dropbox/Gruppo B');
    expect(actions.toast).toHaveBeenCalledWith('Fatto.');
    expect(actions.reload).toHaveBeenCalledWith('cartella');
  });

  it("«Togli dall'elenco» closes with Esc and with «Annulla», no «×» (audit A12, R601)", () => {
    draw(withGroups());
    const opener = rowOf('Gruppo B').querySelectorAll('button')[2];
    opener?.click();
    const panel = card().querySelector('.payables-slot') as HTMLElement;
    panel
      .querySelector('[role=dialog]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.textContent).toBe('');
    expect(document.activeElement).toBe(opener);
    opener?.click();
    expect(panel.querySelector('.settle-head button')).toBeNull();
    [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Annulla')?.click();
    expect(panel.textContent).toBe('');
    expect(groupActions.forget).not.toHaveBeenCalled();
  });

  it('«Aggiungi cartella» leads to the first start', () => {
    draw(withGroups());
    [...card().querySelectorAll('button')]
      .find((b) => b.textContent === 'Aggiungi cartella')
      ?.click();
    expect(groupActions.add).toHaveBeenCalledOnce();
  });

  it('two groups with the same name are told apart by the short path, never by an id', () => {
    draw(
      withGroups([
        {
          folder: '/Dropbox/Gruppo',
          label: 'Gruppo A (Dropbox › Gruppo)',
          userName: 'user1',
          current: true,
        },
        {
          folder: '/Volumes/Disco/Gruppo',
          label: 'Gruppo A (Disco › Gruppo)',
          userName: 'user1',
          current: false,
        },
      ]),
    );
    const names = [...card().querySelectorAll('.setting-name')].map((n) => n.textContent);
    expect(names).toEqual(['Gruppo A (Dropbox › Gruppo)', 'Gruppo A (Disco › Gruppo)']);
    const aria = [...card().querySelectorAll('button')].map((x) => x.getAttribute('aria-label'));
    expect(aria).toContain('Cambia posizione: Gruppo A (Dropbox › Gruppo)');
    expect(aria).toContain('Apri: Gruppo A (Disco › Gruppo)');
    expect(aria).toContain('Cambia posizione: Gruppo A (Disco › Gruppo)');
    expect(new Set(aria.filter((x) => x !== null)).size).toBe(
      aria.filter((x) => x !== null).length,
    );
    expect(card().innerHTML).not.toMatch(/ws-|u-1|workspaceId|userId/);
  });

  it('gives the keyboard back to the button after a refusal or an error', async () => {
    groupActions.open.mockResolvedValueOnce({ ok: false, text: 'No.' });
    draw(withGroups());
    const open = rowOf('Gruppo B').querySelectorAll('button')[0] as HTMLButtonElement;
    open.focus();
    open.click();
    await tick();
    expect(document.activeElement).toBe(open);
    groupActions.open.mockRejectedValueOnce(new Error('x'));
    open.click();
    await tick();
    expect(document.activeElement).toBe(open);
  });
});
