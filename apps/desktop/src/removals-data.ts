/** «Togli» (plan 63): what a person wrote by mistake, taken away in one undoable operation. */
import { removeRecord } from '@bollette/core';
import type { RemovableKind } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';
import { TEXT } from './removals-data.text';

/** The words of a refusal never carry the ids of the core. */
export async function removeItem(
  io: SettlementIo,
  kind: RemovableKind,
  id: string,
): Promise<ActionOutcome> {
  const result = await removeRecord(io.store, { kind, id }, io.profileId, io.clock, io.newId);
  if (result.status === 'removed') {
    return { ok: true, text: TEXT.done[kind] };
  }
  switch (result.reason) {
    case 'inconsistent-store':
      return { ok: false, text: TEXT.check };
    case 'unknown-record':
      return { ok: false, text: TEXT.gone };
    case 'already-paid':
      return { ok: false, text: TEXT.paid };
    case 'has-dependents':
      return {
        ok: false,
        text: kind === 'imuYear' ? TEXT.imuHasF24 : TEXT.repeated,
      };
  }
}
