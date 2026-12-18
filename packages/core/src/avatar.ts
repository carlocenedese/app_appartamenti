/**
 * R566: the image of a person, an apartment or a maintenance supplier. One `avatar` record per
 * target (`avatarId`); each write one operation, nothing written while `checkConsistency` reports
 * a problem. The summaries say what kind of target, never a name.
 */
import { commitChange, writesBlocked } from './journal';
import {
  AVATAR_COLORS,
  ApartmentSchema,
  AvatarSchema,
  ContactSchema,
  UserSchema,
  avatarId,
} from './model';
import type { Avatar, AvatarLook, AvatarTarget } from './model';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import { assertSafeSegment } from './store/store';
import type { Store } from './store/store';

const SUMMARY: Record<AvatarTarget['kind'], string> = {
  apartment: 'Cambiata l’immagine di un appartamento.',
  user: 'Cambiata l’immagine di una persona.',
  contact: 'Cambiata l’immagine di un fornitore.',
};

/** The key of a target in the map of `loadAvatars`. */
export const avatarKey = (target: AvatarTarget): string => `${target.kind}:${target.id}`;

/**
 * The look of a target without a record: a person keeps the initial; the others a colour of the
 * bird from a hash (FNV-1a) of the id, the same on every computer.
 */
export function defaultLook(target: AvatarTarget): AvatarLook {
  if (target.kind === 'user') return { kind: 'initial' };
  let hash = 0x811c9dc5;
  for (let i = 0; i < target.id.length; i++) {
    hash = Math.imul(hash ^ target.id.charCodeAt(i), 0x01000193) >>> 0;
  }
  return { kind: 'robin', color: AVATAR_COLORS[hash % AVATAR_COLORS.length] ?? 'indaco' };
}

/**
 * The live avatars, by `avatarKey` of their target. Writes nothing. Tolerant: an image is
 * decorative, one that does not read gives its target the default and stops nothing.
 */
export async function loadAvatars(store: Store): Promise<Map<string, AvatarLook>> {
  const { records } = await loadAll(store, 'avatar', AvatarSchema, { tolerant: true });
  return new Map(records.map((a) => [avatarKey(a.target), a.look]));
}

const SCHEMA_OF = { user: UserSchema, apartment: ApartmentSchema, contact: ContactSchema } as const;

async function isLive(store: Store, target: AvatarTarget): Promise<boolean> {
  const { records } = await loadAll(store, target.kind, SCHEMA_OF[target.kind]);
  return records.some((r) => r.id === target.id);
}

const apartmentOf = (target: AvatarTarget) =>
  target.kind === 'apartment' ? { apartmentId: target.id } : {};

export type SaveAvatarResult =
  | { status: 'saved'; operationId: string; avatarId: string }
  | { status: 'unchanged'; avatarId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'invalid-avatar' | 'unknown-target' };

/**
 * Sets the look of `input.target` (one `avatar.save`). Refused without writing, in this order:
 * `inconsistent-store`; `invalid-avatar` (an id that is not a safe file name, a look the schema
 * refuses: another colour, the initial of what is not a person, a photo not JPEG or too long);
 * `unknown-target` (not live). The same look as now is `unchanged`.
 */
export async function saveAvatar(
  store: Store,
  input: { target: AvatarTarget; look: AvatarLook },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<SaveAvatarResult> {
  const refuse = (reason: Extract<SaveAvatarResult, { status: 'refused' }>['reason']) =>
    ({ status: 'refused', reason }) as const;
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const id = avatarId(input.target);
  try {
    assertSafeSegment(id);
  } catch {
    return refuse('invalid-avatar');
  }
  const all = (await loadAll(store, 'avatar', AvatarSchema, { includeDeleted: true })).records;
  const before = all.find((a) => a.id === id);
  const record = (rev: number) =>
    AvatarSchema.safeParse({ id, v: 1, rev, target: input.target, look: input.look });
  const parsed = record((before?.rev ?? 0) + 1);
  if (!parsed.success) return refuse('invalid-avatar');
  if (!(await isLive(store, input.target))) return refuse('unknown-target');
  if (
    before !== undefined &&
    before.deleted !== true &&
    JSON.stringify(record(before.rev).data) === JSON.stringify(before)
  ) {
    return { status: 'unchanged', avatarId: id };
  }
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'avatar.save',
      ...apartmentOf(input.target),
      summary: SUMMARY[input.target.kind],
      changes: [{ path: recordPath('avatar', id), before, after: parsed.data }],
    },
    clock,
    newId,
  );
  return { status: 'saved', operationId: operation.id, avatarId: id };
}

export type RemoveAvatarResult =
  | { status: 'removed'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-avatar' };

/**
 * Back to `defaultLook`: the live avatar of `target` marked `deleted` (one `avatar.remove`, taken
 * back with `undoOperation`). Refused without writing: `inconsistent-store`, `unknown-avatar`.
 */
export async function removeAvatar(
  store: Store,
  target: AvatarTarget,
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<RemoveAvatarResult> {
  if (await writesBlocked(store)) return { status: 'refused', reason: 'inconsistent-store' };
  const id = avatarId(target);
  const before: Avatar | undefined = (await loadAll(store, 'avatar', AvatarSchema)).records.find(
    (a) => a.id === id,
  );
  if (before === undefined) return { status: 'refused', reason: 'unknown-avatar' };
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'avatar.remove',
      ...apartmentOf(target),
      summary: SUMMARY[target.kind],
      changes: [{ path: recordPath('avatar', id), before, after: undefined }],
    },
    clock,
    newId,
  );
  return { status: 'removed', operationId: operation.id };
}
