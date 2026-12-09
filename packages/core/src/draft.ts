/**
 * One save, one operation (plan 93, answer 20 of user1): several commands written as one
 * operation of the journal. The commands write into a draft of the folder (`draftStore`): reads
 * fall through to the folder, writes (their journal files too) stay in memory, so each command
 * checks the state the ones before it left, with all its own refusals. `commitDraft` then writes
 * the records the draft changed with one `commitChange`: all or nothing, one «Annulla».
 */
import { commitChange } from './journal';
import type { Operation } from './journal';
import { DATA_DIR } from './store/store';
import type { Store } from './store/store';

const JOURNAL_DIR = '_app/journal/';

export interface Draft extends Store {
  /** Each record path written, with what the folder held before the first write, in order. */
  readonly records: ReadonlyMap<string, { before: unknown; after: unknown }>;
}

/** A draft of `store`; only records and journal files may be written into it. */
export function draftStore(store: Store): Draft {
  const records = new Map<string, { before: unknown; after: unknown }>();
  const journal = new Map<string, unknown>();
  // What the commands read from the folder first, per record: the version they built on (review M8).
  const seen = new Map<string, unknown>();
  const held = (path: string) =>
    records.get(path) ?? (journal.has(path) ? { after: journal.get(path) } : undefined);
  // Paths in NFC, as the `Store` contract wants (review M6).
  const nfc = (path: string) => path.normalize('NFC');
  return {
    records,
    readJson: async (raw) => {
      const path = nfc(raw);
      const own = held(path);
      if (own !== undefined) return structuredClone(own.after);
      const value = await store.readJson(path);
      if (path.startsWith(`${DATA_DIR}/`) && !seen.has(path))
        seen.set(path, structuredClone(value));
      return value;
    },
    writeJsonAtomic: async (raw, value) => {
      const path = nfc(raw);
      const copy = structuredClone(value);
      if (path.startsWith(JOURNAL_DIR)) journal.set(path, copy);
      else if (path.startsWith(`${DATA_DIR}/`)) {
        // The version the commands built on: the real write checks it is still the one on disk.
        const before = records.has(path)
          ? records.get(path)?.before
          : seen.has(path)
            ? seen.get(path)
            : await store.readJson(path);
        records.set(path, { before, after: copy });
      } else throw new RangeError(`A draft writes records and journal files only, not ${path}`);
    },
    list: async (raw) => {
      const dir = nfc(raw);
      const own = [...records.keys(), ...journal.keys()]
        .filter((path) => path.slice(0, path.lastIndexOf('/')) === dir)
        .map((path) => path.slice(path.lastIndexOf('/') + 1));
      return [...new Set([...(await store.list(dir)), ...own])].sort();
    },
    readBytes: (path) => store.readBytes(nfc(path)),
  };
}

/**
 * Writes the records `draft` changed into `store` as one operation (`meta`), each from what the
 * folder held when the draft first wrote it: a record changed meanwhile throws `StaleWriteError`
 * and nothing is written. `undefined`, writing nothing, when no record changed.
 */
export async function commitDraft(
  store: Store,
  draft: Draft,
  meta: Omit<Operation, 'id' | 'v' | 'at' | 'changes'>,
  clock: () => string,
  newId: () => string,
): Promise<Operation | undefined> {
  const changes = [...draft.records]
    .filter(([, { before, after }]) => !sameRecord(before, after))
    .map(([path, { before, after }]) => ({ path, before, after }));
  if (changes.length === 0) return undefined;
  return commitChange(store, { ...meta, changes }, clock, newId);
}

/** The same content whatever the `rev`: written and put back within the draft. */
function sameRecord(before: unknown, after: unknown): boolean {
  if (
    typeof before !== 'object' ||
    before === null ||
    typeof after !== 'object' ||
    after === null
  ) {
    return false;
  }
  return JSON.stringify({ ...after, rev: 0 }) === JSON.stringify({ ...before, rev: 0 });
}
