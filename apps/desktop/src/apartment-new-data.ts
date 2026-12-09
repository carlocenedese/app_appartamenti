/**
 * «Aggiungi appartamento» (Figma 20, plan 57): writes the apartment, its account, its contract and
 * who is in each room with the commands of the core, one operation each. When one is refused what
 * was written before it is taken back, so nothing is left half done.
 */
import {
  ApartmentSchema,
  BankProfileSchema,
  ClosedPeriodError,
  ContractSchema,
  InconsistentRecordError,
  NewerDataError,
  TenancySchema,
  TenantCardSchema,
  TenantRecoverySchema,
  TenantSchema,
  UnreadableRecordsError,
  apartmentFolder,
  formatEuro,
  loadAll,
  ownersFilePath,
  changePeriods,
  periodChangeImpact,
  saveAccount,
  saveApartment,
  saveContract,
  saveTenancy,
  saveTenant,
  saveTenantCard,
  settlementPeriods,
  undoOperation,
  writesBlocked,
} from '@bollette/core';
import type { Apartment, Cents, Contract, TenantCard, YearMonth } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { billsFolderOf, excelPlace } from './bills-folder-data';
import { routeHash } from './shell';
import { closedPeriodText, day, monthName } from './view-util';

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

/** R515 (review I5): the recoveries and reopened closings that name a period the change takes away. */
export function periodInUseText(labels: string[], recordIds: string[]): string {
  const count = (kind: string) => recordIds.filter((id) => id.startsWith(`${kind}/`)).length;
  const [recoveries, closings] = [count('tenantRecovery'), count('periodClose')];
  const what = [
    ...(recoveries === 0
      ? []
      : [recoveries === 1 ? 'un recupero' : `${String(recoveries)} recuperi`]),
    ...(closings === 0
      ? []
      : [closings === 1 ? 'una chiusura riaperta' : `${String(closings)} chiusure riaperte`]),
  ].join(' e ');
  const named = labels.map((l) => `«${l}»`).join(', ');
  const gone = labels.length === 1 ? 'quel periodo non esiste' : 'quei periodi non esistono';
  const tied = recordIds.length === 1 ? 'è legato' : 'sono legati';
  const advice = [
    ...(recoveries === 0 ? [] : ['Scegli per i recuperi uno dei periodi nuovi.']),
    ...(closings === 0
      ? []
      : [
          'Una chiusura tiene il periodo con cui è stata fatta: finché c’è, i periodi di conguaglio restano questi.',
        ]),
  ].join(' ');
  return `${what.charAt(0).toUpperCase()}${what.slice(1)} ${tied} a ${named}: con questa modifica ${gone} più. ${advice}`;
}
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
    const text = await body(
      (id) => written.push(id),
      () => {
        writing = true;
      },
    );
    // R518: the message offers «Annulla» for what was written.
    return written.length === 0 ? { ok: true, text } : { ok: true, text, undo: [...written] };
  } catch (error) {
    if (error instanceof Refusal) return refused(error.message);
    // Which closed periods to reopen first, by the apartment's name (R1-I4: never the core's text).
    if (error instanceof ClosedPeriodError) {
      const name = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
        (a) => a.id === error.apartmentId,
      )?.name;
      return refused(closedPeriodText(error.periodLabels, name, error.settlement));
    }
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
  /** R518: recoveries to a new period, written with the change of the periods. */
  moves?: { recoveryId: string; periodLabel: string }[];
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
 * the fields the form does not show stay. A refusal takes back what was written. An emptied
 * address or condominium year is taken away (plan 82).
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
    const stored = (await liveContracts(store, apartmentId)).at(-1);
    started();
    // R518 (review I1): the start and the months of the contract first, with the recoveries
    // moved, in one operation; then the rest of the apartment and of the contract.
    const periods = await changePeriods(
      store,
      {
        apartmentId,
        annualitaStart,
        ...(stored === undefined
          ? {}
          : {
              contract: {
                id: stored.id,
                start: input.contract.start,
                end: input.contract.end,
                settlement: input.contract.settlement,
              },
            }),
        ...(input.moves === undefined ? {} : { moves: input.moves }),
      },
      ...who,
      { confirmed: input.confirmed },
    );
    if (periods.status === 'refused') {
      return no(
        periods.reason === 'period-in-use'
          ? periodInUseText(periods.periodLabels, periods.recordIds)
          : periods.reason === 'needs-confirmation'
            ? 'Posti letto e inizio dell’annualità cambiano ogni conguaglio: spunta la conferma e salva di nuovo.'
            : periods.reason === 'inconsistent-store'
              ? CHECK
              : periods.reason === 'rent-outside-contract'
                ? 'Ci sono canoni scritti fuori dai nuovi mesi del contratto: correggili prima.'
                : periods.reason === 'unknown-period' || periods.reason === 'unknown-recovery'
                  ? 'I periodi sono cambiati intanto: riapri la modifica e scegli di nuovo.'
                  : periods.reason === 'recovery-tenant-absent'
                    ? 'Un recupero va in un periodo in cui il suo inquilino non c’è: scegli un altro periodo.'
                    : 'Controlla i mesi del contratto: Robin non può salvarlo.',
      );
    }
    if (periods.status === 'saved') {
      wrote(periods.operationId);
      changed = true;
    }
    const flat = await saveApartment(
      store,
      {
        id: apartmentId,
        locatore: input.locatore,
        address: input.address ?? null,
        posti: input.rooms.length,
        rooms: input.rooms,
        annualitaStart,
        condominioStart:
          input.condoStartMonth === undefined ? null : { month: input.condoStartMonth, day: 1 },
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
                : flat.reason === 'condo-start-in-use'
                  ? 'L’esercizio del condominio non si cambia e non si toglie: le rate del condominio lo usano.'
                  : flat.reason === 'period-in-use'
                    ? periodInUseText(flat.periodLabels, flat.recordIds)
                    : 'Controlla i dati dell’appartamento: Robin non può salvarli.',
      );
    }
    if (flat.status !== 'unchanged') {
      wrote(flat.operationId);
      changed = true;
    }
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
            : contract.reason === 'period-in-use'
              ? periodInUseText(contract.periodLabels, contract.recordIds)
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

/** The personal data of a tenant as the form holds them (R311): every field optional. */
export type TenantCardFields = Omit<TenantCard, 'id' | 'v' | 'rev' | 'deleted'>;

/** What «Modifica» on the page of a tenant may change (plan 72). */
export interface TenantEdit {
  name: string;
  room?: string;
  from: YearMonth;
  /** Absent: until the end of the contract. */
  to?: YearMonth;
  rent: Cents;
  forfait: Cents;
  deposit?: Cents;
  card: TenantCardFields;
}

export interface TenantEditChoices {
  tenantId: string;
  /** The stay corrected: the latest of the tenant in the apartment, by first month. */
  tenancyId: string;
  /** Part of a takeover: its months and room stay as the takeover wrote them. */
  takeover: boolean;
  rooms: string[];
  /** Rooms with another tenant's stay. */
  busyRooms: string[];
  value: TenantEdit;
}

/** The saved values of a tenant in an apartment; `undefined` when there is no live stay. */
export async function tenantEditChoices(
  store: SettlementIo['store'],
  apartmentId: string,
  tenantId: string,
): Promise<TenantEditChoices | undefined> {
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  const tenant = (await loadAll(store, 'tenant', TenantSchema)).records.find(
    (t) => t.id === tenantId,
  );
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records.filter(
    (t) => t.apartmentId === apartmentId,
  );
  const stay = tenancies
    .filter((t) => t.tenantId === tenantId)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
    .at(-1);
  if (apartment === undefined || tenant === undefined || stay === undefined) return undefined;
  const rooms =
    apartment.rooms ?? Array.from({ length: apartment.posti }, (_, i) => `camera ${String(i + 1)}`);
  const others = new Set(tenancies.filter((t) => t.tenantId !== tenantId).map((t) => t.room));
  const card = (await loadAll(store, 'tenantCard', TenantCardSchema)).records.find(
    (c) => c.id === tenantId,
  );
  const fields: Partial<TenantCard> = { ...card };
  delete fields.id;
  delete fields.v;
  delete fields.rev;
  delete fields.deleted;
  return {
    tenantId,
    tenancyId: stay.id,
    takeover: (await liveContracts(store, apartmentId)).some((c) =>
      (c.takeovers ?? []).some((t) => t.outTenancyId === stay.id || t.inTenancyId === stay.id),
    ),
    rooms,
    busyRooms: rooms.filter((r) => others.has(r)),
    value: {
      name: tenant.name,
      ...(stay.room === undefined ? {} : { room: stay.room }),
      from: stay.from,
      ...(stay.to === undefined ? {} : { to: stay.to }),
      rent: stay.monthlyRent as Cents,
      forfait: stay.monthlyForfait as Cents,
      ...(stay.expectedDeposit === undefined ? {} : { deposit: stay.expectedDeposit as Cents }),
      card: fields,
    },
  };
}

const sameCard = (a: TenantCardFields, b: TenantCardFields): boolean =>
  JSON.stringify(TenantCardSchema.parse({ ...a, id: 'x', v: 1, rev: 1 })) ===
  JSON.stringify(TenantCardSchema.parse({ ...b, id: 'x', v: 1, rev: 1 }));

/**
 * Saves «Modifica» on the page of a tenant (plan 72): the name, the latest stay in the apartment
 * and the personal data, one operation each, from what is stored so nothing else is lost. A
 * refusal takes back what was written. No personal data of the card goes into a message.
 * shortcut: values are compared with what is stored at save time, not when the panel opened, so a
 * change made elsewhere meanwhile is replaced; check the opening values if two people edit at once.
 * shortcut: personal data once saved cannot all be emptied (the core refuses an empty card), so
 * that is refused; add a way to remove the card when someone needs it.
 */
export async function saveTenantEdit(
  io: SettlementIo,
  apartmentId: string,
  tenantId: string,
  input: TenantEdit,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  let changed = false;
  const out = await undoable(io, async (wrote, started) => {
    const choices = await tenantEditChoices(store, apartmentId, tenantId);
    if (choices === undefined) {
      return no(
        'Questo inquilino non ha più una presenza in questo appartamento: ricarica la pagina.',
      );
    }
    const before = choices.value;
    const stay = (await loadAll(store, 'tenancy', TenancySchema)).records.find(
      (t) => t.id === choices.tenancyId,
    );
    const person = (await loadAll(store, 'tenant', TenantSchema)).records.find(
      (t) => t.id === tenantId,
    );
    if (stay === undefined || person === undefined) return no(CHECK);
    const name = input.name.trim();
    const people = (await loadAll(store, 'tenant', TenantSchema)).records;
    if (people.some((p) => p.id !== tenantId && key(p.name) === key(name))) {
      no(`C’è già una persona che si chiama ${name}: scegli un altro nome.`);
    }
    const moved =
      input.from !== before.from || input.to !== before.to || input.room !== before.room;
    if (choices.takeover && moved) {
      no(
        'Questa presenza è in un subentro: camera, primo e ultimo mese restano quelli del subentro.',
      );
    }
    const contract = (await liveContracts(store, apartmentId)).find((c) =>
      (c.tenancyIds ?? []).includes(stay.id),
    );
    if (contract !== undefined && moved) {
      if (input.from < contract.start || input.from > contract.end) {
        no('Il primo mese è fuori dal contratto di questa presenza.');
      }
      if (input.to !== undefined)
        lastMonth(input.room ?? 'La camera', input.from, input.to, contract.end);
    }
    if (input.to !== undefined && input.to < input.from) {
      no('L’ultimo mese viene prima del primo.');
    }
    const emptied = Object.values(input.card).every((v) => v === undefined);
    const hadCard = Object.values(before.card).some((v) => v !== undefined);
    if (emptied && hadCard) {
      no('I dati personali non si possono togliere tutti: lascia almeno un campo.');
    }
    started();
    if (name !== person.name) {
      const made = await saveTenant(
        store,
        {
          id: tenantId,
          name,
          ...(person.language === undefined ? {} : { language: person.language }),
        },
        ...who,
      );
      if (made !== undefined) {
        changed = true;
        wrote(made.id);
      }
    }
    const saved = await saveTenancy(
      store,
      {
        id: stay.id,
        apartmentId,
        tenantId,
        ...(input.room === undefined ? {} : { room: input.room }),
        from: input.from,
        ...(input.to === undefined ? {} : { to: input.to }),
        monthlyRent: input.rent,
        monthlyForfait: input.forfait,
        ...(input.deposit === undefined ? {} : { expectedDeposit: input.deposit }),
      },
      ...who,
    );
    if (saved.status === 'refused') {
      return no(
        saved.reason === 'beds-conflict'
          ? `I posti${saved.month === undefined ? '' : ` di ${monthName(saved.month)}`} non bastano per questa camera.`
          : saved.reason === 'has-recoveries'
            ? 'Con questi mesi un recupero di spese resterebbe senza questo inquilino: cambia prima il recupero.'
            : saved.reason === 'inconsistent-store'
              ? CHECK
              : 'Robin non può salvare questa presenza: controlla i campi.',
      );
    }
    if (saved.status === 'saved') {
      changed = true;
      wrote(saved.operationId);
    }
    if (!emptied && !sameCard(input.card, before.card)) {
      const card = await saveTenantCard(store, { tenantId, card: input.card }, ...who);
      if (card.status === 'refused') {
        return no(
          card.reason === 'invalid-card'
            ? 'Controlla i dati personali: il documento vuole almeno il numero.'
            : CHECK,
        );
      }
      if (card.status === 'saved') {
        changed = true;
        wrote(card.operationId);
      }
    }
    return `${name}: modifiche salvate. Si annullano da Notifiche.`;
  });
  return out.ok && !changed
    ? { ok: true, text: 'Niente da salvare: i dati sono già questi.' }
    : out;
}

/** R518 (answer 25 of user1): what depends on the settlement periods a «Modifica» changes. */
export interface PeriodChange {
  /** A reopened closing names a period that goes: the change cannot be made (R515). */
  blocking: boolean;
  /**
   * Recoveries with a chosen period that goes (`lost`: a new one is chosen) or that gets other
   * months (`months`, the new ones); `choices`, the new periods it can go to, its own left out.
   */
  recoveries: {
    id: string;
    text: string;
    periodLabel: string;
    lost: boolean;
    months?: string;
    choices: string[];
  }[];
  /** Reopened closings of a period that goes: they keep it, so they stop the change. */
  closings: { periodLabel: string; href: string }[];
  /** Files made for the old periods, and year folders of the bills: they stay where they are. */
  files: string[];
}

/**
 * What the periods of `input` change for the apartment, read before saving (nothing written);
 * `undefined` when no period changes or nothing depends on those that do.
 */
export async function periodChange(
  io: Pick<SettlementIo, 'store'>,
  apartmentId: string,
  input: Pick<ApartmentEdit, 'startMonth' | 'contract'>,
): Promise<PeriodChange | undefined> {
  const { store } = io;
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  if (apartment === undefined) return undefined;
  const stored = (await liveContracts(store, apartmentId)).at(-1);
  const annualitaStart = { month: input.startMonth, day: 1 };
  let impact;
  try {
    settlementPeriods(input.contract, annualitaStart);
    impact = await periodChangeImpact(store, apartmentId, {
      annualitaStart,
      ...(stored === undefined ? {} : { contract: { ...stored, ...input.contract } }),
    });
  } catch (error) {
    if (error instanceof RangeError) return undefined; // the save says why
    throw error;
  }
  if (impact.changed.length === 0) return undefined;
  const records = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
  const recoveries = impact.recoveries.map((r) => {
    const record = records.find((x) => x.id === r.id);
    const when = record?.date === undefined ? '' : ` del ${day(record.date)}`;
    const now = impact.periods.find((p) => p.label === r.periodLabel);
    return {
      ...r,
      text: `Recupero di ${formatEuro(record?.amount ?? (0 as Cents))}${when}, nel periodo «${r.periodLabel}»`,
      ...(now === undefined ? {} : { months: `da ${monthName(now.from)} a ${monthName(now.to)}` }),
      choices: impact.periods.map((p) => p.label).filter((label) => label !== r.periodLabel),
    };
  });
  const closings = impact.closings.map((c) => ({
    periodLabel: c.periodLabel,
    href: routeHash({
      page: 'appartamento',
      apartmentId,
      tab: 'conguaglio',
      period: c.periodLabel,
    }),
  }));
  const files: string[] = [];
  const before = (await liveContracts(store, apartmentId)).flatMap((c) => {
    try {
      return settlementPeriods(c, apartment.annualitaStart);
    } catch {
      return [];
    }
  });
  for (const period of before.filter((p) => impact.changed.includes(p.label))) {
    const tenants = await excelPlace(store, apartment, period);
    if (tenants.exists) files.push(tenants.path);
    const owners = ownersFilePath(apartment, period);
    if ((await store.newFileProblem(owners)) === 'file-exists') files.push(owners);
  }
  if (input.startMonth !== apartment.annualitaStart.month) {
    const bills = await billsFolderOf(store, apartmentId);
    if (bills?.there === true) {
      const years = (await store.listFolders(bills.path)).filter((n) => /^\d{4}/.test(n)).sort();
      if (years.length > 0) files.push(...years.map((y) => `${bills.path}/${y}`));
    }
  }
  if (recoveries.length === 0 && closings.length === 0 && files.length === 0) return undefined;
  return {
    blocking: closings.length > 0,
    recoveries,
    closings,
    files,
  };
}

/** The writes of «Modifica appartamento», as the app wires them (review M11: tested whole). */
export const apartmentEditActions = (io: SettlementIo, apartmentId: string) => ({
  save: (input: ApartmentEdit) => saveApartmentEdit(io, apartmentId, input),
  check: (input: ApartmentEdit) => periodChange(io, apartmentId, input),
});
