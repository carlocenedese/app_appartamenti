import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { DEMO_TODAY } from '../../src/demo-data';
import { loadPayments, registerPayment } from '../../src/payment-data';
import { correctionPanel, newPaymentPanel, registerButton } from '../../src/payment-panel';
import type { PaymentsInput } from '../../src/payment-panel';
import { createOpener, NOT_FILED, NOT_OPENED } from '../../src/open-file';
import { openTrialFolder } from '../../src/trial-folder';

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
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const payment = {
  id: 'p1',
  tenantId: 't1',
  month: '2026-10' as YearMonth,
  date: '2026-10-03' as ISODate,
  amount: 48000 as Cents,
  onMovement: true,
};
let input: PaymentsInput;
const register = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
  input = {
    payers: [
      { id: 't1', name: 'Anna V.', months: ['2026-11', '2026-10'] as YearMonth[] },
      { id: 't2', name: 'Bruno P.', months: ['2026-11', '2026-10'] as YearMonth[] },
    ],
    payments: [payment],
    today: '2026-11-30' as ISODate,
    actions: {
      register,
      correct: vi.fn(),
      detach: vi.fn(),
      toast: vi.fn(),
      reload: vi.fn(),
    },
  };
});

describe('«Registra un pagamento» in English', () => {
  it('the button, the panel, its options and what is missing', () => {
    const { open, slot } = registerButton(input);
    document.body.append(open, slot);
    expect(open.textContent).toBe('Record a payment');
    open.click();
    expect(document.querySelector('h2')?.textContent).toBe('Record a payment');
    expect([...q<HTMLSelectElement>('pagamento-cosa').options].map((o) => o.text)).toEqual([
      'Rent',
      'Deposit',
    ]);
    expect([...q<HTMLSelectElement>('pagamento-chi').options][0]?.text).toBe('Choose the tenant');
    set('pagamento-chi', 't1');
    expect([...q<HTMLSelectElement>('pagamento-mese').options].map((o) => o.text)).toEqual([
      'Choose the month',
      'November 2026',
      'October 2026',
    ]);
    expect(document.querySelector('button[type="submit"]')?.textContent).toBe('Record the payment');
    set('pagamento-chi', '');
    submit();
    expect(q('pagamento-chi-errore').textContent).toBe('Choose the tenant.');
  });

  it('several rows: the button counts them, the message says how many', async () => {
    register.mockImplementation((p: { forMonth?: string; tenantId: string }) =>
      Promise.resolve(
        p.tenantId === 't2'
          ? { ok: false, text: 'This payment is already recorded, the same in everything.' }
          : { ok: true, text: 'ok', undo: [`op-${p.forMonth ?? ''}`] },
      ),
    );
    document.body.append(newPaymentPanel(input, '', vi.fn()));
    const add = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === '+ Add a payment',
    );
    set('pagamento-chi', 't1');
    set('pagamento-mese', '2026-10');
    set('pagamento-data', '05/10/2026');
    set('pagamento-importo', '460,00');
    add?.click();
    expect(document.querySelector('button[type="submit"]')?.textContent).toBe(
      'Record the 2 payments',
    );
    expect(document.querySelector('.payment-row-remove')?.getAttribute('aria-label')).toBe(
      'Remove payment 1',
    );
    add?.click();
    set('pagamento-chi-3', 't2');
    set('pagamento-mese-3', '2026-11');
    for (const n of ['2', '3']) {
      set(`pagamento-data-${n}`, '05/11/2026');
      set(`pagamento-importo-${n}`, '460,00');
    }
    q('pagamento-importo-3').dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.querySelector('.payment-total')?.textContent).toBe('€ 1.380,00 in total');
    submit();
    await settle();
    await settle();
    expect(input.actions.toast).toHaveBeenCalledWith(
      '2 payments recorded. Bruno P., November 2026: This payment is already recorded, the same in everything. It can be undone from History.',
      ['op-2026-10', 'op-2026-11'],
    );
  });

  it('the correction of a payment on a movement', () => {
    document.body.append(correctionPanel(input, payment, vi.fn()));
    expect(document.querySelector('h2')?.textContent).toBe('Correct a payment');
    expect(document.body.textContent).toContain(
      '€ 480,00 of 03/10/2026. The amount does not change.',
    );
    expect(document.body.textContent).toContain('Detach from the transaction');
    expect([...q<HTMLSelectElement>('pagamento-secondo').options][0]?.text).toBe('None');
  });
});

describe('the rents written in English: the journal stays Italian', () => {
  it('a deposit, then the same one again', async () => {
    const t = await openTrialFolder();
    const io = { store: t.store, profileId: t.userId, clock: t.clock, newId: t.newId };
    const today = DEMO_TODAY as ISODate;
    // The trial folder's tenant whose deposit is expected, not paid yet.
    const payer = (await loadPayments(t.store, { apartmentId: 'demo-1', today })).payers.find(
      (p) => p.name === 'Chiara M.',
    );
    const deposit = {
      tenantId: payer?.id ?? '',
      kind: 'caparra' as const,
      date: today,
      amount: payer?.deposit ?? (0 as Cents),
    };
    expect((await registerPayment(io, 'demo-1', deposit, today)).text).toBe(
      'Deposit recorded. It can be undone from History.',
    );
    expect(await registerPayment(io, 'demo-1', deposit, today)).toEqual({
      ok: false,
      text: `The deposit of ${payer?.name ?? ''} is already recorded.`,
    });
  });
});

describe('opening a file, in English', () => {
  it('says why it did not open', async () => {
    const opener = createOpener(() => Promise.reject(new Error('x')));
    const store = { absolutePath: (p: string) => Promise.resolve(p), readBytes: vi.fn() };
    expect(await opener.open(store as never, 'a.pdf')).toEqual({ ok: false, text: NOT_OPENED });
    expect(NOT_OPENED).toBe('Robin could not open it: perhaps it was moved or renamed.');
    expect(NOT_FILED).toBe('The PDF of this bill is not where Robin filed it.');
  });
});
