/**
 * R565: the suppliers of the utilities of an apartment, as its bills say them, each with the
 * supplier profile Robin reads its PDFs with. Pure: the records are arguments.
 */
import { BillCategorySchema } from './model';
import type { Bill, SupplierProfile } from './model';
import { compareText } from './text';

export interface ApartmentSupplier {
  /** As the latest bill writes it, trimmed. */
  supplier: string;
  category: Bill['category'];
  /** The newest `issueDate` of its bills; none when no bill has one. */
  lastBill?: NonNullable<Bill['issueDate']>;
  /** The bill profile in use for it, when there is one. */
  profile?: SupplierProfile;
}

const fold = (name: string): string => name.trim().toLocaleLowerCase('it');
const order = (category: string): number =>
  BillCategorySchema.options.indexOf(category as Bill['category']);

/** The newer of two bills: by issue date, then end of period, then id. */
const newer = (a: Bill, b: Bill): boolean =>
  (a.issueDate ?? '') !== (b.issueDate ?? '')
    ? (a.issueDate ?? '') > (b.issueDate ?? '')
    : a.periodEnd !== b.periodEnd
      ? a.periodEnd > b.periodEnd
      : a.id > b.id;

/**
 * One row per supplier (trimmed, case folded) and category among the live bills of
 * `apartmentId`, sorted by category then supplier. Its profile: a live `bill` profile of that
 * category and supplier; of several, the open-ended one with the latest `validFrom` (then id),
 * else the latest to start.
 */
export function suppliersOfApartment(
  bills: readonly Bill[],
  profiles: readonly SupplierProfile[],
  apartmentId: string,
): ApartmentSupplier[] {
  const groups = new Map<string, { latest: Bill; lastBill?: string }>();
  for (const bill of bills) {
    if (bill.deleted === true || bill.apartmentId !== apartmentId) continue;
    const key = `${bill.category}\u0000${fold(bill.supplier)}`;
    const group = groups.get(key);
    const issued = bill.issueDate;
    if (group === undefined) {
      groups.set(key, { latest: bill, ...(issued === undefined ? {} : { lastBill: issued }) });
      continue;
    }
    if (newer(bill, group.latest)) group.latest = bill;
    if (issued !== undefined && (group.lastBill === undefined || issued > group.lastBill)) {
      group.lastBill = issued;
    }
  }
  const rank = (p: SupplierProfile): string =>
    `${p.validTo === undefined ? '1' : '0'}${p.validFrom}\u0000${p.id}`;
  return [...groups.values()]
    .map(({ latest, lastBill }): ApartmentSupplier => {
      const profile = profiles
        .filter(
          (p) =>
            p.deleted !== true &&
            p.kind === 'bill' &&
            p.category === latest.category &&
            fold(p.supplier) === fold(latest.supplier),
        )
        .sort((a, b) => compareText(rank(b), rank(a)))[0];
      return {
        supplier: latest.supplier.trim(),
        category: latest.category,
        ...(lastBill === undefined ? {} : { lastBill: lastBill as ApartmentSupplier['lastBill'] }),
        ...(profile === undefined ? {} : { profile }),
      };
    })
    .sort(
      (a, b) =>
        order(a.category) - order(b.category) || compareText(fold(a.supplier), fold(b.supplier)),
    );
}
