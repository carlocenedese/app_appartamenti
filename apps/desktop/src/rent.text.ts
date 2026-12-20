import type { DepositStatus } from '@bollette/core';
import { texts } from './i18n';

/** The texts of rent.ts, «Affitti e pagamenti» of an apartment. */
export const TEXT = texts<{
  months: { paid: string; partial: string; unpaid: string; unchecked: string };
  notDue: string;
  depositPapers: string;
  deposits: Record<DepositStatus, string>;
  summary: string;
  receivedSince: (month: string) => string;
  expectedUpTo: (month: string) => string;
  toReceive: string;
  depositsCount: string;
  deposit: string;
  depositLegend: string;
  monthsLegend: string;
  tenant: string;
  received: string;
  perMonth: (amount: string) => string;
  notSet: string;
  total: string;
  receivedOf: (paid: number, present: number) => string;
  rentMonths: string;
  loading: string;
  notInGroup: string;
  leaseYear: string;
  leaseYearOf: (label: string) => string;
  upToDate: string;
  noTenants: (label: string) => string;
  regular: (n: number, of: number) => string;
}>({
  it: {
    months: {
      paid: 'Incassato',
      partial: 'Parziale',
      unpaid: 'Non incassato',
      unchecked: 'Da verificare',
    },
    notDue: 'Non ancora dovuto',
    depositPapers: 'Caparra versata, documenti a posto',
    deposits: {
      versata: 'Caparra versata',
      diversa: 'Caparra diversa da quella attesa',
      mancante: 'Caparra non versata',
      'non-impostata': 'Caparra non impostata',
    },
    summary: 'Riepilogo',
    receivedSince: (month) => `Incassato da ${month}`,
    expectedUpTo: (month) => `Atteso fino a ${month}`,
    toReceive: 'Da ricevere',
    depositsCount: 'Caparre',
    deposit: 'Caparra',
    depositLegend: 'Legenda della caparra',
    monthsLegend: 'Legenda dei mesi',
    tenant: 'Inquilino',
    received: 'Incassato',
    perMonth: (amount) => `${amount} al mese`,
    notSet: 'Non impostata',
    total: 'Totale',
    receivedOf: (paid, present) => `${String(paid)} su ${String(present)} incassati`,
    rentMonths: 'Mesi degli affitti',
    loading: 'Caricamento dei dati…',
    notInGroup: 'Questo appartamento non è nel gruppo.',
    leaseYear: 'Annualità',
    leaseYearOf: (label) => `Annualità ${label}`,
    upToDate: 'Gli inquilini sono in regola?',
    noTenants: (label) => `Nessun inquilino nell'annualità ${label}.`,
    regular: (n, of) =>
      `${String(n)} su ${String(of)} in regola: ogni mese fino a oggi pagato per intero.`,
  },
  en: {
    months: {
      paid: 'Received',
      partial: 'Partial',
      unpaid: 'Not received',
      unchecked: 'To verify',
    },
    notDue: 'Not due yet',
    depositPapers: 'Deposit paid, documents in order',
    deposits: {
      versata: 'Deposit paid',
      diversa: 'Deposit different from the expected one',
      mancante: 'Deposit not paid',
      'non-impostata': 'Deposit not set',
    },
    summary: 'Summary',
    receivedSince: (month) => `Received since ${month}`,
    expectedUpTo: (month) => `Expected up to ${month}`,
    toReceive: 'To receive',
    depositsCount: 'Deposits',
    deposit: 'Deposit',
    depositLegend: 'Deposit legend',
    monthsLegend: 'Month legend',
    tenant: 'Tenant',
    received: 'Received',
    perMonth: (amount) => `${amount} per month`,
    notSet: 'Not set',
    total: 'Total',
    receivedOf: (paid, present) => `${String(paid)} of ${String(present)} received`,
    rentMonths: 'Rent months',
    loading: 'Loading the data…',
    notInGroup: 'This apartment is not in the group.',
    leaseYear: 'Lease year',
    leaseYearOf: (label) => `Lease year ${label}`,
    upToDate: 'Are the tenants up to date?',
    noTenants: (label) => `No tenants in the lease year ${label}.`,
    regular: (n, of) =>
      `${String(n)} of ${String(of)} up to date: every month up to today paid in full.`,
  },
});
