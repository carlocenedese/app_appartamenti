import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import {
  PaymentSchema,
  TenancySchema,
  TenantSchema,
  commitChange,
  loadAll,
  recordPath,
  saveLegalRate,
} from '@bollette/core';
import { assessFolder } from '../src/folder-data';
import { keepUndone, recentOperations, undoAutomatic, undoWrote } from '../src/notifications';
import { depositCard, takeoverCard, takeoverCards } from '../src/takeover';
import type { TakeoverActions } from '../src/takeover';
import {
  depositStatement,
  keepDepositOn,
  loadTakeover,
  registerTakeover,
} from '../src/takeover-data';
import type { DepositStatement, TakeoverForm, TakeoverOptions } from '../src/takeover-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';
import { DEMO_TODAY } from '../src/demo-data';
import { infoText } from './helpers/info';

const today = DEMO_TODAY as ISODate;
const FLAT = 'demo-1';
const io = (t: TrialFolder) => ({
  store: t.store,
  readPdf: t.readPdf,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const euro = (n: number) => n as Cents;
const optionsOf = async (t: TrialFolder, tenantId: string) =>
  (await loadTakeover(t.store, { apartmentId: FLAT, tenantId, today }, false))?.options;
const formOf = (o: TakeoverOptions, over: Partial<TakeoverForm> = {}): TakeoverForm => ({
  outTenancyId: o.outTenancyId,
  lastMonth: '2027-02' as YearMonth,
  who: { name: 'Persona nuova' },
  rent: euro(40000),
  forfait: euro(0),
  deposit: euro(80000),
  end: '2027-09' as YearMonth,
  ...over,
});
const people = async (t: TrialFolder) =>
  (await loadAll(t.store, 'tenant', TenantSchema)).records.map((r) => r.name);

describe('the takeover on the folder (plan 56)', () => {
  it('offers the months inside the stay and the contract, and nothing to who was taken over', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    expect(options?.people.some((p) => p.id === 't2')).toBe(false);
    expect(options?.months.length).toBeGreaterThan(0);
    const [stay] = (await loadAll(t.store, 'tenancy', TenancySchema)).records.filter(
      (x) => x.id === options?.outTenancyId,
    );
    expect(options?.months[0]).toBe(stay?.from);
    expect((options?.months.at(-1) ?? '') <= (stay?.to ?? '9999-12')).toBe(true);
    expect(options?.openEnd).toBe(stay?.to === undefined);
    expect((options?.ends[0] ?? '') > (options?.months[0] ?? '')).toBe(true);
    // t4 leaves with a takeover already recorded.
    expect(await optionsOf(t, 't4')).toBeUndefined();
    expect(await optionsOf(t, 'nobody')).toBeUndefined();
  });

  it('records it with a new person, shows it and Cronologia takes it back', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    if (options === undefined) throw new Error('no options');
    const before = await people(t);
    expect(await registerTakeover(io(t), formOf(options))).toEqual({
      ok: true,
      text: 'Subentro registrato. Si annulla da Cronologia.',
    });
    expect(await people(t)).toEqual(expect.arrayContaining([...before, 'Persona nuova']));
    const stays = async () => (await loadAll(t.store, 'tenancy', TenancySchema)).records;
    expect((await stays()).find((x) => x.id === options.outTenancyId)?.to).toBe('2027-02');
    const into = (await stays()).find((x) => x.from === '2027-03');
    expect(into).toMatchObject({
      apartmentId: FLAT,
      ...(options.room === undefined ? {} : { room: options.room }),
      monthlyRent: 40000,
      monthlyForfait: 0,
      expectedDeposit: 80000,
    });
    expect(await assessFolder(t.store)).toEqual([]);
    expect(await optionsOf(t, 't2')).toBeUndefined();
    const [op] = (await recentOperations(t.store)).filter((o) => o.undoable);
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('undone-takeover');
    // One operation (plan 82): the undo takes the new person away too.
    expect(await people(t)).toEqual(before);
    expect((await optionsOf(t, 't2'))?.outTenancyId).toBe(options.outTenancyId);
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('refused-takeover');
    expect(undoWrote('refused-takeover')).toBe(false);
    expect(await assessFolder(t.store)).toEqual([]);
  });

  it('leaves nothing written when it is refused', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    if (options === undefined) throw new Error('no options');
    const before = await people(t);
    const [known] = options.people;
    expect(
      (await registerTakeover(io(t), formOf(options, { who: { name: ` ${known?.name ?? ''} ` } })))
        .text,
    ).toBe('C’è già una persona con questo nome: sceglila dall’elenco.');
    expect(
      await registerTakeover(io(t), formOf(options, { lastMonth: '2090-01' as YearMonth })),
    ).toEqual({ ok: false, text: 'Controlla i mesi e gli importi: Robin non può salvarli.' });
    expect(
      (await registerTakeover(io(t), formOf(options, { outTenancyId: 'gone' }))).text,
    ).toContain('ricarica la pagina');
    // The new person of the refused writes is gone.
    expect(await people(t)).toEqual(before);
    expect(await assessFolder(t.store)).toEqual([]);
  });

  it('records it with a known person, once for a stay', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    const here = (await loadAll(t.store, 'tenancy', TenancySchema)).records
      .filter((x) => x.apartmentId === FLAT)
      .map((x) => x.tenantId);
    const known = options?.people.find((p) => !here.includes(p.id));
    if (options === undefined || known === undefined) throw new Error('no options');
    const before = await people(t);
    // Somebody who has another room in the same months.
    expect(await registerTakeover(io(t), formOf(options, { who: { tenantId: 't1' } }))).toEqual({
      ok: false,
      text: 'Chi entra ha già un posto in questo appartamento da marzo 2027.',
    });
    const form = formOf(options, { who: { tenantId: known.id } });
    expect((await registerTakeover(io(t), form)).ok).toBe(true);
    expect(await people(t)).toEqual(before);
    expect(
      await registerTakeover(
        io(t),
        formOf(options, { who: { name: 'Altra persona' }, lastMonth: '2027-01' as YearMonth }),
      ),
    ).toEqual({ ok: false, text: 'Un subentro per questa presenza c’è già: ricarica la pagina.' });
    expect(await people(t)).toEqual(before);
  });

  it('writes nothing, not even the new person, while the folder needs a look', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    if (options === undefined) throw new Error('no options');
    // A copy made by the synchronisation, of a record the takeover does not read.
    const copied = await t.store.readJson('_app/dati/user/u-1.json');
    await t.store.writeJsonAtomic('_app/dati/user/u-1 (conflicted copy 2026-11-24).json', copied);
    const files = await t.store.list('_app/dati/tenant');
    expect(await registerTakeover(io(t), formOf(options))).toEqual({
      ok: false,
      text: 'La cartella va controllata: per ora non si può scrivere.',
    });
    expect(await t.store.list('_app/dati/tenant')).toEqual(files);
  });

  it('does not touch what an interrupted write could have left', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    if (options === undefined) throw new Error('no options');
    const people = await t.store.list('_app/dati/tenant');
    const write = t.store.writeJsonAtomic.bind(t.store);
    vi.spyOn(t.store, 'writeJsonAtomic').mockImplementation((path, value) =>
      path.includes('/tenancy/') ? Promise.reject(new Error('disk')) : write(path, value),
    );
    const result = await registerTakeover(io(t), formOf(options));
    vi.restoreAllMocks();
    expect(result.text).toContain('La scrittura si è interrotta');
    // The end of who leaves is the first record of the operation: the new person is not written.
    expect(await t.store.list('_app/dati/tenant')).toEqual(people);
  });

  it('undoes nothing once who comes in has a payment', async () => {
    const t = await openTrialFolder();
    const options = await optionsOf(t, 't2');
    if (options === undefined) throw new Error('no options');
    await registerTakeover(io(t), formOf(options));
    const into = (await loadAll(t.store, 'tenancy', TenancySchema)).records.find(
      (x) => x.from === '2027-03',
    );
    const pay = {
      id: 'pay-new',
      v: 1,
      rev: 1,
      apartmentId: FLAT,
      tenantId: into?.tenantId,
      kind: 'caparra',
      amount: 80000,
      date: '2026-11-20',
      confirmed: true,
      source: 'manual',
    };
    await t.store.writeJsonAtomic('_app/dati/payment/pay-new.json', pay);
    const op = (await recentOperations(t.store)).find(
      (o) => o.summary === 'Registrato un subentro.',
    );
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('refused-takeover');
  });

  it('gives the statement of the core with the charges typed, and says what stops it', async () => {
    const t = await openTrialFolder();
    const query = { apartmentId: FLAT, tenantId: 't4', today, extraCharges: [] };
    for (const year of ['2025', '2026']) {
      await saveLegalRate(t.store, { year, rateBp: 200 }, t.userId, t.clock, t.newId);
    }
    const plain = await depositStatement(t.store, query);
    if (plain.state !== 'computed') throw new Error(plain.text);
    const charged = await depositStatement(t.store, {
      ...query,
      extraCharges: [{ label: 'Recupero chiavi', amount: euro(5000) }],
    });
    if (charged.state !== 'computed') throw new Error(charged.text);
    // Rule 5: no bill of any kind is known, then one that is not paid yet.
    expect(plain.missing).toEqual([]);
    const bill = {
      id: 'b-luce',
      v: 1,
      rev: 1,
      apartmentId: FLAT,
      category: 'elettricita' as const,
      supplier: 'Fornitore',
      periodStart: today,
      periodEnd: today,
      amount: euro(4000),
      includedInConguaglio: true,
      sharedWithTenants: true,
      fileHash: 'h',
      filePath: 'x.pdf',
    };
    await commitChange(
      t.store,
      {
        profileId: t.userId,
        kind: 'test.seed',
        summary: 'Dati di prova.',
        changes: [{ path: recordPath('bill', bill.id), after: bill }],
      },
      t.clock,
      t.newId,
    );
    const late = await depositStatement(t.store, query);
    expect(late.state === 'computed' && late.missing).toEqual([
      'Luce: novembre 2026, dicembre 2026',
    ]);
    expect(charged.total).toBe(plain.total - 5000);
    expect(charged.lines.at(-1)).toEqual({ label: 'Recupero chiavi', amount: -5000 });
    expect(await depositStatement(t.store, { ...query, tenantId: 'nobody' })).toMatchObject({
      state: 'refused',
      text: 'Nessuna caparra versata e confermata: non c’è niente da restituire.',
    });
  });
});

describe('«Caparra trattenuta» on the folder (#31, E6)', () => {
  it('records the return at 0, says what is marked, and refuses a second time', async () => {
    const t = await openTrialFolder();
    const query = { apartmentId: FLAT, tenantId: 't4', today };
    for (const year of ['2025', '2026']) {
      await saveLegalRate(t.store, { year, rateBp: 200 }, t.userId, t.clock, t.newId);
    }
    const first = await keepDepositOn(io(t), query, today);
    if (!first.ok) throw new Error(first.text);
    expect(first.text).toContain('Caparra registrata come restituita a € 0,00.');
    expect(first.text).toContain(
      'Il saldo del conguaglio si segna da solo quando chiudi il periodo.',
    );
    expect(first.text).toContain('Si annulla da Cronologia.');
    expect(first.undo).toHaveLength(1);
    const kept = (await loadAll(t.store, 'payment', PaymentSchema)).records.find(
      (p) => p.id === 'pay-trattenuta-demo-1-t4',
    );
    expect(kept).toMatchObject({ amount: 0, kind: 'caparra', date: today });
    expect(await keepDepositOn(io(t), query, today)).toEqual({
      ok: false,
      text: 'La caparra è già stata restituita.',
    });
    expect(await depositStatement(t.store, { ...query, extraCharges: [] })).toMatchObject({
      state: 'refused',
      text: 'La caparra è già stata restituita.',
    });
    expect(await keepDepositOn(io(t), { ...query, tenantId: 'nobody' }, today)).toMatchObject({
      ok: false,
    });
    // Cronologia takes it back, like a payment to a tenant.
    const op = (await recentOperations(t.store)).find((o) => o.id === first.undo?.[0]);
    expect(op?.undoable).toBe(true);
    expect(await undoAutomatic(t.store, op?.id ?? '', io(t))).toBe('undone-keep');
    expect(
      (await loadAll(t.store, 'payment', PaymentSchema)).records.some(
        (p) => p.id === 'pay-trattenuta-demo-1-t4',
      ),
    ).toBe(false);
  });
});

describe('undoing «Caparra trattenuta» says what went (#31, E6)', () => {
  it('the long sentence only when the operation also changed a closing', () => {
    const payment = { path: '_app/dati/payment/pay-x.json' };
    const close = { path: '_app/dati/periodClose/pc-x.json' };
    expect(keepUndone([payment])).toBe('undone-keep');
    expect(keepUndone([payment, close])).toBe('undone-keep-mark');
  });
});

const options: TakeoverOptions = {
  outTenancyId: 'ten-1',
  outName: 'user1',
  room: 'camera 1',
  rent: euro(45000),
  forfait: euro(3000),
  ends: ['2027-02', '2027-03'] as YearMonth[],
  openEnd: false,
  months: ['2027-01', '2027-02'] as YearMonth[],
  people: [{ id: 'p-2', name: 'user2' }],
};
const done = () => Promise.resolve({ ok: true as const, text: 'Fatto.' });
const computed = (extra = 0): DepositStatement => ({
  state: 'computed',
  lines: [
    { label: 'Caparra', amount: euro(90000) },
    ...(extra === 0 ? [] : [{ label: 'Pulizia', amount: euro(-extra) }]),
  ],
  total: euro(90000 - extra),
  toCheck: [],
  waiting: 0,
  missing: [],
});
const actions = {
  register: vi.fn<TakeoverActions['register']>(done),
  check: vi.fn<TakeoverActions['check']>(() => Promise.resolve(undefined)),
  statement: vi.fn<TakeoverActions['statement']>((list) =>
    Promise.resolve(computed(list.reduce((sum, c) => sum + c.amount, 0))),
  ),
  keepDeposit: vi.fn<TakeoverActions['keepDeposit']>(() =>
    Promise.resolve({ ok: true as const, text: 'Registrata.', undo: ['op-keep'] }),
  ),
  today: '2026-12-02' as ISODate,
  toast: vi.fn(),
  reload: vi.fn(),
};
let outlet: HTMLElement;
const button = (label: string) => {
  const b = [...outlet.querySelectorAll('button')].find((x) => x.textContent === label);
  if (b === undefined) throw new Error(`no button ${label}`);
  return b;
};
const field = (id: string): HTMLInputElement => {
  const input = outlet.querySelector<HTMLInputElement>(`#${id}`);
  if (input === null) throw new Error(`no ${id}`);
  return input;
};
const type = (id: string, value: string) => {
  field(id).value = value;
  field(id).dispatchEvent(new Event('change'));
};
const error = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent;

describe('the takeover on the page (plan 56)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren((outlet = document.createElement('div')));
  });

  it('asks every required field, proposes nothing, and sends what was typed', async () => {
    outlet.append(takeoverCard(options, actions));
    button('Registra un subentro').click();
    expect(field('subentro-affitto').value).toBe('');
    expect(outlet.textContent).toContain('Chi esce: € 450,00 al mese.');
    button('Registra il subentro').click();
    expect(actions.register).not.toHaveBeenCalled();
    expect(error('subentro-mese')).toBe('Scegli il mese.');
    expect(error('subentro-chi')).toBe('Scegli la persona.');
    expect(error('subentro-affitto')).not.toBe('');
    expect(error('subentro-caparra')).toBe('');
    expect(error('subentro-fine')).toBe('Scegli l’ultimo mese di chi entra.');
    type('subentro-fine', '2027-02');
    type('subentro-mese', '2027-02');
    // No longer after the last month of who leaves.
    expect(field('subentro-fine').value).toBe('');
    type('subentro-fine', '2027-03');
    type('subentro-chi', ':nuova');
    expect(field('subentro-nome').closest<HTMLElement>('.field')?.hidden).toBe(false);
    type('subentro-affitto', '400,00');
    type('subentro-forfait', '0,00');
    button('Registra il subentro').click();
    expect(error('subentro-nome')).toBe('Scrivi il nome di chi entra.');
    type('subentro-nome', 'Persona nuova');
    button('Registra il subentro').click();
    await vi.waitFor(() =>
      expect(actions.register).toHaveBeenCalledWith({
        outTenancyId: 'ten-1',
        lastMonth: '2027-02',
        who: { name: 'Persona nuova' },
        rent: 40000,
        forfait: 0,
        end: '2027-03',
      }),
    );
    await vi.waitFor(() => expect(actions.reload).toHaveBeenCalled());
    button('Registra un subentro').click();
    type('subentro-mese', '2027-01');
    type('subentro-fine', '2027-03');
    type('subentro-chi', 'p-2');
    type('subentro-affitto', '400,00');
    type('subentro-forfait', '30,00');
    type('subentro-caparra', '800,00');
    button('Registra il subentro').click();
    await vi.waitFor(() =>
      expect(actions.register).toHaveBeenLastCalledWith(
        expect.objectContaining({ who: { tenantId: 'p-2' }, deposit: 80000 }),
      ),
    );
  });

  it('explains in the «i»: when it applies, and what Robin does (audit A16)', () => {
    outlet.append(takeoverCard(options, actions));
    const card = outlet.querySelector('.takeover') ?? outlet;
    expect(card.querySelector(':scope > p.muted')).toBeNull();
    expect(infoText(card, 'Informazioni su Subentro')).toBe(
      'Quando un’altra persona prende il posto prima della fine del contratto.',
    );
    button('Registra un subentro').click();
    const panel = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(panel.querySelector(':scope > .field-help')?.textContent).not.toContain('Robin chiude');
    expect(infoText(panel, 'Informazioni su Registra un subentro')).toBe(
      'Robin chiude la presenza di chi esce e apre quella di chi entra.',
    );
  });

  it('closes the panel and gives the keyboard back', () => {
    outlet.append(takeoverCard(options, actions));
    button('Registra un subentro').click();
    button('Annulla').click();
    expect(document.activeElement).toBe(button('Registra un subentro'));
  });

  it('adds a charge to the statement, and takes it away', async () => {
    outlet.append(depositCard(computed(), actions));
    expect(outlet.textContent).toContain('Saldo, da bonificare€ 900,00');
    button('Aggiungi una trattenuta').click();
    // That it is not saved stays in sight; the rest is in the «i» (R542).
    const charge = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(charge.querySelector(':scope > .field-help')?.textContent).toBe(
      'Non viene salvata: serve a questo prospetto.',
    );
    expect(infoText(charge, 'Informazioni su Aggiungi una trattenuta')).toBe(
      'Si toglie da quello che torna a chi esce.',
    );
    button('Aggiungi').click();
    expect(error('trattenuta-voce')).toBe('Scrivi di che cosa si tratta.');
    type('trattenuta-voce', 'Pulizia');
    type('trattenuta-importo', '50,00');
    button('Aggiungi').click();
    await vi.waitFor(() => expect(outlet.textContent).toContain('Saldo, da bonificare€ 850,00'));
    expect(actions.statement).toHaveBeenCalledWith([{ label: 'Pulizia', amount: 5000 }]);
    expect(outlet.querySelector('.statement .negative')?.textContent).toBe('- € 50,00');
    // Lighter than the actions: a link-like button (audit A15).
    expect(button('Aggiungi una trattenuta').className).toBe('btn btn-secondary');
    // The trash with its tooltip, named in full (R602).
    const take = () =>
      outlet.querySelector<HTMLButtonElement>(
        '.deposit-actions .icon-action[aria-label="Togli le trattenute aggiunte"]',
      );
    expect(take()?.querySelector('.icon-trash')).not.toBeNull();
    take()?.click();
    await vi.waitFor(() => expect(outlet.textContent).toContain('Saldo, da bonificare€ 900,00'));
    expect(take()).toBeNull();
  });

  it('keeps only the last answer, and what is on screen when one fails', async () => {
    outlet.append(depositCard(computed(), actions));
    const answers: ((s: DepositStatement) => void)[] = [];
    const slow = () => new Promise<DepositStatement>((resolve) => answers.push(resolve));
    const add = (label: string) => {
      button('Aggiungi una trattenuta').click();
      type('trattenuta-voce', label);
      type('trattenuta-importo', '10,00');
      button('Aggiungi').click();
    };
    actions.statement.mockImplementationOnce(slow);
    add('Prima');
    button('Annulla').click();
    actions.statement.mockImplementationOnce(() => Promise.reject(new Error('letto male')));
    add('Seconda');
    answers[0]?.(computed(1000));
    await vi.waitFor(() => expect(actions.toast).toHaveBeenCalled());
    expect(outlet.textContent).toContain('€ 900,00');
    button('Annulla').click();
    add('Terza');
    await vi.waitFor(() => expect(outlet.textContent).toContain('€ 890,00'));
    expect(actions.statement).toHaveBeenLastCalledWith([{ label: 'Terza', amount: 1000 }]);
  });

  it('says why there is no statement, with the way to the rates', () => {
    outlet.append(
      depositCard(
        {
          state: 'refused',
          text: 'Manca il tasso.',
          rates: true,
          toRequest: [{ label: 'X', amount: euro(-100) }],
        },
        actions,
      ),
    );
    expect(outlet.querySelector('a')?.getAttribute('href')).toBe('#/impostazioni');
    expect(outlet.textContent).toContain('Da richiedere o da verificare a parte');
    expect(outlet.querySelector('button')).toBeNull();
  });

  it('shows what waits and what is to check apart from the balance', () => {
    const one = computed();
    if (one.state !== 'computed') return;
    outlet.append(
      depositCard(
        {
          ...one,
          missing: ['Luce: novembre 2025'],
          waiting: 2,
          toCheck: [{ label: 'Forfait', amount: euro(10) }],
        },
        actions,
      ),
    );
    expect(outlet.textContent).toContain('2 spese da recuperare');
    expect(outlet.textContent).toContain('non stimati');
    expect(outlet.querySelector('li')?.textContent).toBe('Luce: novembre 2025');
    // What is still to do stays in sight (review A2): no «i» for it.
    expect(outlet.textContent).toContain(
      'non stimati: la bolletta che arriva dopo si chiede a parte.',
    );
    expect(infoText(outlet, 'Informazioni su Conguaglio provvisorio')).toBeUndefined();
    expect(outlet.textContent).toContain('Da verificare, non nel saldo');
  });

  it('«Caparra trattenuta» (E6): only when nothing is owed to who leaves; panel, date, undo', async () => {
    outlet.append(depositCard(computed(), actions));
    // 900,00 are owed to who leaves: no button.
    expect(() => button('Caparra trattenuta')).toThrow();
    outlet.replaceChildren();
    const debt = { ...computed(), total: euro(-5000) } as DepositStatement;
    outlet.append(depositCard(debt, actions));
    button('Caparra trattenuta').click();
    // What «Registra» records and that it can be undone in sight, the rest in the «i» (review A2).
    const keepPanel = outlet.querySelector<HTMLElement>('[role=dialog]') ?? outlet;
    expect(keepPanel.querySelector(':scope > .field-help')?.textContent).toBe(
      'Robin registra la caparra come restituita a € 0,00. Si può annullare.',
    );
    expect(infoText(keepPanel, 'Informazioni su Caparra trattenuta')).toBe(
      'Segna anche il conguaglio per la parte che copre.',
    );
    expect(field('trattenuta-data').value).toBe('02/12/2026');
    type('trattenuta-data', '03/12/2026');
    button('Registra').click();
    expect(error('trattenuta-data')).toBe('La data non può essere dopo oggi.');
    expect(actions.keepDeposit).not.toHaveBeenCalled();
    type('trattenuta-data', '01/12/2026');
    button('Registra').click();
    await vi.waitFor(() => expect(actions.keepDeposit).toHaveBeenCalledWith('2026-12-01'));
    await vi.waitFor(() => expect(actions.toast).toHaveBeenCalledWith('Registrata.', ['op-keep']));
    expect(actions.reload).toHaveBeenCalled();
  });

  it('shows the statement only to who leaves', () => {
    expect(takeoverCards({ options }, actions)).toHaveLength(1);
    expect(takeoverCards({ options, statement: computed() }, actions)).toHaveLength(2);
    expect(takeoverCards({}, actions)).toHaveLength(0);
  });
});
