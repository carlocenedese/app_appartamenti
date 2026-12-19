/**
 * R571 (user1, 18 Dec 2026, «A: learn on confirm»): the supply codes of a bill a person confirmed
 * become the apartment's `supplyCodes`, so that the next bill of a trusted supplier registers by
 * itself; undoing that confirmation takes back the codes it added.
 */
import type { ExtractionResult } from './extraction';
import { commitChange, readJournal } from './journal';
import { ApartmentSchema } from './model';
import type { Apartment } from './model';
import { parseOrThrow } from './parse';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { liveSupplies, sameCode } from './supply-store';

/** The kind of the operations that add learned codes to an apartment or take them back. */
export const CODES_KIND = 'apartment.codes';

/** The id of the operation that learns the codes of the registration `registrationId`. */
const learnId = (registrationId: string): string => `codes-${registrationId}`;

const compact = (code: string): string => code.replace(/\s+/g, '').toUpperCase();

/**
 * The codes a confirmed reading teaches: its POD and PDR, which name one supply; the customer
 * code only when it has neither, since one customer code may cover several apartments.
 */
export function codesToLearn(result: ExtractionResult): string[] {
  const supply = result.identifiers.filter((i) => i.kind === 'pod' || i.kind === 'pdr');
  const chosen = supply.length > 0 ? supply : result.identifiers;
  const codes: string[] = [];
  for (const { value } of chosen) {
    const code = compact(value);
    if (code !== '' && !codes.some((c) => sameCode(c, code))) codes.push(code);
  }
  return codes;
}

const summary = (n: number, added: boolean): string =>
  added
    ? n === 1
      ? 'Aggiunto un codice di utenza a un appartamento.'
      : `Aggiunti ${String(n)} codici di utenza a un appartamento.`
    : n === 1
      ? 'Tolto un codice di utenza da un appartamento.'
      : `Tolti ${String(n)} codici di utenza da un appartamento.`;

const withCodes = (apartment: Apartment, codes: string[]): Apartment => {
  const rest = Object.fromEntries(Object.entries(apartment).filter(([k]) => k !== 'supplyCodes'));
  return parseOrThrow(
    ApartmentSchema,
    { ...rest, rev: apartment.rev + 1, ...(codes.length === 0 ? {} : { supplyCodes: codes }) },
    'apartment',
  );
};

/**
 * After the registration `registrationId` of `result` for `apartmentId`, one operation
 * `apartment.codes` that adds the codes of `codesToLearn` the apartment does not have yet. A code
 * another live apartment already has is left out: the check of the apartment's codes would then
 * accept on both a bill put in the wrong folder. Returns the operation id, or `undefined` when
 * nothing was new.
 */
export async function learnSupplyCodes(
  store: Store,
  apartmentId: string,
  result: ExtractionResult,
  registrationId: string,
  profileId: string,
  clock: () => string,
): Promise<string | undefined> {
  const apartments = (await loadAll(store, 'apartment', ApartmentSchema)).records;
  const apartment = apartments.find((a) => a.id === apartmentId);
  if (apartment === undefined) return undefined;
  const others = apartments.filter((a) => a.id !== apartmentId).flatMap((a) => a.supplyCodes ?? []);
  const own = apartment.supplyCodes ?? [];
  const added = codesToLearn(result).filter(
    (code) => ![...own, ...others].some((c) => sameCode(c, code)),
  );
  if (added.length === 0) return undefined;
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: CODES_KIND,
      apartmentId,
      summary: summary(added.length, true),
      changes: [
        {
          path: recordPath('apartment', apartmentId),
          before: apartment,
          after: withCodes(apartment, [...own, ...added]),
        },
      ],
    },
    clock,
    () => learnId(registrationId),
  );
  return operation.id;
}

/**
 * After the undo of the registrations `registrationIds`: the codes their confirmation learned
 * (`learnSupplyCodes`) leave the apartment as it is now, one operation `apartment.codes` per
 * apartment. A code taken away since stays away; one a live supply of the apartment uses stays
 * (`codes-in-use`). Returns the ids of the operations written.
 */
export async function forgetLearnedCodes(
  store: Store,
  registrationIds: readonly string[],
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<string[]> {
  if (registrationIds.length === 0) return [];
  const wanted = new Set(registrationIds.map(learnId));
  const { operations } = await readJournal(store);
  const undone = new Set(operations.flatMap((o) => (o.undoes === undefined ? [] : [o.undoes])));
  const taughtBy = (op: (typeof operations)[number]): string[] => {
    const change = op.changes[0];
    const before = (change?.before as Apartment | undefined)?.supplyCodes ?? [];
    return ((change?.after as Apartment | undefined)?.supplyCodes ?? []).filter(
      (c) => !before.some((b) => sameCode(b, c)),
    );
  };
  const written: string[] = [];
  for (const [at, op] of operations.entries()) {
    if (op.kind !== CODES_KIND || !wanted.has(op.id)) continue;
    // A code a later confirmation learned again, still in force, is that one's to take back.
    const relearned = operations
      .slice(at + 1)
      .filter(
        (o) =>
          o.kind === CODES_KIND &&
          o.id.startsWith('codes-') &&
          o.apartmentId === op.apartmentId &&
          !undone.has(o.id),
      )
      .flatMap(taughtBy);
    const taught = taughtBy(op).filter((c) => !relearned.some((r) => sameCode(r, c)));
    const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
      (a) => a.id === op.apartmentId,
    );
    if (apartment === undefined) continue;
    const used = (await liveSupplies(store))
      .filter((s) => s.apartments.some((a) => a.apartmentId === apartment.id))
      .flatMap((s) => s.supplyCodes ?? []);
    const own = apartment.supplyCodes ?? [];
    const gone = own.filter(
      (c) => taught.some((t) => sameCode(t, c)) && !used.some((u) => sameCode(u, c)),
    );
    if (gone.length === 0) continue;
    const operation = await commitChange(
      store,
      {
        profileId,
        kind: CODES_KIND,
        apartmentId: apartment.id,
        summary: summary(gone.length, false),
        changes: [
          {
            path: recordPath('apartment', apartment.id),
            before: apartment,
            after: withCodes(
              apartment,
              own.filter((c) => !gone.includes(c)),
            ),
          },
        ],
      },
      clock,
      newId,
    );
    written.push(operation.id);
  }
  return written;
}
