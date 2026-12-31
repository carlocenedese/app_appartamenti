/**
 * «Condominio» of an apartment (Figma 11, plan 60): the documents and the instalments of one
 * fiscal year, as the core reads them, and the two writes of the tab.
 */
import {
  ApartmentSchema,
  BillSchema,
  CondoDocumentSchema,
  ContactSchema,
  StaleWriteError,
  SupplierProfileSchema,
  TRADES,
  InstalmentSchema,
  MalformedJsonError,
  NewerDataError,
  instalmentOwnerShare,
  UnreadableRecordsError,
  cents,
  documentQuotaConduttore,
  esercizioRange,
  expectedDebit,
  isFileAccessError,
  loadAll,
  loadCondo,
  loadContacts,
  ownerShareOf,
  removeContact,
  saveCondoDocument,
  saveCondoInstalment,
  saveContact,
  setProfileAutoRegister,
  suppliersOfApartment,
  writesBlocked,
} from '@bollette/core';
import type {
  Apartment,
  Bill,
  Cents,
  Instalment,
  CondoCheckRow,
  CondoDifference,
  CondoDocument,
  Contact,
  ISODate,
  Store,
  YearMonth,
} from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { undoOf } from './settlement-data';
import { TEXT } from './condo-data.text';

export interface CondoRate {
  index: number;
  extraordinary: boolean;
  from: YearMonth;
  to: YearMonth;
  dueDate: ISODate;
  rata: Cents;
  /** The owners' part of the instalment (`ownerShareOf`). */
  owner: Cents;
  previous: Cents;
  expected: Cents;
  status: CondoCheckRow['status'];
}

export interface CondoView {
  apartmentId: string;
  /** Newest first; empty: nothing written yet. */
  esercizi: string[];
  esercizio?: string;
  range?: { from: ISODate; to: ISODate };
  /** The consuntivo, else the preventivo. */
  document?: {
    kind: CondoDocument['kind'];
    total: Cents;
    tenants?: Cents;
    owner?: Cents;
    lines: NonNullable<CondoDocument['lines']>;
  };
  hasConsuntivo: boolean;
  difference?: CondoDifference;
  rates: CondoRate[];
  totals: { rata: Cents; owner: Cents; previous: Cents; expected: Cents };
  /** `others`: the names of the other live apartments it is of, as a supplier's. */
  administrators: { id: string; name: string; phone?: string; email?: string; others: string[] }[];
  /** Recoveries above the expense they come from (R198). */
  recoveryAbove: boolean;
  /** The apartment says when its fiscal year starts: without it an instalment has no months. */
  canAddRate: boolean;
  differenceTo: NonNullable<Apartment['condoDifferenceTo']>;
  /** R565: «Fornitori» at the bottom of the tab. */
  utilities: CondoUtility[];
  /** Some bill or supplier profile could not be read: «Utenze» may miss a row. */
  utilitiesIncomplete?: true;
  suppliers: CondoSupplier[];
  /** The live apartments, for «Appartamenti serviti». */
  apartments: { id: string; name: string }[];
}

/** R565: a utility of the apartment, from its bills, and how Robin reads its PDFs. */
export interface CondoUtility {
  supplier: string;
  category: Bill['category'];
  lastBill?: ISODate;
  /** The matching supplier profile: `confermato` is «fidato». */
  profile?: { id: string; status: 'bozza' | 'confermato'; autoRegister: boolean };
}

export type Trade = NonNullable<Contact['trade']>;
/** The order of the form and of the rows: «Altro» last. */
export const TRADE_ORDER = Object.keys(TRADES) as Trade[];

/** R565: a supplier typed by hand for this apartment (maintenance and other contacts). */
export interface CondoSupplier {
  id: string;
  /** A supplier saved without one (before R565) is «Altro». */
  trade: Trade;
  name: string;
  phone?: string;
  email?: string;
  notes?: string;
  apartmentIds: string[];
  /** The names of the other live apartments it serves. */
  others: string[];
}

export type CondoData =
  | { status: 'loaded'; view: CondoView }
  | { status: 'unreachable' | 'unreadable' | 'inconsistent' | 'missing' };

const sum = (values: readonly number[]): Cents => cents(values.reduce((a, b) => a + b, 0));

/** The days of `esercizio`, when the apartment says where it starts and the label is a year. */
function rangeOf(
  apartment: Apartment,
  esercizio: string,
): { from: ISODate; to: ISODate } | undefined {
  if (apartment.condominioStart === undefined) return undefined;
  try {
    return esercizioRange(esercizio, apartment.condominioStart);
  } catch {
    return undefined;
  }
}

export async function loadCondoPage(
  store: Store,
  query: { apartmentId: string; today: ISODate; esercizio?: string },
): Promise<CondoData> {
  const { apartmentId, today } = query;
  if (!(await store.list('_app')).includes('workspace.json')) return { status: 'unreachable' };
  try {
    const allApartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
    const apartment = allApartments.find((a) => a.id === apartmentId);
    if (apartment === undefined) return { status: 'missing' };
    const read = await loadCondo(store, { asOf: today, apartmentId });
    const contacts = await loadContacts(store, { apartmentId, role: 'amministratore' });
    const hired = await loadContacts(store, { apartmentId, role: 'fornitore' });
    if (read.status === 'refused' || contacts.status === 'refused' || hired.status === 'refused') {
      return { status: 'inconsistent' };
    }
    const documents = (await loadAll(store, 'condoDocument', CondoDocumentSchema)).records.filter(
      (d) => d.apartmentId === apartmentId,
    );
    const instalments = (await loadAll(store, 'instalment', InstalmentSchema)).records.filter(
      (i) => i.apartmentId === apartmentId && i.kind === 'condominio',
    );
    const esercizi = [...new Set([...documents, ...instalments].map((r) => r.esercizio))]
      .sort()
      .reverse();
    const ofToday = esercizi.find((e) => {
      const range = rangeOf(apartment, e);
      return range !== undefined && range.from <= today && today <= range.to;
    });
    const esercizio =
      query.esercizio !== undefined && esercizi.includes(query.esercizio)
        ? query.esercizio
        : (ofToday ?? esercizi[0]);
    const mine = documents.filter((d) => d.esercizio === esercizio);
    const doc =
      mine.find((d) => d.kind === 'consuntivo') ?? mine.find((d) => d.kind === 'preventivo');
    const tenants = doc === undefined ? undefined : documentQuotaConduttore(doc);
    const rates = read.rates
      .filter((r) => r.esercizio === esercizio)
      .flatMap((r): CondoRate[] => {
        const i = instalments.find((one) => one.id === r.instalmentId);
        if (i === undefined) return [];
        return [
          {
            index: i.rateIndex,
            extraordinary: r.straordinaria,
            from: i.coversFrom,
            to: i.coversTo,
            dueDate: i.dueDate,
            rata: i.rata,
            owner: ownerShareOf(i, apartment, read.recoveries),
            previous: i.conguaglioPrec,
            expected: expectedDebit(i),
            status: r.status,
          },
        ];
      });
    const range = esercizio === undefined ? undefined : rangeOf(apartment, esercizio);
    const bills = await loadAll(store, 'bill', BillSchema, { tolerant: true });
    const profiles = await loadAll(store, 'supplierProfile', SupplierProfileSchema, {
      tolerant: true,
    });
    const difference = read.differences.find((d) => d.esercizio === esercizio);
    const othersOf = (c: Contact): string[] =>
      allApartments
        .filter((a) => a.id !== apartmentId && c.apartmentIds.includes(a.id))
        .map((a) => a.name);
    const ids = new Set(instalments.filter((i) => i.esercizio === esercizio).map((i) => i.id));
    return {
      status: 'loaded',
      view: {
        apartmentId,
        esercizi,
        ...(esercizio === undefined ? {} : { esercizio }),
        ...(range === undefined ? {} : { range }),
        ...(doc === undefined
          ? {}
          : {
              document: {
                kind: doc.kind,
                total: doc.total,
                ...(tenants === undefined ? {} : { tenants, owner: cents(doc.total - tenants) }),
                lines: doc.lines ?? [],
              },
            }),
        hasConsuntivo: doc?.kind === 'consuntivo',
        ...(difference === undefined ? {} : { difference }),
        rates,
        totals: {
          rata: sum(rates.map((r) => r.rata)),
          owner: sum(rates.map((r) => r.owner)),
          previous: sum(rates.map((r) => r.previous)),
          expected: sum(rates.map((r) => r.expected)),
        },
        administrators: contacts.contacts.map((c) => ({
          id: c.id,
          name: c.name,
          ...(c.phone === undefined ? {} : { phone: c.phone }),
          ...(c.email === undefined ? {} : { email: c.email }),
          others: othersOf(c),
        })),
        recoveryAbove: read.warnings.some((w) => ids.has(w.instalmentId)),
        canAddRate: apartment.condominioStart?.day === 1,
        differenceTo: apartment.condoDifferenceTo ?? 'tenants',
        // A file of these that cannot be read leaves only «Utenze» short, and it says so.
        ...(bills.missing.length + profiles.missing.length > 0
          ? { utilitiesIncomplete: true }
          : {}),
        utilities: suppliersOfApartment(bills.records, profiles.records, apartmentId).map(
          ({ supplier, category, lastBill, profile }) => ({
            supplier,
            category,
            ...(lastBill === undefined ? {} : { lastBill: lastBill as ISODate }),
            ...(profile === undefined
              ? {}
              : {
                  profile: {
                    id: profile.id,
                    status: profile.status,
                    autoRegister: profile.autoRegister,
                  },
                }),
          }),
        ),
        suppliers: hired.contacts
          .map((c) => ({
            id: c.id,
            trade: c.trade ?? 'altro',
            name: c.name,
            ...(c.phone === undefined ? {} : { phone: c.phone }),
            ...(c.email === undefined ? {} : { email: c.email }),
            ...(c.notes === undefined ? {} : { notes: c.notes }),
            apartmentIds: c.apartmentIds,
            others: othersOf(c),
          }))
          .sort(
            (a, b) =>
              TRADE_ORDER.indexOf(a.trade) - TRADE_ORDER.indexOf(b.trade) ||
              a.name.localeCompare(b.name, 'it'),
          ),
        apartments: allApartments.map((a) => ({ id: a.id, name: a.name })),
      },
    };
  } catch (error) {
    if (
      error instanceof UnreadableRecordsError ||
      error instanceof MalformedJsonError ||
      isFileAccessError(error)
    ) {
      return { status: 'unreadable' };
    }
    throw error;
  }
}

const CHECK = TEXT.check;
const GONE = TEXT.gone;
const FORM = TEXT.form;

const orNewer = async (write: () => Promise<ActionOutcome>): Promise<ActionOutcome> => {
  try {
    return await write();
  } catch (error) {
    if (error instanceof NewerDataError) return { ok: false, text: CHECK };
    throw error;
  }
};

export interface NewCondoDocument {
  apartmentId: string;
  esercizio: string;
  kind: CondoDocument['kind'];
  total: Cents;
  tenants?: Cents;
}

/** Never over a document already there: it may carry its lines and its file. */
export const addCondoDocument = (
  io: SettlementIo,
  input: NewCondoDocument,
): Promise<ActionOutcome> =>
  orNewer(async () => {
    const { apartmentId, esercizio, kind, total, tenants } = input;
    if (tenants !== undefined && tenants > total) {
      return { ok: false, text: TEXT.tenantsAbove };
    }
    const there = (await loadAll(io.store, 'condoDocument', CondoDocumentSchema)).records.some(
      (d) => d.apartmentId === apartmentId && d.esercizio === esercizio && d.kind === kind,
    );
    if (there) {
      return { ok: false, text: TEXT.docThere(kind, esercizio) };
    }
    const result = await saveCondoDocument(
      io.store,
      {
        apartmentId,
        esercizio,
        kind,
        total,
        ...(tenants === undefined ? {} : { quotaConduttore: tenants }),
      },
      io.profileId,
      io.clock,
      io.newId,
    );
    if (result.status !== 'refused') return { ok: true, text: TEXT.docAdded };
    const { reason } = result;
    return {
      ok: false,
      text:
        reason === 'inconsistent-store'
          ? CHECK
          : reason === 'unknown-apartment'
            ? GONE
            : reason === 'esercizio-format'
              ? FORM
              : TEXT.values,
    };
  });

export interface NewCondoRate {
  apartmentId: string;
  esercizio: string;
  rateIndex: number;
  rateCount: number;
  dueDate: ISODate;
  rata: Cents;
  quotaProprieta: Cents;
  conguaglioPrec: Cents;
  extraordinary: boolean;
}

/** One ordinary instalment for each place of the year: never a second one. */
export const addCondoRate = (io: SettlementIo, input: NewCondoRate): Promise<ActionOutcome> =>
  orNewer(async () => {
    const { extraordinary, ...rest } = input;
    // No statement ever has a debit of nothing.
    if (input.rata + input.conguaglioPrec === 0) {
      return { ok: false, text: TEXT.zero };
    }
    // The settlement keeps such an instalment out, even once paid.
    if (
      !extraordinary &&
      input.rateIndex <= input.rateCount &&
      instalmentOwnerShare({ ...rest, kind: 'condominio' } as Instalment) > input.rata
    ) {
      return { ok: false, text: TEXT.ownerAbove };
    }
    const there = (await loadAll(io.store, 'instalment', InstalmentSchema)).records.some(
      (i) =>
        i.kind === 'condominio' &&
        i.apartmentId === input.apartmentId &&
        i.esercizio === input.esercizio &&
        i.rateIndex === input.rateIndex &&
        i.straordinaria !== true &&
        // Last year's settlement paid on its own takes no place (`rata` 0, R-C8).
        i.rata !== 0,
    );
    if (there && !extraordinary && input.rata !== 0) {
      return { ok: false, text: TEXT.rateThere(input.rateIndex, input.esercizio) };
    }
    const result = await saveCondoInstalment(
      io.store,
      { id: io.newId(), ...rest, ...(extraordinary ? { straordinaria: true } : {}) },
      io.profileId,
      io.clock,
      io.newId,
    );
    if (result.status !== 'refused') {
      const differs = result.status === 'saved' && result.warnings !== undefined;
      return { ok: true, text: TEXT.rateAdded(differs) };
    }
    const { reason } = result;
    return {
      ok: false,
      text:
        reason === 'inconsistent-store'
          ? CHECK
          : reason === 'unknown-apartment'
            ? GONE
            : reason === 'esercizio-format'
              ? FORM
              : reason === 'missing-condominio-start'
                ? TEXT.noStart
                : TEXT.values,
    };
  });

/** R565: «Registra da solo» of a supplier: on, its bills that pass every check register alone. */
export const setAutoRegister = (
  io: SettlementIo,
  profileId: string,
  on: boolean,
): Promise<ActionOutcome> =>
  orNewer(async () => {
    // The profile write has no gate of its own (as the rest of the tab, R113).
    if (await writesBlocked(io.store)) return { ok: false, text: CHECK };
    const profile = (
      await loadAll(io.store, 'supplierProfile', SupplierProfileSchema)
    ).records.find((p) => p.id === profileId);
    if (profile === undefined) return { ok: false, text: GONE_SUPPLIER, gone: true };
    const text = TEXT.auto(on, profile.supplier);
    if (profile.autoRegister === on) return { ok: true, text };
    try {
      const set = await setProfileAutoRegister(io.store, profile, on, io.profileId, io.clock);
      return { ok: true, text, ...undoOf(set) };
    } catch (error) {
      if (error instanceof StaleWriteError) return { ok: false, text: CHANGED };
      throw error;
    }
  });

/** R565: the view reads the tab again on this one (`gone`, `refresh`), so it asks nothing more. */
export const GONE_SUPPLIER = TEXT.goneSupplier;
const CHANGED = TEXT.changed;

export interface SupplierInput {
  /** Absent: a new one. */
  id?: string;
  trade: Trade;
  name: string;
  phone?: string;
  email?: string;
  notes?: string;
  apartmentIds: string[];
}

/** R565: «+ Aggiungi fornitore» and «Modifica»; what the form does not show stays as it was. */
export const saveSupplier = (io: SettlementIo, input: SupplierInput): Promise<ActionOutcome> =>
  orNewer(async () => {
    const before =
      input.id === undefined
        ? undefined
        : (await loadAll(io.store, 'contact', ContactSchema)).records.find(
            // One that became an administrator meanwhile is as one gone.
            (c) => c.id === input.id && c.role === 'fornitore',
          );
    if (input.id !== undefined && before === undefined)
      return { ok: false, text: GONE_SUPPLIER, gone: true };
    const { id, ...fields } = input;
    const result = await saveContact(
      io.store,
      {
        ...(before?.supplyIds === undefined ? {} : { supplyIds: before.supplyIds }),
        ...(before?.categories === undefined ? {} : { categories: before.categories }),
        ...fields,
        id: id ?? io.newId(),
        role: 'fornitore',
      },
      io.profileId,
      io.clock,
      io.newId,
    );
    if (result.status === 'unchanged') return { ok: true, text: TEXT.unchanged };
    if (result.status === 'saved') {
      return {
        ok: true,
        text: TEXT.supplierSaved(before === undefined),
        ...undoOf(result),
      };
    }
    const { reason } = result;
    return {
      ok: false,
      text:
        reason === 'inconsistent-store'
          ? CHECK
          : reason === 'unknown-apartment'
            ? TEXT.apartmentGone
            : TEXT.values,
    };
  });

/**
 * Whether no live contact `id` of `role` is there: removed meanwhile, or rewritten as the other
 * kind by the command line. «Togli» answers as for one gone and writes nothing. A folder to check
 * is left to `removeContact`, which says so.
 */
const noneOf = async (io: SettlementIo, id: string, role: Contact['role']): Promise<boolean> => {
  const mine = await loadContacts(io.store, { role });
  return mine.status === 'ok' && !mine.contacts.some((c) => c.id === id);
};

/** R565: «Togli», without asking (R82): undone from the message and from Cronologia. */
export const removeSupplier = (io: SettlementIo, id: string): Promise<ActionOutcome> =>
  orNewer(async () => {
    if (await noneOf(io, id, 'fornitore')) return { ok: false, text: GONE_SUPPLIER, gone: true };
    const result = await removeContact(io.store, id, io.profileId, io.clock, io.newId);
    if (result.status === 'removed')
      return { ok: true, text: TEXT.supplierRemoved, ...undoOf(result) };
    return result.reason === 'inconsistent-store'
      ? { ok: false, text: CHECK }
      : { ok: false, text: GONE_SUPPLIER, gone: true };
  });

export interface AdministratorInput {
  /** Absent: a new one, of `apartmentId`. */
  id?: string;
  apartmentId: string;
  name: string;
  phone?: string;
  email?: string;
}

/**
 * «+ Aggiungi amministratore» and «Modifica» of its card, as `saveSupplier`: what the form does
 * not show (the notes and the other apartments of one written by the command line) stays.
 */
export const saveAdministrator = (
  io: SettlementIo,
  input: AdministratorInput,
): Promise<ActionOutcome> =>
  orNewer(async () => {
    const { id, apartmentId, ...fields } = input;
    const before =
      id === undefined
        ? undefined
        : (await loadAll(io.store, 'contact', ContactSchema)).records.find(
            // One that became a supplier meanwhile is as one gone.
            (c) => c.id === id && c.role === 'amministratore',
          );
    if (id !== undefined && before === undefined)
      return { ok: false, text: TEXT.goneManager, gone: true };
    const result = await saveContact(
      io.store,
      {
        ...(before?.notes === undefined ? {} : { notes: before.notes }),
        ...(before?.supplyIds === undefined ? {} : { supplyIds: before.supplyIds }),
        ...(before?.categories === undefined ? {} : { categories: before.categories }),
        ...fields,
        id: id ?? io.newId(),
        role: 'amministratore',
        apartmentIds: before?.apartmentIds ?? [apartmentId],
      },
      io.profileId,
      io.clock,
      io.newId,
    );
    if (result.status === 'unchanged') return { ok: true, text: TEXT.unchanged };
    if (result.status === 'saved') {
      return { ok: true, text: TEXT.managerSaved(before === undefined), ...undoOf(result) };
    }
    const { reason } = result;
    return {
      ok: false,
      text:
        reason === 'inconsistent-store'
          ? CHECK
          : reason === 'unknown-apartment'
            ? TEXT.apartmentGone
            : TEXT.values,
    };
  });

/** «Togli» of an administrator, as `removeSupplier`: the whole contact, undone the same way. */
export const removeAdministrator = (io: SettlementIo, id: string): Promise<ActionOutcome> =>
  orNewer(async () => {
    if (await noneOf(io, id, 'amministratore'))
      return { ok: false, text: TEXT.goneManager, gone: true };
    const result = await removeContact(io.store, id, io.profileId, io.clock, io.newId);
    if (result.status === 'removed')
      return { ok: true, text: TEXT.managerRemoved, ...undoOf(result) };
    return result.reason === 'inconsistent-store'
      ? { ok: false, text: CHECK }
      : { ok: false, text: TEXT.goneManager, gone: true };
  });
