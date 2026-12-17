/**
 * «Subentro» (Figma 14, plan 56) on the page of a tenant: the panel that records who takes their
 * place, and the statement of the deposit of who leaves, with the charges typed by the person.
 */
import { formatEuro } from '@bollette/core';
import type { Cents, ISODate, YearMonth } from '@bollette/core';
import { amountField, dateField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import type { PeriodChange } from './apartment-new-data';
import { PERIOD_OF_STAYS } from './apartment-new-data';
import { periodChangeGuard } from './period-change-box';
import type { ActionOutcome } from './settlement-data';
import { routeHash } from './shell';
import type {
  DepositStatement,
  ExtraCharge,
  TakeoverData,
  TakeoverForm,
  TakeoverOptions,
} from './takeover-data';
import type { Toast } from './toast';
import { button, day, el, monthName } from './view-util';

export interface TakeoverActions {
  register: (form: TakeoverForm) => Promise<ActionOutcome>;
  /** R554: what depends on the periods the takeover makes different, read before saving. */
  check: (form: TakeoverForm) => Promise<PeriodChange | undefined>;
  /** The statement again, with these charges. */
  statement: (extraCharges: readonly ExtraCharge[]) => Promise<DepositStatement>;
  /** «Caparra trattenuta» (#31, E6): the return at € 0 and the mark it covers, on this day. */
  keepDeposit: (on: ISODate) => Promise<ActionOutcome>;
  today: ISODate;
  toast: Toast;
  reload: () => void;
}

// Never the id of a record.
const NEW = ':nuova';
const OPEN = ':senza';

function requiredText(id: string, label: string, error: string): Field<string> {
  const read = (): string | null => {
    const text = input.value.trim();
    return say(text === '' ? error : '') ? text : null;
  };
  const input = textInput('', read);
  const { wrap, say } = fieldOf(id, label, input, { required: true });
  return { wrap, read };
}

function takeoverPanel(
  options: TakeoverOptions,
  actions: TakeoverActions,
  onClose: () => void,
): HTMLElement {
  const month = selectField(
    'subentro-mese',
    `Ultimo mese di ${options.outName}`,
    [['', 'Scegli il mese'], ...options.months.map((m) => [m, monthName(m)] as const)],
    '',
    {
      required: true,
      help: 'Chi entra comincia dal mese dopo, con la stessa camera.',
    },
  );
  const end = selectField('subentro-fine', 'Ultimo mese di chi entra', [], '', {
    required: true,
    help: 'Al massimo la fine del contratto. Non è quella di chi esce.',
  });
  // Only the months after the last one of who leaves; a choice still there stays.
  const fillEnds = (): void => {
    const before = end.node.value;
    const after = options.ends.filter((m) => m > month.node.value);
    end.node.replaceChildren(
      ...[
        ['', 'Scegli il mese'],
        ...(options.openEnd ? [[OPEN, 'Nessuna fine per ora']] : []),
        ...after.map((m) => [m, monthName(m)]),
      ].map(([key, text]) => {
        const option = el('option', '', text);
        option.value = key ?? '';
        return option;
      }),
    );
    end.node.value = [...end.node.options].some((o) => o.value === before) ? before : '';
  };
  month.node.addEventListener('change', fillEnds);
  fillEnds();
  const who = selectField(
    'subentro-chi',
    'Chi entra',
    [
      ['', 'Scegli la persona'],
      [NEW, 'Una persona nuova…'],
      ...options.people.map((p) => [p.id, p.name] as const),
    ],
    '',
    { required: true },
  );
  const name = requiredText('subentro-nome', 'Nome di chi entra', 'Scrivi il nome di chi entra.');
  name.wrap.hidden = true;
  who.node.addEventListener('change', () => {
    name.wrap.hidden = who.node.value !== NEW;
  });
  const now = (amount: Cents): string => `In euro. Chi esce: ${formatEuro(amount)} al mese.`;
  const rent = amountField('subentro-affitto', true, undefined, {
    label: 'Affitto al mese',
    help: now(options.rent),
    zero: true,
  });
  const forfait = amountField('subentro-forfait', true, undefined, {
    label: 'Forfait spese al mese',
    help: `${now(options.forfait)} Anche 0,00.`,
    zero: true,
  });
  const deposit = amountField('subentro-caparra', false, undefined, {
    label: 'Caparra attesa',
  });
  const guard = periodChangeGuard({
    yesId: 'subentro-periodi-conferma',
    check: actions.check,
    save: actions.register,
    blocked: PERIOD_OF_STAYS,
  });
  return formPanel({
    title: 'Registra un subentro',
    intro: `${options.outName} esce${options.room === undefined ? '' : ` da ${options.room}`} e un’altra persona prende il posto, nello stesso contratto. Robin chiude la presenza di chi esce e apre quella di chi entra.`,
    fields: [
      month.wrap,
      end.wrap,
      who.wrap,
      name.wrap,
      rent.wrap,
      forfait.wrap,
      deposit.wrap,
      guard.box,
    ],
    submit: 'Registra il subentro',
    run: () => {
      const goodMonth = month.say(month.node.value === '' ? 'Scegli il mese.' : '');
      const goodEnd = end.say(end.node.value === '' ? 'Scegli l’ultimo mese di chi entra.' : '');
      const goodWho = who.say(who.node.value === '' ? 'Scegli la persona.' : '');
      const fresh = who.node.value === NEW;
      const newName = fresh ? name.read() : undefined;
      const r = rent.read();
      const f = forfait.read();
      const d = deposit.read();
      if (!goodMonth || !goodEnd || !goodWho || newName === null) return undefined;
      if (r === null || r === undefined || f === null || f === undefined || d === null) {
        return undefined;
      }
      return guard.run({
        outTenancyId: options.outTenancyId,
        lastMonth: month.node.value as YearMonth,
        who: newName === undefined ? { tenantId: who.node.value } : { name: newName },
        rent: r,
        forfait: f,
        ...(d === undefined ? {} : { deposit: d }),
        ...(end.node.value === OPEN ? {} : { end: end.node.value as YearMonth }),
      });
    },
    actions,
    onClose,
  });
}

/** One panel at a time on the page. */
function closePanels(): void {
  for (const slot of document.querySelectorAll('.tenant .payables-slot')) slot.replaceChildren();
}

/** «Registra un subentro», with its panel below. */
export function takeoverCard(options: TakeoverOptions, actions: TakeoverActions): HTMLElement {
  const card = el('section', 'card takeover');
  const title = el('h2', '', 'Subentro');
  const slot = el('div', 'payables-slot');
  const open = button('Registra un subentro', () => {
    closePanels();
    const panel = takeoverPanel(options, actions, () => {
      slot.replaceChildren();
      open.focus();
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  });
  open.className = 'btn btn-outline';
  const way = el('div');
  way.append(open);
  card.append(
    title,
    el('p', 'muted', 'Quando un’altra persona prende il posto prima della fine del contratto.'),
    way,
    slot,
  );
  return card;
}

const linesOf = (lines: readonly ExtraCharge[]): HTMLElement[] =>
  lines.map((line) => {
    const row = el('div', 'statement-line');
    row.append(
      el('dt', '', line.label),
      el('dd', line.amount < 0 ? 'amount negative' : 'amount', formatEuro(line.amount)),
    );
    return row;
  });

/** The statement of the deposit, line by line as the core gives it. */
export function depositCard(first: DepositStatement, actions: TakeoverActions): HTMLElement {
  const card = el('section', 'card deposit');
  const heading = el('h2', '', 'Prospetto della caparra');
  heading.tabIndex = -1;
  const charges: ExtraCharge[] = [];
  /** The charges of the statement on screen. */
  let drawn: ExtraCharge[] = [];
  let turn = 0;
  const body = el('div', 'deposit-body');
  const slot = el('div', 'payables-slot');
  const close = (): void => {
    slot.replaceChildren();
    body.querySelector('button')?.focus();
  };
  /** The same card with other charges; nothing is written. */
  const recompute = async (next: ExtraCharge[]): Promise<ActionOutcome> => {
    const mine = (turn += 1);
    charges.splice(0, charges.length, ...next);
    let statement: DepositStatement;
    try {
      statement = await actions.statement(next);
    } catch (error) {
      if (mine === turn) charges.splice(0, charges.length, ...drawn);
      throw error;
    }
    // Asked again meanwhile: only the last answer counts.
    if (mine !== turn) return { ok: true, text: 'Prospetto aggiornato.' };
    drawn = next;
    slot.replaceChildren();
    draw(statement);
    heading.focus({ preventScroll: true });
    return { ok: true, text: 'Prospetto aggiornato.' };
  };
  const openCharge = (): void => {
    closePanels();
    const label = requiredText('trattenuta-voce', 'Voce', 'Scrivi di che cosa si tratta.');
    const amount = amountField('trattenuta-importo', true);
    const panel = formPanel({
      title: 'Aggiungi una trattenuta',
      // That it is not saved stays in sight (R542).
      intro: 'Non viene salvata: serve a questo prospetto.',
      about: ['Si toglie da quello che torna a chi esce.'],
      fields: [label.wrap, amount.wrap],
      submit: 'Aggiungi',
      run: () => {
        const text = label.read();
        const value = amount.read();
        return text === null || value === null || value === undefined
          ? undefined
          : recompute([...charges, { label: text, amount: value }]);
      },
      actions: { toast: actions.toast, reload: () => undefined },
      onClose: close,
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const openKeep = (): void => {
    closePanels();
    const on = dateField('trattenuta-data', 'Data', day(actions.today), actions.today);
    const panel = formPanel({
      title: 'Caparra trattenuta',
      intro:
        'Robin registra la caparra come restituita a € 0,00 e segna il conguaglio per la parte che copre. Si può annullare.',
      fields: [on.wrap],
      submit: 'Registra',
      run: () => {
        const date = on.read();
        return date === null ? undefined : actions.keepDeposit(date);
      },
      actions,
      onClose: close,
    });
    slot.replaceChildren(panel);
    panel.querySelector<HTMLElement>('h2')?.focus();
  };
  const draw = (statement: DepositStatement): void => {
    const parts: HTMLElement[] = [];
    if (statement.state === 'refused') {
      const text = el('p', '', statement.text);
      if (statement.rates === true) {
        const link = el('a', '', 'Scrivilo in Impostazioni');
        link.href = routeHash({ page: 'impostazioni' });
        text.append(' ', link, '.');
      }
      parts.push(text);
      if (statement.toRequest.length > 0) {
        const list = el('dl', 'statement');
        list.append(...linesOf(statement.toRequest));
        parts.push(el('p', 'muted', 'Da richiedere o da verificare a parte:'), list);
      }
    } else {
      const list = el('dl', 'statement');
      const total = el('div', 'statement-line statement-total');
      total.append(
        el('dt', '', statement.total < 0 ? 'Saldo, da ricevere' : 'Saldo, da bonificare'),
        el('dd', statement.total < 0 ? 'amount negative' : 'amount', formatEuro(statement.total)),
      );
      list.append(...linesOf(statement.lines), total);
      parts.push(list);
      if (statement.waiting > 0) {
        parts.push(
          el(
            'p',
            'muted',
            statement.waiting === 1
              ? 'Una spesa da recuperare non è ancora pagata: non è nel saldo.'
              : `${String(statement.waiting)} spese da recuperare non sono ancora pagate: non sono nel saldo.`,
          ),
        );
      }
      if (statement.missing.length > 0) {
        const months = el('ul', 'muted');
        months.append(...statement.missing.map((text) => el('li', '', text)));
        parts.push(
          el(
            'p',
            'muted',
            'Conguaglio provvisorio. Mesi senza una bolletta nel conto, non stimati: la bolletta che arriva dopo si chiede a parte.',
          ),
          months,
        );
      }
      if (statement.toCheck.length > 0) {
        const check = el('dl', 'statement');
        check.append(...linesOf(statement.toCheck));
        parts.push(el('p', 'muted', 'Da verificare, non nel saldo:'), check);
      }
    }
    const buttons = el('div', 'deposit-actions');
    if (statement.state === 'computed') {
      const add = button('Aggiungi una trattenuta', openCharge);
      add.className = 'btn btn-outline';
      buttons.append(add);
      // Only when nothing is owed to who leaves: the deposit is kept whole (E6).
      if (statement.total <= 0) {
        const keep = button('Caparra trattenuta', openKeep);
        keep.className = 'btn btn-outline';
        buttons.append(keep);
      }
    }
    if (charges.length > 0) {
      const remove = button('Togli le trattenute aggiunte', () => {
        remove.disabled = true;
        recompute([]).then(
          (outcome) => actions.toast(outcome.text),
          () => {
            remove.disabled = false;
            actions.toast('Non è stato possibile ricalcolare. Riprova tra poco.');
          },
        );
      });
      remove.className = 'btn btn-outline';
      buttons.append(remove);
    }
    if (buttons.childElementCount > 0) parts.push(buttons);
    body.replaceChildren(...parts);
  };
  draw(first);
  card.append(heading, body, slot);
  return card;
}

/** The cards under the head of the page: the deposit of who leaves, the takeover to record. */
export function takeoverCards(data: TakeoverData, actions: TakeoverActions): HTMLElement[] {
  return [
    ...(data.statement === undefined ? [] : [depositCard(data.statement, actions)]),
    ...(data.options === undefined ? [] : [takeoverCard(data.options, actions)]),
  ];
}
