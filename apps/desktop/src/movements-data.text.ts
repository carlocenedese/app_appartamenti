import { texts } from './i18n';
import { list } from './view-util';

/** The texts of movements-data.ts, «Da rivedere · Movimenti» on the side of the folder. */
export const TEXT = texts<{
  reconcileRefused: string;
  /** What the reconciliation wrote alone, at least one of the three. */
  reconciled: (matched: number, paid: number, other: number) => string;
  /** What a debit may pay: `month` already in words. */
  billOf: (supplier: string, month: string) => string;
  tariRate: string;
  condoRate: string;
  accountGone: string;
  apartmentGone: string;
  settledAtClosing: string;
  settled: (period: string) => string;
  /** Each part on its own, absent when nothing is left of it. */
  settledInPart: (period: string, main?: string, supplementary?: string) => string;
  noBillProposed: string;
  /** `what`: the bill or rate, as `billOf`, `tariRate` or `condoRate` give it. */
  billRejected: (what: string) => string;
  proposalGone: string;
  notSaved: string;
}>({
  it: {
    reconcileRefused:
      'Robin non ha potuto riconciliare i movimenti: guarda lo stato della cartella.',
    reconciled: (matched, paid, other) => {
      const count = (n: number, one: string, many: string): string[] =>
        n === 0 ? [] : [n === 1 ? one : many.replace('#', String(n))];
      const parts = [
        ...count(matched, 'abbinato un addebito', 'abbinato # addebiti'),
        ...count(paid, 'registrato un affitto', 'registrato # affitti'),
      ];
      // «altri» only after the others.
      parts.push(
        ...(parts.length === 0
          ? count(other, 'riconosciuto un movimento', 'riconosciuto # movimenti')
          : count(other, 'riconosciuto un altro movimento', 'riconosciuto # altri movimenti')),
      );
      const total = matched + paid + other;
      const last = parts.pop() ?? '';
      const all = parts.length === 0 ? last : `${parts.join(', ')} e ${last}`;
      return `Robin ha ${all} da solo: ${total === 1 ? 'lo trovi' : 'li trovi'} in Cronologia.`;
    },
    billOf: (supplier, month) => `Bolletta ${supplier} · ${month}`,
    tariRate: 'Rata TARI',
    condoRate: 'Rata del condominio',
    accountGone: 'Conto non più nel gruppo',
    apartmentGone: 'Appartamento non più nel gruppo',
    settledAtClosing: 'Il saldo del conguaglio si segna da solo quando chiudi il periodo.',
    settled: (period) => `Conguaglio ${period} segnato saldato con la caparra.`,
    settledInPart: (period, main, supplementary) => {
      const left = [
        ...(main === undefined ? [] : [main]),
        ...(supplementary === undefined ? [] : [`${supplementary} di supplementare`]),
      ].join(' e ');
      return `Conguaglio ${period} segnato in parte con la caparra: restano ${left} da segnare in «Conguaglio».`;
    },
    noBillProposed: 'Questa riga non ha una bolletta proposta.',
    billRejected: (what) => `${what} non sarà più proposta per questo movimento.`,
    proposalGone: 'La proposta non c’è più: la pagina si aggiorna.',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
  },
  en: {
    reconcileRefused:
      'Robin could not reconcile the transactions: look at the status of the folder.',
    reconciled: (matched, paid, other) => {
      const parts = [
        ...(matched === 0
          ? []
          : [matched === 1 ? 'matched a debit' : `matched ${String(matched)} debits`]),
        ...(paid === 0
          ? []
          : [paid === 1 ? 'recorded a rent payment' : `recorded ${String(paid)} rent payments`]),
      ];
      // «other» only after the others.
      const others =
        other === 0
          ? []
          : parts.length === 0
            ? [
                other === 1
                  ? 'recognised a transaction'
                  : `recognised ${String(other)} transactions`,
              ]
            : [
                other === 1
                  ? 'recognised another transaction'
                  : `recognised ${String(other)} other transactions`,
              ];
      const total = matched + paid + other;
      return `Robin ${list([...parts, ...others])} by itself: you will find ${total === 1 ? 'it' : 'them'} in History.`;
    },
    billOf: (supplier, month) => `${supplier} bill · ${month}`,
    tariRate: 'TARI instalment',
    condoRate: 'Building fees instalment',
    accountGone: 'Account no longer in the group',
    apartmentGone: 'Apartment no longer in the group',
    settledAtClosing:
      'The balance payment of the settlement is recorded by itself when you close the period.',
    settled: (period) => `Settlement ${period} marked as paid in full with the deposit.`,
    settledInPart: (period, main, supplementary) => {
      const left = list([
        ...(main === undefined ? [] : [main]),
        ...(supplementary === undefined ? [] : [`${supplementary} of supplementary settlement`]),
      ]);
      return `Settlement ${period} partly paid with the deposit: ${left} still to record in «Settlement».`;
    },
    noBillProposed: 'This row has no bill proposed.',
    billRejected: (what) => `${what} will no longer be proposed for this transaction.`,
    proposalGone: 'The proposal is no longer there: the page is being refreshed.',
    notSaved: 'The change could not be saved. Try again in a moment.',
  },
});
