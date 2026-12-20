import type { ManualTransferResult } from '@bollette/core';
import { texts } from './i18n';

type Refusal = Extract<ManualTransferResult, { status: 'refused' }>['reason'];

/** The texts of balances-data.ts: the names of the items of a balance and the repayment. */
export const TEXT = texts<{
  goneApartment: string;
  instalment: string;
  instalmentOf: (tari: boolean, index: number, count: number, year: string) => string;
  bill: string;
  billNumber: (supplier: string, number: string) => string;
  imuInstalment: (rate: string, year: string) => string;
  manualRepayment: string;
  transfer: string;
  refund: string;
  f24NotImu: string;
  kinds: { commissione: string; uscita: string; f24: string };
  shareOf: (name: string) => string;
  sameAccount: string;
  refused: Record<Refusal, string>;
  already: string;
  recorded: string;
}>({
  it: {
    goneApartment: 'Appartamento non più nel gruppo',
    instalment: 'Rata',
    instalmentOf: (tari, index, count, year) =>
      `${tari ? 'TARI · avviso' : 'Condominio · rata'} ${String(index)}/${String(count)} ${year}`,
    bill: 'Bolletta',
    billNumber: (supplier, number) => `${supplier} · N. ${number}`,
    imuInstalment: (rate, year) => `IMU · rata ${rate} ${year}`,
    manualRepayment: 'Restituzione registrata a mano',
    transfer: 'Giroconto',
    refund: 'Rimborso ricevuto sul conto',
    f24NotImu: 'F24 · parte non IMU',
    kinds: { commissione: 'Commissione bancaria', uscita: 'Spesa pagata dal conto', f24: 'F24' },
    shareOf: (name) => `quota di ${name}`,
    sameAccount: 'Scegli due conti diversi.',
    refused: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'unknown-account': 'I conti sono cambiati: riapri «Saldo tra conti» e riprova.',
      'same-account': 'Scegli due conti diversi.',
      'invalid-amount': 'L’importo deve essere maggiore di zero.',
      'id-in-use': 'Non è stato possibile salvare. Riprova tra poco.',
    },
    already: 'Questa restituzione c’è già.',
    recorded: 'Restituzione registrata. Si annulla da Cronologia.',
  },
  en: {
    goneApartment: 'Apartment no longer in the group',
    instalment: 'Instalment',
    instalmentOf: (tari, index, count, year) =>
      `${tari ? 'TARI · notice' : 'Building fees · instalment'} ${String(index)}/${String(count)} ${year}`,
    bill: 'Bill',
    billNumber: (supplier, number) => `${supplier} · No. ${number}`,
    imuInstalment: (rate, year) => `IMU · instalment ${rate} ${year}`,
    manualRepayment: 'Repayment recorded by hand',
    transfer: 'Internal transfer',
    refund: 'Refund received on the account',
    f24NotImu: 'F24 · non-IMU part',
    kinds: { commissione: 'Bank fee', uscita: 'Expense paid from the account', f24: 'F24' },
    shareOf: (name) => `share of ${name}`,
    sameAccount: 'Choose two different accounts.',
    refused: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'unknown-account':
        'The accounts have changed: reopen «Balance between accounts» and try again.',
      'same-account': 'Choose two different accounts.',
      'invalid-amount': 'The amount must be greater than zero.',
      'id-in-use': 'The change could not be saved. Try again in a moment.',
    },
    already: 'This repayment already exists.',
    recorded: 'Repayment recorded. It can be undone from History.',
  },
});
