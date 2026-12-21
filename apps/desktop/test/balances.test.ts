import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ISODate } from '@bollette/core';
import { cardDetail, renderBalances } from '../src/balances';
import { infoText } from './helpers/info';
import type { BalanceActions, BalancesState } from '../src/balances';
import type { BalanceAccount, BalanceCard } from '../src/balances-data';

// Dates and amounts as plain strings and numbers: the brands are of the core.
const card = (over: Record<string, unknown>): BalanceCard =>
  ({
    creditorId: 'a1',
    debtorId: 'a2',
    creditor: 'Via dei Tigli 4',
    debtor: 'Corte degli Olmi 2',
    amount: 0,
    oneWay: false,
    lines: [],
    ...over,
  }) as unknown as BalanceCard;
const CARDS: BalanceCard[] = [
  card({
    amount: 47296,
    oneWay: true,
    lines: [
      {
        date: '2026-11-16',
        title: 'TARI · avviso 3/3 2026',
        note: 'quota di Corte degli Olmi 2',
        amount: 8496,
      },
      { date: '2026-06-16', title: 'IMU · rata 1/2 2026', amount: 38800 },
    ],
  }),
  card({
    creditorId: 'a1',
    debtorId: 'a3',
    debtor: 'Vicolo del Pozzo 7',
    lines: [
      { date: '2026-09-30', title: 'Giroconto', amount: -12000 },
      { date: '2026-09-10', title: 'Spesa pagata dal conto', amount: 12000 },
    ],
    last: { amount: 12000, date: '2026-09-30', manual: false },
  }),
  card({
    creditorId: 'a2',
    debtorId: 'a3',
    creditor: 'Corte degli Olmi 2',
    debtor: 'Vicolo del Pozzo 7',
  }),
];
const ACCOUNTS: BalanceAccount[] = [
  { id: 'acc-2', apartmentId: 'a2', name: 'Corte degli Olmi 2 · Conto' },
  { id: 'acc-1', apartmentId: 'a1', name: 'Via dei Tigli 4 · Conto' },
  { id: 'acc-1b', apartmentId: 'a1', name: 'Via dei Tigli 4 · Deposito' },
  { id: 'acc-3', apartmentId: 'a3', name: 'Vicolo del Pozzo 7 · Conto' },
];
const actionsOf = (text = 'Restituzione registrata. Si annulla da Cronologia.') => ({
  repay: vi.fn<BalanceActions['repay']>().mockResolvedValue({ ok: true, text }),
  toast: vi.fn<BalanceActions['toast']>(),
  reload: vi.fn<BalanceActions['reload']>(),
});
const ready = (over: Record<string, unknown> = {}): BalancesState =>
  ({
    kind: 'ready',
    cards: CARDS,
    accounts: ACCOUNTS,
    pending: 0,
    today: '2026-11-24' as ISODate,
    actions: actionsOf(),
    ...over,
  }) as BalancesState;

let outlet: HTMLElement;
beforeEach(() => {
  document.body.replaceChildren();
  outlet = document.createElement('main');
  document.body.append(outlet);
});

describe('«Saldo tra conti» (plan 46)', () => {
  it('says under each pair what is behind its balance', () => {
    expect(CARDS.map(cardDetail)).toEqual([
      '2 voci pagate dal conto di Via dei Tigli 4',
      'ultimo giroconto € 120,00 il 30/09/2026',
      'nessuna spesa in comune',
    ]);
    expect(
      [
        card({ amount: 100, oneWay: true, lines: [{}] }),
        card({ amount: 100, lines: [{}, {}, {}] }),
        card({ lines: [{}, {}], last: { amount: 5000, date: '2026-10-20', manual: true } }),
        card({ lines: [{}, {}] }),
      ].map(cardDetail),
    ).toEqual([
      '1 voce pagata dal conto di Via dei Tigli 4',
      '3 voci tra i due conti',
      'ultima restituzione € 50,00 il 20/10/2026',
      'le voci si compensano',
    ]);
  });

  it('draws a card for each pair: who owes with its items, the others at zero', () => {
    renderBalances(outlet, ready());
    expect(outlet.querySelector('h1')?.textContent).toBe('Saldo tra conti');
    const cards = [...outlet.querySelectorAll('.balance-card')];
    expect(
      cards.map((c) => [
        c.querySelector('h2')?.textContent,
        c.querySelector('.balance-amount')?.textContent,
        c.querySelector('.balance-amount')?.className,
        c.querySelectorAll('.balance-line').length,
      ]),
    ).toEqual([
      ['Corte degli Olmi 2 deve a Via dei Tigli 4', '€ 472,96', 'balance-amount open', 2],
      // At zero no rows: nothing is owed.
      ['Via dei Tigli 4 · Vicolo del Pozzo 7', '€ 0,00', 'balance-amount settled', 0],
      ['Corte degli Olmi 2 · Vicolo del Pozzo 7', '€ 0,00', 'balance-amount settled', 0],
    ]);
    expect(
      [...(cards[0]?.querySelectorAll('.balance-line') ?? [])].map((l) =>
        [...l.children].map((c) => c.textContent),
      ),
    ).toEqual([
      ['16/11/2026', 'TARI · avviso 3/3 2026quota di Corte degli Olmi 2', '€ 84,96'],
      ['16/06/2026', 'IMU · rata 1/2 2026', '€ 388,00'],
    ]);
    // Nothing waits: no line about it; the note of the page is there.
    // Every card has the same tile: it says nothing to a screen reader.
    expect(
      [...outlet.querySelectorAll('.bill-bank')].map((t) => t.getAttribute('aria-hidden')),
    ).toEqual(['true', 'true', 'true']);
    expect(outlet.querySelector('.balance-pending')).toBeNull();
    expect(outlet.querySelector('.page-note')).toBeNull();
    expect(
      infoText(outlet.querySelector('.title-info') ?? outlet, 'Informazioni su Saldo tra conti'),
    ).toBe(
      'Quando un conto paga una spesa di un altro appartamento, qui vedi quanto deve tornare e da quali voci nasce.\nIl saldo conta le spese abbinate o riconosciute negli estratti conto, i giroconti registrati come restituzione (confermati in Da rivedere, o riconosciuti poi da Robin) e le restituzioni registrate qui.',
    );
  });

  it('lists only the items after the last even day, with a line saying since when (#47)', () => {
    const lines = [
      { date: '2026-05-02', title: 'Bolletta', amount: 3000 },
      { date: '2026-04-20', title: 'Giroconto', amount: -15000 },
      { date: '2026-03-10', title: 'Giroconto', amount: -12000 },
      { date: '2026-03-01', title: 'Bolletta', amount: 12000 },
    ];
    const whole = card({ amount: 3000, lines, evenOn: '2026-03-10', carried: 0 });
    renderBalances(outlet, ready({ cards: [whole as unknown as BalanceCard] }));
    expect(
      [...outlet.querySelectorAll('.balance-line')].map(
        (r) => r.querySelector('.balance-date')?.textContent,
      ),
    ).toEqual(['02/05/2026', '20/04/2026']);
    expect(outlet.querySelector('.balance-since')?.textContent).toBe(
      'Voci dal pareggio del 10/03/2026',
    );
    expect(cardDetail(whole as unknown as BalanceCard)).toBe('2 voci tra i due conti');
    // Just brought to zero by a transfer: still «ultimo giroconto», not «nessuna spesa in comune».
    const even = card({
      amount: 0,
      lines: [{ date: '2026-03-10', title: 'Giroconto', amount: -12000 }],
      evenOn: '2026-03-10',
      carried: 0,
      last: { amount: 12000, date: '2026-03-10', manual: false },
    });
    expect(cardDetail(even)).toBe('ultimo giroconto € 120,00 il 10/03/2026');
    // Never even: all of them, no heading.
    renderBalances(
      outlet,
      ready({ cards: [{ ...whole, evenOn: undefined } as unknown as BalanceCard] }),
    );
    expect(outlet.querySelectorAll('.balance-line')).toHaveLength(4);
    expect(outlet.querySelector('.balance-since')).toBeNull();
  });

  it('an item the other way is negative, in the colour of every negative', () => {
    renderBalances(
      outlet,
      ready({
        cards: [
          card({
            amount: 5000,
            lines: [
              { date: '2026-11-20', title: 'Restituzione registrata a mano', amount: -5000 },
              { date: '2026-10-10', title: 'Condominio · rata 1/3 2026-27', amount: 10000 },
            ],
          }),
        ],
      }),
    );
    expect(
      [...outlet.querySelectorAll('.balance-line .amount')].map((a) => [
        a.textContent,
        a.className,
      ]),
    ).toEqual([
      ['- € 50,00', 'amount negative'],
      ['€ 100,00', 'amount'],
    ]);
  });

  it('opens the PDF of a bill with «Documento», only inside the app (plan 79)', () => {
    const document = { path: 'Esempio/Bollette/a.pdf', fileHash: 'h' };
    const cards = [
      card({
        amount: 4000,
        lines: [
          { date: '2026-03-01', title: 'Elettra Energia · N. 123', amount: 4000, document },
          { date: '2026-02-01', title: 'Rata', amount: 0 },
        ],
      }),
    ];
    const open = vi.fn();
    renderBalances(outlet, ready({ cards, actions: { ...actionsOf(), open } }));
    const buttons = [...outlet.querySelectorAll('.balance-line button')];
    expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-label')])).toEqual([
      ['Documento', 'Documento: Elettra Energia · N. 123'],
    ]);
    (buttons[0] as HTMLButtonElement).click();
    expect(open).toHaveBeenCalledWith(document);
    renderBalances(outlet, ready({ cards }));
    expect(outlet.querySelector('.balance-line button')).toBeNull();
  });

  it('says how many items wait to be cleared, when some do', () => {
    renderBalances(outlet, ready({ pending: 1 }));
    expect(outlet.querySelector('.balance-pending')?.textContent).toBe(
      '1 voce ancora da chiarire: il saldo può cambiare.',
    );
    renderBalances(outlet, ready({ pending: 3 }));
    expect(outlet.querySelector('.balance-pending')?.textContent).toBe(
      '3 voci ancora da chiarire: il saldo può cambiare.',
    );
  });

  it('with fewer than two apartments there are no pairs, and it says so', () => {
    renderBalances(outlet, ready({ cards: [], accounts: [ACCOUNTS[1], ACCOUNTS[2]] }));
    expect(outlet.querySelector('.balance-card')).toBeNull();
    expect(outlet.textContent).toContain('Servono almeno due appartamenti');
    // Robin confused above the sentence, in the colours of the logo (R573).
    const box = outlet.querySelector('.card.empty-state');
    expect(box?.querySelector('.robin-confused')?.getAttribute('aria-hidden')).toBe('true');
    expect(box?.querySelector('p')?.textContent).toBe(
      'Servono almeno due appartamenti per avere un saldo tra conti.',
    );
    // Two accounts of one apartment: no repayment between them.
    expect(outlet.querySelector('.page-head .btn')).toBeNull();
  });

  it('shows loading and the error with Riprova', () => {
    renderBalances(outlet, { kind: 'loading' });
    expect(outlet.getAttribute('aria-busy')).toBe('true');
    expect(outlet.querySelector('h1')?.textContent).toBe('Saldo tra conti');
    const onRetry = vi.fn();
    renderBalances(outlet, { kind: 'error', reason: 'unreadable', onRetry });
    expect(outlet.getAttribute('aria-busy')).toBeNull();
    outlet.querySelector<HTMLButtonElement>('.page-error button')?.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('gives the title the focus after a write', () => {
    renderBalances(outlet, ready({ focusTitle: true }));
    expect(document.activeElement).toBe(outlet.querySelector('h1'));
  });
});

describe('«Registra restituzione» (plan 46)', () => {
  const input = (id: string) => {
    const node = outlet.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (node === null) throw new Error(`no ${id}`);
    return node;
  };
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('change'));
  };
  const submit = async () => {
    outlet
      .querySelector('.payable-panel form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    // The answer of the write, then what the panel does with it.
    await Promise.resolve();
    await Promise.resolve();
  };
  const errorOf = (id: string) => outlet.querySelector(`#${id}-errore`)?.textContent ?? '';
  const opener = () => outlet.querySelector<HTMLButtonElement>('.page-head .btn');

  it('opens on the first pair with a balance: from who owes to who waits', () => {
    renderBalances(outlet, ready());
    expect(opener()?.textContent).toBe('Registra restituzione');
    opener()?.click();
    expect(outlet.querySelector('.payable-panel h2')?.textContent).toBe('Registra restituzione');
    expect(document.activeElement).toBe(outlet.querySelector('.payable-panel h2'));
    expect([...outlet.querySelectorAll('.payable-panel label')].map((l) => l.textContent)).toEqual([
      'Dal conto *',
      'Al conto *',
      'Importo *',
      'Data *',
    ]);
    expect([
      input('restituzione-da').value,
      input('restituzione-a').value,
      input('restituzione-importo').value,
      input('restituzione-data').value,
    ]).toEqual(['acc-2', 'acc-1', '', '24/11/2026']);
    // Only the names the data module wrote: an apartment and the label of its account.
    expect(
      [...input('restituzione-da').querySelectorAll('option')].map((o) => o.textContent),
    ).toEqual(ACCOUNTS.map((a) => a.name));
    // Only the warning against counting twice stays in sight; the rest is in the «i» (R542).
    const panel = outlet.querySelector('.payable-panel') ?? outlet;
    expect(panel.querySelector(':scope > .field-help')?.textContent).toBe(
      'Un giroconto letto da un estratto si conferma in Da rivedere: registrato anche qui conterebbe due volte.',
    );
    expect(infoText(panel, 'Informazioni su Registra restituzione')).toBe(
      'Per una restituzione che non passa da un estratto conto: dal conto di chi deve riduce subito il saldo. Va nel registro delle modifiche: si annulla da Cronologia.',
    );
  });

  it('with every pair at zero it opens on two accounts of different apartments', () => {
    renderBalances(outlet, ready({ cards: [CARDS[2]], accounts: ACCOUNTS.slice(1) }));
    opener()?.click();
    expect([input('restituzione-da').value, input('restituzione-a').value]).toEqual([
      'acc-1',
      'acc-3',
    ]);
  });

  it('never opens on a pair one side of which has no account', () => {
    const values = () => [input('restituzione-da').value, input('restituzione-a').value];
    // Who owes has no account here: the panel goes to the next pair with a balance.
    const orphan = card({
      amount: 500,
      creditorId: 'a2',
      creditor: 'Corte degli Olmi 2',
      debtorId: 'a9',
      debtor: 'Appartamento uscito',
    });
    const real = card({ amount: 100, debtorId: 'a3', debtor: 'Vicolo del Pozzo 7' });
    renderBalances(outlet, ready({ cards: [orphan, real] }));
    opener()?.click();
    expect(values()).toEqual(['acc-3', 'acc-1']);
    // No pair with both sides: two accounts of different apartments, never the same one twice.
    renderBalances(outlet, ready({ cards: [orphan] }));
    opener()?.click();
    expect(values()).toEqual(['acc-2', 'acc-1']);
    // Who waits has no account: not a repayment to someone else.
    renderBalances(
      outlet,
      ready({ cards: [card({ amount: 500, creditorId: 'a9', debtorId: 'a2' }), real] }),
    );
    opener()?.click();
    expect(values()).toEqual(['acc-3', 'acc-1']);
  });

  it('says what is wrong under each field and writes nothing', async () => {
    const actions = actionsOf();
    renderBalances(outlet, ready({ actions }));
    opener()?.click();
    type('restituzione-a', 'acc-2');
    type('restituzione-importo', 'zero');
    type('restituzione-data', '25/11/2026');
    await submit();
    expect(actions.repay).not.toHaveBeenCalled();
    expect([
      errorOf('restituzione-a'),
      errorOf('restituzione-importo'),
      errorOf('restituzione-data'),
    ]).toEqual([
      'Scegli due conti diversi.',
      'Scrivi un importo maggiore di zero, come 67,00.',
      'La data non può essere dopo oggi.',
    ]);
    expect(document.activeElement).toBe(input('restituzione-a'));
    // Two accounts of one apartment: recorded, it would change no balance.
    type('restituzione-da', 'acc-1');
    type('restituzione-a', 'acc-1b');
    expect(errorOf('restituzione-a')).toBe(
      'I due conti sono dello stesso appartamento: nessun saldo cambierebbe.',
    );
    // Said again as soon as an account changes, and taken back when the two are right.
    type('restituzione-a', 'acc-3');
    expect([
      errorOf('restituzione-a'),
      input('restituzione-a').hasAttribute('aria-invalid'),
    ]).toEqual(['', false]);
  });

  it('sends what was typed, says how it went and reads the page again', async () => {
    const actions = actionsOf();
    renderBalances(outlet, ready({ actions }));
    opener()?.click();
    type('restituzione-importo', '472,96');
    type('restituzione-data', '20/11/2026');
    await submit();
    expect(actions.repay).toHaveBeenCalledExactlyOnceWith({
      fromAccountId: 'acc-2',
      toAccountId: 'acc-1',
      amount: 47296,
      date: '2026-11-20',
    });
    expect(actions.toast).toHaveBeenCalledExactlyOnceWith(
      'Restituzione registrata. Si annulla da Cronologia.',
    );
    expect(actions.reload).toHaveBeenCalledOnce();
  });

  it('a write that is refused says why and leaves the panel open to try again', async () => {
    const actions = actionsOf();
    actions.repay.mockResolvedValueOnce({ ok: false, text: 'Questa restituzione c’è già.' });
    actions.repay.mockRejectedValueOnce(new Error('disk'));
    renderBalances(outlet, ready({ actions }));
    opener()?.click();
    type('restituzione-importo', '10');
    const save = outlet.querySelector<HTMLButtonElement>('.payable-panel [type=submit]');
    await submit();
    expect(actions.toast).toHaveBeenLastCalledWith('Questa restituzione c’è già.');
    expect([actions.reload.mock.calls.length, save?.disabled]).toEqual([0, false]);
    await submit();
    expect(actions.toast).toHaveBeenLastCalledWith(
      'Non è stato possibile salvare. Riprova tra poco.',
    );
    expect(outlet.querySelector('.payable-panel')).not.toBeNull();
  });

  it('Esc and «Annulla» close the panel and give the keyboard back to the button', () => {
    renderBalances(outlet, ready());
    opener()?.click();
    outlet
      .querySelector('.payable-panel')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(outlet.querySelector('.payable-panel')).toBeNull();
    expect(document.activeElement).toBe(opener());
    opener()?.click();
    opener()?.click();
    expect(outlet.querySelectorAll('.payable-panel')).toHaveLength(1);
    outlet
      .querySelector<HTMLButtonElement>('.payable-panel .review-actions .btn-secondary')
      ?.click();
    expect(outlet.querySelector('.payable-panel')).toBeNull();
  });
});
