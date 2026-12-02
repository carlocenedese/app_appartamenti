/**
 * «Da rivedere · Movimenti» (Figma 04): the movements Robin did not take by itself, one row each
 * with Robin's proposal and one action («Scegli i mesi», «Abbina»), a selection for «Escludi con
 * motivo», and under the table the effect of the confirmation of the transfer chosen: the months
 * it pays (R4) and the payer remembered. The view formats; movements-data.ts reads and writes.
 */
import { formatEuro } from '@bollette/core';
import type {
  Cents,
  ExcludeReason,
  IncomeProposal,
  MatchProposal,
  RentMonth,
  YearMonth,
} from '@bollette/core';
import type { ConfirmResult, MovementRow } from './movements-data';
import type { SignKind } from './signs';
import { day, el, monthName } from './view-util';

export interface MovementsInput {
  rows: readonly MovementRow[];
  /** The months of a transfer for a tenant (R4, plan 33). */
  monthsFor: (
    row: MovementRow,
    tenantId: string,
  ) => Promise<{ months: RentMonth[]; proposed: YearMonth[] }>;
  /** Parts of the chosen months, from the core: the effect shown before confirming. */
  partsOf: (
    months: readonly RentMonth[],
    chosen: readonly YearMonth[],
    amount: Cents,
  ) => {
    parts: { forMonth: YearMonth; amount: Cents }[];
    leftover: Cents;
    /** Chosen months that take nothing. */
    ignored: YearMonth[];
  };
  onConfirmMonths: (
    row: MovementRow,
    input: { tenantId: string; chosen: readonly YearMonth[]; rememberPayer: boolean },
  ) => Promise<ConfirmResult>;
  onConfirmBill: (row: MovementRow) => Promise<ConfirmResult>;
  onExclude: (ids: readonly string[], reason: ExcludeReason) => Promise<string[]>;
  toast: (text: string) => void;
  /** Something was written: the list is read again. */
  onDone: () => void;
}

const INCOME_REASONS: Record<IncomeProposal['reason'], string> = {
  'new-payer': 'pagante mai visto',
  'multi-tenant': 'il pagante paga per più inquilini',
  'name-only-payer': 'pagante riconosciuto solo dal nome',
  'invalid-iban': 'IBAN del pagante non valido',
  'amount-differs': "l'importo non è affitto più forfait di un mese",
  late: 'arrivato dopo il mese dovuto',
  'month-paid': 'il mese è già pagato',
  'not-present': "l'inquilino non era presente quel mese",
  'earlier-open': 'prima c’è un altro bonifico da rivedere',
  'not-covered': 'il mese non è coperto per intero dagli estratti',
  undone: 'un pagamento di questo bonifico è stato annullato',
};
const MATCH_REASONS: Record<MatchProposal['reason'], string> = {
  'no-supplier': 'il fornitore non è nella causale',
  'amount-differs': 'importo diverso',
  classified: 'il movimento era già classificato',
  'has-dependents': 'il movimento è già collegato ad altri dati',
};
export const EXCLUDE_REASONS: Record<ExcludeReason, string> = {
  doppione: 'Doppione',
  'non-contabilizzato': 'Non contabilizzato',
  'non-reale': 'Non reale',
  privato: 'Privato',
};

const REFUSALS: Record<string, string> = {
  leftover: 'Un mese è stato pagato nel frattempo: Robin ha riletto i mesi, controlla la proposta.',
  'stale-proposal': 'La proposta è cambiata: ricarica la pagina.',
  'unknown-proposal': 'La proposta non c’è più: ricarica la pagina.',
  'no-presence': "L'inquilino non è presente in quell'appartamento.",
  'tenant-not-allowed': 'Questo inquilino non può aver fatto questo bonifico.',
  'transaction-used': 'Il movimento è già usato altrove.',
  'invalid-matches': 'Le somme non tornano con gli altri abbinamenti di questa bolletta.',
  'inconsistent-store': 'La cartella va controllata: per ora non si scrive.',
};
const refusal = (reason: string): string => REFUSALS[reason] ?? 'Non è stato possibile confermare.';

/** A full stop at the end, not a second one after a name like «Giulia R.». */
const sentence = (text: string): string => (text.endsWith('.') ? text : `${text}.`);

function amountCell(amount: Cents): HTMLElement {
  return el('span', amount < 0 ? 'amount negative' : 'amount', formatEuro(amount));
}

function status(label: string, kind: Exclude<SignKind, 'dash'> = 'todo'): HTMLElement {
  const node = el('span', 'status status-todo');
  const mark = el('span', `sign sign-${kind}`);
  mark.setAttribute('aria-hidden', 'true');
  node.append(mark, label);
  return node;
}

export function renderMovements(outlet: HTMLElement, input: MovementsInput): void {
  const { rows } = input;
  const selected = new Set<string>();
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');

  if (rows.length === 0) {
    outlet.replaceChildren(el('p', 'muted', 'Nessun movimento da rivedere qui.'));
    return;
  }

  // The bar of the selection: «Escludi con motivo».
  const bar = el('div', 'selection-bar');
  const count = el('span', 'selection-count', 'Nessun movimento selezionato');
  const reason = el('select', 'field-input select-small');
  reason.setAttribute('aria-label', 'Motivo');
  for (const [value, label] of Object.entries(EXCLUDE_REASONS)) {
    const option = el('option', '', label);
    option.value = value;
    reason.append(option);
  }
  const exclude = el('button', 'btn btn-small btn-outline', 'Escludi con motivo');
  exclude.type = 'button';
  exclude.disabled = true;
  const refreshBar = (): void => {
    // One movement with an exclusion proposed: its reason, as the row says.
    const [only] = selected;
    const proposal =
      selected.size === 1 ? rows.find((r) => r.transactionId === only)?.proposal : undefined;
    if (proposal?.kind === 'exclude') reason.value = proposal.suggested;
    count.textContent =
      selected.size === 0
        ? 'Nessun movimento selezionato'
        : selected.size === 1
          ? '1 movimento selezionato'
          : `${String(selected.size)} movimenti selezionati`;
    exclude.disabled = excluding || selected.size === 0;
  };
  // While an exclusion is on its way the boxes still answer: the button does not, and what comes
  // back is read against what was sent.
  let excluding = false;
  exclude.addEventListener('click', () => {
    const ids = [...selected];
    excluding = true;
    exclude.disabled = true;
    problem.textContent = '';
    input.onExclude(ids, reason.value as ExcludeReason).then(
      (left) => {
        const done = ids.length - left.length;
        excluding = false;
        const failed =
          left.length === 0
            ? []
            : [
                left.length === 1
                  ? 'Un movimento non si può escludere: forse è già usato altrove, o la cartella va controllata.'
                  : `${String(left.length)} movimenti non si possono escludere: forse sono già usati altrove, o la cartella va controllata.`,
              ];
        // Nothing was excluded: an error in the page, not a message of something done, and the
        // selection stays.
        if (done === 0) {
          exclude.disabled = selected.size === 0;
          exclude.focus();
          problem.textContent = failed.join('');
          return;
        }
        // One message, as the page is drawn again: it says both what was done and what was not.
        input.toast(
          [
            done === 1 ? 'Movimento escluso.' : `${String(done)} movimenti esclusi.`,
            ...failed,
          ].join(' '),
        );
        input.onDone();
      },
      () => {
        excluding = false;
        exclude.disabled = selected.size === 0;
        exclude.focus();
        problem.textContent = 'Non è stato possibile escludere. Riprova tra poco.';
      },
    );
  });
  bar.append(count, el('span', 'spacer'), reason, exclude);

  const effect = el('section', 'effect');

  const table = el('table', 'table');
  const head = el('thead');
  const headRow = el('tr');
  for (const [label, cls] of [
    ['Seleziona', 'visually-hidden-th'],
    ['Data', ''],
    ['Movimento', ''],
    ['Importo', 'num'],
    ['Proposta di Robin', ''],
    ['Azione', 'visually-hidden-th'],
  ] as const) {
    const th = el('th', cls);
    th.scope = 'col';
    th.append(cls === 'visually-hidden-th' ? el('span', 'visually-hidden', label) : label);
    headRow.append(th);
  }
  head.append(headRow);
  const body = el('tbody');

  for (const row of rows) {
    const tr = el('tr');
    const check = el('input');
    check.type = 'checkbox';
    // The box inside a target of 32 px (REGOLE §6).
    const target = el('label', 'check-target');
    target.append(check);
    check.setAttribute(
      'aria-label',
      `Seleziona il movimento del ${day(row.date)} di ${formatEuro(row.amount)}`,
    );
    check.addEventListener('change', () => {
      if (check.checked) selected.add(row.transactionId);
      else selected.delete(row.transactionId);
      refreshBar();
    });
    const what = el('td');
    what.append(
      el(
        'span',
        'list-title',
        [row.description, row.counterparty].filter((x) => x !== undefined && x !== '').join(' · '),
      ),
      el('span', 'list-detail', `Conto ${row.apartmentName}`),
    );
    const proposal = el('td');
    const action = el('td', 'action');
    const p = row.proposal;
    if (p.kind === 'income') {
      const who = p.tenants.map((t) => t.name).join(' o ');
      proposal.append(
        status('Da confermare'),
        el(
          'span',
          'list-detail',
          `${who === '' ? 'Inquilino da scegliere' : who} · ${INCOME_REASONS[p.reason]}`,
        ),
      );
      if (row.amount > 0 && p.tenants.length > 0) {
        const choose = el('button', 'btn btn-small btn-secondary', 'Scegli i mesi');
        choose.type = 'button';
        choose.setAttribute(
          'aria-label',
          `Scegli i mesi del bonifico del ${day(row.date)} di ${formatEuro(row.amount)}`,
        );
        choose.addEventListener('click', () => {
          // Open already on this transfer: what was chosen stays.
          // (After a failed reading of the months the click reads them again.)
          const shown = effect.querySelector<HTMLElement>('h2');
          const failed = effect.querySelector('.months-failed') !== null;
          if (tr.classList.contains('current') && shown !== null && !failed) {
            shown.focus();
            return;
          }
          problem.textContent = '';
          void openMonths(row, effect, input, tr, choose);
        });
        action.append(choose);
      }
    } else if (p.kind === 'match') {
      const diff = Math.abs(row.amount) - p.expected;
      proposal.append(
        // Other than expected: the same shape as in «Bollette» (signs.ts).
        p.reason === 'amount-differs'
          ? status('Importo diverso', 'partial')
          : status('Da confermare'),
        el(
          'span',
          'list-detail',
          `${p.what} · ${formatEuro(p.expected)}${diff === 0 ? '' : ` (${diff > 0 ? '+' : '-'} ${formatEuro(Math.abs(diff) as Cents)})`} · ${MATCH_REASONS[p.reason]}`,
        ),
      );
      // An instalment of another amount is never confirmed (the core refuses): no action.
      const canMatch = !(p.itemType === 'instalment' && p.reason === 'amount-differs');
      const match = el('button', 'btn btn-small btn-secondary', 'Abbina');
      match.type = 'button';
      match.setAttribute('aria-label', `Abbina a ${p.what}`);
      match.addEventListener('click', () => {
        match.disabled = true;
        problem.textContent = '';
        input.onConfirmBill(row).then(
          (result) => {
            if (result.status === 'done') {
              input.toast(`Abbinato a ${p.what}.`);
              input.onDone();
            } else {
              match.disabled = false;
              match.focus();
              problem.textContent = refusal(result.reason);
            }
          },
          () => {
            match.disabled = false;
            match.focus();
            problem.textContent = 'Non è stato possibile abbinare. Riprova tra poco.';
          },
        );
      });
      if (canMatch) action.append(match);
    } else if (p.kind === 'exclude') {
      proposal.append(
        status('Da escludere'),
        el(
          'span',
          'list-detail',
          `Un estratto più recente non lo riporta: motivo proposto «${EXCLUDE_REASONS[p.suggested]}».`,
        ),
      );
    }
    const cells = [
      el('td'),
      el('td', 'date', day(row.date)),
      what,
      el('td', 'num'),
      proposal,
      action,
    ];
    cells[0]?.append(target);
    cells[3]?.append(amountCell(row.amount));
    tr.append(...cells);
    body.append(tr);
  }
  table.append(head, body);
  const wrap = el('div', 'table-wrap');
  wrap.append(table);

  outlet.replaceChildren(
    bar,
    problem,
    wrap,
    effect,
    el(
      'p',
      'small muted',
      'Robin ignora le categorie della banca («Affitti incassati», «Bonifici ricevuti») e usa solo la classificazione che confermi.',
    ),
  );
}

/** The effect of confirming a transfer: tenant, months to choose, payer, «Conferma la proposta». */
async function openMonths(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): Promise<void> {
  if (row.proposal.kind !== 'income') return;
  const proposal = row.proposal;
  let tenantId = proposal.tenants[0]?.id ?? '';
  const title = el('h2', '', 'Effetto della conferma');
  title.tabIndex = -1;
  // Which transfer the panel is about: named here and shown on its row.
  const about = el('p', 'muted', `Bonifico del ${day(row.date)} di ${formatEuro(row.amount)}.`);
  const unmark = (line: Element): void => {
    line.classList.remove('current');
    line.removeAttribute('aria-current');
  };
  for (const other of tr.parentElement?.querySelectorAll('tr.current') ?? []) unmark(other);
  tr.classList.add('current');
  tr.setAttribute('aria-current', 'true');
  const close = (): void => {
    effect.replaceChildren();
    effect.onkeydown = null;
    unmark(tr);
    opener.focus();
  };
  effect.onkeydown = (event) => {
    if (event.key === 'Escape') close();
  };
  // The refusals of the confirmation, beside its button.
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');
  effect.replaceChildren(title, about, el('p', 'muted', 'Carico i mesi…'));
  title.focus();

  // The choice of the person survives a redraw (another tenant, months read again).
  let rememberPayer = true;
  const draw = async (): Promise<void> => {
    // A redraw after a change of tenant keeps the focus on the tenant list.
    const hadSelect = document.activeElement?.closest('.effect select') != null;
    const data = await input.monthsFor(row, tenantId).catch(() => undefined);
    // Closed, or open on another transfer, while the months were read: this one is not shown.
    if (title.parentElement !== effect) return;
    if (data === undefined) {
      const back = el('button', 'btn btn-secondary', 'Annulla');
      back.type = 'button';
      back.addEventListener('click', close);
      const failed = el('p', 'banner-error months-failed', 'Non è stato possibile leggere i mesi.');
      failed.setAttribute('role', 'alert');
      effect.replaceChildren(title, about, failed, back);
      back.focus();
      return;
    }
    const chosen = new Set<YearMonth>(data.proposed);
    const tenantName = proposal.tenants.find((t) => t.id === tenantId)?.name ?? '';
    const summary = el('p', 'list-title');
    // Only the effect is announced when the months change, not the whole panel.
    summary.setAttribute('aria-live', 'polite');
    const note = el(
      'p',
      'list-detail',
      'Robin propone i mesi scoperti, dal più vecchio. Puoi cambiarli prima di confermare.',
    );
    const confirm = el('button', 'btn btn-primary', 'Conferma la proposta');
    confirm.type = 'button';
    const update = (): void => {
      const { parts, leftover, ignored } = input.partsOf(data.months, [...chosen], row.amount);
      const months = parts.length === 1 ? '1 mese' : `${String(parts.length)} mesi`;
      const names = ignored.map(monthName);
      const extra =
        names.length < 2
          ? names.join('')
          : `${names.slice(0, -1).join(', ')} e ${names.at(-1) ?? ''}`;
      summary.textContent =
        parts.length === 0
          ? `Scegli almeno un mese per ${formatEuro(row.amount)}.`
          : `${formatEuro(row.amount)} = ${months} di affitto e forfait di ${tenantName}` +
            (leftover === 0 ? '' : `; restano ${formatEuro(leftover)}: scegli un altro mese.`) +
            // A month after the amount is all taken would be confirmed with nothing in it.
            (ignored.length === 0
              ? ''
              : `; ${extra} ${ignored.length === 1 ? 'resta' : 'restano'} senza importo: ${ignored.length === 1 ? 'toglilo' : 'toglili'}.`);
      confirm.disabled = leftover !== 0 || parts.length === 0 || ignored.length > 0;
    };
    const chips = el('div', 'chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Mesi pagati da questo bonifico');
    for (const m of data.months) {
      const open = m.due - m.paid > 0;
      const chip = el(
        'button',
        'chip-toggle',
        open ? monthName(m.month) : `${monthName(m.month)} · già pagato`,
      );
      chip.type = 'button';
      chip.disabled = !open;
      chip.setAttribute('aria-pressed', String(chosen.has(m.month)));
      chip.addEventListener('click', () => {
        if (chosen.has(m.month)) chosen.delete(m.month);
        else chosen.add(m.month);
        chip.setAttribute('aria-pressed', String(chosen.has(m.month)));
        update();
      });
      chips.append(chip);
    }
    const parts: HTMLElement[] = [title, about];
    if (proposal.tenants.length > 1) {
      const select = el('select', 'field-input');
      select.setAttribute('aria-label', 'Inquilino');
      for (const t of proposal.tenants) {
        const option = el('option', '', t.name);
        option.value = t.id;
        select.append(option);
      }
      select.value = tenantId;
      select.addEventListener('change', () => {
        tenantId = select.value;
        void draw();
      });
      parts.push(select);
    }
    const remember = el('input');
    remember.type = 'checkbox';
    remember.checked = rememberPayer;
    remember.addEventListener('change', () => {
      rememberPayer = remember.checked;
    });
    remember.id = 'ricorda-pagante';
    const rememberLabel = el(
      'label',
      '',
      `Ricorda questo pagante per ${tenantName}: i prossimi bonifici uguali si registrano da soli, con Annulla.`,
    );
    rememberLabel.htmlFor = remember.id;
    const rememberRow = el('div', 'check-row');
    rememberRow.append(remember, rememberLabel);
    confirm.addEventListener('click', () => {
      confirm.disabled = true;
      problem.textContent = '';
      input
        .onConfirmMonths(row, {
          tenantId,
          chosen: [...chosen],
          rememberPayer: proposal.newPayer && remember.checked,
        })
        .then(
          (result) => {
            if (result.status === 'done') {
              const warning =
                result.warnings === undefined || result.warnings.length === 0
                  ? ''
                  : ` Controlla ${result.warnings.map((w) => monthName(w.month)).join(', ')}: ${
                      result.warnings.some((w) => w.code === 'month-already-paid')
                        ? 'risulta già pagato'
                        : "l'inquilino non era presente"
                    }.`;
              input.toast(sentence(`Bonifico registrato per ${tenantName}`) + warning);
              input.onDone();
            } else {
              problem.textContent = refusal(result.reason);
              // A month paid since the panel was drawn: the months are read again.
              if (result.reason === 'leftover') void draw();
              else {
                confirm.disabled = false;
                confirm.focus();
              }
            }
          },
          () => {
            confirm.disabled = false;
            confirm.focus();
            problem.textContent = 'Non è stato possibile confermare. Riprova tra poco.';
          },
        );
    });
    parts.push(summary, note, chips);
    if (proposal.newPayer) parts.push(rememberRow);
    const cancel = el('button', 'btn btn-secondary', 'Annulla');
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    const buttons = el('div', 'review-actions');
    buttons.append(cancel, confirm);
    parts.push(problem, buttons);
    effect.replaceChildren(...parts);
    update();
    const select = effect.querySelector('select');
    if (hadSelect && select !== null) select.focus();
    else title.focus();
  };
  await draw();
}
