/**
 * R566: the writes of the panel of an avatar, in words for the screen. Each is one operation,
 * offered for «Annulla» in its message and in Cronologia.
 */
import { NewerDataError, removeAvatar, saveAvatar } from '@bollette/core';
import type { AvatarLook, AvatarTarget } from '@bollette/core';
import { PHOTO_REFUSED } from './avatar';
import { undoOf } from './settlement-data';
import type { ActionOutcome, SettlementIo } from './settlement-data';

const CHECK = 'La cartella va controllata: per ora non si può scrivere.';
const GONE = 'Non è più nel gruppo: ricarica la pagina.';

const orNewer = async (write: () => Promise<ActionOutcome>): Promise<ActionOutcome> => {
  try {
    return await write();
  } catch (error) {
    if (error instanceof NewerDataError) return { ok: false, text: CHECK };
    throw error;
  }
};

export const saveAvatarLook = (
  io: SettlementIo,
  target: AvatarTarget,
  look: AvatarLook,
): Promise<ActionOutcome> =>
  orNewer(async () => {
    const result = await saveAvatar(io.store, { target, look }, io.profileId, io.clock, io.newId);
    if (result.status === 'saved')
      return { ok: true, text: 'Immagine cambiata.', ...undoOf(result) };
    if (result.status === 'unchanged') return { ok: true, text: 'Nessuna modifica da salvare.' };
    const text = {
      'inconsistent-store': CHECK,
      'unknown-target': GONE,
      'invalid-avatar': PHOTO_REFUSED,
    };
    return { ok: false, text: text[result.reason] };
  });

/** «Togli la foto»: back to the bird of its colour, or the initial of a person. */
export const removeAvatarLook = (io: SettlementIo, target: AvatarTarget): Promise<ActionOutcome> =>
  orNewer(async () => {
    const result = await removeAvatar(io.store, target, io.profileId, io.clock, io.newId);
    if (result.status === 'removed') return { ok: true, text: 'Foto tolta.', ...undoOf(result) };
    return { ok: false, text: result.reason === 'inconsistent-store' ? CHECK : GONE };
  });
