/**
 * «Notifiche» (plan 31, asked by user1 on 30 November 2026; not drawn in Figma yet): what Robin
 * did by itself and the latest changes of the group, from the journal, with «Annulla» on a bill
 * registered by itself (its PDF goes back to Da_smistare), and the updates of the app. A view
 * and its data: the journal lines are the core's Italian summaries, never command-line text.
 */
import {
  ApartmentSchema,
  BillSchema,
  InstalmentSchema,
  MovementClassSchema,
  PaymentSchema,
  billFileMove,
  cancelAutomaticClass,
  cancelAutomaticPayment,
  liveUsers,
  loadAll,
  readJournal,
  recordPath,
  undoBillImport,
} from '@bollette/core';
import type { Operation } from '@bollette/core';
import type { Store } from '@bollette/core';
import { localTime } from './folder-status';
import type { TauriStore } from './tauri-store';
import { el } from './view-util';

/** The kinds of the operations of what the core registered by itself. */
const AUTO = new Set(['bill.register-auto', 'instalment.register-auto']);
/** The automatic runs of the reconciliation (plan 34), shown as done by Robin. */
const RECONCILE_RUNS = new Set([
  'match.reconcile',
  'income.reconcile',
  'transfer.reconcile',
  'outgoing.reconcile',
]);
/**
 * The runs «Annulla» is offered for: their payments and outgoings are cancelled one by one (R121),
 * so their movements go back to «Da rivedere» and are never automatic again (R118). Undoing the
 * whole run would not do: the next opening would write it again. The matching and the transfers
 * have no such cancel in the core yet (R422).
 */
const RECONCILE_AUTO = new Set(['income.reconcile', 'outgoing.reconcile']);

/** The payments and outgoing classes an automatic run wrote, as `[kind, id]`. */
function runRecords(operation: Operation): ['payment' | 'movementClass', string][] {
  return operation.changes.flatMap((c): ['payment' | 'movementClass', string][] => {
    const id = (c.after as { id?: string } | undefined)?.id;
    if (id === undefined) return [];
    if (c.path === recordPath('payment', id)) return [['payment', id]];
    if (c.path === recordPath('movementClass', id)) return [['movementClass', id]];
    return [];
  });
}

export interface RecentOperation {
  id: string;
  at: string;
  who: string;
  /** The apartment of the operation, when it has one. */
  apartmentName?: string;
  summary: string;
  /** Done by Robin when the folder was read, not by a person. */
  automatic: boolean;
  /** «Annulla» is offered: a bill registered by itself that is still there. */
  undoable: boolean;
}

/** The latest `limit` operations, newest first, with who made them. */
export async function recentOperations(store: Store, limit = 30): Promise<RecentOperation[]> {
  const users = await liveUsers(store);
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const live = new Set(
    [
      ...(await loadAll(store, 'bill', BillSchema)).records,
      ...(await loadAll(store, 'instalment', InstalmentSchema)).records,
      ...(await loadAll(store, 'payment', PaymentSchema)).records,
      ...(await loadAll(store, 'movementClass', MovementClassSchema)).records,
    ].map((r) => r.id),
  );
  const { operations } = await readJournal(store);
  return [...operations]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1))
    .slice(0, limit)
    .map((operation) => {
      const automatic = AUTO.has(operation.kind) || RECONCILE_RUNS.has(operation.kind);
      const ids = operation.changes.map((c) => (c.after as { id?: string } | undefined)?.id);
      return {
        id: operation.id,
        at: operation.at,
        who: users.find((user) => user.id === operation.profileId)?.name ?? "Un'altra persona",
        ...(() => {
          const name = apartments.find((a) => a.id === operation.apartmentId)?.name;
          return name === undefined ? {} : { apartmentName: name };
        })(),
        summary: operation.summary,
        automatic,
        // Something it wrote is still there (a run: a payment or an outgoing of its own).
        undoable: RECONCILE_AUTO.has(operation.kind)
          ? runRecords(operation).some(([, id]) => live.has(id))
          : AUTO.has(operation.kind) && ids.some((id) => id !== undefined && live.has(id)),
      };
    });
}

export type UndoAutomaticResult =
  | 'undone'
  /** Undone, but the PDF could not go back to Da_smistare (moved by hand, or a file is there). */
  | 'undone-not-moved'
  /** Undone; the PDF stayed in its folder and an empty file of its name is left in Da_smistare. */
  | 'undone-empty-left'
  /** The core refused: a payment found for it, a folder not consistent, a file of several bills. */
  | 'refused'
  /** The payments and outgoings of an automatic run cancelled: back in «Da rivedere». */
  | 'undone-run'
  /** Some of them only: the others were changed since, or something depends on them. */
  | 'partial-run'
  /** None of them: changed since, something depends on them, or the folder to repair. */
  | 'refused-run';

/** Undoes the registration made by itself in `operationId`, and brings its PDF back. */
export async function undoAutomatic(
  store: Store & Pick<TauriStore, 'moveFile'>,
  operationId: string,
  who: { profileId: string; clock: () => string; newId: () => string },
): Promise<UndoAutomaticResult> {
  const operation = (await readJournal(store)).operations.find((o) => o.id === operationId);
  if (operation !== undefined && RECONCILE_AUTO.has(operation.kind)) {
    // One by one, as `annulla-pagamento-auto`: each refused alone when changed since.
    let cancelled = 0;
    let refused = 0;
    for (const [kind, id] of runRecords(operation)) {
      const result =
        kind === 'payment'
          ? await cancelAutomaticPayment(store, id, who.profileId, who.clock, who.newId)
          : await cancelAutomaticClass(
              store,
              // The class of a movement is `mc-<transactionId>` (MovementClassSchema).
              id.replace(/^mc-/, ''),
              who.profileId,
              who.clock,
              who.newId,
            );
      // Already gone (cancelled before, or by hand): nothing to do for it.
      if (result.status === 'cancelled') cancelled += 1;
      else if (result.reason !== 'unknown-payment' && result.reason !== 'unknown-class') {
        refused += 1;
      }
    }
    if (cancelled === 0) return 'refused-run';
    return refused === 0 ? 'undone-run' : 'partial-run';
  }
  if (operation === undefined || !AUTO.has(operation.kind)) return 'refused';
  type After = { id?: string; fileHash?: string; fileDocument?: { pages: [number, number] } };
  const liveIds = new Set(
    [
      ...(await loadAll(store, 'bill', BillSchema)).records,
      ...(await loadAll(store, 'instalment', InstalmentSchema)).records,
    ].map((r) => r.id),
  );
  // The same rule as `recentOperations`: the first record of the operation that is still live.
  const after = operation.changes
    .map((c) => c.after as After | undefined)
    .find((a) => a?.id !== undefined && liveIds.has(a.id));
  if (after?.fileHash === undefined) return 'refused';
  const pages = after.fileDocument?.pages ?? null;
  const undone = await undoBillImport(store, after.fileHash, who.profileId, who.clock, who.newId, {
    pages,
  });
  if (undone.status !== 'undone') return 'refused';
  // Only the whole file of a bill was moved when it was read (inbox.ts): nothing else goes back.
  const bill = (await loadAll(store, 'bill', BillSchema, { includeDeleted: true })).records.find(
    (b) => b.id === after.id,
  );
  if (bill === undefined || bill.fileDocument !== undefined) return 'undone';
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === bill.apartmentId,
  );
  if (apartment === undefined) return 'undone-not-moved';
  const { filed, inbox } = billFileMove(apartment, bill.filePath, bill.originalName);
  try {
    const moved = await store.moveFile(filed, inbox);
    if (moved === 'moved') return 'undone';
    return moved === 'reserved-left' ? 'undone-empty-left' : 'undone-not-moved';
  } catch {
    // The registration is undone already: say where the PDF is, not «riprova».
    return 'undone-not-moved';
  }
}

export interface NotificationsInput {
  operations: readonly RecentOperation[];
  /** Resolves when done; the page is drawn again by the caller. */
  onUndo: (operationId: string) => Promise<UndoAutomaticResult>;
  toast: (text: string) => void;
  /** Where the updates of the app go (inside the app only). */
  updates?: HTMLElement;
}

const UNDO_TEXT: Record<UndoAutomaticResult, string> = {
  undone: 'Registrazione annullata: il PDF è tornato in Da_smistare.',
  'undone-not-moved':
    'Registrazione annullata. Il PDF non è tornato in Da_smistare da solo: spostalo tu.',
  'undone-run': 'Annullato: i movimenti tornano in Da rivedere.',
  'partial-run':
    'Annullato in parte: i movimenti cambiati dopo, o da cui dipende altro, restano come sono.',
  'refused-run':
    'Non si può annullare: i movimenti sono cambiati dopo, o qualcosa dipende da loro.',
  'undone-empty-left':
    'Registrazione annullata. Il PDF è rimasto nella cartella della bolletta e in Da_smistare ' +
    "c'è un file vuoto con il suo nome: togli il file vuoto e sposta il PDF in Da_smistare.",
  refused:
    'Non si può annullare: forse un pagamento è già collegato a questa bolletta, o la cartella va riparata.',
};

/** The journal writes dates as `YYYY-MM-DD`; the screen as `gg/mm/aaaa` (REGOLE §5). */
const screenDates = (text: string): string =>
  text.replace(
    /\b(\d{4})-(\d{2})-(\d{2})\b/g,
    (_m, y: string, mo: string, d: string) => `${d}/${mo}/${y}`,
  );

export function renderNotifications(outlet: HTMLElement, input: NotificationsInput): void {
  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  text.append(
    el('h1', '', 'Notifiche'),
    el(
      'p',
      'muted',
      'Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, dalla più recente.',
    ),
  );
  head.append(text);

  const section = el('section', 'home-todo');
  section.append(el('h2', '', 'Registro delle modifiche'));
  const problem = el('p', 'banner-error');
  problem.setAttribute('role', 'alert');
  if (input.operations.length === 0) {
    section.append(el('p', 'muted', 'Ancora nessuna modifica.'));
  } else {
    const list = el('ul', 'list');
    for (const op of input.operations) {
      const row = el('li', 'list-row log-row');
      const body = el('span', 'list-text');
      body.append(
        el('span', 'list-title', screenDates(op.summary)),
        el(
          'span',
          'list-detail',
          [op.automatic ? 'Robin, da solo' : op.who, localTime(op.at), op.apartmentName]
            .filter((part) => part !== undefined)
            .join(' · '),
        ),
      );
      row.append(body);
      if (op.undoable) {
        const undo = el('button', 'btn btn-small btn-secondary', 'Annulla');
        undo.type = 'button';
        undo.setAttribute('aria-label', `Annulla: ${screenDates(op.summary)}`);
        undo.addEventListener('click', () => {
          undo.disabled = true;
          problem.textContent = '';
          input.onUndo(op.id).then(
            (result) => {
              if (result === 'refused' || result === 'refused-run') {
                undo.disabled = false;
                undo.focus();
                problem.textContent = UNDO_TEXT[result];
              } else {
                input.toast(UNDO_TEXT[result]);
              }
            },
            () => {
              undo.disabled = false;
              undo.focus();
              problem.textContent = 'Non è stato possibile annullare. Riprova tra poco.';
            },
          );
        });
        row.append(undo);
      }
      list.append(row);
    }
    section.append(problem, list);
  }

  const parts: HTMLElement[] = [head];
  if (input.updates !== undefined) {
    const updates = el('section', 'home-todo');
    updates.append(el('h2', '', 'Aggiornamenti'), input.updates);
    parts.push(updates);
  }
  parts.push(section);
  outlet.replaceChildren(...parts);
}
