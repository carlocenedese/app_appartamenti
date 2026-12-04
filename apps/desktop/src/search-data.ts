/**
 * What «Cerca» looks through (Figma 19, plan 59): the names, dates and amounts the screens already
 * show, each with the address of its screen. Nothing is computed and nothing is kept.
 */
import {
  ApartmentSchema,
  BillSchema,
  ContractSchema,
  TenancySchema,
  TenantSchema,
  formatEuro,
  loadAll,
} from '@bollette/core';
import type { ISODate, Store } from '@bollette/core';
import type { BalancesData } from './balances-data';
import { CATEGORIES } from './bills';
import { payableTitle } from './payables';
import type { PayablesData } from './payables-data';
import { periodsOf } from './settlement-data';
import { routeHash } from './shell';
import { day, monthName } from './view-util';

export const SEARCH_GROUPS = [
  'Appartamenti',
  'Inquilini',
  'Bollette',
  'Scadenze',
  'Saldo tra conti',
] as const;

export interface SearchEntry {
  group: (typeof SEARCH_GROUPS)[number];
  title: string;
  detail: string;
  href: string;
}

/** The tenants (one entry for each apartment they were in) and the bills of the folder. */
export async function recordEntries(store: Store, today: ISODate): Promise<SearchEntry[]> {
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const contracts = (await loadAll(store, 'contract', ContractSchema)).records;
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  const tenants = (await loadAll(store, 'tenant', TenantSchema)).records;
  const bills = (await loadAll(store, 'bill', BillSchema)).records;
  const entries: SearchEntry[] = [];
  for (const { id, name } of tenants) {
    for (const apartment of apartments) {
      const [from] = tenancies
        .filter((t) => t.tenantId === id && t.apartmentId === apartment.id)
        .map((t) => t.from)
        .sort();
      if (from === undefined) continue;
      entries.push({
        group: 'Inquilini',
        title: name,
        detail: `${apartment.name} · da ${monthName(from)}`,
        href: routeHash({
          page: 'appartamento',
          apartmentId: apartment.id,
          tab: 'inquilini',
          tenant: id,
        }),
      });
    }
  }
  const month = today.slice(0, 7);
  for (const bill of [...bills].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))) {
    const apartment = apartments.find((a) => a.id === bill.apartmentId);
    if (apartment === undefined) continue;
    // «Bollette» has the period in course only: a bill of one already over leads to its settlement.
    const end = bill.periodEnd.slice(0, 7);
    const start = bill.periodStart.slice(0, 7);
    const periods = periodsOf(
      contracts.filter((c) => c.apartmentId === apartment.id),
      apartment.annualitaStart,
    );
    // The one of its last month; else the latest it touches (a contract that ended before it).
    const period =
      periods.find((p) => p.from <= end && end <= p.to) ??
      [...periods].reverse().find((p) => p.from <= end && start <= p.to);
    const over = period !== undefined && period.to < month ? period : undefined;
    const number = bill.number === undefined ? '' : ` · N. ${bill.number}`;
    entries.push({
      group: 'Bollette',
      title: `${CATEGORIES[bill.category][0]} · ${bill.supplier}${number}`,
      detail: [
        apartment.name,
        `dal ${day(bill.periodStart)} al ${day(bill.periodEnd)}`,
        formatEuro(bill.amount),
        ...(over === undefined ? [] : [`apre il conguaglio ${over.label}`]),
        ...(period === undefined ? ['fuori dai periodi di conguaglio'] : []),
      ].join(' · '),
      href: routeHash({
        page: 'appartamento',
        apartmentId: apartment.id,
        ...(over === undefined ? { tab: 'bollette' } : { tab: 'conguaglio', period: over.label }),
      }),
    });
  }
  return entries;
}

export interface SearchSources {
  /** The ones the frame knows, when those of the payables cannot be read. */
  apartments: readonly { id: string; name: string }[];
  payables: () => Promise<PayablesData>;
  balances: () => Promise<BalancesData>;
  /** Absent with the fixed invented data: no tenants and no bills to look through. */
  records?: () => Promise<SearchEntry[]>;
}

export interface SearchIndex {
  entries: SearchEntry[];
  /** A part of the folder could not be read: what is found is not everything. */
  partial: boolean;
}

/** Everything to look through, read when the search opens: each part on its own. */
export async function searchIndex(sources: SearchSources): Promise<SearchIndex> {
  const none = () => undefined;
  const [payables, balances, records] = await Promise.all([
    sources.payables().catch(none),
    sources.balances().catch(none),
    sources.records === undefined ? [] : sources.records().catch(none),
  ]);
  const due = payables?.status === 'loaded' ? payables : undefined;
  const owed = balances?.status === 'loaded' ? balances : undefined;
  const entries = [
    ...(due?.apartments ?? sources.apartments).map(({ id, name }): SearchEntry => ({
      group: 'Appartamenti',
      title: name,
      detail: 'Affitti e pagamenti',
      href: routeHash({ page: 'appartamento', apartmentId: id, tab: 'affitti' }),
    })),
    ...(records ?? []),
    ...(due?.rows ?? []).map((row): SearchEntry => ({
      group: 'Scadenze',
      title: payableTitle(row),
      detail: [
        ...row.apartments,
        ...(row.dueDate === undefined ? [] : [`scade il ${day(row.dueDate)}`]),
        ...(row.paidOn === undefined ? [] : [`pagata il ${day(row.paidOn)}`]),
        ...(row.expected === undefined ? [] : [formatEuro(row.expected)]),
      ].join(' · '),
      href: routeHash({ page: 'scadenze' }),
    })),
    ...(owed?.cards ?? []).map((card): SearchEntry => ({
      group: 'Saldo tra conti',
      title:
        card.amount === 0
          ? `${card.creditor} e ${card.debtor}`
          : `${card.debtor} deve a ${card.creditor}`,
      detail: card.amount === 0 ? 'In pari' : formatEuro(card.amount),
      href: routeHash({ page: 'saldo-tra-conti' }),
    })),
  ];
  return {
    entries,
    partial: due === undefined || owed === undefined || records === undefined,
  };
}

/** Lower case, without accents, one kind of space: how words are compared. */
export const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    // The sign of the currency is not a word: «€63,00» and «63,00» find the same.
    .replace(/€/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('it');

/** The entries that hold every word typed; an amount also without its dots («1234,56»). */
export function searchEntries(entries: readonly SearchEntry[], query: string): SearchEntry[] {
  const words = fold(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return entries.filter((entry) => {
    const text = fold(`${entry.title} ${entry.detail}`);
    const plain = text.replace(/(\d)\.(?=\d{3})/g, '$1');
    return words.every((word) => text.includes(word) || plain.includes(word));
  });
}
