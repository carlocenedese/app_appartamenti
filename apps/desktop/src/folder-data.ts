/**
 * The folder side of screen 21: why it is read-only (`assessWorkspace`) and the actions of the
 * banners, on the core. Nothing is repaired or chosen unless the person asks (design of plan 6).
 */
import {
  CORE_VERSION,
  DATA_FORMAT,
  assessWorkspace,
  forkVersions,
  UserSchema,
  isFileAccessError,
  loadAll,
  raiseDataFormat,
  repairDiverged,
  resolveFork,
  setAsideDamagedJournalFiles,
} from '@bollette/core';
import type { ReadOnlyReason, Store } from '@bollette/core';
import type { FolderActions } from './folder-status';
import { TEXT } from './folder-data.text';

const APP = { version: CORE_VERSION, schemaVersion: DATA_FORMAT };

/**
 * Whether `repairDiverged` refused (it throws a plain `Error` for each case it will not repair).
 * shortcut: told by the start of its English message (journal.ts); give the core a refusal class
 * when a second caller needs it.
 */
const isRefusal = (error: unknown): boolean =>
  error instanceof Error &&
  !isFileAccessError(error) &&
  /^(Refusing to repair|No operation in the journal touches)/.test(error.message);

/** Why the folder is not writable, in the order to fix them; empty when it is writable. */
export async function assessFolder(store: Store): Promise<ReadOnlyReason[]> {
  return (await assessWorkspace(store, APP)).reasons;
}

/**
 * The people of the group for the screens of a read-only folder: a record changed in two places
 * (a person's own, too) is left out instead of stopping the screen (review round 2, I1).
 */
export async function groupUsers(store: Store): Promise<{ id: string; name: string }[]> {
  return (await loadAll(store, 'user', UserSchema, { tolerant: true })).records;
}

export function folderActions(
  store: Store,
  input: {
    /** Who is using the app: the author of the choice of a version. */
    userId?: string;
    clock: () => string;
    newId: () => string;
    recheck: () => void;
    /**
     * The folder's move, never over a file, `moved` when done (`TauriStore.moveFile`): with it
     * the damaged files of the change log can be set aside (STORE-4).
     * shortcut: `moveFile` takes the name with an empty file first, and a rename that fails after
     * that leaves it aside (the app cannot delete); the next press goes under the next free name
     * (the core tries up to `.9.json`). A move that reserves nothing (a Rust command) would leave
     * no empty file.
     */
    move?: (from: string, to: string) => Promise<string>;
  },
): FolderActions {
  const { move } = input;
  return {
    ...(move === undefined ? {} : { setAside: () => setAsideDamagedJournalFiles(store, move) }),
    recheck: input.recheck,
    raise: async () => {
      await raiseDataFormat(store);
    },
    repair: async (paths) => {
      let refused = false;
      let failed = false;
      for (const path of paths) {
        try {
          await repairDiverged(store, path);
        } catch (error) {
          // The core refuses what it cannot repair safely; anything else is the folder or the disk.
          if (isRefusal(error)) refused = true;
          else failed = true;
        }
      }
      return failed && refused ? 'both' : failed ? 'failed' : refused ? 'refused' : 'repaired';
    },
    versions: async (path) => {
      const users = await groupUsers(store);
      return (await forkVersions(store, path)).map((operation) => ({
        opId: operation.id,
        who: users.find((user) => user.id === operation.profileId)?.name ?? TEXT.anotherPerson,
        at: operation.at,
        summary: operation.summary,
      }));
    },
    canKeep: input.userId !== undefined,
    keep: async (path, opId) => {
      if (input.userId === undefined) throw new Error('No user to sign the choice');
      await resolveFork(store, path, opId, input.userId, input.clock, input.newId);
    },
  };
}
