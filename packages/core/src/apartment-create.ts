/**
 * «Aggiungi appartamento» in one operation (plan 93, #26, answers 20 and 21 of user1): the
 * apartment, its account, its contract, the new persons with their reserved card, the stays and
 * the folders of the apartment, written together as one `apartment.create`. Each part goes
 * through its own command (`saveApartment`, `saveAccount`, `saveContract`, `saveTenant`,
 * `saveTenantCard`, `saveTenancy`, `saveRentFolder`, `saveBillsFolder`) in a draft of the folder,
 * so every refusal of those commands holds, checked on the same state; nothing is written unless
 * all of them pass. One undo takes everything back, refused while a later record uses it
 * (`undoBlockedBy`: payments, movements of the account, bills, recoveries...).
 */
import { apartmentFolder, saveAccount } from './accounts';
import { saveApartment } from './apartment-store';
import { saveContract } from './contract-store';
import { commitDraft, draftStore } from './draft';
import { saveTenant, saveTenantCard } from './income-store';
import { writesBlocked } from './journal';
import { ApartmentSchema, TenantSchema } from './model';
import type { Apartment, Contract, TenantCard } from './model';
import type { Cents } from './money';
import { saveBillsFolder, saveRentFolder } from './module-store';
import { settlementPeriods } from './period';
import type { AnnualitaStart, YearMonth } from './period';
import { loadAll } from './store/load';
import type { Store } from './store/store';
import { saveTenancy } from './tenancy-store';

/** A stay of the new apartment: who, in which room, from which month. */
export interface NewStay {
  room: string;
  /** A person Robin knows, or a new one with the reserved card typed for the forms. */
  who:
    | { tenantId: string }
    | { name: string; card?: Omit<TenantCard, 'id' | 'v' | 'rev' | 'deleted'> };
  from: YearMonth;
  /** Absent: until the end of the contract. */
  to?: YearMonth;
  monthlyRent: Cents;
  monthlyForfait: Cents;
  expectedDeposit?: Cents;
}

export interface CreateApartmentInput {
  name: string;
  locatore: string;
  address?: string;
  cadastre?: Apartment['cadastre'];
  /** One name for each bed, in their order. */
  rooms: string[];
  annualitaStart: AnnualitaStart;
  condominioStart?: AnnualitaStart;
  condoDifferenceTo: NonNullable<Apartment['condoDifferenceTo']>;
  /** Its label is the name of the apartment. */
  account?: { bankProfileId: string; iban?: string };
  contract: Pick<Contract, 'type' | 'start' | 'end' | 'settlement'>;
  stays: NewStay[];
  /** The owners' folders of the rents and of the bills (plans 74 and 78). */
  folders?: { rentFolder?: string; billsFolder?: string };
}

export type CreateApartmentRefusal =
  | 'inconsistent-store'
  /** Another apartment has the same folder (`apartmentFolder` of the name, case aside). */
  | 'name-taken'
  | 'same-rooms'
  /** The contract ends before it starts (`settlementPeriods` throws). */
  | 'contract-months'
  /** One person in two stays. */
  | 'same-person'
  | 'invalid-apartment'
  | 'unknown-bank-profile'
  | 'bad-iban'
  | 'iban-in-use'
  | 'invalid-contract'
  | 'bad-folder';

/** Refusals about one stay, with its room. */
export type CreateStayRefusal =
  | 'stay-outside-contract'
  | 'end-before-start'
  | 'end-after-contract'
  /** A new person with the name of one Robin knows, case aside. */
  | 'person-name-taken'
  | 'unknown-tenant'
  | 'invalid-tenancy'
  | 'invalid-card'
  | 'beds-conflict';

export type CreateApartmentResult =
  | { status: 'created'; operationId: string; apartmentId: string }
  | { status: 'refused'; reason: CreateApartmentRefusal }
  | {
      status: 'refused';
      reason: CreateStayRefusal;
      /** The room of the stay refused. */
      room: string;
      /** `beds-conflict`: the first month the beds are not enough. */
      month?: YearMonth;
    };

const key = (text: string): string => text.trim().toLocaleLowerCase('it');

/**
 * Creates the apartment of `input` in one `apartment.create` operation (see the file comment).
 * Refused without writing, in this order: `inconsistent-store`; `name-taken`; `contract-months`;
 * `same-rooms`; for a stay `stay-outside-contract` (first month outside the contract),
 * `end-before-start`, `end-after-contract`; `same-person`; `person-name-taken`; then whatever a
 * command refuses on the draft (`invalid-apartment`, the refusals of the account, `invalid-contract`,
 * `invalid-card`, `unknown-tenant`, `beds-conflict`, `invalid-tenancy`, `bad-folder`). Ids come
 * from `newId`. No name or amount in the summary.
 */
export async function createApartment(
  store: Store,
  input: CreateApartmentInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<CreateApartmentResult> {
  const refuse = (reason: CreateApartmentRefusal) => ({ status: 'refused', reason }) as const;
  const refuseStay = (reason: CreateStayRefusal, room: string, month?: YearMonth) =>
    ({ status: 'refused', reason, room, ...(month === undefined ? {} : { month }) }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const folder = key(apartmentFolder(input.name));
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  if (apartments.some((a) => key(apartmentFolder(a.name)) === folder)) return refuse('name-taken');
  try {
    settlementPeriods(input.contract, input.annualitaStart);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return refuse('contract-months');
  }
  if (new Set(input.rooms.map(key)).size !== input.rooms.length) return refuse('same-rooms');
  const { start, end } = input.contract;
  for (const stay of input.stays) {
    if (stay.from < start || stay.from > end) return refuseStay('stay-outside-contract', stay.room);
    if (stay.to !== undefined && stay.to < stay.from)
      return refuseStay('end-before-start', stay.room);
    if (stay.to !== undefined && stay.to > end) return refuseStay('end-after-contract', stay.room);
  }
  const people = (await loadAll(store, 'tenant', TenantSchema)).records;
  const seen = new Set<string>();
  for (const { who, room } of input.stays) {
    const same = 'name' in who ? key(who.name) : who.tenantId;
    if (seen.has(same)) return refuse('same-person');
    seen.add(same);
    if ('name' in who && people.some((p) => key(p.name) === same)) {
      return refuseStay('person-name-taken', room);
    }
  }

  const draft = draftStore(store);
  const who = [profileId, clock, newId] as const;
  const apartmentId = newId();
  const flat = await saveApartment(
    draft,
    {
      id: apartmentId,
      name: input.name,
      locatore: input.locatore,
      ...(input.address === undefined ? {} : { address: input.address }),
      ...(input.cadastre === undefined ? {} : { cadastre: input.cadastre }),
      posti: input.rooms.length,
      rooms: input.rooms,
      annualitaStart: input.annualitaStart,
      ...(input.condominioStart === undefined ? {} : { condominioStart: input.condominioStart }),
      condoDifferenceTo: input.condoDifferenceTo,
    },
    ...who,
  );
  if (flat.status === 'refused') {
    return refuse(flat.reason === 'inconsistent-store' ? flat.reason : 'invalid-apartment');
  }
  if (input.account !== undefined) {
    const account = await saveAccount(
      draft,
      { apartmentId, label: input.name, ...input.account },
      ...who,
    );
    if (account.status === 'rejected') {
      return refuse(account.reason === 'unknown-apartment' ? 'invalid-apartment' : account.reason);
    }
  }
  const contractId = newId();
  const contract = await saveContract(
    draft,
    { id: contractId, apartmentId, ...input.contract },
    ...who,
  );
  if (contract.status === 'refused') {
    return refuse(contract.reason === 'inconsistent-store' ? contract.reason : 'invalid-contract');
  }
  for (const stay of input.stays) {
    let tenantId: string;
    if ('tenantId' in stay.who) tenantId = stay.who.tenantId;
    else {
      const name = stay.who.name.trim();
      if (name === '') return refuseStay('invalid-tenancy', stay.room);
      tenantId = newId();
      await saveTenant(draft, { id: tenantId, name }, ...who);
      const card = stay.who.card ?? {};
      if (Object.values(card).some((v) => v !== undefined)) {
        const saved = await saveTenantCard(draft, { tenantId, card }, ...who);
        if (saved.status === 'refused') return refuseStay('invalid-card', stay.room);
      }
    }
    const saved = await saveTenancy(
      draft,
      {
        id: newId(),
        apartmentId,
        tenantId,
        room: stay.room,
        from: stay.from,
        ...(stay.to === undefined ? {} : { to: stay.to }),
        monthlyRent: stay.monthlyRent,
        monthlyForfait: stay.monthlyForfait,
        ...(stay.expectedDeposit === undefined ? {} : { expectedDeposit: stay.expectedDeposit }),
        contractId,
      },
      ...who,
    );
    if (saved.status === 'refused') {
      if (saved.reason === 'inconsistent-store') return refuse(saved.reason);
      return refuseStay(
        saved.reason === 'beds-conflict' || saved.reason === 'unknown-tenant'
          ? saved.reason
          : 'invalid-tenancy',
        stay.room,
        saved.month,
      );
    }
  }
  const { rentFolder, billsFolder } = input.folders ?? {};
  for (const [path, save] of [
    [rentFolder, saveRentFolder],
    [billsFolder, saveBillsFolder],
  ] as const) {
    if (path === undefined) continue;
    const saved = await save(draft, { apartmentId, path }, ...who);
    if (saved.status === 'refused') {
      return refuse(saved.reason === 'inconsistent-store' ? saved.reason : 'bad-folder');
    }
  }
  const operation = await commitDraft(
    store,
    draft,
    { profileId, kind: 'apartment.create', apartmentId, summary: 'Appartamento aggiunto.' },
    clock,
    newId,
  );
  // The apartment is always new, so the draft is never empty.
  return { status: 'created', operationId: operation?.id ?? '', apartmentId };
}
