/**
 * The group folders this computer knows (plan 104): the rules of the list in `machine-settings.json`
 * (pure functions on the settings) and the one write that keeps it up to date. Folder paths never go
 * to a log.
 */
import { findWorkspace, liveUsers } from '@bollette/core';
import type { Store } from '@bollette/core';
import { loadMachineSettings, sameFolder, updateMachineSettings } from './machine-settings';
import type { KnownGroup, MachineSettings, SettingsBackend } from './machine-settings';

/** The entry of `group.folder` (by `sameFolder`) replaced, or `group` appended; folder saved in NFC. */
export function rememberGroup(settings: MachineSettings, group: KnownGroup): MachineSettings {
  const entry = { ...group, folder: group.folder.normalize('NFC') };
  const groups = settings.groups ?? [];
  const at = groups.findIndex((g) => sameFolder(g.folder, entry.folder));
  return {
    ...settings,
    groups: at < 0 ? [...groups, entry] : groups.map((g, i) => (i === at ? entry : g)),
  };
}

/** The entry of `folder`, if listed. */
export function groupAt(settings: MachineSettings, folder: string): KnownGroup | undefined {
  return settings.groups?.find((g) => sameFolder(g.folder, folder));
}

/**
 * The group just opened into the list: `workspaceId` and `name` from `findWorkspace(store)`,
 * `userName` from `liveUsers(store)`. Never throws: a folder or a settings file that does not read
 * leaves the file as it is (`updateMachineSettings` refuses to write over one).
 */
export async function recordOpenGroup(
  backend: SettingsBackend,
  ready: { folder: string; userId: string; store: Store },
): Promise<void> {
  try {
    const workspace = await findWorkspace(ready.store);
    if (workspace === undefined) return;
    const userName = (await liveUsers(ready.store)).find((u) => u.id === ready.userId)?.name;
    const next = rememberGroup(await loadMachineSettings(backend), {
      folder: ready.folder,
      workspaceId: workspace.workspaceId,
      name: workspace.name,
      userId: ready.userId,
      ...(userName === undefined || userName === '' ? {} : { userName }),
    });
    await updateMachineSettings(backend, { groups: next.groups });
  } catch {
    // The list is a convenience: the group opens anyway.
  }
}

/** «Dropbox › Gruppo»: the last two names of the path, as in Figma; the whole path is its title. */
export function shortPath(folder: string): string {
  return folder.split(/[\\/]/).filter(Boolean).slice(-2).join(' › ') || folder;
}

/** `name`, or «name (shortPath)» when another entry of `all` has the same name. */
export function groupLabel(
  group: Pick<KnownGroup, 'folder' | 'name'>,
  all: readonly Pick<KnownGroup, 'folder' | 'name'>[],
): string {
  const twin = all.some((g) => g.name === group.name && !sameFolder(g.folder, group.folder));
  return twin ? `${group.name} (${shortPath(group.folder)})` : group.name;
}
