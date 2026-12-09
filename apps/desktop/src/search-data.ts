/**
 * What «Cerca» looks through (Figma 19, plan 59): the names, dates and amounts the screens already
 * show, each with the address of its screen. Nothing is computed and nothing is kept.
 */
import {
  ApartmentSchema,
  BillMatchSchema,
  BillSchema,
  ContractSchema,
  InstalmentSchema,
  MovementClassSchema,
  PaymentSchema,
  TenancySchema,
  TenantSchema,
  TransferSchema,
  formatEuro,
  listApartmentFiles,
  listExclusionProposals,
  listMovements,
  loadAll,
  movementUses,
} from '@bollette/core';
import type { ApartmentFile, FolderListingStore, ISODate, Store } from '@bollette/core';
import type { BalancesData } from './balances-data';
import { CATEGORIES } from './bills';
import { EXCLUDE_REASONS } from './movements';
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
  'Movimenti',
  'File',
] as const;

export interface SearchEntry {
  group: (typeof SEARCH_GROUPS)[number];
  title: string;
  detail: string;
  href: string;
  /** A PDF found in «Cerca» (R518, answer 29): opened with the system app, relative to the group. */
  pdf?: string;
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

const names = async (store: Store): Promise<Map<string, string>> =>
  new Map((await loadAll(store, 'apartment', ApartmentSchema)).records.map((a) => [a.id, a.name]));

/**
 * The movements of the statements (plan 85, R-G28), with `listMovements`: no reconciliation run.
 * A pending row a later statement left out (`listExclusionProposals`, the rule of «Da rivedere»)
 * is not listed. Each opens where it is seen: one nobody used waits in «Da rivedere · Movimenti»; a
 * rent its apartment's «Affitti e pagamenti», a debit matched to a bill or an instalment the
 * «Bollette» of the apartment of that item, a transfer «Saldo tra conti»; a class the apartment.
 * An excluded one (R518, answer 30) says so with its reason and opens «Notifiche», where its
 * exclusion is taken back.
 */
export async function movementEntries(store: Store): Promise<SearchEntry[]> {
  const flats = await names(store);
  const matches = (await loadAll(store, 'match', BillMatchSchema)).records;
  const classes = (await loadAll(store, 'movementClass', MovementClassSchema)).records;
  const uses = movementUses({
    classes,
    payments: (await loadAll(store, 'payment', PaymentSchema)).records,
    matches,
    transfers: (await loadAll(store, 'transfer', TransferSchema)).records,
  });
  const owners = new Map<string, string>([
    ...(await loadAll(store, 'bill', BillSchema)).records.map(
      (b) => [b.id, b.apartmentId] as const,
    ),
    ...(await loadAll(store, 'instalment', InstalmentSchema)).records.map(
      (i) => [i.id, i.apartmentId] as const,
    ),
  ]);
  const superseded = new Set((await listExclusionProposals(store)).map((p) => p.transactionId));
  return (await listMovements(store))
    .filter((m) => !superseded.has(m.transactionId))
    .map((m): SearchEntry => {
      const used = uses.get(m.transactionId) ?? [];
      const name = flats.get(m.apartmentId);
      // The item it pays, which may be of another apartment than the account.
      const matched = used.includes('abbinato')
        ? matches.find(
            (x) => x.transactionId === m.transactionId && x.confirmed && x.by !== 'assumed',
          )
        : undefined;
      const itemFlat = matched === undefined ? undefined : owners.get(matched.itemId);
      const excluded = used.includes('escluso')
        ? classes.find((c) => c.transactionId === m.transactionId)?.excludeReason
        : undefined;
      return {
        group: 'Movimenti',
        title: m.counterpartyName ?? m.description,
        detail: [
          ...(name === undefined ? [] : [name]),
          day(m.date),
          formatEuro(m.amount),
          ...(m.booked ? [] : ['in attesa di contabilizzazione']),
          ...(excluded === undefined ? [] : [`escluso: ${EXCLUDE_REASONS[excluded]}`]),
        ].join(' · '),
        href: routeHash(
          excluded !== undefined
            ? { page: 'movimenti', movement: m.transactionId }
            : itemFlat !== undefined && flats.has(itemFlat)
              ? { page: 'appartamento', apartmentId: itemFlat, tab: 'bollette' }
              : used.length === 0 || name === undefined
                ? { page: 'movimenti' }
                : used.includes('giroconto') && !used.includes('pagamento')
                  ? { page: 'saldo-tra-conti' }
                  : { page: 'appartamento', apartmentId: m.apartmentId, tab: 'affitti' },
        ),
      };
    });
}

/** The tab of its apartment that shows what a file is about (plan 85). */
function fileTab(file: ApartmentFile): 'bollette' | 'inquilini' | 'affitti' {
  if (file.folder === 'bills' || /\/(Bollette|Da_smistare)\//i.test(`/${file.path}`))
    return 'bollette';
  if (file.folder === 'rent' || /\/Contratt/i.test(`/${file.path}`)) return 'inquilini';
  return 'affitti';
}

/**
 * The files of the apartments' folders (plan 85, `listApartmentFiles`): names only. A PDF opens
 * with the system app (R518, answer 29); any other file leads to the tab of its apartment.
 */
export async function fileEntries(store: FolderListingStore): Promise<SearchEntry[]> {
  const flats = await names(store);
  return (await listApartmentFiles(store)).map((file): SearchEntry => ({
    group: 'File',
    title: file.name,
    // Review M9: said before it happens, the PDF opens outside Robin.
    detail: [
      flats.get(file.apartmentId) ?? '',
      file.path.slice(0, -file.name.length - 1),
      ...(/\.pdf$/i.test(file.name) ? ['si apre con l’app di sistema'] : []),
    ].join(' · '),
    href: routeHash({ page: 'appartamento', apartmentId: file.apartmentId, tab: fileTab(file) }),
    ...(/\.pdf$/i.test(file.name) ? { pdf: file.path } : {}),
  }));
}

export interface SearchSources {
  /** The ones the frame knows, when those of the payables cannot be read. */
  apartments: readonly { id: string; name: string }[];
  payables: () => Promise<PayablesData>;
  balances: () => Promise<BalancesData>;
  /** Absent with the fixed invented data: no tenants and no bills to look through. */
  records?: () => Promise<SearchEntry[]>;
  /** The same for the movements and the files (plan 85). */
  movements?: () => Promise<SearchEntry[]>;
  files?: () => Promise<SearchEntry[]>;
}

export interface SearchIndex {
  entries: SearchEntry[];
  /** A part of the folder could not be read: what is found is not everything. */
  partial: boolean;
  /**
   * The files, still being read (plan 85): the rest is shown at once, they come after;
   * `undefined` when they cannot be read.
   */
  more?: Promise<SearchEntry[] | undefined>;
}

/** Everything to look through, read when the search opens: each part on its own. */
export async function searchIndex(sources: SearchSources): Promise<SearchIndex> {
  const none = () => undefined;
  const optional = (read?: () => Promise<SearchEntry[]>) =>
    read === undefined ? [] : read().catch(none);
  // The walk of the folders is the slow part: nothing waits for it.
  const more = sources.files?.().catch(none);
  const [payables, balances, records, movements] = await Promise.all([
    sources.payables().catch(none),
    sources.balances().catch(none),
    optional(sources.records),
    optional(sources.movements),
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
    ...(movements ?? []),
  ];
  return {
    entries,
    partial:
      due === undefined || owed === undefined || records === undefined || movements === undefined,
    ...(more === undefined ? {} : { more }),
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
