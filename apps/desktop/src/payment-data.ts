/**
 * The rent payments a person writes or corrects (plan 66): what the panels need, read from the
 * records, and the writes. The core computes and checks; here are the words.
 */
import {
  ClosedPeriodError,
  ContractSchema,
  PaymentSchema,
  TenancySchema,
  TenantSchema,
  addMonths,
  correctPayment,
  detachPayment,
  loadAll,
  recordManualPayment,
  withContractEnds,
} from '@bollette/core';
import { closedLocks, lockOf } from './closed-lock';
import { closedPeriodText } from './view-util';
import type { Cents, ISODate, Store, YearMonth } from '@bollette/core';
import { undoOf } from './settlement-data';
import type { ActionOutcome, SettlementIo } from './settlement-data';

/** Who a rent can be of, with the months of their stays, latest first. */
export interface Payer {
  id: string;
  name: string;
  months: YearMonth[];
  /** Rent plus forfait of the stay of each month: what «Registra un pagamento» proposes. */
  due?: Partial<Record<YearMonth, Cents>>;
  /** R548: the deposit expected from them («Caparra attesa» of the latest stay that has one). */
  deposit?: Cents;
}

/** A confirmed rent received. */
export interface RentPayment {
  id: string;
  tenantId: string;
  month: YearMonth;
  date: ISODate;
  amount: Cents;
  /** On a movement of a statement, which more payments may share. */
  onMovement: boolean;
  /** Review I3: the closed period that counted it; read only until that is reopened. */
  locked?: string;
}

export interface PaymentsData {
  payers: Payer[];
  payments: RentPayment[];
}

export async function loadPayments(
  store: Store,
  query: { apartmentId: string; today: ISODate },
): Promise<PaymentsData> {
  const [tenants, tenancies, payments, locks, contracts] = await Promise.all([
    loadAll(store, 'tenant', TenantSchema),
    loadAll(store, 'tenancy', TenancySchema),
    loadAll(store, 'payment', PaymentSchema),
    closedLocks(store),
    loadAll(store, 'contract', ContractSchema),
  ]);
  // A rent may be paid ahead: a year of months for a stay without an end.
  const far = addMonths(query.today.slice(0, 7) as YearMonth, 12);
  // R558, as «Affitti» (`tenantReminder`): a month asks what the earliest stay present in it asks,
  // each stay without an end ended with its contract; a room changed within a month is not paid
  // twice. A month past every contract end (paid ahead) falls back to the stay as written.
  const byStart = <T extends { from: YearMonth; id: string }>(a: T, b: T): number =>
    a.from < b.from ? -1 : a.from > b.from ? 1 : a.id < b.id ? -1 : 1;
  const stays = [...tenancies.records].sort(byStart);
  const ended = withContractEnds(tenancies.records, contracts.records).sort(byStart);
  const endOf = (s: { to?: YearMonth }): YearMonth =>
    s.to !== undefined && s.to < far ? s.to : far;
  const payers = tenants.records.flatMap((t): Payer[] => {
    const months = new Set<YearMonth>();
    const due: Partial<Record<YearMonth, Cents>> = {};
    let deposit: { from: YearMonth; amount: Cents } | undefined;
    for (const s of stays) {
      if (s.tenantId !== t.id || s.apartmentId !== query.apartmentId) continue;
      // As `depositChecks`: the latest stay that says it.
      if (s.expectedDeposit !== undefined && (deposit === undefined || s.from > deposit.from)) {
        deposit = { from: s.from, amount: s.expectedDeposit };
      }
      for (let m = s.from; m <= endOf(s); m = addMonths(m, 1)) months.add(m);
    }
    for (const s of [...ended, ...stays]) {
      if (s.tenantId !== t.id || s.apartmentId !== query.apartmentId) continue;
      for (let m = s.from; m <= endOf(s); m = addMonths(m, 1)) {
        due[m] ??= (s.monthlyRent + s.monthlyForfait) as Cents;
      }
    }
    return months.size === 0
      ? []
      : [
          {
            id: t.id,
            name: t.name,
            months: [...months].sort().reverse(),
            due,
            ...(deposit === undefined ? {} : { deposit: deposit.amount }),
          },
        ];
  });
  return {
    payers: payers.sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1)),
    payments: payments.records
      .filter(
        (p) =>
          p.apartmentId === query.apartmentId && p.confirmed && p.kind === 'canone' && p.amount > 0,
      )
      .map((p) => {
        const month = p.forMonth ?? (p.date.slice(0, 7) as YearMonth);
        const locked = lockOf(locks, query.apartmentId, `payment/${p.id}`, {
          from: month,
          to: month,
        });
        return {
          id: p.id,
          tenantId: p.tenantId,
          month,
          date: p.date,
          amount: p.amount,
          onMovement: p.transactionId !== undefined,
          ...(locked === undefined ? {} : { locked }),
        };
      })
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1)),
  };
}

/** A rent of `forMonth`, or (R548) with `kind` `caparra` the deposit, of no month. */
export type NewPayment = {
  tenantId: string;
  date: ISODate;
  amount: Cents;
  note?: string;
} & ({ forMonth: YearMonth; kind?: never } | { kind: 'caparra'; forMonth?: never });

export interface PaymentCorrection {
  paymentId: string;
  tenantId: string;
  parts: { forMonth: YearMonth; amount: Cents }[];
  reason: string;
  from: { tenantId: string; month: YearMonth };
}

const CHANGED = 'I dati sono cambiati: apri di nuovo la pagina e riprova.';
const REFUSED: Record<string, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'unknown-apartment': CHANGED,
  'unknown-tenant': CHANGED,
  'unknown-payment': CHANGED,
  'no-presence': 'Questo inquilino non ha una presenza nell’appartamento.',
  'future-date': 'La data non può essere dopo oggi.',
  'already-recorded': 'Questo pagamento è già registrato, uguale in tutto.',
  unchanged: 'Non è cambiato niente: scegli un altro inquilino o un altro mese.',
  'sum-mismatch': CHANGED,
  'closed-period':
    'Uno dei mesi è in un conguaglio chiuso: riapri il periodo prima di cambiare questo pagamento.',
  'has-refund':
    'In quel mese c’è un rimborso di affitto che resterebbe senza il suo pagamento: annulla prima il rimborso.',
  'has-other-parts':
    'Lo stesso bonifico paga anche una caparra, un conguaglio o altro: non si può staccare da qui.',
};
const AGAIN = 'Non è stato possibile salvare. Riprova tra poco.';

async function outcome(
  write: Promise<{ status: string; reason?: string }>,
  done: string,
): Promise<ActionOutcome> {
  try {
    const result = await write;
    return result.status === 'refused'
      ? { ok: false, text: REFUSED[result.reason ?? ''] ?? AGAIN }
      : { ok: true, text: `${done} Si annulla da Cronologia.`, ...undoOf(result) };
  } catch (error) {
    if (error instanceof ClosedPeriodError) {
      return { ok: false, text: closedPeriodText(error.periodLabels) };
    }
    throw error;
  }
}

export async function registerPayment(
  io: SettlementIo,
  apartmentId: string,
  payment: NewPayment,
  today: ISODate,
): Promise<ActionOutcome> {
  const write = recordManualPayment(
    io.store,
    { ...payment, apartmentId, today },
    io.profileId,
    io.clock,
    io.newId,
  );
  const done = await outcome(
    write,
    payment.kind === 'caparra' ? 'Caparra registrata.' : 'Pagamento registrato.',
  );
  if (done.ok) return done;
  // A write that threw has its words from `outcome` already.
  const result = await write.catch(() => undefined);
  if (result?.status !== 'refused' || result.reason !== 'deposit-recorded') return done;
  const name = (await loadAll(io.store, 'tenant', TenantSchema)).records.find(
    (t) => t.id === payment.tenantId,
  )?.name;
  return { ok: false, text: `La caparra di ${name ?? 'questo inquilino'} è già registrata.` };
}

export const correctRent = (io: SettlementIo, input: PaymentCorrection): Promise<ActionOutcome> =>
  outcome(correctPayment(io.store, input, io.profileId, io.clock, io.newId), 'Pagamento corretto.');

export const detachRent = (
  io: SettlementIo,
  payment: RentPayment,
  reason: string,
): Promise<ActionOutcome> =>
  outcome(
    detachPayment(
      io.store,
      {
        paymentId: payment.id,
        reason,
        from: { tenantId: payment.tenantId, month: payment.month },
      },
      io.profileId,
      io.clock,
      io.newId,
    ),
    payment.onMovement ? 'Il movimento torna in Da rivedere.' : 'Pagamento tolto.',
  );
