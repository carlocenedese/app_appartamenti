/**
 * «Aggiungi appartamento» (Figma 20, plan 57): writes the apartment, its account, its contract and
 * who is in each room with the commands of the core, one operation each. When one is refused what
 * was written before it is taken back, so nothing is left half done.
 */
import {
  ApartmentSchema,
  BankProfileSchema,
  InconsistentRecordError,
  NewerDataError,
  TenantSchema,
  UnreadableRecordsError,
  apartmentFolder,
  loadAll,
  saveAccount,
  saveApartment,
  saveContract,
  saveTenancy,
  saveTenant,
  settlementPeriods,
  undoOperation,
  writesBlocked,
} from '@bollette/core';
import type { Apartment, Cents, Contract, YearMonth } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { monthName } from './view-util';

export interface NewRoom {
  name: string;
  /** Absent: nobody in the room yet. */
  tenant?: {
    who: { tenantId: string } | { name: string };
    from: YearMonth;
    rent: Cents;
    forfait: Cents;
    deposit?: Cents;
  };
}

export interface NewApartment {
  name: string;
  locatore: string;
  address?: string;
  /** One for each bed, in their order. */
  rooms: NewRoom[];
  /** The month the lease year starts with (its first day). */
  startMonth: number;
  condoStartMonth?: number;
  condoDifferenceTo: NonNullable<Apartment['condoDifferenceTo']>;
  contract: Pick<Contract, 'type' | 'start' | 'end' | 'settlement'>;
  account?: { bankProfileId: string; iban?: string };
}

export interface NewApartmentChoices {
  banks: { id: string; name: string }[];
  people: { id: string; name: string }[];
}

/** The banks whose statements Robin reads and the people it knows, by name. */
export async function newApartmentChoices(
  store: SettlementIo['store'],
): Promise<NewApartmentChoices> {
  const byName = (a: { id: string; name: string }, b: { id: string; name: string }): number =>
    a.name.localeCompare(b.name, 'it') || (a.id < b.id ? -1 : 1);
  return {
    banks: (await loadAll(store, 'bankProfile', BankProfileSchema)).records
      .map((p) => ({ id: p.id, name: p.bank }))
      .sort(byName),
    people: (await loadAll(store, 'tenant', TenantSchema)).records
      .map(({ id, name }) => ({ id, name }))
      .sort(byName),
  };
}

/** A refusal with its words for the person. */
class Refusal extends Error {}

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';
const key = (text: string): string => text.trim().toLocaleLowerCase('it');

export async function createApartment(
  io: SettlementIo,
  input: NewApartment,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  const written: string[] = [];
  let writing = false;
  const no = (text: string): never => {
    throw new Refusal(text);
  };
  const refused = async (text: string): Promise<ActionOutcome> => {
    try {
      for (const id of written.reverse()) await undoOperation(store, id, ...who);
      return { ok: false, text };
    } catch {
      return { ok: false, text: `${text} Una parte è rimasta scritta: annullala da Notifiche.` };
    }
  };
  try {
    if (await writesBlocked(store)) return { ok: false, text: CHECK };
    const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
    // The folder of an apartment comes from its name: two must not share it.
    const folder = key(apartmentFolder(input.name));
    if (apartments.some((a) => key(apartmentFolder(a.name)) === folder)) {
      no('C’è già un appartamento con questo nome, o con uno che dà la stessa cartella.');
    }
    const annualitaStart = { month: input.startMonth, day: 1 };
    try {
      settlementPeriods(input.contract, annualitaStart);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      no('Il contratto finisce prima di cominciare: controlla i mesi.');
    }
    for (const { name, tenant } of input.rooms) {
      if (
        tenant !== undefined &&
        (tenant.from < input.contract.start || tenant.from > input.contract.end)
      ) {
        no(`${name}: l’inquilino entra fuori dai mesi del contratto.`);
      }
    }
    const people = (await loadAll(store, 'tenant', TenantSchema)).records;
    const seen = new Set<string>();
    for (const { tenant } of input.rooms) {
      if (tenant === undefined) continue;
      const same = 'name' in tenant.who ? key(tenant.who.name) : tenant.who.tenantId;
      if (seen.has(same)) no('La stessa persona è in due camere.');
      seen.add(same);
      if ('name' in tenant.who && people.some((p) => key(p.name) === same)) {
        no(`C’è già una persona che si chiama ${tenant.who.name}: sceglila dall’elenco.`);
      }
    }

    const apartmentId = newId();
    writing = true;
    const flat = await saveApartment(
      store,
      {
        id: apartmentId,
        name: input.name,
        locatore: input.locatore,
        ...(input.address === undefined ? {} : { address: input.address }),
        posti: input.rooms.length,
        rooms: input.rooms.map((r) => r.name),
        annualitaStart,
        ...(input.condoStartMonth === undefined
          ? {}
          : { condominioStart: { month: input.condoStartMonth, day: 1 } }),
        condoDifferenceTo: input.condoDifferenceTo,
      },
      ...who,
    );
    if (flat.status === 'refused') {
      return no(
        flat.reason === 'inconsistent-store'
          ? CHECK
          : 'Controlla i dati dell’appartamento: Robin non può salvarli.',
      );
    }
    if (flat.status !== 'unchanged') written.push(flat.operationId);

    if (input.account !== undefined) {
      const account = await saveAccount(
        store,
        { apartmentId, label: input.name, ...input.account },
        ...who,
      );
      if (account.status === 'rejected') {
        return no(
          account.reason === 'bad-iban'
            ? 'L’IBAN non è valido: controllalo.'
            : account.reason === 'iban-in-use'
              ? 'Questo IBAN è già di un altro conto.'
              : 'Questa banca non c’è più: ricarica la pagina.',
        );
      }
      if (account.status === 'saved') written.push(account.operationId);
    }

    const contractId = newId();
    const contract = await saveContract(
      store,
      { id: contractId, apartmentId, ...input.contract },
      ...who,
    );
    if (contract.status === 'refused') {
      return no(
        contract.reason === 'inconsistent-store'
          ? CHECK
          : 'Controlla i mesi del contratto: Robin non può salvarlo.',
      );
    }
    if (contract.status === 'saved') written.push(contract.operationId);

    for (const { name: room, tenant } of input.rooms) {
      if (tenant === undefined) continue;
      let tenantId: string;
      if ('tenantId' in tenant.who) tenantId = tenant.who.tenantId;
      else {
        tenantId = newId();
        const made = await saveTenant(store, { id: tenantId, name: tenant.who.name }, ...who);
        if (made !== undefined) written.push(made.id);
      }
      const stay = await saveTenancy(
        store,
        {
          id: newId(),
          apartmentId,
          tenantId,
          room,
          from: tenant.from,
          monthlyRent: tenant.rent,
          monthlyForfait: tenant.forfait,
          ...(tenant.deposit === undefined ? {} : { expectedDeposit: tenant.deposit }),
          contractId,
        },
        ...who,
      );
      if (stay.status === 'refused') {
        return no(
          stay.reason === 'beds-conflict'
            ? `${room}: i posti${stay.month === undefined ? '' : ` da ${monthName(stay.month)}`} non bastano.`
            : stay.reason === 'unknown-tenant'
              ? `${room}: questa persona non c’è più, ricarica la pagina.`
              : stay.reason === 'inconsistent-store'
                ? CHECK
                : `${room}: controlla l’inquilino, Robin non può salvarlo.`,
        );
      }
      if (stay.status === 'saved') written.push(stay.operationId);
    }
    return { ok: true, text: `${input.name} è nel gruppo. Si annulla da Notifiche.` };
  } catch (error) {
    if (error instanceof Refusal) return refused(error.message);
    if (
      error instanceof NewerDataError ||
      error instanceof UnreadableRecordsError ||
      error instanceof InconsistentRecordError
    ) {
      return refused(CHECK);
    }
    if (!writing) throw error;
    // A write stopped halfway: what it left is for the person to look at.
    return {
      ok: false,
      text: 'La scrittura si è interrotta: ricarica la pagina e, prima di riprovare, annulla da Notifiche quello che è rimasto, dal più recente.',
    };
  }
}
