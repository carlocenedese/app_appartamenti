/**
 * The registration of a contract (plan 77): the receipt found in the folder of its lease year, and
 * the code and date saved on the contract. The code is personal data: never in a log or message.
 */
import {
  COMMAND_MESSAGES,
  ContractSchema,
  MONTH_NAMES,
  ModuleTemplateSchema,
  isArchived,
  leaseYearFolder,
  loadAll,
  ApartmentSchema,
  receiptContract,
  registrationReceipt,
  saveContract,
} from '@bollette/core';
import type { Contract, ISODate, YearMonth } from '@bollette/core';
import type { FileTextBackend } from './file-text-tauri';
import { cachedText } from './folder-files-data';
import type { ActionOutcome, SettlementIo } from './settlement-data';

export interface RegistrationLine {
  contractId: string;
  /** «ott 2026 – set 2027». */
  months: string;
  registered?: { code?: string; date?: ISODate };
  found?: { file: string; code: string; date: ISODate };
  noRentFolder?: true;
}

const label = (m: YearMonth): string =>
  `${(MONTH_NAMES[Number(m.slice(5, 7)) - 1] ?? m).slice(0, 3)} ${m.slice(0, 4)}`;

/** Folders below the year folder that are looked into: «<anno>/a/b/file.pdf» is three levels down. */
const DEPTH = 2;

/** The `.pdf` paths in `dir` and under it, sorted by path; an unreadable folder is skipped. */
async function pdfsUnder(store: SettlementIo['store'], dir: string, depth = 0): Promise<string[]> {
  const files = (await store.list(dir).catch(() => []))
    .filter((n) => /\.pdf$/i.test(n) && !isArchived(n))
    .map((n) => `${dir}/${n}`);
  const below =
    depth >= DEPTH
      ? []
      : await Promise.all(
          (await store.listFolders(dir).catch(() => [])).map((f) =>
            pdfsUnder(store, `${dir}/${f}`, depth + 1),
          ),
        );
  return [...files, ...below.flat()].sort();
}

/** The live contracts of the apartment that overlap `period`, by start, each with its receipt if any. */
export async function registrationLines(
  io: SettlementIo,
  backend: FileTextBackend,
  apartmentId: string,
  period: { from: YearMonth; to: YearMonth },
): Promise<RegistrationLine[]> {
  const { store } = io;
  const apartment = (await loadAll(store, 'apartment', ApartmentSchema)).records.find(
    (a) => a.id === apartmentId,
  );
  if (apartment === undefined) return [];
  const all = (await loadAll(store, 'contract', ContractSchema)).records.filter(
    (c) => c.deleted !== true && c.apartmentId === apartmentId,
  );
  const rent = (await loadAll(store, 'moduleTemplate', ModuleTemplateSchema)).records.find(
    (t) => t.id === apartment.id,
  )?.rentFolder;
  const lines: RegistrationLine[] = [];
  for (const c of all
    .filter((c) => c.start <= period.to && c.end >= period.from)
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))) {
    const line: RegistrationLine = {
      contractId: c.id,
      months: `${label(c.start)} – ${label(c.end)}`,
    };
    if (c.registration !== undefined) line.registered = c.registration;
    if (c.registration?.code !== undefined) lines.push(line);
    else if (rent === undefined) lines.push({ ...line, noRentFolder: true });
    else {
      const found = await findReceipt(
        io,
        backend,
        `${rent}/${leaseYearFolder(apartment, c.start)}`,
        c,
        all,
      );
      lines.push(found === undefined ? line : { ...line, found });
    }
  }
  return lines;
}

async function findReceipt(
  io: SettlementIo,
  backend: FileTextBackend,
  folder: string,
  contract: Contract,
  all: readonly Contract[],
): Promise<RegistrationLine['found']> {
  for (const path of await pdfsUnder(io.store, folder)) {
    const text = await cachedText(io, backend, path);
    // A receipt is told by its own words: only a text layer counts, never OCR.
    if (text?.source !== 'pdf') continue;
    const receipt = registrationReceipt(text.text);
    if (receipt === undefined || receiptContract(receipt, all) !== contract.id) continue;
    return { file: path.slice(folder.length + 1), code: receipt.code, date: receipt.date };
  }
  return undefined;
}

/** Saves the code and the date of the registration; every other field of the contract stays. */
export async function saveRegistration(
  io: SettlementIo,
  contractId: string,
  registration: { code: string; date: ISODate },
): Promise<ActionOutcome> {
  const AGAIN = 'Non è stato possibile salvare. Riprova tra poco.';
  const before = (await loadAll(io.store, 'contract', ContractSchema)).records.find(
    (c) => c.id === contractId && c.deleted !== true,
  );
  if (before === undefined) return { ok: false, text: AGAIN };
  // saveContract keeps the rent and the takeovers itself and refuses them in its input.
  const data = Object.fromEntries(
    Object.entries(before).filter(
      ([k]) => !['rent', 'takeovers', 'deleted', 'v', 'rev'].includes(k),
    ),
  );
  const saved = await saveContract(
    io.store,
    { ...data, registration } as Parameters<typeof saveContract>[1],
    io.profileId,
    io.clock,
    io.newId,
  );
  return saved.status === 'refused'
    ? { ok: false, text: COMMAND_MESSAGES[saved.reason] ?? AGAIN }
    : { ok: true, text: 'Registrazione salvata.' };
}
