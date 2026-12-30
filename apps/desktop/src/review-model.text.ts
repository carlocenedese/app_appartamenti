import type {
  CheckAbout,
  ConsumptionAlarm,
  ConsumptionMetric,
  ExtractionResult,
  ProposalCheck,
  ReadFieldName,
  RegistrationReason,
  RejectionCode,
} from '@bollette/core';
import { FIELD_LABELS, percentText } from '@bollette/core';
import { texts } from './i18n';
import { day, list, monthName } from './view-util';

type FieldName =
  | 'category'
  | 'supplier'
  | 'number'
  | 'issueDate'
  | 'dueDate'
  | 'periodStart'
  | 'periodEnd'
  | 'amount';
type Category = 'elettricita' | 'gas' | 'acqua' | 'internet' | 'altro';
type About<K extends CheckAbout['what']> = Extract<CheckAbout, { what: K }>;
type ReadingStatus = ExtractionResult['status'];
/** The checks of the PDF reader (python/bollette_pdf), said when they fail. */
type ReaderCheck =
  | 'period-order'
  | 'due-after-issue'
  | 'items-sum'
  | 'parts-found'
  | 'parts-unique'
  | 'profile-unique';

const READER_CHECKS: readonly string[] = [
  'period-order',
  'due-after-issue',
  'items-sum',
  'parts-found',
  'parts-unique',
  'profile-unique',
] satisfies readonly ReaderCheck[];
const isReaderCheck = (code: string): code is ReaderCheck => READER_CHECKS.includes(code);

const months = (from: string, to: string): string => `${monthName(from)} – ${monthName(to)}`;

/** English: a check of the core from what it is about; one without `about` keeps its sentence. */
function checkText(check: ProposalCheck, consumption?: ConsumptionAlarm): string {
  const { about } = check;
  if (about === undefined) {
    return check.code === 'consumption-alarm' && consumption !== undefined
      ? alarmText(consumption)
      : // shortcut: shown without lang="it" (a banner line is a string); none lacks `about` today.
        check.message;
  }
  switch (about.what) {
    case 'extraction':
      return isReaderCheck(about.code)
        ? READER[about.code]
        : `The reading check «${about.code}» failed.`;
    case 'to-confirm':
      return 'Reading to confirm: a new or changed supplier, or uncertain fields.';
    case 'not-read':
      return NOT_READ[about.status];
    case 'unknown-kind':
      return 'Document type not recognised.';
    case 'missing-field':
      return `Required field not read: ${FIELD_NAMES[about.field]}.`;
    case 'missing-category':
      return 'Bill type not recognised.';
    case 'period-order':
      return 'The period ends before it starts.';
    case 'apartment-codes':
      return 'No code on the document (POD, PDR, customer code) is one of the apartment’s.';
    case 'months-without-tenants':
      return `Months of the period without tenants: ${list(about.months.map(monthName))}.`;
    case 'consumption-anomaly':
      return anomalyText(about);
    case 'duplicate-number':
      return `There is already a bill from ${about.supplier} with number ${about.number}.`;
    case 'file-name':
      return 'Issue date missing: the file name uses the end of the period.';
    case 'amount-not-positive':
      return 'Amount zero or negative: check it on the PDF. If it is right (for example a credit note), confirm.';
    case 'date-far-ahead':
      return `The ${FIELD_NAMES[about.field]} is more than 12 months in the future: check the date on the PDF.`;
    case 'tari-months':
      return about.declared === undefined
        ? `Period of the notice not read: the months ${months(about.from, about.to)} come from the due date.`
        : `The period of the notice (${day(about.declared.start)} – ${day(about.declared.end)}) is not the months that come from the due date, ${months(about.from, about.to)}.`;
    case 'missing-parts':
      return 'Shared notice read without its utilities: split it by hand.';
    case 'duplicate-supply':
      return `Two utilities have the same label «${about.label}». Open Settings, Utilities and correct it: while there are two, neither is used.`;
    case 'unknown-part':
      return `The utility «${about.label}» is not linked to an apartment. Link it below.`;
    case 'outside-part':
      return `The utility «${about.label}» is not of an apartment in Robin.`;
    case 'part-amount':
      return `The utility «${about.label}» has no positive amount.`;
    case 'part-share':
      return `An apartment’s share of the utility «${about.label}» is zero: the percentage is too small for this amount. Check the percentages.`;
    case 'duplicate-apartment':
      return 'The same apartment appears twice in the notice.';
    case 'duplicate-instalment':
      return `The apartment already has TARI instalment ${String(about.rateIndex)} of ${about.esercizio}.`;
  }
}

const anomalyText = (a: About<'consumption-anomaly'>): string =>
  `Consumption ${a.quantity} ${a.unit} is more than ${String(a.percent)} % above the same period of the year before (${a.before} ${a.beforeUnit}).`;

const METRICS: Record<ConsumptionMetric, string> = {
  consumption: 'consumption',
  amount: 'amount',
  unitPrice: 'unit price',
};
const LEVELS = { giallo: 'yellow', rosso: 'red' } as const;

/** The consumption alarm of `importBill`, from its comparison (its sentence is Italian). */
function alarmText(c: ConsumptionAlarm): string {
  const sides = [
    ['compared with the same period of the year before', c.yearBefore],
    ['compared with the average of the months before', c.recent],
  ] as const;
  const parts = sides.flatMap(([where, side]) =>
    (side?.differences ?? []).flatMap((d) =>
      d.level === undefined
        ? []
        : [`${METRICS[d.metric]} ${percentText(d.differenceBp)} ${where} (${LEVELS[d.level]})`],
    ),
  );
  return `Consumption alarm: ${parts.join('; ')}.`;
}

const READER: Record<ReaderCheck, string> = {
  'period-order': 'The supply period ends before it starts.',
  'due-after-issue': 'The due date is before the issue date.',
  'items-sum': 'The sum of the items is not the total amount.',
  'parts-found': 'No part of the notice was read.',
  'parts-unique': 'A part of the notice appears on more than one page and was counted once.',
  'profile-unique': 'Several profiles of different suppliers recognise the document.',
};
const NOT_READ: Record<About<'not-read'>['status'], string> = {
  'non-riconosciuta': 'Document not recognised: no supplier profile describes it.',
  'senza-testo': 'The PDF has no readable text (a scan): fill it in by hand.',
  illeggibile: 'The PDF cannot be read (a damaged or protected file).',
};
/** A field inside a sentence, as the core's `FIELD_LABELS` in Italian. */
const FIELD_NAMES: Record<ReadFieldName, string> = {
  supplier: 'supplier',
  number: 'number',
  issueDate: 'issue date',
  dueDate: 'due date',
  periodStart: 'start of the period',
  periodEnd: 'end of the period',
  amount: 'amount',
  consumption: 'consumption',
};
const STATUSES: Record<ReadingStatus, string> = {
  riconosciuta: 'recognised',
  'da-confermare': 'to confirm',
  'non-riconosciuta': 'not recognised',
  'senza-testo': 'without text',
  illeggibile: 'unreadable',
};
const PROFILE: Record<Extract<RegistrationReason, { kind: 'profile' }>['why'], string> = {
  'no-profile': 'No confirmed supplier profile: the first reading needs confirming by hand.',
  'first-bill': 'First bill from this supplier: it needs confirming by hand.',
  'always-confirm': 'This supplier is set to «always to confirm».',
  'other-profile': 'The reading was not made with the profile of this supplier.',
  'profile-changed': 'The supplier profile changed after the reading.',
};
const NOTHING = 'No document to record.';

/** English: why a document waits, from its data. */
function reasonText(r: RegistrationReason, consumption?: ConsumptionAlarm): string {
  switch (r.kind) {
    case 'profile':
      return PROFILE[r.why];
    case 'ocr':
      return 'The text was read from a scan (OCR): check it by hand.';
    case 'reading-status':
      return `The reading is «${STATUSES[r.status]}», not «${STATUSES.riconosciuta}».`;
    case 'field':
      return r.state === 'not-read'
        ? `The field «${FIELD_NAMES[r.field]}» was not read.`
        : `The field «${FIELD_NAMES[r.field]}» is uncertain.`;
    case 'check':
      return checkText(r.check, consumption);
    case 'nothing':
      return [NOTHING, ...r.failed.map((c) => checkText(c))].join(' ');
    case 'apartment-codes-unknown':
      return 'No code of the apartment is known: check the reading.';
    case 'undone-registration':
      return 'A record of this file was undone: a person decides.';
  }
}

const REJECTED: Record<Exclude<RejectionCode, 'nothing'>, string> = {
  'needs-kind': 'A document that was not recognised also needs the type of bill.',
  'file-changed': 'The file is not the one that was read: it needs reading again.',
  'no-instalments': 'No instalment to record.',
  'not-auto': 'A person needs to confirm it.',
};

/** The texts of review-model.ts and the reasons of the core in «Da rivedere · Documenti». */
export const TEXT = texts<{
  categories: Record<Category, string>;
  labels: Record<FieldName, string>;
  missing: Partial<Record<FieldName, string>>;
  noNumber: string;
  required: string;
  amountLike: string;
  dateLike: string;
  periodOrder: string;
  notAccepted: string;
  /** A field inside the line of the fields not read (R543). */
  fieldName: (field: ReadFieldName) => string;
  unread: (names: readonly string[]) => string;
  /** Why a document waits; `consumption` says the alarm among the checks. */
  reason: (r: RegistrationReason, consumption?: ConsumptionAlarm) => string;
  rejected: (r: {
    reason: string;
    code?: RejectionCode;
    checks?: readonly ProposalCheck[];
  }) => string;
}>({
  it: {
    categories: {
      elettricita: 'Luce',
      gas: 'Gas',
      acqua: 'Acqua',
      internet: 'Internet',
      altro: 'Altro',
    },
    labels: {
      category: 'Tipo',
      supplier: 'Fornitore',
      number: 'Numero fattura',
      issueDate: 'Data di emissione',
      dueDate: 'Scadenza',
      periodStart: 'Inizio del periodo',
      periodEnd: 'Fine del periodo',
      amount: 'Importo',
    },
    missing: {
      category: 'Scegli il tipo.',
      supplier: 'Scrivi il fornitore.',
      periodStart: "Scrivi l'inizio del periodo.",
      periodEnd: 'Scrivi la fine del periodo.',
      amount: "Scrivi l'importo.",
    },
    noNumber: 'Se manca, Robin usa un identificativo interno.',
    required: 'Campo obbligatorio.',
    amountLike: 'Scrivi un importo come 46,20.',
    dateLike: 'Scrivi una data come 20/12/2026.',
    periodOrder: 'Il periodo finisce prima di cominciare.',
    notAccepted: 'Valore non accettato.',
    fieldName: (field) => FIELD_LABELS[field],
    unread: (names) =>
      names.length === 1
        ? `1 campo non letto: ${list(names)}`
        : `${String(names.length)} campi non letti: ${list(names)}`,
    // The core's own sentences.
    reason: (r) => r.message,
    rejected: (r) => r.reason,
  },
  en: {
    categories: {
      elettricita: 'Electricity',
      gas: 'Gas',
      acqua: 'Water',
      internet: 'Internet',
      altro: 'Other',
    },
    labels: {
      category: 'Type',
      supplier: 'Supplier',
      number: 'Invoice number',
      issueDate: 'Issue date',
      dueDate: 'Due date',
      periodStart: 'Start of the period',
      periodEnd: 'End of the period',
      amount: 'Amount',
    },
    missing: {
      category: 'Choose the type.',
      supplier: 'Write the supplier.',
      periodStart: 'Write the start of the period.',
      periodEnd: 'Write the end of the period.',
      amount: 'Write the amount.',
    },
    noNumber: 'If it is missing, Robin uses an internal identifier.',
    required: 'Required field.',
    amountLike: 'Write an amount like 46,20.',
    dateLike: 'Write a date like 20/12/2026.',
    periodOrder: 'The period ends before it starts.',
    notAccepted: 'Value not accepted.',
    fieldName: (field) => FIELD_NAMES[field],
    unread: (names) =>
      names.length === 1
        ? `1 field not read: ${list(names)}`
        : `${String(names.length)} fields not read: ${list(names)}`,
    reason: reasonText,
    rejected: (r) =>
      r.code === undefined
        ? r.reason
        : r.code === 'nothing'
          ? [
              NOTHING,
              ...(r.checks ?? []).filter((c) => c.severity === 'fail').map((c) => checkText(c)),
            ].join(' ')
          : REJECTED[r.code],
  },
});
