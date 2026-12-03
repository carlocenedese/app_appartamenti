/**
 * «Subentro» (Figma 14, plan 56): what the page of a tenant needs to record who takes their place,
 * the write itself, and the statement of the deposit of who leaves. Every figure is the core's.
 */
import {
  ClosedPeriodError,
  ContractSchema,
  NewerDataError,
  SettlementInputError,
  TenancySchema,
  TenantSchema,
  UnreadableRecordsError,
  addMonths,
  loadAll,
  loadDepositReturn,
  recordTakeover,
  saveTenant,
  undoOperation,
} from '@bollette/core';
import type { Cents, ISODate, Operation, Store, YearMonth } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { monthName } from './view-util';

export interface TakeoverOptions {
  outTenancyId: string;
  outName: string;
  room?: string;
  /** What who leaves pays now, to say beside the empty fields. */
  rent: Cents;
  forfait: Cents;
  /** The months the stay can end with, oldest first; never empty. */
  months: YearMonth[];
  /** Who can come in, by name. */
  people: { id: string; name: string }[];
}

export interface ExtraCharge {
  label: string;
  amount: Cents;
}

export type DepositStatement =
  | {
      state: 'computed';
      lines: ExtraCharge[];
      total: Cents;
      /** To look at, not in the total. */
      toCheck: ExtraCharge[];
      /** Recoveries that wait for their expense to be paid: not in the total. */
      waiting: number;
    }
  | {
      state: 'refused';
      text: string;
      /** A rate to write in «Impostazioni». */
      rates?: true;
      toRequest: ExtraCharge[];
    };

export interface TakeoverData {
  options?: TakeoverOptions;
  statement: DepositStatement;
}

/** The takeover that can be recorded for the tenant, if there is one. */
async function takeoverOptions(
  store: Store,
  query: { apartmentId: string; tenantId: string },
): Promise<TakeoverOptions | undefined> {
  const tenants = (await loadAll(store, 'tenant', TenantSchema)).records;
  const out = (await loadAll(store, 'tenancy', TenancySchema)).records
    .filter((t) => t.tenantId === query.tenantId && t.apartmentId === query.apartmentId)
    .sort((a, b) => (a.from < b.from ? -1 : 1))
    .at(-1);
  const name = tenants.find((t) => t.id === query.tenantId)?.name;
  if (out === undefined || name === undefined) return undefined;
  // The stay must be in exactly one contract, and not taken over already.
  const contracts = (await loadAll(store, 'contract', ContractSchema)).records.filter((c) =>
    (c.tenancyIds ?? []).includes(out.id),
  );
  const [contract] = contracts;
  if (contract === undefined || contracts.length > 1) return undefined;
  if (contract.takeovers?.some((t) => t.outTenancyId === out.id) === true) return undefined;
  // Who comes in has at least a month, inside the contract and before the end of the stay.
  const end = out.to !== undefined && out.to < contract.end ? out.to : contract.end;
  const months: YearMonth[] = [];
  for (let m = out.from; m < end; m = addMonths(m, 1)) months.push(m);
  if (months.length === 0) return undefined;
  return {
    outTenancyId: out.id,
    outName: name,
    ...(out.room === undefined ? {} : { room: out.room }),
    rent: out.monthlyRent,
    forfait: out.monthlyForfait,
    months,
    people: tenants
      .filter((t) => t.id !== query.tenantId)
      .map(({ id, name: who }) => ({ id, name: who }))
      .sort((a, b) => a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1)),
  };
}

const REFUSED: Record<string, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora il prospetto non si calcola.',
  'no-deposit': 'Nessuna caparra versata e confermata: non c’è niente da restituire.',
  'period-reopened':
    'Un periodo di questo inquilino è riaperto: il prospetto si calcola quando è di nuovo chiuso.',
  'partial-return':
    'La caparra è già stata restituita in parte: Robin non calcola quello che resta.',
  'several-stays':
    'Ci sono più presenze separate in questo appartamento: Robin non sa di quale è la caparra.',
  'no-exit': 'L’uscita non è ancora nota: manca l’ultimo mese di presenza.',
  'missing-rate': 'Manca il tasso legale di un anno della presenza.',
  'no-period': 'Nessun periodo di conguaglio comprende l’ultimo mese.',
  'ambiguous-period': 'Più periodi di conguaglio comprendono l’ultimo mese.',
  'settlement-error': 'Il conguaglio del periodo di uscita non si può calcolare ora.',
  'already-returned': 'La caparra è già stata restituita.',
};

/** The statement of the core, with the charges typed by the person (they are not stored). */
export async function depositStatement(
  store: Store,
  query: {
    apartmentId: string;
    tenantId: string;
    today: ISODate;
    extraCharges: readonly ExtraCharge[];
  },
): Promise<DepositStatement> {
  const refused = (reason: string): DepositStatement => ({
    state: 'refused',
    text: REFUSED[reason] ?? 'Il prospetto non si può calcolare ora.',
    toRequest: [],
  });
  try {
    const back = await loadDepositReturn(store, query);
    if (back.status === 'computed') {
      return {
        state: 'computed',
        lines: [...back.statement.lines],
        total: back.statement.total,
        toCheck: back.toCheck,
        waiting: back.recoveriesWaiting,
      };
    }
    const base = refused(back.reason);
    if (base.state !== 'refused') return base;
    return {
      ...base,
      ...(back.reason === 'missing-rate' ? { rates: true as const } : {}),
      toRequest: back.reason === 'already-returned' ? back.toRequest : [],
    };
  } catch (error) {
    if (error instanceof RangeError || error instanceof SettlementInputError) {
      return refused('settlement-error');
    }
    if (error instanceof UnreadableRecordsError) return refused('inconsistent-store');
    throw error;
  }
}

export async function loadTakeover(
  store: Store,
  query: { apartmentId: string; tenantId: string; today: ISODate },
): Promise<TakeoverData | undefined> {
  let options: TakeoverOptions | undefined;
  try {
    options = await takeoverOptions(store, query);
  } catch (error) {
    // The page itself says that the data cannot be read.
    if (error instanceof UnreadableRecordsError) return undefined;
    throw error;
  }
  return {
    ...(options === undefined ? {} : { options }),
    statement: await depositStatement(store, { ...query, extraCharges: [] }),
  };
}

export interface TakeoverForm {
  outTenancyId: string;
  lastMonth: YearMonth;
  /** Somebody already known, or the name of a new person. */
  who: { tenantId: string } | { name: string };
  rent: Cents;
  forfait: Cents;
  deposit?: Cents;
}

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';

/** Writes the new person (if one) and the takeover. A refusal leaves nothing written. */
export async function registerTakeover(
  io: SettlementIo,
  form: TakeoverForm,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const no = (text: string): ActionOutcome => ({ ok: false, text });
  let made: Operation | undefined;
  const takeBack = async (): Promise<void> => {
    if (made !== undefined) await undoOperation(store, made.id, profileId, clock, newId);
  };
  try {
    let tenantId: string;
    if ('tenantId' in form.who) tenantId = form.who.tenantId;
    else {
      const { name } = form.who;
      const key = (text: string): string => text.trim().toLocaleLowerCase('it');
      const known = (await loadAll(store, 'tenant', TenantSchema)).records;
      if (known.some((t) => key(t.name) === key(name))) {
        return no('C’è già una persona con questo nome: sceglila dall’elenco.');
      }
      tenantId = newId();
      made = await saveTenant(store, { id: tenantId, name }, profileId, clock, newId);
    }
    const result = await recordTakeover(
      store,
      {
        outTenancyId: form.outTenancyId,
        lastMonth: form.lastMonth,
        incoming: {
          id: newId(),
          tenantId,
          monthlyRent: form.rent,
          monthlyForfait: form.forfait,
          ...(form.deposit === undefined ? {} : { expectedDeposit: form.deposit }),
        },
      },
      profileId,
      clock,
      newId,
    );
    if (result.status === 'refused') {
      await takeBack();
      const month = result.month === undefined ? '' : ` da ${monthName(result.month)}`;
      const texts: Partial<Record<typeof result.reason, string>> = {
        'inconsistent-store': CHECK,
        'unknown-tenancy': 'Questa presenza non c’è più: ricarica la pagina.',
        'unknown-tenant': 'Questa persona non c’è più: ricarica la pagina.',
        'no-contract': 'La presenza non è in un solo contratto: il subentro non si può registrare.',
        'beds-conflict': `I posti${month} non bastano, o la camera è di un altro inquilino.`,
        'has-recoveries':
          'Una spesa da recuperare è divisa anche con chi esce, in un periodo in cui non ci sarebbe più: va prima cambiata la spesa.',
      };
      return no(texts[result.reason] ?? 'Controlla i mesi e gli importi: Robin non può salvarli.');
    }
    return {
      ok: true,
      text:
        result.status === 'saved'
          ? 'Subentro registrato. Si annulla da Notifiche.'
          : 'Nessun cambiamento da salvare.',
    };
  } catch (error) {
    const known =
      error instanceof ClosedPeriodError
        ? 'Il subentro cambia un periodo chiuso: va prima riaperto.'
        : error instanceof NewerDataError || error instanceof UnreadableRecordsError
          ? CHECK
          : undefined;
    await takeBack();
    if (known === undefined) throw error;
    return no(known);
  }
}
