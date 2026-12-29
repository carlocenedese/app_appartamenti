/**
 * Settings of this machine only: which folder, «who am I», the language, the theme, the text size, the update switch and an
 * unfinished group creation. They live in the app's config folder, never in the shared folder (design of plan 6,
 * choices 3 and 4).
 */
import { appConfigDir, join } from '@tauri-apps/api/path';
import { exists, mkdir, readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { z } from 'zod';

/** A group folder this computer opened (plan 104): the list lives here only. */
export const KnownGroupSchema = z.looseObject({
  folder: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  userId: z.string().min(1),
  userName: z.string().min(1).optional(),
});
export type KnownGroup = z.infer<typeof KnownGroupSchema>;

// Loose: a field written by a newer version is kept by every writer, not dropped.
const MachineSettingsSchema = z.looseObject({
  folder: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  /**
   * The language of the screens (plan 106); missing or unknown means Italian, and an unknown one
   * does not make the rest forgotten.
   */
  language: z.enum(['it', 'en']).optional().catch(undefined),
  /**
   * Light, dark or «Come il computer»; missing means light (REGOLE-FRONTEND §7). A value this
   * version does not know reads as missing, so the folder and the rest are not forgotten with it.
   */
  theme: z.enum(['light', 'dark', 'system']).optional().catch(undefined),
  /** «Dimensione del testo» (R574); missing or unknown means normal. */
  textSize: z.enum(['small', 'normal', 'large', 'xlarge']).optional().catch(undefined),
  /**
   * The update check, the app's only network call: missing means on (R285); updates.ts reads it
   * raw, and a missing or corrupt file means off (R286).
   */
  checkUpdates: z.boolean().optional(),
  /** The side bar: full, icons only or hidden (R478); missing or unknown means full. */
  sidebar: z.enum(['full', 'icons', 'hidden']).optional().catch(undefined),
  /**
   * The step of «Inizia da zero» the guide strip of the frame is at (plan 97 Task 4, R527);
   * missing (who has Robin already, who joined a group) or unknown means no strip.
   */
  setupStep: z
    .union([z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal('done')])
    .optional()
    .catch(undefined),
  /**
   * The group folders this computer knows. An entry that does not parse is dropped (a newer or
   * hand-written one), never the file; a `groups` that is not a list reads as missing.
   */
  groups: z
    .array(z.unknown())
    .transform((entries) =>
      entries.flatMap((entry) => {
        const parsed = KnownGroupSchema.safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      }),
    )
    .optional()
    .catch(undefined),
  /**
   * R610: what stayed in Da_smistare at the last reading (inbox.ts): a hash of the place and of
   * the file, never a name, with when this computer first saw it and why it stayed.
   */
  leftovers: z
    .record(z.string(), z.object({ at: z.string(), why: z.string() }))
    .optional()
    .catch(undefined),
  /** Ids fixed by «Crea gruppo» before writing, reused by a retry on the same folder. */
  pendingWorkspace: z
    .looseObject({
      folder: z.string().min(1),
      workspaceId: z.string().min(1),
      userId: z.string().min(1),
    })
    .optional()
    .catch(undefined),
});

export type MachineSettings = z.infer<typeof MachineSettingsSchema>;

/** Same folder: NFC on both; a Windows path (drive letter or `\\`) also without case. */
export function sameFolder(a: string, b: string): boolean {
  const x = a.normalize('NFC');
  const y = b.normalize('NFC');
  return /^([a-zA-Z]:|\\\\)/.test(x) ? x.toLowerCase() === y.toLowerCase() : x === y;
}

/**
 * The settings with `folder` saved: another folder is another group, which never takes on the
 * steps of «Inizia da zero» left on this computer (plan 97 Task 4: who joins sees no strip).
 */
export function moved(settings: MachineSettings, folder: string): MachineSettings {
  if (settings.folder !== undefined && sameFolder(settings.folder, folder)) return settings;
  const rest = { ...settings, folder };
  delete rest.setupStep;
  return rest;
}

/** The one settings file, read and written whole. */
export interface SettingsBackend {
  /** Whether the file is there: tells «nothing saved yet» from a file that does not read. */
  exists(): Promise<boolean>;
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

const FILE = 'machine-settings.json';

/**
 * The real backend: `$APPCONFIG/machine-settings.json` through the file plugin (the capability
 * allows that file and its folder only).
 *
 * shortcut: written in place, not atomically; a crash mid-write gives an invalid file, read as {}
 * (the folder is asked again). Write a temp file and rename if that turns out to matter.
 */
export const tauriSettingsBackend: SettingsBackend = {
  exists: async () => exists(await join(await appConfigDir(), FILE)),
  readText: async () => readTextFile(await join(await appConfigDir(), FILE)),
  writeText: async (text) => {
    const dir = await appConfigDir();
    await mkdir(dir, { recursive: true });
    await writeTextFile(await join(dir, FILE), text);
  },
};

/** The last write of each file: one at a time, and no reading of a file half written (R610). */
const writing = new WeakMap<SettingsBackend, Promise<void>>();

function inTurn(backend: SettingsBackend, write: () => Promise<void>): Promise<void> {
  const mine = (writing.get(backend) ?? Promise.resolve()).then(write);
  writing.set(
    backend,
    mine.catch(() => undefined),
  );
  return mine;
}

/** The saved settings; `{}` when the file is missing, unreadable, not JSON or of another shape. */
export async function loadMachineSettings(backend: SettingsBackend): Promise<MachineSettings> {
  await writing.get(backend);
  try {
    const parsed = MachineSettingsSchema.safeParse(JSON.parse(await backend.readText()));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

const textOf = (settings: MachineSettings): string => `${JSON.stringify(settings, null, 2)}\n`;

/** Replaces the saved settings; settings of the wrong shape throw before anything is written. */
export async function saveMachineSettings(
  backend: SettingsBackend,
  settings: MachineSettings,
): Promise<void> {
  const valid = MachineSettingsSchema.parse(settings);
  await inTurn(backend, () => backend.writeText(textOf(valid)));
}

/**
 * Changes some settings and keeps the others. A file that is there but does not read (no access,
 * not JSON, another shape) is left alone and the call throws: writing over it would forget the
 * folder and «who am I». `patch` may be made from the settings as saved.
 */
export async function updateMachineSettings(
  backend: SettingsBackend,
  patch: MachineSettings | ((saved: MachineSettings) => MachineSettings),
): Promise<void> {
  await inTurn(backend, async () => {
    const saved = (await backend.exists())
      ? MachineSettingsSchema.parse(JSON.parse(await backend.readText()))
      : {};
    const changes = typeof patch === 'function' ? patch(saved) : patch;
    await backend.writeText(textOf(MachineSettingsSchema.parse({ ...saved, ...changes })));
  });
}
