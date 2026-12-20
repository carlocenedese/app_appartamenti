/**
 * The panels of the rent payments (plan 66, Figma 10b): one recorded by hand, one corrected with
 * its reason. Opened from «Affitti e pagamenti» and from the page of a tenant.
 */
import { formatEuro } from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { amountField, dateField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { NewPayment, Payer, PaymentCorrection, RentPayment } from './payment-data';
import type { ActionOutcome } from './settlement-data';
import { button, day, el, monthName } from './view-util';

export interface PaymentActions {
  register: (payment: NewPayment) => Promise<ActionOutcome>;
  correct: (input: PaymentCorrection) => Promise<ActionOutcome>;
  detach: (payment: RentPayment, reason: string) => Promise<ActionOutcome>;
  toast: (text: string) => void;
  reload: () => void;
}

export interface PaymentsInput {
  payers: readonly Payer[];
  payments: readonly RentPayment[];
  today: ISODate;
  actions: PaymentActions;
  /** Review I3: the address of «Conguaglio» on a period, for the line of a closed one. */
  conguaglioHref?: (label: string) => string;
}

function fillMonths(
  node: HTMLSelectElement,
  none: string,
  months: readonly string[],
  chosen: string,
): void {
  node.replaceChildren(
    ...[['', none], ...months.map((m) => [m, monthName(m as YearMonth)])].map(
      ([value = '', text = '']) => {
        const option = el('option', '', text);
        option.value = value;
        return option;
      },
    ),
  );
  node.value = months.includes(chosen) ? chosen : '';
}

/** Who and which of their months: the months follow the person. */
function whoAndMonth(
  payers: readonly Payer[],
  tenantId: string,
  month = '',
  onMonths: (months: readonly string[]) => void = () => undefined,
) {
  const who = selectField(
    'pagamento-chi',
    'Inquilino',
    [
      ...(tenantId === '' ? [['', 'Scegli l’inquilino'] as const] : []),
      ...payers.map((p) => [p.id, p.name] as const),
    ],
    tenantId,
    { required: true },
  );
  const which = selectField('pagamento-mese', 'Mese', [], '', { required: true });
  const fill = (chosen: string): void => {
    const months: string[] = payers.find((p) => p.id === who.node.value)?.months.slice() ?? [];
    // The month the payment has now can be outside the stays of its tenant: it stays choosable.
    if (month !== '' && who.node.value === tenantId && !months.includes(month)) {
      months.push(month);
      months.sort().reverse();
    }
    onMonths(months);
    fillMonths(which.node, 'Scegli il mese', months, chosen);
  };
  fill(month);
  who.node.addEventListener('change', () => fill(which.node.value));
  return {
    wraps: [who.wrap, which.wrap],
    /** Without `withMonth` (a deposit, R548) the month is not asked. */
    read: (withMonth = true): { tenantId: string; month: YearMonth } | null => {
      const goodWho = who.say(who.node.value === '' ? 'Scegli l’inquilino.' : '');
      const goodMonth = which.say(withMonth && which.node.value === '' ? 'Scegli il mese.' : '');
      return goodWho && goodMonth
        ? { tenantId: who.node.value, month: which.node.value as YearMonth }
        : null;
    },
  };
}

function reasonField(): { wrap: HTMLElement; read: () => string | null } {
  const read = (): string | null => {
    const text = input.value.trim();
    return say(text === '' ? 'Scrivi il motivo.' : '') ? text : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf('pagamento-motivo', 'Motivo', input, {
    required: true,
    help: 'Resta nel registro, accanto alla correzione.',
  });
  return { wrap, read };
}

/** The 5th of the month, or today when that is later (user1, 16 Dec 2026). */
const fifthOf = (month: YearMonth, today: ISODate): ISODate => {
  const fifth = `${month}-05` as ISODate;
  return fifth > today ? today : fifth;
};

/**
 * R556: a month not paid, confirmed from its tile: what «Registra un pagamento» proposes for it,
 * the 5th and rent plus forfait, and the same operation.
 */
export function monthPaymentPanel(
  input: PaymentsInput,
  tenantId: string,
  month: YearMonth,
  amount: Cents,
  onClose: () => void,
): HTMLElement {
  const date = dateField(
    'pagamento-data',
    'Data del pagamento',
    day(fifthOf(month, input.today)),
    input.today,
  );
  const sum = amountField('pagamento-importo', true, amount);
  return formPanel({
    title: `Pagamento di ${monthName(month)}`,
    intro:
      'Se il bonifico arriva con un estratto, confermalo in Da rivedere: registrarlo anche qui lo conterebbe due volte.',
    about: ['In un mese di un conguaglio chiuso conta nel supplementare.'],
    fields: [date.wrap, sum.wrap],
    submit: 'Conferma il pagamento',
    run: () => {
      const d = date.read();
      const a = sum.read();
      if (d === null || a === null || a === undefined) return undefined;
      return input.actions.register({ tenantId, forMonth: month, date: d, amount: a });
    },
    actions: input.actions,
    onClose,
  });
}

export function newPaymentPanel(
  input: PaymentsInput,
  tenantId: string,
  onClose: () => void,
): HTMLElement {
  // R548 (user1, 16 Dec 2026): the deposit too, of no month.
  const what = selectField(
    'pagamento-cosa',
    'Cosa',
    [
      ['canone', 'Affitto'],
      ['caparra', 'Caparra'],
    ],
    'canone',
  );
  const deposit = (): boolean => what.node.value === 'caparra';
  const who = whoAndMonth(input.payers, tenantId);
  const [, monthWrap] = who.wraps;
  const date = dateField('pagamento-data', 'Data del pagamento', '', input.today);
  const amount = amountField('pagamento-importo', true);
  const note = textInput('', () => undefined);
  const noteField = fieldOf('pagamento-nota', 'Nota', note);
  // The 5th of the month and its rent plus forfait are proposed, over a field left empty or
  // still holding the last proposal: never over what was typed (user1, 16 Dec 2026). A deposit:
  // today and the deposit expected (R548).
  const proposed = { date: '', amount: '' };
  const euro = (amount: Cents | undefined): string =>
    amount === undefined ? '' : formatEuro(amount).replace(/[€\s]/g, '');
  const propose = (): void => {
    const tenant = who.wraps[0]?.querySelector('select')?.value ?? '';
    const month = (monthWrap?.querySelector('select')?.value ?? '') as YearMonth | '';
    const payer = input.payers.find((p) => p.id === tenant);
    if (monthWrap !== undefined) monthWrap.hidden = deposit();
    const next = deposit()
      ? { date: day(input.today), amount: euro(payer?.deposit) }
      : {
          date: month === '' ? '' : day(fifthOf(month, input.today)),
          amount: euro(month === '' ? undefined : payer?.due?.[month]),
        };
    for (const [key, wrap] of [
      ['date', date.wrap],
      ['amount', amount.wrap],
    ] as const) {
      const field = wrap.querySelector('input');
      if (field === null || (field.value !== '' && field.value !== proposed[key])) continue;
      field.value = next[key];
      proposed[key] = next[key];
    }
  };
  for (const wrap of who.wraps) wrap.querySelector('select')?.addEventListener('change', propose);
  what.node.addEventListener('change', propose);
  const panel = formPanel({
    title: 'Registra un pagamento',
    // Only the warning against counting it twice stays in sight (R542).
    intro:
      'Se il bonifico arriva con un estratto, confermalo in Da rivedere: registrarlo anche qui lo conterebbe due volte.',
    about: [
      'Un affitto o una caparra che gli estratti conto non mostrano. In un mese di un conguaglio chiuso conta nel supplementare.',
    ],
    fields: [what.wrap, ...who.wraps, date.wrap, amount.wrap, noteField.wrap],
    submit: 'Registra il pagamento',
    run: () => {
      const w = who.read(!deposit());
      const d = date.read();
      const a = amount.read();
      if (w === null || d === null || a === null || a === undefined) return undefined;
      const text = note.value.trim();
      return input.actions.register({
        tenantId: w.tenantId,
        ...(deposit() ? { kind: 'caparra' as const } : { forMonth: w.month }),
        date: d,
        amount: a,
        ...(text === '' ? {} : { note: text }),
      });
    },
    actions: input.actions,
    onClose,
  });
  propose();
  return panel;
}

export function correctionPanel(
  input: PaymentsInput,
  payment: RentPayment,
  onClose: () => void,
): HTMLElement {
  // shortcut: two months for a payment, more when somebody needs them (the core takes any number).
  const second = selectField('pagamento-secondo', 'Secondo mese', [], '', {
    help: 'Solo se il pagamento copre due mesi.',
  });
  const who = whoAndMonth(input.payers, payment.tenantId, payment.month, (months) => {
    fillMonths(second.node, 'Nessuno', months, second.node.value);
    second.node.dispatchEvent(new Event('change'));
  });
  const part = amountField('pagamento-parte', true, undefined, {
    label: 'Importo del secondo mese',
    below: payment.amount,
    help: `In euro. Il resto di ${formatEuro(payment.amount)} va al primo mese.`,
  });
  const show = (): void => {
    part.wrap.hidden = second.node.value === '';
  };
  second.node.addEventListener('change', show);
  show();
  const reason = reasonField();
  const panel = formPanel({
    title: 'Correggi un pagamento',
    intro: `${formatEuro(payment.amount)} del ${day(payment.date)}. L’importo non cambia.${payment.onMovement ? ' Chi paga, se Robin l’ha imparato da questo bonifico, resta lo stesso: controlla il prossimo.' : ''}`,
    fields: [...who.wraps, second.wrap, part.wrap, reason.wrap],
    submit: 'Salva la correzione',
    run: () => {
      const w = who.read();
      const why = reason.read();
      const two = second.node.value as YearMonth | '';
      const a = two === '' ? (0 as Cents) : part.read();
      const same = second.say(
        w !== null && two === w.month ? 'Scegli un mese diverso dal primo.' : '',
      );
      if (w === null || why === null || a === null || a === undefined || !same) {
        return undefined;
      }
      return input.actions.correct({
        paymentId: payment.id,
        tenantId: w.tenantId,
        parts: [
          { forMonth: w.month, amount: (payment.amount - a) as Cents },
          ...(two === '' ? [] : [{ forMonth: two, amount: a }]),
        ],
        reason: why,
        from: { tenantId: payment.tenantId, month: payment.month },
      });
    },
    remove: {
      label: payment.onMovement ? 'Stacca dal movimento' : 'Togli il pagamento',
      run: () => {
        const why = reason.read();
        return why === null ? undefined : input.actions.detach(payment, why);
      },
    },
    actions: input.actions,
    onClose,
  });
  if (payment.onMovement) {
    reason.wrap.after(
      el(
        'p',
        'field-help',
        '«Stacca dal movimento» toglie tutti i pagamenti dello stesso bonifico, anche di altri mesi o inquilini: il bonifico torna in Da rivedere. Non si può se paga anche una caparra o altro.',
      ),
    );
  }
  return panel;
}

/** Opens `panel` in `slot`, alone in the page; the focus goes back to `from`. */
export function openIn(
  slot: HTMLElement,
  from: HTMLElement,
  panel: (onClose: () => void) => HTMLElement,
): void {
  for (const other of document.querySelectorAll('.payables-slot')) other.replaceChildren();
  const node = panel(() => {
    slot.replaceChildren();
    from.focus();
  });
  slot.replaceChildren(node);
  node.querySelector<HTMLElement>('h2')?.focus();
}

/** «Registra un pagamento», with its panel below. */
export function registerButton(
  input: PaymentsInput,
  tenantId = '',
): { open: HTMLElement; slot: HTMLElement } {
  const slot = el('div', 'payables-slot');
  const open = button('Registra un pagamento', () =>
    openIn(slot, open, (close) => newPaymentPanel(input, tenantId, close)),
  );
  open.className = 'btn btn-outline';
  return { open, slot };
}
