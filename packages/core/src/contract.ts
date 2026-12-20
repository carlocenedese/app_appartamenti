/**
 * Lease contracts (plan 7): the rent of a month from the contract's history, and the read-only
 * checks between contracts, tenancies and deposits. Pure: nothing here writes or corrects data.
 */
import { collectedForfait, isPresent } from './conguaglio';
import type { Contract, ContractRent, Payment, Tenancy } from './model';
import { cents } from './money';
import type { Cents } from './money';
import { addMonths, settlementPeriods } from './period';
import type { AnnualitaStart, SettlementMode, SettlementPeriod, YearMonth } from './period';
import { MONTH_NAMES } from './tari-note';
import { compareText } from './text';

/**
 * The cedolare ESTIMATE (R182): `totalRent × rateBp / 10000`, one rounding to the cent, half up.
 * Both figures are data typed by user1; the result is only shown, to be confirmed by user1.
 */
export function cedolareExpected(totalRent: Cents, rateBp: number): Cents {
  // BigInt: the product can pass Number.MAX_SAFE_INTEGER; rateBp <= 10000 keeps the result safe.
  return cents(Number((BigInt(totalRent) * BigInt(rateBp) + 5000n) / 10000n));
}

/**
 * The rate of the estimate of `apartmentId` in `year`: the one `cedolareRateBp` of its live
 * contracts with a month in the year, all `cedolare` with a rate; none for a mixed year (one of
 * them not `cedolare` or without a rate), for two different rates, or with no contract (R182).
 */
export function cedolareRateForYear(
  contracts: readonly Contract[],
  apartmentId: string,
  year: string,
): number | undefined {
  const rates = new Set(
    contracts
      .filter(
        (c) =>
          c.deleted !== true &&
          c.apartmentId === apartmentId &&
          c.start <= `${year}-12` &&
          `${year}-01` <= c.end,
      )
      .map((c) => (c.taxRegime === 'cedolare' ? c.cedolareRateBp : undefined)),
  );
  const [rate, ...others] = [...rates];
  return others.length === 0 ? rate : undefined;
}

/** The rents of `months` per calendar year: each month up to what was due, no forfait, no excess. */
function rentsByYear(input: {
  apartmentId: string;
  tenancies: readonly Tenancy[];
  payments: readonly Payment[];
  months: YearMonth[];
}): Map<string, number> {
  const own = <T extends { apartmentId: string }>(list: readonly T[]): T[] =>
    list.filter((r) => r.apartmentId === input.apartmentId);
  const rents = new Map<string, number>();
  for (const row of collectedForfait({
    tenancies: own(input.tenancies),
    payments: own(input.payments),
    months: input.months,
  })) {
    const year = row.month.slice(0, 4);
    const rent = Math.min(Math.max(row.paid, 0), row.rentDue);
    rents.set(year, (rents.get(year) ?? 0) + rent);
  }
  return rents;
}

/** #69 (R535, D1 = A): the rent collected for `months` of `apartmentId`, the base of `cedolareOnRents`. */
export function rentsCollected(input: {
  apartmentId: string;
  tenancies: readonly Tenancy[];
  payments: readonly Payment[];
  months: YearMonth[];
}): Cents {
  return cents([...rentsByYear(input).values()].reduce((a, b) => a + b, 0));
}

/**
 * Rule 7 of 4 Dec 2026: the cedolare of an apartment «ripartita» on the rents collected for
 * `months` (the rent of each month up to what was due, without the flat charge nor the excess, as
 * R4), at the rate of the contracts of each calendar year; one rounding a year. None when a year
 * with rents has no single rate (R182). To show only.
 */
export function cedolareOnRents(input: {
  apartmentId: string;
  contracts: readonly Contract[];
  tenancies: readonly Tenancy[];
  payments: readonly Payment[];
  months: YearMonth[];
}): Cents | undefined {
  const rents = rentsByYear(input);
  let total = 0;
  for (const [year, rent] of rents) {
    if (rent === 0) continue;
    const rate = cedolareRateForYear(input.contracts, input.apartmentId, year);
    if (rate === undefined) return undefined;
    total += cedolareExpected(cents(rent), rate);
  }
  return cents(total);
}

/**
 * F9 a (decided by user1 on 19 Nov 2026): a stay without `to` lasts until the end of the tenant's
 * latest contract in that apartment, renewals written as new contracts included. A contract is the
 * tenant's when it links a stay of the tenant there (`tenancyIds`): a renewal counts once it links
 * the tenant (answer of user1 to round 3: a contract that links no stay is nobody's renewal); a
 * contract ending before this stay starts is not taken (a returning tenant). With no contract of
 * the tenant the stay stays open, and the Home says so (`presenza:oltre-il-contratto`). Only for
 * reading what to calculate: a write never stores the derived `to`.
 */
export function withContractEnds(tenancies: Tenancy[], contracts: readonly Contract[]): Tenancy[] {
  const live = contracts.filter((c) => c.deleted !== true);
  return tenancies.map((t) => {
    if (t.to !== undefined || t.deleted === true) return t;
    const end = contractEndOf(t, tenancies, live);
    return end === undefined || end < t.from ? t : { ...t, to: end };
  });
}

/**
 * A part of a period split by a change of tenants (R550): the label of the whole period and which
 * part, for the screens that name it in another language; `label` stays the Italian one.
 */
export interface PeriodSplit {
  of: string;
  /** «fino a marzo», «da aprile», «solo maggio», «da aprile a giugno». */
  kind: 'until' | 'from' | 'only' | 'between';
}

/** A settlement period of an apartment, with the settlement of the contract it starts in. */
export type ApartmentPeriod = SettlementPeriod & {
  settlement: SettlementMode;
  split?: PeriodSplit;
};

// A lease year, a half or a quarter has each month once: its name is enough, and a label ending
// in a space and a number would read as an iCloud copy of the record of its closing.
const monthWords = (month: YearMonth): string => MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? '';
/** «a marzo», «ad aprile». */
const toMonth = (month: YearMonth): string =>
  `${/^[ao]/.test(monthWords(month)) ? 'ad' : 'a'} ${monthWords(month)}`;

/**
 * R550 (user1, 16 Dec 2026): the settlement periods of the live contracts of an apartment, oldest
 * first. A period that two consecutive contracts both touch (a lease year, quarter or half cut by
 * the change of contract, gap included) is one period with its label, over the months of both,
 * «unico a meno di cambio inquilini»: when the tenants with a stay in the last month of the old
 * contract are not those with a stay in the first month of the new one (by `tenantId`, stays
 * ended as `withContractEnds` ends them), it is split there, each part labelled by the names of
 * its months: «2026-27, fino a marzo» (or «fino ad aprile»), «2026-27, da aprile», a middle part
 * «2026-27, da aprile a giugno», of one month «2026-27, solo maggio». The months of a gap between
 * the contracts stay inside the period; in a split, in the part before the gap. Spans of one label that overlap (overlapping contracts) or come from contracts settled
 * differently (an `intero-contratto` 2026-27 and a lease year 2026-27) are left apart: the
 * settlement refuses them (`ambiguous-period`). A contract the settlement cannot read
 * (`settlementPeriods` throws) throws, or is left out with `skipUnreadable`.
 */
export function contractPeriods(
  contracts: readonly Contract[],
  annualitaStart: AnnualitaStart,
  tenancies: readonly Tenancy[],
  options: { skipUnreadable?: boolean } = {},
): ApartmentPeriod[] {
  const live = contracts.filter((c) => c.deleted !== true);
  const byLabel = new Map<string, ApartmentPeriod[]>();
  for (const contract of live) {
    let periods;
    try {
      periods = settlementPeriods(contract, annualitaStart);
    } catch (error) {
      if (options.skipUnreadable === true && error instanceof RangeError) continue;
      throw error;
    }
    for (const p of periods) {
      byLabel.set(p.label, [
        ...(byLabel.get(p.label) ?? []),
        { ...p, settlement: contract.settlement },
      ]);
    }
  }
  const homes = new Set(live.map((c) => c.apartmentId));
  const stays = withContractEnds(
    tenancies.filter((t) => t.deleted !== true && homes.has(t.apartmentId)),
    live,
  );
  const tenantsIn = (month: YearMonth): string =>
    [...new Set(stays.filter((t) => isPresent(t, month)).map((t) => t.tenantId))]
      .sort(compareText)
      .join('\u0000');
  const byMonths = (a: ApartmentPeriod, b: ApartmentPeriod): number =>
    compareText(a.from, b.from) || compareText(a.to, b.to);
  const out: ApartmentPeriod[] = [];
  for (const [label, spans] of byLabel) {
    spans.sort(byMonths);
    const apart = spans.some(
      (p, i) =>
        i > 0 &&
        (p.from <= (spans[i - 1] as ApartmentPeriod).to || p.settlement !== spans[0]?.settlement),
    );
    if (apart) {
      out.push(...spans);
      continue;
    }
    const parts: ApartmentPeriod[] = [];
    for (const p of spans) {
      const last = parts.at(-1);
      if (last !== undefined && tenantsIn(last.to) === tenantsIn(p.from)) last.to = p.to;
      else {
        // Review R550: the months between two contracts belong to the part before them.
        if (last !== undefined) last.to = addMonths(p.from, -1);
        parts.push({ ...p });
      }
    }
    out.push(
      ...parts.map((p, i) => {
        if (parts.length === 1) return p;
        const kind: PeriodSplit['kind'] =
          i === 0
            ? 'until'
            : i === parts.length - 1
              ? 'from'
              : p.from === p.to
                ? 'only'
                : 'between';
        const part = {
          until: `fino ${toMonth(p.to)}`,
          from: `da ${monthWords(p.from)}`,
          only: `solo ${monthWords(p.from)}`,
          between: `da ${monthWords(p.from)} ${toMonth(p.to)}`,
        }[kind];
        return { ...p, label: `${label}, ${part}`, split: { of: label, kind } };
      }),
    );
  }
  return out.sort(byMonths);
}

/** The end `withContractEnds` gives a stay without `to`, `undefined` when none. */
export function contractEndOf(
  stay: Tenancy,
  tenancies: readonly Tenancy[],
  contracts: readonly Contract[],
): YearMonth | undefined {
  const mine = new Set(
    tenancies
      .filter(
        (t) =>
          t.deleted !== true && t.tenantId === stay.tenantId && t.apartmentId === stay.apartmentId,
      )
      .map((t) => t.id),
  );
  let end: YearMonth | undefined;
  for (const c of contracts) {
    if (c.deleted === true || c.apartmentId !== stay.apartmentId || c.end < stay.from) continue;
    if (!(c.tenancyIds ?? []).some((id) => mine.has(id))) continue;
    if (end === undefined || c.end > end) end = c.end;
  }
  return end;
}

/** The entry of `rent` with the largest `from` not after `month`; none before the first entry. */
export function rentForMonth(
  contract: Pick<Contract, 'rent'>,
  month: YearMonth,
): ContractRent | undefined {
  // `rent` is sorted by `from` (schema refine).
  return [...(contract.rent ?? [])].reverse().find((entry) => entry.from <= month);
}

export type ContractCheckCode =
  | 'unknown-tenancy'
  | 'tenancy-other-apartment'
  | 'tenancy-outside-contract'
  | 'tenancy-linked-twice'
  | 'unlinked-tenancy'
  | 'unknown-deposit'
  | 'deposit-other-tenant'
  | 'rent-differs'
  | 'contract-overlap'
  | 'takeover-unlinked'
  | 'takeover-dates'
  | 'payment-after-end';

export interface ContractCheck {
  code: ContractCheckCode;
  contractId: string;
  /** `contract-overlap`: the other live contract of the apartment, after `contractId` by id. */
  otherContractId?: string;
  tenancyId?: string;
  paymentId?: string;
  from?: YearMonth;
  to?: YearMonth;
  expected?: Cents;
  actual?: Cents;
}

const overlaps = (tenancy: Tenancy, contract: Contract): boolean =>
  tenancy.from <= contract.end && (tenancy.to === undefined || contract.start <= tenancy.to);

const compare = (a: string | undefined, b: string | undefined): number => {
  const [x, y] = [a ?? '', b ?? ''];
  return x < y ? -1 : x > y ? 1 : 0;
};

/**
 * The checks of the live contracts (plan 7, design section 3), ordered by `contractId`, `code`,
 * `otherContractId`, `tenancyId`, `paymentId`, `from`. A list to show, never a correction and never a block.
 */
export function contractChecks(input: {
  contracts: readonly Contract[];
  tenancies: readonly Tenancy[];
  payments: readonly Payment[];
  asOf: YearMonth;
}): ContractCheck[] {
  const contracts = input.contracts.filter((c) => c.deleted !== true);
  // F9 a (I2): a stay without end ends with the tenant's latest contract, as the settlement reads it.
  const tenancies = new Map(
    withContractEnds(
      input.tenancies.filter((t) => t.deleted !== true),
      contracts,
    ).map((t) => [t.id, t]),
  );
  const payments = new Map(input.payments.filter((p) => p.deleted !== true).map((p) => [p.id, p]));
  const linkCount = new Map<string, number>();
  for (const id of contracts.flatMap((c) => c.tenancyIds ?? [])) {
    linkCount.set(id, (linkCount.get(id) ?? 0) + 1);
  }
  const out: ContractCheck[] = [];

  for (const contract of contracts) {
    const contractId = contract.id;
    const linked: Tenancy[] = [];
    for (const tenancyId of contract.tenancyIds ?? []) {
      const tenancy = tenancies.get(tenancyId);
      const at = { contractId, tenancyId };
      if (tenancy === undefined) {
        out.push({ code: 'unknown-tenancy', ...at });
        continue;
      }
      linked.push(tenancy);
      if (tenancy.apartmentId !== contract.apartmentId) {
        out.push({ code: 'tenancy-other-apartment', ...at });
      } else if (
        tenancy.from < contract.start ||
        tenancy.to === undefined ||
        tenancy.to > contract.end
      ) {
        out.push({ code: 'tenancy-outside-contract', ...at });
      }
      if ((linkCount.get(tenancyId) ?? 0) > 1) out.push({ code: 'tenancy-linked-twice', ...at });
    }
    const tenants = new Set(linked.map((t) => t.tenantId));
    for (const paymentId of contract.depositPaymentIds ?? []) {
      const payment = payments.get(paymentId);
      if (
        payment === undefined ||
        payment.kind !== 'caparra' ||
        payment.apartmentId !== contract.apartmentId
      ) {
        out.push({ code: 'unknown-deposit', contractId, paymentId });
      } else if (!tenants.has(payment.tenantId)) {
        out.push({ code: 'deposit-other-tenant', contractId, paymentId });
      }
    }
    // Plan 11: takeovers written by hand or left by a later `contratto` without them.
    for (const t of contract.takeovers ?? []) {
      const at = { contractId, tenancyId: t.inTenancyId, from: t.month };
      const ids = contract.tenancyIds ?? [];
      if (!ids.includes(t.outTenancyId) || !ids.includes(t.inTenancyId)) {
        out.push({ code: 'takeover-unlinked', ...at });
        continue;
      }
      const leaving = tenancies.get(t.outTenancyId);
      const entering = tenancies.get(t.inTenancyId);
      if (
        leaving === undefined ||
        entering === undefined ||
        entering.from !== t.month ||
        leaving.to !== addMonths(t.month, -1)
      ) {
        out.push({ code: 'takeover-dates', ...at });
      }
    }
    // Plan 11: a confirmed rent for a month after the end of a linked stay, with no other stay of
    // the tenant in the apartment that month: a warning only (question 13 of the design).
    for (const tenancy of linked) {
      if (tenancy.to === undefined) continue;
      const end = tenancy.to;
      for (const payment of payments.values()) {
        const month = payment.forMonth ?? (payment.date.slice(0, 7) as YearMonth);
        if (
          payment.kind === 'canone' &&
          payment.confirmed &&
          payment.tenantId === tenancy.tenantId &&
          payment.apartmentId === tenancy.apartmentId &&
          month > end &&
          ![...tenancies.values()].some(
            (o) =>
              o.tenantId === tenancy.tenantId &&
              o.apartmentId === tenancy.apartmentId &&
              isPresent(o, month),
          )
        ) {
          out.push({
            code: 'payment-after-end',
            contractId,
            tenancyId: tenancy.id,
            paymentId: payment.id,
            from: month,
          });
        }
      }
    }
  }

  for (const contract of contracts)
    out.push(...rentDiffers(contract, [...tenancies.values()], input.asOf));

  // Two live contracts of one apartment with months in common: two rents for the same month.
  const byId = [...contracts].sort((a, b) => compare(a.id, b.id));
  byId.forEach((a, i) => {
    for (const b of byId.slice(i + 1)) {
      const from = a.start > b.start ? a.start : b.start;
      const to = a.end < b.end ? a.end : b.end;
      if (a.apartmentId === b.apartmentId && from <= to) {
        out.push({ code: 'contract-overlap', contractId: a.id, otherContractId: b.id, from, to });
      }
    }
  });

  // Only where the apartment uses links, so apartments without them give no warning per tenancy.
  const linking = contracts
    .filter((c) => c.tenancyIds !== undefined)
    .sort((a, b) => compare(a.id, b.id));
  for (const tenancy of tenancies.values()) {
    if (linkCount.has(tenancy.id)) continue;
    const first = linking.find(
      (c) => c.apartmentId === tenancy.apartmentId && overlaps(tenancy, c),
    );
    if (first !== undefined) {
      out.push({ code: 'unlinked-tenancy', contractId: first.id, tenancyId: tenancy.id });
    }
  }

  return out.sort(
    (a, b) =>
      compare(a.contractId, b.contractId) ||
      compare(a.code, b.code) ||
      compare(a.otherContractId, b.otherContractId) ||
      compare(a.tenancyId, b.tenancyId) ||
      compare(a.paymentId, b.paymentId) ||
      compare(a.from, b.from),
  );
}

/**
 * R4 on the rent history: for each month from `start` to `min(end, asOf)` with a known rent, the
 * contract's rent plus advance against the rent plus flat charge of every live tenancy of the
 * apartment present in the month (linked or not). Equal consecutive months form one interval.
 */
function rentDiffers(
  contract: Contract,
  tenancies: readonly Tenancy[],
  asOf: YearMonth,
): ContractCheck[] {
  const own = tenancies.filter((t) => t.apartmentId === contract.apartmentId);
  const last = contract.end < asOf ? contract.end : asOf;
  const out: ContractCheck[] = [];
  let open: ContractCheck | undefined;
  for (let month = contract.start; month <= last; month = addMonths(month, 1)) {
    const rent = rentForMonth(contract, month);
    const expected = rent === undefined ? undefined : rent.monthlyRent + rent.monthlyAdvance;
    const actual = own
      .filter((t) => isPresent(t, month))
      .reduce((sum, t) => sum + t.monthlyRent + t.monthlyForfait, 0);
    if (expected === undefined || expected === actual) {
      open = undefined;
    } else if (open?.expected === expected && open.actual === actual) {
      open.to = month;
    } else {
      open = {
        code: 'rent-differs',
        contractId: contract.id,
        from: month,
        to: month,
        expected: cents(expected),
        actual: cents(actual),
      };
      out.push(open);
    }
  }
  return out;
}
