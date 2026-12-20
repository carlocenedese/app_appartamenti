import { texts } from './i18n';

/** The texts of removals-data.ts («Togli»): the outcome of a removal, whole sentences. */
export const TEXT = texts({
  it: {
    done: {
      payable: 'Voce tolta. Si annulla da Cronologia.',
      taxEstimate: 'Stima tolta. Si annulla da Cronologia.',
      imuYear: 'IMU dell’anno tolta. Si annulla da Cronologia.',
      taxPayment: 'Assegnazione tolta. Si annulla da Cronologia.',
      movementRule: 'Regola tolta. Si annulla da Cronologia.',
      imuRule: 'Regola tolta. Si annulla da Cronologia.',
      consumptionSettings:
        'Soglie proprie tolte: l’appartamento usa quelle comuni. Si annulla da Cronologia.',
      legalRate: 'Tasso tolto. Si annulla da Cronologia.',
    },
    check: 'La cartella va controllata: per ora non si può scrivere.',
    gone: 'Non c’è più: ricarica la pagina.',
    paid: 'Una voce segnata pagata non si toglie.',
    imuHasF24: 'Una rata di quest’anno ha già il suo F24: l’IMU non si toglie.',
    repeated: 'Da questa voce è stata ripetuta quella dell’anno dopo: prima si toglie quella.',
  },
  en: {
    done: {
      payable: 'Item removed. It can be undone from History.',
      taxEstimate: 'Estimate removed. It can be undone from History.',
      imuYear: 'IMU of the year removed. It can be undone from History.',
      taxPayment: 'Assignment removed. It can be undone from History.',
      movementRule: 'Rule removed. It can be undone from History.',
      imuRule: 'Rule removed. It can be undone from History.',
      consumptionSettings:
        'Custom thresholds removed: the apartment uses the common ones. It can be undone from History.',
      legalRate: 'Statutory interest rate removed. It can be undone from History.',
    },
    check: 'The folder needs checking: nothing can be written for now.',
    gone: 'It is no longer there: reload the page.',
    paid: 'An item marked as paid cannot be removed.',
    imuHasF24: 'An instalment of this year already has its F24: the IMU cannot be removed.',
    repeated: 'The item of the following year was repeated from this one: remove that one first.',
  },
});
