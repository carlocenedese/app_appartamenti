/**
 * The folder side of screen 21: why it is read-only (`assessWorkspace`) and the actions of the
 * banners, on the core. Nothing is repaired or chosen unless the person asks (design of plan 6).
 */
import {
  CORE_VERSION,
  DATA_FORMAT,
  assessWorkspace,
  forkVersions,
  isFileAccessError,
  liveUsers,
  raiseDataFormat,
  repairDiverged,
  resolveFork,
} from '@bollette/core';
import type { ReadOnlyReason, Store } from '@bollette/core';
import type { FolderActions } from './folder-status';

const APP = { version: CORE_VERSION, schemaVersion: DATA_FORMAT };

/** Why the folder is not writable, in the order to fix them; empty when it is writable. */
export async function assessFolder(store: Store): Promise<ReadOnlyReason[]> {
  return (await assessWorkspace(store, APP)).reasons;
}

export function folderActions(
  store: Store,
  input: {
    /** Who is using the app: the author of the choice of a version. */
    userId?: string;
    clock: () => string;
    newId: () => string;
    recheck: () => void;
  },
): FolderActions {
  return {
    recheck: input.recheck,
    raise: async () => {
      await raiseDataFormat(store);
    },
    repair: async (paths) => {
      let result: 'repaired' | 'refused' = 'repaired';
      for (const path of paths) {
        try {
          await repairDiverged(store, path);
        } catch (error) {
          // A folder that does not answer is not a refusal: waiting would not help.
          if (isFileAccessError(error)) throw error;
          // The core refuses what it cannot repair safely; the rest is still repaired.
          result = 'refused';
        }
      }
      return result;
    },
    versions: async (path) => {
      const users = await liveUsers(store);
      return (await forkVersions(store, path)).map((operation) => ({
        opId: operation.id,
        who: users.find((user) => user.id === operation.profileId)?.name ?? "Un'altra persona",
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
