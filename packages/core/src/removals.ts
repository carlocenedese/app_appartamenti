/**
 * Removing what a person wrote by mistake (plan 63): an item typed by hand, an estimate, the IMU
 * of a year, the parts of a tax debit, a remembered rule. Each is one operation that marks the
 * record `deleted` (never off the disk), taken back with `undoOperation`; nothing is written while
 * `checkConsistency` reports a problem (R113), and no amount or name is in a summary.
 */
import { imuDependents } from './imu';
import { commitChange, writesBlocked } from './journal';
import type { Operation } from './journal';
import {
  AccountSchema,
  ApartmentSchema,
  BankTransactionSchema,
  ConsumptionSettingsSchema,
  ImuRuleSchema,
  ImuYearSchema,
  LegalRateSchema,
  MovementClassSchema,
  MovementRuleSchema,
  PayableSchema,
  TaxEstimateSchema,
  TaxPaymentSchema,
} from './model';
import type { Payable } from './model';
import { payablesRepeatedFrom } from './payable-store';
import { taxpayerOf } from './taxes';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { compareText } from './text';

const REMOVABLE = {
  payable: {
    schema: PayableSchema,
    operation: 'payable.remove',
    summary: 'Tolta una scadenza.',
  },
  taxEstimate: {
    schema: TaxEstimateSchema,
    operation: 'tax.estimate-remove',
    summary: 'Tolta una stima delle tasse.',
  },
  imuYear: {
    schema: ImuYearSchema,
    operation: 'imu.remove',
    summary: 'Tolta l’IMU di un anno.',
  },
  taxPayment: {
    schema: TaxPaymentSchema,
    operation: 'tax.assign-remove',
    summary: 'Tolta l’assegnazione di un movimento a una tassa.',
  },
  movementRule: {
    schema: MovementRuleSchema,
    operation: 'outgoing.rule-remove',
    summary: 'Tolta una regola ricordata.',
  },
  imuRule: {
    schema: ImuRuleSchema,
    operation: 'imu.rule-remove',
    summary: 'Tolta una regola ricordata.',
  },
  /** Plan 85: an apartment without its own goes back to the common ones (`consumptionThresholdsFor`). */
  consumptionSettings: {
    schema: ConsumptionSettingsSchema,
    operation: 'consumption.settings-remove',
    summary: 'Tolte delle soglie dell’allarme consumi.',
  },
  /** Plan 85: a return statement that needs it is refused again (`missing-rate`), as before it was typed. */
  legalRate: {
    schema: LegalRateSchema,
    operation: 'legal-rate.remove',
    summary: 'Tolto un tasso legale.',
  },
} as const;

export type RemovableKind = keyof typeof REMOVABLE;

export type RemoveRecordResult =
  | { status: 'removed'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-record' | 'already-paid' }
  | { status: 'refused'; reason: 'has-dependents'; recordIds: string[] };

/**
 * Removes the live record `id` of `kind` (absent or deleted: `unknown-record`). A payable that is
 * paid is `already-paid` (its payment is undone first); one a live payable was repeated from, and
 * an IMU year with an F24 on one of its rates, are `has-dependents` with their ids. A removed rule
 * classifies nothing more; what it classified stays.
 */
export async function removeRecord(
  store: Store,
  input: { kind: RemovableKind; id: string },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<RemoveRecordResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const { schema, operation: kind, summary } = REMOVABLE[input.kind];
  const before = (await loadAll<{ id: string }>(store, input.kind, schema)).records.find(
    (r) => r.id === input.id,
  );
  if (before === undefined) return { status: 'refused', reason: 'unknown-record' };
  let recordIds: string[] = [];
  let apartmentId = 'apartmentId' in before ? String(before.apartmentId) : undefined;
  if (input.kind === 'payable') {
    if (PayableSchema.parse(before).paid !== undefined) {
      return { status: 'refused', reason: 'already-paid' };
    }
    recordIds = await payablesRepeatedFrom(store, [input.id]);
  } else if (input.kind === 'imuYear') {
    const classes = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
    recordIds = imuDependents(classes, ImuYearSchema.parse(before), undefined);
  } else if (input.kind === 'taxPayment') {
    const { transactionId } = TaxPaymentSchema.parse(before);
    apartmentId = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
      (c) => c.transactionId === transactionId,
    )?.apartmentId;
  }
  if (recordIds.length > 0) return { status: 'refused', reason: 'has-dependents', recordIds };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind,
      ...(apartmentId === undefined ? {} : { apartmentId }),
      summary,
      changes: [{ path: recordPath(input.kind, input.id), before, after: undefined }],
    },
    clock,
    newId,
  );
  return { status: 'removed', operationId: operation.id };
}

const sameItem = (a: Payable, b: Payable): boolean =>
  a.previousId === undefined &&
  a.apartmentId === b.apartmentId &&
  a.kind === b.kind &&
  a.dueDate === b.dueDate &&
  a.expected === b.expected &&
  a.repeatYearly === b.repeatYearly &&
  a.taxYear === b.taxYear &&
  a.taxVoice === b.taxVoice;

const overlap = (a: { validFrom?: string; validTo?: string }, b: typeof a): boolean =>
  (a.validTo === undefined || b.validFrom === undefined || b.validFrom <= a.validTo) &&
  (b.validTo === undefined || a.validFrom === undefined || a.validFrom <= b.validTo);

/**
 * What stops the undo of a removal: sorted ids of what was written since in the place of the
 * record, or of what it points at and is no longer there. Empty for any other operation.
 */
export async function removalUndoBlockers(store: Store, operation: Operation): Promise<string[]> {
  const kind = (Object.keys(REMOVABLE) as RemovableKind[]).find(
    (k) => REMOVABLE[k].operation === operation.kind,
  );
  const was: unknown = operation.changes[0]?.before;
  if (kind === undefined || was === undefined) return [];
  const gone = async (of: 'apartment' | 'account', ids: readonly string[]): Promise<string[]> => {
    const live = new Set(
      (of === 'apartment'
        ? (await loadAll(store, 'apartment', ApartmentSchema)).records
        : (await loadAll(store, 'account', AccountSchema)).records
      ).map((r) => r.id),
    );
    return ids.filter((id) => !live.has(id));
  };
  const blockers = async (): Promise<string[]> => {
    switch (kind) {
      case 'payable': {
        const item = PayableSchema.parse(was);
        const others = (await loadAll(store, 'payable', PayableSchema)).records;
        return [
          ...(await gone('apartment', [item.apartmentId])),
          ...(item.previousId === undefined
            ? // The same item typed again (E3): there would be two.
              others.filter((p) => sameItem(p, item)).map((p) => p.id)
            : [
                // The item it was repeated from: repeated again, or removed too.
                ...others.filter((p) => p.previousId === item.previousId).map((p) => p.id),
                ...(others.some((p) => p.id === item.previousId) ? [] : [item.previousId]),
              ]),
        ];
      }
      case 'taxEstimate':
        return gone('apartment', [TaxEstimateSchema.parse(was).apartmentId]);
      case 'imuYear': {
        const year = ImuYearSchema.parse(was);
        const classes = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
        const group = (await loadAll(store, 'imuYear', ImuYearSchema)).records.filter(
          (y) => y.f24Group === year.f24Group && y.year === year.year,
        );
        return [
          ...(await gone('apartment', [year.apartmentId])),
          // An F24 assigned since would change what it was expected to be.
          ...imuDependents(classes, year, undefined),
          ...group.filter((y) => y.rates.length !== year.rates.length).map((y) => y.id),
        ];
      }
      case 'taxPayment': {
        // The same conditions `assignTaxPayment` asks.
        const { transactionId, parts, other, shares } = TaxPaymentSchema.parse(was);
        const tx = (await loadAll(store, 'transaction', BankTransactionSchema)).records.find(
          (t) => t.id === transactionId,
        );
        const cls = (await loadAll(store, 'movementClass', MovementClassSchema)).records.find(
          (c) => c.transactionId === transactionId,
        );
        const sum = parts.reduce((total, p) => total + p.amount, 0);
        const fits =
          tx !== undefined &&
          tx.booked !== false &&
          cls?.kind === 'tasse' &&
          (other !== undefined
            ? cls.imu === undefined && tx.amount < 0
            : cls.imu === undefined
              ? sum === -tx.amount
              : sum < -tx.amount);
        const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
        const of = (apartmentId: string | undefined) => {
          const a = apartments.find((x) => x.id === apartmentId);
          return a === undefined ? undefined : taxpayerOf(a);
        };
        const same =
          shares === undefined ||
          (cls?.imu !== undefined &&
            shares.every((s) => of(s.apartmentId) === of(cls.apartmentId)));
        return [
          ...(fits && same ? [] : [transactionId]),
          ...(await gone(
            'apartment',
            (shares ?? []).map((s) => s.apartmentId),
          )),
        ];
      }
      case 'movementRule': {
        const rule = MovementRuleSchema.parse(was);
        return [
          ...(await gone('account', [rule.accountId])),
          ...(await gone('apartment', [rule.apartmentId])),
          ...(await loadAll(store, 'movementRule', MovementRuleSchema)).records
            .filter(
              (r) =>
                r.accountId === rule.accountId &&
                r.direction === rule.direction &&
                r.key === rule.key &&
                overlap(r, rule),
            )
            .map((r) => r.id),
        ];
      }
      case 'consumptionSettings': {
        const { apartmentId } = ConsumptionSettingsSchema.parse(was);
        return apartmentId === undefined ? [] : gone('apartment', [apartmentId]);
      }
      case 'legalRate':
        return [];
      case 'imuRule': {
        const rule = ImuRuleSchema.parse(was);
        return [
          ...(await gone('account', [rule.accountId])),
          ...(await loadAll(store, 'imuRule', ImuRuleSchema)).records
            .filter((r) => r.accountId === rule.accountId && r.key === rule.key && overlap(r, rule))
            .map((r) => r.id),
        ];
      }
    }
  };
  return [...new Set(await blockers())].sort(compareText);
}
