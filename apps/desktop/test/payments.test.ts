import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentSchema, closePeriod, loadAll, recordPath } from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { apartmentPeriods } from '../src/bills-data';
import { DEMO_TODAY } from '../src/demo-data';
import { recentOperations, undoAutomatic, undoWrote } from '../src/notifications';
import { correctRent, detachRent, loadPayments, registerPayment } from '../src/payment-data';
import { correctionPanel, newPaymentPanel } from '../src/payment-panel';
import type { PaymentsInput } from '../src/payment-panel';
import { TEXT as PANEL } from '../src/payment-panel.text';
import { renderRent } from '../src/rent';
import { loadRentData } from '../src/rent-data';
import { renderTenant } from '../src/tenant';
import { loadTenantPage } from '../src/tenant-data';
import { loadTenantsData } from '../src/tenants-data';
import { openTrialFolder } from '../src/trial-folder';
import type { TrialFolder } from '../src/trial-folder';
import { infoText } from './helpers/info';

const today = DEMO_TODAY as ISODate;
const FLAT = 'demo-1';
const ioOf = (t: TrialFolder) => ({
  store: t.store,
  profileId: t.userId,
  clock: t.clock,
  newId: t.newId,
});
const read = (t: TrialFolder) => loadPayments(t.store, { apartmentId: FLAT, today });
const count = async (t: TrialFolder) =>
  (await loadAll(t.store, 'payment', PaymentSchema)).records.length;
const undoLatest = async (t: TrialFolder) => {
  const [latest] = await recentOperations(t.store);
  const who = { profileId: t.userId, clock: t.clock, newId: t.newId };
  return { latest, result: await undoAutomatic(t.store, latest?.id ?? '', who) };
};

describe('the rents by hand on the folder (plan 66)', () => {
  it('records one, says it, and takes it back from «Cronologia»', async () => {
    const t = await openTrialFolder();
    const before = await count(t);
    const [payer] = (await read(t)).payers;
    // What a month asks, rent plus forfait of its stay: what the panel proposes.
    const due = payer?.due?.[payer.months.at(-1) as YearMonth] ?? 0;
    expect(due).toBeGreaterThan(0);
    const payment = {
      tenantId: payer?.id ?? '',
      date: today,
      amount: 1000 as Cents,
      forMonth: payer?.months.at(-1) as YearMonth,
    };
    expect(await registerPayment(ioOf(t), FLAT, payment, today)).toEqual({
      ok: true,
      text: 'Pagamento registrato. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect((await registerPayment(ioOf(t), FLAT, payment, today)).text).toContain('già registrato');
    expect(await count(t)).toBe(before + 1);
    expect(await undoLatest(t)).toMatchObject({
      latest: { undoable: true, summary: 'Registrato un pagamento a mano.' },
      result: 'undone-payment',
    });
    expect(await count(t)).toBe(before);
    expect(undoWrote('refused-payment')).toBe(false);
  });

  it('R548: records a deposit by hand, once, read as paid in «Affitti» and «Inquilini»; undone from «Cronologia»', async () => {
    const t = await openTrialFolder();
    // Chiara M. comes in January: her deposit is expected, not paid.
    const chiara = (await read(t)).payers.find((p) => p.name === 'Chiara M.');
    expect(chiara?.deposit).toBeGreaterThan(0);
    const status = async () => {
      const rent = await loadRentData(t.store, { apartmentId: FLAT, today });
      if (rent.status !== 'loaded') throw new Error(rent.status);
      const tenants = await loadTenantsData(t.store, { apartmentId: FLAT, today });
      if (tenants.status !== 'loaded') throw new Error(tenants.status);
      return [
        rent.grid.rows.find((r) => r.tenantId === chiara?.id)?.deposit.status,
        tenants.view.rows.find((r) => r.tenantId === chiara?.id)?.deposit.state,
      ];
    };
    expect(await status()).toEqual(['mancante', 'mancante']);
    const deposit = {
      tenantId: chiara?.id ?? '',
      kind: 'caparra' as const,
      date: today,
      amount: chiara?.deposit ?? (0 as Cents),
    };
    expect(await registerPayment(ioOf(t), FLAT, deposit, today)).toEqual({
      ok: true,
      text: 'Caparra registrata. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    expect(await status()).toEqual(['versata', 'versata']);
    // Not a rent: the list of the rents to correct does not show it.
    expect((await read(t)).payments.some((p) => p.tenantId === chiara?.id)).toBe(false);
    expect(await registerPayment(ioOf(t), FLAT, deposit, today)).toEqual({
      ok: false,
      text: 'La caparra di Chiara M. è già registrata.',
    });
    expect(await undoLatest(t)).toMatchObject({
      latest: { undoable: true, summary: 'Registrata una caparra a mano.' },
      result: 'undone-payment',
    });
    expect(await status()).toEqual(['mancante', 'mancante']);
  });

  it('proposes one stay a month, also when a room changes within it (review R545)', async () => {
    const t = await openTrialFolder();
    const [payer] = (await read(t)).payers;
    const m = payer?.months.at(-1) as YearMonth;
    const before = payer?.due?.[m];
    await t.store.writeJsonAtomic(recordPath('tenancy', 'zz-second'), {
      v: 1,
      rev: 1,
      id: 'zz-second',
      apartmentId: FLAT,
      tenantId: payer?.id,
      from: m,
      to: m,
      monthlyRent: 99900,
      monthlyForfait: 0,
    });
    const [after] = (await read(t)).payers;
    expect([before, after?.due?.[m]]).toEqual([expect.any(Number), before]);
  });

  it('corrects one with its reason in «Cronologia»; an older one waits for what came after', async () => {
    const t = await openTrialFolder();
    const { payers, payments } = await read(t);
    const [p] = payments;
    if (p === undefined) throw new Error('no payment');
    const other = payers.find((x) => x.id === p.tenantId)?.months.find((m) => m !== p.month);
    const done = await correctRent(ioOf(t), {
      paymentId: p.id,
      tenantId: p.tenantId,
      parts: [{ forMonth: other as YearMonth, amount: p.amount }],
      reason: 'mese sbagliato',
      from: { tenantId: p.tenantId, month: p.month },
    });
    expect(done.ok).toBe(true);
    const [correction] = await recentOperations(t.store);
    expect(correction?.summary).toBe('Corretto un pagamento. Motivo: mese sbagliato');
    // As it was seen before the correction: not the one to take off.
    expect((await detachRent(ioOf(t), p, 'non suo')).text).toContain('cambiati');
    expect(await detachRent(ioOf(t), { ...p, month: other as YearMonth }, 'non suo')).toEqual({
      ok: true,
      text: 'Pagamento tolto. Si annulla da Cronologia.',
      undo: [expect.any(String)],
    });
    const who = { profileId: t.userId, clock: t.clock, newId: t.newId };
    expect(await undoAutomatic(t.store, correction?.id ?? '', who)).toBe('refused-payment');
    expect((await undoLatest(t)).result).toBe('undone-payment');
    expect((await read(t)).payments.find((x) => x.id === p.id)?.month).toBe(other);
  });
});

describe('the panels (plan 66)', () => {
  let input: PaymentsInput;
  const done = () => Promise.resolve({ ok: true as const, text: 'fatto' });
  const register = vi.fn(done);
  const correct = vi.fn(done);
  const detach = vi.fn(done);
  const payment = {
    id: 'p1',
    tenantId: 't1',
    month: '2026-10' as YearMonth,
    date: '2026-10-03' as ISODate,
    amount: 48000 as Cents,
    onMovement: true,
  };
  const q = <T extends HTMLElement>(id: string): T => {
    const node = document.getElementById(id);
    if (node === null) throw new Error(id);
    return node as T;
  };
  const set = (id: string, value: string): void => {
    q<HTMLInputElement>(id).value = value;
    q(id).dispatchEvent(new Event('change'));
  };
  const submit = (): void => {
    document.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
  };
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
    input = {
      payers: [
        { id: 't1', name: 'Anna V.', months: ['2026-11', '2026-10'] as YearMonth[] },
        { id: 't2', name: 'Bruno P.', months: ['2026-11'] as YearMonth[] },
      ],
      payments: [payment],
      today: '2026-11-30' as ISODate,
      actions: { register, correct, detach, toast: vi.fn(), reload: vi.fn() },
    };
  });

  it('a new payment proposes nothing, says what is missing and writes what is typed', () => {
    document.body.append(newPaymentPanel(input, '', vi.fn()));
    submit();
    expect(register).not.toHaveBeenCalled();
    expect(q('pagamento-chi-errore').textContent).toBe('Scegli l’inquilino.');
    set('pagamento-chi', 't2');
    expect([...q<HTMLSelectElement>('pagamento-mese').options].map((o) => o.value)).toEqual([
      '',
      '2026-11',
    ]);
    set('pagamento-mese', '2026-11');
    set('pagamento-data', '01/12/2026');
    set('pagamento-importo', '450,00');
    submit();
    expect(q('pagamento-data-errore').textContent).toBe('La data non può essere dopo oggi.');
    set('pagamento-data', '05/11/2026');
    submit();
    expect(register).toHaveBeenCalledWith({
      tenantId: 't2',
      forMonth: '2026-11',
      date: '2026-11-05',
      amount: 45000,
    });
  });

  it('proposes the 5th and rent plus forfait of the month, never over what was typed (user1, 16 Dec 2026)', () => {
    input.payers = [
      {
        id: 't1',
        name: 'Anna V.',
        months: ['2026-12', '2026-11', '2026-10'] as YearMonth[],
        due: { '2026-10': 46000, '2026-11': 46000, '2026-12': 46000 } as Partial<
          Record<YearMonth, Cents>
        >,
      },
    ];
    document.body.append(newPaymentPanel(input, 't1', vi.fn()));
    const value = (id: string) => q<HTMLInputElement>(id).value;
    expect([value('pagamento-data'), value('pagamento-importo')]).toEqual(['', '']);
    set('pagamento-mese', '2026-10');
    expect([value('pagamento-data'), value('pagamento-importo')]).toEqual(['05/10/2026', '460,00']);
    set('pagamento-mese', '2026-11');
    expect(value('pagamento-data')).toBe('05/11/2026');
    // A month whose 5th is after today: today.
    set('pagamento-mese', '2026-12');
    expect(value('pagamento-data')).toBe('30/11/2026');
    set('pagamento-importo', '400,00');
    set('pagamento-mese', '2026-10');
    expect([value('pagamento-data'), value('pagamento-importo')]).toEqual(['05/10/2026', '400,00']);
    submit();
    expect(register).toHaveBeenCalledWith({
      tenantId: 't1',
      forMonth: '2026-10',
      date: '2026-10-05',
      amount: 40000,
    });
  });

  it('R548: «Caparra» hides the month, proposes the expected deposit and today, and sends a deposit', () => {
    input.payers = [
      {
        id: 't1',
        name: 'Anna V.',
        months: ['2026-11', '2026-10'] as YearMonth[],
        deposit: 150000 as Cents,
      },
    ];
    document.body.append(newPaymentPanel(input, 't1', vi.fn()));
    const value = (id: string) => q<HTMLInputElement>(id).value;
    const month = q('pagamento-mese').closest<HTMLElement>('.field');
    expect(q<HTMLSelectElement>('pagamento-cosa').value).toBe('canone');
    expect([...q<HTMLSelectElement>('pagamento-cosa').options].map((o) => o.text)).toEqual([
      'Affitto',
      'Caparra',
    ]);
    expect(month?.hidden).toBe(false);
    set('pagamento-cosa', 'caparra');
    expect(month?.hidden).toBe(true);
    expect([value('pagamento-data'), value('pagamento-importo')]).toEqual([
      '30/11/2026',
      '1.500,00',
    ]);
    set('pagamento-data', '20/11/2026');
    submit();
    expect(register).toHaveBeenCalledWith({
      tenantId: 't1',
      kind: 'caparra',
      date: '2026-11-20',
      amount: 150000,
    });
    // Back to a rent: the month again, the proposals of the deposit taken away.
    set('pagamento-cosa', 'canone');
    expect(month?.hidden).toBe(false);
    expect(value('pagamento-importo')).toBe('');
  });

  describe('several payments at once (R589)', () => {
    const due = { '2026-10': 46000, '2026-11': 46000 } as Partial<Record<YearMonth, Cents>>;
    const months = ['2026-11', '2026-10'] as YearMonth[];
    const toast = vi.fn();
    const reload = vi.fn();
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
    const hidden = (id: string) => q(id).closest<HTMLElement>('.field')?.hidden;
    const addButton = () =>
      [...document.querySelectorAll('button')].find(
        (b) => b.textContent === '+ Aggiungi un pagamento',
      );
    const confirm = () => document.querySelector('button[type="submit"]')?.textContent;
    beforeEach(() => {
      register.mockImplementation(done);
      toast.mockClear();
      reload.mockClear();
      input.payers = [
        { id: 't1', name: 'Anna V.', months, due },
        { id: 't2', name: 'Bruno P.', months, due },
      ];
      input.actions = { ...input.actions, toast, reload };
    });

    it('adds a row with the tenant above and the month after, and records each one in turn', async () => {
      const ids: string[] = [];
      register.mockImplementation(((p: { forMonth?: string }) => {
        ids.push(p.forMonth ?? '');
        return Promise.resolve({ ok: true, text: 'fatto', undo: [`op-${p.forMonth ?? ''}`] });
      }) as never);
      document.body.append(newPaymentPanel(input, '', vi.fn()));
      expect(confirm()).toBe('Registra il pagamento');
      set('pagamento-chi', 't2');
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      expect(q<HTMLSelectElement>('pagamento-chi-2').value).toBe('t2');
      expect(q<HTMLSelectElement>('pagamento-mese-2').value).toBe('2026-11');
      expect([
        q<HTMLInputElement>('pagamento-data-2').value,
        q<HTMLInputElement>('pagamento-importo-2').value,
      ]).toEqual(['05/11/2026', '460,00']);
      // «Cosa» and «Nota» with one row only.
      expect([hidden('pagamento-cosa'), hidden('pagamento-nota')]).toEqual([true, true]);
      expect(confirm()).toBe('Registra i 2 pagamenti');
      submit();
      await settle();
      expect(ids).toEqual(['2026-10', '2026-11']);
      expect(register).toHaveBeenLastCalledWith({
        tenantId: 't2',
        forMonth: '2026-11',
        date: '2026-11-05',
        amount: 46000,
      });
      expect(toast).toHaveBeenCalledWith('2 pagamenti registrati. Si annulla da Cronologia.', [
        'op-2026-10',
        'op-2026-11',
      ]);
      expect(reload).toHaveBeenCalled();
    });

    it('«×» takes a row away; every row is checked before anything is written', () => {
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      q<HTMLInputElement>('pagamento-importo-2').value = '';
      submit();
      expect(register).not.toHaveBeenCalled();
      expect(q('pagamento-importo-2-errore').textContent).not.toBe('');
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Togli il pagamento 2"]')
        ?.click();
      expect(document.getElementById('pagamento-mese-2')).toBeNull();
      expect([hidden('pagamento-cosa'), hidden('pagamento-nota')]).toEqual([false, false]);
      expect(confirm()).toBe('Registra il pagamento');
    });

    it('the first row taken away: the next is first, numbered again, and may be a deposit', () => {
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      addButton()?.click();
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Togli il pagamento 1"]')
        ?.click();
      expect(document.getElementById('pagamento-mese')).toBeNull();
      expect(
        [...document.querySelectorAll('.payment-row')].map((r) => r.getAttribute('aria-label')),
      ).toEqual(['Pagamento 1', 'Pagamento 2']);
      expect(document.querySelector('button[aria-label="Togli il pagamento 3"]')).toBeNull();
      // Ids never come back: a new row is the 4th.
      addButton()?.click();
      expect(document.getElementById('pagamento-mese-4')).not.toBeNull();
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Togli il pagamento 3"]')
        ?.click();
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Togli il pagamento 2"]')
        ?.click();
      expect(hidden('pagamento-cosa')).toBe(false);
      set('pagamento-cosa', 'caparra');
      expect(hidden('pagamento-mese-2')).toBe(true);
      set('pagamento-importo-2', '500,00');
      submit();
      expect(register).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 't1', kind: 'caparra' }),
      );
    });

    it('a refusal, then a write that fails: both told, the panel stays', async () => {
      register
        .mockResolvedValueOnce({
          ok: false as const,
          text: 'La data non può essere dopo oggi.',
        } as never)
        .mockRejectedValueOnce(new Error('disk'));
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      submit();
      await settle();
      expect(toast).toHaveBeenCalledWith(
        'Anna V., ottobre 2026: La data non può essere dopo oggi. Gli altri non sono stati salvati: riprova tra poco.',
      );
      expect(reload).not.toHaveBeenCalled();
    });

    it('R596: with more rows, the total beside the button, of the amounts written right', () => {
      document.body.append(newPaymentPanel(input, '', vi.fn()));
      const total = () => document.querySelector<HTMLElement>('.payment-total');
      set('pagamento-chi', 't2');
      set('pagamento-mese', '2026-10');
      expect(total()?.hidden).toBe(true);
      addButton()?.click();
      expect(total()?.hidden).toBe(false);
      expect(total()?.textContent).toBe('€ 920,00 in tutto');
      const typed = (value: string) => {
        q<HTMLInputElement>('pagamento-importo-2').value = value;
        q('pagamento-importo-2').dispatchEvent(new Event('input', { bubbles: true }));
      };
      typed('100,00');
      expect(total()?.textContent).toBe('€ 560,00 in tutto');
      // An amount not written right: no total, rather than a wrong one.
      typed('10.0');
      expect(total()?.hidden).toBe(true);
      typed('40,00');
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Togli il pagamento 2"]')
        ?.click();
      expect(total()?.hidden).toBe(true);
    });

    it('on the page of a tenant the tenant is fixed, in every row', () => {
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      addButton()?.click();
      expect([hidden('pagamento-chi'), hidden('pagamento-chi-2')]).toEqual([true, true]);
      expect(q<HTMLSelectElement>('pagamento-chi-2').value).toBe('t1');
    });

    it('a deposit is one: no row to add', () => {
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      set('pagamento-cosa', 'caparra');
      expect(addButton()?.hidden).toBe(true);
      set('pagamento-cosa', 'canone');
      expect(addButton()?.hidden).toBe(false);
    });

    it('a refused one is told by name and month; the others stay written', async () => {
      register
        .mockResolvedValueOnce({ ok: true as const, text: 'fatto', undo: ['op-1'] } as never)
        .mockResolvedValueOnce({
          ok: false as const,
          text: 'Questo pagamento è già registrato, uguale in tutto.',
        } as never);
      document.body.append(newPaymentPanel(input, '', vi.fn()));
      set('pagamento-chi', 't1');
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      submit();
      await settle();
      expect(toast).toHaveBeenCalledWith(
        '1 pagamento registrato. Anna V., novembre 2026: Questo pagamento è già registrato, uguale in tutto. Si annulla da Cronologia.',
        ['op-1'],
      );
      expect(reload).toHaveBeenCalled();
    });

    it('none written: the panel stays, with what was refused', async () => {
      const no = { ok: false as const, text: 'La data non può essere dopo oggi.' };
      register.mockResolvedValueOnce(no as never).mockResolvedValueOnce(no as never);
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      submit();
      await settle();
      expect(toast).toHaveBeenCalledWith(
        'Anna V., ottobre 2026: La data non può essere dopo oggi. Anna V., novembre 2026: La data non può essere dopo oggi.',
      );
      expect(reload).not.toHaveBeenCalled();
    });

    it('a write that fails after another keeps the «Annulla» of what was written', async () => {
      register
        .mockResolvedValueOnce({ ok: true as const, text: 'fatto', undo: ['op-1'] } as never)
        .mockRejectedValueOnce(new Error('disk'));
      document.body.append(newPaymentPanel(input, 't1', vi.fn()));
      set('pagamento-mese', '2026-10');
      addButton()?.click();
      submit();
      await settle();
      expect(toast).toHaveBeenCalledWith(
        '1 pagamento registrato. Gli altri non sono stati salvati: riprova tra poco. Si annulla da Cronologia.',
        ['op-1'],
      );
    });
  });

  it('a correction wants a reason, and splits on two months without changing the sum', () => {
    document.body.append(correctionPanel(input, payment, vi.fn()));
    submit();
    expect(correct).not.toHaveBeenCalled();
    expect(q('pagamento-motivo-errore').textContent).toBe('Scrivi il motivo.');
    set('pagamento-motivo', 'due mesi');
    set('pagamento-secondo', '2026-10');
    set('pagamento-parte', '480,00');
    submit();
    expect(q('pagamento-secondo-errore').textContent).toContain('diverso');
    set('pagamento-secondo', '2026-11');
    submit();
    expect(q('pagamento-parte-errore').textContent).toBe('Scrivi meno di € 480,00.');
    expect(q('pagamento-parte').getAttribute('aria-invalid')).toBe('true');
    set('pagamento-parte', '80,00');
    submit();
    expect(correct).toHaveBeenCalledWith({
      paymentId: 'p1',
      tenantId: 't1',
      parts: [
        { forMonth: '2026-10', amount: 40000 },
        { forMonth: '2026-11', amount: 8000 },
      ],
      reason: 'due mesi',
      from: { tenantId: 't1', month: '2026-10' },
    });
  });

  it('another tenant offers only their own months', () => {
    document.body.append(correctionPanel(input, payment, vi.fn()));
    set('pagamento-chi', 't2');
    const options = (id: string) => [...q<HTMLSelectElement>(id).options].map((o) => o.value);
    expect(options('pagamento-mese')).toEqual(['', '2026-11']);
    expect(options('pagamento-secondo')).toEqual(['', '2026-11']);
    set('pagamento-motivo', 'x');
    submit();
    expect(correct).not.toHaveBeenCalled();
    expect(q('pagamento-mese-errore').textContent).toBe('Scegli il mese.');
  });

  it('«Stacca dal movimento» wants the reason too', () => {
    document.body.append(correctionPanel(input, payment, vi.fn()));
    const take = document.querySelector<HTMLButtonElement>('.form-remove');
    expect(take?.textContent).toBe('Stacca dal movimento');
    // m-A30: its warning, short, right above the buttons and describing the red one.
    const help = document.getElementById(take?.getAttribute('aria-describedby') ?? '');
    expect(help?.textContent).toBe(
      'Toglie tutti i pagamenti dello stesso bonifico, anche di altri mesi o inquilini.',
    );
    expect(help?.nextElementSibling).toBe(take?.parentElement);
    take?.click();
    expect(detach).not.toHaveBeenCalled();
    set('pagamento-motivo', 'altro');
    take?.click();
    expect(detach).toHaveBeenCalledWith(payment, 'altro');
  });

  it('opens from «Affitti» and from a month of the tenant, one panel at a time', async () => {
    const t = await openTrialFolder();
    const all = { ...input, ...(await read(t)) };
    const outlet = document.createElement('div');
    document.body.append(outlet);
    const data = await loadRentData(t.store, { apartmentId: FLAT, today });
    if (data.status !== 'loaded') throw new Error(data.status);
    renderRent(outlet, { kind: 'ready', grid: data.grid, payments: all });
    // The tab's main action is in its top row, beside the year (audit A8).
    const open = [...outlet.querySelectorAll('.settlement-bar button')].find(
      (b) => b.textContent === 'Registra un pagamento',
    );
    expect(
      outlet.querySelector('.settlement-bar .period-chip, .settlement-bar select'),
    ).not.toBeNull();
    (open as HTMLButtonElement | undefined)?.click();
    expect(outlet.querySelector('#pagamento-chi')).not.toBeNull();
    const page = await loadTenantPage(t.store, {
      apartmentId: FLAT,
      tenantId: all.payments[0]?.tenantId ?? '',
      today,
    });
    if (page.status !== 'loaded') throw new Error(page.status);
    renderTenant(outlet, { kind: 'ready', page: page.page, payments: all });
    outlet.querySelector<HTMLButtonElement>('button.month-tile')?.click();
    expect(outlet.querySelectorAll('#pagamento-motivo')).toHaveLength(1);
    [...outlet.querySelectorAll('button')]
      .find((b) => b.textContent === 'Registra un pagamento')
      ?.click();
    expect(outlet.querySelectorAll('.settle-panel')).toHaveLength(1);
    // R589: the warning against counting twice too is in the «i» (user1, 20 Dec 2026).
    const panel = outlet.querySelector('.settle-panel') ?? outlet;
    expect(panel.querySelector(':scope > .field-help')).toBeNull();
    expect(infoText(panel, 'Informazioni su Registra un pagamento')).toBe(
      'Se il bonifico arriva con un estratto, confermalo in Da rivedere: registrarlo anche qui lo conterebbe due volte.\nUn affitto o una caparra che gli estratti conto non mostrano. In un mese di un conguaglio chiuso conta nel supplementare.',
    );
    // Without a folder: nothing to open.
    renderTenant(outlet, { kind: 'ready', page: page.page });
    expect(outlet.querySelector('button.month-tile')).toBeNull();
  });
});

describe('review I3: a payment a closing counted is read only (answer 7 of user1)', () => {
  it('locks it by the closing, as the core refuses it; a new one stays free', async () => {
    const t = await openTrialFolder();
    const { payments } = await read(t);
    const [p] = payments;
    if (p === undefined) throw new Error('no payment');
    const period = (await apartmentPeriods(t.store, FLAT)).find(
      (x) => x.from <= p.month && x.to >= p.month,
    );
    if (period === undefined) throw new Error('no period');
    const closed = await closePeriod(
      t.store,
      { apartmentId: FLAT, periodLabel: period.label },
      t.userId,
      t.clock,
      t.newId,
    );
    expect(closed.status).toBe('closed');
    const after = (await read(t)).payments.find((x) => x.id === p.id);
    expect(after?.locked).toBe(period.label);
    // The core refuses it: the screen turns it off before the panel.
    expect((await detachRent(ioOf(t), p, 'non suo')).text).toBe(
      'Uno dei mesi è in un conguaglio chiuso: riapri il periodo prima di cambiare questo pagamento.',
    );
    // On the page of the tenant: the tile is off, with the line to «Conguaglio».
    const outlet = document.createElement('div');
    document.body.append(outlet);
    const page = await loadTenantPage(t.store, { apartmentId: FLAT, tenantId: p.tenantId, today });
    if (page.status !== 'loaded') throw new Error(page.status);
    const href = (label: string) => `#/conguaglio/${label}`;
    renderTenant(outlet, {
      kind: 'ready',
      page: page.page,
      payments: {
        ...(await read(t)),
        today,
        conguaglioHref: href,
        actions: {
          register: vi.fn(),
          correct: vi.fn(),
          detach: vi.fn(),
          toast: vi.fn(),
          reload: vi.fn(),
        },
      },
    });
    const locked = outlet.querySelectorAll<HTMLElement>('button.month-tile[aria-disabled="true"]');
    expect(locked.length).toBeGreaterThan(0);
    expect(locked[0]?.getAttribute('aria-describedby')).toBe(`periodo-chiuso-${period.label}`);
    expect(outlet.querySelector(`#periodo-chiuso-${period.label}`)?.textContent).toBe(
      `Il conguaglio ${period.label} è chiuso: per cambiare quello che contava riaprilo dal Conguaglio ${period.label}.`,
    );
    expect(outlet.querySelector(`#periodo-chiuso-${period.label} a`)?.getAttribute('href')).toBe(
      `#/conguaglio/${period.label}`,
    );
    (locked[0] as HTMLElement).click();
    expect(outlet.querySelector('#pagamento-motivo')).toBeNull();
    // «Registra un pagamento» stays: the core accepts a new payment in a closed month.
    expect(
      (
        await registerPayment(
          ioOf(t),
          FLAT,
          { tenantId: p.tenantId, date: today, amount: 1000 as Cents, forMonth: p.month },
          today,
        )
      ).ok,
    ).toBe(true);
    const register = [...outlet.querySelectorAll('button')].find(
      (b) => b.textContent === 'Registra un pagamento',
    );
    expect(register?.getAttribute('aria-disabled')).toBeNull();
  });
});

describe('a row of several not recorded (R595)', () => {
  it('names the month when there is one, and no empty one for a deposit', () => {
    expect(PANEL.notRecorded('Anna V.', 'ottobre 2026', 'Motivo.')).toBe(
      'Anna V., ottobre 2026: Motivo.',
    );
    expect(PANEL.notRecorded('Anna V.', undefined, 'Motivo.')).toBe('Anna V.: Motivo.');
  });
});
