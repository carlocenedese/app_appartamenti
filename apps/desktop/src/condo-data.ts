/**
 * «Condominio» of an apartment (Figma 11, plan 60): the documents and the instalments of one
 * fiscal year, as the core reads them, and the two writes of the tab.
 */
import {
  ApartmentSchema,
  CondoDocumentSchema,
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
  saveCondoDocument,
  saveCondoInstalment,
} from '@bollette/core';
import type {
  Apartment,
  Cents,
  Instalment,
  CondoCheckRow,
  CondoDifference,
  CondoDocument,
  ISODate,
  Store,
  YearMonth,
} from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';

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
  administrators: { name: string; phone?: string; email?: string }[];
  /** Recoveries above the expense they come from (R198). */
  recoveryAbove: boolean;
  /** The apartment says when its fiscal year starts: without it an instalment has no months. */
  canAddRate: boolean;
  differenceTo: NonNullable<Apartment['condoDifferenceTo']>;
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
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === apartmentId,
    );
    if (apartment === undefined) return { status: 'missing' };
    const read = await loadCondo(store, { asOf: today, apartmentId });
    const contacts = await loadContacts(store, { apartmentId, role: 'amministratore' });
    if (read.status === 'refused' || contacts.status === 'refused') {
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
    const difference = read.differences.find((d) => d.esercizio === esercizio);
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
          name: c.name,
          ...(c.phone === undefined ? {} : { phone: c.phone }),
          ...(c.email === undefined ? {} : { email: c.email }),
        })),
        recoveryAbove: read.warnings.some((w) => ids.has(w.instalmentId)),
        canAddRate: apartment.condominioStart?.day === 1,
        differenceTo: apartment.condoDifferenceTo ?? 'tenants',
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

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';
const GONE = 'Questo appartamento non è più nel gruppo: ricarica la pagina.';
const FORM =
  'Scrivi l’esercizio nello stesso modo degli altri di questo appartamento, come 2026-27 o 2026.';
const DONE = 'Si annulla da Cronologia.';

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
      return { ok: false, text: 'La quota conduttore non può superare il totale.' };
    }
    const there = (await loadAll(io.store, 'condoDocument', CondoDocumentSchema)).records.some(
      (d) => d.apartmentId === apartmentId && d.esercizio === esercizio && d.kind === kind,
    );
    if (there) {
      return {
        ok: false,
        text: `Il ${kind} ${esercizio} c’è già. Da qui non si riscrive; se è tra le ultime operazioni, in Cronologia si può annullare.`,
      };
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
    if (result.status !== 'refused') return { ok: true, text: `Documento aggiunto. ${DONE}` };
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
              : 'Controlla i valori: Robin non può salvarli.',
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
      return {
        ok: false,
        text: 'Importo rata e conguaglio insieme fanno zero: non c’è un addebito.',
      };
    }
    // The settlement keeps such an instalment out, even once paid.
    if (
      !extraordinary &&
      input.rateIndex <= input.rateCount &&
      instalmentOwnerShare({ ...rest, kind: 'condominio' } as Instalment) > input.rata
    ) {
      return {
        ok: false,
        text: 'La parte della proprietà di questa rata supera l’importo: controlla la quota dell’anno.',
      };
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
      return {
        ok: false,
        text: `La rata ${String(input.rateIndex)} dell’esercizio ${input.esercizio} c’è già.`,
      };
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
      return {
        ok: true,
        text: differs
          ? `Rata aggiunta, ma quota della proprietà o numero di rate non sono uguali alle altre dell’esercizio: il conguaglio non si calcola finché non lo sono. ${DONE}`
          : `Rata aggiunta. ${DONE}`,
      };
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
                ? 'Manca il mese in cui comincia l’esercizio del condominio di questo appartamento.'
                : 'Controlla i valori: Robin non può salvarli.',
    };
  });
