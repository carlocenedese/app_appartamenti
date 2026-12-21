/**
 * «Subentro» (Figma 14, plan 56) on the page of a tenant: the panel that records who takes their
 * place, and the statement of the deposit of who leaves, with the charges typed by the person.
 */
import { formatEuro } from '@bollette/core';
import type { ISODate, YearMonth } from '@bollette/core';
import { amountField, dateField, fieldOf, formPanel, selectField, textInput } from './payables';
import type { Field } from './payables';
import type { PeriodChange } from './apartment-new-data';
import { PERIOD_OF_STAYS } from './apartment-new-data';
import { periodChangeGuard } from './period-change-box';
import { infoTip, withInfo } from './info-tip';
import { TEXT as INFO } from './info-tip.text';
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
import { button, day, el, italian, monthName } from './view-util';
import { TEXT } from './takeover.text';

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
    TEXT.lastMonthOf(options.outName),
    [['', TEXT.chooseMonthOption], ...options.months.map((m) => [m, monthName(m)] as const)],
    '',
    {
      required: true,
      help: TEXT.lastMonthHelp,
    },
  );
  const end = selectField('subentro-fine', TEXT.lastMonthIn, [], '', {
    required: true,
    help: TEXT.lastMonthInHelp,
  });
  // Only the months after the last one of who leaves; a choice still there stays.
  const fillEnds = (): void => {
    const before = end.node.value;
    const after = options.ends.filter((m) => m > month.node.value);
    end.node.replaceChildren(
      ...[
        ['', TEXT.chooseMonthOption],
        ...(options.openEnd ? [[OPEN, TEXT.noEnd]] : []),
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
    TEXT.who,
    [
      ['', TEXT.choosePersonOption],
      [NEW, TEXT.newPerson],
      ...options.people.map((p) => [p.id, p.name] as const),
    ],
    '',
    { required: true },
  );
  const name = requiredText('subentro-nome', TEXT.name, TEXT.writeName);
  name.wrap.hidden = true;
  who.node.addEventListener('change', () => {
    name.wrap.hidden = who.node.value !== NEW;
  });
  const rent = amountField('subentro-affitto', true, undefined, {
    label: TEXT.rent,
    help: TEXT.rentHelp(formatEuro(options.rent)),
    zero: true,
  });
  const forfait = amountField('subentro-forfait', true, undefined, {
    label: TEXT.forfait,
    help: TEXT.forfaitHelp(formatEuro(options.forfait)),
    zero: true,
  });
  const deposit = amountField('subentro-caparra', false, undefined, {
    label: TEXT.deposit,
  });
  const guard = periodChangeGuard({
    yesId: 'subentro-periodi-conferma',
    check: actions.check,
    save: actions.register,
    blocked: PERIOD_OF_STAYS,
  });
  return formPanel({
    title: TEXT.record,
    intro: TEXT.intro(options.outName, options.room),
    about: [TEXT.introAbout],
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
    submit: TEXT.submit,
    run: () => {
      const goodMonth = month.say(month.node.value === '' ? TEXT.chooseMonth : '');
      const goodEnd = end.say(end.node.value === '' ? TEXT.chooseLastMonthIn : '');
      const goodWho = who.say(who.node.value === '' ? TEXT.choosePerson : '');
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
  const title = el('h2', '', TEXT.title);
  const slot = el('div', 'payables-slot');
  const open = button(TEXT.record, () => {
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
  card.append(withInfo(title, 'subentro-info', [TEXT.when]), way, slot);
  return card;
}

/** The labels of the core are the Italian ones of the statement; the last `typed` are the person's. */
const linesOf = (lines: readonly ExtraCharge[], typed = 0): HTMLElement[] =>
  lines.map((line, i) => {
    const row = el('div', 'statement-line');
    const label = el('dt', '', line.label);
    row.append(
      i < lines.length - typed ? italian(label) : label,
      el('dd', line.amount < 0 ? 'amount negative' : 'amount', formatEuro(line.amount)),
    );
    return row;
  });

/** The statement of the deposit, line by line as the core gives it. */
export function depositCard(first: DepositStatement, actions: TakeoverActions): HTMLElement {
  const card = el('section', 'card deposit');
  const heading = el('h2', '', TEXT.statement);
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
    if (mine !== turn) return { ok: true, text: TEXT.updated };
    drawn = next;
    slot.replaceChildren();
    draw(statement);
    heading.focus({ preventScroll: true });
    return { ok: true, text: TEXT.updated };
  };
  const openCharge = (): void => {
    closePanels();
    const label = requiredText('trattenuta-voce', TEXT.item, TEXT.writeItem);
    const amount = amountField('trattenuta-importo', true);
    const panel = formPanel({
      title: TEXT.addDeduction,
      // That it is not saved stays in sight (R542).
      intro: TEXT.notSaved,
      about: [TEXT.deductionAbout],
      fields: [label.wrap, amount.wrap],
      submit: TEXT.add,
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
    const on = dateField('trattenuta-data', TEXT.date, day(actions.today), actions.today);
    const panel = formPanel({
      title: TEXT.withheld,
      intro: TEXT.canUndo,
      about: [TEXT.withheldIntro],
      fields: [on.wrap],
      submit: TEXT.recordShort,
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
        const link = el('a', '', TEXT.writeInSettings);
        link.href = routeHash({ page: 'impostazioni' });
        text.append(' ', link, '.');
      }
      parts.push(text);
      if (statement.toRequest.length > 0) {
        const list = el('dl', 'statement');
        list.append(...linesOf(statement.toRequest));
        parts.push(el('p', 'muted', TEXT.toRequest), list);
      }
    } else {
      const list = el('dl', 'statement');
      const total = el('div', 'statement-line statement-total');
      total.append(
        el('dt', '', TEXT.balance(statement.total < 0)),
        el('dd', statement.total < 0 ? 'amount negative' : 'amount', formatEuro(statement.total)),
      );
      list.append(...linesOf(statement.lines, drawn.length), total);
      parts.push(list);
      if (statement.waiting > 0) {
        parts.push(el('p', 'muted', TEXT.waiting(statement.waiting)));
      }
      if (statement.missing.length > 0) {
        const months = el('ul', 'muted');
        months.append(...statement.missing.map((text) => el('li', '', text)));
        // What happens to those bills is in the «i» (audit A31).
        const note = el('p', 'muted', TEXT.provisional);
        note.append(
          infoTip(INFO.about(TEXT.provisionalLabel), 'provvisorio-info', [TEXT.provisionalAbout]),
        );
        parts.push(note, months);
      }
      if (statement.toCheck.length > 0) {
        const check = el('dl', 'statement');
        check.append(...linesOf(statement.toCheck));
        parts.push(el('p', 'muted', TEXT.toCheck), check);
      }
    }
    const buttons = el('div', 'deposit-actions');
    if (statement.state === 'computed') {
      const add = button(TEXT.addDeduction, openCharge);
      add.className = 'btn btn-secondary';
      buttons.append(add);
      // Only when nothing is owed to who leaves: the deposit is kept whole (E6).
      if (statement.total <= 0) {
        const keep = button(TEXT.withheld, openKeep);
        keep.className = 'btn btn-outline';
        buttons.append(keep);
      }
    }
    if (charges.length > 0) {
      const remove = button(TEXT.removeDeductions, () => {
        remove.disabled = true;
        recompute([]).then(
          (outcome) => actions.toast(outcome.text),
          () => {
            remove.disabled = false;
            actions.toast(TEXT.notRecomputed);
          },
        );
      });
      // Lighter than the actions (audit A15).
      remove.className = 'btn-link';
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
