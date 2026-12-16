/**
 * R552 (user1, 16 Dec 2026, «Sì, aggiungilo»): «Nuovo contratto» with «Chi resta». The new
 * contract and a stay in it for each tenant who stays, written together as one `contract.save`
 * operation through the commands of the core in a draft of the folder (as `createApartment`), so
 * every refusal of those commands holds and one undo takes everything back.
 */
import { isPresent } from './conguaglio';
import { withContractEnds } from './contract';
import { saveContract } from './contract-store';
import type { SaveContractResult } from './contract-store';
import { commitDraft, draftStore } from './draft';
import { writesBlocked } from './journal';
import { ContractSchema, TenancySchema } from './model';
import type { Contract, Tenancy } from './model';
import type { YearMonth } from './period';
import { loadAll } from './store/load';
import type { Store } from './store/store';
import { endTenancy, saveTenancy } from './tenancy-store';
import type { TenancyRefusal } from './tenancy-store';

/**
 * The live stays of `contract`'s apartment present in its last month, the stays ended as the
 * settlement ends them (`withContractEnds`): who can stay into the contract after it.
 */
export function stayingTenancies(
  contract: Contract,
  contracts: readonly Contract[],
  tenancies: readonly Tenancy[],
): Tenancy[] {
  const own = tenancies.filter((t) => t.deleted !== true && t.apartmentId === contract.apartmentId);
  const ended = withContractEnds(own, contracts);
  return own.filter((_, i) => isPresent(ended[i] as Tenancy, contract.end));
}

export interface RenewContractInput {
  apartmentId: string;
  contract: Pick<Contract, 'type' | 'start' | 'end' | 'settlement'>;
  /** The stays that continue: each among `stayingTenancies` of the latest contract before it. */
  continuing: string[];
}

export type RenewContractResult =
  | { status: 'saved'; operationId: string; contractId: string; tenancyIds: string[] }
  | Extract<SaveContractResult, { status: 'refused' }>
  | {
      status: 'refused';
      /** `not-staying`: a continuing stay is not one present at the end of the contract before. */
      reason: Exclude<TenancyRefusal, 'period-in-use'> | 'not-staying';
      tenancyId: string;
      month?: YearMonth;
    }
  | { status: 'refused'; reason: 'period-in-use'; tenancyId: string; recordIds: string[] };

/**
 * Adds the contract of `input` (a new id) and, for each continuing stay, a new stay of the same
 * tenant from the contract's first month: same room, rent, flat charge and expected deposit,
 * without last month (or the planned one of the stay, when after the end of its contract, at most
 * the end of the new one).
 * The stay continued ends with its contract: its `to` is written as that contract's last month,
 * since a stay without `to` would last until the tenant's latest contract, the new one (F9 a).
 * Order in the draft (R552): the old stays end, the new stays are saved, then the contract linking
 * them, so the periods are checked (`period-in-use`) on the final state, not on one where nobody
 * stays. Refused without writing: `inconsistent-store`; `not-staying` (a continuing stay that is
 * not among `stayingTenancies` of the latest contract starting before the new one, the new
 * contract starts within its months, or the stay's planned last month falls between the two);
 * then whatever a command refuses on the draft. A closed period throws `ClosedPeriodError` (F5),
 * writing nothing.
 */
export async function renewContract(
  store: Store,
  input: RenewContractInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<RenewContractResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const who = [profileId, clock, newId] as const;
  const { apartmentId, contract } = input;
  const contracts = (await loadAll(store, 'contract', ContractSchema)).records.filter(
    (c) => c.apartmentId === apartmentId,
  );
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  const before = contracts
    .filter((c) => c.start < contract.start)
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .at(-1);
  const staying =
    before === undefined || before.end >= contract.start
      ? []
      : stayingTenancies(before, contracts, tenancies);
  const stays: Tenancy[] = [];
  for (const id of new Set(input.continuing)) {
    const stay = staying.find((t) => t.id === id);
    // R552 review: a planned exit in the months between the contracts is kept, not continued.
    if (
      stay === undefined ||
      (stay.to !== undefined && stay.to < contract.start && stay.to > (before as Contract).end)
    ) {
      return { status: 'refused', reason: 'not-staying', tenancyId: id };
    }
    stays.push(stay);
  }

  const draft = draftStore(store);
  const newIds: string[] = [];
  for (const stay of stays) {
    // `before` is defined: `staying` is empty without it. The stay is there in its last month.
    const { end } = before as Contract;
    const planned = stay.to !== undefined && stay.to > end ? stay.to : undefined;
    if (stay.to === undefined || planned !== undefined) {
      const ended = await endTenancy(draft, { tenancyId: stay.id, lastMonth: end }, ...who);
      if (ended.status === 'refused') return stayRefusal(ended, stay.id);
    }
    const id = newId();
    const saved = await saveTenancy(
      draft,
      {
        id,
        apartmentId,
        tenantId: stay.tenantId,
        ...(stay.room === undefined ? {} : { room: stay.room }),
        from: contract.start,
        ...(planned === undefined ? {} : { to: planned > contract.end ? contract.end : planned }),
        monthlyRent: stay.monthlyRent,
        monthlyForfait: stay.monthlyForfait,
        ...(stay.expectedDeposit === undefined ? {} : { expectedDeposit: stay.expectedDeposit }),
      },
      ...who,
    );
    if (saved.status === 'refused') return stayRefusal(saved, stay.id);
    newIds.push(id);
  }
  const contractId = newId();
  const saved = await saveContract(
    draft,
    {
      id: contractId,
      apartmentId,
      ...contract,
      ...(newIds.length === 0 ? {} : { tenancyIds: newIds }),
    },
    ...who,
  );
  if (saved.status === 'refused') return saved;
  const operation = await commitDraft(
    store,
    draft,
    { profileId, kind: 'contract.save', apartmentId, summary: 'Contratto aggiunto.' },
    clock,
    newId,
  );
  // The contract is always new, so the draft is never empty.
  return { status: 'saved', operationId: operation?.id ?? '', contractId, tenancyIds: newIds };
}

function stayRefusal(
  result: { reason: TenancyRefusal; month?: YearMonth; recordIds?: string[] },
  tenancyId: string,
): RenewContractResult {
  if (result.reason === 'period-in-use') {
    return {
      status: 'refused',
      reason: 'period-in-use',
      tenancyId,
      recordIds: result.recordIds ?? [],
    };
  }
  return {
    status: 'refused',
    reason: result.reason,
    tenancyId,
    ...(result.month === undefined ? {} : { month: result.month }),
  };
}
