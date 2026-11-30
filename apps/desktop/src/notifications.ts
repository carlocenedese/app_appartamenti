/**
 * «Notifiche» (plan 31, asked by user1 on 30 November 2026; not drawn in Figma yet): what Robin
 * did by itself and the latest changes of the group, from the journal, with «Annulla» on a bill
 * registered by itself (its PDF goes back to Da_smistare), and the updates of the app. A view
 * and its data: the journal lines are the core's Italian summaries, never command-line text.
 */
import {
  ApartmentSchema,
  BillSchema,
  billFileMove,
  liveUsers,
  loadAll,
  readJournal,
  undoBillImport,
} from '@bollette/core';
import type { Store } from '@bollette/core';
import { localTime } from './folder-status';
import type { TauriStore } from './tauri-store';
import { el } from './view-util';

/** The kind of the operation of a bill the core registered by itself. */
const AUTO = 'bill.register-auto';

export interface RecentOperation {
  id: string;
  at: string;
  who: string;
  summary: string;
  /** Done by Robin when the folder was read, not by a person. */
  automatic: boolean;
  /** «Annulla» is offered: a bill registered by itself that is still there. */
  undoable: boolean;
}

/** The latest `limit` operations, newest first, with who made them. */
export async function recentOperations(store: Store, limit = 30): Promise<RecentOperation[]> {
  const users = await liveUsers(store);
  const bills = (await loadAll(store, 'bill', BillSchema)).records;
  const { operations } = await readJournal(store);
  return [...operations]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1))
    .slice(0, limit)
    .map((operation) => {
      const automatic = operation.kind === AUTO;
      const billId = (operation.changes[0]?.after as { id?: string } | undefined)?.id;
      return {
        id: operation.id,
        at: operation.at,
        who: users.find((user) => user.id === operation.profileId)?.name ?? "Un'altra persona",
        summary: operation.summary,
        automatic,
        undoable: automatic && bills.some((bill) => bill.id === billId),
      };
    });
}

export type UndoAutomaticResult =
  | 'undone'
  /** Undone, but the PDF could not go back to Da_smistare (moved by hand, or a file is there). */
  | 'undone-not-moved'
  /** The core refused: a payment found for it, a folder not consistent, a file of several bills. */
  | 'refused';

/** Undoes the registration made by itself in `operationId`, and brings its PDF back. */
export async function undoAutomatic(
  store: Store & Pick<TauriStore, 'moveFile'>,
  operationId: string,
  who: { profileId: string; clock: () => string; newId: () => string },
): Promise<UndoAutomaticResult> {
  const operation = (await readJournal(store)).operations.find((o) => o.id === operationId);
  const after = operation?.changes[0]?.after as { id?: string } | undefined;
  const bill = (await loadAll(store, 'bill', BillSchema)).records.find((b) => b.id === after?.id);
  if (operation?.kind !== AUTO || bill === undefined) return 'refused';
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === bill.apartmentId,
  );
  const undone = await undoBillImport(store, bill.fileHash, who.profileId, who.clock, who.newId);
  if (undone.status !== 'undone') return 'refused';
  if (apartment === undefined || bill.fileDocument !== undefined) return 'undone-not-moved';
  const { filed, inbox } = billFileMove(apartment, bill.filePath, bill.originalName);
  return (await store.moveFile(filed, inbox)) === 'moved' ? 'undone' : 'undone-not-moved';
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
          `${op.automatic ? 'Robin, da solo' : op.who} · ${localTime(op.at)}`,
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
              if (result === 'refused') {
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
