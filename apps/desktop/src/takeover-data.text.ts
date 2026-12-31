import type { DepositReturnResult, KeepDepositResult, recordTakeover } from '@bollette/core';
import { texts } from './i18n';

/**
 * The line of a recovery kept from the deposit: a line of the statement, Italian as the others the
 * core writes (the statement is the tenant's), so not in `texts()`.
 */
export const RECOVERY_LABEL = 'Recupero di una spesa';

type StatementRefusal = Extract<DepositReturnResult, { status: 'refused' }>['reason'];
type KeepRefusal = Extract<KeepDepositResult, { status: 'refused' }>['reason'];
type TakeoverRefusal = Extract<
  Awaited<ReturnType<typeof recordTakeover>>,
  { status: 'refused' }
>['reason'];
/** The refusals of a takeover said here; the others are the ones of a stay (`MOVE_TEXTS`). */
type TakeoverText = Extract<
  TakeoverRefusal,
  | 'unknown-tenancy'
  | 'unknown-tenant'
  | 'no-contract'
  | 'end-required'
  | 'same-tenant'
  | 'name-taken'
  | 'has-recoveries'
>;

/** The texts of takeover-data.ts: the deposit statement, «Caparra trattenuta» and the takeover. */
export const TEXT = texts<{
  statementRefused: Record<StatementRefusal, string>;
  statementFailed: string;
  keepRefused: Record<KeepRefusal, string>;
  keepFailed: string;
  /** `settlement`: what is marked on the settlement, a whole sentence of its own. */
  kept: (settlement: string | undefined) => string;
  check: string;
  already: string;
  takeoverRefused: Record<TakeoverText, string>;
  bedsConflict: (overlap: boolean, month: string | undefined) => string;
  takeoverFailed: string;
  saved: string;
  unchanged: string;
  interrupted: string;
}>({
  it: {
    statementRefused: {
      'inconsistent-store': 'La cartella va controllata: per ora il prospetto non si calcola.',
      'no-deposit': 'Nessuna caparra versata e confermata: non c’è niente da restituire.',
      'period-reopened':
        'Un periodo di questo inquilino è riaperto: il prospetto si calcola quando è di nuovo chiuso.',
      'partial-return':
        'La caparra è già stata restituita in parte: Robin non calcola quello che resta.',
      'several-stays':
        'Ci sono più presenze separate in questo appartamento: Robin non sa di quale è la caparra.',
      'no-exit': 'L’uscita non è ancora nota: manca l’ultimo mese di presenza.',
      'missing-rate': 'Manca il tasso legale di un anno della presenza.',
      'no-period': 'Nessun periodo di conguaglio comprende l’ultimo mese.',
      'ambiguous-period': 'Più periodi di conguaglio comprendono l’ultimo mese.',
      'settlement-error':
        'Il conguaglio del periodo di uscita non si può calcolare: controlla contratti, inquilini e rate.',
      'already-returned': 'La caparra è già stata restituita.',
    },
    statementFailed: 'Il prospetto non si può calcolare ora: riprova tra poco.',
    keepRefused: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'no-deposit': 'Nessuna caparra versata e confermata: non c’è niente da restituire.',
      'already-returned': 'La caparra è già stata restituita.',
      'future-date': 'La data non può essere dopo oggi.',
    },
    keepFailed: 'Non si può registrare ora: riprova tra poco.',
    kept: (settlement) =>
      `Caparra registrata come restituita a € 0,00.${settlement === undefined ? '' : ` ${settlement}`} Si annulla da Cronologia.`,
    check: 'La cartella va controllata: per ora non si può scrivere.',
    already: 'Un subentro per questa presenza c’è già: ricarica la pagina.',
    takeoverRefused: {
      'unknown-tenancy': 'Questa presenza non c’è più: ricarica la pagina.',
      'unknown-tenant': 'Questa persona non c’è più: ricarica la pagina.',
      'no-contract': 'La presenza non è in un solo contratto: il subentro non si può registrare.',
      'end-required': 'Scegli l’ultimo mese di chi entra.',
      'same-tenant': 'Chi entra è la stessa persona che esce.',
      'name-taken': 'C’è già una persona con questo nome: sceglila dall’elenco.',
      'has-recoveries':
        'Una spesa da recuperare è divisa anche con chi esce, in un periodo in cui non ci sarebbe più: va prima cambiata la spesa.',
    },
    bedsConflict: (overlap, month) => {
      const from = month === undefined ? '' : ` da ${month}`;
      return overlap
        ? `Chi entra ha già un posto in questo appartamento${from}.`
        : `I posti${from} non bastano, o la camera è di un altro inquilino.`;
    },
    takeoverFailed: 'Controlla i mesi e gli importi: Robin non può salvarli.',
    saved: 'Subentro registrato. Si annulla da Cronologia.',
    unchanged: 'Nessun cambiamento da salvare.',
    interrupted:
      'La scrittura si è interrotta: ricarica la pagina e guarda che cosa c’è prima di riprovare.',
  },
  en: {
    statementRefused: {
      'inconsistent-store':
        'The folder needs checking: the statement cannot be calculated for now.',
      'no-deposit': 'No deposit paid and confirmed: there is nothing to return.',
      'period-reopened':
        'A period of this tenant has been reopened: the statement will be calculated once it is closed again.',
      'partial-return':
        'The deposit has already been partly returned: Robin does not calculate what is left.',
      'several-stays':
        'There are several separate stays in this apartment: Robin does not know which one the deposit belongs to.',
      'no-exit': 'The exit is not known yet: the last month of the stay is missing.',
      'missing-rate': 'The statutory interest rate of a year of the stay is missing.',
      'no-period': 'No settlement period includes the last month.',
      'ambiguous-period': 'More than one settlement period includes the last month.',
      'settlement-error':
        'The settlement of the exit period cannot be calculated: check the contracts, the tenants and the instalments.',
      'already-returned': 'The deposit has already been returned.',
    },
    statementFailed: 'The statement cannot be calculated now: try again in a moment.',
    keepRefused: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'no-deposit': 'No deposit paid and confirmed: there is nothing to return.',
      'already-returned': 'The deposit has already been returned.',
      'future-date': 'The date cannot be after today.',
    },
    keepFailed: 'It cannot be recorded now: try again in a moment.',
    kept: (settlement) =>
      `Deposit recorded as returned at € 0,00.${settlement === undefined ? '' : ` ${settlement}`} It can be undone from History.`,
    check: 'The folder needs checking: nothing can be written for now.',
    already: 'There is already a tenant change for this stay: reload the page.',
    takeoverRefused: {
      'unknown-tenancy': 'This stay is no longer there: reload the page.',
      'unknown-tenant': 'This person is no longer there: reload the page.',
      'no-contract':
        'The stay is not in exactly one contract: the tenant change cannot be recorded.',
      'end-required': 'Choose the last month of the tenant moving in.',
      'same-tenant': 'The tenant moving in is the same person as the one moving out.',
      'name-taken': 'There is already a person with this name: choose them from the list.',
      'has-recoveries':
        'An expense to recover is also shared with the tenant moving out, in a period when they would no longer be there: change the expense first.',
    },
    bedsConflict: (overlap, month) => {
      const from = month === undefined ? '' : ` from ${month}`;
      return overlap
        ? `The tenant moving in already has a bed in this apartment${from}.`
        : `There are not enough beds${from}, or the room belongs to another tenant.`;
    },
    takeoverFailed: 'Check the months and the amounts: Robin cannot save them.',
    saved: 'Tenant change recorded. It can be undone from History.',
    unchanged: 'No change to save.',
    interrupted: 'Writing stopped: reload the page and look at what is there before trying again.',
  },
});
