/**
 * «Aggiungi appartamento» (Figma 20, plan 57): writes the apartment, its account, its contract and
 * who is in each room with the commands of the core, one operation each. When one is refused what
 * was written before it is taken back, so nothing is left half done.
 */
import {
  ApartmentSchema,
  BankProfileSchema,
  ContractSchema,
  InconsistentRecordError,
  NewerDataError,
  TenancySchema,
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
    /** Absent: until the end of the contract. */
    to?: YearMonth;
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

export const CHECK = 'La cartella va controllata: per ora non si può scrivere.';
const key = (text: string): string => text.trim().toLocaleLowerCase('it');
export const no = (text: string): never => {
  throw new Refusal(text);
};
// The last month of a stay: not before the first, not after the contract.
const lastMonth = (room: string, from: YearMonth, to: YearMonth, end: YearMonth): void => {
  if (to < from) no(`${room}: l’ultimo mese viene prima del primo.`);
  if (to > end) no(`${room}: l’ultimo mese è dopo la fine del contratto.`);
};
// Two rooms with one name would make a tenant's room ambiguous.
const sameRooms = (names: string[]): void => {
  if (new Set(names.map(key)).size !== names.length)
    no('Due camere hanno lo stesso nome: cambiane uno.');
};

/**
 * Runs `body`, which writes one operation at a time and says each with `wrote`. A refusal (`no`)
 * takes back what was written before it, newest first, so nothing is left half done.
 */
export async function undoable(
  io: SettlementIo,
  body: (wrote: (operationId: string) => void, started: () => void) => Promise<string>,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const written: string[] = [];
  let writing = false;
  const refused = async (text: string): Promise<ActionOutcome> => {
    try {
      for (const id of written.reverse()) await undoOperation(store, id, profileId, clock, newId);
      return { ok: false, text };
    } catch {
      return { ok: false, text: `${text} Una parte è rimasta scritta: annullala da Notifiche.` };
    }
  };
  try {
    if (await writesBlocked(store)) return { ok: false, text: CHECK };
    return {
      ok: true,
      text: await body(
        (id) => written.push(id),
        () => {
          writing = true;
        },
      ),
    };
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

export async function createApartment(
  io: SettlementIo,
  input: NewApartment,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  return undoable(io, async (wrote, started) => {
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
    sameRooms(input.rooms.map((r) => r.name));
    for (const { name, tenant } of input.rooms) {
      if (
        tenant !== undefined &&
        (tenant.from < input.contract.start || tenant.from > input.contract.end)
      ) {
        no(`${name}: l’inquilino entra fuori dai mesi del contratto.`);
      }
      if (tenant?.to !== undefined) lastMonth(name, tenant.from, tenant.to, input.contract.end);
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
    started();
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
    if (flat.status !== 'unchanged') wrote(flat.operationId);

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
      if (account.status === 'saved') wrote(account.operationId);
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
    if (contract.status === 'saved') wrote(contract.operationId);

    for (const { name: room, tenant } of input.rooms) {
      if (tenant === undefined) continue;
      let tenantId: string;
      if ('tenantId' in tenant.who) tenantId = tenant.who.tenantId;
      else {
        tenantId = newId();
        const made = await saveTenant(store, { id: tenantId, name: tenant.who.name }, ...who);
        if (made !== undefined) wrote(made.id);
      }
      const stay = await saveTenancy(
        store,
        {
          id: newId(),
          apartmentId,
          tenantId,
          room,
          from: tenant.from,
          ...(tenant.to === undefined ? {} : { to: tenant.to }),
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
      if (stay.status === 'saved') wrote(stay.operationId);
    }
    return `${input.name} è nel gruppo. Si annulla da Notifiche.`;
  });
}

/** What «Modifica» may change (plan 69): the name stays, it names the folder. */
export interface ApartmentEdit {
  address?: string;
  locatore: string;
  /** One name per bed, in their order. */
  rooms: string[];
  startMonth: number;
  condoStartMonth?: number;
  condoDifferenceTo: NonNullable<Apartment['condoDifferenceTo']>;
  contract: Pick<Contract, 'type' | 'start' | 'end' | 'settlement'>;
  /** New beds or a new start of the lease year change every settlement: said yes to. */
  confirmed: boolean;
}

export interface EditChoices extends NewApartmentChoices {
  apartment: Omit<ApartmentEdit, 'contract' | 'confirmed'> & { id: string; name: string };
  /** The latest contract (by first month), the one «Modifica» corrects. */
  contract?: Pick<Contract, 'id' | 'type' | 'start' | 'end' | 'settlement'>;
  /** Rooms with a stay: they stay, with their name. */
  busyRooms: string[];
}

const liveContracts = async (store: SettlementIo['store'], apartmentId: string) =>
  (await loadAll(store, 'contract', ContractSchema)).records
    .filter((c) => c.apartmentId === apartmentId)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));

/** The saved values of the apartment for its form; `undefined` for one that is not there. */
export async function editChoices(
  store: SettlementIo['store'],
  apartmentId: string,
): Promise<EditChoices | undefined> {
  const a = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (x) => x.id === apartmentId,
  );
  if (a === undefined) return undefined;
  const contract = (await liveContracts(store, apartmentId)).at(-1);
  const rooms = a.rooms ?? Array.from({ length: a.posti }, (_, i) => `camera ${String(i + 1)}`);
  const busy = new Set(
    (await loadAll(store, 'tenancy', TenancySchema)).records
      .filter((t) => t.apartmentId === apartmentId)
      .map((t) => t.room),
  );
  return {
    ...(await newApartmentChoices(store)),
    apartment: {
      id: a.id,
      name: a.name,
      ...(a.address === undefined ? {} : { address: a.address }),
      locatore: a.locatore,
      rooms,
      startMonth: a.annualitaStart.month,
      ...(a.condominioStart === undefined ? {} : { condoStartMonth: a.condominioStart.month }),
      condoDifferenceTo: a.condoDifferenceTo ?? 'owner',
    },
    ...(contract === undefined
      ? {}
      : {
          contract: {
            id: contract.id,
            type: contract.type,
            start: contract.start,
            end: contract.end,
            settlement: contract.settlement,
          },
        }),
    busyRooms: rooms.filter((r) => busy.has(r)),
  };
}

/**
 * Saves «Modifica» (plan 69): the apartment, then its latest contract, from what is stored, so
 * the fields the form does not show stay. A refusal takes back what was written.
 * shortcut: a saved address or condominium year cannot be emptied (the core keeps what a patch
 * leaves out), so an empty field is refused; add a way to clear them when someone needs it.
 */
export async function saveApartmentEdit(
  io: SettlementIo,
  apartmentId: string,
  input: ApartmentEdit,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  let changed = false;
  const out = await undoable(io, async (wrote, started) => {
    const annualitaStart = { month: input.startMonth, day: 1 };
    try {
      settlementPeriods(input.contract, annualitaStart);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      no('Il contratto finisce prima di cominciare: controlla i mesi.');
    }
    sameRooms(input.rooms);
    const saved = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === apartmentId,
    );
    if (saved?.address !== undefined && input.address === undefined) {
      no('Per ora l’indirizzo non si toglie: scrivine uno nuovo.');
    }
    if (saved?.condominioStart !== undefined && input.condoStartMonth === undefined) {
      no('Per ora l’esercizio del condominio non si toglie: scegli il mese.');
    }
    started();
    const flat = await saveApartment(
      store,
      {
        id: apartmentId,
        locatore: input.locatore,
        ...(input.address === undefined ? {} : { address: input.address }),
        posti: input.rooms.length,
        rooms: input.rooms,
        annualitaStart,
        ...(input.condoStartMonth === undefined
          ? {}
          : { condominioStart: { month: input.condoStartMonth, day: 1 } }),
        condoDifferenceTo: input.condoDifferenceTo,
      },
      ...who,
      { confirmed: input.confirmed },
    );
    if (flat.status === 'refused') {
      return no(
        flat.reason === 'needs-confirmation'
          ? 'Posti letto e inizio dell’annualità cambiano ogni conguaglio: spunta la conferma e salva di nuovo.'
          : flat.reason === 'rooms-in-use'
            ? `${flat.rooms.join(', ')} ha un inquilino: non si toglie e non cambia nome.`
            : flat.reason === 'beds-conflict'
              ? `I posti${flat.month === undefined ? '' : ` da ${monthName(flat.month)}`} non bastano per gli inquilini.`
              : flat.reason === 'inconsistent-store'
                ? CHECK
                : 'Controlla i dati dell’appartamento: Robin non può salvarli.',
      );
    }
    if (flat.status !== 'unchanged') {
      wrote(flat.operationId);
      changed = true;
    }
    const stored = (await liveContracts(store, apartmentId)).at(-1);
    // The fields the form does not show stay; the rent history and the takeovers have their own writes.
    const kept = Object.fromEntries(
      Object.entries(stored ?? {}).filter(
        ([field]) => !['v', 'rev', 'rent', 'takeovers', 'deleted'].includes(field),
      ),
    ) as Omit<Contract, 'v' | 'rev' | 'rent' | 'takeovers' | 'deleted'>;
    const contract = await saveContract(
      store,
      { ...kept, id: stored?.id ?? newId(), apartmentId, ...input.contract },
      ...who,
    );
    if (contract.status === 'refused') {
      return no(
        contract.reason === 'inconsistent-store'
          ? CHECK
          : contract.reason === 'rent-outside-contract'
            ? 'Ci sono canoni scritti fuori dai nuovi mesi del contratto: correggili prima.'
            : 'Controlla i mesi del contratto: Robin non può salvarlo.',
      );
    }
    if (contract.status === 'saved') {
      wrote(contract.operationId);
      changed = true;
    }
    return 'Modifiche salvate. Si annullano da Notifiche.';
  });
  return out.ok && !changed
    ? { ok: true, text: 'Niente da salvare: i dati sono già questi.' }
    : out;
}

/** «Aggiungi inquilino» (plan 69): one person into one room, from a month of a contract. */
export async function addTenant(
  io: SettlementIo,
  apartmentId: string,
  stay: { room: string } & NonNullable<NewRoom['tenant']>,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  return undoable(io, async (wrote, started) => {
    const contract = (await liveContracts(store, apartmentId))
      .filter((c) => c.start <= stay.from && stay.from <= c.end)
      .at(-1);
    if (contract === undefined) return no('Il primo mese è fuori dai contratti dell’appartamento.');
    if (stay.to !== undefined) lastMonth(stay.room, stay.from, stay.to, contract.end);
    const people = (await loadAll(store, 'tenant', TenantSchema)).records;
    const fresh = 'name' in stay.who ? stay.who.name : undefined;
    if (fresh !== undefined && people.some((p) => key(p.name) === key(fresh))) {
      no(`C’è già una persona che si chiama ${fresh}: sceglila dall’elenco.`);
    }
    started();
    let tenantId: string;
    let name: string;
    if ('tenantId' in stay.who) {
      tenantId = stay.who.tenantId;
      name = people.find((p) => p.id === tenantId)?.name ?? 'L’inquilino';
    } else {
      tenantId = newId();
      name = stay.who.name;
      const made = await saveTenant(store, { id: tenantId, name }, ...who);
      if (made !== undefined) wrote(made.id);
    }
    const saved = await saveTenancy(
      store,
      {
        id: newId(),
        apartmentId,
        tenantId,
        room: stay.room,
        from: stay.from,
        ...(stay.to === undefined ? {} : { to: stay.to }),
        monthlyRent: stay.rent,
        monthlyForfait: stay.forfait,
        ...(stay.deposit === undefined ? {} : { expectedDeposit: stay.deposit }),
        contractId: contract.id,
      },
      ...who,
    );
    if (saved.status === 'refused') {
      return no(
        saved.reason === 'beds-conflict'
          ? `${stay.room}: i posti${saved.month === undefined ? '' : ` da ${monthName(saved.month)}`} non bastano.`
          : saved.reason === 'unknown-tenant'
            ? `${stay.room}: questa persona non c’è più, ricarica la pagina.`
            : saved.reason === 'inconsistent-store'
              ? CHECK
              : `${stay.room}: controlla l’inquilino, Robin non può salvarlo.`,
      );
    }
    if (saved.status === 'saved') wrote(saved.operationId);
    return `${name} è in ${stay.room}. Si annulla da Notifiche.`;
  });
}
