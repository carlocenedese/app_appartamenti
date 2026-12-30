/**
 * The import of one read PDF as a procedure of the core (section 22, steps 3 to 8; plan 15): the
 * context of the proposal is read from the store, the proposal is made, and the confirmation policy
 * decides between registering it and leaving it «da rivedere» as a `pendingDocument` (R260). The
 * pieces are those of plans 2a and 2b (`proposalFromExtraction`, `decideRegistration`,
 * `registerProposal`, `undoFile`); here they are put together, after `checkConsistency`.
 *
 * Pure: the clock and the ids come from the caller.
 */
import {
  confirmProfile,
  fileDocumentOf,
  findProposalDuplicate,
  readSupplierProfile,
  registerProposal,
  registrationDecision,
} from './confirmation';
import type { RegistrationReason, RejectionCode } from './confirmation';
import { compareConsumption, worstLevel } from './consumption';
import { withContractEnds } from './contract';
import type { ConsumptionComparison, ConsumptionMetric } from './consumption';
import { consumptionThresholdsFor } from './consumption-store';
import { hashBytes, samePages } from './dedupe';
import type { ExtractionResult } from './extraction';
import { commitChange, writesBlocked } from './journal';
import type { Operation } from './journal';
import {
  ApartmentSchema,
  BillMatchSchema,
  BillSchema,
  ConsumptionSettingsSchema,
  ContractSchema,
  InstalmentSchema,
  OriginalFileNameSchema,
  PendingDocumentSchema,
  SupplySchema,
  TenancySchema,
  TenantRecoverySchema,
} from './model';
import type { Apartment, Bill, Instalment, PendingDocument } from './model';
import { apartmentFolder } from './accounts';
import { parseOrThrow } from './parse';
import { isoDate } from './period';
import { proposalFromExtraction, tariNoticePath } from './proposal';
import type { Proposal, ProposalCheck } from './proposal';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import { assertSafeRelPath } from './store/store';
import type { Store } from './store/store';
import { undoFile } from './undo-file';
import { forgetLearnedCodes, learnSupplyCodes } from './learned-codes';
import { storedPastComparables } from './past-annualita';
import { BillCorrectionsSchema, correctedFieldNames, correctedReading } from './corrections';
import type { BillCorrections } from './corrections';

/**
 * The consumption alarm of a bill proposal (plan 19, R330): `compareConsumption` with the
 * thresholds of the apartment (`consumptionThresholdsFor`); `thresholds` false when none is set,
 * and then no level.
 */
export type ConsumptionAlarm = ConsumptionComparison & { thresholds: boolean };

export type ImportBillResult =
  | {
      status: 'registrata-automaticamente' | 'confermata';
      ids: string[];
      operationId: string;
      checks: ProposalCheck[];
      consumption?: ConsumptionAlarm;
    }
  | {
      status: 'da-rivedere';
      pendingId: string;
      /** Absent when the same document was already waiting: nothing was written. */
      operationId?: string;
      /** Sorted codes of what sends it to a person; `reasons` are the Italian messages. */
      codes: string[];
      reasons: string[];
      /** `reasons` as data, in their order (plan 106). */
      details: RegistrationReason[];
      checks: ProposalCheck[];
      consumption?: ConsumptionAlarm;
    }
  | { status: 'duplicate' | 'possible-duplicate'; existingId: string }
  | { status: 'rejected'; reason: string; code: RejectionCode; checks: ProposalCheck[] }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-apartment' };

/**
 * Where the PDF of a registered bill goes, and where an undo brings it back (answer of user1, 17
 * November 2026, R315): `filed` is `<Appartamento>/<bill.filePath>`, `inbox` the `Da_smistare`
 * of the apartment with the same name. Paths relative to the shared folder; the caller moves the
 * file, never over another one.
 */
export function billFileMove(
  apartment: Pick<Apartment, 'name'>,
  filePath: string,
  /** F9 c (plan 25): the name the PDF had before; the undo gives it back. */
  originalName?: string,
  /** Plan 78: the base folder and the `Da_smistare` a bill was filed with; absent, the apartment's. */
  place: { folder?: string; inbox?: string } = {},
): { filed: string; inbox: string } {
  const folder = apartmentFolder(apartment.name);
  const name = originalName ?? filePath.split('/').pop() ?? filePath;
  return {
    filed: `${place.folder ?? folder}/${filePath}`,
    inbox: `${place.inbox ?? `${folder}/Da_smistare`}/${name}`,
  };
}

/**
 * Plan 87: `billFileMove` of a bill and the hash of its PDF; `undefined` for a bill without a PDF
 * (choice 1 of user1, 8 Dec 2026), which has nothing filed, to open, move or bring back.
 * Plan 94: for a bill with `folder` (filed before plan 94), `filed` and `inbox` are paths in the
 * owners' folders: open them only on the user's request («Documento»), never read or move them
 * by themselves (the undos check `folder` first and leave the PDF where it is).
 */
export function billPdf(
  apartment: Pick<Apartment, 'name'>,
  bill: Pick<Bill, 'filePath' | 'fileHash' | 'originalName' | 'folder' | 'inbox'>,
): { filed: string; inbox: string; fileHash: string } | undefined {
  if (bill.filePath === undefined || bill.fileHash === undefined) return undefined;
  return {
    ...billFileMove(apartment, bill.filePath, bill.originalName, bill),
    fileHash: bill.fileHash,
  };
}

/**
 * The PDF filed for the first of the bills and TARI instalments `mine` accepts that has a path
 * (R315, R396: one PDF for a notice, in the apartment it was registered from, and none for the
 * instalments of the others). `undefined` when nothing is filed: no PDF, or one document of a file
 * with several. `pdf` is absent when the apartment is gone; `owners`: filed in a folder of the
 * owners (before plan 94), never read or moved by itself.
 */
export async function registeredPdf(
  store: Store,
  mine: (record: Bill | Instalment) => boolean,
  options: { includeDeleted?: boolean } = {},
): Promise<{ pdf?: ReturnType<typeof billPdf>; owners: boolean } | undefined> {
  const records = [
    ...(await loadAll(store, 'bill', BillSchema, options)).records,
    ...(await loadAll(store, 'instalment', InstalmentSchema, options)).records,
  ].filter(mine);
  const record = records.find((r) => r.filePath !== undefined);
  if (record === undefined || records.some((r) => r.fileDocument !== undefined)) return undefined;
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === record.apartmentId,
  );
  if (apartment === undefined) return { pdf: undefined, owners: false };
  const owners = 'folder' in record && record.folder !== undefined;
  const filePath = 'kind' in record ? await noticeFilePath(store, apartment, record) : undefined;
  return {
    pdf: billPdf(apartment, filePath === undefined ? record : { ...record, filePath }),
    owners,
  };
}

/**
 * R610: where the PDF of a TARI notice is, or would go. Two notices registered before R610 may
 * have the same `filePath`: the second is under the next free name, `<name> (n).pdf`, without
 * a change of its record, which would stop the undo of its registration.
 */
async function noticeFilePath(
  store: Store,
  apartment: Apartment,
  notice: Instalment,
): Promise<string | undefined> {
  const { filePath, fileHash } = notice;
  if (filePath === undefined || fileHash === undefined) return filePath;
  const { filed } = billFileMove(apartment, filePath);
  if (await holdsFile(store, filed, fileHash)) return filePath;
  // Under a later name even when the first is free again (the other notice was undone).
  const dir = filed.slice(0, filed.lastIndexOf('/'));
  const stem = filed.slice(dir.length + 1).replace(/\.pdf$/iu, '');
  for (const name of await store.list(dir)) {
    if (name.startsWith(`${stem} (`) && (await holdsFile(store, `${dir}/${name}`, fileHash))) {
      return `${filePath.slice(0, filePath.lastIndexOf('/') + 1)}${name}`;
    }
  }
  return freeFilePath(store, apartment, { filePath }, fileHash);
}

/**
 * Whether the file at `path` is the PDF of `fileHash`; `false` when it cannot be read. An undo
 * moves back only the PDF Robin filed, never a file that had taken the name first (the move then
 * found `file-exists` and the bill still names that path).
 */
export async function holdsFile(
  store: Pick<Store, 'readBytes'>,
  path: string,
  fileHash: string,
): Promise<boolean> {
  try {
    return (await hashBytes(await store.readBytes(path))) === fileHash;
  } catch {
    return false;
  }
}

/**
 * R502 (plan 80): the path of a whole-file bill, never one another file holds. `filePath` when
 * nothing is at its place, or this PDF (`fileHash`) is; else the first free `<name> (n).pdf`.
 * A place that cannot be read counts as free: the move then says it was not moved.
 * shortcut: at most 99 tries, then the name proposed; upgrade if a folder ever holds that many.
 */
export async function freeFilePath(
  store: Pick<Store, 'readBytes'>,
  apartment: Pick<Apartment, 'name'>,
  bill: { filePath: string; folder?: string },
  fileHash: string,
): Promise<string> {
  const stem = bill.filePath.replace(/\.pdf$/iu, '');
  for (let n = 1; n < 100; n += 1) {
    const filePath = n === 1 ? bill.filePath : `${stem} (${String(n)}).pdf`;
    const { filed } = billFileMove(apartment, filePath, undefined, bill);
    let bytes: Uint8Array;
    try {
      bytes = await store.readBytes(filed);
    } catch {
      return filePath;
    }
    if ((await hashBytes(bytes)) === fileHash) return filePath;
  }
  return bill.filePath;
}

/** Plan 78: where the caller files a bill; `dir` is relative to `folder`. */
export interface BillFiling {
  folder: string;
  dir: string;
  inbox: string;
}

export interface ImportBillInput {
  result: ExtractionResult;
  bytes: Uint8Array;
  apartmentId: string;
  /**
   * POD, PDR and customer codes of the apartment (R261) given by the caller; absent, those kept
   * in `Apartment.supplyCodes` (plan 17, R314).
   */
  knownCodes?: string[];
  /**
   * The old check `consumption-anomaly` (R262), only when the caller gives it; the alarm reads the
   * thresholds of `consumptionSettings` (plan 19, R330).
   */
  thresholds?: { consumptionAnomalyPercent: number };
  /** `auto`: the policy decides; `manual`: a person confirmed the proposal. */
  mode: 'auto' | 'manual';
  /**
   * Plan 30: the fields of a bill a person wrote by hand, only with `manual` (a person confirms
   * them). The proposal is made from `correctedReading`; the bytes are checked against `result`.
   */
  corrections?: BillCorrections;
  /** R611: the utilities of a TARI notice whose apartment is not in Robin, as a person said. */
  outside?: readonly string[];
  /**
   * Plan 30: with `auto`, never registered by itself, whatever the policy says: the file of an
   * undone registration (`inboxFileState` `undone`) goes to a person.
   */
  holdForReview?: true;
  /**
   * Plan 78: file the bill under `folder/dir`, remembering `folder` and `inbox`; not for TARI.
   * shortcut: no caller since plan 94 (the app files in Robin's own folders only); kept so the
   * tests can make a bill filed in the owners' folders as before, for the legacy undo. Delete it
   * with those tests when no such bill is left in the data.
   */
  filing?: BillFiling;
}

const METRIC_LABELS: Record<ConsumptionMetric, string> = {
  consumption: 'consumo',
  amount: 'importo',
  unitPrice: 'prezzo unitario',
};

/** Basis points as an Italian percentage with sign, `+40,00 %` (the screens in English too). */
export function percentText(bp: number): string {
  const abs = Math.abs(bp);
  const fraction = String(abs % 100).padStart(2, '0');
  return `${bp < 0 ? '-' : '+'}${String(Math.trunc(abs / 100))},${fraction} %`;
}

/** The warning of the alarm: every difference with a level, by side. */
function alarmMessage(comparison: ConsumptionComparison): string {
  const sides = [
    ["rispetto allo stesso periodo dell'anno prima", comparison.yearBefore],
    ['rispetto alla media dei mesi prima', comparison.recent],
  ] as const;
  const parts = sides.flatMap(([where, side]) =>
    (side?.differences ?? [])
      .filter((d) => d.level !== undefined)
      .map(
        (d) =>
          `${METRIC_LABELS[d.metric]} ${percentText(d.differenceBp)} ${where} (${d.level ?? ''})`,
      ),
  );
  return `Allarme consumi: ${parts.join('; ')}.`;
}

/** How two page ranges of one file compare (`samePages` of `dedupe.ts`; absent = whole file). */
const pagesCompare = (a?: [number, number], b?: [number, number]) =>
  samePages(
    a === undefined ? undefined : { pages: a, documentKind: 'unknown' },
    b === undefined ? undefined : { pages: b, documentKind: 'unknown' },
  );

/** The live bills and instalments registered from `fileHash`. */
async function registeredFrom(store: Store, fileHash: string) {
  const bills = (await loadAll(store, 'bill', BillSchema)).records;
  const instalments = (await loadAll(store, 'instalment', InstalmentSchema)).records;
  return [...bills, ...instalments].filter((r) => r.fileHash === fileHash);
}

/**
 * Imports the PDF `bytes`, read as `input.result`, for `input.apartmentId`:
 *
 * - `refused` while `checkConsistency` reports a problem, or for an apartment that is not live;
 * - `rejected` for bytes that are not the file read, or with `manual` for a proposal with nothing
 *   to register; nothing is written;
 * - with `auto`, when `decideRegistration` calls it `auto-register`, `knownCodes` is not empty
 *   (R261) and `holdForReview` is not set, the registration of `registerProposal`
 *   (`registrata-automaticamente`); otherwise the duplicate `registerProposal` would report
 *   (`findProposalDuplicate`: `duplicate` or `possible-duplicate`, nothing written), else
 *   `da-rivedere` with the codes of `decideRegistration` (plus `apartment-codes-unknown` and, with
 *   `holdForReview`, `undone-registration`): a `pendingDocument` is created with one
 *   operation `document.review`, or, when a live one of the same file, pages and apartment is
 *   there, nothing is written (idempotent);
 * - with `manual`, `registerProposal` in mode `manual` (`confermata`); when nothing was
 *   corrected, the profile of the reading, still at the `rev` it was read with, then becomes
 *   `confermato` with a second operation `profile.confirm` (R564). That step never turns the
 *   registered bill into a failure: if it throws (the profile changed meanwhile, a file in use),
 *   the supplier is simply not trusted this time. For a bill, a third operation `apartment.codes`
 *   adds the codes read to the apartment (`learnSupplyCodes`, R571), in the same way.
 *
 * A whole-file bill or TARI notice never names a path another file holds (`freeFilePath`, R502).
 *
 * Undo with `undoBillImport`.
 */
export async function importBill(
  store: Store,
  input: ImportBillInput,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ImportBillResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const { bytes, apartmentId, mode } = input;
  if (input.corrections !== undefined && mode !== 'manual') {
    throw new RangeError(
      'Corrections are written by a person: only a manual confirmation has them',
    );
  }
  if (input.corrections !== undefined && input.result.kind === 'tari') {
    throw new RangeError('Corrections are for bills: a TARI notice is confirmed as read');
  }
  if (input.filing !== undefined) {
    if (input.result.kind === 'tari') {
      throw new RangeError('A TARI notice has no folder of its own: filing is for bills');
    }
    for (const part of [input.filing.folder, input.filing.dir, input.filing.inbox]) {
      if (part !== part.normalize('NFC')) throw new RangeError('Filing paths must be in NFC');
    }
    assertSafeRelPath(`${input.filing.folder}/${input.filing.dir}`);
    assertSafeRelPath(input.filing.inbox);
  }
  const corrections =
    input.corrections === undefined ? undefined : BillCorrectionsSchema.parse(input.corrections);
  const asRead = input.result;
  // The reading the proposal is made from; `asRead` stays the one the bytes are checked with.
  const result = corrections === undefined ? asRead : correctedReading(asRead, corrections);
  const corrected = corrections === undefined ? [] : correctedFieldNames(corrections);
  // A document read as nothing stays nothing without a type: say so, not «va compilato a mano».
  if (corrections !== undefined && result.kind === null) {
    return {
      status: 'rejected',
      reason: 'Per un documento non riconosciuto serve anche il tipo di bolletta.',
      code: 'needs-kind',
      checks: [],
    };
  }
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  if (apartment === undefined) return { status: 'refused', reason: 'unknown-apartment' };
  const knownCodes = input.knownCodes ?? apartment.supplyCodes ?? [];
  if ((await hashBytes(bytes)) !== result.fileHash) {
    return {
      status: 'rejected',
      reason: 'Il file non è quello letto: va letto di nuovo.',
      code: 'file-changed',
      checks: [],
    };
  }

  const bills = (await loadAll(store, 'bill', BillSchema)).records;
  const thresholds = consumptionThresholdsFor(
    (await loadAll(store, 'consumptionSettings', ConsumptionSettingsSchema)).records,
    apartmentId,
  );
  // With thresholds set, one warning only: the alarm, not the old check of the caller (R330).
  const legacy = thresholds === undefined ? input.thresholds : undefined;
  const proposal = proposalFromExtraction(
    result,
    {
      apartment: { id: apartmentId, knownCodes },
      bills,
      instalments: (await loadAll(store, 'instalment', InstalmentSchema)).records,
      // F9 a: a stay without end lasts until the end of its contract (`period-tenancies`).
      tenancies: withContractEnds(
        (await loadAll(store, 'tenancy', TenancySchema)).records,
        (await loadAll(store, 'contract', ContractSchema)).records,
      ),
      supplies: (await loadAll(store, 'supply', SupplySchema)).records,
      // user1, 30 Dec 2026: the day of the reading, for the check `date-far-ahead`.
      today: isoDate(clock().slice(0, 10)),
      ...(input.outside === undefined ? {} : { outside: input.outside }),
      ...(legacy === undefined ? {} : { thresholds: legacy }),
    },
    newId,
  );
  // Plan 19, R330: a level of the thresholds typed by user1 sends the bill to a person.
  let consumption: ConsumptionAlarm | undefined;
  if (proposal.kind === 'bill') {
    const comparison = compareConsumption(
      proposal.bill,
      // Plan 95: the bills of the imported annualità are earlier bills too.
      [...bills, ...(await storedPastComparables(store))],
      thresholds === undefined ? {} : { thresholds },
    );
    consumption = { ...comparison, thresholds: thresholds !== undefined };
    if (worstLevel(comparison) !== undefined) {
      proposal.checks.push({
        code: 'consumption-alarm',
        severity: 'warn',
        message: alarmMessage(comparison),
      });
    }
  }
  const withAlarm = consumption === undefined ? {} : { consumption };
  const { checks } = proposal;
  // F9 c (plan 25): the name the PDF had (a bare safe name only) and, for a TARI notice, where
  // its PDF is filed, on the instalments of this apartment (the folder the file goes to).
  const original = OriginalFileNameSchema.safeParse(result.fileName.normalize('NFC'));
  const named = original.success ? { originalName: original.data } : {};
  // One path per notice, from all the months of this apartment's instalments (R369, round 3).
  const proposedPath =
    proposal.kind === 'tari'
      ? tariNoticePath(proposal.instalments.filter((i) => i.apartmentId === apartmentId))
      : undefined;
  const noticePath =
    proposedPath === undefined || fileDocumentOf(asRead) !== undefined
      ? proposedPath
      : await freeFilePath(store, apartment, { filePath: proposedPath }, result.fileHash);
  const fileName = proposal.kind === 'bill' ? proposal.bill.filePath?.split('/').pop() : undefined;
  if (input.filing !== undefined && proposal.kind === 'bill' && !fileName) {
    throw new RangeError('A filed bill needs a file name');
  }
  const filed: Proposal =
    proposal.kind === 'bill'
      ? {
          ...proposal,
          bill: {
            ...proposal.bill,
            ...named,
            ...(input.filing === undefined
              ? {}
              : {
                  folder: input.filing.folder,
                  inbox: input.filing.inbox,
                  filePath: `${input.filing.dir}/${fileName as string}`,
                }),
          },
        }
      : proposal.kind === 'tari'
        ? {
            ...proposal,
            instalments: proposal.instalments.map((i) =>
              i.apartmentId === apartmentId && noticePath !== undefined
                ? { ...i, filePath: noticePath, ...named }
                : i,
            ),
          }
        : proposal;
  const placed =
    filed.kind === 'bill' &&
    filed.bill.filePath !== undefined &&
    fileDocumentOf(asRead) === undefined
      ? {
          ...filed,
          bill: {
            ...filed.bill,
            filePath: await freeFilePath(
              store,
              apartment,
              { ...filed.bill, filePath: filed.bill.filePath },
              result.fileHash,
            ),
          },
        }
      : filed;
  const register = async (how: 'auto' | 'manual'): Promise<ImportBillResult> => {
    const written = await registerProposal(
      store,
      {
        proposal: placed,
        result: asRead,
        bytes,
        profileId,
        mode: how,
        ...(corrected.length === 0 ? {} : { reason: `Scritti a mano: ${corrected.join(', ')}.` }),
      },
      clock,
    );
    if (written.status === 'rejected') return { ...written, checks };
    if (written.status !== 'registered') return written;
    return {
      status: how === 'auto' ? 'registrata-automaticamente' : 'confermata',
      ids: written.ids,
      operationId: written.operationId,
      checks,
      ...withAlarm,
    };
  };
  if (mode === 'manual') {
    const confirmed = await register('manual');
    // R564: a reading confirmed as read makes its supplier trusted; a corrected one does not.
    if (confirmed.status === 'confermata' && corrected.length === 0) {
      try {
        const profile = await readSupplierProfile(store, asRead);
        if (profile !== undefined && profile.rev === asRead.profileRev) {
          await confirmProfile(store, profile, profileId, clock);
        }
      } catch {
        // The bill is written: a trust not given now comes with the next confirmation (R564 review).
      }
    }
    // R571: the codes of a confirmed bill become the apartment's, corrected or not (no code field
    // is corrected); the bill stays confirmed if this write fails, as the trust above.
    if (confirmed.status === 'confermata' && placed.kind === 'bill') {
      try {
        await learnSupplyCodes(store, apartmentId, asRead, confirmed.operationId, profileId, clock);
      } catch {
        // The codes come with the next confirmation.
      }
    }
    return confirmed;
  }

  const profile = await readSupplierProfile(store, result);
  const decision = registrationDecision({ proposal, result, profile });
  const noCodes = knownCodes.length === 0;
  if (decision.action === 'auto-register' && !noCodes && input.holdForReview !== true) {
    return register('auto');
  }

  const known = await findProposalDuplicate(store, proposal, result);
  if (known !== undefined) return known;
  const held = input.holdForReview === true;
  const codes = [
    ...decision.codes,
    ...(noCodes ? ['apartment-codes-unknown'] : []),
    ...(held ? ['undone-registration'] : []),
  ].sort();
  const details: RegistrationReason[] = [
    ...decision.details,
    ...(noCodes
      ? [
          {
            kind: 'apartment-codes-unknown' as const,
            message: "Nessun codice dell'appartamento noto: la lettura va controllata.",
          },
        ]
      : []),
    ...(held
      ? [
          {
            kind: 'undone-registration' as const,
            message: 'Una registrazione di questo file è stata annullata: decide una persona.',
          },
        ]
      : []),
  ];
  const reasons = details.map((d) => d.message);
  const pages = fileDocumentOf(result)?.pages;
  const waiting = (await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records.find(
    (d) =>
      d.fileHash === result.fileHash &&
      d.apartmentId === apartmentId &&
      pagesCompare(d.pages, pages) === 'same',
  );
  if (waiting !== undefined) {
    return {
      status: 'da-rivedere',
      pendingId: waiting.id,
      codes,
      reasons,
      details,
      checks,
      ...withAlarm,
    };
  }
  const record = parseOrThrow(
    PendingDocumentSchema,
    {
      id: `doc-${newId()}`,
      v: 1,
      rev: 1,
      apartmentId,
      fileHash: result.fileHash,
      ...(pages === undefined ? {} : { pages }),
      documentKind: result.documentKind,
    },
    'pending document',
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'document.review',
      apartmentId,
      summary: 'Documento da rivedere',
      changes: [
        { path: recordPath('pendingDocument', record.id), before: undefined, after: record },
      ],
    },
    clock,
    newId,
  );
  return {
    status: 'da-rivedere',
    pendingId: record.id,
    operationId: operation.id,
    codes,
    reasons,
    details,
    checks,
    ...withAlarm,
  };
}

/**
 * The live documents still «da rivedere»: a `pendingDocument` with no live bill or instalment
 * of the same file and the same pages (R260), sorted by id. A record of other pages that overlap
 * (a whole file waiting, registered by parts) does not resolve it: a person looks again.
 */
export async function pendingDocuments(store: Store): Promise<PendingDocument[]> {
  const docs = (await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records;
  const bills = (await loadAll(store, 'bill', BillSchema)).records;
  const instalments = (await loadAll(store, 'instalment', InstalmentSchema)).records;
  const registered = [...bills, ...instalments];
  return docs.filter(
    (d) =>
      !registered.some(
        (r) => r.fileHash === d.fileHash && pagesCompare(r.fileDocument?.pages, d.pages) === 'same',
      ),
  );
}

export type UndoBillImportResult =
  | { status: 'undone'; operations: Operation[]; records: number }
  | { status: 'refused'; reason: 'inconsistent-store' }
  /** The file holds several documents: say which with `pages` (`null` for the whole file). */
  | { status: 'refused'; reason: 'several-documents'; documents: number }
  /** A live match or recovery uses a record of the file: undo those first. */
  | { status: 'refused'; reason: 'has-dependents'; recordIds: string[] };

const pagesKey = (pages?: readonly number[]) => (pages === undefined ? 'whole' : pages.join('-'));

/**
 * Takes back what the import of `fileHash` created (bills, instalments, the document to review),
 * with `undoFile`; `records` counts the records the undos took back (0 when nothing was left).
 * When the live records and documents to review of the file have more than one page range, the
 * range must be given (`pages`, `null` for the whole file), else `several-documents`; only that
 * document is taken back. Refused while `checkConsistency` reports a problem, and while a live
 * `match` or `tenantRecovery` points at one of the records taken back (the journal only sees
 * paths, so `undoFile` would leave them pointing at a deleted record). Errors of `undoFile` go
 * through.
 */
export async function undoBillImport(
  store: Store,
  fileHash: string,
  profileId: string,
  clock: () => string,
  newId: () => string,
  options: { pages?: [number, number] | null } = {},
): Promise<UndoBillImportResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  const registered = await registeredFrom(store, fileHash);
  const waiting = (await loadAll(store, 'pendingDocument', PendingDocumentSchema)).records.filter(
    (d) => d.fileHash === fileHash,
  );
  const keys = new Set([
    ...registered.map((r) => pagesKey(r.fileDocument?.pages)),
    ...waiting.map((d) => pagesKey(d.pages)),
  ]);
  const { pages } = options;
  if (pages === undefined && keys.size > 1) {
    return { status: 'refused', reason: 'several-documents', documents: keys.size };
  }
  const wanted = pages === undefined ? undefined : pagesKey(pages ?? undefined);
  const ids = new Set(
    registered
      .filter((r) => wanted === undefined || pagesKey(r.fileDocument?.pages) === wanted)
      .map((r) => r.id),
  );
  const matches = (await loadAll(store, 'match', BillMatchSchema)).records.filter((m) =>
    ids.has(m.itemId),
  );
  const recoveries = (await loadAll(store, 'tenantRecovery', TenantRecoverySchema)).records.filter(
    (r) => r.instalmentId !== undefined && ids.has(r.instalmentId),
  );
  const recordIds = [...matches, ...recoveries].map((r) => r.id).sort();
  if (recordIds.length > 0) return { status: 'refused', reason: 'has-dependents', recordIds };
  const operations = await undoFile(store, fileHash, profileId, clock, newId, {
    ...(wanted === undefined
      ? {}
      : {
          only: (after: { fileDocument?: { pages: number[] }; pages?: number[] }) =>
            pagesKey(after.fileDocument?.pages ?? after.pages) === wanted,
        }),
  });
  // R571: the codes the confirmation taught go too; the bills are undone whatever happens here.
  try {
    await forgetLearnedCodes(
      store,
      operations.flatMap((op) => (op.undoes === undefined ? [] : [op.undoes])),
      profileId,
      clock,
      newId,
    );
  } catch {
    // Left on the apartment: they are taken away in «Modifica appartamento».
  }
  return {
    status: 'undone',
    operations,
    records: operations.reduce((n, op) => n + op.changes.length, 0),
  };
}
