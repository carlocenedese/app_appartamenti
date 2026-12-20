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
  keepDeposit,
  loadAll,
  loadDepositReturn,
  recordTakeover,
  writesBlocked,
} from '@bollette/core';
import type { Cents, ISODate, Store, Tenancy, YearMonth } from '@bollette/core';
import { MOVE_TEXTS, PERIOD_OF_STAYS, stayPeriodChange } from './apartment-new-data';
import type { PeriodChange } from './apartment-new-data';
import { CATEGORIES } from './bills';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { settlementMessage } from './movements-data';
import { closedPeriodText, monthName } from './view-util';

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

/** The core names a recovery with its id, which is not for the screen: the label of the statement, Italian as its other lines. */
const RECOVERY = 'Recupero di una spesa';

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
        // The charges typed by the person come last, with their own words; the recoveries right
        // before them (`recoveryLines`).
        lines: back.statement.lines.map((line, i, all) => {
          const typed = all.length - query.extraCharges.length;
          return i < typed && i >= typed - (back.recoveryLines ?? 0)
            ? { label: RECOVERY, amount: line.amount }
            : line;
        }),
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

const KEEP_REFUSED: Record<string, string> = {
  'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
  'no-deposit': REFUSED['no-deposit'] as string,
  'already-returned': REFUSED['already-returned'] as string,
  'future-date': 'La data non può essere dopo oggi.',
};

/**
 * «Caparra trattenuta» (#31, E6): the return at € 0,00 and the mark of what the deposit covers,
 * one operation, so «Annulla» takes both.
 */
export async function keepDepositOn(
  io: SettlementIo,
  query: { apartmentId: string; tenantId: string; today: ISODate },
  on: ISODate,
): Promise<ActionOutcome> {
  try {
    const result = await keepDeposit(io.store, { ...query, on }, io.profileId, io.clock, io.newId);
    if (result.status === 'refused') {
      return { ok: false, text: KEEP_REFUSED[result.reason] ?? 'Non si può registrare ora.' };
    }
    const said = 'Caparra registrata come restituita a € 0,00.';
    return {
      ok: true,
      text: `${said}${result.settlement === undefined ? '' : ` ${settlementMessage(result.settlement)}`} Si annulla da Cronologia.`,
      undo: [result.operationId],
    };
  } catch (error) {
    if (error instanceof ClosedPeriodError)
      return { ok: false, text: closedPeriodText(error.periodLabels) };
    if (
      error instanceof NewerDataError ||
      error instanceof UnreadableRecordsError ||
      error instanceof InconsistentRecordError
    ) {
      return { ok: false, text: CHECK };
    }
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
  /** R554: recoveries to a period the takeover makes, written with it. */
  moves?: { recoveryId: string; periodLabel: string }[];
}

// Never the id of a record: the stay or the person who comes in, not written yet, in a check.
const UNWRITTEN = 'non-ancora-scritto';

/**
 * R554: what the takeover changes in the periods, read before saving: the stays and the contract
 * as `recordTakeover` writes them. `undefined` when the form cannot be written (the save says why).
 */
export async function takeoverCheck(
  io: Pick<SettlementIo, 'store'>,
  form: TakeoverForm,
): Promise<PeriodChange | undefined> {
  const out = (await loadAll(io.store, 'tenancy', TenancySchema)).records.find(
    (t) => t.id === form.outTenancyId,
  );
  const contracts = (await loadAll(io.store, 'contract', ContractSchema)).records.filter((c) =>
    (c.tenancyIds ?? []).includes(form.outTenancyId),
  );
  const [contract] = contracts;
  if (out === undefined || contract === undefined || contracts.length > 1) return undefined;
  if (form.lastMonth < out.from || (form.end !== undefined && form.end <= form.lastMonth)) {
    return undefined;
  }
  const month = addMonths(form.lastMonth, 1);
  const incoming: Tenancy = {
    id: UNWRITTEN,
    v: 1,
    rev: 1,
    apartmentId: out.apartmentId,
    tenantId: 'tenantId' in form.who ? form.who.tenantId : UNWRITTEN,
    ...(out.room === undefined ? {} : { room: out.room }),
    from: month,
    ...(form.end === undefined ? {} : { to: form.end }),
    monthlyRent: form.rent,
    monthlyForfait: form.forfait,
  };
  return stayPeriodChange(io.store, out.apartmentId, {
    tenancies: [{ ...out, to: form.lastMonth }, incoming],
    contract: {
      ...contract,
      tenancyIds: [...(contract.tenancyIds ?? []), UNWRITTEN],
      takeovers: [
        ...(contract.takeovers ?? []),
        { month, outTenancyId: out.id, inTenancyId: UNWRITTEN },
      ].sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0)),
    },
  });
}

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';

/**
 * Writes the takeover, with the new person if one, in one operation of the core (plan 82): a
 * refusal writes nothing, and the undo takes the new person away too. An error once the write
 * started could have written part of it, so the person is told to look.
 */
export async function registerTakeover(
  io: SettlementIo,
  form: TakeoverForm,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  let writing = false;
  const no = (text: string): ActionOutcome => ({ ok: false, text });
  try {
    if (await writesBlocked(store)) return no(CHECK);
    // Recorded since the page was drawn: the core would add a second one.
    const contracts = (await loadAll(store, 'contract', ContractSchema)).records;
    if (
      contracts.some((c) => c.takeovers?.some((t) => t.outTenancyId === form.outTenancyId) === true)
    ) {
      return no('Un subentro per questa presenza c’è già: ricarica la pagina.');
    }
    const person =
      'tenantId' in form.who
        ? { tenantId: form.who.tenantId }
        : { tenantId: newId(), newTenant: { name: form.who.name } };
    writing = true;
    const result = await recordTakeover(
      store,
      {
        outTenancyId: form.outTenancyId,
        lastMonth: form.lastMonth,
        incoming: {
          id: newId(),
          ...person,
          monthlyRent: form.rent,
          monthlyForfait: form.forfait,
          ...(form.deposit === undefined ? {} : { expectedDeposit: form.deposit }),
          ...(form.end === undefined ? {} : { to: form.end }),
        },
        ...(form.moves === undefined ? {} : { moves: form.moves }),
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
        'name-taken': 'C’è già una persona con questo nome: sceglila dall’elenco.',
        'beds-conflict':
          result.code === 'tenant-overlap'
            ? `Chi entra ha già un posto in questo appartamento${month}.`
            : `I posti${month} non bastano, o la camera è di un altro inquilino.`,
        'has-recoveries':
          'Una spesa da recuperare è divisa anche con chi esce, in un periodo in cui non ci sarebbe più: va prima cambiata la spesa.',
        'period-in-use': PERIOD_OF_STAYS,
      };
      return no(
        texts[result.reason] ??
          MOVE_TEXTS[result.reason] ??
          'Controlla i mesi e gli importi: Robin non può salvarli.',
      );
    }
    return {
      ok: true,
      text:
        result.status === 'saved'
          ? 'Subentro registrato. Si annulla da Cronologia.'
          : 'Nessun cambiamento da salvare.',
    };
  } catch (error) {
    if (error instanceof ClosedPeriodError) {
      return no(closedPeriodText(error.periodLabels));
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
