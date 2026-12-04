/**
 * «Subentro» (Figma 14, plan 56): what the page of a tenant needs to record who takes their place,
 * the write itself, and the statement of the deposit of who leaves. Every figure is the core's.
 */
import {
  ClosedPeriodError,
  ContractSchema,
  InconsistentRecordError,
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
  writesBlocked,
} from '@bollette/core';
import type { Cents, ISODate, Operation, Store, YearMonth } from '@bollette/core';
import { CATEGORIES } from './bills';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { monthName } from './view-util';

export interface TakeoverOptions {
  outTenancyId: string;
  outName: string;
  room?: string;
  /** The months who comes in can end with, oldest first: up to the end of the contract. */
  ends: YearMonth[];
  /** Who leaves has no end written: who comes in may have none. */
  openEnd: boolean;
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
      /** «Luce: novembre 2025», the months not in the conguaglio. */
      missing: string[];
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
  /** Only of who leaves. */
  statement?: DepositStatement;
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
  // Who comes in has at least a month inside the contract; an exit already written stays.
  const months: YearMonth[] = [];
  for (let m = out.from; m < contract.end; m = addMonths(m, 1)) {
    if (out.to === undefined || m <= out.to) months.push(m);
  }
  const [first] = months;
  if (first === undefined) return undefined;
  const ends: YearMonth[] = [];
  for (let m = addMonths(first, 1); m <= contract.end; m = addMonths(m, 1)) ends.push(m);
  return {
    outTenancyId: out.id,
    outName: name,
    ...(out.room === undefined ? {} : { room: out.room }),
    rent: out.monthlyRent,
    forfait: out.monthlyForfait,
    ends,
    openEnd: out.to === undefined,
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

/** The core names a recovery with its id, which is not for the screen. */
const named = ({ label, amount }: ExtraCharge): ExtraCharge => ({
  label: label.startsWith('Recupero ') ? 'Recupero di una spesa' : label,
  amount,
});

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
        // The charges typed by the person come last, with their own words.
        lines: back.statement.lines.map((line, i, all) =>
          i < all.length - query.extraCharges.length ? named(line) : line,
        ),
        total: back.statement.total,
        toCheck: back.toCheck,
        waiting: back.recoveriesWaiting,
        missing: back.missing.map(
          (m) => `${CATEGORIES[m.category][0]}: ${m.months.map(monthName).join(', ')}`,
        ),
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
  leaving: boolean,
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
    ...(leaving
      ? { statement: await depositStatement(store, { ...query, extraCharges: [] }) }
      : {}),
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
  /** The last month of who comes in; none. */
  end?: YearMonth;
}

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';

/**
 * Writes the new person (if one) and the takeover. A refusal, or an error before anything of the
 * takeover is written, takes the person back; another error could have written part of it, so
 * nothing is touched and the person is told.
 */
export async function registerTakeover(
  io: SettlementIo,
  form: TakeoverForm,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  let made: Operation | undefined;
  let writing = false;
  const no = async (text: string): Promise<ActionOutcome> => {
    if (made === undefined) return { ok: false, text };
    try {
      await undoOperation(store, made.id, profileId, clock, newId);
      return { ok: false, text };
    } catch {
      return { ok: false, text: `${text} Il nome nuovo resta fra le persone conosciute.` };
    }
  };
  try {
    if (await writesBlocked(store)) return await no(CHECK);
    // Recorded since the page was drawn: the core would add a second one.
    const contracts = (await loadAll(store, 'contract', ContractSchema)).records;
    if (
      contracts.some((c) => c.takeovers?.some((t) => t.outTenancyId === form.outTenancyId) === true)
    ) {
      return await no('Un subentro per questa presenza c’è già: ricarica la pagina.');
    }
    let tenantId: string;
    if ('tenantId' in form.who) tenantId = form.who.tenantId;
    else {
      const { name } = form.who;
      const key = (text: string): string => text.trim().toLocaleLowerCase('it');
      const known = (await loadAll(store, 'tenant', TenantSchema)).records;
      if (known.some((t) => key(t.name) === key(name))) {
        return await no('C’è già una persona con questo nome: sceglila dall’elenco.');
      }
      tenantId = newId();
      writing = true;
      made = await saveTenant(store, { id: tenantId, name }, profileId, clock, newId);
    }
    writing = true;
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
          ...(form.end === undefined ? {} : { to: form.end }),
        },
      },
      profileId,
      clock,
      newId,
    );
    if (result.status === 'refused') {
      const month = result.month === undefined ? '' : ` da ${monthName(result.month)}`;
      const texts: Partial<Record<typeof result.reason, string>> = {
        'inconsistent-store': CHECK,
        'unknown-tenancy': 'Questa presenza non c’è più: ricarica la pagina.',
        'unknown-tenant': 'Questa persona non c’è più: ricarica la pagina.',
        'no-contract': 'La presenza non è in un solo contratto: il subentro non si può registrare.',
        'end-required': 'Scegli l’ultimo mese di chi entra.',
        'same-tenant': 'Chi entra è la stessa persona che esce.',
        'beds-conflict':
          result.code === 'tenant-overlap'
            ? `Chi entra ha già un posto in questo appartamento${month}.`
            : `I posti${month} non bastano, o la camera è di un altro inquilino.`,
        'has-recoveries':
          'Una spesa da recuperare è divisa anche con chi esce, in un periodo in cui non ci sarebbe più: va prima cambiata la spesa.',
      };
      return await no(
        texts[result.reason] ?? 'Controlla i mesi e gli importi: Robin non può salvarli.',
      );
    }
    return {
      ok: true,
      text:
        result.status === 'saved'
          ? 'Subentro registrato. Si annulla da Notifiche.'
          : 'Nessun cambiamento da salvare.',
    };
  } catch (error) {
    if (error instanceof ClosedPeriodError) {
      return no('Il subentro cambia un periodo chiuso: va prima riaperto.');
    }
    if (
      error instanceof NewerDataError ||
      error instanceof UnreadableRecordsError ||
      error instanceof InconsistentRecordError
    ) {
      return no(CHECK);
    }
    if (!writing) throw error;
    return {
      ok: false,
      text: 'La scrittura si è interrotta: ricarica la pagina e guarda che cosa c’è prima di riprovare.',
    };
  }
}
