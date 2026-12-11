/**
 * The registration of a contract (plan 77): the receipt found in the folder of its lease year, and
 * the code and date saved on the contract. The code is personal data: never in a log or message.
 */
import {
  COMMAND_MESSAGES,
  ContractSchema,
  MONTH_NAMES,
  isArchived,
  leaseYearPath,
  loadAll,
  ApartmentSchema,
  receiptContract,
  registrationReceipt,
  saveContract,
} from '@bollette/core';
import type { Contract, ISODate, YearMonth } from '@bollette/core';
import type { FileText, FileTextBackend } from './file-text-tauri';
import type { ActionOutcome, SettlementIo } from './settlement-data';

export interface RegistrationLine {
  contractId: string;
  /** «ott 2026 – set 2027». */
  months: string;
  registered?: { code?: string; date?: ISODate };
  found?: { file: string; code: string; date: ISODate };
}

const label = (m: YearMonth): string =>
  `${(MONTH_NAMES[Number(m.slice(5, 7)) - 1] ?? m).slice(0, 3)} ${m.slice(0, 4)}`;

/** Folders below the year folder that are looked into: «<anno>/a/b/c/file.pdf» is found, one more is not. */
const DEPTH = 3;

/** The `.pdf` paths in `dir` and under it, sorted by path; an unreadable folder is skipped. */
async function pdfsUnder(store: SettlementIo['store'], dir: string, depth = 0): Promise<string[]> {
  const files = (await store.list(dir).catch(() => []))
    .filter((n) => /\.pdf$/i.test(n) && !n.startsWith('.') && !isArchived(n))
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

// shortcut: keyed on the path alone for the session, as the plan 76 cache; its own maps, because
// a text-only read of a scan is empty and must not stand for the OCR read of plan 76.
const textOnly = new Map<string, FileText>();
// A read that failed (a scan too slow, an encrypted PDF) is not tried again until Robin restarts.
const failed = new Set<string>();
// The scan running for an apartment: the same period shares it, another waits for it.
const running = new Map<string, { key: string; lines: Promise<RegistrationLine[]> }>();

async function textLayer(
  io: SettlementIo,
  backend: FileTextBackend,
  path: string,
): Promise<FileText | undefined> {
  const absolute = await io.store.absolutePath(path);
  if (failed.has(absolute)) return undefined;
  if (!textOnly.has(absolute)) {
    const read = await backend.read(absolute, { ocr: false }).catch(() => undefined);
    if (read === undefined) {
      failed.add(absolute);
      return undefined;
    }
    textOnly.set(absolute, read);
  }
  return textOnly.get(absolute);
}

/** The live contracts of the apartment that overlap `period`, by start, each with its receipt if any. */
export function registrationLines(
  io: SettlementIo,
  backend: FileTextBackend,
  apartmentId: string,
  period: { from: YearMonth; to: YearMonth },
): Promise<RegistrationLine[]> {
  const key = `${period.from}/${period.to}`;
  const before = running.get(apartmentId);
  if (before?.key === key) return before.lines;
  const lines = (before?.lines ?? Promise.resolve([]))
    .catch(() => [])
    .then(() => scan(io, backend, apartmentId, period));
  const entry = { key, lines };
  running.set(apartmentId, entry);
  const done = (): void => {
    if (running.get(apartmentId) === entry) running.delete(apartmentId);
  };
  lines.then(done, done);
  return lines;
}

async function scan(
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
    else {
      // Plan 94: the lease year folder in Robin's own folder of the apartment.
      const found = await findReceipt(io, backend, leaseYearPath(apartment, c.start), c, all);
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
    // A receipt is told by its own words: only the text layer is read, never OCR.
    const text = await textLayer(io, backend, path);
    if (text?.source !== 'pdf') continue;
    const receipt = registrationReceipt(text.text);
    if (receipt === undefined || receiptContract(receipt, all) !== contract.id) continue;
    return { file: path.slice(folder.length + 1), code: receipt.code, date: receipt.date };
  }
  return undefined;
}

const AGAIN = 'Non è stato possibile salvare. Riprova tra poco.';

/**
 * The words of a refusal of `saveContract`. The core's texts are the command line's (R387): the
 * ones that name a command or an option never reach the screen (R529).
 */
export function refusalText(reason: string): string {
  if (reason === 'inconsistent-store')
    return 'La cartella va controllata: per ora non si può scrivere.';
  const text = COMMAND_MESSAGES[reason];
  return text === undefined || /pnpm|--/.test(text) ? AGAIN : text;
}

/** Saves the code and the date of the registration; every other field of the contract stays. */
export async function saveRegistration(
  io: SettlementIo,
  contractId: string,
  registration: { code: string; date: ISODate },
): Promise<ActionOutcome> {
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
    ? { ok: false, text: refusalText(saved.reason) }
    : { ok: true, text: 'Registrazione salvata.' };
}
