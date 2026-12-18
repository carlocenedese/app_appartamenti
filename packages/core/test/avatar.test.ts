import { describe, expect, it } from 'vitest';
import {
  AVATAR_COLORS,
  AVATAR_PHOTO_MAX,
  AvatarSchema,
  avatarId,
  defaultLook,
  loadAvatars,
  readJournal,
  recordPath,
  recordSchemas,
  removeAvatar,
  saveAvatar,
  undoOperation,
} from '../src/index';
import type { AvatarTarget } from '../src/index';
import { clock, ids, snapshot } from './helpers/income-year';
import { MemoryStore } from './helpers/memory-store';

// R566: invented apartment, person and supplier; a synthetic «photo» (not a picture).
const PHOTO = `data:image/jpeg;base64,${'A'.repeat(400)}`;

async function withTargets() {
  const store = new MemoryStore();
  await store.writeJsonAtomic(
    recordPath('apartment', 'apt-a'),
    recordSchemas.apartment.parse({
      id: 'apt-a',
      v: 1,
      rev: 1,
      name: 'Appartamento prova',
      locatore: 'user1',
      posti: 2,
      annualitaStart: { month: 10, day: 1 },
    }),
  );
  await store.writeJsonAtomic(
    recordPath('user', 'u-1'),
    recordSchemas.user.parse({ id: 'u-1', v: 1, rev: 1, name: 'Persona prova' }),
  );
  await store.writeJsonAtomic(
    recordPath('contact', 'ctc-1'),
    recordSchemas.contact.parse({
      id: 'ctc-1',
      v: 1,
      rev: 1,
      role: 'fornitore',
      name: 'Idraulico prova',
      trade: 'idraulico',
      apartmentIds: ['apt-a'],
    }),
  );
  await store.writeJsonAtomic(
    recordPath('contact', 'ctc-gone'),
    recordSchemas.contact.parse({
      id: 'ctc-gone',
      v: 1,
      rev: 1,
      deleted: true,
      role: 'fornitore',
      name: 'Fabbro prova',
      apartmentIds: ['apt-a'],
    }),
  );
  return store;
}

const apartment: AvatarTarget = { kind: 'apartment', id: 'apt-a' };
const person: AvatarTarget = { kind: 'user', id: 'u-1' };
const supplier: AvatarTarget = { kind: 'contact', id: 'ctc-1' };

describe('AvatarSchema (R566)', () => {
  const base = { v: 1, rev: 1, id: 'avatar-apartment-apt-a', target: apartment };
  it('takes the nine colours, an initial of a person and a small JPEG', () => {
    expect(AVATAR_COLORS).toHaveLength(9);
    for (const color of AVATAR_COLORS) {
      expect(AvatarSchema.safeParse({ ...base, look: { kind: 'robin', color } }).success).toBe(
        true,
      );
    }
    expect(
      AvatarSchema.safeParse({ ...base, look: { kind: 'photo', dataUrl: PHOTO } }).success,
    ).toBe(true);
    expect(
      AvatarSchema.safeParse({
        ...base,
        id: 'avatar-user-u-1',
        target: person,
        look: { kind: 'initial' },
      }).success,
    ).toBe(true);
  });

  it('refuses another colour, an initial elsewhere, a PNG, a big photo and a wrong id', () => {
    const bad = [
      { ...base, look: { kind: 'robin', color: 'verde' } },
      { ...base, look: { kind: 'initial' } },
      { ...base, look: { kind: 'photo', dataUrl: 'data:image/png;base64,AAAA' } },
      { ...base, look: { kind: 'photo', dataUrl: 'data:image/jpeg;base64,AA AA' } },
      {
        ...base,
        look: {
          kind: 'photo',
          dataUrl: `data:image/jpeg;base64,${'A'.repeat(AVATAR_PHOTO_MAX)}`,
        },
      },
      { ...base, id: 'avatar-x', look: { kind: 'robin', color: 'indaco' } },
      { ...base, target: { kind: 'tenant', id: 'apt-a' }, look: { kind: 'robin', color: 'cielo' } },
    ];
    for (const record of bad) expect(AvatarSchema.safeParse(record).success).toBe(false);
  });
});

describe('defaultLook (R566)', () => {
  it('a person keeps the initial; the others a colour stable on their id', () => {
    expect(defaultLook(person)).toEqual({ kind: 'initial' });
    const first = defaultLook(apartment);
    expect(first.kind).toBe('robin');
    expect(defaultLook({ kind: 'apartment', id: 'apt-a' })).toEqual(first);
    // The same id gives the same colour whatever the kind, and the ids spread over the colours.
    expect(defaultLook({ kind: 'contact', id: 'apt-a' })).toEqual(first);
    const colours = new Set(
      Array.from({ length: 60 }, (_, n) => {
        const look = defaultLook({ kind: 'apartment', id: `apt-${String(n)}` });
        return look.kind === 'robin' ? look.color : '';
      }),
    );
    expect(colours.size).toBeGreaterThanOrEqual(7);
    expect([...colours].every((c) => (AVATAR_COLORS as readonly string[]).includes(c))).toBe(true);
  });
});

describe('saveAvatar, removeAvatar and loadAvatars (R566)', () => {
  const save = (store: MemoryStore, target: AvatarTarget, look: unknown, prefix = 's') =>
    saveAvatar(
      store,
      { target, look } as Parameters<typeof saveAvatar>[1],
      'u-1',
      clock,
      ids(prefix),
    );

  it('saves one operation per change, then unchanged, and says no name', async () => {
    const store = await withTargets();
    expect(await save(store, apartment, { kind: 'robin', color: 'salvia' })).toEqual({
      status: 'saved',
      operationId: 's-1',
      avatarId: 'avatar-apartment-apt-a',
    });
    expect(await save(store, apartment, { kind: 'robin', color: 'salvia' }, 't')).toEqual({
      status: 'unchanged',
      avatarId: 'avatar-apartment-apt-a',
    });
    await save(store, person, { kind: 'photo', dataUrl: PHOTO }, 'tt');
    await save(store, supplier, { kind: 'robin', color: 'laguna' }, 'uu');
    const ops = (await readJournal(store)).operations;
    expect(ops.map((o) => [o.kind, o.summary])).toEqual([
      ['avatar.save', 'Cambiata l’immagine di un appartamento.'],
      ['avatar.save', 'Cambiata l’immagine di una persona.'],
      ['avatar.save', 'Cambiata l’immagine di un fornitore.'],
    ]);
    expect(ops[0]?.apartmentId).toBe('apt-a');
    expect(JSON.stringify(ops)).not.toContain('prova');
    const avatars = await loadAvatars(store);
    expect(avatars.get('apartment:apt-a')).toEqual({ kind: 'robin', color: 'salvia' });
    expect(avatars.get('user:u-1')).toEqual({ kind: 'photo', dataUrl: PHOTO });
    expect(avatars.get('contact:ctc-1')).toEqual({ kind: 'robin', color: 'laguna' });
    expect(avatarId(supplier)).toBe('avatar-contact-ctc-1');
  });

  it('refuses unknown or removed targets, an initial elsewhere and a bad photo, writing nothing', async () => {
    const store = await withTargets();
    const before = await snapshot(store);
    const refused = (reason: string) => ({ status: 'refused', reason });
    expect(await save(store, { kind: 'apartment', id: 'apt-x' }, { kind: 'initial' })).toEqual(
      refused('invalid-avatar'),
    );
    expect(
      await save(store, { kind: 'apartment', id: 'apt-x' }, { kind: 'robin', color: 'cielo' }),
    ).toEqual(refused('unknown-target'));
    expect(
      await save(store, { kind: 'contact', id: 'ctc-gone' }, { kind: 'robin', color: 'cielo' }),
    ).toEqual(refused('unknown-target'));
    expect(
      await save(store, { kind: 'user', id: 'u-9' }, { kind: 'robin', color: 'cielo' }),
    ).toEqual(refused('unknown-target'));
    expect(
      await save(store, { kind: 'user', id: '../x' }, { kind: 'robin', color: 'cielo' }),
    ).toEqual(refused('invalid-avatar'));
    expect(
      await save(store, apartment, {
        kind: 'photo',
        dataUrl: `data:image/jpeg;base64,${'A'.repeat(AVATAR_PHOTO_MAX)}`,
      }),
    ).toEqual(refused('invalid-avatar'));
    expect(
      await save(store, apartment, { kind: 'photo', dataUrl: 'data:image/png;base64,AAAA' }),
    ).toEqual(refused('invalid-avatar'));
    expect(await snapshot(store)).toEqual(before);
  });

  it('removes back to the default, is undone, and a later save brings it back', async () => {
    const store = await withTargets();
    await save(store, supplier, { kind: 'photo', dataUrl: PHOTO });
    expect(await removeAvatar(store, apartment, 'u-1', clock, ids('x'))).toEqual({
      status: 'refused',
      reason: 'unknown-avatar',
    });
    expect(await removeAvatar(store, supplier, 'u-1', clock, ids('r'))).toEqual({
      status: 'removed',
      operationId: 'r-1',
    });
    const op = (await readJournal(store)).operations.find((o) => o.id === 'r-1');
    expect(op).toMatchObject({
      kind: 'avatar.remove',
      summary: 'Cambiata l’immagine di un fornitore.',
    });
    expect((await loadAvatars(store)).has('contact:ctc-1')).toBe(false);
    expect(
      JSON.parse(store.getRaw(recordPath('avatar', 'avatar-contact-ctc-1')) ?? '{}'),
    ).toMatchObject({ deleted: true });
    expect(await removeAvatar(store, supplier, 'u-1', clock, ids('y'))).toMatchObject({
      status: 'refused',
    });
    await undoOperation(store, 'r-1', 'u-1', clock, ids('u'));
    expect((await loadAvatars(store)).get('contact:ctc-1')).toEqual({
      kind: 'photo',
      dataUrl: PHOTO,
    });
    await removeAvatar(store, supplier, 'u-1', clock, ids('r2'));
    expect(await save(store, supplier, { kind: 'robin', color: 'prugna' }, 'n')).toMatchObject({
      status: 'saved',
    });
    expect((await loadAvatars(store)).get('contact:ctc-1')).toEqual({
      kind: 'robin',
      color: 'prugna',
    });
  });

  it('an avatar file that does not read is left out, the others stay (decorative)', async () => {
    const store = await withTargets();
    await save(store, apartment, { kind: 'robin', color: 'senape' });
    store.putRaw(recordPath('avatar', 'avatar-user-u-1'), '{ broken');
    expect((await loadAvatars(store)).get('apartment:apt-a')).toEqual({
      kind: 'robin',
      color: 'senape',
    });
  });

  it('writes nothing while the folder is inconsistent', async () => {
    const store = await withTargets();
    await save(store, apartment, { kind: 'robin', color: 'senape' });
    const path = recordPath('avatar', 'avatar-apartment-apt-a');
    store.putRaw(path, (store.getRaw(path) ?? '').replace('senape', 'cielo'));
    const before = await snapshot(store);
    expect(await save(store, apartment, { kind: 'robin', color: 'indaco' }, 't')).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await removeAvatar(store, apartment, 'u-1', clock, ids('r'))).toEqual({
      status: 'refused',
      reason: 'inconsistent-store',
    });
    expect(await snapshot(store)).toEqual(before);
  });
});
