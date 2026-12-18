/** «Togli» (plan 63): what a person wrote by mistake, taken away in one undoable operation. */
import { removeRecord } from '@bollette/core';
import type { RemovableKind } from '@bollette/core';
import type { ActionOutcome, SettlementIo } from './settlement-data';

const DONE: Record<RemovableKind, string> = {
  payable: 'Voce tolta.',
  taxEstimate: 'Stima tolta.',
  imuYear: 'IMU dell’anno tolta.',
  taxPayment: 'Assegnazione tolta.',
  movementRule: 'Regola tolta.',
  imuRule: 'Regola tolta.',
  consumptionSettings: 'Soglie proprie tolte: l’appartamento usa quelle comuni.',
  legalRate: 'Tasso tolto.',
};

/** The words of a refusal never carry the ids of the core. */
export async function removeItem(
  io: SettlementIo,
  kind: RemovableKind,
  id: string,
): Promise<ActionOutcome> {
  const result = await removeRecord(io.store, { kind, id }, io.profileId, io.clock, io.newId);
  if (result.status === 'removed') {
    return { ok: true, text: `${DONE[kind]} Si annulla da Cronologia.` };
  }
  switch (result.reason) {
    case 'inconsistent-store':
      return { ok: false, text: 'La cartella va controllata: per ora non si può scrivere.' };
    case 'unknown-record':
      return { ok: false, text: 'Non c’è più: ricarica la pagina.' };
    case 'already-paid':
      return { ok: false, text: 'Una voce segnata pagata non si toglie.' };
    case 'has-dependents':
      return {
        ok: false,
        text:
          kind === 'imuYear'
            ? 'Una rata di quest’anno ha già il suo F24: l’IMU non si toglie.'
            : 'Da questa voce è stata ripetuta quella dell’anno dopo: prima si toglie quella.',
      };
  }
}
