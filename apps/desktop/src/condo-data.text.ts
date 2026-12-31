import type { CondoDocument } from '@bollette/core';
import { texts } from './i18n';

/** The texts of condo-data.ts: the writes of «Condominio» and of its suppliers. */
export const TEXT = texts<{
  check: string;
  gone: string;
  form: string;
  docAdded: string;
  tenantsAbove: string;
  /** A document of this kind and year is there already. */
  docThere: (kind: CondoDocument['kind'], esercizio: string) => string;
  values: string;
  zero: string;
  ownerAbove: string;
  rateThere: (index: number, esercizio: string) => string;
  /** `differs`: owner share or number of instalments unlike the others of the year. */
  rateAdded: (differs: boolean) => string;
  noStart: string;
  /** «Registra da solo» on or off for a supplier. */
  auto: (on: boolean, supplier: string) => string;
  goneSupplier: string;
  changed: string;
  unchanged: string;
  supplierSaved: (added: boolean) => string;
  apartmentGone: string;
  supplierRemoved: string;
  /** The administrator of the card: the same messages as a supplier's. */
  goneManager: string;
  managerSaved: (added: boolean) => string;
  managerRemoved: string;
}>({
  it: {
    check: 'La cartella va controllata: per ora non si può scrivere.',
    gone: 'Questo appartamento non è più nel gruppo: ricarica la pagina.',
    form: 'Scrivi l’esercizio nello stesso modo degli altri di questo appartamento, come 2026-27 o 2026.',
    docAdded: 'Documento aggiunto. Si annulla da Cronologia.',
    tenantsAbove: 'La quota conduttore non può superare il totale.',
    docThere: (kind, esercizio) =>
      `Il ${kind} ${esercizio} c’è già. Da qui non si riscrive; se è tra le ultime operazioni, in Cronologia si può annullare.`,
    values: 'Controlla i valori: Robin non può salvarli.',
    zero: 'Importo rata e conguaglio insieme fanno zero: non c’è un addebito.',
    ownerAbove:
      'La parte della proprietà di questa rata supera l’importo: controlla la quota dell’anno.',
    rateThere: (index, esercizio) =>
      `La rata ${String(index)} dell’esercizio ${esercizio} c’è già.`,
    rateAdded: (differs) =>
      differs
        ? 'Rata aggiunta, ma quota della proprietà o numero di rate non sono uguali alle altre dell’esercizio: il conguaglio non si calcola finché non lo sono. Si annulla da Cronologia.'
        : 'Rata aggiunta. Si annulla da Cronologia.',
    noStart: 'Manca il mese in cui comincia l’esercizio del condominio di questo appartamento.',
    auto: (on, supplier) =>
      on
        ? `Le bollette di ${supplier} si registrano da sole.`
        : `Per ${supplier} Robin chiede sempre conferma.`,
    goneSupplier: 'Questo fornitore non c’è più.',
    changed: 'Nel frattempo è cambiato: ricarica la pagina e riprova.',
    unchanged: 'Nessuna modifica da salvare.',
    supplierSaved: (added) => (added ? 'Fornitore aggiunto.' : 'Fornitore salvato.'),
    apartmentGone: 'Uno degli appartamenti non è più nel gruppo: ricarica la pagina.',
    supplierRemoved: 'Fornitore tolto.',
    goneManager: 'Questo amministratore non c’è più.',
    managerSaved: (added) => (added ? 'Amministratore aggiunto.' : 'Amministratore salvato.'),
    managerRemoved: 'Amministratore tolto.',
  },
  en: {
    check: 'The folder needs checking: nothing can be written for now.',
    gone: 'This apartment is no longer in the group: reload the page.',
    form: 'Write the financial year the same way as the others of this apartment, such as 2026-27 or 2026.',
    docAdded: 'Document added. It can be undone from History.',
    tenantsAbove: 'The tenants’ share cannot be more than the total.',
    docThere: (kind, esercizio) =>
      `${
        kind === 'consuntivo'
          ? `The ${esercizio} final accounts already exist.`
          : `The ${esercizio} budget already exists.`
      } It is not written again from here; if it is among the latest operations, it can be undone in History.`,
    values: 'Check the values: Robin cannot save them.',
    zero: 'Instalment amount and settlement together make zero: there is no debit.',
    ownerAbove:
      'The owner’s part of this instalment is more than its amount: check the share for the year.',
    rateThere: (index, esercizio) =>
      `Instalment ${String(index)} of the financial year ${esercizio} already exists.`,
    rateAdded: (differs) =>
      differs
        ? 'Instalment added, but its owner’s share or number of instalments differs from the others of the financial year: the settlement cannot be calculated until they match. It can be undone from History.'
        : 'Instalment added. It can be undone from History.',
    noStart:
      'This apartment does not say in which month the financial year of its building fees starts.',
    auto: (on, supplier) =>
      on
        ? `The bills of ${supplier} are recorded automatically.`
        : `For ${supplier}, Robin always asks for confirmation.`,
    goneSupplier: 'This supplier is no longer there.',
    changed: 'It changed in the meantime: reload the page and try again.',
    unchanged: 'No changes to save.',
    supplierSaved: (added) => (added ? 'Supplier added.' : 'Supplier saved.'),
    apartmentGone: 'One of the apartments is no longer in the group: reload the page.',
    supplierRemoved: 'Supplier removed.',
    goneManager: 'This building manager is no longer there.',
    managerSaved: (added) => (added ? 'Building manager added.' : 'Building manager saved.'),
    managerRemoved: 'Building manager removed.',
  },
});
