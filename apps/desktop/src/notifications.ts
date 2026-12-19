/**
 * «Cronologia» (plan 31, asked by user1 on 30 November 2026; not drawn in Figma yet): what Robin
 * did by itself and the latest changes of the group, from the journal, by day, filtered by
 * apartment and by who (R560). The «⋯» of a row undoes it, or selects it to undo several together
 * after a check of what they need (R560): a bill registered by itself (its PDF goes back to
 * Da_smistare) and what a person wrote in «Scadenze e pagamenti» (plan 44), «Saldo tra conti» (plan 46) or confirmed in «Da rivedere»
 * (a transfer, plan 47; an outgoing, plan 48). The updates of the app are in Impostazioni alone
 * (16 Dec 2026).
 * A view and its data: the journal lines are the core's Italian summaries, never command-line
 * text.
 */
import {
  ApartmentSchema,
  inApartmentFolder,
  BillMatchSchema,
  BillSchema,
  ClosedPeriodError,
  InstalmentSchema,
  MovementClassSchema,
  PaymentSchema,
  TransferSchema,
  billPdf,
  cancelAutomaticClass,
  cancelAutomaticMatch,
  cancelAutomaticPayment,
  cancelAutomaticTransfer,
  holdsFile,
  latestOperationByPath,
  liveUsers,
  loadAll,
  readJournal,
  StaleWriteError,
  recordPath,
  DISMISS_KIND,
  setTransferPurpose,
  undoBillImport,
  ruleClassesOf,
  undoByHand,
  undoImport,
  undoRefusal,
  dependentsOf,
  undoTargetOf,
  writesBlocked,
} from '@bollette/core';
import { closedLocks, findLock } from './closed-lock';
import { closedNote, lockId, lockedButton } from './closed-note';
import type { Operation, TransferPurpose, UndoRefusal } from '@bollette/core';
import type { Store } from '@bollette/core';
import { ROBIN_LOOK, avatarNode } from './avatar';
import type { AvatarOf } from './avatar';
import { localTime } from './folder-status';
import type { TauriStore } from './tauri-store';
import type { Toast, ToastAction } from './toast';
import { withInfo } from './info-tip';
import { el } from './view-util';
import { rowMenu } from './row-menu';
import { CATEGORIES } from './bills';

/** The kinds of the operations of what the core registered by itself. */
const AUTO = new Set(['bill.register-auto', 'instalment.register-auto']);
/**
 * A bill registered from its PDF: by itself, or confirmed by a person in «Da rivedere ·
 * Documenti» (R518, answer 26: «Annulla» in its message); undone the same way, its PDF back.
 */
const REGISTERED = new Set([...AUTO, 'bill.register', 'instalment.register']);
/** The automatic runs of the reconciliation (plan 34), shown as done by Robin. */
const RECONCILE_RUNS = new Set([
  'match.reconcile',
  'income.reconcile',
  'transfer.reconcile',
  'outgoing.reconcile',
]);
/**
 * The runs «Annulla» is offered for, each with the kind of record it writes: what it wrote is
 * cancelled one by one (R121 for the payments, plan 48 for the outgoings, plan 64 for the matches
 * and the transfers), so the movements go back to «Da rivedere» and are never automatic again (R118).
 * Undoing the whole run would not do: the next opening would write it again.
 */
type RunKind = 'payment' | 'movementClass' | 'match' | 'transfer';
const RECONCILE_AUTO: ReadonlyMap<string, RunKind> = new Map([
  ['match.reconcile', 'match'],
  ['transfer.reconcile', 'transfer'],
  ['income.reconcile', 'payment'],
  ['outgoing.reconcile', 'movementClass'],
]);
/** A repayment recorded by hand in «Saldo tra conti» (plan 46). */
const MANUAL_TRANSFER = 'transfer.manual';
/** A transfer read from a statement, confirmed in «Da rivedere · Movimenti» (plan 47). */
const CONFIRMED_TRANSFER = 'transfer.confirm';
/** The purpose of a confirmed transfer changed from its row here (R-G9). */
const TRANSFER_PURPOSE = 'transfer.purpose';
/** An outgoing classified in «Da rivedere · Movimenti» (plan 48); its rule goes with it. */
const CONFIRMED_CLASS = 'outgoing.confirm';
/** A debit matched by a person (plan 65). */
const CONFIRMED_MATCH = 'match.confirm';
/** A proposed bill set aside for a movement, «Non è questa bolletta» (#39). */
const REJECTED_MATCH = 'match.reject';
/** A movement excluded with its reason (R518, answer 30: Cerca leads here to take it back). */
const EXCLUDED = 'movement.exclude';
/** Rents recorded, corrected or taken off by hand (plan 66). */
const PAYMENTS = ['payment.manual', 'payment.correct', 'payment.detach'];
/** An incoming transfer shared over months in «Da rivedere · Movimenti» (plan 34), with its payer. */
const CONFIRMED_INCOME = 'income.confirm';
/** An outgoing registered as paid to a tenant (plan 54), and the deposit kept whole (#31, E6). */
const TENANT_PAYMENT = ['outgoing.tenant', 'deposit.keep'];
/** An apartment added, with its account, contract and tenants (plan 57). */
const NEW_APARTMENT = [
  'apartment.save',
  'account.save',
  'contract.save',
  'tenant.save',
  'tenancy.save',
  // The personal data typed in «Modifica» of a tenant (plan 72).
  'tenant.card',
  // The folder of a stay, «Firmato ricevuto» and the template of a form (plan 73, R495).
  'tenant.folder',
  'module.template',
  // The settlement periods changed with the recoveries moved, in «Modifica» (R518).
  'period.change',
  // Plan 93 (answer 20 of user1): «Aggiungi appartamento», «Modifica appartamento» and «Modifica»
  // of a tenant, each one operation.
  'apartment.create',
  'apartment.edit',
  'tenant.edit',
  // R571: the codes of the utilities a confirmed bill taught the apartment, or its undo took back.
  'apartment.codes',
];
/** A statement imported from «Da rivedere · Movimenti» (plan 71): undone with its movements. */
const STATEMENT_IMPORT = 'statement.import';
const STATEMENT_DIR = recordPath('statement', 'x').slice(0, -'x.json'.length);
/** A takeover recorded on the page of a tenant (plan 56). */
const TAKEOVER = 'tenancy.takeover';
/** Documents and instalments of the condominium typed in its tab (plan 60). */
const CONDO = ['condo.document', 'condo.instalment'];
/** R565: a supplier of «Condominio · Fornitori» saved, and «Registra da solo». */
const SUPPLIERS = ['contact.save', 'profile.auto-register'];
/** R566: the image of a person, an apartment or a supplier changed, or its photo taken away. */
const AVATARS = ['avatar.save', 'avatar.remove'];
/** What a person took away (plan 63). */
const REMOVED = [
  'payable.remove',
  'tax.estimate-remove',
  'tax.assign-remove',
  'imu.remove',
  'outgoing.rule-remove',
  'imu.rule-remove',
  // Plan 85.
  'consumption.settings-remove',
  'legal-rate.remove',
  // R565: a supplier of «Condominio · Fornitori».
  'contact.remove',
];
/**
 * The closing of a settlement period and what came after it (Q1 A, R538): undone newest first, each
 * through the guards of the core (`has-dependents`, `closing-changed`, `deposit-marked`).
 */
const PERIOD = [
  'period.close',
  'period.reopen',
  'period.send',
  'period.flat-check',
  'period.rent-mark',
];
/** «Importa annualità conclusa» in «Storico» (plan 95). */
const PAST_IMPORT = 'annualita.import';
/** A bill typed in «Bollette», or a PDF linked to it (plan 87). */
const MANUAL_BILL = ['bill.manual', 'bill.link-file'];
const SETTINGS = ['settings.save', 'consumption.settings', 'legal-rate.save'];
/**
 * What a person wrote in «Scadenze e pagamenti» (plan 44) and in «Saldo tra conti» (plan 46):
 * the core has no other way to take back an item added or marked paid by mistake, or a
 * repayment, than the undo of its operation.
 */
const BY_HAND = new Set([
  // A movement excluded in «Da rivedere · Movimenti» (R518): it goes back there.
  EXCLUDED,
  // The names read again in the imported movements (R492).
  'transaction.counterparty',
  'payable.save',
  'payable.repeat',
  'payable.paid',
  // R547: a bill marked paid by hand in «Bollette».
  'bill.paid',
  MANUAL_TRANSFER,
  CONFIRMED_TRANSFER,
  TRANSFER_PURPOSE,
  CONFIRMED_CLASS,
  CONFIRMED_MATCH,
  REJECTED_MATCH,
  CONFIRMED_INCOME,
  // «Tasse e stime» (plan 50).
  'tax.estimate',
  'tax.copy',
  'tax.confirm',
  // «IMU dell'anno» (plan 51).
  'imu.expected',
  'imu.assign',
  'f24.reassign',
  // A «Tasse» debit assigned to cedolare or registro (plan 53).
  'tax.assign',
  ...TENANT_PAYMENT,
  TAKEOVER,
  // A balance marked in «Conguaglio» (plan 99): the main and the supplementary are two operations.
  'period.settle',
  // The closing, the reopening and the marks after it (Q1 A, R538).
  ...PERIOD,
  ...NEW_APARTMENT,
  ...CONDO,
  ...MANUAL_BILL,
  // «Non è una bolletta» (R418): undone, the document waits again in «Da rivedere».
  DISMISS_KIND,
  // The numbers of «Impostazioni» (plan 55).
  ...SETTINGS,
  // An annualità imported from the old Excel (plan 95).
  PAST_IMPORT,
  ...REMOVED,
  ...PAYMENTS,
  ...SUPPLIERS,
  ...AVATARS,
]);

/**
 * A correction of a condominium instalment (command line only): its undo would put the old amount
 * back under the debits matched since, which the core does not check. A new one is refused then.
 */
const correctsInstalment = (operation: Operation): boolean =>
  operation.kind === 'condo.instalment' &&
  operation.changes.some(
    (c) => c.before !== undefined && (c.before as { deleted?: boolean }).deleted !== true,
  );

/** The kinds whose undo says a closed period as a refusal of theirs (F5). */
const CLOSED_SAID = [
  ...PAYMENTS,
  CONFIRMED_INCOME,
  ...TENANT_PAYMENT,
  CONFIRMED_MATCH,
  TAKEOVER,
  ...NEW_APARTMENT,
  ...CONDO,
  ...MANUAL_BILL,
];

/** The kinds with a sentence of their own for «undone already» and «folder to check». */
const OWN_WORDS = new Set([
  'payable.save',
  'payable.repeat',
  'payable.paid',
  'bill.paid',
  CONFIRMED_TRANSFER,
  TRANSFER_PURPOSE,
]);

/** A record of a closed period: it stays. */
const CLOSED = { status: 'refused', reason: 'closed-period' } as const;

/** The ids of the records of `kind` an automatic run wrote. */
function runRecords(operation: Operation, kind: RunKind): string[] {
  return operation.changes.flatMap((c) => {
    const after = c.after as { id?: string; deleted?: boolean } | undefined;
    const id = after?.id;
    // A double a repayment by hand took the legs of (#43, D2 B) comes back with that repayment.
    return id !== undefined && after?.deleted !== true && c.path === recordPath(kind, id)
      ? [id]
      : [];
  });
}

export interface RecentOperation {
  id: string;
  at: string;
  who: string;
  /** R560: 'auto' for what Robin did by itself, else the profile that did it. */
  whoId: string;
  /** The apartment of the operation, when it has one. */
  apartmentId?: string;
  apartmentName?: string;
  summary: string;
  /** Done by Robin when the folder was read, not by a person. */
  automatic: boolean;
  /**
   * «Annulla» is offered: a bill registered by itself that is still there, a run of the incomes
   * or of the outgoings with something still as it wrote it, or a write by hand (`BY_HAND`) still
   * in force.
   */
  undoable: boolean;
  /**
   * A transfer confirmed by a person, still so, on the newest row that confirmed it or changed
   * its purpose: «Cambia lo scopo» (R-G9), also after Robin tied its other movement to it.
   */
  transfer?: { id: string; purpose: TransferPurpose };
  /**
   * Review I3 (answer 7 of user1): «Annulla» is off, the operation changed a record a live
   * closing counted; the closing, for its line.
   */
  locked?: { apartmentId: string; apartmentName: string; label: string };
  /** R562: the class of the icon of its row (`operationIcon`); the clock when absent. */
  icon?: string;
}

/**
 * R562: the icon of a row by the first word of its kind, only icons the app already has. The runs
 * of the reconciliation go with the movements whatever they write; the settlement periods
 * changed in «Modifica» with the apartment.
 */
const ICON_OF_KIND: ReadonlyMap<string, string> = new Map([
  ['income.reconcile', 'icon-transfers'],
  ['outgoing.reconcile', 'icon-transfers'],
  ['period.change', 'icon-apartments'],
  // R565: the icon of the kind of bill of the supplier.
  ['profile.auto-register', 'bill-other'],
]);
const ICON_OF_PREFIX: ReadonlyMap<string, string> = new Map([
  ...['bill', 'instalment'].map((p) => [p, 'bill-other'] as const),
  ...['condo', 'contact'].map((p) => [p, 'bill-condominium'] as const),
  ...['payment', 'rent', 'income', 'outgoing', 'deposit', 'payable', 'recovery'].map(
    (p) => [p, 'icon-deadlines'] as const,
  ),
  ...['transfer', 'statement', 'match', 'movement', 'transaction'].map(
    (p) => [p, 'icon-transfers'] as const,
  ),
  ...['tax', 'imu', 'f24'].map((p) => [p, 'icon-taxes'] as const),
  ...['apartment', 'tenant', 'contract', 'tenancy', 'account', 'module', 'supply'].map(
    (p) => [p, 'icon-apartments'] as const,
  ),
  ...[
    'settings',
    'profile',
    'profiles',
    'bank-profile',
    'consumption',
    'legal-rate',
    'users',
    // R566.
    'avatar',
  ].map((p) => [p, 'icon-settings'] as const),
  ['period', 'icon-check'],
]);

/** R566: Robin's bird in Cronologia: no target, so the change of a person never repaints it. */
function robinFace(): HTMLElement {
  const face = avatarNode({ kind: 'user', id: 'auto' }, ROBIN_LOOK, 'Robin', 'log-avatar');
  delete face.dataset.avatar;
  return face;
}

/** The icon of an operation; a bill or an instalment has the one of its kind when it says it. */
export function operationIcon(kind: string, changes: readonly { after?: unknown }[]): string {
  const icon = ICON_OF_KIND.get(kind) ?? ICON_OF_PREFIX.get(kind.split('.')[0] ?? '');
  if (icon !== 'bill-other') return icon ?? 'icon-history';
  for (const change of changes) {
    const after = change.after as { category?: unknown; kind?: unknown } | undefined;
    const category = after?.category ?? after?.kind;
    if (typeof category === 'string' && Object.hasOwn(CATEGORIES, category)) {
      return `bill-${CATEGORIES[category as keyof typeof CATEGORIES][1]}`;
    }
  }
  return icon;
}

/** The operations «Mostra altre» adds each time. */
export const OPERATIONS_STEP = 100;

/**
 * The filters of «Cronologia» (R560): `apartment` '' all, '-' none, else its id;
 * `who` '' all, 'auto' what Robin did by itself, else a profile.
 */
export interface LogFilter {
  apartment: string;
  who: string;
  order: 'new' | 'old';
}
export const NO_FILTER: LogFilter = { apartment: '', who: '', order: 'new' };

/** Whether a row passes `filter` (its order aside). */
export const passes = (
  filter: LogFilter,
  row: { apartmentId?: string | undefined; whoId: string },
): boolean =>
  (filter.apartment === '' ||
    (filter.apartment === '-'
      ? row.apartmentId === undefined
      : row.apartmentId === filter.apartment)) &&
  (filter.who === '' || row.whoId === filter.who);

/**
 * The latest `limit` operations, newest first, with who made them; with `filter`, of the whole
 * journal before the limit, and oldest first when it says so.
 */
export async function recentOperations(
  store: Store,
  limit = OPERATIONS_STEP,
  filter: LogFilter = NO_FILTER,
): Promise<RecentOperation[]> {
  const users = await liveUsers(store);
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const transfers = (await loadAll(store, 'transfer', TransferSchema)).records;
  const live = new Set(
    [
      ...(await loadAll(store, 'bill', BillSchema)).records,
      ...(await loadAll(store, 'instalment', InstalmentSchema)).records,
      ...(await loadAll(store, 'payment', PaymentSchema)).records,
      ...(await loadAll(store, 'movementClass', MovementClassSchema)).records,
      ...(await loadAll(store, 'match', BillMatchSchema)).records,
      ...transfers,
    ].map((r) => r.id),
  );
  const { operations } = await readJournal(store);
  const latest = latestOperationByPath(operations);
  const locks = await closedLocks(store);
  const lockFor = (operation: (typeof operations)[number]): RecentOperation['locked'] => {
    for (const change of operation.changes) {
      const match = /^_app\/dati\/([^/]+)\/([^/]+)\.json$/.exec(change.path);
      const lock =
        match === null ? undefined : findLock(locks, undefined, `${match[1]}/${match[2]}`);
      // Only an operation up to the closing: one after it was accepted by the core (a payment or
      // a match of an item still waiting), and its undo is too.
      // shortcut: the clocks of two computers can differ by a little around the closing.
      if (lock !== undefined && Date.parse(operation.at) <= Date.parse(lock.closedAt)) {
        const name = apartments.find((a) => a.id === lock.apartmentId)?.name ?? '';
        return { apartmentId: lock.apartmentId, apartmentName: name, label: lock.label };
      }
    }
    return undefined;
  };
  const newest = [...operations].sort((a, b) =>
    a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1,
  );
  // Newest first over the whole journal, whatever the filter: the first row of a transfer is the
  // one that offers its purpose.
  const purposeShown = new Set<string>();
  const purposeOf = new Map<string, (typeof transfers)[number]>();
  for (const operation of newest) {
    if (operation.kind !== CONFIRMED_TRANSFER && operation.kind !== TRANSFER_PURPOSE) continue;
    if (undoTargetOf(operations, operation)?.id !== operation.id) continue;
    const transfer = transfers.find(
      (t) =>
        t.source === 'confirmed' &&
        !purposeShown.has(t.id) &&
        operation.changes.some((c) => c.path === recordPath('transfer', t.id)),
    );
    if (transfer === undefined) continue;
    purposeShown.add(transfer.id);
    purposeOf.set(operation.id, transfer);
  }
  const automaticOf = (operation: Operation): boolean =>
    AUTO.has(operation.kind) || RECONCILE_RUNS.has(operation.kind);
  const chosen = newest.filter((operation) =>
    passes(filter, {
      apartmentId: operation.apartmentId,
      whoId: automaticOf(operation) ? 'auto' : operation.profileId,
    }),
  );
  return (filter.order === 'old' ? chosen.reverse() : chosen).slice(0, limit).map((operation) => {
    const transfer = purposeOf.get(operation.id);
    const automatic = automaticOf(operation);
    const written = RECONCILE_AUTO.get(operation.kind);
    const ids = operation.changes.map((c) => (c.after as { id?: string } | undefined)?.id);
    const locked = lockFor(operation);
    return {
      ...(locked === undefined ? {} : { locked }),
      icon: operationIcon(operation.kind, operation.changes),
      id: operation.id,
      at: operation.at,
      who: users.find((user) => user.id === operation.profileId)?.name ?? "Un'altra persona",
      whoId: automatic ? 'auto' : operation.profileId,
      ...(operation.apartmentId === undefined ? {} : { apartmentId: operation.apartmentId }),
      ...(() => {
        const name = apartments.find((a) => a.id === operation.apartmentId)?.name;
        return name === undefined ? {} : { apartmentName: name };
      })(),
      // The reason of a correction is for who reads the journal (plan 66).
      summary:
        PAYMENTS.includes(operation.kind) && operation.reason !== undefined
          ? `${operation.summary} Motivo: ${operation.reason}`
          : operation.summary,
      automatic,
      ...(transfer === undefined
        ? {}
        : { transfer: { id: transfer.id, purpose: transfer.purpose } }),
      // Something it wrote is still there (a run: a payment or a class of its own).
      undoable:
        BY_HAND.has(operation.kind) || operation.kind === STATEMENT_IMPORT
          ? // In force and never undone. A later change of the same item is refused by the core
            // when asked, and said in the row.
            undoTargetOf(operations, operation)?.id === operation.id &&
            !correctsInstalment(operation)
          : written !== undefined
            ? runRecords(operation, written).some(
                (id) => live.has(id) && latest.get(recordPath(written, id))?.id === operation.id,
              )
            : REGISTERED.has(operation.kind) && ids.some((id) => id !== undefined && live.has(id)),
    };
  });
}

/**
 * R560: what an undo of the chosen `ids` would run into, known before writing. Only for the writes
 * by hand (`BY_HAND`); the undo itself still checks everything. A conflict names the operations,
 * not chosen, that must be undone with it (`offer`: they can be undone from here), or is
 * `refused`.
 */
export interface SelectionConflict {
  id: string;
  needs: { id: string; at: string; summary: string; offer: boolean }[];
  refused?: true;
}

export async function selectionConflicts(
  store: Store,
  ids: readonly string[],
): Promise<SelectionConflict[]> {
  const { operations } = await readJournal(store);
  const newest = [...operations].reverse();
  const chosen = new Set(ids);
  const conflicts: SelectionConflict[] = [];
  for (const id of ids) {
    const operation = operations.find((o) => o.id === id);
    if (operation === undefined || !BY_HAND.has(operation.kind)) continue;
    const why = await undoRefusal(store, id);
    if (why === undefined) continue;
    // Later than the operation: the journal comes sorted by `compareByTime` (padded fractions).
    const at = operations.indexOf(operation);
    const later = (o: Operation): boolean => operations.indexOf(o) > at;
    const blockers =
      why.reason === 'blocked'
        ? (why.blockers ?? []).map(({ id: record, type }) =>
            newest.find((o) =>
              o.changes.some((c) =>
                type === undefined
                  ? c.path.endsWith(`/${record}.json`)
                  : c.path === recordPath(type, record),
              ),
            ),
          )
        : [];
    // Another refusal, or a blocker no operation wrote after it (none, itself, or an older one).
    if (
      (why.reason !== 'blocked' && why.reason !== 'changed-since') ||
      blockers.some((o) => o === undefined || !later(o))
    ) {
      conflicts.push({ id, needs: [], refused: true });
      continue;
    }
    // What was changed after it goes first too, also when something blocks it.
    const needed = [...(blockers as Operation[]), ...(await dependentsOf(store, id))];
    const needs = [...new Map(needed.map((o) => [o.id, o])).values()]
      .filter((o) => !chosen.has(o.id))
      .map((o) => ({
        id: o.id,
        at: o.at,
        summary: o.summary,
        offer: BY_HAND.has(o.kind) && undoTargetOf(operations, o)?.id === o.id,
      }));
    if (needs.length > 0) conflicts.push({ id, needs });
  }
  return conflicts;
}

/** Nothing was written: the page stays as it is, with the reason under the button. */
export const undoWrote = (result: UndoAutomaticResult): boolean =>
  result !== 'refused' &&
  result !== 'refused-run' &&
  result !== 'refused-change' &&
  result !== 'refused-already' &&
  result !== 'refused-closed' &&
  result !== 'refused-folder' &&
  result !== 'refused-giro' &&
  result !== 'refused-match' &&
  result !== 'refused-payment' &&
  result !== 'refused-income' &&
  result !== 'refused-class' &&
  result !== 'refused-class-change' &&
  result !== 'refused-class-tax' &&
  result !== 'refused-class-payable' &&
  result !== 'refused-class-recovery' &&
  result !== 'refused-tax' &&
  result !== 'refused-tax-payment' &&
  result !== 'refused-tenant-payment' &&
  result !== 'refused-settings' &&
  result !== 'refused-removal' &&
  result !== 'refused-takeover' &&
  result !== 'refused-record' &&
  result !== 'refused-file' &&
  result !== 'refused-file-empty' &&
  result !== 'refused-file-stuck' &&
  result !== 'refused-imu' &&
  result !== 'refused-imu-f24' &&
  result !== 'refused-statement' &&
  result !== 'refused-deposit-marked' &&
  result !== 'refused-closing-changed' &&
  result !== 'refused-closing-changed-deposit' &&
  result !== 'refused-reopen-changed' &&
  result !== 'refused-closing-unknown' &&
  result !== 'refused-file-owners' &&
  result !== 'refused-period-later';

export type UndoAutomaticResult =
  | 'undone'
  /** Plan 94: undone; the PDF, filed in a folder of the owners before, stays where it is. */
  | 'undone-owners'
  /** Undone, but the PDF could not go back to Da_smistare (moved by hand, or a file is there). */
  | 'undone-not-moved'
  /** Undone; the PDF stayed in its folder and an empty file of its name is left in Da_smistare. */
  | 'undone-empty-left'
  /** The core refused: a payment found for it, a folder not consistent, a file of several bills. */
  | 'refused'
  /** What an automatic run wrote, cancelled: its movements back in «Da rivedere». */
  | 'undone-run'
  /** Some of them only: the others were changed since, or something depends on them. */
  | 'partial-run'
  /** None of them: changed since, something depends on them, or the folder to repair. */
  | 'refused-run'
  /** A write of «Scadenze e pagamenti» taken back: the item is as it was before. */
  | 'undone-change'
  /** The same, of an item that the operation had made: it is no longer there. */
  | 'undone-new'
  | 'undone-bill'
  /** «Non è una bolletta» taken back: the document is to review again. */
  | 'undone-dismiss'
  /** A repayment recorded by hand taken back («Saldo tra conti»). */
  | 'undone-transfer'
  /** An outgoing classified in «Da rivedere» taken back, with its rule: it is to classify again. */
  | 'undone-class'
  /** The same, with the N classes its rule had written by itself taken back in the same undo (#41). */
  | `undone-class-rule-${number}`
  /** An exclusion taken back (R518): the movement is to review again. */
  | 'undone-exclusion'
  /** Not taken back: something live points at what it wrote (the classes of its rule). */
  | 'refused-class'
  /** A match confirmed by a person taken back, or held by what came after. */
  | 'undone-match'
  /** A bill set aside for a movement taken back: it is proposed again (#39). */
  | 'undone-reject'
  | 'refused-match'
  /** A rent written by hand taken back: as before, or not (changed or used since). */
  | 'undone-payment'
  | 'undone-income'
  | 'refused-income'
  | 'refused-payment'
  /** A transfer confirmed in «Da rivedere» taken back: it is to confirm again. */
  | 'undone-giro'
  /** The purpose of a confirmed transfer is the one before (R-G9). */
  | 'undone-purpose'
  /** Not taken back: undone already, its other movement tied to it since, or the folder to repair. */
  | 'refused-giro'
  /** Not taken back: the item was changed since, or the folder is to repair. */
  | 'refused-change'
  /** Not taken back: undone already (the items of «Scadenze e pagamenti», a transfer confirmed). */
  | 'refused-already'
  /** Not taken back: it would change a closed period, or close one (those with their own words). */
  | 'refused-closed'
  /** Not taken back: a record of the folder cannot be read, or is not as the journal leaves it. */
  | 'refused-folder'
  /** «Tasse e stime» (plan 50): estimates (typed or copied) or a confirmation taken back. */
  | 'undone-estimate'
  | 'undone-confirmation'
  /** Not taken back: the same estimate or confirmation was written again since. */
  | 'refused-tax'
  /** «IMU dell'anno» (plan 51) taken back: as it was before, or (`-new`) no longer there. */
  | 'undone-imu'
  | 'undone-imu-new'
  /** Not taken back: changed since, or an F24 is on one of its rates. */
  | 'refused-imu'
  /** The F24 of an IMU rate (plan 52). */
  | 'undone-imu-f24'
  | 'refused-imu-f24'
  /** The parts of a «Tasse» debit (plan 53) taken back: as before, or (`-new`) none again. */
  | 'undone-tax-payment'
  | 'undone-tax-payment-new'
  | 'refused-tax-payment'
  /** A payment to a tenant (plan 54). */
  | 'undone-tenant-payment'
  /** #31 (E6): a deposit kept whole taken back, with or without the mark it wrote. */
  | 'undone-keep'
  | 'undone-keep-mark'
  | 'refused-tenant-payment'
  /** E7: the closing marked the settlement with this return. */
  | 'refused-deposit-marked'
  /** Q1 A (R538): the closing, the reopening and the marks of a period taken back. */
  | 'undone-period-close'
  | 'undone-period-close-mark'
  | 'undone-period-reopen'
  | 'undone-period-send'
  | 'undone-period-flat-check'
  | 'undone-period-rent-mark'
  /** A newer operation is on the same closing: it goes first. */
  | 'refused-period-later'
  | 'refused-closing-changed'
  | 'refused-closing-changed-deposit'
  | 'refused-reopen-changed'
  | 'refused-closing-unknown'
  /** The numbers of «Impostazioni» (plan 55). */
  | 'undone-settings'
  | 'refused-settings'
  /** Something taken away (plan 63) is back. */
  | 'undone-removal'
  | 'refused-removal'
  /** A takeover (plan 56). */
  | 'undone-takeover'
  | 'refused-takeover'
  /** A part of a new apartment (plan 57) taken back. */
  | 'undone-record'
  /** Plan 93 (review M5): a new apartment taken back; its folders stay. */
  | 'undone-apartment'
  /** A file renamed in the folder of a stay (plan 76) is back under its name. */
  | 'undone-file'
  /** Not renamed back: its old name is taken, or the file is gone. Nothing was written. */
  | 'refused-file'
  /** Plan 94: a rename in a folder of the owners, never touched again. Nothing was written. */
  | 'refused-file-owners'
  /** Not renamed back: the old name was taken with an empty file, and the rename failed. */
  | 'refused-file-empty'
  /** Renamed back, then the core refused and the file could not take the new name again. */
  | 'refused-file-stuck'
  /** Not taken back: something else leans on it, or it was changed since. */
  | 'refused-record'
  /** A classification not taken back: its movement is assigned to a tax. */
  | 'refused-class-tax'
  /** … its movement pays an item of «Scadenze e pagamenti» (plan 84). */
  | 'refused-class-payable'
  /** … its movement is the expense of a recovery from the tenants (plan 84). */
  | 'refused-class-recovery'
  /** Not taken back: undone already, or it or its rule was changed or removed since. */
  | 'refused-class-change'
  /** A statement imported (plan 71): it and its movements are gone, or held by what uses them. */
  | 'undone-statement'
  | 'refused-statement';

/** The rename a `tenant.folder` operation made (plan 76): its last entry, and the folder. */
function renameOf(operation: {
  kind: string;
  changes: readonly { before?: unknown; after?: unknown }[];
}): { dir: string; apartmentId?: string; from: string; to: string } | undefined {
  if (operation.kind !== 'tenant.folder') return undefined;
  type Side =
    { path?: string; apartmentId?: string; renamed?: { from: string; to: string }[] } | undefined;
  const change = operation.changes[0];
  const before = (change?.before as Side)?.renamed ?? [];
  const after = change?.after as Side;
  const now = after?.renamed ?? [];
  const last = now.at(-1);
  if (last === undefined || after?.path === undefined || now.length <= before.length) {
    return undefined;
  }
  return {
    dir: after.path,
    ...(after.apartmentId === undefined ? {} : { apartmentId: after.apartmentId }),
    ...last,
  };
}

/** What the undo of each mark of a period says; the closing has `closeUndone`. */
const PERIOD_UNDONE: Record<string, UndoAutomaticResult> = {
  'period.reopen': 'undone-period-reopen',
  'period.send': 'undone-period-send',
  'period.flat-check': 'undone-period-flat-check',
  'period.rent-mark': 'undone-period-rent-mark',
};
/** A closing undone says it when it carried a deposit mark (Q1 A). */
const closeUndone = (
  changes: readonly { after?: unknown }[],
): 'undone-period-close' | 'undone-period-close-mark' =>
  changes.some((c) =>
    ((c.after as { settled?: { deposit?: boolean }[] } | undefined)?.settled ?? []).some(
      (m) => m.deposit === true,
    ),
  )
    ? 'undone-period-close-mark'
    : 'undone-period-close';

/** #31 (E6): the sentence for a `deposit.keep` undone: with the mark only if it wrote one. */
export const keepUndone = (
  changes: readonly { path: string }[],
): 'undone-keep' | 'undone-keep-mark' =>
  changes.some((c) => c.path.includes('/periodClose/')) ? 'undone-keep-mark' : 'undone-keep';

/**
 * Undoes `operationId`: a registration made by itself (its PDF goes back), the payments of an
 * automatic run, or a write by hand (`BY_HAND`).
 */
export async function undoAutomatic(
  store: Store & Pick<TauriStore, 'moveFile' | 'moveFiled'>,
  operationId: string,
  who: { profileId: string; clock: () => string; newId: () => string },
): Promise<UndoAutomaticResult> {
  const operation = (await readJournal(store)).operations.find((o) => o.id === operationId);
  const written = operation === undefined ? undefined : RECONCILE_AUTO.get(operation.kind);
  if (operation !== undefined && written !== undefined) {
    // One by one, as `annulla-pagamento-auto`: each refused alone when changed since.
    let cancelled = 0;
    let refused = 0;
    for (const id of runRecords(operation, written)) {
      const cancel = {
        payment: cancelAutomaticPayment,
        movementClass: cancelAutomaticClass,
        match: cancelAutomaticMatch,
        transfer: cancelAutomaticTransfer,
      }[written];
      // The class of a movement is `mc-<transactionId>` (the schema says so).
      const of = written === 'movementClass' ? id.replace(/^mc-/, '') : id;
      const result = await cancel(store, of, who.profileId, who.clock, who.newId).catch(
        (error: unknown) => {
          // The period is closed: that one stays, the others go.
          if (error instanceof ClosedPeriodError) return CLOSED;
          throw error;
        },
      );
      // Already gone (cancelled before, or by hand): nothing to do for it.
      if (result.status === 'cancelled') cancelled += 1;
      else if (!result.reason.startsWith('unknown-')) {
        refused += 1;
      }
    }
    if (cancelled === 0) return 'refused-run';
    return refused === 0 ? 'undone-run' : 'partial-run';
  }
  if (operation?.kind === STATEMENT_IMPORT) {
    const path = operation.changes.find((c) => c.path.startsWith(STATEMENT_DIR))?.path;
    if (path === undefined) return 'refused-statement';
    const id = path.slice(STATEMENT_DIR.length, -'.json'.length);
    try {
      // undoImport has no gate of its own: a folder to look at is not written.
      if (await writesBlocked(store)) return 'refused-statement';
      const done = await undoImport(store, id, who.profileId, who.clock, who.newId);
      return done.status === 'undone' ? 'undone-statement' : 'refused-statement';
    } catch {
      // Undone already (no import in force), a folder to look at, a file in use: nothing written.
      return 'refused-statement';
    }
  }
  if (operation !== undefined && correctsInstalment(operation)) return 'refused-record';
  if (operation !== undefined && BY_HAND.has(operation.kind)) {
    // A confirmed transfer changes when Robin ties its other movement to it: then it is no longer
    // undone, and its purpose changes with «Cambia lo scopo» on its row (R-G9).
    // The estimates and the confirmations; the parts of a debit have their own words.
    const tax = operation.kind.startsWith('tax.') && operation.kind !== 'tax.assign';
    const refused = PAYMENTS.includes(operation.kind)
      ? 'refused-payment'
      : operation.kind === CONFIRMED_INCOME
        ? 'refused-income'
        : REMOVED.includes(operation.kind)
          ? 'refused-removal'
          : operation.kind === CONFIRMED_TRANSFER
            ? 'refused-giro'
            : operation.kind === CONFIRMED_MATCH
              ? 'refused-match'
              : NEW_APARTMENT.includes(operation.kind) ||
                  CONDO.includes(operation.kind) ||
                  operation.kind === PAST_IMPORT
                ? 'refused-record'
                : TENANT_PAYMENT.includes(operation.kind)
                  ? 'refused-tenant-payment'
                  : operation.kind === TAKEOVER
                    ? 'refused-takeover'
                    : SETTINGS.includes(operation.kind)
                      ? 'refused-settings'
                      : operation.kind === 'tax.assign'
                        ? 'refused-tax-payment'
                        : tax
                          ? 'refused-tax'
                          : operation.kind === 'imu.expected'
                            ? 'refused-imu'
                            : operation.kind === 'imu.assign'
                              ? 'refused-imu-f24'
                              : 'refused-change';
    const renamedBack = renameOf(operation);
    // The refusals of the core, each with the words of this kind of operation.
    const said = (why: UndoRefusal): UndoAutomaticResult => {
      if (PERIOD.includes(operation.kind)) {
        if (why.reason === 'already-undone') return 'refused-already';
        if (why.reason === 'folder-to-check') return 'refused-folder';
        if (why.reason === 'period-closing') {
          if (why.closing === 'closing-unknown') return 'refused-closing-unknown';
          if (why.closing === 'reopen-changed') return 'refused-reopen-changed';
          // A closing with a deposit mark is not freed by «Riapri»: only the later changes go.
          return operation.kind === 'period.close' &&
            closeUndone(operation.changes) === 'undone-period-close-mark'
            ? 'refused-closing-changed-deposit'
            : 'refused-closing-changed';
        }
        // changed-since, and what is blocked or redone: another operation comes first.
        return 'refused-period-later';
      }
      if (why.reason === 'blocked') {
        // A classification with its rule is held by an outgoing of the rule changed by hand since
        // (#41: the others go with it): that change goes first. The parts of a tax, an item paid with its
        // movement or a recovery of it hold it too: the kind of the blockers says which (plan 84).
        if (operation.kind !== CONFIRMED_CLASS) return refused;
        const all = (type: string) => (why.blockers ?? []).every((b) => b.type === type);
        return all('taxPayment')
          ? 'refused-class-tax'
          : all('payable')
            ? 'refused-class-payable'
            : all('tenantRecovery')
              ? 'refused-class-recovery'
              : 'refused-class';
      }
      if (why.reason === 'deposit-marked' && TENANT_PAYMENT.includes(operation.kind)) {
        return 'refused-deposit-marked';
      }
      // A payment of a closed period is undone only once the period is open again (F5); for the
      // other kinds a closed period is no refusal of theirs, and the page says it failed.
      if (
        OWN_WORDS.has(operation.kind) &&
        (why.reason === 'closed-period' || why.reason === 'period-closing')
      ) {
        return 'refused-closed';
      }
      // Final review M2: the classes a confirmation or a rejection takes back may be in a closed period.
      if (
        why.reason === 'closed-period' &&
        (operation.kind === CONFIRMED_CLASS || operation.kind === REJECTED_MATCH)
      ) {
        return 'refused-closed';
      }
      if (why.reason === 'closed-period' && !CLOSED_SAID.includes(operation.kind)) {
        throw new Error('closed-period');
      }
      // Their own sentence for each case (R-G17, R440 point 19).
      if (OWN_WORDS.has(operation.kind)) {
        if (why.reason === 'already-undone') return 'refused-already';
        if (why.reason === 'folder-to-check') return 'refused-folder';
      }
      // Any other refusal of a classification (a later one that changed its rule, an undo
      // already made) is the ordinary one.
      return operation.kind === CONFIRMED_CLASS ? 'refused-class-change' : refused;
    };
    const before = await undoRefusal(store, operation.id);
    if (before !== undefined) return said(before);
    let movedBack = false;
    // A rename of a file (plan 76): the file goes back first; refused, nothing is written.
    if (renamedBack !== undefined) {
      // Plan 94: a file in a folder of the owners is never moved again, not even back.
      const home = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
        (a) => a.id === renamedBack.apartmentId,
      );
      if (home === undefined || !inApartmentFolder(home, renamedBack.dir)) {
        return 'refused-file-owners';
      }
      // A folder to check is known before the file moves.
      if (await writesBlocked(store)) return refused;
      const back = await store
        .moveFile(`${renamedBack.dir}/${renamedBack.to}`, `${renamedBack.dir}/${renamedBack.from}`)
        .catch(() => 'missing' as const);
      if (back === 'reserved-left') return 'refused-file-empty';
      if (back !== 'moved') return 'refused-file';
      movedBack = true;
    }
    // The record stays as it is: the file goes where the record says it is.
    const forward = async (): Promise<boolean> =>
      renamedBack === undefined ||
      (await store
        .moveFile(`${renamedBack.dir}/${renamedBack.from}`, `${renamedBack.dir}/${renamedBack.to}`)
        .catch(() => 'missing' as const)) === 'moved';
    // #41: the classes its rule wrote by itself go with the confirmation; counted before they go.
    const ruleClasses = (await ruleClassesOf(store, operation.id)).length;
    let done: Awaited<ReturnType<typeof undoByHand>>;
    try {
      done = await undoByHand(store, operation.id, who.profileId, who.clock, who.newId);
    } catch (error) {
      if (movedBack && !(await forward())) return 'refused-file-stuck';
      throw error;
    }
    if (done.status === 'refused') {
      if (movedBack && !(await forward())) return 'refused-file-stuck';
      return said(done);
    }
    if (renamedBack !== undefined) return 'undone-file';
    if (REMOVED.includes(operation.kind)) return 'undone-removal';
    if (PAYMENTS.includes(operation.kind)) return 'undone-payment';
    if (operation.kind === MANUAL_TRANSFER) return 'undone-transfer';
    if (operation.kind === CONFIRMED_TRANSFER) return 'undone-giro';
    if (operation.kind === TRANSFER_PURPOSE) return 'undone-purpose';
    if (operation.kind === CONFIRMED_CLASS) {
      return ruleClasses > 0 ? `undone-class-rule-${ruleClasses}` : 'undone-class';
    }
    if (operation.kind === EXCLUDED) return 'undone-exclusion';
    if (operation.kind === CONFIRMED_MATCH) return 'undone-match';
    if (operation.kind === REJECTED_MATCH) return 'undone-reject';
    if (operation.kind === CONFIRMED_INCOME) return 'undone-income';
    if (operation.kind === 'deposit.keep') return keepUndone(operation.changes);
    if (TENANT_PAYMENT.includes(operation.kind)) return 'undone-tenant-payment';
    if (operation.kind === TAKEOVER) return 'undone-takeover';
    if (operation.kind === 'period.close') return closeUndone(operation.changes);
    const periodUndone = PERIOD_UNDONE[operation.kind];
    if (periodUndone !== undefined) return periodUndone;
    if (operation.kind === 'apartment.create') return 'undone-apartment';
    if (
      NEW_APARTMENT.includes(operation.kind) ||
      CONDO.includes(operation.kind) ||
      operation.kind === PAST_IMPORT
    ) {
      return 'undone-record';
    }
    if (MANUAL_BILL.includes(operation.kind)) return 'undone-bill';
    if (operation.kind === DISMISS_KIND) return 'undone-dismiss';
    if (SETTINGS.includes(operation.kind)) return 'undone-settings';
    // In «Tasse e stime» the «voce» is the row, which stays: its own words.
    if (tax) return operation.kind === 'tax.confirm' ? 'undone-confirmation' : 'undone-estimate';
    // An undone creation leaves its record deleted: making it again is still making it.
    const made = operation.changes.every(
      (c) => c.before === undefined || (c.before as { deleted?: boolean }).deleted === true,
    );
    if (operation.kind === 'imu.expected') return made ? 'undone-imu-new' : 'undone-imu';
    if (operation.kind === 'imu.assign') return 'undone-imu-f24';
    if (operation.kind === 'tax.assign') {
      return made ? 'undone-tax-payment-new' : 'undone-tax-payment';
    }
    return made ? 'undone-new' : 'undone-change';
  }
  if (operation === undefined || !REGISTERED.has(operation.kind)) return 'refused';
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
  let undone;
  try {
    undone = await undoBillImport(store, after.fileHash, who.profileId, who.clock, who.newId, {
      pages,
    });
  } catch (error) {
    // Review M4: a bill of a closed period; trying again does not help, reopening does.
    if (error instanceof ClosedPeriodError) return 'refused-closed';
    throw error;
  }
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
  // An automatic registration always has its PDF; plan 87 bills without one never come here.
  const pdf = billPdf(apartment, bill);
  if (pdf === undefined) return 'undone';
  // Plan 94: a PDF filed in a folder of the owners (before plan 94) is never read or moved again.
  if (bill.folder !== undefined) return 'undone-owners';
  const { filed, inbox, fileHash } = pdf;
  try {
    // Only the PDF Robin filed goes back, never a file that had its name first (R502): read and
    // moved in one step (plan 80).
    const moved = await store.moveFiled(filed, inbox, fileHash);
    if (moved === 'moved') return 'undone';
    // Not its PDF there, or nothing, or (R502) another file at the place a bill recorded before
    // plan 80 names: the PDF may never have left Da_smistare.
    if (moved === 'not-the-file' || moved === 'missing' || moved === 'file-exists') {
      return (await holdsFile(store, inbox, fileHash)) ? 'undone' : 'undone-not-moved';
    }
    return moved === 'reserved-left' ? 'undone-empty-left' : 'undone-not-moved';
  } catch {
    // The registration is undone already: say where the PDF is, not «riprova».
    return 'undone-not-moved';
  }
}

/** The purposes of a transfer, as «Da rivedere · Movimenti» names them. */
const PURPOSES: [TransferPurpose, string][] = [
  ['saldo', 'Restituzione tra conti'],
  ['mutuo', 'Mutuo'],
  ['altro', 'Altro'],
];

/** «Cambia lo scopo» of a confirmed transfer (R-G9): one operation, undone from its own row. */
export async function changeTransferPurpose(
  store: Store,
  transferId: string,
  purpose: TransferPurpose,
  who: { profileId: string; clock: () => string; newId: () => string },
): Promise<{ ok: boolean; text: string }> {
  const result = await setTransferPurpose(
    store,
    { transferId, purpose },
    who.profileId,
    who.clock,
    who.newId,
  ).catch((error: unknown) => {
    // Written by someone else since the page was read.
    if (error instanceof StaleWriteError) return 'stale' as const;
    throw error;
  });
  if (result === 'stale') {
    return { ok: false, text: 'Non si può cambiare: il giroconto è cambiato. Ricarica la pagina.' };
  }
  if (result.status === 'changed') {
    const before = 'Quelli che Robin ha già registrato da solo restano con lo scopo di prima.';
    const pair: Record<typeof result.pair, string> = {
      'one-off': '',
      follows: `Questi due conti sono ricordati: anche i prossimi giroconti tra loro, in questo verso, si registreranno da soli con questo scopo. ${before} `,
    };
    return { ok: true, text: `Scopo cambiato. ${pair[result.pair]}Si annulla da qui.` };
  }
  if (result.status === 'unchanged') {
    return { ok: false, text: 'Il giroconto ha già questo scopo.' };
  }
  return {
    ok: false,
    text:
      result.reason === 'inconsistent-store'
        ? 'Non si può cambiare: la cartella va controllata.'
        : 'Non si può cambiare: il giroconto non c’è più o non è più confermato a mano. Ricarica la pagina.',
  };
}

export interface NotificationsInput {
  operations: readonly RecentOperation[];
  /** R562: the day of the computer, `YYYY-MM-DD`, for «Oggi» and «Ieri». */
  today: string;
  /** Resolves when done; the page is drawn again by the caller. */
  onUndo: (operationId: string) => Promise<UndoAutomaticResult>;
  /** «Cambia lo scopo» of a confirmed transfer; absent: not offered (no folder, no profile). */
  onPurpose?: (
    transferId: string,
    purpose: TransferPurpose,
  ) => Promise<{ ok: boolean; text: string }>;
  toast: (text: string) => void;
  /** Draws the page again with more operations; absent: they are all here. */
  onMore?: () => void;
  /** Review I3: the address of «Conguaglio» of an apartment on a period, for a closed one. */
  conguaglioHref?: (apartmentId: string, label: string) => string;
  /** R560: the filter the operations were read with; `NO_FILTER` when absent. */
  filter?: LogFilter;
  /**
   * Reads the page again with another filter; absent: no filters drawn. `inPanel`: chosen in the
   * panel of «Filtra» (R562), which the caller draws open again.
   */
  onFilter?: (filter: LogFilter, inPanel?: boolean) => void;
  /** R562: the panel of «Filtra» drawn open, after a choice made in it. */
  filtersOpen?: boolean;
  /** The apartments of the group and its people, for the filters. */
  choices?: {
    apartments: readonly { id: string; name: string }[];
    people: readonly { id: string; name: string }[];
  };
  /** What an undo of the chosen ones would run into (`selectionConflicts`); absent: no check. */
  onCheck?: (ids: string[]) => Promise<SelectionConflict[]>;
  /** R566: the image of who made each operation, before their name; absent: none. */
  avatarOf?: AvatarOf;
}

const UNDO_TEXT: Record<Exclude<UndoAutomaticResult, `undone-class-rule-${number}`>, string> = {
  undone: 'Registrazione annullata: il PDF è tornato in Da_smistare.',
  'undone-owners':
    'Registrazione annullata. Il PDF resta nella tua cartella delle bollette, dove era archiviato: Robin non la usa più.',
  'undone-not-moved':
    'Registrazione annullata. Il PDF non è tornato in Da_smistare da solo: spostalo tu.',
  'undone-run': 'Annullato: i movimenti tornano in Da rivedere.',
  'partial-run':
    'Annullato in parte: quello che è cambiato dopo, da cui dipendono altri dati o che è in un periodo chiuso resta com’è.',
  'refused-run':
    'Non si può annullare: è cambiato dopo, altri dati dipendono da questi movimenti, il periodo è chiuso, o la cartella va controllata.',
  'undone-change': 'Annullato: la voce è tornata com’era prima.',
  'undone-new': 'Annullato: la voce non c’è più.',
  'undone-dismiss': 'Annullato: il documento torna in Da rivedere.',
  'undone-bill':
    'Annullato. Le copie del PDF fatte da Robin, se c’erano, restano nella cartella Bollette dell’appartamento: toglile tu se non servono.',
  'undone-transfer': 'Annullato: la restituzione non c’è più.',
  'undone-giro': 'Annullato: il giroconto torna in Da rivedere.',
  'undone-purpose': 'Annullato: il giroconto ha di nuovo lo scopo di prima.',
  'undone-class':
    'Annullato: il movimento torna in Da rivedere, e le regole ricordate tornano com’erano prima.',
  'undone-exclusion': 'Annullato: il movimento non è più escluso e torna in Da rivedere.',
  'refused-class':
    'Non si può annullare: un’uscita che Robin aveva classificato con la regola ricordata qui è stata cambiata dopo (per esempio con «Cambia appartamento»). Annulla prima quella modifica da Cronologia, poi riprova.',
  'refused-class-change':
    'Non si può annullare: è già stato annullato, o l’uscita o la regola ricordata qui sono cambiate dopo. Una regola tolta va prima rimessa da qui.',
  'refused-class-payable':
    'Non si può annullare: questa uscita paga una voce di «Scadenze e pagamenti». Prima va annullato il pagamento di quella voce.',
  'refused-class-recovery':
    'Non si può annullare: questa uscita è la spesa di un recupero dagli inquilini. Prima va annullato quel recupero.',
  'refused-class-tax':
    'Non si può annullare: questa uscita è assegnata a una tassa in «Tasse e stime». Prima va tolta lì l’assegnazione («Cambia», poi «Togli l’assegnazione»).',
  'undone-settings': 'Annullato: le impostazioni sono come prima.',
  'refused-settings':
    'Non si può annullare: è già stato annullato, questa impostazione è cambiata dopo, o la cartella va controllata.',
  'undone-removal': 'Annullato: quello che era stato tolto c’è di nuovo.',
  'refused-removal':
    'Non si può annullare: è già stato annullato, al suo posto è stato scritto altro o manca quello a cui si riferiva, o la cartella va controllata.',
  'undone-file': 'Annullato: il file ha di nuovo il suo nome.',
  'refused-file':
    'Non si può annullare: c’è già un file con il nome di prima, o il file non c’è più.',
  'refused-file-owners':
    'Non si può annullare: il file è nella tua cartella di prima, che Robin non usa più. Rinominalo tu, se serve.',
  'refused-file-empty':
    'Non si può annullare: il file non è stato rinominato (forse è aperto in un altro programma). È rimasto un file vuoto con il nome di prima: toglilo tu e riprova.',
  'refused-file-stuck':
    'Non si può annullare: il file ha di nuovo il nome di prima, ma Robin ricorda quello nuovo. Rinominalo tu con il nome nuovo, o riprova più tardi.',
  'undone-record': 'Annullato: i dati sono tornati com’erano prima, o non ci sono più.',
  'undone-apartment':
    'Annullato: l’appartamento non c’è più. Le sue cartelle restano, Robin non toglie mai niente: toglile tu se non servono.',
  'undone-statement':
    'Annullato: l’estratto e i suoi movimenti non ci sono più. La copia del file in Riservato_proprietari resta: toglila tu se non serve.',
  'refused-statement':
    'Non si può annullare: è già stato annullato, dei suoi movimenti sono già confermati (prima vanno annullate quelle conferme), un altro estratto ha gli stessi movimenti, o la cartella va controllata.',
  // A person written with the takeover goes with it (plan 82); one chosen from the list stays.
  'undone-takeover': 'Annullato: chi esce è di nuovo presente come prima.',
  'refused-takeover':
    'Non si può annullare: è già stato annullato, chi entra ha già pagamenti o dati suoi, il contratto è cambiato dopo, un periodo è chiuso, o la cartella va controllata.',
  'refused-record':
    'Non si può annullare: è già stato annullato, altri dati dipendono da questo (prima vanno annullati quelli, dal più recente), è cambiato dopo, un periodo è chiuso, o la cartella va controllata.',
  'undone-tenant-payment': 'Annullato: il pagamento all’inquilino non c’è più.',
  'undone-keep': 'Annullato: la caparra non risulta più trattenuta.',
  'undone-keep-mark':
    'Annullato: la caparra non risulta più trattenuta, e il saldo segnato con lei è tolto.',
  'refused-tenant-payment':
    'Non si può annullare: è già stato annullato, altri dati dipendono da questo pagamento, è in un periodo chiuso (prima va riaperto), o la cartella va controllata.',
  'refused-deposit-marked':
    'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.',
  'undone-period-close': 'Annullato: il conguaglio è di nuovo provvisorio.',
  'undone-period-close-mark':
    'Annullato: il conguaglio è di nuovo provvisorio; il saldo segnato con la caparra è tolto.',
  'undone-period-reopen': 'Annullato: il periodo è di nuovo chiuso.',
  'undone-period-send': 'Annullato: il conguaglio risulta di nuovo da inviare.',
  'undone-period-flat-check': 'Annullato: il forfait da verificare è di nuovo da verificare.',
  'undone-period-rent-mark': 'Annullato: il canone non incassato non è più segnato.',
  'refused-period-later':
    'Non si può annullare: dopo è stata fatta un’altra operazione su questo conguaglio. Annulla prima quella, dalla più recente.',
  'refused-closing-changed':
    'Non si può annullare: i dati del periodo sono cambiati dopo la chiusura. Annulla prima in Cronologia le modifiche fatte dopo, dalla più recente, oppure riapri il conguaglio con «Riapri il conguaglio».',
  'refused-closing-changed-deposit':
    'Non si può annullare: i dati del periodo sono cambiati dopo la chiusura. Annulla prima in Cronologia le modifiche fatte dopo, dalla più recente.',
  'refused-reopen-changed':
    'Non si può annullare: i dati del periodo sono cambiati dopo la riapertura, e per questo non si richiude da qui. Annulla prima le modifiche fatte dopo, oppure chiudi di nuovo il conguaglio con «Chiudi il conguaglio».',
  'refused-closing-unknown':
    'Non si può annullare: il conguaglio ora non si calcola. Controlla i dati del periodo, poi riprova.',
  'undone-tax-payment': 'Annullato: l’uscita è assegnata come prima.',
  'undone-tax-payment-new': 'Annullato: l’uscita è senza assegnazione.',
  'refused-tax-payment':
    'Non si può annullare: è già stato annullato, l’assegnazione è stata cambiata dopo, o la cartella va controllata.',
  'undone-match':
    'Annullato: il movimento torna in Da rivedere, o con la classificazione che aveva.',
  'undone-reject': 'Annullato: la bolletta torna proposta per questo movimento.',
  'refused-match':
    'Non si può annullare: è già stato annullato, il movimento o la sua commissione sono stati usati dopo (annulla prima quelle righe: annullare «Abbinate le voci» toglie tutti gli abbinamenti di quell’apertura), il periodo è chiuso, o la cartella va controllata.',
  'undone-payment': 'Annullato: i pagamenti sono tornati com’erano prima.',
  'undone-income':
    'Annullato: i pagamenti di questo incasso non ci sono più e il movimento torna in «Da rivedere · Movimenti». Il pagante ricordato con questa conferma è tolto, o torna com’era prima.',
  'refused-income':
    'Non si può annullare: è già stato annullato, Robin ha già registrato altri incassi con il pagante ricordato qui (annulla prima quelle righe), i pagamenti sono cambiati dopo, il periodo è chiuso, o la cartella va controllata.',
  'refused-payment':
    'Non si può annullare: è già stato annullato, i pagamenti o il loro movimento sono stati cambiati o rimborsati dopo (annulla prima quelle righe), l’inquilino non ha più una presenza, il periodo è chiuso, o la cartella va controllata.',
  'refused-giro':
    'Non si può annullare: Robin gli ha collegato poi l’altro movimento, o è cambiato dopo. Lo scopo si cambia qui con «Cambia lo scopo…» nel «⋯» della riga; se non hai cambiato lo scopo, l’altro movimento si scollega dalla riga «Riconciliati i giroconti».',
  'refused-already': 'Non si può annullare: è già stato annullato.',
  'refused-closed':
    'Non si può annullare: cambierebbe un periodo di conguaglio chiuso. Prima va riaperto in «Conguaglio».',
  'refused-folder':
    'Non si può annullare: la cartella va controllata. Guarda lo stato della cartella, poi riprova.',
  'refused-change':
    'Non si può annullare: prima vanno annullate le modifiche fatte dopo su questa voce, o la cartella va controllata.',
  'undone-estimate': 'Annullato: le stime sono tornate com’erano prima.',
  'undone-confirmation':
    'Annullato: la differenza è di nuovo da confermare, o vale la conferma di prima.',
  'undone-imu': 'Annullato: l’IMU di quell’anno è tornata com’era prima.',
  'undone-imu-new': 'Annullato: l’IMU di quell’anno non c’è più.',
  'undone-imu-f24': 'Annullato: l’F24 non è più assegnato alla rata.',
  'refused-imu-f24':
    'Non si può annullare: è già stato annullato, il movimento o la regola ricordata sono cambiati dopo (una regola tolta va prima rimessa da qui), paga ora anche un’altra voce, o la cartella va controllata.',
  'refused-imu':
    'Non si può annullare: è già stato annullato, l’IMU di quell’anno è stata cambiata dopo, un F24 è stato messo sulle sue rate dopo, o la cartella va controllata.',
  'refused-tax':
    'Non si può annullare: è già stato annullato, prima va annullato quello che è stato scritto dopo sulle stesse stime o sulla stessa conferma, o la cartella va controllata.',
  'undone-empty-left':
    'Registrazione annullata. Il PDF è rimasto nella cartella della bolletta e in Da_smistare ' +
    "c'è un file vuoto con il suo nome: togli il file vuoto e sposta il PDF in Da_smistare.",
  refused:
    'Non si può annullare: forse un pagamento è già collegato a questa bolletta, o la cartella va riparata.',
};

/**
 * «Annulla» in the message of an action (R518, answer 26): its operations, newest first, with the
 * undo of Cronologia; it stops at the first refusal. What to say, and whether something changed.
 */
export async function undoAll(
  undo: (id: string) => Promise<UndoAutomaticResult>,
  ids: readonly string[],
): Promise<{ text: string; wrote: boolean }> {
  let said: UndoAutomaticResult = 'refused';
  let wrote = false;
  for (const id of [...ids].reverse()) {
    said = await undo(id);
    if (!undoWrote(said)) {
      // Review M4: the newest went back, an older one did not; the page has changed anyway.
      if (wrote) return { text: `Annullato in parte. ${undoText(said)}`, wrote };
      break;
    }
    wrote = true;
  }
  return { text: undoText(said), wrote };
}

/** What an undo says, in Cronologia and wherever else it is asked (R518). */
export function undoText(result: UndoAutomaticResult): string {
  const many = /^undone-class-rule-(\d+)$/.exec(result)?.[1];
  if (many === undefined) return UNDO_TEXT[result as keyof typeof UNDO_TEXT];
  return `${UNDO_TEXT['undone-class']} ${
    many === '1'
      ? 'Torna da classificare anche l’uscita che Robin aveva classificato con questa regola.'
      : `Tornano da classificare anche le ${many} uscite che Robin aveva classificato con questa regola.`
  }`;
}

/** Whether Cronologia can undo `ids` now: their newest, the first «Annulla» takes back (R518 I1). */
export async function canUndo(store: Store, ids: readonly string[]): Promise<boolean> {
  const newest = ids.at(-1);
  if (newest === undefined) return false;
  const rows = await recentOperations(store, ids.length + 20);
  return rows.find((row) => row.id === newest)?.undoable === true;
}

/**
 * R518 (answer 26; review I1, M5, M11): the message of an operation just made. It offers
 * «Annulla» only when Cronologia can undo it now, and then always says «Si annulla da Cronologia»
 * too (five seconds are short for a keyboard). «Annulla» gives the focus to `focus` (the button
 * goes away), undoes newest first and says how it went.
 */
export function undoToast(input: {
  show: (text: string, action?: ToastAction) => void;
  store: Store;
  undo: (id: string) => Promise<UndoAutomaticResult>;
  reload: () => void;
  focus: () => void;
}): Toast {
  const { show } = input;
  const run = (ids: readonly string[]) => (): void => {
    input.focus();
    void undoAll(input.undo, ids).then(
      ({ text, wrote }) => {
        if (wrote) input.reload();
        show(text);
      },
      () => show('Non è stato possibile annullare. Riprova tra poco.'),
    );
  };
  return (text, ids) => {
    if (ids === undefined || ids.length === 0) {
      show(text);
      return;
    }
    void canUndo(input.store, ids).then(
      (ok) =>
        ok
          ? show(text.includes('Cronologia') ? text : `${text} Si annulla anche da Cronologia.`, {
              label: 'Annulla',
              ariaLabel: 'Annulla l’operazione appena fatta',
              run: run(ids),
            })
          : show(text),
      () => show(text),
    );
  };
}

/** The journal writes dates as `YYYY-MM-DD`; the screen as `gg/mm/aaaa` (REGOLE §5). */
export const screenDates = (text: string): string =>
  text.replace(
    /\b(\d{4})-(\d{2})-(\d{2})\b/g,
    (_m, y: string, mo: string, d: string) => `${d}/${mo}/${y}`,
  );

/** An undo under way: the page is drawn again after it, its «⋯» off until it ends. */
let undoing: Promise<unknown> | undefined;

/** «X», «Y» e «Z». */
const quoted = (texts: readonly string[]): string => {
  const all = texts.map((t) => `«${screenDates(t)}»`);
  return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} e ${String(all.at(-1))}`;
};

/**
 * R560: the filters of the history, in the panel of «Filtra» since R562. A group of more than three choices besides
 * «Tutti» is a list to choose from, the others pills as the states of «Scadenze e pagamenti».
 */
function logFilters(
  filter: LogFilter,
  onFilter: (filter: LogFilter) => void,
  choices: NonNullable<NotificationsInput['choices']>,
): HTMLElement {
  const bar = el('div', 'log-filters');
  const group = (
    key: 'apartment' | 'who',
    name: string,
    options: readonly (readonly [string, string])[],
    many: boolean,
  ): void => {
    const box = el('div', 'log-filter');
    const label = el('span', 'muted', name);
    box.append(label);
    if (many) {
      const choice = el('select', 'field-input select-small');
      choice.setAttribute('aria-label', name);
      for (const [value, text] of options) {
        const option = el('option', '', text);
        option.value = value;
        choice.append(option);
      }
      choice.value = filter[key];
      choice.addEventListener('change', () => onFilter({ ...filter, [key]: choice.value }));
      box.append(choice);
    } else {
      box.setAttribute('role', 'group');
      label.id = `log-filter-${key}`;
      box.setAttribute('aria-labelledby', label.id);
      for (const [value, text] of options) {
        const chip = el('button', 'chip-toggle', text);
        chip.type = 'button';
        chip.setAttribute('aria-pressed', String(filter[key] === value));
        chip.addEventListener('click', () => onFilter({ ...filter, [key]: value }));
        box.append(chip);
      }
    }
    bar.append(box);
  };
  const named = (list: readonly { id: string; name: string }[]) =>
    list.map((item) => [item.id, item.name] as const);
  group(
    'apartment',
    'Appartamento',
    [['', 'Tutti'], ...named(choices.apartments), ['-', 'Senza appartamento']],
    choices.apartments.length > 3,
  );
  group(
    'who',
    'Chi',
    [['', 'Tutti'], ['auto', 'Robin'], ...named(choices.people)],
    1 + choices.people.length > 3,
  );
  const box = el('div', 'log-filter');
  const order = el(
    'button',
    'btn btn-small btn-secondary log-order',
    filter.order === 'new' ? 'Più recenti prima' : 'Più vecchie prima',
  );
  order.type = 'button';
  order.addEventListener('click', () =>
    onFilter({ ...filter, order: filter.order === 'new' ? 'old' : 'new' }),
  );
  box.append(el('span', 'muted', 'Ordine'), order);
  bar.append(box);
  return bar;
}

/** The name of each active part of `filter`, with the filter without it (R562). */
function activeFilters(
  filter: LogFilter,
  choices: NonNullable<NotificationsInput['choices']>,
): [string, LogFilter][] {
  const active: [string, LogFilter][] = [];
  if (filter.apartment !== '') {
    active.push([
      filter.apartment === '-'
        ? 'Senza appartamento'
        : (choices.apartments.find((a) => a.id === filter.apartment)?.name ?? 'Un appartamento'),
      { ...filter, apartment: '' },
    ]);
  }
  if (filter.who !== '') {
    active.push([
      filter.who === 'auto'
        ? 'Robin'
        : (choices.people.find((p) => p.id === filter.who)?.name ?? "Un'altra persona"),
      { ...filter, who: '' },
    ]);
  }
  if (filter.order === 'old') active.push(['Più vecchie prima', { ...filter, order: 'new' }]);
  return active;
}

/**
 * R562: «Filtra» beside the title and its panel under it, with the filters of R560. A choice
 * applies at once; the panel closes on Esc, on a press outside it and on «Chiudi».
 */
function filterMenu(
  filter: LogFilter,
  onFilter: (filter: LogFilter, inPanel?: boolean) => void,
  choices: NonNullable<NotificationsInput['choices']>,
  open: boolean,
): HTMLElement {
  const host = el('span', 'log-filter-menu');
  const count = activeFilters(filter, choices).length;
  const button = el(
    'button',
    'btn btn-small btn-secondary log-filter-open',
    count === 0 ? 'Filtra' : `Filtra (${String(count)})`,
  );
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  const panel = el('div', 'log-filter-panel');
  panel.id = 'log-filter-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Filtri');
  panel.hidden = true;
  // A press on its empty part keeps the focus in it, for Esc and for the focus leaving it.
  panel.tabIndex = -1;
  button.setAttribute('aria-controls', panel.id);
  const close = el('button', 'btn-link log-filter-close', 'Chiudi');
  close.type = 'button';
  panel.append(
    logFilters(filter, (next) => onFilter(next, true), choices),
    close,
  );
  const outside = (event: Event): void => {
    // Drawn again meanwhile: this panel is gone.
    if (!host.isConnected) document.removeEventListener('mousedown', outside, true);
    else if (!host.contains(event.target as Node | null)) hide(false);
  };
  const hide = (focus: boolean): void => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', outside, true);
    if (focus) button.focus();
  };
  const show = (focus: boolean): void => {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('mousedown', outside, true);
    if (focus) panel.querySelector<HTMLElement>('button, select')?.focus();
  };
  // WebKit does not focus a pressed button: without this the control in the open panel loses
  // the focus to nothing, the panel closes on that, and the click opens it again.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    if (panel.hidden) show(true);
    else hide(true);
  });
  close.addEventListener('click', () => hide(true));
  host.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) hide(true);
  });
  // Tab out of it closes it (review of R562).
  host.addEventListener('focusout', (event) => {
    if (!panel.hidden && !host.contains(event.relatedTarget as Node | null)) hide(false);
  });
  host.append(button, panel);
  if (open) show(false);
  return host;
}

/** R562: the active filters under the title, each with its «×». */
function filterChips(
  filter: LogFilter,
  onFilter: (filter: LogFilter) => void,
  choices: NonNullable<NotificationsInput['choices']>,
): HTMLElement | undefined {
  const active = activeFilters(filter, choices);
  if (active.length === 0) return undefined;
  const bar = el('div', 'log-chips');
  for (const [name, without] of active) {
    const chip = el('span', 'log-chip', name);
    const remove = el('button', 'log-chip-remove', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Togli il filtro: ${name}`);
    remove.addEventListener('click', () => onFilter(without));
    chip.append(remove);
    bar.append(chip);
  }
  return bar;
}

const DAY_MS = 86_400_000;
/** «Oggi», «Ieri», else «martedì 16 dicembre», with the year when not the one of `today`. */
export function dayName(day: string, today: string): string {
  const utc = (iso: string): number => {
    const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const at = utc(day);
  const now = utc(today);
  if (at === now) return 'Oggi';
  if (now - at === DAY_MS) return 'Ieri';
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(at);
}

export function renderNotifications(outlet: HTMLElement, input: NotificationsInput): void {
  const head = el('header', 'page-head');
  const text = el('div', 'page-head-text');
  text.append(
    withInfo(el('h1', '', 'Cronologia'), 'cronologia-info', [
      'Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, per giorno.',
    ]),
  );
  head.append(text);

  const section = el('section', 'home-todo log-history');
  const filter = input.filter ?? NO_FILTER;
  const { onFilter } = input;
  const choices = input.choices ?? { apartments: [], people: [] };
  const filters =
    onFilter === undefined
      ? undefined
      : filterMenu(filter, onFilter, choices, input.filtersOpen === true);
  if (filters !== undefined) head.append(filters);
  const chips = onFilter === undefined ? undefined : filterChips(filter, onFilter, choices);
  // R560: each row that can be undone has its «⋯» (Annulla, Seleziona); «Seleziona» shows a box
  // on each of them, and the chosen ones are undone together.
  const chosen = new Set<string>();
  // The time and the words of each one that can be chosen, also of those added from a conflict
  // that are not shown (filtered out, or further down).
  const known = new Map<string, { at: string; summary: string }>(
    input.operations.map((o) => [o.id, o]),
  );
  const boxes = new Map<string, HTMLInputElement>();
  // Chosen ones with no box on the page (added from a conflict), each with the rows that needed it.
  const neededBy = new Map<string, Set<string>>();
  // The «⋯» the selection started from, for «Fine».
  let startedFrom: HTMLElement | undefined;
  const undoChosen = el('button', 'log-action log-undo', 'Annulla');
  // R563: an «×» in place of the word «Fine»; the name stays «Fine».
  const done = el('button', 'log-action log-done', '×');
  done.setAttribute('aria-label', 'Fine');
  done.title = 'Fine';
  for (const b of [undoChosen, done]) b.type = 'button';
  const problem = el('p', 'field-error log-problem');
  problem.setAttribute('role', 'alert');
  const warnings = el('div', 'log-conflicts');
  warnings.setAttribute('role', 'status');
  let conflicts: readonly SelectionConflict[] = [];
  let checking = false;
  let running = false;
  // The check asked last: an older answer is not shown.
  let asked = 0;
  const count = (): void => {
    const n = chosen.size;
    // R563: the button says only «Annulla N»; its name keeps the whole words.
    undoChosen.textContent = n === 0 ? 'Annulla' : `Annulla ${String(n)}`;
    undoChosen.setAttribute(
      'aria-label',
      n === 0
        ? 'Annulla le modifiche'
        : n === 1
          ? 'Annulla 1 modifica'
          : `Annulla ${String(n)} modifiche`,
    );
    undoChosen.disabled = n === 0 || checking || conflicts.length > 0 || running;
  };
  const menus = (): HTMLButtonElement[] => [
    ...section.querySelectorAll<HTMLButtonElement>('.row-menu-button'),
  ];
  const busy = (on: boolean): void => {
    running = on;
    for (const menu of menus()) menu.disabled = on;
    count();
  };
  /** A chosen one with no box goes when no chosen row needs it any more, and so on. */
  const prune = (): void => {
    for (let again = true; again;) {
      again = false;
      for (const [id, by] of neededBy) {
        if (chosen.has(id) && [...by].some((row) => chosen.has(row))) continue;
        chosen.delete(id);
        neededBy.delete(id);
        again = true;
      }
    }
  };
  const drawConflicts = (): void => {
    warnings.replaceChildren(
      ...conflicts.map((conflict) => {
        const line = el('p', 'log-conflict');
        const name = quoted([known.get(conflict.id)?.summary ?? '']);
        if (conflict.refused === true) {
          line.append(`${name} non si può annullare ora.`);
          return line;
        }
        const { needs } = conflict;
        line.append(
          `${name} si annulla solo insieme a ${quoted(needs.map((need) => need.summary))}, ${
            needs.length === 1 ? 'fatta' : 'fatte'
          } dopo.`,
        );
        if (needs.every((need) => need.offer)) {
          const add = el('button', 'btn-link log-add', 'Aggiungi alla selezione');
          add.type = 'button';
          add.addEventListener('click', () => {
            for (const need of needs) {
              chosen.add(need.id);
              if (!known.has(need.id)) known.set(need.id, need);
              const box = boxes.get(need.id);
              if (box !== undefined) box.checked = true;
              else neededBy.set(need.id, new Set([...(neededBy.get(need.id) ?? []), conflict.id]));
            }
            // The button goes with its line: the keyboard goes on from «Fine».
            done.focus();
            changed();
          });
          line.append(' ', add);
        }
        return line;
      }),
      // What will be undone and is not shown, so nothing goes unseen.
      ...[...chosen]
        .filter((id) => !boxes.has(id))
        .map((id) =>
          el('p', 'log-conflict', `Scelta anche: ${quoted([known.get(id)?.summary ?? ''])}.`),
        ),
    );
  };
  const changed = (): void => {
    problem.textContent = '';
    prune();
    const { onCheck } = input;
    asked += 1;
    if (onCheck === undefined || chosen.size === 0) {
      checking = false;
      conflicts = [];
      drawConflicts();
      count();
      return;
    }
    const mine = asked;
    checking = true;
    drawConflicts();
    count();
    const answer = (found: readonly SelectionConflict[]): void => {
      if (mine !== asked) return;
      checking = false;
      conflicts = found;
      prune();
      drawConflicts();
      count();
    };
    // A check that fails stops nothing: the undo itself still refuses.
    onCheck([...chosen]).then(answer, () => answer([]));
  };
  const selecting = (on: boolean): void => {
    section.classList.toggle('is-selecting', on);
    undoChosen.hidden = !on;
    done.hidden = !on;
    // R562: «Annulla» and «Fine» take the place of «Filtra».
    if (filters !== undefined) filters.hidden = on;
    if (chips !== undefined) chips.hidden = on;
    for (const menu of section.querySelectorAll<HTMLElement>('.row-menu')) menu.hidden = on;
    if (!on) {
      chosen.clear();
      neededBy.clear();
      for (const box of boxes.values()) box.checked = false;
      changed();
    }
    count();
  };
  done.addEventListener('click', () => {
    selecting(false);
    (startedFrom ?? menus()[0])?.focus();
  });
  const undo = (picked: readonly string[], back: () => HTMLElement | undefined): void => {
    // Newest first by time, then id, whatever the order shown; `undoAll` takes them oldest first.
    const at = (id: string): string => known.get(id)?.at ?? '';
    const ids = [...picked].sort((a, b) =>
      at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : a < b ? -1 : a > b ? 1 : 0,
    );
    busy(true);
    problem.textContent = '';
    let undone = 0;
    const run = undoAll(
      (id) => input.onUndo(id).then((r) => ((undone += undoWrote(r) ? 1 : 0), r)),
      ids,
    );
    undoing = run;
    const refused = (text: string): void => {
      busy(false);
      back()?.focus();
      problem.textContent = text;
    };
    run
      .then(
        ({ text, wrote }) => {
          // Something changed: the page is drawn again, the message says how it went.
          if (wrote) {
            input.toast(
              undone === ids.length && undone > 1 ? `Annullate ${String(undone)} modifiche.` : text,
            );
            return;
          }
          refused(text);
        },
        () => {
          const again = 'Non è stato possibile annullare. Riprova tra poco.';
          // Some went back before the failure: the page is drawn again, so a message says it.
          if (undone > 0) {
            input.toast(`Annullato in parte. ${again}`);
            return;
          }
          refused(again);
        },
      )
      .finally(() => {
        if (undoing === run) undoing = undefined;
      });
  };
  undoChosen.addEventListener('click', () => undo([...chosen], () => undoChosen));
  if (input.operations.length === 0) {
    section.append(
      el(
        'p',
        'muted',
        filter.apartment === '' && filter.who === ''
          ? 'Ancora nessuna modifica.'
          : 'Nessuna modifica con questi filtri.',
      ),
    );
  } else {
    // Review I3: the line of each closed period whose «Annulla» is off, once.
    const seen = new Set<string>();
    for (const op of input.operations) {
      const lock = op.undoable ? op.locked : undefined;
      if (lock === undefined || seen.has(lockId(lock.label, lock.apartmentId))) continue;
      seen.add(lockId(lock.label, lock.apartmentId));
      const href = input.conguaglioHref;
      section.append(
        closedNote(
          lock.label,
          'notifications-closed-note',
          href === undefined ? undefined : (label) => href(lock.apartmentId, label),
          false,
          { id: lock.apartmentId, name: lock.apartmentName },
        ),
      );
    }
    // By day of the computer, in the order of the operations (17 Dec 2026); a plain heading each
    // (R562).
    const days = new Map<string, HTMLUListElement>();
    for (const op of input.operations) {
      const [d, m, y] = localTime(op.at).slice(0, 10).split('/');
      const day = `${String(y)}-${String(m)}-${String(d)}`;
      let list = days.get(day);
      if (list === undefined) {
        list = el('ul', 'list');
        days.set(day, list);
        section.append(el('h2', 'log-day', dayName(day, input.today)), list);
      }
      const row = el('li', 'list-row log-row');
      const body = el('span', 'list-text');
      const detail = el(
        'span',
        'list-detail',
        [op.automatic ? 'Robin' : op.who, localTime(op.at).slice(11), op.apartmentName]
          .filter((part) => part !== undefined)
          .join(' · '),
      );
      // R566: Robin's own rows have the bird of the logo.
      const { avatarOf } = input;
      if (avatarOf !== undefined) {
        detail.prepend(
          op.automatic
            ? robinFace()
            : avatarOf({ kind: 'user', id: op.whoId }, op.who, { className: 'log-avatar' }),
        );
      }
      body.append(el('span', 'list-title', screenDates(op.summary)), detail);
      const mark = el('span', `icon log-icon ${op.icon ?? 'icon-history'}`);
      mark.setAttribute('aria-hidden', 'true');
      row.append(mark, body);
      const name = screenDates(op.summary);
      const items: [string, (opener: HTMLElement) => void][] = [];
      if (op.undoable) {
        const box = el('input', 'log-check');
        box.type = 'checkbox';
        box.setAttribute('aria-label', `Scegli: ${name}`);
        if (op.locked === undefined) {
          box.addEventListener('click', () => {
            if (box.checked) chosen.add(op.id);
            else chosen.delete(op.id);
            changed();
          });
          boxes.set(op.id, box);
          row.prepend(box);
          items.push(
            ['Annulla', (button) => undo([op.id], () => button)],
            [
              'Seleziona',
              (button) => {
                startedFrom = button;
                selecting(true);
                chosen.add(op.id);
                box.checked = true;
                // The «⋯» is hidden now: the keyboard goes on from the box of its row.
                box.focus();
                changed();
              },
            ],
          );
        } else {
          // Held by a closed period: reachable and described by its line, never ticked.
          const off = lockedButton(box, op.locked.label, op.locked.apartmentId);
          off.addEventListener('click', (event) => event.preventDefault());
          row.prepend(off);
        }
      }
      const { onPurpose } = input;
      if (op.transfer !== undefined && onPurpose !== undefined) {
        const { id, purpose } = op.transfer;
        // R562: under the row, shown from its «⋯».
        const box = el('span', 'log-purpose');
        box.hidden = true;
        const choice = el('select', 'field-input select-small');
        choice.setAttribute('aria-label', `Scopo: ${name}`);
        for (const [value, label] of PURPOSES) {
          const option = el('option', '', label);
          option.value = value;
          choice.append(option);
        }
        choice.value = purpose;
        const change = el('button', 'btn btn-small btn-secondary', 'Cambia lo scopo');
        change.type = 'button';
        change.setAttribute('aria-label', `Cambia lo scopo: ${name}`);
        const problem = el('span', 'field-error');
        problem.setAttribute('role', 'alert');
        change.addEventListener('click', () => {
          change.disabled = true;
          problem.textContent = '';
          onPurpose(id, choice.value as TransferPurpose).then(
            (result) => {
              if (result.ok) {
                input.toast(result.text);
                return;
              }
              change.disabled = false;
              change.focus();
              problem.textContent = result.text;
            },
            () => {
              change.disabled = false;
              change.focus();
              problem.textContent = 'Non è stato possibile cambiare lo scopo. Riprova tra poco.';
            },
          );
        });
        let opener: HTMLElement | undefined;
        box.addEventListener('keydown', (event) => {
          if (event.key !== 'Escape') return;
          box.hidden = true;
          opener?.focus();
        });
        box.append(choice, change, problem);
        body.append(box);
        items.push([
          'Cambia lo scopo…',
          (button) => {
            opener = button;
            box.hidden = !box.hidden;
            if (!box.hidden) choice.focus();
          },
        ]);
      }
      const menu = items.length === 0 ? undefined : rowMenu(name, items);
      // At the right end of the row.
      if (menu !== undefined) row.append(menu);
      list.append(row);
    }
    if (input.operations.some((o) => o.undoable)) {
      const actions = el('span', 'log-actions');
      actions.append(undoChosen, done);
      head.append(actions);
      section.prepend(problem, warnings);
      selecting(false);
      // Drawn again while an undo is under way: not a second one at the same time.
      const pending = undoing;
      if (pending !== undefined) {
        busy(true);
        const again = (): void => busy(false);
        pending.then(again, again);
      }
    }
    const { onMore } = input;
    if (onMore !== undefined) {
      const more = el('button', 'btn btn-secondary log-more', 'Mostra altre');
      more.type = 'button';
      more.addEventListener('click', () => {
        more.disabled = true;
        onMore();
      });
      section.append(more);
    }
  }

  outlet.replaceChildren(head, ...(chips === undefined ? [] : [chips]), section);
}
