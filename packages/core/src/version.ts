/**
 * Version compatibility between the app and a shared workspace folder. Two numbers are at play:
 * `schemaVersion` describes the layout of the whole folder, `minAppVersion` is the oldest app
 * allowed to write to it. The record `v` (the shape of a single record) is separate and is
 * handled by the store.
 */
import type { Workspace } from './model';

/** Version of the engine; a settlement records it so that a snapshot can be reproduced. */
export const CORE_VERSION = '0.1.0';

/**
 * Version of the settlement calculation, written as `engineVersion` of a `ConguaglioResult` and
 * of a closing snapshot. Separate from `CORE_VERSION`, which also becomes `minAppVersion` of a new
 * workspace and stays at 0.1.0 (docs/revisione-2026-11-18-dati.md, R363). `PER_BED_CALC_VERSION`
 * is the calculation before plan 21, which split each month over the beds; 0.2.0 read a stay
 * without end as open (before F9 a).
 */
export const CALC_VERSION = '0.3.0';
export const PER_BED_CALC_VERSION = '0.1.0';
/**
 * The calculations before F9 a (plan 25, R390), which read a stay without end as open: a snapshot
 * of one of them keeps its stays as written (`stayEndsOfClosing`).
 */
export const OPEN_STAY_CALC_VERSIONS: readonly string[] = ['0.1.0', '0.2.0'];

/**
 * The format of the data this core reads and writes: the shape of every record, of the operations
 * of the journal and of `workspace.json`, as one integer, separate from the version of the app.
 * It is stored in `workspace.json` as `schemaVersion`; the app passes it as `schemaVersion` to
 * `checkCompat` and `assessWorkspace`, and `commitChange` refuses to write into a folder whose
 * format is newer than this one.
 *
 * Rule for whoever changes a schema (docs/revisione-2026-11-18-dati.md): any change to the
 * structure of docs/schemas (a field, a value of an enum, a bound) raises it by one, together
 * with its fingerprint in `test/data-format.test.ts`, which fails otherwise. Only additive changes
 * are allowed without a migration: an older app keeps reading the folder and goes read-only, and
 * the newer app raises the folder's number with `raiseDataFormat` before its first write.
 */
// 5: plan 22, dated beds and weights («valido dal») and the flat charge checked (user1, 19 Nov 2026).
// 6: plan 25 (authorised by user1, 19 Nov 2026): excludeReason `privato`, supplyCodes of a supply,
// filePath and originalName of a TARI instalment and originalName of a bill, handConfirmation.
// 7: plan 67 (rules 10 and 11 of user1, 4 Dec 2026): `other` and `shares` of a taxPayment, whose
// `parts` may be empty.
// 8: plan 73 (choices of user1, 7 Dec 2026): the tenantFolder and moduleTemplate records.
// 9→10: piano 76 (files to sort out): signed, known and renamed of a tenantFolder.
// 11: plan 78 (choices of user1, 8 Dec 2026): folder and inbox of a bill, billsFolder of a moduleTemplate.
// 12: plan 87 (choice 1 of user1, 8 Dec 2026): fileHash and filePath of a bill optional (a bill
// without a PDF). Not additive: an app of format 11 cannot read such a bill.
// 13: plan 89 (answers 4, 8 and 9 of user1, 9 Dec 2026): nameColumn of the counterparty,
// descriptionDispCode and directDebitFee of a bank profile; answer 4: settlement `trimestrale` and
// `semestrale` of a contract. Not additive: an app of format 12 cannot read such a contract.
// 14: plan 95 (request of user1, 10 Dec 2026): the pastAnnualita record, an annualità imported
// from the owners' old Excel, its bills with the exact days `startDate`/`endDate` when the period
// has two dates (answer of user1, 10 Dec 2026; fingerprint recomputed, not released yet).
// Additive: an app of format 13 reads the folder and goes read-only.
// 15: plan 99 (R535 #29, #31, answers of user1 of 14 Dec 2026): partial and deposit of a settled
// mark, several marks per tenant. Not additive in meaning: an app of format 14 would read a
// partial mark as a full one; it reads the folder and goes read-only.
// 16: R547 (user1, 16 Dec 2026): paidByHand of a bill. Additive, not in meaning: an app of format
// 15 would leave such a bill waiting; it reads the folder and goes read-only.
// 17: R565 (design approved by user1, 18 Dec 2026): trade of a contact. Additive: an app of
// format 16 would refuse to write over a supplier with a trade; it reads the folder and goes
// read-only.
// 18: R566 (design and raise approved by user1, 18 Dec 2026): the avatar record. Additive: an app
// of format 17 reads the folder and goes read-only.
// 19: R590 (approved by user1, 20 Dec 2026): kind `mutuo` of a movement class and of a rule.
// Additive: an app of format 18 would not read such a class; it reads the folder and goes
// read-only.
// 20: R607 (user1, 21 Dec 2026: «aggiungi nota»): note of the paid mark of a payable. Additive: an
// app of format 19 would drop the note when it writes the payable again; it reads the folder and
// goes read-only.
// 21: R609 (user1, 21 Dec 2026: «Sì, salvali»): number and declared period of a TARI instalment.
// Additive: an app of format 20 would drop them when it writes the instalment again; it reads the
// folder and goes read-only.
// 22: R611 (user1, 21 Dec 2026: «Sì, formato 22»): utilities of a TARI notice that are not in Robin.
// Additive, not in meaning: an app of format 21 would leave such a notice unmatched; it reads the
// folder and goes read-only.
// 23: MONEY-4 (approved by user1, 30 Dec 2026): emptyBedsConguaglioPrec of a closing snapshot, the
// owner's part of last year's condominium settlement. Additive: an app of format 22 would drop it
// when it writes the closing again; it reads the folder and goes read-only.
export const DATA_FORMAT = 23;

/**
 * A plain `MAJOR.MINOR.PATCH` version: three numbers without leading zeros, digits `0-9` only
 * (the pattern also goes into the JSON Schema, where `\d` would match other scripts in Python).
 * Pre-release tags (`1.2.3-beta.1`) and build metadata (`1.2.3+5`) are rejected on purpose: the
 * app and the workspace both carry released versions only, and guessing how a pre-release ranks
 * against a release is how a read-only guard goes wrong.
 */
export const SEMVER_PATTERN = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

function parseSemver(version: string): [major: number, minor: number, patch: number] {
  const match = SEMVER_PATTERN.exec(version);
  if (match === null) {
    throw new RangeError(`Not a MAJOR.MINOR.PATCH version: ${JSON.stringify(version)}`);
  }
  const [, major, minor, patch] = match;
  const parts: [number, number, number] = [Number(major), Number(minor), Number(patch)];
  if (!parts.every((part) => Number.isSafeInteger(part))) {
    throw new RangeError(`Version number out of range: ${version}`);
  }
  return parts;
}

/**
 * Compares two `MAJOR.MINOR.PATCH` versions numerically, so `1.10.0` is after `1.9.0`.
 * Returns `-1` when `a` is older, `1` when it is newer and `0` when they are equal.
 * Throws a `RangeError` for anything that is not exactly three plain numbers (see
 * `SEMVER_PATTERN`).
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const left = parseSemver(a);
  const right = parseSemver(b);
  for (let index = 0; index < 3; index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference < 0 ? -1 : 1;
  }
  return 0;
}

/** What this app may do with a workspace folder. */
export type Compat = 'ok' | 'readonly' | 'upgrade-needed';

/**
 * Whether this app can work on the workspace.
 *
 * - `'readonly'`: the folder was written by a newer app. Its schema is newer than the app's
 *   (`ws.schemaVersion > app.schemaVersion`) or it asks for a newer app than this one
 *   (`ws.minAppVersion > app.version`). Checked first: writing could damage data this app does not
 *   understand, and an upgrade is not offered to an app that is too old.
 * - `'upgrade-needed'`: the schema is older than the app's, so the folder must be migrated.
 * - `'ok'`: same schema, and the app is at least `minAppVersion`.
 *
 * Only the two compatibility fields of the workspace are read. Throws a `RangeError` if
 * `minAppVersion` or `app.version` is not a `MAJOR.MINOR.PATCH` version.
 */
export function checkCompat(
  ws: Pick<Workspace, 'schemaVersion' | 'minAppVersion'>,
  app: { version: string; schemaVersion: number },
): Compat {
  if (ws.schemaVersion > app.schemaVersion || compareSemver(ws.minAppVersion, app.version) > 0) {
    return 'readonly';
  }
  if (ws.schemaVersion < app.schemaVersion) return 'upgrade-needed';
  return 'ok';
}
