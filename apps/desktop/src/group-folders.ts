/**
 * The group folders this computer knows (plan 104): the rules of the list in `machine-settings.json`
 * (pure functions on the settings) and the one write that keeps it up to date. Folder paths never go
 * to a log.
 */
import { findWorkspace, liveUsers } from '@bollette/core';
import type { Store } from '@bollette/core';
import { loadMachineSettings, moved, sameFolder, updateMachineSettings } from './machine-settings';
import { isTooBroadFolder } from './tauri-store';
import type { KnownGroup, MachineSettings, SettingsBackend } from './machine-settings';

/** The entry of `group.folder` (by `sameFolder`) replaced, or `group` appended; the path is saved as the OS gave it (NTFS may need NFD), compared in NFC. */
export function rememberGroup(settings: MachineSettings, group: KnownGroup): MachineSettings {
  const entry = group;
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

export const TOO_BROAD =
  'La cartella scelta è troppo ampia (la cartella principale del disco o la cartella home): ' +
  "l'app avrebbe accesso a tutti i file che contiene. Scegli una cartella dentro, per esempio in Dropbox.";

export const NOT_REACHED =
  'Robin non raggiunge la cartella del gruppo. Controlla che il disco sia collegato e che ' +
  'Dropbox sia acceso e sincronizzato su questo computer, poi riprova.';

export type FolderCheck =
  | { kind: 'same' }
  | { kind: 'found'; workspaceId: string; name: string }
  | { kind: 'other-group'; name: string }
  | { kind: 'no-group' }
  | { kind: 'unreadable' }
  | { kind: 'too-broad' }
  | { kind: 'listed'; name: string };

/**
 * What `folder` holds, in this order: too broad (nothing opened); one of `others` (nothing read);
 * then `findWorkspace(openStore(folder))`, with the path as picked. `others` must not hold the group's
 * own entry (a move to its own place would be `listed`). No `expected.workspaceId` means any group is `found`.
 * Never throws.
 */
export async function checkGroupFolder(
  openStore: (folder: string) => Store,
  folder: string,
  expected: { workspaceId?: string },
  others: readonly KnownGroup[],
): Promise<FolderCheck> {
  if (isTooBroadFolder(folder)) return { kind: 'too-broad' };
  const listed = others.find((g) => sameFolder(g.folder, folder));
  if (listed !== undefined) return { kind: 'listed', name: listed.name };
  try {
    const workspace = await findWorkspace(openStore(folder));
    if (workspace === undefined) return { kind: 'no-group' };
    if (expected.workspaceId === undefined)
      return { kind: 'found', workspaceId: workspace.workspaceId, name: workspace.name };
    return workspace.workspaceId === expected.workspaceId
      ? { kind: 'same' }
      : { kind: 'other-group', name: workspace.name };
  } catch {
    return { kind: 'unreadable' };
  }
}

/** Why `check` is refused, for the group named `name` (`''`: no entry); `open`: said by «Apri». */
export function refusalText(
  check: Exclude<FolderCheck, { kind: 'same' | 'found' }>,
  name: string,
  mode: 'move' | 'open',
): string {
  switch (check.kind) {
    case 'too-broad':
      return TOO_BROAD;
    case 'listed':
      return `Questa cartella è già nell'elenco come «${check.name}»: aprila da lì.`;
    case 'other-group':
      return mode === 'move'
        ? `Questa cartella contiene un altro gruppo («${check.name}»). Scegli la cartella di «${name}».`
        : `Nella cartella di «${name}» adesso c'è un altro gruppo («${check.name}»): usa «Cambia posizione».`;
    case 'no-group':
      return mode === 'move'
        ? `Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata ${name === '' ? 'del gruppo' : `di «${name}»`}.`
        : reach(name);
    case 'unreadable':
      return mode === 'move' ? NOT_REACHED : reach(name);
  }
}

const reach = (name: string): string =>
  `Robin non raggiunge la cartella di «${name}». Controlla che il disco sia collegato e che Dropbox sia acceso, oppure usa «Cambia posizione».`;

/** The entry of `from` moves to `to` (as picked); if `from` is the open folder, `folder` too. `setupStep` stays: same group. */
export function relocateGroup(
  settings: MachineSettings,
  from: string,
  to: string,
): MachineSettings {
  const folder = to;
  const next: MachineSettings = {
    ...settings,
    ...(settings.groups && {
      groups: settings.groups.map((g) => (sameFolder(g.folder, from) ? { ...g, folder } : g)),
    }),
  };
  if (settings.folder !== undefined && sameFolder(settings.folder, from)) next.folder = folder;
  return next;
}

/** The entry of `folder` becomes the open group (`folder`, `userId`), through `moved`; `undefined` if not listed. */
export function switchGroup(
  settings: MachineSettings,
  folder: string,
): MachineSettings | undefined {
  const entry = groupAt(settings, folder);
  return entry === undefined
    ? undefined
    : { ...moved(settings, entry.folder), userId: entry.userId };
}

/** The entry of `folder` out of the list; `undefined` for the open group or a folder not listed. */
export function forgetGroup(
  settings: MachineSettings,
  folder: string,
): MachineSettings | undefined {
  if (groupAt(settings, folder) === undefined) return undefined;
  if (settings.folder !== undefined && sameFolder(settings.folder, folder)) return undefined;
  return { ...settings, groups: settings.groups?.filter((g) => !sameFolder(g.folder, folder)) };
}

/** The address cleared (a `#/…` would skip the first start in a development build), then a reload. */
export function reloadWindow(): void {
  location.hash = '';
  location.reload();
}
