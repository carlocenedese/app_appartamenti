/**
 * «Da rivedere · Movimenti» (Figma 04): the movements Robin did not take by itself, one row each
 * with Robin's proposal and one action («Scegli i mesi», «Abbina»), a selection for «Escludi con
 * motivo», and under the table the effect of the confirmation of the transfer chosen: the months
 * it pays (R4) and the payer remembered. A transfer between two accounts of the group is confirmed
 * with its purpose in the same place (plan 47), and an outgoing is classified there (plan 48) or
 * registered as paid to a tenant (plan 54). The
 * view formats; movements-data.ts reads and writes.
 */
import { TRANSFER_LEG_DAYS, formatEuro } from '@bollette/core';
import type {
  Cents,
  ExcludeReason,
  IncomeProposal,
  MatchProposal,
  OutgoingKind,
  OutgoingProposal,
  RentMonth,
  TransferProposal,
  TransferPurpose,
  YearMonth,
} from '@bollette/core';
import type {
  ConfirmResult,
  MissingDocument,
  MovementRow,
  TenantPaymentChoice,
  TenantPaymentKind,
} from './movements-data';
import { settlementMessage } from './movements-data';
import { amountField, fieldOf, textInput } from './payables';
import type { ExcludedMovement } from './movements-data';
import type { SignKind } from './signs';
import { told } from './toast';
import type { Toast } from './toast';
import { infoTip, withInfo } from './info-tip';
import { day, el, monthName, robinBox } from './view-util';

export interface MovementsInput {
  rows: readonly MovementRow[];
  /** Plan 80: the outgoings without their document (`missingDocument`), a notice with no action. */
  missing?: readonly MissingDocument[];
  /** R515 (review N2): the fee rows of bills of a closed period, held: a notice with no action. */
  held?: readonly MissingDocument[];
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
  /** «Non è questa bolletta» (#39): the proposed bill is set aside; `text` is the toast or the reason. */
  onRejectBill: (
    row: MovementRow,
  ) => Promise<{ ok: boolean; text: string; undo?: readonly string[] }>;
  /** A transfer between two accounts, with the purpose the person chose (plan 47). */
  onConfirmTransfer: (
    row: MovementRow,
    input: {
      purpose: TransferPurpose;
      otherLegId?: string;
      rememberPair: boolean;
      asNew?: true;
    },
  ) => Promise<ConfirmResult>;
  /** An outgoing classified: what it is and of which apartment (plan 48). */
  onConfirmExpense: (
    row: MovementRow,
    input: { kind: OutgoingKind; apartmentId: string; rememberRule: boolean; f24: boolean },
  ) => Promise<ConfirmResult>;
  /** An outgoing paid to a tenant (plan 54). */
  onConfirmTenant: (row: MovementRow, input: TenantPaymentChoice) => Promise<ConfirmResult>;
  /** `wrote` gets the operations written, for «Annulla» in the message (R518). */
  onExclude: (ids: readonly string[], reason: ExcludeReason, wrote?: string[]) => Promise<string[]>;
  toast: Toast;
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
  undone: 'un collegamento di questo bonifico è stato annullato',
};
const MATCH_REASONS: Record<MatchProposal['reason'], string> = {
  'no-supplier': 'il fornitore non è nella causale',
  'amount-differs': 'importo diverso',
  classified: 'il movimento era già classificato',
  'has-dependents': 'il movimento è già collegato ad altri dati',
  undone: 'un collegamento automatico di questo movimento è stato annullato',
};
const TRANSFER_REASONS: Record<TransferProposal['reason'], string> = {
  'late-leg': 'può essere l’altro movimento di un giroconto già registrato',
  'new-pair': 'nessuno scopo ricordato tra questi due conti in questo verso',
  'several-legs': 'più movimenti possono formare questo giroconto',
  'purpose-conflict': 'tra questi conti ci sono giroconti con scopi diversi',
  undone: 'un collegamento automatico di questo movimento è stato annullato',
};
/** The purposes of a transfer, in the order of the choice, each with what it does to the balance. */
const PURPOSES: Record<TransferPurpose, [label: string, effect: string]> = {
  saldo: [
    'Restituzione tra conti',
    'Conta in «Saldo tra conti» come restituzione dal primo conto al secondo.',
  ],
  mutuo: ['Mutuo', 'Non tocca il saldo tra conti.'],
  altro: ['Altro', 'Non tocca il saldo tra conti.'],
};
/** What is in sight, and the reason in the tip of the state (R543). */
const OUTGOING_REASONS: Record<OutgoingProposal['reason'], [shown: string, reason: string]> = {
  'new-counterparty': ['Uscita', 'nessuna regola ricordata per questa controparte su questo conto'],
  'no-counterparty': ['Uscita', 'senza controparte'],
  'rule-conflict': ['Uscita', 'regole diverse ricordate per questa controparte'],
  undone: ['Uscita', 'un collegamento automatico è stato annullato'],
  f24: ['F24', 'sempre da confermare'],
};
/** The kinds of an outgoing, in the order of the choice. */
export const OUTGOING_KINDS: Record<OutgoingKind, string> = {
  utenze: 'Utenze',
  tasse: 'Tasse',
  condominio: 'Condominio',
  mutuo: 'Mutuo',
  altro: 'Altro',
};
/** What an outgoing to a tenant is, in the order of the choice, each with what it does. */
const TENANT_KINDS: Record<TenantPaymentKind, [label: string, effect: string]> = {
  caparra: [
    'Caparra restituita',
    'Se il versamento della caparra è registrato, Robin la conta restituita per l’importo del movimento e non ne ricalcola più il prospetto. Se il conguaglio del periodo di uscita è chiuso, Robin segna da solo la parte che la caparra copre.',
  ],
  conguaglio: [
    'Conguaglio restituito',
    'Conta nel conguaglio del periodo che comprende il mese scelto. Se quel periodo è già chiuso, il saldo va segnato anche in «Conguaglio».',
  ],
  insieme: [
    'Caparra e conguaglio insieme',
    'Sono due pagamenti, la caparra restituita e il conguaglio restituito, per gli importi scritti qui. Il conguaglio conta nel periodo che comprende il mese scelto. Robin segna da solo la parte che la caparra copre del conguaglio di uscita, se chiuso.',
  ],
  rimborso: [
    'Rimborso di affitto pagato in più',
    'Riduce il credito dell’inquilino in quel mese, per l’importo del movimento.',
  ],
  altro: [
    'Altro',
    'Resta tra i pagamenti dell’inquilino: non tocca affitto, conguaglio né caparra.',
  ],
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
  'tenant-not-allowed': 'Questo inquilino non è ammesso per questo movimento: ricarica la pagina.',
  'split-mismatch': 'Caparra e conguaglio devono fare insieme l’importo del movimento.',
  'refund-over-credit':
    'Il rimborso supera il credito di quel mese, che nel frattempo è cambiato. Chiudi e riapri la riga.',
  'no-rent-credit':
    'In quel mese l’inquilino non ha più un credito di affitto: ricarica la pagina.',
  'unknown-apartment': 'Questo appartamento non è più nel gruppo: scegline un altro.',
  'rule-conflict-dates':
    'Per questa controparte c’è già una regola che comincia da questo giorno o dopo: conferma senza «Ricorda questa controparte».',
  'leg-not-allowed':
    'Quel movimento non può più essere l’altra parte di questo giroconto: ricarica la pagina.',
  'transaction-used': 'Il movimento è già usato altrove: ricarica la pagina.',
  'class-has-dependents':
    'Il movimento è collegato a una tassa, a una scadenza pagata o a un recupero: prima va tolto quel collegamento.',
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

/** The state of a row as the button of its reasons, shown on hover and on focus (R543). */
function statusWhy(
  label: string,
  id: string,
  reasons: readonly string[],
  kind: Exclude<SignKind, 'dash'> = 'todo',
): HTMLElement {
  return infoTip(label, id, reasons, 'below', status(label, kind));
}

/** A list of movements to read with what it means; nothing to do here. */
function noticeOf(label: string, text: string, items: readonly MissingDocument[]): HTMLElement[] {
  if (items.length === 0) return [];
  const box = el('section', 'missing-note');
  box.setAttribute('aria-label', label);
  const list = el('ul', 'missing-documents');
  for (const m of items) {
    list.append(
      el(
        'li',
        '',
        `${day(m.date)} · ${m.apartmentName} · ${formatEuro(m.amount)} · ${m.description}`,
      ),
    );
  }
  box.append(el('p', '', text), list);
  return [box];
}

/** «Documento mancante» (R-G19): what the core lists, only to read; nothing to do here. */
function missingNotice(missing: readonly MissingDocument[]): HTMLElement[] {
  return noticeOf(
    'Documento mancante',
    missing.length === 1
      ? 'Un’uscita classificata «Utenze» o «Condominio» non ha ancora la sua bolletta o rata: non conta nel conguaglio finché il documento non arriva ed è abbinato.'
      : `${String(missing.length)} uscite classificate «Utenze» o «Condominio» non hanno ancora la loro bolletta o rata: non contano nel conguaglio finché il documento non arriva ed è abbinato.`,
    missing,
  );
}

export function renderMovements(outlet: HTMLElement, input: MovementsInput): void {
  const { rows } = input;
  const notice = [
    ...missingNotice(input.missing ?? []),
    ...noticeOf(
      'Commissioni di periodi chiusi',
      'Commissione di una bolletta di un periodo chiuso: non contata.',
      input.held ?? [],
    ),
  ];
  const selected = new Set<string>();
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');

  if (rows.length === 0) {
    // Nothing to do: Robin sleeps, as in «Documenti» (R573).
    outlet.replaceChildren(
      ...notice,
      robinBox('sleep', el('p', 'muted', 'Nessun movimento da rivedere qui.')),
    );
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
    const wrote: string[] = [];
    input.onExclude(ids, reason.value as ExcludeReason, wrote).then(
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
        told(
          input.toast,
          [
            done === 1 ? 'Movimento escluso.' : `${String(done)} movimenti esclusi.`,
            ...failed,
          ].join(' '),
          wrote,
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

  const table = el('table', 'table movements-table');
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
    const whyId = `perche-${row.transactionId}`;
    if (p.kind === 'income') {
      const who = p.noGuess ? '' : p.tenants.map((t) => t.name).join(' o ');
      // Past two names the row says to choose; the names are in the tip (R543).
      const many = !p.noGuess && p.tenants.length > 2;
      proposal.append(
        statusWhy('Da confermare', whyId, [...(many ? [who] : []), INCOME_REASONS[p.reason]]),
        el('span', 'list-detail', who === '' || many ? 'Inquilino da scegliere' : who),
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
          // (The panel of «Classifica» on this row is another: it gives way.)
          const months = effect.querySelector('#spesa-tipo') === null;
          if (tr.classList.contains('current') && shown !== null && !failed && months) {
            shown.focus();
            return;
          }
          problem.textContent = '';
          void openMonths(row, effect, input, tr, choose);
        });
        action.append(choose);
      }
      const { refund } = p;
      if (refund !== undefined) {
        // A new IBAN may as well be a supplier giving money back (R-G19): both ways are offered.
        const classify = el('button', 'btn btn-small btn-secondary', 'Classifica');
        classify.type = 'button';
        classify.setAttribute(
          'aria-label',
          `Classifica il movimento del ${day(row.date)} di ${formatEuro(row.amount)}`,
        );
        classify.addEventListener('click', () => {
          const shown = effect.querySelector<HTMLElement>('h2');
          if (
            tr.classList.contains('current') &&
            shown !== null &&
            effect.querySelector('#spesa-tipo') !== null
          ) {
            shown.focus();
            return;
          }
          problem.textContent = '';
          openExpense({ ...row, proposal: refund }, effect, input, tr, classify);
        });
        action.append(classify);
      }
    } else if (p.kind === 'match') {
      const diff = -row.amount - p.expected;
      proposal.append(
        // Other than expected: the same shape as in «Bollette» (signs.ts).
        p.reason === 'amount-differs' || (p.reason === 'undone' && diff !== 0)
          ? statusWhy('Importo diverso', whyId, [MATCH_REASONS[p.reason]], 'partial')
          : statusWhy('Da confermare', whyId, [MATCH_REASONS[p.reason]]),
        // What matching does stays in sight, as the warnings of the moment of acting (R542).
        el(
          'span',
          'list-detail',
          `${p.what} · ${formatEuro(p.expected)}${diff === 0 ? '' : ` (${diff > 0 ? '+' : '-'} ${formatEuro(Math.abs(diff) as Cents)})`}${p.replacesClass === true ? '; abbinando, la classificazione data a mano viene tolta' : ''}`,
        ),
      );
      // An instalment of another amount is never confirmed (the core refuses): no action.
      const canMatch = !(p.itemType === 'instalment' && diff !== 0);
      const match = el('button', 'btn btn-small btn-secondary', 'Abbina');
      match.type = 'button';
      match.setAttribute('aria-label', `Abbina a ${p.what}`);
      match.addEventListener('click', () => {
        match.disabled = true;
        problem.textContent = '';
        input.onConfirmBill(row).then(
          (result) => {
            if (result.status === 'done') {
              told(input.toast, `Abbinato a ${p.what}. Si annulla da Cronologia.`, result.undo);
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
      // «Non è questa bolletta» (#39): on every proposal, also when «Abbina» is not offered.
      const reject = el('button', 'btn btn-small btn-secondary', 'Non è questa bolletta');
      reject.type = 'button';
      reject.setAttribute('aria-label', `Non è questa bolletta: ${p.what}`);
      reject.addEventListener('click', () => {
        reject.disabled = true;
        problem.textContent = '';
        input.onRejectBill(row).then(
          (result) => {
            if (result.ok) {
              told(input.toast, result.text, result.undo);
              input.onDone();
            } else {
              reject.disabled = false;
              reject.focus();
              problem.textContent = result.text;
            }
          },
          () => {
            reject.disabled = false;
            reject.focus();
            problem.textContent = 'Non è stato possibile salvare. Riprova tra poco.';
          },
        );
      });
      action.append(reject);
    } else if (p.kind === 'transfer') {
      proposal.append(
        statusWhy('Da confermare', whyId, [TRANSFER_REASONS[p.reason]]),
        el('span', 'list-detail', `Giroconto da ${p.from} a ${p.to}`),
      );
      // A short word, as «Abbina»: the row says it is a transfer, the full name is for a screen reader.
      const confirm = el('button', 'btn btn-small btn-secondary', 'Conferma');
      confirm.type = 'button';
      confirm.setAttribute(
        'aria-label',
        `Conferma il giroconto del ${day(row.date)} di ${formatEuro(row.amount)}`,
      );
      confirm.addEventListener('click', () => {
        // Open already on this transfer: what was chosen stays.
        const shown = effect.querySelector<HTMLElement>('h2');
        if (tr.classList.contains('current') && shown !== null) {
          shown.focus();
          return;
        }
        problem.textContent = '';
        openTransfer(row, effect, input, tr, confirm);
      });
      action.append(confirm);
    } else if (p.kind === 'outgoing') {
      proposal.append(
        statusWhy('Da classificare', whyId, [OUTGOING_REASONS[p.reason][1]]),
        el('span', 'list-detail', OUTGOING_REASONS[p.reason][0]),
      );
      const classify = el('button', 'btn btn-small btn-secondary', 'Classifica');
      classify.type = 'button';
      classify.setAttribute(
        'aria-label',
        `Classifica il movimento del ${day(row.date)} di ${formatEuro(row.amount)}`,
      );
      classify.addEventListener('click', () => {
        // Open already on this movement: what was chosen stays.
        const shown = effect.querySelector<HTMLElement>('h2');
        if (tr.classList.contains('current') && shown !== null) {
          shown.focus();
          return;
        }
        problem.textContent = '';
        openExpense(row, effect, input, tr, classify);
      });
      action.append(classify);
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

  outlet.replaceChildren(...notice, bar, problem, wrap, effect);
}

/**
 * The panel right under the row of the movement of `tr` (in a row of its own, hidden while empty): its title, the movement it is about (named
 * here and marked on its row), where a refusal is said, and how it closes (Esc too), giving the
 * keyboard back to what opened it. One panel at a time: the mark of another row goes.
 */
function openEffect(
  effect: HTMLElement,
  tr: HTMLElement,
  opener: HTMLElement,
  heading: string,
  what: string,
): { title: HTMLElement; about: HTMLElement; problem: HTMLElement; close: () => void } {
  const title = el('h2', '', heading);
  title.tabIndex = -1;
  const about = el('p', 'muted', what);
  const unmark = (line: Element): void => {
    line.classList.remove('current');
    line.removeAttribute('aria-current');
  };
  for (const other of tr.parentElement?.querySelectorAll('tr.current') ?? []) unmark(other);
  tr.classList.add('current');
  tr.setAttribute('aria-current', 'true');
  // Under its row: a panel under the whole table was far from the movement it is about.
  let holder = effect.closest('tr');
  if (holder === null) {
    holder = el('tr', 'effect-row');
    const cell = el('td');
    cell.colSpan = tr.children.length;
    cell.append(effect);
    holder.append(cell);
  }
  if (tr.nextElementSibling !== holder) tr.after(holder);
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
  return { title, about, problem, close };
}

/** A required choice of a panel: its label with «*», tied to its list. */
function select(
  id: string,
  label: string,
  options: readonly (readonly [string, string])[],
  value: string,
): { wrap: HTMLElement; node: HTMLSelectElement } {
  const node = el('select', 'field-input');
  node.id = id;
  node.setAttribute('aria-required', 'true');
  for (const [key, text] of options) {
    const option = el('option', '', text);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  const name = el('label', 'field-label', `${label} *`);
  name.htmlFor = id;
  const wrap = el('div', 'field');
  wrap.append(name, node);
  return { wrap, node };
}

/** A box to tick with its words, in one row. */
function checkRow(
  id: string,
  words: string,
  checked: boolean,
): { row: HTMLElement; node: HTMLInputElement } {
  const node = el('input');
  node.type = 'checkbox';
  node.id = id;
  node.checked = checked;
  const label = el('label', '', words);
  label.htmlFor = id;
  const row = el('div', 'check-row');
  row.append(node, label);
  return { row, node };
}

/** The day, amount and account of a movement, in one short line (R590, R592). */
const movementLine = (row: MovementRow): string =>
  `${day(row.date)} · ${formatEuro(row.amount)} · conto di ${row.apartmentName || 'un appartamento non più nel gruppo'}`;

/** Adds `id` to what describes `node`, after what is already there. */
function describedBy(node: HTMLElement, id: string): void {
  const before = node.getAttribute('aria-describedby');
  node.setAttribute('aria-describedby', before === null ? id : `${before} ${id}`);
}

/** The «i» of a field beside its label (R543, R592): what it means, out of sight. */
function fieldInfo(
  field: { wrap: HTMLElement; node: HTMLElement },
  name: string,
  id: string,
  paragraphs: readonly string[],
): void {
  const label = field.wrap.querySelector('label');
  if (label === null) return;
  const head = el('div', 'title-info');
  label.replaceWith(head);
  head.append(label, infoTip(`Informazioni su ${name}`, id, paragraphs));
  describedBy(field.node, id);
}

/** The «i» of a box to tick, after its short words (R590, R592). */
function boxInfo(
  box: { row: HTMLElement; node: HTMLElement },
  name: string,
  id: string,
  paragraphs: readonly string[],
): void {
  box.row.append(infoTip(`Informazioni su ${name}`, id, paragraphs));
  describedBy(box.node, id);
}

/** Each choice with what it does, for an «i»: «Label»: what it does. */
const meanings = (choices: readonly (readonly [label: string, effect: string])[]): string[] =>
  choices.map(
    ([label, effect]) => `«${label}»: ${effect.charAt(0).toLowerCase()}${effect.slice(1)}`,
  );

/**
 * An outgoing classified (plan 48): what it is, of which apartment, whether it is an F24, the
 * counterparty remembered. It only says what the expense is: no cost in the settlement, no payment.
 */
function openExpense(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): void {
  if (row.proposal.kind !== 'outgoing') return;
  const p = row.proposal;
  const { title, about, problem, close } = openEffect(
    effect,
    tr,
    opener,
    'Classifica il movimento',
    movementLine(row),
  );
  // A refund coming in (R-G19): no F24, and the balance the other way round.
  const incoming = row.amount > 0;
  // Explanations behind an «i», data first (R590, user1).
  const heading = withInfo(title, 'spesa-info', [
    incoming
      ? 'Dice di che cosa è l’entrata e di quale appartamento, per esempio un rimborso di un fornitore. Non crea costi nel conguaglio e non registra pagamenti degli inquilini: se è un affitto, usa «Scegli i mesi».'
      : 'Dice di che cosa è la spesa e di quale appartamento. Non crea costi nel conguaglio e non registra pagamenti agli inquilini. Se è l’addebito di una bolletta o di una rata che Robin non ha ancora, puoi aspettare il documento: classificato qui, quando il documento arriva Robin propone di abbinarlo al posto della classificazione.',
  ]);
  // No kind is Robin's to choose: the one the core suggests only comes first.
  const kinds = (Object.keys(OUTGOING_KINDS) as OutgoingKind[]).sort(
    (a, b) => Number(b === p.suggested) - Number(a === p.suggested),
  );
  const kind = select(
    'spesa-tipo',
    'Tipo',
    [['', 'Scegli il tipo'], ...kinds.map((k) => [k, OUTGOING_KINDS[k]] as const)],
    '',
  );
  // Said by the bank profile, or by hand where the profile has no words for it. It comes
  // first: it takes the kind away, and the reason is said under it.
  const f24 = checkRow('spesa-f24', 'È un F24', p.f24);
  boxInfo(f24, 'È un F24', 'spesa-f24-aiuto', [
    'Un F24 è sempre «Tasse» e si conferma ogni volta: non si ricorda. Se paga l’IMU, confermalo per l’appartamento del conto: poi, se l’IMU dell’anno è inserita, lo assegni alla sua rata in «Scadenze e pagamenti».',
  ]);
  const taxBox = el('div', 'field');
  taxBox.append(f24.row);
  // The one of the account, when it is still in the group; else the person says which.
  const inGroup = p.apartments.some((a) => a.id === row.apartmentId);
  const flat = select(
    'spesa-appartamento',
    'Appartamento',
    [
      ...(inGroup ? [] : [['', 'Scegli l’appartamento'] as const]),
      ...p.apartments.map((a) => [a.id, a.name] as const),
    ],
    inGroup ? row.apartmentId : '',
  );
  const does = el('p', 'field-help');
  does.id = 'spesa-appartamento-effetto';
  does.setAttribute('aria-live', 'polite');
  flat.node.setAttribute('aria-describedby', does.id);
  flat.wrap.append(does);
  const remember = p.canRemember
    ? checkRow(
        'spesa-ricorda',
        'Ricorda questa controparte',
        // On for money coming in too (R517, user1: answer 14), and it can be unticked.
        true,
      )
    : undefined;
  remember?.row.append(
    infoTip('Informazioni su Ricorda questa controparte', 'spesa-ricorda-aiuto', [
      `Le altre ${incoming ? 'entrate' : 'uscite'} uguali su questo conto (quelle già in elenco, alla prossima apertura di Robin, e le prossime) si classificano da sole così, tranne quelle di cui è stata annullata una classificazione automatica. Annullando da Cronologia questa classificazione, tornano da classificare anche quelle.${
        // A rule may already be there (one cancelled, or several in conflict): a different one
        // is closed by the new one, which then starts on this movement.
        p.reason === 'rule-conflict' || p.reason === 'undone'
          ? ' Se prima era ricordata una regola diversa, finisce il giorno prima di questo movimento e la nuova vale da lì in poi.'
          : ''
      }`,
    ]),
  );
  remember?.node.setAttribute('aria-describedby', 'spesa-ricorda-aiuto');
  const confirm = el('button', 'btn btn-primary', 'Classifica il movimento');
  confirm.type = 'button';
  const parts: HTMLElement[] = [
    heading,
    about,
    ...(incoming ? [] : [taxBox]),
    kind.wrap,
    flat.wrap,
  ];
  const toTenant = el('button', 'btn btn-small btn-secondary', 'È un pagamento a un inquilino');
  toTenant.type = 'button';
  toTenant.addEventListener('click', () => openTenantPayment(row, effect, input, tr, opener));
  if (p.tenants.length > 0) {
    const way = el('div');
    way.append(toTenant);
    parts.splice(2, 0, way);
  }
  if (p.toTenant) {
    // Only part of these are told (a payer known by its IBAN): the intro says it for the rest.
    const warning = el(
      'p',
      'giro-warning',
      `Attenzione: la controparte è un conto da cui paga un inquilino. Se è una restituzione di caparra o di conguaglio, non classificarla qui: ${
        p.tenants.length > 0
          ? 'usa «È un pagamento a un inquilino». Ci trovi solo gli inquilini dell’appartamento di questo conto.'
          : 'Robin non la registra da questo conto.'
      }`,
    );
    warning.id = 'spesa-avviso';
    warning.setAttribute('role', 'note');
    confirm.setAttribute('aria-describedby', warning.id);
    parts.push(warning);
  }
  if (remember !== undefined) parts.push(remember.row);

  // What the person chose before saying «F24», given back when they take it away.
  let chosen = '';
  // A confirmation on its way is not sent again, nor changed.
  let busy = false;
  const update = (): void => {
    const tax = f24.node.checked;
    // An F24 is always «Tasse» (the core refuses any other) and never leaves a rule.
    if (tax) kind.node.value = 'tasse';
    kind.node.disabled = busy || tax;
    f24.node.disabled = flat.node.disabled = toTenant.disabled = busy;
    if (remember !== undefined) {
      remember.row.hidden = tax;
      remember.node.disabled = busy;
    }
    const name = p.apartments.find((a) => a.id === flat.node.value)?.name ?? '';
    const own = flat.node.value === row.apartmentId;
    // Who is owed: the apartment of the account, when the group still has it.
    const owed =
      row.apartmentName === ''
        ? ''
        : incoming
          ? `: ${row.apartmentName} deve questo importo a ${name}`
          : `: ${name} deve questo importo a ${row.apartmentName}`;
    does.textContent =
      flat.node.value === ''
        ? ''
        : tax
          ? own
            ? 'Resta sul conto che l’ha pagato, tra le voci ancora da chiarire di «Saldo tra conti». Se paga l’IMU di più appartamenti andrà diviso tra loro dalla rata dell’IMU: Robin non lo fa ancora.'
            : `Conta per intero in «Saldo tra conti»${owed}. Poi non si potrà più assegnare a una rata dell’IMU.`
          : own
            ? ''
            : `Entra in «Saldo tra conti»${owed}.`;
    confirm.disabled = busy || kind.node.value === '' || flat.node.value === '';
  };
  kind.node.addEventListener('change', () => {
    chosen = kind.node.value;
    update();
  });
  f24.node.addEventListener('change', () => {
    if (!f24.node.checked) kind.node.value = chosen;
    update();
  });
  flat.node.addEventListener('change', update);
  confirm.addEventListener('click', () => {
    const tax = f24.node.checked;
    const choice = {
      kind: kind.node.value as OutgoingKind,
      apartmentId: flat.node.value,
      rememberRule: remember !== undefined && !tax && remember.node.checked,
      f24: tax,
    };
    busy = true;
    update();
    problem.textContent = '';
    const again = (text: string): void => {
      busy = false;
      update();
      confirm.focus();
      problem.textContent = text;
    };
    input.onConfirmExpense(row, choice).then(
      (result) => {
        if (result.status === 'done') {
          told(
            input.toast,
            result.remembered === true
              ? 'Movimento classificato e controparte ricordata. Si annulla da Cronologia.'
              : 'Movimento classificato. Si annulla da Cronologia.',
            result.undo,
          );
          input.onDone();
        } else again(refusal(result.reason));
      },
      () => again('Non è stato possibile confermare. Riprova tra poco.'),
    );
  });
  const cancel = el('button', 'btn btn-secondary', 'Annulla');
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  parts.push(el('p', 'field-help', '* Campo obbligatorio'), problem, buttons);
  effect.replaceChildren(...parts);
  update();
  title.focus();
}

/** An outgoing paid to a tenant (plan 54): to whom, what it is, the month where it counts. */
function openTenantPayment(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): void {
  if (row.proposal.kind !== 'outgoing') return;
  const p = row.proposal;
  const { title, about, problem, close } = openEffect(
    effect,
    tr,
    opener,
    'Pagamento a un inquilino',
    movementLine(row),
  );
  // Data in sight, explanations behind an «i» (R592, user1).
  const heading = withInfo(title, 'pagamento-info', [
    'Registra tutto il movimento come pagamento a un inquilino di questo appartamento. Non si ricorda: si conferma ogni volta. Va nel registro delle modifiche: si annulla da Cronologia.',
  ]);
  const back = el('button', 'btn btn-small btn-secondary', 'È una spesa');
  back.type = 'button';
  back.addEventListener('click', () => openExpense(row, effect, input, tr, opener));
  const way = el('div');
  way.append(back);
  // Nobody and nothing is chosen for the person, even when there is one tenant only.
  const who = select(
    'pagamento-inquilino',
    'Inquilino',
    [['', 'Scegli l’inquilino'], ...p.tenants.map((t) => [t.id, t.name] as const)],
    '',
  );
  const kind = select('pagamento-tipo', 'Che cosa', [], '');
  fieldInfo(kind, 'Che cosa', 'pagamento-tipo-info', meanings(Object.values(TENANT_KINDS)));
  const month = select('pagamento-mese', 'Mese', [], '');
  const confirm = el('button', 'btn btn-primary', 'Registra il pagamento');
  confirm.type = 'button';
  let busy = false;
  const fill = (
    node: HTMLSelectElement,
    first: string,
    options: readonly (readonly [string, string])[],
  ): void => {
    const before = node.value;
    node.replaceChildren(
      ...[['', first] as const, ...options].map(([key, text]) => {
        const option = el('option', '', text);
        option.value = key;
        return option;
      }),
    );
    // What was chosen stays while it is still a choice.
    node.value = options.some(([key]) => key === before) ? before : '';
  };
  const settles = (k: TenantPaymentKind | ''): boolean => k === 'conguaglio' || k === 'insieme';
  const deposit = amountField('pagamento-caparra', true, undefined, {
    label: 'Caparra restituita',
  });
  const settlement = amountField('pagamento-conguaglio', true, undefined, {
    label: 'Conguaglio restituito',
    help: `In euro. Con la caparra deve fare ${formatEuro(Math.abs(row.amount) as Cents)}.`,
  });
  let over = false;
  const warning = el('p', 'giro-warning');
  warning.setAttribute('role', 'status');
  const why = textInput('', () => {
    if (why.value.trim() !== '') note.say('');
  });
  const note = fieldOf('pagamento-nota', 'Nota', why, {
    required: true,
    help: 'Perché il rimborso supera il credito.',
  });
  const tenant = () => p.tenants.find((t) => t.id === who.node.value);
  const chosen = (): TenantPaymentKind | '' => kind.node.value as TenantPaymentKind | '';
  const update = (): void => {
    const credits = tenant()?.credits ?? [];
    const present = tenant()?.months ?? [];
    fill(
      kind.node,
      'Scegli che cosa',
      (Object.keys(TENANT_KINDS) as TenantPaymentKind[])
        // A refund of rent is the one of an open credit: without any the core refuses it. A
        // settlement needs a month of presence, or the payment would count nowhere.
        .filter((k) => k !== 'rimborso' || credits.length > 0)
        .filter((k) => !settles(k) || who.node.value === '' || present.length > 0)
        .map((k) => [k, TENANT_KINDS[k][0]] as const),
    );
    const now = chosen();
    const asked = settles(now) || now === 'rimborso';
    fill(
      month.node,
      'Scegli il mese',
      now === 'rimborso'
        ? credits.map((c) => [c.month, `${monthName(c.month)} · ${formatEuro(c.amount)}`] as const)
        : present.map((m) => [m, monthName(m)] as const),
    );
    month.wrap.hidden = !asked;
    for (const f of [deposit, settlement]) f.wrap.hidden = now !== 'insieme';
    const credit =
      now === 'rimborso' ? credits.find((c) => c.month === month.node.value)?.amount : undefined;
    over = credit !== undefined && Math.abs(row.amount) > credit;
    warning.textContent =
      over && credit !== undefined
        ? `Attenzione: il movimento supera il credito di ${formatEuro(credit)}. La differenza toglie soldi all’affitto: quel mese, o un altro che quel di più coprirebbe, può risultare non pagato. Per confermare scrivi una nota.`
        : '';
    warning.hidden = !over;
    note.wrap.hidden = !over;
    for (const node of [who.node, kind.node, month.node, back, why]) node.disabled = busy;
    for (const f of [deposit, settlement]) {
      const field = f.wrap.querySelector('input');
      if (field !== null) field.disabled = busy;
    }
    confirm.disabled =
      busy || who.node.value === '' || now === '' || (asked && month.node.value === '');
  };
  // The month means another thing with another tenant or kind: chosen again.
  for (const node of [who.node, kind.node]) {
    node.addEventListener('change', () => {
      month.node.value = '';
      update();
    });
  }
  month.node.addEventListener('change', update);
  confirm.addEventListener('click', () => {
    const now = chosen();
    if (now === '') return;
    let split: TenantPaymentChoice['split'];
    if (now === 'insieme') {
      const caparra = deposit.read();
      const conguaglio = settlement.read();
      if (caparra == null || conguaglio == null) return;
      if (caparra + conguaglio !== Math.abs(row.amount)) {
        problem.textContent = `Caparra e conguaglio devono fare insieme ${formatEuro(Math.abs(row.amount) as Cents)}.`;
        deposit.wrap.querySelector('input')?.focus();
        return;
      }
      split = { caparra, conguaglio };
    }
    const text = why.value.trim();
    if (over && !note.say(text === '' ? 'Scrivi una nota.' : '')) return;
    const choice: TenantPaymentChoice = {
      tenantId: who.node.value,
      kind: now,
      ...(split === undefined ? {} : { split }),
      ...(over ? { note: text } : {}),
      ...(settles(now) || now === 'rimborso' ? { month: month.node.value as YearMonth } : {}),
    };
    busy = true;
    update();
    problem.textContent = '';
    const again = (text: string): void => {
      busy = false;
      update();
      confirm.focus();
      problem.textContent = text;
    };
    input.onConfirmTenant(row, choice).then(
      (result) => {
        if (result.status === 'done') {
          told(
            input.toast,
            result.settlement === undefined
              ? 'Pagamento all’inquilino registrato. Si annulla da Cronologia.'
              : `Pagamento all’inquilino registrato. ${settlementMessage(result.settlement)} Si annulla da Cronologia.`,
            result.undo,
          );
          input.onDone();
        } else again(refusal(result.reason));
      },
      () => again('Non è stato possibile confermare. Riprova tra poco.'),
    );
  });
  const cancel = el('button', 'btn btn-secondary', 'Annulla');
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  effect.replaceChildren(
    heading,
    about,
    way,
    who.wrap,
    kind.wrap,
    deposit.wrap,
    settlement.wrap,
    month.wrap,
    warning,
    note.wrap,
    el('p', 'field-help', '* Campo obbligatorio'),
    problem,
    buttons,
  );
  update();
  title.focus();
}

/** A transfer between two accounts: its purpose, its other movement, the pair remembered. */
function openTransfer(
  row: MovementRow,
  effect: HTMLElement,
  input: MovementsInput,
  tr: HTMLElement,
  opener: HTMLElement,
): void {
  if (row.proposal.kind !== 'transfer') return;
  const p = row.proposal;
  const { title, about, problem, close } = openEffect(
    effect,
    tr,
    opener,
    'Conferma il giroconto',
    `${day(row.date)} · ${formatEuro(row.amount)} · da ${p.from} a ${p.to}`,
  );
  // The purpose is the person's to say: only the one the pair already has is there.
  const purpose = select(
    'giro-scopo',
    'Scopo',
    [
      ['', 'Scegli lo scopo'],
      ...(Object.keys(PURPOSES) as TransferPurpose[]).map((k) => [k, PURPOSES[k][0]] as const),
    ],
    p.purpose ?? '',
  );
  const does = el('p', 'field-help');
  does.id = 'giro-scopo-effetto';
  does.setAttribute('aria-live', 'polite');
  purpose.node.setAttribute('aria-describedby', does.id);
  purpose.wrap.append(does);
  // Only what touches the balance is said in sight; what each purpose does, behind the «i» (R592).
  fieldInfo(
    purpose,
    'Scopo',
    'giro-scopo-info',
    p.sameFlat
      ? ['Non tocca il saldo tra conti: i due conti sono dello stesso appartamento.']
      : meanings(Object.values(PURPOSES)),
  );

  const parts: HTMLElement[] = [title, about, purpose.wrap];
  // Several movements may be its other side: the person says which. No «none of these»: one that
  // names this account by its IBAN would be tied by the core at the next run anyway (R-G18).
  const leg =
    p.legs.length < 2
      ? undefined
      : select(
          'giro-gamba',
          'Movimento sull’altro conto',
          [
            ['', 'Scegli il movimento'],
            ...p.legs.map((l) => [l.id, `${day(l.date)} · ${l.description}`] as const),
          ],
          '',
        );
  // Come late: the same money as the transfer already there, or another one; the person says.
  const late =
    p.reason !== 'late-leg' || p.completes === undefined
      ? undefined
      : select(
          'giro-tardivo',
          'Questo movimento',
          [
            ['', 'Scegli'],
            ['completa', `È l’altro movimento del giroconto del ${day(p.completes.date)}`],
            ['nuovo', 'È un altro giroconto'],
          ],
          '',
        );
  if (late !== undefined) {
    fieldInfo(late, 'Questo movimento', 'giro-tardivo-aiuto', [
      'Tra questi due conti c’è un giroconto dello stesso importo a cui manca l’altro movimento. Se è quello, lo stesso denaro si conta una volta sola, con lo scopo scelto qui.',
    ]);
    parts.push(late.wrap);
  }
  const [only] = p.legs;
  if (leg !== undefined) {
    // The way out when none is the one: a movement used elsewhere is no longer proposed here.
    fieldInfo(leg, 'Movimento sull’altro conto', 'giro-gamba-aiuto', [
      'Se nessuno è l’altro movimento, sistema prima quei movimenti nelle loro righe: poi qui non saranno più proposti.',
    ]);
    parts.push(leg.wrap);
  } else if (late === undefined && p.completes === undefined && only === undefined) {
    // Only what is known: none was found; when the core ties one by itself is behind the «i».
    const missing = el('p', 'title-info');
    missing.append(
      el('span', 'list-detail', 'Robin non trova l’altro movimento negli estratti.'),
      infoTip('Informazioni sull’altro movimento', 'giro-altro-info', [
        `Se l’altro estratto lo riporta come giroconto da questo conto, con lo stesso importo e una data entro ${String(TRANSFER_LEG_DAYS)} giorni da questo movimento, si collega da solo.`,
      ]),
    );
    parts.push(missing);
  } else if (late === undefined) {
    parts.push(
      el(
        'p',
        'list-detail',
        p.completes !== undefined
          ? 'Completa un giroconto già registrato con l’altro movimento: il suo scopo diventa quello scelto qui.'
          : `Va insieme al movimento del ${day(only?.date ?? '')} sull’altro conto.`,
      ),
    );
  }
  const confirm = el('button', 'btn btn-primary', 'Conferma il giroconto');
  confirm.type = 'button';
  if (p.manual.length > 0) {
    // The core does not tie a repayment typed by hand to its movement: said, never decided here.
    const days = p.manual.map(day).join(', ');
    const [there, which] =
      p.manual.length === 1
        ? ['c’è già una restituzione registrata a mano', 'è']
        : [`ci sono già ${String(p.manual.length)} restituzioni registrate a mano`, 'una è'];
    const warning = el(
      'p',
      'giro-warning',
      `Attenzione: tra questi due conti ${there} dello stesso importo (${days}). Se ${which} questo stesso giroconto, annullala da Cronologia prima di confermarlo come restituzione, oppure confermalo come «Altro» senza «Ricorda questi due conti»: altrimenti conterebbe due volte.`,
    );
    warning.id = 'giro-avviso';
    warning.setAttribute('role', 'note');
    // Heard on the way to the button too, not only read.
    confirm.setAttribute('aria-describedby', warning.id);
    parts.push(warning);
  }
  const pair = checkRow('giro-ricorda', 'Ricorda questi due conti', true);
  boxInfo(pair, 'Ricorda questi due conti', 'giro-ricorda-aiuto', [
    'Finché in questo verso hanno un solo scopo, gli altri giroconti tra loro (quelli già in elenco, alla prossima apertura di Robin, e i prossimi) si registrano da soli con quello; se poi cambi lo scopo di uno di loro da Cronologia, i prossimi prendono quello nuovo.',
  ]);
  const { row: rememberRow, node: remember } = pair;

  // A confirmation on its way is not sent again, whatever is changed meanwhile.
  let busy = false;
  const update = (): void => {
    const chosen = purpose.node.value as TransferPurpose | '';
    does.textContent = chosen === 'saldo' && !p.sameFlat ? PURPOSES.saldo[1] : '';
    confirm.disabled = busy || chosen === '' || leg?.node.value === '' || late?.node.value === '';
    // What is on its way is what the panel shows.
    purpose.node.disabled = busy;
    if (leg !== undefined) leg.node.disabled = busy;
    if (late !== undefined) late.node.disabled = busy;
  };
  purpose.node.addEventListener('change', update);
  leg?.node.addEventListener('change', update);
  late?.node.addEventListener('change', update);
  confirm.addEventListener('click', () => {
    const otherLegId = leg?.node.value;
    busy = true;
    update();
    problem.textContent = '';
    const again = (text: string): void => {
      busy = false;
      update();
      confirm.focus();
      problem.textContent = text;
    };
    input
      .onConfirmTransfer(row, {
        purpose: purpose.node.value as TransferPurpose,
        ...(otherLegId === undefined ? {} : { otherLegId }),
        rememberPair: remember.checked,
        ...(late?.node.value === 'nuovo' ? { asNew: true as const } : {}),
      })
      .then(
        (result) => {
          if (result.status === 'done') {
            told(input.toast, 'Giroconto confermato. Si annulla da Cronologia.', result.undo);
            input.onDone();
          } else again(refusal(result.reason));
        },
        () => again('Non è stato possibile confermare. Riprova tra poco.'),
      );
  });
  const cancel = el('button', 'btn btn-secondary', 'Annulla');
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const buttons = el('div', 'review-actions');
  buttons.append(cancel, confirm);
  parts.push(rememberRow, el('p', 'field-help', '* Campo obbligatorio'), problem, buttons);
  effect.replaceChildren(...parts);
  update();
  title.focus();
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
  // A payer tied to no one: the person chooses the tenant first (R490).
  let tenantId = proposal.noGuess ? '' : (proposal.tenants[0]?.id ?? '');
  const { title, about, problem, close } = openEffect(
    effect,
    tr,
    opener,
    'Effetto della conferma',
    `Bonifico del ${day(row.date)} di ${formatEuro(row.amount)}.`,
  );
  effect.replaceChildren(title, about, el('p', 'muted', 'Carico i mesi…'));
  title.focus();

  // The choice of the person survives a redraw (another tenant, months read again).
  let rememberPayer = !proposal.noGuess;
  const tenantSelect = (): HTMLSelectElement => {
    const select = el('select', 'field-input');
    select.setAttribute('aria-label', 'Inquilino');
    if (tenantId === '') {
      const none = el('option', '', 'Scegli l’inquilino');
      none.value = '';
      select.append(none);
    }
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
    return select;
  };
  const draw = async (): Promise<void> => {
    // A redraw after a change of tenant keeps the focus on the tenant list.
    const hadSelect = document.activeElement?.closest('.effect select') != null;
    if (tenantId === '') {
      const back = el('button', 'btn btn-secondary', 'Annulla');
      back.type = 'button';
      back.addEventListener('click', close);
      const buttons = el('div', 'review-actions');
      buttons.append(back);
      // Short in sight, the reason behind its «i» (R592).
      const why = el('p', 'title-info');
      why.append(
        el('span', 'list-detail', 'Robin non sa chi ha pagato.'),
        infoTip('Informazioni sul pagante', 'pagante-da-scegliere', [
          'Né il nome né l’importo portano a un inquilino. Scegli chi è; se non è nella lista, aggiungilo prima nell’appartamento.',
        ]),
      );
      const select = tenantSelect();
      select.setAttribute('aria-describedby', 'pagante-da-scegliere');
      effect.replaceChildren(title, about, why, select, buttons);
      title.focus();
      return;
    }
    const data = await input.monthsFor(row, tenantId).catch(() => undefined);
    // Closed, or open on another transfer, while the months were read: this one is not shown.
    // The title sits in its «i» row after the first draw: inside the panel is what counts.
    if (!effect.contains(title)) return;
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
    const heading = withInfo(title, 'mesi-info', [
      'Robin propone i mesi scoperti, dal più vecchio. Puoi cambiarli prima di confermare.',
    ]);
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
    const parts: HTMLElement[] = [heading, about];
    if (proposal.tenants.length > 1 || proposal.noGuess) parts.push(tenantSelect());
    const payer = checkRow(
      'ricorda-pagante',
      `Ricorda questo pagante per ${tenantName}`,
      rememberPayer,
    );
    boxInfo(payer, 'Ricorda questo pagante', 'ricorda-pagante-aiuto', [
      'I prossimi bonifici uguali si registrano da soli, con Annulla.',
    ]);
    const { row: rememberRow, node: remember } = payer;
    remember.addEventListener('change', () => {
      rememberPayer = remember.checked;
    });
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
              told(
                input.toast,
                sentence(`Bonifico registrato per ${tenantName}`) + warning,
                result.undo,
              );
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
    parts.push(summary, chips);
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

/**
 * An excluded movement opened from Cerca (R518, answer 30, review I4): its day, amount, who or
 * what and the reason; «Riporta in Da rivedere» takes the exclusion back, as Cronologia does.
 */
export function excludedCard(
  view: ExcludedMovement,
  bringBack: ((operationId: string) => void) | undefined,
): HTMLElement {
  const card = el('section', 'card excluded-movement');
  card.setAttribute('aria-labelledby', 'movimento-escluso');
  const title = el('h2', '', 'Movimento escluso');
  title.id = 'movimento-escluso';
  card.append(
    title,
    el(
      'p',
      '',
      [
        day(view.date),
        ...(view.apartment === undefined ? [] : [view.apartment]),
        formatEuro(view.amount),
        view.title,
      ].join(' · '),
    ),
    el('p', 'muted', `Escluso: ${EXCLUDE_REASONS[view.reason]}. Non conta nei dati.`),
  );
  const { operationId } = view;
  if (operationId !== undefined && bringBack !== undefined) {
    const back = el('button', 'btn btn-secondary', 'Riporta in Da rivedere');
    back.type = 'button';
    back.addEventListener('click', () => {
      back.disabled = true;
      bringBack(operationId);
    });
    card.append(back);
  }
  return card;
}
