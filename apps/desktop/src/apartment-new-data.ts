/**
 * «Aggiungi appartamento» (Figma 20, plan 57; plan 93): the apartment, its account, its contract
 * and who is in each room, written by the core in one operation (`createApartment`); then Robin
 * makes the folders of the apartment.
 * Plan 93 (answer 20 of user1): every save here is one operation, so one «Annulla» undoes it.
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
  StaleWriteError,
  TenantSchema,
  UnreadableRecordsError,
  apartmentFolder,
  commitDraft,
  createApartment as createInCore,
  draftStore,
  formatEuro,
  loadAll,
  ownersFilePath,
  changePeriods,
  periodChangeImpact,
  saveApartment,
  liveSupplies,
  sameCode,
  saveContract,
  saveTenancy,
  saveTenant,
  saveTenantCard,
  contractPeriods,
  renewContract,
  renewalImpact,
  stayingTenancies,
  settlementPeriods,
  undoOperation,
  writesBlocked,
} from '@bollette/core';
import type {
  Apartment,
  Cents,
  Contract,
  CreateApartmentResult,
  RenewContractResult,
  Store,
  Tenancy,
  TenantCard,
  YearMonth,
} from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { excelPlace } from './bills-folder-data';
import { routeHash } from './shell';
import { closedPeriodText, day, monthName } from './view-util';

export interface NewRoom {
  name: string;
  /** Absent: nobody in the room yet. */
  tenant?: {
    /** A new person comes with the personal data typed for the forms (plan 93). */
    who: { tenantId: string } | { name: string; card?: TenantCardFields };
    from: YearMonth;
    /** Absent: until the end of the contract. */
    to?: YearMonth;
    rent: Cents;
    forfait: Cents;
    deposit?: Cents;
  };
}

/** Foglio, particella and subalterno of one unit (the apartment, or a pertinenza). */
export interface CadastralUnit {
  sheet: string;
  parcel: string;
  sub: string;
}

export interface NewApartment {
  name: string;
  locatore: string;
  address?: string;
  /** Plan 93: foglio, particella and subalterno, the apartment first, then its pertinenze. */
  cadastre?: CadastralUnit[];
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

/** The folders Robin makes in the folder of a new apartment, when missing (plan 93). */
export const APARTMENT_FOLDERS = ['Bollette', 'Contratti', 'Da_smistare'] as const;

/** The banks whose statements Robin reads and the people it knows. */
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

/**
 * R550: a stay that would split, merge or change a closed period, or one with a recovery. Short
 * («meno testo»): it is a toast, which has no «i»; the why is in the guide (Conguaglio ed Excel).
 */
export const PERIOD_OF_STAYS =
  'Con questi mesi cambierebbe un periodo chiuso o con un recupero: vedi la Guida, «Conguaglio ed Excel».';

/** R554: a recovery moved with a change of the stays that the core refuses. */
export const MOVE_TEXTS: Partial<Record<string, string>> = {
  'unknown-period': 'I periodi sono cambiati intanto: riapri il pannello e scegli di nuovo.',
  'unknown-recovery': 'I periodi sono cambiati intanto: riapri il pannello e scegli di nuovo.',
  'recovery-tenant-absent':
    'Un recupero va in un periodo in cui il suo inquilino non c’è: scegli un altro periodo.',
};

// Never the id of a record: a stay, a person or a contract not written yet, in a check.
const UNWRITTEN = 'non-ancora-scritto';

/** What a panel that writes stays sends: R554, the recoveries moved with it. */
type Moves = { moves?: { recoveryId: string; periodLabel: string }[] };

/**
 * R515 (review I5): the recoveries and closings that name a period the change takes away, or
 * whose months it changes for a closing (R550).
 */
export function periodInUseText(labels: string[], recordIds: string[]): string {
  const count = (kind: string) => recordIds.filter((id) => id.startsWith(`${kind}/`)).length;
  const [recoveries, closings] = [count('tenantRecovery'), count('periodClose')];
  const what = [
    ...(recoveries === 0
      ? []
      : [recoveries === 1 ? 'un recupero' : `${String(recoveries)} recuperi`]),
    ...(closings === 0 ? [] : [closings === 1 ? 'una chiusura' : `${String(closings)} chiusure`]),
  ].join(' e ');
  const named = labels.map((l) => `«${l}»`).join(', ');
  const gone =
    labels.length === 1
      ? 'quel periodo cambia o non esiste'
      : 'quei periodi cambiano o non esistono';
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
      return { ok: false, text: `${text} Una parte è rimasta scritta: annullala da Cronologia.` };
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
      text: 'La scrittura si è interrotta: ricarica la pagina e, prima di riprovare, annulla da Cronologia quello che è rimasto, dal più recente.',
    };
  }
}

/**
 * Plan 93 (answer 20 of user1): `body` writes with the commands of the core into a draft of the
 * folder and says what it did; everything is then written as one operation (`meta`), which the
 * message offers to undo. A refusal (`no`) writes nothing.
 */
export async function oneOperation(
  io: SettlementIo,
  meta: { kind: string; summary: string; apartmentId?: string },
  body: (draft: Store) => Promise<string>,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  let writing = false;
  try {
    if (await writesBlocked(store)) return { ok: false, text: CHECK };
    const draft = draftStore(store);
    const text = await body(draft);
    writing = true;
    const operation = await commitDraft(store, draft, { profileId, ...meta }, clock, newId);
    return operation === undefined ? { ok: true, text } : { ok: true, text, undo: [operation.id] };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, text: error.message };
    return { ok: false, text: await failureText(store, error, writing) };
  }
}

/** A write that stopped halfway: the journal is ahead of the records, the app offers the repair. */
const INTERRUPTED =
  'La scrittura si è interrotta: ricarica la pagina e, prima di riprovare, completa quello che Robin chiede di sistemare.';

/**
 * The words for an error of a write of the core: a write that stopped halfway when the folder says
 * so, otherwise what went wrong; any other error is thrown again, unless it came while the
 * operation was being written (`writing`), when nothing was written.
 */
async function failureText(store: Store, error: unknown, writing: boolean): Promise<string> {
  // Which closed periods to reopen first, by the apartment's name (R1-I4: never the core's text).
  if (error instanceof ClosedPeriodError) {
    const name = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === error.apartmentId,
    )?.name;
    return closedPeriodText(error.periodLabels, name, error.settlement);
  }
  if (
    error instanceof NewerDataError ||
    error instanceof UnreadableRecordsError ||
    error instanceof InconsistentRecordError
  ) {
    return CHECK;
  }
  // Review M3: the folder says whether the write stopped halfway (the journal ahead of a record).
  const ahead = await writesBlocked(store).catch(() => true);
  if (ahead) return INTERRUPTED;
  if (error instanceof StaleWriteError) {
    return 'Intanto qualcuno ha cambiato questi dati: ricarica la pagina e riprova.';
  }
  if (writing) return 'Non è stato scritto niente: riprova tra poco.';
  throw error;
}

/** The words of a refusal of `createApartment` of the core. */
function createRefusal(
  input: NewApartment,
  refused: Extract<CreateApartmentResult, { status: 'refused' }>,
): string {
  if ('room' in refused) {
    const { room } = refused;
    const fresh = input.rooms.find((r) => r.name === room)?.tenant?.who;
    switch (refused.reason) {
      case 'stay-outside-contract':
        return `${room}: l’inquilino entra fuori dai mesi del contratto.`;
      case 'end-before-start':
        return `${room}: l’ultimo mese viene prima del primo.`;
      case 'end-after-contract':
        return `${room}: l’ultimo mese è dopo la fine del contratto.`;
      case 'person-name-taken':
        return `C’è già una persona che si chiama ${fresh !== undefined && 'name' in fresh ? fresh.name : ''}: sceglila dall’elenco.`;
      case 'beds-conflict':
        return `${room}: i posti${refused.month === undefined ? '' : ` da ${monthName(refused.month)}`} non bastano.`;
      case 'unknown-tenant':
        return `${room}: questa persona non c’è più, ricarica la pagina.`;
      case 'invalid-card':
        return `${room}: controlla i dati personali, il documento vuole almeno il numero.`;
      case 'invalid-tenancy':
        return `${room}: controlla l’inquilino, Robin non può salvarlo.`;
    }
  }
  switch (refused.reason) {
    case 'inconsistent-store':
      return CHECK;
    case 'name-taken':
      return 'C’è già un appartamento con questo nome, o con uno che dà la stessa cartella.';
    case 'contract-months':
      return 'Il contratto finisce prima di cominciare: controlla i mesi.';
    case 'same-rooms':
      return 'Due camere hanno lo stesso nome: cambiane uno.';
    case 'same-person':
      return 'La stessa persona è in due camere.';
    case 'bad-iban':
      return 'L’IBAN non è valido: controllalo.';
    case 'iban-in-use':
      return 'Questo IBAN è già di un altro conto.';
    case 'unknown-bank-profile':
      return 'Questa banca non c’è più: ricarica la pagina.';
    case 'invalid-contract':
      return 'Controlla i mesi del contratto: Robin non può salvarlo.';
    case 'invalid-apartment':
      return 'Controlla i dati dell’appartamento: Robin non può salvarli.';
  }
}

/**
 * «Aggiungi appartamento» (plan 93): everything in one operation of the core, then the folders
 * `Bollette`, `Contratti` and `Da_smistare` in the folder of the apartment, made when missing and
 * never removed. A folder that cannot be made leaves the records as they are and is named.
 */
export async function createApartment(
  io: SettlementIo,
  input: NewApartment,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  let result: CreateApartmentResult;
  try {
    result = await createInCore(
      store,
      {
        name: input.name,
        locatore: input.locatore,
        ...(input.address === undefined ? {} : { address: input.address }),
        ...(input.cadastre === undefined ? {} : { cadastre: input.cadastre }),
        rooms: input.rooms.map((r) => r.name),
        annualitaStart: { month: input.startMonth, day: 1 },
        ...(input.condoStartMonth === undefined
          ? {}
          : { condominioStart: { month: input.condoStartMonth, day: 1 } }),
        condoDifferenceTo: input.condoDifferenceTo,
        ...(input.account === undefined ? {} : { account: input.account }),
        contract: input.contract,
        stays: input.rooms.flatMap(({ name, tenant }) =>
          tenant === undefined
            ? []
            : [
                {
                  room: name,
                  who: tenant.who,
                  from: tenant.from,
                  ...(tenant.to === undefined ? {} : { to: tenant.to }),
                  monthlyRent: tenant.rent,
                  monthlyForfait: tenant.forfait,
                  ...(tenant.deposit === undefined ? {} : { expectedDeposit: tenant.deposit }),
                },
              ],
        ),
      },
      profileId,
      clock,
      newId,
    );
  } catch (error) {
    return { ok: false, text: await failureText(store, error, true) };
  }
  if (result.status === 'refused') return { ok: false, text: createRefusal(input, result) };
  const folder = apartmentFolder(input.name);
  // shortcut (review M7): if the app stops between the operation and here, nothing makes these
  // folders later (the tenant folders make their parents); make them when the apartment page
  // opens if that ever matters.
  const missing: string[] = [];
  for (const name of APARTMENT_FOLDERS) {
    const made = await store.makeFolder(`${folder}/${name}`).catch(() => 'failed' as const);
    if (made !== 'made' && made !== 'exists') missing.push(name);
  }
  const done = `${input.name} è nel gruppo.`;
  const said =
    missing.length === 0
      ? done
      : `${done} ${missing.length === 1 ? 'La cartella' : 'Le cartelle'} ${missing.map((m) => `${folder}/${m}`).join(', ')} ${missing.length === 1 ? 'non è stata creata: creala tu.' : 'non sono state create: creale tu.'}`;
  // The message has its own «Annulla» (answer 26).
  return { ok: true, text: said, undo: [result.operationId] };
}

/** `2026-04` as `04/2026`, as the month fields write it. */
const typed = (m: YearMonth): string => `${m.slice(5, 7)}/${m.slice(0, 4)}`;

/**
 * R549: refuses `contract` when it shares a month with one of `others` (live contracts of the
 * apartment): two rents for one month; the core only warns (`contract-overlap`). Over a later
 * contract only the months in common are said: a first month after it would not help.
 */
function overlap(
  others: readonly Pick<Contract, 'start' | 'end'>[],
  contract: Pick<Contract, 'start' | 'end'>,
): void {
  const over = others.filter((c) => c.start <= contract.end && contract.start <= c.end).at(-1);
  if (over === undefined) return;
  const said = `Il contratto si sovrappone a quello dal ${typed(over.start)} al ${typed(over.end)}`;
  if (over.start <= contract.start) {
    no(`${said}: il primo mese deve essere dopo ${typed(over.end)}.`);
  }
  const to = over.end < contract.end ? over.end : contract.end;
  no(`${said} nei mesi dal ${typed(over.start)} al ${typed(to)}.`);
}

/** What «Modifica» may change (plan 69): the name stays, it names the folder. */
export interface ApartmentEdit {
  address?: string;
  /** Every cadastral unit, the apartment first, then its pertinenze (user1, 16 Dec 2026). */
  cadastre?: CadastralUnit[];
  locatore: string;
  /** One name per bed, in their order. */
  rooms: string[];
  startMonth: number;
  condoStartMonth?: number;
  condoDifferenceTo: NonNullable<Apartment['condoDifferenceTo']>;
  /**
   * R571: the codes of the utilities taken away with «Togli»; the others stay as they are on
   * disk now, also one learned while the panel was open.
   */
  removedCodes?: string[];
  contract: Pick<Contract, 'type' | 'start' | 'end' | 'settlement'>;
  /** New beds or a new start of the lease year change every settlement: said yes to. */
  confirmed: boolean;
  /** R518: recoveries to a new period, written with the change of the periods. */
  moves?: { recoveryId: string; periodLabel: string }[];
}

export interface EditChoices extends NewApartmentChoices {
  apartment: Omit<ApartmentEdit, 'contract' | 'confirmed' | 'removedCodes'> & {
    id: string;
    name: string;
    /** R571: the codes of the utilities, as saved. */
    supplyCodes?: string[];
  };
  /** The latest contract (by first month), the one «Modifica» corrects. */
  contract?: Pick<Contract, 'id' | 'type' | 'start' | 'end' | 'settlement'>;
  /** Rooms with a stay: they stay, with their name. */
  busyRooms: string[];
  /** R552 «Chi resta»: the stays present in the last month of `contract`, by name. */
  staying: { tenancyId: string; name: string; room?: string; lastMonth?: YearMonth }[];
}

const liveContracts = async (store: Store, apartmentId: string) =>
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
  const contracts = await liveContracts(store, apartmentId);
  const contract = contracts.at(-1);
  const rooms = a.rooms ?? Array.from({ length: a.posti }, (_, i) => `camera ${String(i + 1)}`);
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  const busy = new Set(tenancies.filter((t) => t.apartmentId === apartmentId).map((t) => t.room));
  const people = (await loadAll(store, 'tenant', TenantSchema)).records;
  // In the order of the rooms, as the form lists them.
  const staying = (contract === undefined ? [] : stayingTenancies(contract, contracts, tenancies))
    .sort((x, y) => rooms.indexOf(x.room ?? '') - rooms.indexOf(y.room ?? ''))
    .map((t) => ({
      tenancyId: t.id,
      name: people.find((p) => p.id === t.tenantId)?.name ?? 'Inquilino senza scheda',
      ...(t.room === undefined ? {} : { room: t.room }),
      // R552 review: a last month written on the stay is shown («esce»).
      ...(t.to === undefined ? {} : { lastMonth: t.to }),
    }));
  return {
    ...(await newApartmentChoices(store)),
    apartment: {
      id: a.id,
      name: a.name,
      ...(a.address === undefined ? {} : { address: a.address }),
      ...(a.cadastre === undefined ? {} : { cadastre: a.cadastre }),
      locatore: a.locatore,
      rooms,
      startMonth: a.annualitaStart.month,
      ...(a.condominioStart === undefined ? {} : { condoStartMonth: a.condominioStart.month }),
      condoDifferenceTo: a.condoDifferenceTo ?? 'owner',
      ...(a.supplyCodes === undefined ? {} : { supplyCodes: a.supplyCodes }),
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
    staying,
  };
}

/**
 * Saves «Modifica» (plan 69): the apartment, then its latest contract, from what is stored, so
 * the fields the form does not show stay; with the change of the periods (R518), all in one
 * `apartment.edit` operation (plan 93). An emptied address or condominium year is taken away
 * (plan 82).
 */
export async function saveApartmentEdit(
  io: SettlementIo,
  apartmentId: string,
  input: ApartmentEdit,
): Promise<ActionOutcome> {
  const { profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  const meta = { kind: 'apartment.edit', summary: 'Appartamento modificato.', apartmentId };
  const out = await oneOperation(io, meta, async (store) => {
    const annualitaStart = { month: input.startMonth, day: 1 };
    try {
      settlementPeriods(input.contract, annualitaStart);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      no('Il contratto finisce prima di cominciare: controlla i mesi.');
    }
    sameRooms(input.rooms);
    const contracts = await liveContracts(store, apartmentId);
    const stored = contracts.at(-1);
    // R549 (review): the latest contract never moves onto another.
    overlap(
      contracts.filter((c) => c !== stored),
      input.contract,
    );
    // R518 (review I1): the start and the months of the contract first, with the recoveries
    // moved; then the rest of the apartment and of the contract. Plan 93: all one operation.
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
    const cadastre = input.cadastre ?? [];
    const removed = input.removedCodes ?? [];
    const current = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === apartmentId,
    )?.supplyCodes;
    const left =
      removed.length === 0
        ? undefined
        : (current ?? []).filter((c) => !removed.some((r) => sameCode(r, c)));
    const flat = await saveApartment(
      store,
      {
        id: apartmentId,
        locatore: input.locatore,
        address: input.address ?? null,
        cadastre: cadastre.length === 0 ? null : cadastre,
        posti: input.rooms.length,
        rooms: input.rooms,
        annualitaStart,
        condominioStart:
          input.condoStartMonth === undefined ? null : { month: input.condoStartMonth, day: 1 },
        condoDifferenceTo: input.condoDifferenceTo,
        ...(left === undefined ? {} : { supplyCodes: left.length === 0 ? null : left }),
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
                    : flat.reason === 'codes-in-use'
                      ? await codesInUseText(store, flat.supplyIds, removed)
                      : 'Controlla i dati dell’appartamento: Robin non può salvarli.',
      );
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
    return 'Modifiche salvate. Si annullano da Cronologia.';
  });
  return out.ok && out.undo === undefined ? { ok: true, text: NOTHING } : out;
}

const NOTHING = 'Niente da salvare: i dati sono già questi.';

/** R571: what the refusal of a code «Togli» could not take away says, whatever the codes. */
export const CODES_IN_USE = 'di un’utenza collegata all’appartamento';
/** The refusal, with the codes a linked utility uses named. */
async function codesInUseText(
  store: Store,
  supplyIds: readonly string[],
  removed: readonly string[],
): Promise<string> {
  const used = (await liveSupplies(store))
    .filter((s) => supplyIds.includes(s.id))
    .flatMap((s) => s.supplyCodes ?? []);
  const named = removed.filter((r) => used.some((u) => sameCode(u, r)));
  if (named.length === 0) return `Un codice è ${CODES_IN_USE}: resta finché l’utenza lo usa.`;
  return named.length === 1
    ? `Il codice ${named[0] ?? ''} è ${CODES_IN_USE}: resta finché l’utenza lo usa.`
    : `I codici ${named.join(', ')} sono ${CODES_IN_USE}: restano finché l’utenza li usa.`;
}

/**
 * «Nuovo contratto» (R549): a contract beside the others, which stay as they are, with the
 * settlement rule of the latest (the rule is the apartment's). One that shares a month with a
 * live contract is refused: two rents for one month (the core only warns, `contract-overlap`).
 * R552: with «Chi resta» (`continuing`, stays of `EditChoices.staying`), each in the new contract
 * with the same room and amounts, in the same operation (`renewContract` of the core).
 */
export type NewContract = Pick<Contract, 'type' | 'start' | 'end'> & {
  continuing?: string[];
} & Moves;

/** What `renewContract` gets from «Nuovo contratto»; `undefined` when the save refuses it. */
async function renewalInput(store: Store, apartmentId: string, input: NewContract) {
  const latest = (await liveContracts(store, apartmentId)).at(-1);
  if (latest === undefined || input.end < input.start) return undefined;
  const { type, start, end } = input;
  return {
    apartmentId,
    contract: { type, start, end, settlement: latest.settlement },
    // R552 review: a contract before the latest has nobody who stays.
    continuing: start > latest.end ? (input.continuing ?? []) : [],
    ...(input.moves === undefined ? {} : { moves: input.moves }),
  };
}

/** R554: what «Nuovo contratto» changes in the periods, read before saving. */
export async function contractNewCheck(
  io: Pick<SettlementIo, 'store'>,
  apartmentId: string,
  input: NewContract,
): Promise<PeriodChange | undefined> {
  const { store } = io;
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  const renewal = await renewalInput(store, apartmentId, input);
  if (apartment === undefined || renewal === undefined) return undefined;
  try {
    overlap(await liveContracts(store, apartmentId), input);
  } catch (error) {
    if (error instanceof Refusal) return undefined; // the save says why
    throw error;
  }
  let impact;
  try {
    impact = await renewalImpact(store, renewal, UNWRITTEN);
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
  return impact === undefined ? undefined : describeImpact(store, apartment, impact);
}

export async function addContract(
  io: SettlementIo,
  apartmentId: string,
  input: NewContract,
): Promise<ActionOutcome> {
  const { store, profileId, clock, newId } = io;
  let saved: RenewContractResult;
  try {
    if (await writesBlocked(store)) return { ok: false, text: CHECK };
    if (input.end < input.start) no('L’ultimo mese viene prima del primo.');
    const contracts = await liveContracts(store, apartmentId);
    const latest = contracts.at(-1);
    if (latest === undefined) {
      return no('Questo appartamento non ha ancora un contratto: aggiungilo da «Modifica».');
    }
    overlap(contracts, input);
    const renewal = await renewalInput(store, apartmentId, input);
    if (renewal === undefined) return no(CHECK);
    saved = await renewContract(store, renewal, profileId, clock, newId);
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, text: error.message };
    return { ok: false, text: await failureText(store, error, true) };
  }
  if (saved.status === 'refused') {
    return {
      ok: false,
      text:
        saved.reason === 'inconsistent-store'
          ? CHECK
          : saved.reason === 'not-staying'
            ? 'Chi resta è cambiato intanto: riapri «Nuovo contratto».'
            : saved.reason === 'period-in-use'
              ? 'periodLabels' in saved
                ? periodInUseText(saved.periodLabels, saved.recordIds)
                : PERIOD_OF_STAYS
              : saved.reason === 'beds-conflict'
                ? `I posti${saved.month === undefined ? '' : ` da ${monthName(saved.month)}`} non bastano per chi resta.`
                : 'Controlla i mesi del contratto: Robin non può salvarlo.',
    };
  }
  const n = saved.tenancyIds.length;
  const staying =
    n === 0
      ? ''
      : n === 1
        ? ', con 1 inquilino che resta'
        : `, con ${String(n)} inquilini che restano`;
  return {
    ok: true,
    text: `Contratto aggiunto${staying}. Si annulla da Cronologia.`,
    undo: [saved.operationId],
  };
}

/** «Aggiungi inquilino» (plan 69): one person into one room, from a month of a contract. */
export type NewStay = { room: string } & NonNullable<NewRoom['tenant']> & Moves;

/** The contract a new stay from `from` joins: the latest that has the month. */
const contractFor = async (store: Store, apartmentId: string, from: YearMonth) =>
  (await liveContracts(store, apartmentId)).filter((c) => c.start <= from && from <= c.end).at(-1);

/** The stay «Aggiungi inquilino» writes, as `saveTenancy` takes it. */
const newStayFields = (apartmentId: string, stay: NewStay, id: string, tenantId: string) => ({
  id,
  apartmentId,
  tenantId,
  room: stay.room,
  from: stay.from,
  ...(stay.to === undefined ? {} : { to: stay.to }),
  monthlyRent: stay.rent,
  monthlyForfait: stay.forfait,
  ...(stay.deposit === undefined ? {} : { expectedDeposit: stay.deposit }),
});

/** R554: what «Aggiungi inquilino» changes in the periods, read before saving. */
export async function addTenantCheck(
  io: Pick<SettlementIo, 'store'>,
  apartmentId: string,
  stay: NewStay,
): Promise<PeriodChange | undefined> {
  const contract = await contractFor(io.store, apartmentId, stay.from);
  // The save says why.
  if (contract === undefined || (stay.to !== undefined && stay.to < stay.from)) return undefined;
  const tenantId = 'tenantId' in stay.who ? stay.who.tenantId : UNWRITTEN;
  const record = {
    v: 1 as const,
    rev: 1,
    ...newStayFields(apartmentId, stay, UNWRITTEN, tenantId),
  };
  return stayPeriodChange(io.store, apartmentId, {
    tenancies: [record],
    contract: { ...contract, tenancyIds: [...(contract.tenancyIds ?? []), UNWRITTEN] },
  });
}

export async function addTenant(
  io: SettlementIo,
  apartmentId: string,
  stay: NewStay,
): Promise<ActionOutcome> {
  const { profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  const meta = { kind: 'tenancy.save', summary: 'Presenza salvata.', apartmentId };
  return oneOperation(io, meta, async (store) => {
    const contract = await contractFor(store, apartmentId, stay.from);
    if (contract === undefined) return no('Il primo mese è fuori dai contratti dell’appartamento.');
    if (stay.to !== undefined) lastMonth(stay.room, stay.from, stay.to, contract.end);
    const people = (await loadAll(store, 'tenant', TenantSchema)).records;
    const fresh = 'name' in stay.who ? stay.who.name : undefined;
    if (fresh !== undefined && people.some((p) => key(p.name) === key(fresh))) {
      no(`C’è già una persona che si chiama ${fresh}: sceglila dall’elenco.`);
    }
    let tenantId: string;
    let name: string;
    if ('tenantId' in stay.who) {
      tenantId = stay.who.tenantId;
      name = people.find((p) => p.id === tenantId)?.name ?? 'L’inquilino';
    } else {
      tenantId = newId();
      name = stay.who.name;
      await saveTenant(store, { id: tenantId, name }, ...who);
    }
    const saved = await saveTenancy(
      store,
      {
        ...newStayFields(apartmentId, stay, newId(), tenantId),
        contractId: contract.id,
        ...(stay.moves === undefined ? {} : { moves: stay.moves }),
      },
      ...who,
    );
    if (saved.status === 'refused') {
      return no(
        MOVE_TEXTS[saved.reason] ??
          (saved.reason === 'beds-conflict'
            ? `${stay.room}: i posti${saved.month === undefined ? '' : ` da ${monthName(saved.month)}`} non bastano.`
            : saved.reason === 'unknown-tenant'
              ? `${stay.room}: questa persona non c’è più, ricarica la pagina.`
              : saved.reason === 'period-in-use'
                ? PERIOD_OF_STAYS
                : saved.reason === 'inconsistent-store'
                  ? CHECK
                  : `${stay.room}: controlla l’inquilino, Robin non può salvarlo.`),
      );
    }
    return `${name} è in ${stay.room}. Si annulla da Cronologia.`;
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
  /** R554: recoveries to a period the new months make, written with them. */
  moves?: { recoveryId: string; periodLabel: string }[];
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
  store: Store,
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
 * and the personal data, in one `tenant.edit` operation (plan 93), from what is stored so nothing
 * else is lost. No personal data of the card goes into a message.
 * shortcut: values are compared with what is stored at save time, not when the panel opened, so a
 * change made elsewhere meanwhile is replaced; check the opening values if two people edit at once.
 * shortcut: personal data once saved cannot all be emptied (the core refuses an empty card), so
 * that is refused; add a way to remove the card when someone needs it.
 */
/** The stay «Modifica» writes, as `saveTenancy` takes it. */
const editedStayFields = (stay: Tenancy, input: TenantEdit) => ({
  id: stay.id,
  apartmentId: stay.apartmentId,
  tenantId: stay.tenantId,
  ...(input.room === undefined ? {} : { room: input.room }),
  from: input.from,
  ...(input.to === undefined ? {} : { to: input.to }),
  monthlyRent: input.rent,
  monthlyForfait: input.forfait,
  ...(input.deposit === undefined ? {} : { expectedDeposit: input.deposit }),
});

/** R554: what «Modifica» of a tenant changes in the periods, read before saving. */
export async function tenantEditCheck(
  io: Pick<SettlementIo, 'store'>,
  apartmentId: string,
  tenantId: string,
  input: TenantEdit,
): Promise<PeriodChange | undefined> {
  const choices = await tenantEditChoices(io.store, apartmentId, tenantId);
  const stay = (await loadAll(io.store, 'tenancy', TenancySchema)).records.find(
    (t) => t.id === choices?.tenancyId,
  );
  if (stay === undefined || (input.to !== undefined && input.to < input.from)) return undefined;
  // Review Minor 8: the save refuses new months or room of a takeover stay; no box before it.
  const was = choices?.value;
  const moved = input.from !== was?.from || input.to !== was.to || input.room !== was.room;
  if (choices?.takeover === true && moved) return undefined;
  return stayPeriodChange(io.store, apartmentId, {
    tenancies: [{ v: stay.v, rev: stay.rev, ...editedStayFields(stay, input) }],
  });
}

export async function saveTenantEdit(
  io: SettlementIo,
  apartmentId: string,
  tenantId: string,
  input: TenantEdit,
): Promise<ActionOutcome> {
  const { profileId, clock, newId } = io;
  const who = [profileId, clock, newId] as const;
  const meta = { kind: 'tenant.edit', summary: 'Inquilino modificato.', apartmentId };
  const out = await oneOperation(io, meta, async (store) => {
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
    if (name !== person.name) {
      await saveTenant(
        store,
        {
          id: tenantId,
          name,
          ...(person.language === undefined ? {} : { language: person.language }),
        },
        ...who,
      );
    }
    const saved = await saveTenancy(
      store,
      {
        ...editedStayFields(stay, input),
        ...(input.moves === undefined ? {} : { moves: input.moves }),
      },
      ...who,
    );
    if (saved.status === 'refused') {
      return no(
        MOVE_TEXTS[saved.reason] ??
          (saved.reason === 'beds-conflict'
            ? `I posti${saved.month === undefined ? '' : ` di ${monthName(saved.month)}`} non bastano per questa camera.`
            : saved.reason === 'has-recoveries'
              ? 'Con questi mesi un recupero di spese resterebbe senza questo inquilino: cambia prima il recupero.'
              : saved.reason === 'period-in-use'
                ? PERIOD_OF_STAYS
                : saved.reason === 'inconsistent-store'
                  ? CHECK
                  : 'Robin non può salvare questa presenza: controlla i campi.'),
      );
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
    }
    return `${name}: modifiche salvate. Si annullano da Cronologia.`;
  });
  return out.ok && out.undo === undefined ? { ok: true, text: NOTHING } : out;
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
    /** R554: a lost recovery of a renamed closing goes with it to this label: no choice. */
    follows?: string;
  }[];
  /** Reopened closings of a period that goes: they keep it, so they stop the change. */
  closings: { periodLabel: string; href: string }[];
  /** R554: closings renamed with the change, same months: «La chiusura di «X» diventa «Y»». */
  relabels?: { from: string; to: string }[];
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
  return describeImpact(store, apartment, impact);
}

/**
 * R554: what the stays written by a panel (and the contract linking them) change in the periods,
 * as the core reads it before the write (`periodsInUse`); nothing written.
 */
export async function stayPeriodChange(
  store: SettlementIo['store'],
  apartmentId: string,
  change: { tenancies: Tenancy[]; contract?: Contract },
): Promise<PeriodChange | undefined> {
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  if (apartment === undefined) return undefined;
  let impact;
  try {
    impact = await periodChangeImpact(store, apartmentId, change);
  } catch (error) {
    if (error instanceof RangeError) return undefined; // the save says why
    throw error;
  }
  return describeImpact(store, apartment, impact);
}

/** The impact of the core as the box of the panel says it (R518). */
async function describeImpact(
  store: SettlementIo['store'],
  apartment: Apartment,
  impact: Awaited<ReturnType<typeof periodChangeImpact>>,
): Promise<PeriodChange | undefined> {
  const apartmentId = apartment.id;
  if (impact.changed.length === 0) return undefined;
  const records = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records;
  const recoveries = impact.recoveries.map((r) => {
    const record = records.find((x) => x.id === r.id);
    const when = record?.date === undefined ? '' : ` del ${day(record.date)}`;
    const now = impact.periods.find((p) => p.label === r.periodLabel);
    const follows = r.lost ? impact.relabels.find((x) => x.from === r.periodLabel)?.to : undefined;
    return {
      ...r,
      text: `Recupero di ${formatEuro(record?.amount ?? (0 as Cents))}${when}, nel periodo «${r.periodLabel}»`,
      ...(now === undefined ? {} : { months: `da ${monthName(now.from)} a ${monthName(now.to)}` }),
      choices: impact.periods.map((p) => p.label).filter((label) => label !== r.periodLabel),
      ...(follows === undefined ? {} : { follows }),
    };
  });
  const relabels = impact.relabels.map(({ from, to }) => ({ from, to }));
  const closings = impact.closings
    .filter((c) => !impact.relabels.some((r) => r.closeId === c.id))
    .map((c) => ({
      periodLabel: c.periodLabel,
      href: routeHash({
        page: 'appartamento',
        apartmentId,
        tab: 'conguaglio',
        period: c.periodLabel,
      }),
    }));
  const files: string[] = [];
  const before = contractPeriods(
    await liveContracts(store, apartmentId),
    apartment.annualitaStart,
    (await loadAll(store, 'tenancy', TenancySchema)).records,
    { skipUnreadable: true },
  );
  for (const period of before.filter((p) => impact.changed.includes(p.label))) {
    const tenants = await excelPlace(store, apartment, period);
    if (tenants.exists) files.push(tenants.path);
    const owners = ownersFilePath(apartment, period);
    if ((await store.newFileProblem(owners)) === 'file-exists') files.push(owners);
  }
  if (
    recoveries.length === 0 &&
    closings.length === 0 &&
    relabels.length === 0 &&
    files.length === 0
  ) {
    return undefined;
  }
  return {
    blocking: closings.length > 0,
    recoveries,
    closings,
    ...(relabels.length === 0 ? {} : { relabels }),
    files,
  };
}

/** The writes of «Modifica appartamento», as the app wires them (review M11: tested whole). */
export const apartmentEditActions = (io: SettlementIo, apartmentId: string) => ({
  save: (input: ApartmentEdit) => saveApartmentEdit(io, apartmentId, input),
  check: (input: ApartmentEdit) => periodChange(io, apartmentId, input),
});
