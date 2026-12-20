/**
 * R518 (answer 25 of user1), R554: what depends on the settlement periods a change makes
 * different, said and settled in the panel before saving. Shared by «Modifica appartamento» and
 * the panels that write stays («Aggiungi inquilino», «Modifica» of a tenant, the takeover).
 */
import type { PeriodChange } from './apartment-new-data';
import type { ActionOutcome } from './settlement-data';
import { TEXT } from './period-change-box.text';
import { el } from './view-util';

export type RecoveryMove = { recoveryId: string; periodLabel: string };

/** What stays as it is, without a choice here, asks a yes: files, recoveries keeping a label. */
export const askYes = (change: PeriodChange): boolean =>
  !change.blocking && (change.files.length > 0 || change.recoveries.some((r) => !r.lost));

/**
 * What depends on the old periods, each with what to do: a recovery gets its new period here
 * (written with the change), or follows its renamed closing (R554); a reopened closing stops the
 * change (it keeps its period, R515); files stay where they are (a yes).
 */
export function periodChangeBox(
  change: PeriodChange,
  moves: Map<string, HTMLSelectElement>,
  yes: HTMLInputElement,
): HTMLElement[] {
  moves.clear();
  const items: HTMLElement[] = [];
  for (const r of change.recoveries) {
    if (r.follows !== undefined) {
      items.push(el('li', '', TEXT.follows(r.text, r.follows)));
      continue;
    }
    const choice = el('select');
    choice.setAttribute('aria-label', TEXT.newPeriodFor(r.text));
    const first = el('option', '', r.lost ? TEXT.chooseNew : TEXT.stayIn(r.periodLabel));
    first.value = '';
    choice.append(first);
    for (const label of r.choices) {
      const option = el('option', '', TEXT.moveTo(label));
      option.value = label;
      choice.append(option);
    }
    moves.set(r.id, choice);
    const li = el('li', '', r.lost ? TEXT.lost(r.text) : TEXT.otherMonths(r.text, r.months));
    li.append(choice);
    items.push(li);
  }
  for (const c of change.closings) {
    const li = el('li', '', TEXT.closing(c.periodLabel));
    const a = el('a', '', TEXT.openSettlement(c.periodLabel));
    a.href = c.href;
    li.append(a);
    items.push(li);
  }
  for (const r of change.relabels ?? []) {
    items.push(el('li', '', TEXT.relabel(r.from, r.to)));
  }
  if (change.files.length > 0) {
    items.push(el('li', '', TEXT.files(change.files.join(', '))));
  }
  const list = el('ul', 'period-change-list');
  list.append(...items);
  const out: HTMLElement[] = [el('p', 'field-help', TEXT.intro), list];
  if (askYes(change)) {
    const label = el('label', 'field-check');
    label.append(yes, el('span', '', TEXT.yes));
    out.push(label);
  }
  return out;
}

/**
 * The box and the save that goes through it: the first «Salva» with something depending on the
 * periods shows the box; the next one saves with the chosen `moves`, if the box is still right.
 * `blocked` is what a reopened closing that stops the change says.
 */
export function periodChangeGuard<T extends { moves?: RecoveryMove[] }>(options: {
  yesId: string;
  check: (input: T) => Promise<PeriodChange | undefined>;
  save: (input: T) => Promise<ActionOutcome>;
  blocked: string;
}): { box: HTMLElement; run: (input: T) => Promise<ActionOutcome> } {
  const box = el('div', 'field period-change');
  box.setAttribute('aria-live', 'polite');
  const yes = el('input');
  yes.type = 'checkbox';
  yes.id = options.yesId;
  const moves = new Map<string, HTMLSelectElement>();
  let shown = '';
  const show = (change: PeriodChange | undefined): void => {
    shown = change === undefined ? '' : JSON.stringify(change);
    yes.checked = false;
    box.replaceChildren(...(change === undefined ? [] : periodChangeBox(change, moves, yes)));
  };
  async function run(input: T): Promise<ActionOutcome> {
    const change = await options.check(input);
    const now = change === undefined ? '' : JSON.stringify(change);
    if (change === undefined) {
      show(undefined);
      return options.save(input);
    }
    if (now !== shown) {
      show(change);
      return { ok: false, text: TEXT.look };
    }
    if (change.blocking) return { ok: false, text: options.blocked };
    // A recovery that follows its renamed closing is the core's to move (R554): no move sent.
    const chosen = change.recoveries.flatMap((r) => {
      if (r.follows !== undefined) return [];
      const label = moves.get(r.id)?.value ?? '';
      return label === '' ? [] : [{ recoveryId: r.id, periodLabel: label }];
    });
    const missing = change.recoveries.find(
      (r) => r.lost && r.follows === undefined && !chosen.some((m) => m.recoveryId === r.id),
    );
    if (missing !== undefined) {
      moves.get(missing.id)?.focus();
      return { ok: false, text: TEXT.chooseMissing };
    }
    if (askYes(change) && !yes.checked) {
      yes.focus();
      return { ok: false, text: TEXT.tick };
    }
    return options.save(chosen.length === 0 ? input : { ...input, moves: chosen });
  }
  return { box, run };
}
